import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import type { LivePlatformBridge } from '@vtsuru/platform'
import {
  CLIENT_EVENT_NAMES,
  RPC_PORT,
  WRITE_ALLOWED_HOSTS,
  type ClientFunctions,
  type DanmakuEventName,
  type RpcObsStatus,
  type RpcVtsStatus,
  type ServerFunctions,
} from '@vtsuru/platform/rpc'
import { createBirpc, type BirpcReturn } from 'birpc'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { updateBiliRoomInfo } from '../api/biliLiveApi'
import {
  dispatchInternalAction,
  getAuthorizedDirsForScope,
  listInternalActionNames,
  pickAndAuthorizeDirForScope,
  removeAuthorizedDirForScope,
  resolveAuthorizedFileUrl,
  scanAuthorizedDirsForScope,
  executeHostHttpRequest,
  executeHostStreamProxy,
} from '../rpc/internalActionRegistry'
import { clientRuntimeStore, isTauriRuntime, safeInvoke, strictInvoke } from '../tauri/runtime'
import { biliAccountStore } from './biliAccountStore'
import { danmakuClientStore } from './danmakuClientStore'
import { desktopAuthStore } from './desktopAuthStore'
import { infoStore } from './infoStore'
import { obsStore, subscribeObsSceneChanged, subscribeObsStatusChanged } from './obsStore'
import { musicBridgeStore } from './speechAndMediaStore'
import { speechStore } from './speechStore'
import { subscribeVtsStatusChanged, vtsStore } from './vtsStore'

interface RpcConnectionEntry {
  connId: string
  origin: string
  writeAllowed: boolean
  connectedAt: number
  danmakuSubscriptions: Set<DanmakuEventName>
  subscribeObs: boolean
  subscribeVts: boolean
  client: BirpcReturn<ClientFunctions, ServerFunctions>
  dispatchIncoming: (data: string) => void
}

interface RpcServerState {
  running: boolean
  port: number
  connections: Array<{ connId: string; origin: string; writeAllowed: boolean; connectedAt: number }>
  error: string
  start: () => Promise<void>
  stop: () => void
  disconnectClient: (connId: string) => Promise<void>
}

const activeConnections = new Map<string, RpcConnectionEntry>()
const unlistenHandlers: UnlistenFn[] = []
let unsubDanmaku: (() => void) | null = null
let unsubObsScene: (() => void) | null = null
let unsubObsStatus: (() => void) | null = null
let unsubVtsStatus: (() => void) | null = null

function syncConnectionList() {
  rpcServerStore.setState({
    connections: Array.from(activeConnections.values()).map((c) => ({
      connId: c.connId,
      origin: c.origin,
      writeAllowed: c.writeAllowed,
      connectedAt: c.connectedAt,
    })),
  })
}

function isOriginWriteAllowed(origin: string): boolean {
  try {
    const parsed = new URL(origin)
    return WRITE_ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())
  } catch {
    return false
  }
}

