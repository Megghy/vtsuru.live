import { unwrapOk } from '@vtsuru/api'
import {
  getApiUserPagesGetMy,
  postApiUserPagesClearDraft,
  postApiUserPagesPublish,
  postApiUserPagesRollback,
  postApiUserPagesSaveDraft,
} from '@vtsuru/api/generated/user-pages'
import { migrateUserPagesSettings, type UserPagesSettings } from '@vtsuru/scene-core/user-page'
import { toast } from '@vtsuru/ui'

import { withAsParam } from '../../auth/account'
import { createDemoUserPagesSettings } from './blockCatalog'
import { resolveBuilderFileUrl } from './fileResources'
import {
  clearLocalUserPagesDraft,
  estimateUtf8Bytes,
  isEmptyDraftPlaceholder,
  isMeaningfulSettings,
  isSameSettings,
  isSnapshotMatching,
  MAX_CONFIG_BYTES,
  pruneHiddenEmptyBlocks,
  readLocalUserPagesDraft,
  writeLocalUserPagesDraft,
  type UserPagesLocalDraftSnapshot,
} from './localDraftStorage'
import type { DraftConflictState, UserPageBuilderStore } from './userPageBuilderStore'

function parseUserPagesJson(raw: string): UserPagesSettings {
  const parsed: unknown = JSON.parse(raw, (_key, value: unknown) =>
    typeof value === 'string' ? resolveBuilderFileUrl(value) : value,
  )
  return migrateUserPagesSettings(parsed)
}

function selectInitialFromServerAndLocal(
  serverState: {
    draft: UserPagesSettings | null
    published: UserPagesSettings | null
  },
  localDraft: UserPagesLocalDraftSnapshot | null,
) {
  const useDraft =
    isMeaningfulSettings(serverState.draft) &&
    !(serverState.published && isEmptyDraftPlaceholder(serverState.draft))
  const remoteSettings = useDraft ? serverState.draft : serverState.published
  const remoteSource: 'draft' | 'published' | 'default' = remoteSettings
    ? isSameSettings(remoteSettings, serverState.published)
      ? 'published'
      : 'draft'
    : 'default'
  const remoteBaseSnapshot = remoteSettings ? JSON.stringify(remoteSettings) : ''

  const localSettings = localDraft?.settings ?? null
  const canAutoRecover = remoteSettings
    ? Boolean(localDraft && isSnapshotMatching(localDraft.baseSnapshot, remoteSettings))
    : localDraft?.baseSnapshot === ''

  if (
    isMeaningfulSettings(localSettings) &&
    canAutoRecover &&
    !isSameSettings(localSettings, remoteSettings)
  ) {
    return {
      settings: localSettings,
      source: 'draft' as const,
      baseSnapshot: remoteBaseSnapshot,
      dirty: true,
      conflict: null as DraftConflictState | null,
      autoRecovered: true,
    }
  }

  if (remoteSettings) {
    const hasConflict =
      isMeaningfulSettings(localSettings) && !isSameSettings(localSettings, remoteSettings)
    return {
      settings: remoteSettings,
      source: remoteSource,
      baseSnapshot: remoteBaseSnapshot,
      dirty: false,
      conflict:
        hasConflict && localDraft
          ? {
              localDraft,
              remoteSettings,
              remoteSource:
                remoteSource === 'published' ? ('published' as const) : ('draft' as const),
              remoteBaseSnapshot,
            }
          : null,
      autoRecovered: false,
    }
  }

  const fresh = createDemoUserPagesSettings()
  return {
    settings: fresh,
    source: 'default' as const,
    baseSnapshot: '',
    dirty: false,
    conflict:
      isMeaningfulSettings(localSettings) && localDraft
        ? {
            localDraft,
            remoteSettings: fresh,
            remoteSource: 'draft' as const,
            remoteBaseSnapshot: '',
          }
        : null,
    autoRecovered: false,
  }
}

