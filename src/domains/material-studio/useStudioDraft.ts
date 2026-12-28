import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'

import { useAccount } from '@/api/account'
import { formatUserError, toast } from '@/shared/utils'

import { loadStudioDraft, saveStudioDraft } from './assetBoxStore'
import type { OverlayTransform } from './types'

export function asRecord(raw: unknown): Record<string, unknown> | null {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null
}

export function asString(raw: unknown, fallback: string): string {
  return typeof raw === 'string' ? raw : fallback
}

export function asNullableString(raw: unknown, fallback: string | null): string | null {
  if (raw === null) return null
  return typeof raw === 'string' ? raw : fallback
}

export function asBoolean(raw: unknown, fallback: boolean): boolean {
  return typeof raw === 'boolean' ? raw : fallback
}

export function asFiniteNumber(raw: unknown, fallback: number, min?: number, max?: number): number {
  const num = typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback
  if (min !== undefined && num < min) return min
  if (max !== undefined && num > max) return max
  return num
}

export function asOneOf<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  return typeof raw === 'string' && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback
}

export function asStringArray(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return [...fallback]
  return raw.filter((item): item is string => typeof item === 'string')
}

export function sanitizeOverlay(raw: unknown, defaults: OverlayTransform): OverlayTransform {
  const obj = asRecord(raw)
  if (!obj) return { ...defaults }
  return {
    assetId: asNullableString(obj.assetId, defaults.assetId),
    side: asOneOf(obj.side, ['left', 'right'] as const, defaults.side),
    scale: asFiniteNumber(obj.scale, defaults.scale, 0.2, 3),
    offsetX: asFiniteNumber(obj.offsetX, defaults.offsetX, -1000, 1000),
    offsetY: asFiniteNumber(obj.offsetY, defaults.offsetY, -1000, 1000),
    opacity: asFiniteNumber(obj.opacity, defaults.opacity, 0, 1),
  }
}

export interface StudioDraftSession {
  key: string
  accountId: number | null
  isCurrent: () => boolean
}

export interface UseStudioDraftOptions<T> {
  studioId: string
  createDefault: () => T
  sanitize: (raw: unknown, defaults: T) => T
  debounceMs?: number
  onLoaded?: (state: {
    draft: T
    hasSavedDraft: boolean
    accountId: number | null
    isCurrent: () => boolean
  }) => void | Promise<void>
}

export function useStudioDraft<T>(options: UseStudioDraftOptions<T>) {
  const accountInfo = useAccount()
  const draft = ref(options.createDefault()) as Ref<T>
  const hasLoadedDraft = ref(false)
  const hasSavedDraft = ref(false)
  const loadFailed = ref(false)
  const debounceMs = options.debounceMs ?? 450

  const currentStorageKey = computed(() => {
    const accountId = accountInfo.value?.id
    const ns = accountId ? `u${accountId}` : 'uguest'
    return `studio:draft:${ns}:${options.studioId}`
  })

  let activeKey = ''
  let loadSeq = 0
  let isHydrating = false
  let saveTimer: ReturnType<typeof setTimeout> | undefined
  let pendingKey: string | null = null
  let pendingSnapshot: T | undefined

  function clearSaveTimer() {
    if (saveTimer !== undefined) {
      clearTimeout(saveTimer)
      saveTimer = undefined
    }
  }

  async function persistSnapshot(key: string, snapshot: T) {
    try {
      await saveStudioDraft(key, snapshot)
    } catch (error) {
      toast.error(formatUserError('保存草稿失败，请检查浏览器存储空间', error))
    }
  }

  function flushPending(expectedKey?: string) {
    clearSaveTimer()
    if (!pendingKey || pendingSnapshot === undefined) return
    if (expectedKey !== undefined && pendingKey !== expectedKey) {
      pendingKey = null
      pendingSnapshot = undefined
      return
    }
    const key = pendingKey
    const snapshot = pendingSnapshot
    pendingKey = null
    pendingSnapshot = undefined
    void persistSnapshot(key, snapshot)
  }

  function isDraftSessionCurrent(expectedSeq = loadSeq, expectedKey = currentStorageKey.value, expectedAccountId: number | null = accountInfo.value?.id ?? null): boolean {
    return (
      expectedSeq === loadSeq &&
      activeKey === expectedKey &&
      currentStorageKey.value === expectedKey &&
      (accountInfo.value?.id ?? null) === expectedAccountId
    )
  }

  function getDraftSession(): StudioDraftSession {
    const seq = loadSeq
    const key = currentStorageKey.value
    const accountId = accountInfo.value?.id ?? null
    return {
      key,
      accountId,
      isCurrent: () => isDraftSessionCurrent(seq, key, accountId),
    }
  }

  async function loadForCurrentKey() {
    const key = currentStorageKey.value
    const accountId = accountInfo.value?.id ?? null
    const seq = ++loadSeq
    hasLoadedDraft.value = false
    loadFailed.value = false
    isHydrating = true

    const defaults = options.createDefault()
    try {
      const saved = await loadStudioDraft<unknown>(key)
      if (seq !== loadSeq) return
      if (saved !== null) {
        draft.value = options.sanitize(saved, defaults)
        hasSavedDraft.value = true
      } else {
        draft.value = defaults
        hasSavedDraft.value = false
      }
      activeKey = key
      hasLoadedDraft.value = true
    } catch (error) {
      if (seq !== loadSeq) return
      console.warn(`[material-studio] 读取草稿失败: ${key}`, error)
      toast.error(formatUserError('读取本地草稿失败', error))
      draft.value = defaults
      hasSavedDraft.value = false
      loadFailed.value = true
      activeKey = key
      hasLoadedDraft.value = true
    } finally {
      await nextTick()
      if (seq === loadSeq) {
        isHydrating = false
      }
    }

    const isCurrent = () => isDraftSessionCurrent(seq, key, accountId)
    if (!isCurrent()) return
    await options.onLoaded?.({
      draft: draft.value,
      hasSavedDraft: hasSavedDraft.value,
      accountId,
      isCurrent,
    })
  }

  watch(
    draft,
    (val) => {
      if (!hasLoadedDraft.value || isHydrating || loadFailed.value || !activeKey) return
      const targetKey = activeKey
      try {
        pendingSnapshot = JSON.parse(JSON.stringify(val)) as T
      } catch {
        return
      }
      pendingKey = targetKey
      clearSaveTimer()
      saveTimer = setTimeout(() => {
        if (pendingKey === targetKey) {
          flushPending(targetKey)
        }
      }, debounceMs)
    },
    { deep: true },
  )

  watch(currentStorageKey, () => {
    flushPending()
    void loadForCurrentKey()
  })

  onMounted(() => {
    void loadForCurrentKey()
  })

  onBeforeUnmount(() => {
    flushPending(currentStorageKey.value)
    loadSeq++
    activeKey = ''
  })

  return {
    draft,
    hasLoadedDraft,
    hasSavedDraft,
    storageKey: currentStorageKey,
    reload: loadForCurrentKey,
    isDraftSessionCurrent: () => isDraftSessionCurrent(),
    getDraftSession,
  }
}