function buildServerFunctions(entry: RpcConnectionEntry): ServerFunctions {
  const requireWrite = () => {
    if (!entry.writeAllowed) {
      throw new Error(`来源 ${entry.origin} 未被授权执行写操作`)
    }
  }

  return {
    async hello() {
      const acc = desktopAuthStore.getState().account
      return {
        version: clientRuntimeStore.getState().version ?? '2.0.0',
        accountId: acc?.id,
        uid: acc?.biliUserId,
      }
    },
    async danmakuSubscribe(events) {
      entry.danmakuSubscriptions = new Set(events)
      return { ok: true }
    },
    async danmakuUnsubscribe() {
      entry.danmakuSubscriptions.clear()
      return { ok: true }
    },
    async danmakuSend(roomId, message) {
      requireWrite()
      try {
        await biliAccountStore.getState().sendLiveDanmaku(roomId, message)
        return { code: 0 }
      } catch (err) {
        return { code: -1, message: err instanceof Error ? err.message : String(err) }
      }
    },
    async messageSend(userId, message) {
      requireWrite()
      try {
        await biliAccountStore.getState().sendPrivateMessage(userId, message)
        return { code: 0 }
      } catch (err) {
        return { code: -1, message: err instanceof Error ? err.message : String(err) }
      }
    },
    async obsGetStatus() {
      return obsStore.getState().getStatusSnapshot()
    },
    async obsSwitchScene(sceneName) {
      requireWrite()
      return obsStore.getState().switchScene(sceneName)
    },
    async obsGetSceneItems(sceneName) {
      return obsStore.getState().getSceneItemsSnapshot(sceneName)
    },
    async obsUpsertBrowserSource(params) {
      requireWrite()
      return obsStore.getState().upsertBrowserSource(params)
    },
    async obsGetSourceScreenshot(params) {
      const imageData = await obsStore
        .getState()
        .captureScreenshot(params.sourceName, params.width, params.height)
      return imageData
        ? { ok: true, imageData }
        : { ok: false, message: '无法获取源截图（请确认 OBS 已连接且源存在）' }
    },
    async obsSyncSceneLayout(params) {
      requireWrite()
      return obsStore.getState().syncLayout(params)
    },
    async obsGetFilterCapabilities() {
      return obsStore.getState().getFilterCapabilities()
    },
    async obsSyncSourceFilters(params) {
      requireWrite()
      return obsStore.getState().syncFilters(params)
    },
    async obsStageFilterAsset(params) {
      requireWrite()
      return obsStore.getState().stageFilterAsset(params)
    },
    async obsSaveReplayBuffer() {
      requireWrite()
      return obsStore.getState().saveReplayBuffer()
    },
    async obsToggleStream(streaming) {
      requireWrite()
      return obsStore.getState().toggleStream(streaming)
    },
    async obsToggleRecord(recording) {
      requireWrite()
      return obsStore.getState().toggleRecord(recording)
    },
    async obsPauseRecord(paused) {
      requireWrite()
      return obsStore.getState().pauseRecord(paused)
    },
    async obsToggleVirtualCam(active) {
      requireWrite()
      return obsStore.getState().toggleVirtualCam(active)
    },
    async obsToggleSource(sceneName, sourceName, visible) {
      requireWrite()
      return obsStore.getState().setSourceVisible(sceneName, sourceName, visible)
    },
    async obsToggleReplayBuffer(active) {
      requireWrite()
      return obsStore.getState().toggleReplayBuffer(active)
    },
    async obsSubscribeEvents() {
      entry.subscribeObs = true
      return { ok: true }
    },
    async obsUnsubscribeEvents() {
      entry.subscribeObs = false
      return { ok: true }
    },
    async vtsGetStatus() {
      return vtsStore.getState().getStatusSnapshot()
    },
    async vtsRunSceneAction(params) {
      requireWrite()
      return vtsStore.getState().runSceneAction(params)
    },
    async vtsLoadModel(modelId) {
      requireWrite()
      return vtsStore.getState().loadModel(modelId)
    },
    async vtsTintModel(params) {
      requireWrite()
      return vtsStore.getState().tintModel(params)
    },
    async vtsDropItem(params) {
      requireWrite()
      return vtsStore.getState().dropItem(params)
    },
    async vtsInjectParameters(params) {
      requireWrite()
      return vtsStore.getState().injectParameters(params.values, params.mode)
    },
    async vtsSubscribeEvents() {
      entry.subscribeVts = true
      return { ok: true }
    },
    async vtsUnsubscribeEvents() {
      entry.subscribeVts = false
      return { ok: true }
    },
    async ttsSpeak(text) {
      requireWrite()
      speechStore.getState().speakText(text)
      return { ok: true }
    },
    async roomBanUser(roomId, uid, hour) {
      requireWrite()
      await biliAccountStore.getState().banLiveUser(roomId, uid, hour)
      return { ok: true }
    },
    async getCapabilities() {
      const rt = clientRuntimeStore.getState()
      return {
        version: rt.version ?? '2.0.0',
        apiLevel: rt.apiLevel,
        os: rt.os,
        arch: rt.arch,
        features: rt.features,
        internalActions: listInternalActionNames(),
      }
    },
    httpRequest(req) {
      requireWrite()
      return executeHostHttpRequest(req)
    },
    createStreamProxy(req) {
      requireWrite()
      return executeHostStreamProxy(req)
    },
    fsGetAuthorizedDirs: (scope) => getAuthorizedDirsForScope(scope),
    fsPickAndAuthorizeDir: (scope) => {
      requireWrite()
      return pickAndAuthorizeDirForScope(scope)
    },
    fsRemoveAuthorizedDir: (dir, scope) => {
      requireWrite()
      return removeAuthorizedDirForScope(dir, scope)
    },
    fsScanAuthorizedDirs: (scope, extensions) => scanAuthorizedDirsForScope(scope, extensions),
    fsResolveFileUrl: (query) => resolveAuthorizedFileUrl(query),
    invokeInternal<TResult = unknown>(action: string, payload?: unknown) {
      return dispatchInternalAction(action, payload, entry.writeAllowed) as Promise<TResult>
    },
  }
}

