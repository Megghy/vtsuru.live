import {
  ApiBusinessError,
  ApiHttpError,
  getDefaultApiClient,
  getDefaultRealtimeBus,
  unwrapOk,
} from '@vtsuru/api'
import type {
  RequestObsSyncUpdate,
  ResponseResultOfResponseObsSyncState,
} from '@vtsuru/api/generated'
import {
  broadcastObsStore,
  obsStoreTransport,
  parseObsStoreData,
  readObsStoreCache,
  writeObsStoreCache,
} from '@vtsuru/shared'
import { toast } from '@vtsuru/ui'
import { createStore } from 'zustand/vanilla'

import { DEFAULT_WIDGET_STATES } from './types'

function defaultObsWidgetState(widgetId: string) {
  return structuredClone(DEFAULT_WIDGET_STATES[widgetId] ?? {})
}

type StateData = Record<string, unknown>

type Scope = ReturnType<typeof createObsStoreScope>

export interface ObsStoreSyncController {
  state: StateData
  hash: string
  syncing: boolean
  loading: boolean
  realtimeConnected: boolean
  lastSyncedAt: number | null
  updateLocal: (updater: (previous: StateData) => StateData) => void
  pushState: (overrideState?: StateData, silent?: boolean) => Promise<void>
  resetDefault: () => Promise<void>
  sendAction: (action: StateData) => void
}

export function createObsStoreScope(
  userId: string,
  widgetId: string,
  channel: string,
  demo: boolean,
) {
  return {
    userId,
    widgetId,
    channel,
    remote: Boolean(userId) && !demo,
    transport: obsStoreTransport(userId, widgetId, channel, demo),
  }
}

export function initialObsStoreState(
  scope: Scope,
): Omit<ObsStoreSyncController, 'updateLocal' | 'pushState' | 'resetDefault' | 'sendAction'> {
  return {
    state: {
      ...defaultObsWidgetState(scope.widgetId),
      ...readObsStoreCache(scope.transport.storageKeys),
    },
    hash: '',
    syncing: false,
    loading: scope.remote,
    realtimeConnected: false,
    lastSyncedAt: null,
  }
}

