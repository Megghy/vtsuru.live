import {
  ApiBusinessError,
  ApiHttpError,
  getDefaultApiClient,
  getDefaultAuthSession,
  getDefaultRealtimeBus,
  unwrapOk,
} from '@vtsuru/api'
import type {
  GetApiObsStoreSyncGetStateParams,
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

import { DEFAULT_WIDGET_STATES } from './defaults'
import {
  applyObsStoreEdits,
  ObsStoreDraft,
  type ObsStoreEdit,
  type StateData,
} from './obsStoreDraft'

interface Snapshot {
  hash: string
  data: StateData
  updatedAt: number
}

type VideoPatch = { values: StateData; edit: ObsStoreEdit }

type Scope = ReturnType<typeof createObsStoreScope>

export interface ObsStoreSyncController {
  state: StateData
  hash: string
  syncing: boolean
  loading: boolean
  loadFailed: boolean
  realtimeConnected: boolean
  lastSyncedAt: number | null
  updateLocal: (updater: (previous: StateData) => StateData) => void
  pushState: (overrideState?: StateData, silent?: boolean) => Promise<void>
  pushPatch: (patch: StateData, silent: boolean) => Promise<void>
  resetDefault: () => Promise<void>
  refreshState: () => Promise<void>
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

function readDraft(scope: Scope): ObsStoreDraft {
  return new ObsStoreDraft(scope.remote ? `${scope.transport.storageKey}:draft` : undefined)
}

function defaults(scope: Scope): StateData {
  return structuredClone(DEFAULT_WIDGET_STATES[scope.widgetId] ?? {})
}

export function initialObsStoreState(
  scope: Scope,
  draft = readDraft(scope),
): Omit<
  ObsStoreSyncController,
  'updateLocal' | 'pushState' | 'pushPatch' | 'resetDefault' | 'refreshState' | 'sendAction'
> {
  const cached = { ...defaults(scope), ...readObsStoreCache(scope.transport.storageKeys) }
  return {
    state: applyObsStoreEdits(cached, draft.through()),
    hash: '',
    syncing: false,
    loading: scope.remote,
    loadFailed: false,
    realtimeConnected: false,
    lastSyncedAt: null,
  }
}

function parseSnapshot(payload: unknown): Snapshot | null {
  const result = parseObsStoreData(payload)
  if (!result || typeof result.hash !== 'string') return null
  const data = result.hash === '' && result.changed === false ? {} : parseObsStoreData(result.data)
  if (!data) return null
  return { hash: result.hash, data, updatedAt: Number(result.updatedAt ?? 0) }
}

async function readRemote(scope: Scope, signal: AbortSignal): Promise<Snapshot> {
  const { widgetId: component, channel, userId: id } = scope
  const response = await getDefaultApiClient().request<ResponseResultOfResponseObsSyncState>(
    '/api/obs-store/sync/get-state',
    {
      params: { component, channel, id: Number(id) } satisfies GetApiObsStoreSyncGetStateParams,
      signal,
    },
  )
  const snapshot = parseSnapshot(unwrapOk(response))
  if (!snapshot) throw new Error('服务端未返回完整配置')
  return snapshot
}

async function writeRemote(
  scope: Scope,
  state: StateData,
  expectedHash: string,
  signal: AbortSignal,
  token: string | null,
): Promise<Snapshot> {
  const body: RequestObsSyncUpdate = {
    component: scope.widgetId,
    channel: scope.channel,
    data: JSON.stringify(state),
    expectedHash,
  }
  const response = await getDefaultApiClient().request<ResponseResultOfResponseObsSyncState>(
    '/api/obs-store/sync/update-state',
    {
      method: 'POST',
      body,
      signal,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    },
  )
  const result = unwrapOk(response)
  if (!result || typeof result.hash !== 'string') throw new Error('服务端未确认推送')
  // An update acknowledgement omits data and identifies the exact JSON just submitted.
  return { hash: result.hash, data: JSON.parse(body.data), updatedAt: result.updatedAt }
}

function isConflict(error: unknown): boolean {
  return (
    (error instanceof ApiHttpError && error.status === 409) ||
    (error instanceof ApiBusinessError && error.code === 409)
  )
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function createSession(scope: Scope) {
  const { transport, channel, remote } = scope
  const controller = new AbortController()
  const { signal } = controller
  const auth = getDefaultAuthSession()
  const credentialRevision = auth.credentialRevision
  const draft = readDraft(scope)
  const store = createStore(() => initialObsStoreState(scope, draft))
  let baseline: Snapshot | undefined
  let previousPush = Promise.resolve()
  let pushes = 0

  function renderDraft(broadcast = false): void {
    const state = applyObsStoreEdits(
      baseline ? { ...defaults(scope), ...baseline.data } : store.getState().state,
      draft.through(),
    )
    store.setState({ state, hash: baseline?.hash ?? '' })
    writeObsStoreCache(transport.storageKey, state)
    if (!remote) draft.acknowledge(draft.checkpoint())
    if (broadcast) broadcastObsStore(transport.broadcast, { type: 'state', state })
  }

  function accept(snapshot: Snapshot, startedFrom: Snapshot | undefined): boolean {
    if (signal.aborted) return false
    if (baseline) {
      if (snapshot.updatedAt < baseline.updatedAt) return false
      if (
        baseline !== startedFrom &&
        snapshot.hash !== baseline.hash &&
        snapshot.updatedAt === baseline.updatedAt
      )
        return false
    }
    baseline = snapshot
    renderDraft()
    store.setState({ loadFailed: false, lastSyncedAt: Date.now() })
    return true
  }

  async function reload(): Promise<Snapshot> {
    const startedFrom = baseline
    const snapshot = await readRemote(scope, signal)
    signal.throwIfAborted()
    accept(snapshot, startedFrom)
    return baseline!
  }

  const unsubscribe = remote
    ? getDefaultRealtimeBus().subscribe(
        transport.topic,
        'StateChanged',
        (payload) => {
          const snapshot = parseSnapshot(payload)
          if (snapshot) accept(snapshot, baseline)
        },
        null,
        (realtimeConnected) => store.setState({ realtimeConnected }),
      )
    : undefined
  const ready = remote ? loadInitial() : Promise.resolve()

  async function loadInitial(): Promise<void> {
    try {
      await reload()
    } catch {
      if (!signal.aborted && !baseline) store.setState({ loadFailed: true })
    } finally {
      if (!signal.aborted) store.setState({ loading: false })
    }
  }

  async function pushRemote(version: number, silent: boolean, patch?: VideoPatch): Promise<void> {
    try {
      await ready
      signal.throwIfAborted()
      let current = baseline ?? (await reload())
      // Video playback updates must not publish an editor's unrelated draft.
      const edits = patch ? [patch.edit] : draft.through(version)
      const write = () => {
        if (auth.credentialRevision !== credentialRevision) throw new Error('登录状态已变更')
        return writeRemote(
          scope,
          applyObsStoreEdits(current.hash ? current.data : defaults(scope), edits),
          current.hash,
          signal,
          auth.token,
        )
      }
      let saved: Snapshot
      try {
        saved = await write()
      } catch (error) {
        if (!isConflict(error)) throw error
        current = await reload()
        saved = await write()
      }
      signal.throwIfAborted()
      draft.acknowledge(version, patch?.values)
      if (!accept(saved, current)) {
        renderDraft()
        store.setState({ lastSyncedAt: Date.now() })
      }
      broadcastObsStore(transport.broadcast, { type: 'refresh' })
      if (!silent) toast.success(`已推送至 OBS（通道 ${channel}）`)
    } catch (error) {
      if (signal.aborted) return
      if (!baseline) store.setState({ loadFailed: true })
      const message = isConflict(error) ? '云端配置再次更新，请重新推送' : errorMessage(error)
      toast.error(`推送失败：${message}。本地草稿已保留`)
    }
  }

  async function enqueuePush(silent: boolean, patch?: VideoPatch): Promise<void> {
    const version = draft.checkpoint()
    renderDraft(true)
    if (!remote) {
      store.setState({ lastSyncedAt: Date.now() })
      if (!silent) toast.success(`已同步本地预览（通道 ${channel}）`)
      return
    }

    pushes++
    store.setState({ syncing: true })
    previousPush = previousPush.then(() => pushRemote(version, silent, patch))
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
      const previous = store.getState().state
      if (draft.update(previous, updater(previous))) renderDraft(true)
    },
    async pushPatch(patch: StateData, silent: boolean) {
      const edit = draft.patch(patch)
      await enqueuePush(silent, { values: patch, edit })
    },
    async pushState(overrideState?: StateData, silent = false) {
      if (overrideState) draft.update(store.getState().state, overrideState)
      await enqueuePush(silent)
    },
    async refreshState() {
      if (!remote) return
      await ready
      await previousPush
      if (signal.aborted) return
      await reload()
      broadcastObsStore(transport.broadcast, { type: 'refresh' })
    },
    async resetDefault() {
      draft.replace(defaults(scope))
      await enqueuePush(false)
    },
    sendAction(action: StateData) {
      broadcastObsStore(transport.broadcast, { type: 'action', action })
      if (remote) {
        void getDefaultRealtimeBus()
          .publish(transport.topic, 'Action', action)
          .catch((error: unknown) => {
            if (!signal.aborted) toast.error(`发送动作失败：${errorMessage(error)}`)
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