export const rpcServerStore = createStore<RpcServerState>((set, get) => ({
  running: false,
  port: RPC_PORT,
  connections: [],
  error: '',

  async start() {
    if (get().running) return
    if (!isTauriRuntime()) {
      set({ running: false })
      return
    }

    try {
      const unOpen = await listen<{ connId?: string; id?: string; origin?: string }>(
        'rpc://open',
        (ev) => {
          const connId = ev.payload.connId || ev.payload.id || ''
          const origin = ev.payload.origin || 'http://localhost'
          if (!connId) return
          let msgHandler: ((data: string) => void) | null = null
          const entry: RpcConnectionEntry = {
            connId,
            origin,
            writeAllowed: isOriginWriteAllowed(origin),
            connectedAt: Date.now(),
            danmakuSubscriptions: new Set(),
            subscribeObs: false,
            subscribeVts: false,
            client: null as unknown as BirpcReturn<ClientFunctions, ServerFunctions>,
            dispatchIncoming(data: string) {
              msgHandler?.(data)
            },
          }
          entry.client = createBirpc<ClientFunctions, ServerFunctions>(
            buildServerFunctions(entry),
            {
              post: (data) => {
                void safeInvoke('rpc_send', { connId, data })
              },
              on: (fn) => {
                msgHandler = fn
              },
              serialize: (v) => JSON.stringify(v),
              deserialize: (v) => JSON.parse(String(v)),
              eventNames: [...CLIENT_EVENT_NAMES],
            },
          )
          activeConnections.set(connId, entry)
          syncConnectionList()
        },
      )

      const unMsg = await listen<{ connId?: string; id?: string; data: string }>(
        'rpc://message',
        (ev) => {
          const connId = ev.payload.connId || ev.payload.id || ''
          const entry = activeConnections.get(connId)
          if (entry && ev.payload.data) {
            entry.dispatchIncoming(ev.payload.data)
          }
        },
      )

      const unClose = await listen<{ connId?: string; id?: string }>('rpc://close', (ev) => {
        const connId = ev.payload.connId || ev.payload.id || ''
        if (activeConnections.delete(connId)) {
          syncConnectionList()
        }
      })

      unlistenHandlers.push(unOpen, unMsg, unClose)

      unsubDanmaku = danmakuClientStore.getState().onEvent((model) => {
        const eventName = model.kind as DanmakuEventName
        for (const entry of activeConnections.values()) {
          if (entry.danmakuSubscriptions.has(eventName)) {
            entry.client.onDanmakuEvent(eventName, {
              type: 0,
              msg: model.msg ?? model.giftName,
              num: model.num,
              price: model.price,
              time: model.timestamp,
              uId: model.uid,
              uName: model.uname,
              uFace: model.uface,
              guardLevel: model.guardLevel,
              medalLevel: model.fansMedalLevel,
              medalName: model.fansMedalName,
            })
          }
        }
      })

      unsubObsScene = subscribeObsSceneChanged((sceneName) => {
        for (const entry of activeConnections.values()) {
          if (entry.subscribeObs) entry.client.onObsSceneChanged?.(sceneName)
        }
      })

      unsubObsStatus = subscribeObsStatusChanged((status: RpcObsStatus) => {
        for (const entry of activeConnections.values()) {
          if (entry.subscribeObs) entry.client.onObsStatusChanged?.(status)
        }
      })

      unsubVtsStatus = subscribeVtsStatusChanged((status: RpcVtsStatus) => {
        for (const entry of activeConnections.values()) {
          if (entry.subscribeVts) entry.client.onVtsStatusChanged?.(status)
        }
      })

      await safeInvoke('get_rpc_server_status')
      set({ running: true, error: '' })
    } catch (err) {
      set({ running: false, error: err instanceof Error ? err.message : '启动 RPC 监听失败' })
    }
  },

  stop() {
    while (unlistenHandlers.length > 0) {
      unlistenHandlers.pop()?.()
    }
    unsubDanmaku?.()
    unsubDanmaku = null
    unsubObsScene?.()
    unsubObsScene = null
    unsubObsStatus?.()
    unsubObsStatus = null
    unsubVtsStatus?.()
    unsubVtsStatus = null
    activeConnections.clear()
    set({ running: false, connections: [] })
  },

  async disconnectClient(connId) {
    if (isTauriRuntime()) {
      await strictInvoke('rpc_close', { connId })
    }
    activeConnections.delete(connId)
    syncConnectionList()
  },
}))

export function useRpcServerStore<T>(selector: (state: RpcServerState) => T): T {
  return useStore(rpcServerStore, selector)
}

/**
 * 桌面宿主内建的 LivePlatformBridge（供播控台、OBS 场景编辑器与全局工具直连内部 Stores）
 */
