type MessageApiInjection = { success: (message: string) => void; error: (message: string) => void }
import type { ComputedRef } from 'vue'
import { computed, ref, watch } from 'vue'

import type { UserPagesSettings } from '@/domains/user-page/types'
import { getUserErrorMessage } from '@/shared/utils'

import { areSettingsEquivalent, deepCloneJson, estimateUtf8Bytes } from './editorHelpers'
import { collectFileRefsFromSettings, normalizeRichTextImagesFile } from './editorResources'
import { useUserPageAutoSave } from './useUserPageAutoSave'
import type { UserPageEditorCore } from './useUserPageEditorCore'
import { useUserPagePersistence } from './useUserPagePersistence'
import { readUserPagesLocalDraft, useUserPagesLocalDraftStorage } from './useUserPagesLocalDraftStorage'
import type { UserPagesLocalDraftSnapshot } from './useUserPagesLocalDraftStorage'
import { useUserPageStateLoader } from './useUserPageStateLoader'
import { validateRenderableUserPagesSettings, validateUserPagesSettings } from './validateUserPagesSettings'

interface UseUserPageEditorLifecycleOptions {
  core: UserPageEditorCore
  message: MessageApiInjection
  accountId: ComputedRef<number>
  maxConfigBytes: number
}

function createResourceApi(core: UserPageEditorCore, message: MessageApiInjection) {
  const fileRefs = computed(() => collectFileRefsFromSettings(core.settings.value))
  function normalizeRichTextImagesFileAndNotify() {
    normalizeRichTextImagesFile(core.settings.value, core.blocks.ensurePropsObject)
    message.success('已整理富文本图片引用')
  }
  return { fileRefs, normalizeRichTextImagesFile: normalizeRichTextImagesFileAndNotify }
}

function createInitializer(core: UserPageEditorCore, loadState: () => Promise<void>) {
  return async () => {
    core.isLoading.value = true
    core.loadStatus.value = 'loading'
    core.error.value = null
    try {
      await loadState()
      core.clearHistory()
      core.loadStatus.value = 'ready'
    } catch (error) {
      core.error.value = getUserErrorMessage(error, '加载主页配置失败，请重试')
      core.loadStatus.value = 'error'
    } finally {
      core.isLoading.value = false
    }
  }
}

