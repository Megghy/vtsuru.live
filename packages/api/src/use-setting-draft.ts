import { create } from 'mutative'
import { useCallback, useState } from 'react'

export interface UseSettingDraftOptions<T extends object> {
  source: T | null | undefined
  normalize: (raw: T | null | undefined) => T
  canEdit?: boolean
  onSave: (normalized: T) => Promise<boolean | void>
}

export interface UseSettingDraftResult<T extends object> {
  draft: T
  base: T
  canEdit: boolean
  isDirty: boolean
  isSaving: boolean
  updateDraft: (recipe: (draft: T) => void) => void
  replaceDraft: (next: T) => void
  resetDraft: () => void
  saveDraft: () => Promise<boolean>
}

function stableEquals(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  return JSON.stringify(a) === JSON.stringify(b)
}

export function rebaseDraftWithIncoming<T extends object>(
  currentDraft: T,
  currentBase: T,
  incoming: T,
): T {
  const keys = new Set<keyof T>([
    ...(Object.keys(incoming) as Array<keyof T>),
    ...(Object.keys(currentDraft) as Array<keyof T>),
  ])

  return create(currentDraft, (draft) => {
    const mutable = draft as Record<string, unknown>
    const baseRecord = currentBase as Record<string, unknown>
    const incomingRecord = incoming as Record<string, unknown>
    const currentRecord = currentDraft as Record<string, unknown>

    for (const key of keys) {
      const k = String(key)
      const isFieldClean = stableEquals(currentRecord[k], baseRecord[k])
      if (isFieldClean) {
        mutable[k] = structuredClone(incomingRecord[k])
      }
    }
  })
}

export function useSettingDraft<T extends object>(
  options: UseSettingDraftOptions<T>,
): UseSettingDraftResult<T> {
  const { source, normalize, canEdit = true, onSave } = options
  const incoming = normalize(source)
  const incomingSignature = JSON.stringify(incoming)

  const [state, setState] = useState<{ signature: string; base: T; draft: T }>(() => ({
    signature: incomingSignature,
    base: incoming,
    draft: incoming,
  }))
  const [isSaving, setIsSaving] = useState(false)

  // React 19 pattern: adjust state during render when upstream snapshot changes
  if (state.signature !== incomingSignature) {
    const prevDirty = !stableEquals(normalize(state.draft), state.base)
    setState({
      signature: incomingSignature,
      base: incoming,
      draft: prevDirty ? rebaseDraftWithIncoming(state.draft, state.base, incoming) : incoming,
    })
  }

  const normalizedDraft = normalize(state.draft)
  const isDirty = !stableEquals(normalizedDraft, state.base)

  const updateDraft = useCallback((recipe: (draft: T) => void) => {
    setState((prev) => ({
      ...prev,
      draft: create(prev.draft, recipe),
    }))
  }, [])

  const replaceDraft = useCallback((next: T) => {
    setState((prev) => ({
      ...prev,
      draft: next,
    }))
  }, [])

  const resetDraft = useCallback(() => {
    setState((prev) => ({
      ...prev,
      draft: prev.base,
    }))
  }, [])

  const saveDraft = useCallback(async () => {
    if (!canEdit || isSaving) return false
    const payload = normalize(state.draft)
    setIsSaving(true)
    try {
      const result = await onSave(payload)
      if (result === false) {
        return false
      }
      setState({
        signature: JSON.stringify(payload),
        base: payload,
        draft: payload,
      })
      return true
    } finally {
      setIsSaving(false)
    }
  }, [canEdit, isSaving, normalize, onSave, state.draft])

  return {
    draft: state.draft,
    base: state.base,
    canEdit,
    isDirty,
    isSaving,
    updateDraft,
    replaceDraft,
    resetDraft,
    saveDraft,
  }
}
