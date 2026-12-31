import type { Ref } from 'vue'

import { fetchMyUserPagesRepo, type UserPageRefDto } from '@/domains/user-page/api'
import type { UserPagesSettings } from '@/domains/user-page/types'

import { areSettingsEquivalent, deepCloneJson } from './editorHelpers'
import { createDefaultProject, isEmptyDraftPlaceholder, isMeaningfulSettings } from './editorPageConfig'
import type { UserPagesLocalDraftSnapshot } from './useUserPagesLocalDraftStorage'

interface UseUserPageStateLoaderOptions {
  activeRef: Ref<string>
  activeCommitId: Ref<string | null>
  publishedCommitId: Ref<string | null>
  refs: Ref<UserPageRefDto[]>
  settings: Ref<UserPagesSettings>
  loadedDraft: Ref<UserPagesSettings | null>
  loadedPublished: Ref<UserPagesSettings | null>
  loadedFrom: Ref<'draft' | 'published' | 'default'>
  isDirty: Ref<boolean>
  lastSavedAt: Ref<number | null>
  lastSavedSnapshot: Ref<string>
  jsonSanitizedNotified: Ref<boolean>
  localDraftStorage: Ref<UserPagesLocalDraftSnapshot | null>
  localDraftConflict: Ref<UserPagesLocalDraftSnapshot | null>
  localDraftBaseSnapshot: Ref<string>
  readLocalDraft: () => Promise<UserPagesLocalDraftSnapshot | null>
  notifyError: (content: string) => void
}

function isSnapshotOfSettings(snapshot: string | null, settings: UserPagesSettings) {
  if (snapshot === null) return false
  try {
    return areSettingsEquivalent(JSON.parse(snapshot), settings)
  } catch {
    return false
  }
}

export interface SelectInitialSettingsInput {
  draft: UserPagesSettings | null
  published: UserPagesSettings | null
  revision?: string | null
  refName?: string
}

export function selectInitialSettings(
  state: SelectInitialSettingsInput,
  localDraft: UserPagesLocalDraftSnapshot | null,
) {
  const effectiveLocalDraft =
    localDraft && state.refName && localDraft.refName && localDraft.refName !== state.refName
      ? null
      : localDraft
  const serverSettings =
    isMeaningfulSettings(state.draft) && !(state.published && isEmptyDraftPlaceholder(state.draft))
      ? state.draft
      : state.published
  const localSettings = effectiveLocalDraft?.settings ?? null
  const serverBaseSnapshot = serverSettings ? JSON.stringify(serverSettings) : ''
  const hasServerRevision = typeof state.revision === 'string' && state.revision.length > 0
  const hasLocalRevision =
    typeof effectiveLocalDraft?.baseRevision === 'string' && effectiveLocalDraft.baseRevision.length > 0
  const revisionMatches = hasServerRevision && hasLocalRevision && effectiveLocalDraft.baseRevision === state.revision
  const canRecoverLocal = serverSettings
    ? !!effectiveLocalDraft && (revisionMatches || isSnapshotOfSettings(effectiveLocalDraft.baseSnapshot, serverSettings))
    : effectiveLocalDraft?.baseSnapshot === '' && (!hasServerRevision || !hasLocalRevision || revisionMatches)
  if (isMeaningfulSettings(localSettings) && canRecoverLocal && !areSettingsEquivalent(localSettings, serverSettings)) {
    return {
      settings: localSettings,
      source: 'draft',
      savedSettings: serverSettings,
      serverBaseSnapshot,
      dirty: true,
      conflict: null,
    } as const
  }
  if (serverSettings) {
    return {
      settings: serverSettings,
      source: areSettingsEquivalent(serverSettings, state.published) ? 'published' : 'draft',
      savedSettings: serverSettings,
      serverBaseSnapshot,
      dirty: false,
      conflict:
        isMeaningfulSettings(localSettings) && !areSettingsEquivalent(localSettings, serverSettings)
          ? effectiveLocalDraft
          : null,
    } as const
  }
  const settings = {
    version: 2,
    home: { mode: 'block', block: createDefaultProject() },
    pages: {},
  } as UserPagesSettings
  return {
    settings,
    source: 'default',
    savedSettings: null,
    serverBaseSnapshot,
    dirty: false,
    conflict: isMeaningfulSettings(localSettings) ? effectiveLocalDraft : null,
  } as const
}

function createSavedSnapshot(options: UseUserPageStateLoaderOptions) {
  try {
    return JSON.stringify(options.settings.value)
  } catch {
    options.settings.value = deepCloneJson(options.settings.value)
    if (!options.jsonSanitizedNotified.value) {
      options.jsonSanitizedNotified.value = true
      options.notifyError('部分配置项格式异常，已自动清理')
    }
    return JSON.stringify(options.settings.value)
  }
}

export function useUserPageStateLoader(options: UseUserPageStateLoaderOptions) {
  async function loadState(recoverLocal = true, refName?: string) {
    const requestedRef = refName ?? options.activeRef.value
    const [repo, localDraft] = await Promise.all([
      fetchMyUserPagesRepo(requestedRef),
      recoverLocal ? options.readLocalDraft() : null,
    ])
    options.activeRef.value = repo.activeRef || 'draft'
    options.activeCommitId.value = repo.activeCommitId
    options.publishedCommitId.value = repo.publishedCommitId
    options.refs.value = repo.refs
    options.loadedDraft.value = repo.activeSettings
    options.loadedPublished.value = repo.publishedSettings

    const selected = selectInitialSettings(
      {
        draft: repo.activeSettings,
        published: repo.publishedSettings,
        revision: repo.activeCommitId ?? '',
        refName: repo.activeRef,
      },
      recoverLocal ? localDraft : null,
    )
    options.localDraftConflict.value = selected.conflict
    options.localDraftBaseSnapshot.value = selected.serverBaseSnapshot
    options.settings.value = deepCloneJson(selected.settings)
    options.loadedFrom.value = selected.source

    options.lastSavedSnapshot.value = selected.savedSettings
      ? JSON.stringify(selected.savedSettings)
      : selected.dirty
        ? ''
        : createSavedSnapshot(options)
    if (!selected.conflict) {
      options.localDraftStorage.value = {
        settings: deepCloneJson(selected.settings),
        baseSnapshot: selected.serverBaseSnapshot,
        baseRevision: repo.activeCommitId ?? '',
        refName: repo.activeRef || 'draft',
        savedAt: Date.now(),
      }
    }
    options.isDirty.value = selected.dirty
    options.lastSavedAt.value = Date.now()
  }

  return { loadState }
}
