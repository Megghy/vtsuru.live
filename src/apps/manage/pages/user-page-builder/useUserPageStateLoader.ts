import type { Ref } from 'vue'

import { fetchMyUserPagesState } from '@/domains/user-page/api'
import type { UserPagesSettings } from '@/domains/user-page/types'

import { areSettingsEquivalent, deepCloneJson } from './editorHelpers'
import { createDefaultProject, isEmptyDraftPlaceholder, isMeaningfulSettings } from './editorPageConfig'
import type { UserPagesLocalDraftSnapshot } from './useUserPagesLocalDraftStorage'

interface UseUserPageStateLoaderOptions {
  revision: Ref<string>
  settings: Ref<UserPagesSettings>
  loadedDraft: Ref<UserPagesSettings | null>
  loadedPublished: Ref<UserPagesSettings | null>
  loadedRollback: Ref<UserPagesSettings | null>
  loadedFrom: Ref<'draft' | 'published' | 'default'>
  rollbackAvailable: Ref<boolean>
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

export function selectInitialSettings(
  state: Omit<Awaited<ReturnType<typeof fetchMyUserPagesState>>, 'revision'> & { revision?: string },
  localDraft: UserPagesLocalDraftSnapshot | null,
) {
  const serverSettings =
    isMeaningfulSettings(state.draft) && !(state.published && isEmptyDraftPlaceholder(state.draft))
      ? state.draft
      : state.published
  const localSettings = localDraft?.settings ?? null
  const serverBaseSnapshot = serverSettings ? JSON.stringify(serverSettings) : ''
  const hasServerRevision = typeof state.revision === 'string' && state.revision.length > 0
  const hasLocalRevision = typeof localDraft?.baseRevision === 'string' && localDraft.baseRevision.length > 0
  const revisionMatches = hasServerRevision && hasLocalRevision && localDraft.baseRevision === state.revision
  const canRecoverLocal = serverSettings
    ? !!localDraft && (revisionMatches || isSnapshotOfSettings(localDraft.baseSnapshot, serverSettings))
    : localDraft?.baseSnapshot === '' && (!hasServerRevision || !hasLocalRevision || revisionMatches)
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
          ? localDraft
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
    conflict: isMeaningfulSettings(localSettings) ? localDraft : null,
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
  async function loadState(recoverLocal = true) {
    const [state, localDraft] = await Promise.all([
      fetchMyUserPagesState(),
      recoverLocal ? options.readLocalDraft() : null,
    ])
    options.revision.value = state.revision
    options.loadedDraft.value = state.draft
    options.loadedPublished.value = state.published
    options.loadedRollback.value = state.rollback
    options.rollbackAvailable.value = !!state.rollback

    const selected = selectInitialSettings(state, localDraft)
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
        baseRevision: state.revision,
        savedAt: Date.now(),
      }
    }
    options.isDirty.value = selected.dirty
    options.lastSavedAt.value = Date.now()
  }

  return { loadState }
}