function createSession(scope: Scope) {
  const { transport, channel, widgetId, userId, remote } = scope
  const controller = new AbortController()
  const { signal } = controller
  const store = createStore<ReturnType<typeof initialObsStoreState>>()(() =>
    initialObsStoreState(scope),
  )
  const defaults = () => defaultObsWidgetState(widgetId)
  let revision = 0
  let pushes = 0
  let receivedRealtimeState = false
  let previousPush: Promise<void> = Promise.resolve()

  function publishLocal(state: StateData) {
    writeObsStoreCache(transport.storageKey, state)
    broadcastObsStore(transport.broadcast, { type: 'state', state })
  }

  function setLocal(state: StateData) {
    revision++
    store.setState({ state })
    publishLocal(state)
  }

  function applyServer(payload: unknown, allowState: boolean, realtime = false) {
    const envelope = parseObsStoreData(payload)
    if (!envelope || typeof envelope.hash !== 'string') return
    const current = store.getState()
    const data = allowState && envelope.changed !== false ? parseObsStoreData(envelope.data) : null
    const state = data ? { ...defaults(), ...data } : current.state
    if (realtime) {
      revision++
      receivedRealtimeState = true
    }
    store.setState({
      state,
      hash: envelope.hash,
      lastSyncedAt: Date.now(),
    })
    if (data) writeObsStoreCache(transport.storageKey, state)
  }

  async function readRemote() {
    return unwrapOk(
      await getDefaultApiClient().request<ResponseResultOfResponseObsSyncState>(
        '/api/obs-store/sync/get-state',
        { params: { component: widgetId, channel, id: userId }, signal },
      ),
    )
  }

  async function writeRemote(state: StateData, expectedHash: string) {
    const body: RequestObsSyncUpdate = {
      component: widgetId,
      channel,
      data: JSON.stringify(state),
      expectedHash,
    }
    const response = await getDefaultApiClient().request<ResponseResultOfResponseObsSyncState>(
      '/api/obs-store/sync/update-state',
      { method: 'POST', body, signal },
    )
    return unwrapOk(response)
  }

  async function pushRemote(
    payload: StateData,
    silent: boolean,
    editedAt: number,
    patch: StateData,
  ) {
    if (signal.aborted) return
    try {
      let sent = payload
      let result
      try {
        result = await writeRemote(sent, store.getState().hash)
      } catch (error) {
        const conflict =
          (error instanceof ApiHttpError && error.status === 409) ||
          (error instanceof ApiBusinessError && error.code === 409)
        if (!conflict || signal.aborted) throw error
        const latest = await readRemote()
        sent = { ...defaults(), ...parseObsStoreData(latest?.data), ...patch }
        result = await writeRemote(sent, latest?.hash ?? '')
      }
      if (signal.aborted || !result) return
      if (revision === editedAt && sent !== payload) setLocal(sent)
      store.setState({ hash: result.hash, lastSyncedAt: Date.now() })
      broadcastObsStore(transport.broadcast, { type: 'refresh' })
      if (!silent) toast.success(`已推送至 OBS（通道 ${channel}）`)
    } catch (error) {
      if (!signal.aborted)
        toast.error(`推送失败：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const unsubscribe = remote
    ? getDefaultRealtimeBus().subscribe(
        transport.topic,
        'StateChanged',
        (payload) => applyServer(payload, pushes === 0, true),
        null,
        (realtimeConnected) => store.setState({ realtimeConnected }),
      )
    : undefined
  const initialRevision = revision
  const ready = remote
    ? readRemote()
        .then((payload) => {
          if (!signal.aborted && !receivedRealtimeState)
            applyServer(payload, revision === initialRevision)
          return undefined
        })
        .catch(() => {
          // A local preview is still available when the remote snapshot cannot be read.
        })
        .finally(() => {
          if (!signal.aborted) store.setState({ loading: false })
        })
    : Promise.resolve()

  async function pushState(overrideState?: StateData, silent = false, patch?: StateData) {
    const current = store.getState().state
    const state = overrideState ?? current
    if (state !== current) setLocal(state)
    else publishLocal(state)
    if (!remote) {
      store.setState({ lastSyncedAt: Date.now() })
      if (!silent) toast.success(`已同步本地预览（通道 ${channel}）`)
      return
    }
    const editedAt = revision
    pushes++
    store.setState({ syncing: true })
    previousPush = previousPush.then(() => pushRemote(state, silent, editedAt, patch ?? state))
    try {
      await previousPush
    } finally {
      if (--pushes === 0 && !signal.aborted) store.setState({ syncing: false })
    }
  }

  return {
    store,
    references: 0,
    close() {
      controller.abort()
      unsubscribe?.()
    },
    updateLocal(updater: (state: StateData) => StateData) {
      setLocal(updater(store.getState().state))
    },
    async pushPatch(patch: StateData, silent: boolean) {
      await ready
      if (signal.aborted) return
      await pushState({ ...store.getState().state, ...patch }, silent, patch)
    },
    pushState,
    resetDefault: () => pushState(defaults()),
    sendAction(action: StateData) {
      broadcastObsStore(transport.broadcast, { type: 'action', action })
      if (remote) {
        void getDefaultRealtimeBus()
          .publish(transport.topic, 'Action', action)
          .catch((error: unknown) => {
            if (!signal.aborted)
              toast.error(`发送动作失败：${error instanceof Error ? error.message : String(error)}`)
          })
      }
    },
  }
}

const activeSessions = new Map<string, ReturnType<typeof createSession>>()

export function getObsStoreSession(scope: Scope) {
  return activeSessions.get(scope.transport.key)
}

export function attachObsStoreSession(scope: Scope) {
  const session = getObsStoreSession(scope) ?? createSession(scope)
  activeSessions.set(scope.transport.key, session)
  session.references++
  return {
    session,
    release() {
      if (--session.references > 0) return
      session.close()
      activeSessions.delete(scope.transport.key)
    },
  }
}