export function createBuilderDraftActions(
  { getState: get, setState: set }: UserPageBuilderStore,
  accountId: number,
  isDemoMode: boolean,
) {
  let lifecycle: AbortSignal | undefined
  let localWrites = Promise.resolve()

  function queueLocal(operation: () => Promise<void>) {
    const written = localWrites.then(operation)
    localWrites = written.catch(() => {})
    return written
  }

  function persistLocal() {
    const { settings, baseSnapshot } = get()
    const savedAt = Date.now()
    return queueLocal(() =>
      writeLocalUserPagesDraft({ accountId, settings, baseSnapshot, savedAt }),
    )
  }

  async function readRemoteState(signal: AbortSignal) {
    return unwrapOk(await getApiUserPagesGetMy(withAsParam({ signal })))
  }

  async function fetchAndSyncRemote(signal: AbortSignal, skipConflictCheck = false) {
    const [rawState, localDraft] = await Promise.all([
      readRemoteState(signal),
      skipConflictCheck ? null : readLocalUserPagesDraft(accountId),
    ])
    if (signal.aborted) return
    const draft = rawState?.draftJson ? parseUserPagesJson(rawState.draftJson) : null
    const published = rawState?.publishedJson ? parseUserPagesJson(rawState.publishedJson) : null
    const selected = selectInitialFromServerAndLocal({ draft, published }, localDraft)
    get().loadDraft(selected.settings, {
      baseSnapshot: selected.baseSnapshot,
      isDirty: selected.dirty,
      rollbackAvailable: Boolean(rawState?.rollbackJson?.trim()),
      hasServerDraft: Boolean(rawState?.draftJson?.trim()),
      conflictState: selected.conflict,
    })
    if (selected.autoRecovered) toast.info('已从本地 IndexedDB 自动恢复上次未保存草稿')
    if (!selected.conflict) await persistLocal()
  }

  async function loadLocal(signal: AbortSignal) {
    const local = await readLocalUserPagesDraft(accountId)
    if (!local || signal.aborted) return false
    get().loadDraft(local.settings, { baseSnapshot: local.baseSnapshot, isDirty: true })
    return true
  }

  async function boot(signal: AbortSignal) {
    lifecycle = signal
    try {
      if (isDemoMode) await loadLocal(signal)
      else await fetchAndSyncRemote(signal)
    } catch {
      if (signal.aborted) return
      const recovered = await loadLocal(signal)
      if (!signal.aborted) {
        toast.info(
          recovered
            ? '远端获取失败，已载入本地 IndexedDB 草稿'
            : '未获取到远端主页配置，已载入本地演示配置',
        )
      }
    } finally {
      if (!signal.aborted) set({ isLoading: false })
    }
  }

  async function runDraftAction(
    busy: 'isSaving' | 'isPublishing' | 'isRollingBack' | 'isClearingDraft',
    failure: string,
    operation: (signal: AbortSignal) => Promise<void>,
  ) {
    const { isSaving, isPublishing, isRollingBack, isClearingDraft, isLoading } = get()
    if (
      !lifecycle ||
      lifecycle.aborted ||
      isSaving ||
      isPublishing ||
      isRollingBack ||
      isClearingDraft ||
      isLoading
    )
      return
    const signal = lifecycle
    set({ [busy]: true })
    try {
      await operation(signal)
    } catch (error) {
      if (!signal.aborted) toast.error(error instanceof Error ? error.message : failure)
    } finally {
      if (!signal.aborted) set({ [busy]: false })
    }
  }

  function saveDraft() {
    return runDraftAction('isSaving', '保存草稿失败', async (signal) => {
      const submitted = get()
      const payload = structuredClone(submitted.settings)
      if (estimateUtf8Bytes(JSON.stringify(payload)) > MAX_CONFIG_BYTES) {
        const pruned = pruneHiddenEmptyBlocks(payload)
        if (pruned) toast.info(`配置接近体积上限，已自动清理 ${pruned} 个隐藏空区块`)
      }
      let baseSnapshot = submitted.baseSnapshot
      if (!isDemoMode) {
        const raw = unwrapOk(
          await postApiUserPagesSaveDraft(
            { json: JSON.stringify(payload) },
            withAsParam({ signal }),
          ),
        )
        baseSnapshot = JSON.stringify(raw?.trim() ? parseUserPagesJson(raw) : payload)
      }
      if (signal.aborted) return
      get().finishSave(submitted, baseSnapshot, !isDemoMode)
      await persistLocal()
      if (!signal.aborted) toast.success('个人主页草稿已保存')
    })
  }

  function publish() {
    return runDraftAction('isPublishing', '发布失败', async (signal) => {
      const submitted = get()
      const payload = structuredClone(submitted.settings)
      const pruned = pruneHiddenEmptyBlocks(payload)
      const json = JSON.stringify(payload)
      if (estimateUtf8Bytes(json) > MAX_CONFIG_BYTES) {
        toast.error('配置 JSON 超过 1 MiB 上限，请精简后再发布')
        return
      }
      const raw = isDemoMode
        ? null
        : unwrapOk(await postApiUserPagesPublish({ json }, withAsParam({ signal })))
      if (signal.aborted) return
      const persisted = raw?.trim() ? parseUserPagesJson(raw) : payload
      get().finishPublish(
        submitted,
        persisted,
        isDemoMode
          ? {}
          : {
              baseSnapshot: JSON.stringify(persisted),
              rollbackAvailable: false,
              hasServerDraft: true,
            },
      )
      await persistLocal()
      if (!signal.aborted) {
        toast.success(
          pruned ? `个人主页已发布上线（已清理 ${pruned} 个隐藏空区块）` : '个人主页已发布上线',
        )
      }
      if (isDemoMode || signal.aborted) return
      try {
        const state = await readRemoteState(signal)
        if (!signal.aborted) {
          set({
            rollbackAvailable: Boolean(state?.rollbackJson?.trim()),
            hasServerDraft: Boolean(state?.draftJson?.trim()),
          })
        }
      } catch {
        if (!signal.aborted) toast.warning('发布成功，但未能读取可回滚版本。请刷新后重试。')
      }
    })
  }

  function reloadFromRemote(kind: 'rollback' | 'clear-draft') {
    const rollback = kind === 'rollback'
    return runDraftAction(
      rollback ? 'isRollingBack' : 'isClearingDraft',
      rollback ? '回滚失败' : '清空草稿失败',
      async (signal) => {
        if (!isDemoMode) {
          const operation = rollback ? postApiUserPagesRollback : postApiUserPagesClearDraft
          unwrapOk(await operation(withAsParam({ signal })))
        }
        if (signal.aborted) return
        await queueLocal(() => clearLocalUserPagesDraft(accountId))
        if (signal.aborted) return
        if (isDemoMode)
          get().loadDraft(createDemoUserPagesSettings(), {
            conflictState: null,
            baseSnapshot: null,
          })
        else await fetchAndSyncRemote(signal, true)
        if (!signal.aborted) {
          toast.success(
            rollback
              ? isDemoMode
                ? '已恢复演示初始版本'
                : '已回滚至上一发布版本'
              : isDemoMode
                ? '已清空本地演示草稿'
                : '已清空远端草稿并恢复至已发布版本',
          )
        }
      },
    )
  }

  async function resolveConflict(keepLocal: boolean) {
    const { conflictState } = get()
    if (!conflictState) return
    const { localDraft, remoteSettings, remoteBaseSnapshot } = conflictState
    get().loadDraft(keepLocal ? localDraft.settings : remoteSettings, {
      baseSnapshot: remoteBaseSnapshot,
      conflictState: null,
      isDirty: keepLocal,
    })
    await persistLocal()
    if (keepLocal) toast.info('已保留本地草稿，记得及时保存至云端')
    else toast.success('已采用云端最新版本')
  }

  return {
    boot,
    persistLocal,
    saveDraft,
    publish,
    rollback: () => reloadFromRemote('rollback'),
    clearDraft: () => reloadFromRemote('clear-draft'),
    acceptRemoteLatest: () => resolveConflict(false),
    overrideWithLocalDraft: () => resolveConflict(true),
  }
}
