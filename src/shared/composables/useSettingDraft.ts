import { computed, ref, type Ref, watch } from 'vue'

import { useUnsavedChangesGuard } from './useUnsavedChangesGuard'

export interface UseSettingDraftOptions<T extends object> {
  source: () => Partial<T> | null | undefined
  normalize: (raw?: Partial<T> | null) => T
  canEdit?: () => boolean
  onSave: (payload: T) => Promise<boolean | void>
  guardMessage?: string
}

function clonePlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export function useSettingDraft<T extends object>(options: UseSettingDraftOptions<T>) {
  const canEdit = computed(() => (options.canEdit ? options.canEdit() : true))

  const initial = options.normalize(options.source())
  const draft = ref(clonePlain(initial)) as Ref<T>
  const base = ref(clonePlain(initial)) as Ref<T>
  const isSaving = ref(false)

  const isDirty = computed(() => {
    if (!canEdit.value) return false
    return JSON.stringify(options.normalize(draft.value)) !== JSON.stringify(base.value)
  })

  if (options.guardMessage) {
    useUnsavedChangesGuard(() => isDirty.value, options.guardMessage)
  }

  function syncFromSource(raw?: Partial<T> | null, force = false) {
    const incoming = options.normalize(raw)
    if (force || !isDirty.value) {
      draft.value = clonePlain(incoming)
      base.value = clonePlain(incoming)
      return
    }

    // 字段级增量合并：仅保留本地已修改的脏字段，其余未动字段自动吸纳外部最新值（防止 keepMounted 陈旧草稿覆盖）
    const currentDraft = clonePlain(draft.value) as Record<string, unknown>
    const currentBase = clonePlain(base.value) as Record<string, unknown>
    const incomingRecord = incoming as Record<string, unknown>
    const nextDraft = clonePlain(currentDraft)

    for (const key of Object.keys(incomingRecord)) {
      if (JSON.stringify(currentDraft[key]) === JSON.stringify(currentBase[key])) {
        nextDraft[key] = clonePlain(incomingRecord[key])
      }
    }

    draft.value = nextDraft as T
    base.value = clonePlain(incoming)
  }

  watch(
    () => JSON.stringify(options.source() ?? null),
    () => {
      syncFromSource(options.source(), false)
    },
  )

  function resetDraft() {
    draft.value = clonePlain(base.value)
  }

  async function saveDraft(): Promise<boolean> {
    const payload = options.normalize(draft.value)
    isSaving.value = true
    try {
      const result = await options.onSave(payload)
      if (result === false) {
        return false
      }
      draft.value = clonePlain(payload)
      base.value = clonePlain(payload)
      return true
    } finally {
      isSaving.value = false
    }
  }

  return {
    draft,
    base,
    canEdit,
    isDirty,
    isSaving,
    syncFromSource,
    resetDraft,
    saveDraft,
  }
}