export function useUserPageEditorLifecycle(options: UseUserPageEditorLifecycleOptions) {
  const { core, message, maxConfigBytes } = options
  const versionConflict = ref(false)
  const jsonSanitizedNotified = ref(false)
  const localDraftStorage = useUserPagesLocalDraftStorage(options.accountId)
  const localDraftConflict = ref<UserPagesLocalDraftSnapshot | null>(null)
  const localDraftBaseSnapshot = ref('')
  watch(
    core.settings,
    (settings) => {
      if (core.isLoading.value || localDraftConflict.value) return
      localDraftStorage.value = {
        settings: deepCloneJson(settings),
        baseSnapshot: localDraftBaseSnapshot.value,
        baseRevision: core.activeCommitId.value ?? '',
        refName: core.activeRef.value,
        savedAt: Date.now(),
      }
    },
    { deep: true },
  )
  const loader = useUserPageStateLoader({
    activeRef: core.activeRef,
    activeCommitId: core.activeCommitId,
    publishedCommitId: core.publishedCommitId,
    refs: core.refs,
    settings: core.settings,
    loadedDraft: core.loadedDraft,
    loadedPublished: core.loadedPublished,
    loadedFrom: core.loadedFrom,
    isDirty: core.isDirty,
    lastSavedAt: core.lastSavedAt,
    lastSavedSnapshot: core.lastSavedSnapshot,
    jsonSanitizedNotified,
    localDraftStorage,
    localDraftConflict,
    localDraftBaseSnapshot,
    readLocalDraft: async () => readUserPagesLocalDraft(options.accountId.value),
    notifyError: message.error,
  })
  const persistence = useUserPagePersistence({
    activeRef: core.activeRef,
    activeCommitId: core.activeCommitId,
    publishedCommitId: core.publishedCommitId,
    refs: core.refs,
    conflict: versionConflict,
    loadedDraft: core.loadedDraft,
    settings: core.settings,
    loadedPublished: core.loadedPublished,
    loadedFrom: core.loadedFrom,
    isSaving: core.isSaving,
    isDirty: core.isDirty,
    lastSavedAt: core.lastSavedAt,
    lastSavedSnapshot: core.lastSavedSnapshot,
    localDraftStorage,
    localDraftConflict,
    localDraftBaseSnapshot,
    maxConfigBytes,
    history: { batch: core.batchHistory, clear: core.clearHistory },
    validateForPublish: validateRenderableUserPagesSettings,
    loadState: loader.loadState,
    restoreSnapshot: (snapshot) => {
      const restored = JSON.parse(snapshot) as UserPagesSettings
      core.settings.value = restored
      core.blocks.clearSelection()
      localDraftStorage.value = {
        settings: deepCloneJson(restored),
        baseSnapshot: localDraftBaseSnapshot.value,
        baseRevision: core.activeCommitId.value ?? '',
        savedAt: Date.now(),
      }
      core.isDirty.value = snapshot !== core.lastSavedSnapshot.value
      core.lastSavedAt.value = Date.now()
    },
    notify: { success: message.success, error: message.error },
  })
  const autoSave = useUserPageAutoSave({
    conflict: versionConflict,
    settings: core.settings,
    isLoading: core.isLoading,
    isSaving: core.isSaving,
    isDirty: core.isDirty,
    lastSavedAt: core.lastSavedAt,
    lastSavedSnapshot: core.lastSavedSnapshot,
    error: core.error,
    jsonSanitizedNotified,
    validateAll: validateRenderableUserPagesSettings,
    saveDraft: async () => persistence.saveDraftInternal(true),
    notifyError: message.error,
  })
  const resources = createResourceApi(core, message)
  const configBytes = computed(() => {
    try {
      return estimateUtf8Bytes(JSON.stringify(core.settings.value))
    } catch {
      return maxConfigBytes
    }
  })
  const configBytesPercent = computed(() => Math.min(100, Math.round((configBytes.value / maxConfigBytes) * 100)))
  const hasUnpublishedChanges = computed(() => {
    if (!core.loadedPublished.value) return true
    if (core.activeCommitId.value && core.publishedCommitId.value && core.activeCommitId.value === core.publishedCommitId.value && !core.isDirty.value) {
      return false
    }
    return !areSettingsEquivalent(core.settings.value, core.loadedPublished.value)
  })

  function restoreConflictingLocalDraft() {
    const conflict = localDraftConflict.value
    if (!conflict) return
    localDraftConflict.value = null
    core.settings.value = deepCloneJson(conflict.settings)
    core.blocks.clearSelection()
    core.clearHistory()
    core.isDirty.value = true
    localDraftStorage.value = {
      settings: deepCloneJson(core.settings.value),
      baseSnapshot: localDraftBaseSnapshot.value,
      baseRevision: core.activeCommitId.value ?? '',
      savedAt: Date.now(),
    }
    core.lastSavedAt.value = Date.now()
    message.success('已恢复本地修改')
  }

  function discardConflictingLocalDraft() {
    if (!localDraftConflict.value) return
    localDraftConflict.value = null
    localDraftStorage.value = {
      settings: deepCloneJson(core.settings.value),
      baseSnapshot: localDraftBaseSnapshot.value,
      baseRevision: core.activeCommitId.value ?? '',
      savedAt: Date.now(),
    }
    message.success('已放弃本地修改')
  }

  return {
    ...createLifecycleResult(
      core,
      persistence,
      autoSave,
      resources,
      configBytes,
      configBytesPercent,
      hasUnpublishedChanges,
      createInitializer(core, async () => {
        await loader.loadState()
        versionConflict.value = false
      }),
    ),
    versionConflict,
    localDraftConflict,
    restoreConflictingLocalDraft,
    discardConflictingLocalDraft,
  }
}

function createLifecycleResult(
  core: UserPageEditorCore,
  persistence: ReturnType<typeof useUserPagePersistence>,
  autoSave: ReturnType<typeof useUserPageAutoSave>,
  resources: ReturnType<typeof createResourceApi>,
  configBytes: ComputedRef<number>,
  configBytesPercent: ComputedRef<number>,
  hasUnpublishedChanges: ComputedRef<boolean>,
  init: () => Promise<void>,
) {
  return {
    loadedDraft: core.loadedDraft,
    loadedPublished: core.loadedPublished,
    loadedFromLabel: core.loadedFromLabel,
    autoSaveEnabled: autoSave.autoSaveEnabled,
    isDirty: core.isDirty,
    isAutoSaving: autoSave.isAutoSaving,
    hasSyncError: autoSave.hasSyncError,
    saveStatusText: autoSave.saveStatusText,
    hasUnpublishedChanges,
    lastSavedSnapshot: core.lastSavedSnapshot,
    liveValidationIssues: autoSave.liveValidationIssues,
    ...resources,
    publishModal: persistence.publishModal,
    publishCheckIssues: persistence.publishCheckIssues,
    publishCheckWarnings: persistence.publishCheckWarnings,
    publishCheckBytes: persistence.publishCheckBytes,
    publishError: persistence.publishError,
    openPublishModal: persistence.openPublishModal,
    confirmPublish: persistence.confirmPublish,
    saveDraft: persistence.saveDraft,
    saveDraftInternal: persistence.saveDraftInternal,
    switchBranch: persistence.switchBranch,
    createBranch: persistence.createBranch,
    deleteBranch: persistence.deleteBranch,
    resetActiveBranch: persistence.resetActiveBranch,
    publishCommitOrRef: persistence.publishCommitOrRef,
    discardLocalChanges: persistence.discardLocalChanges,
    configBytes,
    configBytesPercent,
    validateAll: validateUserPagesSettings,
    init,
    destroy: autoSave.destroy,
  }
}
