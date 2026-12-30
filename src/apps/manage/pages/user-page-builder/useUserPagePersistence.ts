import type { Ref } from 'vue'
import { ref } from 'vue'

import {
  clearMyUserPagesDraft,
  PageVersionConflict,
  publishMyUserPagesSettings,
  rollbackMyUserPagesPublished,
  saveMyUserPagesDraft,
} from '@/domains/user-page/api'
import type { BlockPageProject } from '@/domains/user-page/block/schema'
import { reportUserPageError } from '@/domains/user-page/runtime/observability'
import type { UserPagesSettings } from '@/domains/user-page/types'
import { getUserErrorMessage } from '@/shared/utils'

import { deepCloneJson, estimateUtf8Bytes, pruneHiddenEmptyBlocks, stableStringify } from './editorHelpers'
import type { UserPagesLocalDraftSnapshot } from './useUserPagesLocalDraftStorage'
import { parseServerValidationIssues, type UserPageValidationIssue } from './validateUserPagesSettings'

export interface UseUserPagePersistenceOptions {
  settings: Ref<UserPagesSettings>
  revision: Ref<string>
  conflict: Ref<boolean>
  loadedDraft: Ref<UserPagesSettings | null>
  loadedRollback: Ref<UserPagesSettings | null>
  rollbackAvailable: Ref<boolean>
  loadedPublished: Ref<UserPagesSettings | null>
  loadedFrom?: Ref<'draft' | 'published' | 'default'>

  isSaving: Ref<boolean>
  isDirty: Ref<boolean>
  lastSavedAt: Ref<number | null>
  lastSavedSnapshot: Ref<string>
  localDraftStorage: Ref<UserPagesLocalDraftSnapshot | null>
  localDraftConflict?: Ref<UserPagesLocalDraftSnapshot | null>
  localDraftBaseSnapshot: Ref<string>

  maxConfigBytes: number
  history: {
    batch: (fn: () => void) => void
    clear: () => void
  }
  validateForPublish: (settingsToValidate: UserPagesSettings) => UserPageValidationIssue[]
  loadState: (recoverLocal: boolean) => Promise<void>
  restoreSnapshot: (snapshot: string) => void

  notify: {
    success: (content: string) => void
    error: (content: string) => void
  }
}

