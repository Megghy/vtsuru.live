import type { EventModel } from '@vtsuru/api/generated'
import { EventDataTypes, GuardLevel } from '@vtsuru/api/generated'
import {
  connectDanmaku,
  DanmakuEventEmitter,
  normalizeRawDanmakuPacket,
  type DanmakuConnectionStatus,
  type DanmakuEventModel,
} from '@vtsuru/danmaku'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  clearInterval as clearWorkerInterval,
  setInterval as setWorkerInterval,
} from 'worker-timers'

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

export interface StudioDanmakuBridgeState {
  status: DanmakuConnectionStatus
  roomId: number | null
  anchorName: string
  anchorAvatar: string
  gameId: string
  sessionInfo: OpenLiveStartData | null
  error: string
  isServerFetcherOnline: boolean
  eventCount: number
  connect: () => Promise<void>
  disconnect: () => void
  onEvent: (handler: (event: DanmakuEventModel) => void) => () => void
}

/**
 * Studio 与 OpenLive 统一弹幕客户端桥接。
 * 支持站内登录用户的 biliAuthCode（start-internal / heartbeat-internal）
 * 与外部幻星签名参数（RequestStartOpenLiveModel: start / heartbeat）。
 */
export function useStudioDanmakuBridge(options?: {
  autoConnect?: boolean
  externalAuth?: OpenLiveAuthInfo | null
}): StudioDanmakuBridgeState {
  const { account, isDemoMode } = useAccount()
  const [emitter] = useState(() => new DanmakuEventEmitter(4096))

  const [status, setStatus] = useState<DanmakuConnectionStatus>('idle')
  const [roomId, setRoomId] = useState<number | null>(account?.roomId || null)
  const [anchorName, setAnchorName] = useState<string>('')
  const [anchorAvatar, setAnchorAvatar] = useState<string>('')
  const [gameId, setGameId] = useState<string>('')
  const [sessionInfo, setSessionInfo] = useState<OpenLiveStartData | null>(null)
  const [error, setError] = useState<string>('')
  const [eventCount, setEventCount] = useState(0)

  const sessionRef = useRef<ReturnType<typeof connectDanmaku> | null>(null)
  const heartbeatTimerRef = useRef<number | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const externalAuth = options?.externalAuth ?? null
  const externalCode = externalAuth?.Code?.trim() ?? ''
  const externalMid = externalAuth?.Mid ?? ''
  const externalCaller = externalAuth?.Caller ?? ''
  const externalSign = externalAuth?.CodeSign ?? ''
  const externalTs = externalAuth?.Timestamp ?? ''

  const biliAuthCode = account?.biliAuthCode ?? null
  const accountRoomId = account?.roomId || 0
  const isServerFetcherOnline = externalCode
    ? false
    : Boolean(account?.isServerFetcherOnline ?? account?.eventFetcherState?.online)

  const cleanupSession = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    if (heartbeatTimerRef.current !== null) {
      clearWorkerInterval(heartbeatTimerRef.current)
      heartbeatTimerRef.current = null
    }
    sessionRef.current?.stop()
    sessionRef.current = null
  }, [])

  const disconnect = useCallback(() => {
    cleanupSession()
    setStatus('disconnected')
  }, [cleanupSession])

  const connect = useCallback(async () => {
    if (isDemoMode && !externalCode) {
      setStatus('connected')
      setRoomId(accountRoomId || 223344)
      setAnchorName('演示直播间')
      setAnchorAvatar('')
      setGameId('demo-game-id')
      setSessionInfo({
        game_info: { game_id: 'demo-game-id' },
        anchor_info: { room_id: accountRoomId || 223344, uname: '演示直播间', uface: '' },
      })
      setError('')
      return
    }
    if (!externalCode && !biliAuthCode) {
      setStatus('error')
      setError('尚未绑定 B 站身份码')
      return
    }

    cleanupSession()
    const abort = new AbortController()
    abortRef.current = abort
    setStatus('connecting')
    setError('')

    const authPayload: OpenLiveAuthInfo | undefined = externalCode
      ? {
          Code: externalCode,
          Mid: externalMid,
          Caller: externalCaller,
          CodeSign: externalSign,
          Timestamp: externalTs,
        }
      : undefined

    try {
      const startData = await studioPost<OpenLiveStartData>(
        authPayload ? '/api/open-live/start' : '/api/open-live/start-internal',
        authPayload,
        { signal: abort.signal },
      )
      if (abort.signal.aborted) return

      const authBodyRaw = startData?.websocket_info?.auth_body
      const wssUrl = startData?.websocket_info?.wss_link?.[0]
      const targetRoomId = startData?.anchor_info?.room_id ?? accountRoomId ?? 0
      if (!authBodyRaw || !wssUrl || !targetRoomId) {
        throw new Error('开放平台未返回有效的 WebSocket 认证信息')
      }

      const authBody = JSON.parse(authBodyRaw) as Record<string, unknown>
      const session = connectDanmaku({
        type: 'openlive',
        roomId: targetRoomId,
        authBody,
        address: wssUrl,
      })
      sessionRef.current = session

      session.onRaw((rawText) => {
        try {
          const parsed = JSON.parse(rawText) as unknown
          const normalized = normalizeRawDanmakuPacket(parsed, targetRoomId)
          if (normalized && emitter.emit(normalized)) {
            setEventCount((c) => c + 1)
          }
        } catch {
          // 忽略非 JSON 心跳帧
        }
      })

      const startResult = await session.start(abort.signal)
      if (!startResult.success) {
        throw new Error(startResult.message || '弹幕长连接握手失败')
      }

      setStatus('connected')
      setRoomId(targetRoomId)
      setAnchorName(startData?.anchor_info?.uname ?? '')
      setAnchorAvatar(startData?.anchor_info?.uface ?? '')
      setGameId(startData?.game_info?.game_id ?? '')
      setSessionInfo(startData)

      heartbeatTimerRef.current = setWorkerInterval(() => {
        if (authPayload) {
          void studioPost('/api/open-live/heartbeat', authPayload).catch(() => {})
        } else {
          void studioGet('/api/open-live/heartbeat-internal').catch(() => {})
        }
      }, 15_000)
    } catch (err) {
      if (abort.signal.aborted) return
      setStatus('error')
      setError(err instanceof Error ? err.message : '连接开放平台失败')
    }
  }, [
    accountRoomId,
    biliAuthCode,
    cleanupSession,
    emitter,
    externalCaller,
    externalCode,
    externalMid,
    externalSign,
    externalTs,
    isDemoMode,
  ])

  const shouldAutoConnect = Boolean(
    options?.autoConnect &&
    (externalCode || (!isDemoMode && biliAuthCode && !isServerFetcherOnline)),
  )

  useEffect(() => {
    if (shouldAutoConnect) {
      const timer = window.setTimeout(() => {
        void connect()
      }, 0)
      return () => {
        window.clearTimeout(timer)
        cleanupSession()
      }
    }
    return () => {
      cleanupSession()
    }
  }, [cleanupSession, connect, shouldAutoConnect])

  const onEvent = useCallback(
    (handler: (event: DanmakuEventModel) => void) => emitter.on('*', handler),
    [emitter],
  )

  return {
    status,
    roomId,
    anchorName,
    anchorAvatar,
    gameId,
    sessionInfo,
    error,
    isServerFetcherOnline,
    eventCount,
    connect,
    disconnect,
    onEvent,
  }
}
