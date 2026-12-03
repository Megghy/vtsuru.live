import type { EventModel } from '@vtsuru/api/generated'
import { EventDataTypes, GuardLevel } from '@vtsuru/api/generated'
import {
  connectDanmaku,
  DanmakuEventEmitter,
  normalizeRawDanmakuPacket,
  type DanmakuConnectionStatus,
  type DanmakuEventModel,
} from '@vtsuru/danmaku'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  clearInterval as clearWorkerInterval,
  setInterval as setWorkerInterval,
} from 'worker-timers'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { studioGet, studioPost } from '../auth/account'
import { useAccount } from '../auth/useAccount'

export interface OpenLiveAuthInfo {
  Timestamp: string
  Code: string
  Mid: string
  Caller: string
  CodeSign: string
  timestamp?: string
  code?: string
  mid?: string
  caller?: string
  codeSign?: string
}

interface OpenLiveStartData {
  game_info?: { game_id?: string }
  websocket_info?: { auth_body?: string; wss_link?: string[] }
  anchor_info?: { room_id?: number; uid?: number; open_id?: string; uname?: string; uface?: string }
}

const KIND_TO_EVENT_TYPE: Record<string, EventDataTypes> = {
  danmaku: EventDataTypes.Message,
  gift: EventDataTypes.Gift,
  sc: EventDataTypes.SC,
  guard: EventDataTypes.Guard,
  enter: EventDataTypes.Enter,
  like: EventDataTypes.Like,
}

export function toBackendEventModel(event: DanmakuEventModel): EventModel {
  const guardType =
    event.guardLevel === 1
      ? GuardLevel.Zongdu
      : event.guardLevel === 2
        ? GuardLevel.Tidu
        : event.guardLevel === 3
          ? GuardLevel.Jianzhang
          : GuardLevel.None

  const parsedId = Number(event.id)
  return {
    id: Number.isFinite(parsedId) ? parsedId : Math.floor(event.timestamp),
    type: KIND_TO_EVENT_TYPE[event.kind] ?? EventDataTypes.Message,
    uname: event.uname,
    uface: event.uface ?? '',
    open_id: event.openId ?? '',
    uid: event.uid || 0,
    msg: event.msg ?? event.giftName ?? '',
    num: event.num ?? 1,
    price: event.price ?? 0,
    time: event.timestamp > 1e12 ? event.timestamp : event.timestamp * 1000,
    fans_medal_level: event.fansMedalLevel ?? 0,
    fans_medal_name: event.fansMedalName ?? '',
    fans_medal_wearing_status: Boolean(event.fansMedalWearing),
    guard_level: guardType,
    emoji: event.emojiUrl ?? null,
  }
}

interface ConnectionSnapshot {
  status: DanmakuConnectionStatus
  roomId: number | null
  anchorName: string
  anchorAvatar: string
  gameId: string
  sessionInfo: OpenLiveStartData | null
  error: string
}

export interface StudioDanmakuBridgeState extends ConnectionSnapshot {
  isServerFetcherOnline: boolean
  connect: () => Promise<void>
  disconnect: () => void
  onEvent: (handler: (event: DanmakuEventModel) => void) => () => void
}

interface ConnectionOptions {
  accountRoomId: number
  biliAuthCode: string | null
  isDemoMode: boolean
  authPayload?: OpenLiveAuthInfo
}

