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

import { studioPost } from '../auth/account'
import { useAccount } from '../auth/useAccount'

interface AppStartData {
  game_info?: { game_id?: string }
  websocket_info?: { auth_body?: string; wss_link?: string[] }
  anchor_info?: { room_id?: number; uname?: string }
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
  error: string
  isServerFetcherOnline: boolean
  eventCount: number
  connect: () => Promise<void>
  disconnect: () => void
  onEvent: (handler: (event: DanmakuEventModel) => void) => () => void
}

/**
 * Studio 管理台统一弹幕客户端桥接（供弹幕排队、弹幕抽奖、弹幕投票在浏览器端连接 OpenLive 事件流）。
 */
export function useStudioDanmakuBridge(options?: {
  autoConnect?: boolean
}): StudioDanmakuBridgeState {
  const { account, isDemoMode } = useAccount()
  const [emitter] = useState(() => new DanmakuEventEmitter(4096))

  const [status, setStatus] = useState<DanmakuConnectionStatus>('idle')
  const [roomId, setRoomId] = useState<number | null>(account?.roomId || null)
  const [anchorName, setAnchorName] = useState<string>('')
  const [error, setError] = useState<string>('')
  const [eventCount, setEventCount] = useState(0)

  const sessionRef = useRef<ReturnType<typeof connectDanmaku> | null>(null)
  const heartbeatTimerRef = useRef<number | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const biliAuthCode = account?.biliAuthCode ?? null
  const accountRoomId = account?.roomId || 0
  const isServerFetcherOnline = Boolean(
    account?.isServerFetcherOnline ?? account?.eventFetcherState?.online,
  )

  const cleanupSession = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    if (heartbeatTimerRef.current !== null) {
      window.clearInterval(heartbeatTimerRef.current)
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
    if (isDemoMode) {
      setStatus('connected')
      setRoomId(accountRoomId || 223344)
      setAnchorName('演示直播间')
      setError('')
      return
    }
    if (!biliAuthCode) {
      setStatus('error')
      setError('尚未绑定 B 站身份码')
      return
    }

    cleanupSession()
    const abort = new AbortController()
    abortRef.current = abort
    setStatus('connecting')
    setError('')

    try {
      const startData = await studioPost<AppStartData>('/api/open-live/start', undefined, {
        signal: abort.signal,
      })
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

      const gameId = startData?.game_info?.game_id
      if (gameId) {
        heartbeatTimerRef.current = window.setInterval(() => {
          void studioPost('/api/open-live/heartbeat', { gameId }).catch(() => {})
        }, 15_000)
      }
    } catch (err) {
      if (abort.signal.aborted) return
      setStatus('error')
      setError(err instanceof Error ? err.message : '连接开放平台失败')
    }
  }, [accountRoomId, biliAuthCode, cleanupSession, emitter, isDemoMode])

  const shouldAutoConnect = Boolean(
    options?.autoConnect && !isDemoMode && biliAuthCode && !isServerFetcherOnline,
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
    error,
    isServerFetcherOnline,
    eventCount,
    connect,
    disconnect,
    onEvent,
  }
}