export function createDesktopLiveBridge(): LivePlatformBridge {
  return {
    getCapabilities() {
      return {
        canSendDanmaku: true,
        canManageRoom: true,
        canControlObs: true,
        canControlVts: true,
        canSaveClip: true,
        canTranscript: true,
        canRpc: true,
      }
    },
    async pingDesktopRpc() {
      return true
    },
    async sendDanmaku(roomId, message) {
      await biliAccountStore.getState().sendLiveDanmaku(roomId, message)
    },
    async updateRoomTitle(roomId, title) {
      const main = biliAccountStore.getState().getMainAccount()
      if (!main?.isValid) throw new Error('B站主号未登录或已失效')
      await updateBiliRoomInfo(main.cookie, roomId, { title })
      void infoStore.getState().pollRoomInfo()
    },
    async banRoomUser(roomId, uid, hour) {
      await biliAccountStore.getState().banLiveUser(roomId, uid, hour)
    },
    async obsSwitchScene(sceneName) {
      const res = await obsStore.getState().switchScene(sceneName)
      if (!res.ok) throw new Error(res.message || '切场失败')
    },
    async obsToggleStream(streaming) {
      const res = await obsStore.getState().toggleStream(streaming)
      if (!res.ok) throw new Error(res.message || '推流切换失败')
    },
    async obsToggleRecord(recording) {
      const res = await obsStore.getState().toggleRecord(recording)
      if (!res.ok) throw new Error(res.message || '录制切换失败')
    },
    async obsPauseRecord(paused) {
      const res = await obsStore.getState().pauseRecord(paused)
      if (!res.ok) throw new Error(res.message || '录制暂停失败')
    },
    async obsToggleVirtualCam(active) {
      const res = await obsStore.getState().toggleVirtualCam(active)
      if (!res.ok) throw new Error(res.message || '虚拟摄像头控制失败')
    },
    async obsToggleSource(sceneName, sourceName, visible) {
      const res = await obsStore.getState().setSourceVisible(sceneName, sourceName, visible)
      if (!res.ok) throw new Error(res.message || '源显隐切换失败')
    },
    async obsGetFilterCapabilities() {
      return obsStore.getState().getFilterCapabilities()
    },
    async obsSyncFilters(payload) {
      const res = await obsStore.getState().syncFilters({
        sourceName: payload.targetSourceName,
        managedPrefix: payload.managedPrefix,
        filters: payload.filters.map((f) => ({
          filterName: f.name,
          filterKind: f.kind,
          enabled: f.enabled,
          settings: f.settings,
        })),
      })
      if (!res.ok) throw new Error(res.message || 'OBS 滤镜同步失败')
    },
    async obsSaveReplayBuffer() {
      const res = await obsStore.getState().saveReplayBuffer()
      if (!res.ok) throw new Error(res.message || '保存回放失败')
    },
    async obsToggleReplayBuffer(active) {
      const res = await obsStore.getState().toggleReplayBuffer(active)
      if (!res.ok) throw new Error(res.message || '回放开关失败')
    },
    async vtsTriggerHotkey(hotkeyId) {
      const res = await vtsStore.getState().triggerHotkey(hotkeyId)
      if (!res.ok) throw new Error(res.message || 'VTS 热键触发失败')
    },
    async vtsTriggerExpression(expressionFile, active) {
      const res = await vtsStore.getState().setExpression(expressionFile, active)
      if (!res.ok) throw new Error(res.message || 'VTS 表情触发失败')
    },
    async vtsTriggerMacro(macroId) {
      const res = await vtsStore.getState().runMacro(macroId)
      if (!res.ok) throw new Error(res.message || 'VTS 宏触发失败')
    },
    async getLiveRoomStats() {
      const obs = obsStore.getState()
      const info = infoStore.getState()
      return {
        isLive: info.isLiveStreaming,
        title: info.roomInfo?.title || 'VTsuru 桌面直播中控',
        onlineCount: info.officialStats.onlineCount,
        watchedCount: info.officialStats.watched,
        likeCount: info.officialStats.likeCount,
        obsConnected: obs.connected,
        obsStreaming: obs.streamActive,
        obsRecording: obs.recordActive,
        obsRecordPaused: obs.recordPaused,
        obsVirtualCamActive: obs.virtualCamActive,
        obsReplayBufferActive: obs.replayBufferActive,
        obsCurrentScene: obs.currentScene,
        obsScenes: obs.scenes,
        obsFps: obs.stats.fps,
        obsKbps: obs.stats.bitrateKbps,
      }
    },
    async getNowPlaying() {
      const text = musicBridgeStore.getState().lastNowPlayingText
      return text ? { title: text, playing: true } : null
    },
  }
}