export function useUserPagePersistence(opts: UseUserPagePersistenceOptions) {
  const publishModal = ref(false)
  const publishCheckIssues = ref<UserPageValidationIssue[]>([])
  const publishCheckWarnings = ref<string[]>([])
  const publishCheckBytes = ref<number>(0)
  const publishError = ref<string | null>(null)

  function applyPersistedSettings(requestSnapshot: string, saved: { draft: UserPagesSettings; revision: string }) {
    opts.revision.value = saved.revision
    opts.loadedDraft.value = saved.draft
    const persistedSnapshot = JSON.stringify(saved.draft)
    const hasNewerChanges = JSON.stringify(opts.settings.value) !== requestSnapshot
    opts.localDraftBaseSnapshot.value = persistedSnapshot
    const equivalent = !hasNewerChanges && stableStringify(opts.settings.value, 0) === stableStringify(saved.draft, 0)
    if (!hasNewerChanges && !equivalent) opts.settings.value = deepCloneJson(saved.draft)
    opts.lastSavedSnapshot.value = equivalent ? requestSnapshot : persistedSnapshot
    if (opts.localDraftConflict) opts.localDraftConflict.value = null
    opts.localDraftStorage.value = {
      settings: deepCloneJson(opts.settings.value),
      baseSnapshot: persistedSnapshot,
      baseRevision: saved.revision,
      savedAt: Date.now(),
    }
    opts.isDirty.value = hasNewerChanges
    opts.lastSavedAt.value = Date.now()
    return hasNewerChanges
  }

  function scanPublishWarnings(settingsToScan: UserPagesSettings) {
    let embedCount = 0
    let externalLinkCount = 0

    const scanProject = (project: BlockPageProject | undefined) => {
      if (!project) return
      const walk = (blocks: any[]) => {
        blocks.forEach((b: any) => {
          if (!b || typeof b !== 'object') return
          if (b.hidden) return
          const propsObj = b.props && typeof b.props === 'object' && !Array.isArray(b.props) ? b.props : {}

          if (b.type === 'layout' && Array.isArray(propsObj.children)) {
            walk(propsObj.children)
            return
          }

          if (b.type === 'embed' && typeof propsObj.url === 'string' && propsObj.url.length) embedCount++

          if (
            (b.type === 'links' || b.type === 'buttons' || b.type === 'socialLinks') &&
            Array.isArray(propsObj.items)
          ) {
            externalLinkCount += propsObj.items.filter((it: any) => {
              const url = typeof it?.url === 'string' ? (it.url as string) : ''
              return url.startsWith('https://')
            }).length
          }

          if (b.type === 'button' && typeof propsObj.url === 'string' && propsObj.url.startsWith('https://'))
            externalLinkCount++
        })
      }
      walk(project.blocks as any[])
    }

    if (settingsToScan.home?.mode === 'block') scanProject(settingsToScan.home.block)
    Object.values(settingsToScan.pages ?? {}).forEach((cfg) => {
      if (cfg.mode === 'block') scanProject(cfg.block)
    })

    if (embedCount > 0) publishCheckWarnings.value.push(`包含嵌入资源：${embedCount} 个，发布时会进行白名单校验`)
    if (externalLinkCount > 0) publishCheckWarnings.value.push(`包含外链：约 ${externalLinkCount} 个，将在新页面中打开`)
  }

  function openPublishModal() {
    publishError.value = null
    publishCheckIssues.value = []
    publishCheckWarnings.value = []

    const publishSnapshot = deepCloneJson(opts.settings.value)
    const prunedCount = pruneHiddenEmptyBlocks(publishSnapshot)
    if (prunedCount > 0) {
      publishCheckWarnings.value.push('发布成功后将移除 ' + prunedCount + ' 个隐藏的空区块')
    }

    publishCheckIssues.value = opts.validateForPublish(publishSnapshot)
    const json = JSON.stringify(publishSnapshot)
    publishCheckBytes.value = estimateUtf8Bytes(json)
    if (publishCheckBytes.value > opts.maxConfigBytes) {
      publishCheckIssues.value.push({
        message: '页面配置超过 2 MB 上限，请精简内容后再发布',
        severity: 'error',
        scope: 'settings',
        pageKey: null,
        blockId: null,
        fieldPath: null,
      })
    }

    scanPublishWarnings(publishSnapshot)
    publishModal.value = true
    return publishSnapshot
  }

  async function saveDraft() {
    await saveDraftInternal(false)
  }

  function handleFailure(error: unknown, silent = false) {
    if (error instanceof PageVersionConflict) opts.conflict.value = true
    if (!silent || opts.conflict.value) opts.notify.error(getUserErrorMessage(error, '操作失败，请稍后重试'))
  }

  async function saveDraftInternal(silent: boolean) {
    if (opts.isSaving.value || opts.conflict.value) return false
    opts.isSaving.value = true
    try {
      const savedSettings = deepCloneJson(opts.settings.value)
      const savedSnapshot = JSON.stringify(savedSettings)
      if (estimateUtf8Bytes(savedSnapshot) > opts.maxConfigBytes) {
        throw new Error('草稿超过 2 MB，无法同步。请精简内容后再保存')
      }
      const saved = await saveMyUserPagesDraft(savedSettings, opts.revision.value)
      applyPersistedSettings(savedSnapshot, saved)
      if (opts.loadedFrom) opts.loadedFrom.value = 'draft'
      return true
    } catch (e) {
      reportUserPageError(e, 'save-draft')
      handleFailure(e, silent)
      return false
    } finally {
      opts.isSaving.value = false
    }
  }

  async function confirmPublish() {
    if (opts.isSaving.value || opts.conflict.value) return
    opts.isSaving.value = true
    try {
      const request = JSON.stringify(opts.settings.value)
      const snapshot = openPublishModal()
      if (publishCheckIssues.value.length) {
        publishError.value = '请先解决发布检查中的问题'
        return
      }
      const saved = await publishMyUserPagesSettings(snapshot, opts.revision.value)
      opts.loadedRollback.value = opts.loadedPublished.value
      opts.rollbackAvailable.value = !!opts.loadedRollback.value
      opts.loadedPublished.value = saved.draft
      const hasNewerChanges = applyPersistedSettings(request, saved)
      if (opts.loadedFrom) opts.loadedFrom.value = 'published'
      publishModal.value = false
      opts.notify.success(hasNewerChanges ? '已发布请求时的版本，当前仍有新的修改' : '已发布')
    } catch (e) {
      reportUserPageError(e, 'publish')
      const messageText = (e as Error).message || String(e)
      const parsedIssues = parseServerValidationIssues(messageText, opts.settings.value)
      if (parsedIssues.length) publishCheckIssues.value = parsedIssues
      publishError.value = messageText
      handleFailure(e, true)
    } finally {
      opts.isSaving.value = false
    }
  }

  async function replaceVersion(action: 'clear-draft' | 'rollback') {
    if (opts.isSaving.value || opts.conflict.value) return
    opts.isSaving.value = true
    try {
      const write = action === 'rollback' ? rollbackMyUserPagesPublished : clearMyUserPagesDraft
      await write(opts.revision.value)
      opts.localDraftStorage.value = null
      await opts.loadState(false)
      opts.history.clear()
      opts.notify.success(action === 'rollback' ? '已回滚到上一个已发布版本' : '已清空草稿')
    } catch (e) {
      reportUserPageError(e, action)
      handleFailure(e)
    } finally {
      opts.isSaving.value = false
    }
  }

  function discardLocalChanges(snapshot: string) {
    try {
      opts.history.batch(() => opts.restoreSnapshot(snapshot))
      opts.history.clear()
      opts.notify.success('已放弃本地修改')
    } catch (e) {
      reportUserPageError(e, 'discard-local-changes')
      opts.notify.error(getUserErrorMessage(e, '放弃本地修改失败'))
    }
  }

  return {
    publishModal,
    publishCheckIssues,
    publishCheckWarnings,
    publishCheckBytes,
    publishError,
    openPublishModal,
    saveDraft,
    saveDraftInternal,
    confirmPublish,
    clearDraft: () => replaceVersion('clear-draft'),
    discardLocalChanges,
    rollback: () => replaceVersion('rollback'),
  }
}
