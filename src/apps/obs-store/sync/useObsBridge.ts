import { computed, onActivated, onDeactivated, onScopeDispose, ref, toValue, watch } from 'vue'
import type { Ref } from 'vue'
import { useRoute } from 'vue-router'

import { useAccount } from '@/api/account'
import type { ResponseObsSyncState } from '@/api/generated/model'
import { getObsSyncState, ObsSyncConflict, updateObsSyncState } from '@/api/obs-store'
import { parsePositiveId } from '@/shared/obs/obsUrl'
import { getUserErrorMessage } from '@/shared/utils'

import { useRealtimeTopic } from '@/shared/realtime'

import { isObsSyncChannel, type ObsBridgeOptions } from '.'
import { useObsStoreLocalPreview } from './previewContext'

const localPreviewActionBus = new Map<string, Set<(action: unknown) => void>>()
const localPreviewStateBus = new Map<
  string,
  {
    state: Record<string, unknown> | null
    listeners: Set<(next: Record<string, unknown>) => void>
  }
>()

function clonePlainState<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function subscribeLocalPreviewState(
  topic: string,
  handler: (next: Record<string, unknown>) => void,
): { initialState: Record<string, unknown> | null; unsubscribe: () => void } {
  let entry = localPreviewStateBus.get(topic)
  if (!entry) {
    entry = { state: null, listeners: new Set() }
    localPreviewStateBus.set(topic, entry)
  }
  entry.listeners.add(handler)
  return {
    initialState: entry.state ? clonePlainState(entry.state) : null,
    unsubscribe: () => {
      const current = localPreviewStateBus.get(topic)
      if (!current) return
      current.listeners.delete(handler)
      if (current.listeners.size === 0) localPreviewStateBus.delete(topic)
    },
  }
}

function publishLocalPreviewState(topic: string, nextState: Record<string, unknown>) {
  let entry = localPreviewStateBus.get(topic)
  if (!entry) {
    entry = { state: null, listeners: new Set() }
    localPreviewStateBus.set(topic, entry)
  }
  const cloned = clonePlainState(nextState)
  entry.state = cloned
  for (const listener of entry.listeners) listener(clonePlainState(cloned))
}

function subscribeLocalPreviewAction(topic: string, handler: (action: unknown) => void) {
  let listeners = localPreviewActionBus.get(topic)
  if (!listeners) {
    listeners = new Set()
    localPreviewActionBus.set(topic, listeners)
  }
  listeners.add(handler)
  return () => {
    const current = localPreviewActionBus.get(topic)
    if (!current) return
    current.delete(handler)
    if (current.size === 0) localPreviewActionBus.delete(topic)
  }
}

function publishLocalPreviewAction(topic: string, action: unknown) {
  const listeners = localPreviewActionBus.get(topic)
  if (!listeners) return
  for (const listener of listeners) listener(action)
}