function createDanmakuBridge(roomId: number | null) {
  const store = createStore<ConnectionSnapshot>(() => ({
    status: 'idle',
    roomId,
    anchorName: '',
    anchorAvatar: '',
    gameId: '',
    sessionInfo: null,
    error: '',
  }))
  const emitter = new DanmakuEventEmitter(4096)
  let cleanup: (() => void) | undefined

  function stop() {
    const dispose = cleanup
    cleanup = undefined
    dispose?.()
  }

  function setConnected(sessionInfo: OpenLiveStartData, targetRoomId: number) {
    store.setState({
      status: 'connected',
      roomId: targetRoomId,
      anchorName: sessionInfo.anchor_info?.uname ?? '',
      anchorAvatar: sessionInfo.anchor_info?.uface ?? '',
      gameId: sessionInfo.game_info?.game_id ?? '',
      sessionInfo,
      error: '',
    })
  }

  function handleRaw(rawText: string, targetRoomId: number) {
    try {
      const event = normalizeRawDanmakuPacket(JSON.parse(rawText), targetRoomId)
      if (event) emitter.emit(event)
    } catch {
      // A malformed frame or listener failure must not interrupt the socket.
    }
  }

  async function connect({
    accountRoomId,
    biliAuthCode,
    isDemoMode,
    authPayload,
  }: ConnectionOptions) {
    if (isDemoMode && !authPayload) {
      const demoRoomId = accountRoomId || 223344
      setConnected(
        {
          game_info: { game_id: 'demo-game-id' },
          anchor_info: { room_id: demoRoomId, uname: '演示直播间', uface: '' },
        },
        demoRoomId,
      )
      return
    }
    if (!authPayload && !biliAuthCode) {
      store.setState({ status: 'error', error: '尚未绑定 B 站身份码' })
      return
    }

    stop()
    const abort = new AbortController()
    let session: ReturnType<typeof connectDanmaku> | undefined
    let unsubscribeRaw: (() => void) | undefined
    let heartbeat: number | undefined
    cleanup = () => {
      unsubscribeRaw?.()
      abort.abort()
      if (heartbeat !== undefined) clearWorkerInterval(heartbeat)
      session?.stop()
    }
    store.setState({ status: 'connecting', error: '' })

    try {
      const startData = await studioPost<OpenLiveStartData>(
        authPayload ? '/api/open-live/start' : '/api/open-live/start-internal',
        authPayload,
        { signal: abort.signal },
      )
      if (abort.signal.aborted) return

      const authBodyRaw = startData?.websocket_info?.auth_body
      const address = startData?.websocket_info?.wss_link?.[0]
      const targetRoomId = startData?.anchor_info?.room_id ?? accountRoomId
      if (!authBodyRaw || !address || !targetRoomId) {
        throw new Error('开放平台未返回有效的 WebSocket 认证信息')
      }

      session = connectDanmaku({
        type: 'openlive',
        roomId: targetRoomId,
        authBody: JSON.parse(authBodyRaw),
        address,
      })
      unsubscribeRaw = session.onRaw((text) => handleRaw(text, targetRoomId))
      const result = await session.start(abort.signal)
      if (abort.signal.aborted) return
      if (!result.success) throw new Error(result.message || '弹幕长连接握手失败')

      heartbeat = setWorkerInterval(() => {
        const request = authPayload
          ? studioPost('/api/open-live/heartbeat', authPayload)
          : studioGet('/api/open-live/heartbeat-internal')
        void request.catch(() => {})
      }, 15_000)
      setConnected(startData, targetRoomId)
    } catch (err) {
      if (abort.signal.aborted) return
      stop()
      store.setState({
        status: 'error',
        error: err instanceof Error ? err.message : '连接开放平台失败',
      })
    }
  }

  function disconnect() {
    stop()
    store.setState({ status: 'disconnected' })
  }

  return {
    store,
    connect,
    disconnect,
    stop,
    onEvent: (handler: (event: DanmakuEventModel) => void) => emitter.on('*', handler),
  }
}

export function useStudioDanmakuBridge(options?: {
  autoConnect?: boolean
  externalAuth?: OpenLiveAuthInfo | null
}): StudioDanmakuBridgeState {
  const { account, isDemoMode } = useAccount()
  const [bridge] = useState(() => createDanmakuBridge(account?.roomId || null))
  const snapshot = useStore(bridge.store)
  const accountRoomId = account?.roomId || 0
  const biliAuthCode = account?.biliAuthCode ?? null
  const externalAuth = options?.externalAuth
  const code = externalAuth?.Code.trim() ?? ''
  const mid = externalAuth?.Mid ?? ''
  const caller = externalAuth?.Caller ?? ''
  const sign = externalAuth?.CodeSign ?? ''
  const timestamp = externalAuth?.Timestamp ?? ''
  const isServerFetcherOnline =
    !code && Boolean(account?.isServerFetcherOnline ?? account?.eventFetcherState?.online)
  const shouldAutoConnect = Boolean(
    options?.autoConnect && (code || (!isDemoMode && biliAuthCode && !isServerFetcherOnline)),
  )

  const connect = useCallback(
    () =>
      bridge.connect({
        accountRoomId,
        biliAuthCode,
        isDemoMode,
        authPayload: code
          ? { Code: code, Mid: mid, Caller: caller, CodeSign: sign, Timestamp: timestamp }
          : undefined,
      }),
    [accountRoomId, biliAuthCode, bridge, caller, code, isDemoMode, mid, sign, timestamp],
  )

  useEffect(() => {
    if (!shouldAutoConnect) return bridge.stop
    const timer = window.setTimeout(() => void connect(), 0)
    return () => {
      window.clearTimeout(timer)
      bridge.stop()
    }
  }, [bridge, connect, shouldAutoConnect])

  return useMemo(
    () => ({
      ...snapshot,
      isServerFetcherOnline,
      connect,
      disconnect: bridge.disconnect,
      onEvent: bridge.onEvent,
    }),
    [bridge, connect, isServerFetcherOnline, snapshot],
  )
}