export function useObsBridge<TState extends Record<string, any>, TAction = unknown>(options: ObsBridgeOptions<TState>) {
  const account = useAccount()
  const route = useRoute()
  const localPreviewEnabled = useObsStoreLocalPreview()
  const writable = options.role !== 'viewer'
  const userId = computed(
    () =>
      toValue(options.userId) ??
      (writable ? account.value.id : Number(parsePositiveId(route?.query.id)) || account.value.id) ??
      0,
  )
  const isLocalPreview = computed(() => localPreviewEnabled.value && !userId.value)
  const channelId = computed(() => toValue(options.channelId) || 'default')
  const localPreviewTopic = computed(() => `vtsuru:obs:preview:${options.componentId}:${channelId.value}`)
  const channelName = computed(() =>
    isLocalPreview.value
      ? localPreviewTopic.value
      : `vtsuru:obs:${userId.value}:${options.componentId}:${channelId.value}`,
  )
  const storageKey = computed(
    () => `${options.storageKeyPrefix || 'vtsuru_obs_state'}:${userId.value}:${options.componentId}:${channelId.value}`,
  )
  const state = ref(structuredClone(options.defaultState)) as Ref<TState>
  const currentHash = ref('')
  const isSyncing = ref(false)
  const isReady = ref(false)
  const lastSyncError = ref(false)
  const errorMessage = ref('')
  const hasPendingChanges = ref(false)
  const actionHandlers = new Set<(action: TAction) => void>()
  let generation = 0
  let revision = 0
  let lastUpdatedAt = 0
  let pending: Partial<TState> = {}
  let channel: BroadcastChannel | undefined
  let unsubscribeLocalPreviewAction: (() => void) | undefined
  let unsubscribeLocalPreviewState: (() => void) | undefined
  let writeTask: Promise<void> | undefined
  let debounceTimer: ReturnType<typeof setTimeout> | undefined
  let fallbackPollTimer: ReturnType<typeof setInterval> | undefined
  let destroyed = false
  let active = true

  function saveLocal() {
    if (options.persist === false) return
    // Storage quotas/private-mode restrictions must not stop server synchronization.
    try {
      localStorage.setItem(storageKey.value, JSON.stringify(state.value))
    } catch (error) {
      console.warn('OBS 本地缓存不可用', error)
    }
  }
  function parseSnapshotData(raw: string): Partial<TState> | null {
    try {
      const parsed: unknown = JSON.parse(raw)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
      return parsed as Partial<TState>
    } catch (error) {
      console.warn('OBS 云端状态解析失败，已忽略损坏快照', error)
      return null
    }
  }
  function apply(snapshot: ResponseObsSyncState, fromPush = false) {
    if (fromPush && (!active || destroyed)) return
    if (snapshot.updatedAt && lastUpdatedAt > 0 && snapshot.updatedAt < lastUpdatedAt) return
    if (fromPush && snapshot.hash && snapshot.hash === currentHash.value && isReady.value) return
    if (snapshot.updatedAt && snapshot.updatedAt > lastUpdatedAt) {
      lastUpdatedAt = snapshot.updatedAt
    }
    if (fromPush) {
      revision++
    }
    currentHash.value = snapshot.hash
    if (snapshot.changed && snapshot.data) {
      const parsed = parseSnapshotData(snapshot.data)
      if (parsed) {
        state.value = { ...structuredClone(options.defaultState), ...parsed, ...pending }
      }
    }
    isReady.value = true
    saveLocal()
  }
  function fail(error: unknown) {
    lastSyncError.value = true
    errorMessage.value = getUserErrorMessage(error, '状态同步失败，请稍后重试')
  }
  async function poll(epoch = generation) {
    if (
      !active ||
      !userId.value ||
      !isObsSyncChannel(channelId.value) ||
      writeTask ||
      destroyed ||
      Object.keys(pending).length
    )
      return
    const requestedRevision = revision
    try {
      const snapshot = await getObsSyncState(options.componentId, channelId.value, currentHash.value, userId.value)
      if (!active || epoch !== generation || writeTask || requestedRevision !== revision) return
      apply(snapshot)
      lastSyncError.value = false
      errorMessage.value = ''
    } catch (error) {
      if (epoch === generation) fail(error)
    }
  }
  async function flush(epoch: number, owner: number, targetChannel: string) {
    isSyncing.value = true
    try {
      if (!isReady.value) {
        const snapshot = await getObsSyncState(options.componentId, targetChannel, undefined, owner)
        if (epoch !== generation) return
        apply(snapshot)
      }
      let conflicts = 0
      let lastSentPayload = ''
      while (Object.keys(pending).length) {
        if (epoch !== generation) return
        const patch = pending
        pending = {}
        const serialized = JSON.stringify(state.value)
        if (serialized === lastSentPayload && currentHash.value) {
          continue
        }
        try {
          const snapshot = await updateObsSyncState(
            options.componentId,
            targetChannel,
            serialized,
            currentHash.value,
          )
          if (epoch !== generation) return
          lastSentPayload = serialized
          currentHash.value = snapshot.hash
          if (snapshot.updatedAt && snapshot.updatedAt > lastUpdatedAt) {
            lastUpdatedAt = snapshot.updatedAt
          }
          conflicts = 0
          channel?.postMessage({ type: 'refresh' })
        } catch (error) {
          if (epoch !== generation) return
          pending = { ...patch, ...pending }
          if (!(error instanceof ObsSyncConflict) || ++conflicts > 3) throw error
          lastSentPayload = ''
          apply(error.snapshot)
        }
      }
      lastSyncError.value = false
      errorMessage.value = ''
      hasPendingChanges.value = Object.keys(pending).length > 0
      saveLocal()
    } catch (error) {
      if (epoch === generation) fail(error)
    } finally {
      if (epoch === generation) isSyncing.value = false
    }
  }
  function clearDebounceTimer() {
    if (debounceTimer !== undefined) {
      clearTimeout(debounceTimer)
      debounceTimer = undefined
    }
  }
  async function retry() {
    clearDebounceTimer()
    if (destroyed) return Promise.resolve()
    if (!writable) return poll()
    if (writeTask || !userId.value || !isObsSyncChannel(channelId.value)) return writeTask ?? Promise.resolve()
    const epoch = generation
    writeTask = flush(epoch, userId.value, channelId.value).finally(() => {
      if (epoch === generation) writeTask = undefined
    })
    return writeTask
  }
  function applyLocalPatch(value: Partial<TState> | ((previous: TState) => Partial<TState>)) {
    if (destroyed || !writable) throw new Error('请登录后修改自己的组件配置')
    if (isLocalPreview.value) {
      revision++
      const patch = typeof value === 'function' ? value(state.value) : value
      const next = { ...state.value, ...patch }
      state.value = next
      publishLocalPreviewState(localPreviewTopic.value, next)
      return true
    }
    if (!userId.value || userId.value !== account.value.id) throw new Error('请登录后修改自己的组件配置')
    revision++
    const patch = typeof value === 'function' ? value(state.value) : value
    pending = { ...pending, ...patch }
    hasPendingChanges.value = true
    state.value = { ...state.value, ...patch }
    return false
  }
  // This boundary intentionally throws synchronously so button handlers and callers can reject invalid writes immediately.
  // eslint-disable-next-line ts/promise-function-async
  function updateState(value: Partial<TState> | ((previous: TState) => Partial<TState>)) {
    const handledLocally = applyLocalPatch(value)
    if (handledLocally) return Promise.resolve()
    return retry()
  }
  function updateStateDebounced(value: Partial<TState> | ((previous: TState) => Partial<TState>), delayMs = 280) {
    const handledLocally = applyLocalPatch(value)
    if (handledLocally) return
    clearDebounceTimer()
    debounceTimer = setTimeout(() => {
      debounceTimer = undefined
      void retry()
    }, delayMs)
  }
  function sendAction(action: TAction) {
    if (!writable) throw new Error('展示页不能发送控制操作')
    if (isLocalPreview.value) {
      publishLocalPreviewAction(localPreviewTopic.value, action)
      return
    }
    if (realtimeTopic.value) {
      void publishRealtimeEvent('Action', action).catch(() => {
        channel?.postMessage({ type: 'action', action })
      })
      return
    }
    channel?.postMessage({ type: 'action', action })
  }
  function onAction(handler: (action: TAction) => void) {
    actionHandlers.add(handler)
    return () => actionHandlers.delete(handler)
  }
  const realtimeTopic = computed(() =>
    userId.value && isObsSyncChannel(channelId.value)
      ? `obs-store:state:${userId.value}:${options.componentId}:${channelId.value}`
      : '',
  )
  const { status: realtimeStatus, on: onRealtimeEvent, publish: publishRealtimeEvent } = useRealtimeTopic(realtimeTopic)
  onRealtimeEvent<ResponseObsSyncState>('StateChanged', (snapshot) => {
    if (snapshot && active && !destroyed && !writeTask && !Object.keys(pending).length) {
      apply(snapshot, true)
    }
  })
  onRealtimeEvent<TAction>('Action', (action) => {
    if (!active || destroyed) return
    actionHandlers.forEach((handler) => handler(action))
  })

  function stopFallbackPoll() {
    if (fallbackPollTimer !== undefined) {
      clearInterval(fallbackPollTimer)
      fallbackPollTimer = undefined
    }
  }
  function syncFallbackPoll() {
    stopFallbackPoll()
    if (
      destroyed ||
      !active ||
      isLocalPreview.value ||
      !userId.value ||
      !isObsSyncChannel(channelId.value) ||
      realtimeStatus.value.connected
    ) {
      return
    }
    fallbackPollTimer = setInterval(() => {
      void poll()
    }, 15_000)
  }
  watch([() => realtimeStatus.value.connected, userId, channelId, isLocalPreview], ([connected], [wasConnected]) => {
    syncFallbackPoll()
    if (connected && wasConnected === false && active && !destroyed && !isLocalPreview.value && userId.value) {
      void poll()
    }
  })

  function flushDetachedPending(targetChannel: string, payload: string, baseHash: string, prevTask?: Promise<void>) {
    const run = async () => {
      if (prevTask) {
        await prevTask.catch(() => {})
      }
      await updateObsSyncState(options.componentId, targetChannel, payload, baseHash)
    }
    void run().catch(() => {})
  }

  function cleanup() {
    generation++
    clearDebounceTimer()
    stopFallbackPoll()
    channel?.close()
    channel = undefined
    unsubscribeLocalPreviewAction?.()
    unsubscribeLocalPreviewAction = undefined
    unsubscribeLocalPreviewState?.()
    unsubscribeLocalPreviewState = undefined
    writeTask = undefined
  }
  async function refresh(epoch = generation) {
    await poll(epoch)
  }

  function pausePolling() {
    active = false
    stopFallbackPoll()
  }

  function resumePolling() {
    if (destroyed || active) return
    active = true
    syncFallbackPoll()
    if (userId.value) void refresh(generation)
  }
  watch(
    [userId, channelId, isLocalPreview],
    (_next, prev) => {
      if (
        prev &&
        debounceTimer !== undefined &&
        writable &&
        !prev[2] &&
        prev[0] &&
        prev[0] === account.value.id &&
        isObsSyncChannel(prev[1]) &&
        Object.keys(pending).length
      ) {
        flushDetachedPending(prev[1], JSON.stringify(state.value), currentHash.value, writeTask)
      }
      cleanup()
      pending = {}
      lastUpdatedAt = 0
      hasPendingChanges.value = false
      state.value = structuredClone(options.defaultState)
      currentHash.value = ''
      isReady.value = false
      isSyncing.value = false
      lastSyncError.value = false
      errorMessage.value = ''
      if (isLocalPreview.value) {
        isReady.value = true
        const sub = subscribeLocalPreviewState(localPreviewTopic.value, (next) => {
          state.value = { ...structuredClone(options.defaultState), ...(next as Partial<TState>) }
        })
        unsubscribeLocalPreviewState = sub.unsubscribe
        if (sub.initialState) {
          state.value = { ...structuredClone(options.defaultState), ...(sub.initialState as Partial<TState>) }
        }
        unsubscribeLocalPreviewAction = subscribeLocalPreviewAction(localPreviewTopic.value, (action) => {
          actionHandlers.forEach((handler) => handler(action as TAction))
        })
        return
      }
      if (!userId.value || !isObsSyncChannel(channelId.value)) return
      if (options.persist !== false) {
        try {
          const saved = localStorage.getItem(storageKey.value)
          if (saved) {
            const parsed = parseSnapshotData(saved)
            if (parsed) state.value = { ...state.value, ...parsed }
          }
        } catch (error) {
          console.warn('OBS 本地缓存读取失败', error)
        }
      }
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(channelName.value)
        channel.onmessage = ({ data }) => {
          if (!active || destroyed || !data || typeof data !== 'object') return
          if (data.type === 'refresh' || data.type === 'STATE_UPDATE') void poll()
          if (data.type === 'action' || data.type === 'ACTION') {
            actionHandlers.forEach((handler) => handler(data.action))
          }
        }
      }

      syncFallbackPoll()
      void refresh(generation)
    },
    { immediate: true },
  )
  function destroy() {
    if (
      debounceTimer !== undefined &&
      writable &&
      !isLocalPreview.value &&
      userId.value &&
      userId.value === account.value.id &&
      Object.keys(pending).length
    ) {
      clearDebounceTimer()
      const targetChannel = channelId.value
      const snapshotPayload = JSON.stringify(state.value)
      const prevTask = writeTask
      const run = async () => {
        if (prevTask) {
          await prevTask.catch(() => {})
        }
        await updateObsSyncState(options.componentId, targetChannel, snapshotPayload, currentHash.value)
      }
      void run().catch(() => {})
    }
    destroyed = true
    cleanup()
    actionHandlers.clear()
  }
  onActivated(resumePolling)
  onDeactivated(pausePolling)
  onScopeDispose(destroy)
  return {
    state,
    updateState,
    updateStateDebounced,
    // eslint-disable-next-line ts/promise-function-async
    setState: (value: TState) => updateState(value),
    sendAction,
    onAction,
    currentHash,
    isSyncing,
    isReady,
    lastSyncError,
    errorMessage,
    hasPendingChanges,
    retry,
    userId,
    channelName,
    storageKey,
    destroy,
  }
}
