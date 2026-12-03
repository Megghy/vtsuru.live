import { useRouter } from '@tanstack/react-router'
import { useRealtimeTopic } from '@vtsuru/api'
import { EventDataTypes, type DanmakuModel } from '@vtsuru/api/generated'
import {
  createDashboardEventStream,
  fromDanmakuEventModel,
  LiveDashboardView,
  type DanmakuConnectionInfo,
  type DashboardEvent,
  type SpeechControlActions,
  type SpeechControlState,
} from '@vtsuru/live-dashboard'
import { toast } from '@vtsuru/ui'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { AccountInfo } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { useStudioDanmakuBridge } from '../../realtime/useStudioDanmakuBridge'

function mapSignalRDanmaku(raw: DanmakuModel, seq: number): DashboardEvent | null {
  const ts = raw.time > 1e12 ? raw.time : raw.time * 1000
  const id = `sr-${ts}-${raw.uId ?? 0}-${seq}`
  const base = {
    id,
    key: id,
    timestamp: ts,
    time: ts,
    uid: raw.uId ?? 0,
    ouid: raw.ouId ?? '',
    username: raw.uName || '匿名观众',
    read: false,
    highlighted: false,
  }

  switch (raw.type) {
    case EventDataTypes.Message:
      return {
        ...base,
        type: 'danmaku',
        message: raw.msg ?? '',
        emojiUrl: raw.isEmoji ? (raw.msg ?? undefined) : undefined,
      }
    case EventDataTypes.SC:
      return {
        ...base,
        type: 'sc',
        message: raw.msg ?? '',
        price: raw.price ?? 0,
      }
    case EventDataTypes.Gift:
      return {
        ...base,
        type: 'gift',
        giftName: raw.msg ?? '礼物',
        giftCount: raw.num ?? 1,
        price: raw.price ?? 0,
        blindBoxName: raw.mysteryBoxName ?? undefined,
        costPrice: raw.mysteryBoxPrice ?? undefined,
      }
    case EventDataTypes.Guard:
      return {
        ...base,
        type: 'guard',
        message: raw.msg ?? '舰长',
        giftCount: raw.num ?? 1,
        price: raw.price ?? 138,
        guardLevel: raw.msg?.includes('总督') ? 1 : raw.msg?.includes('提督') ? 2 : 3,
      }
    case EventDataTypes.Enter:
      return { ...base, type: 'enter' }
    case EventDataTypes.Like:
      return { ...base, type: 'like' }
    case EventDataTypes.Follow:
      return { ...base, type: 'follow' }
    default:
      return null
  }
}

function formatSpeechText(ev: DashboardEvent): string {
  switch (ev.type) {
    case 'sc':
      return `${ev.username} 发送了 ${ev.price ?? 0} 元醒目留言：${ev.message ?? ''}`
    case 'guard':
      return `感谢 ${ev.username} 开通 ${ev.message || '大航海'}`
    case 'gift':
      return (ev.price ?? 0) >= 10
        ? `感谢 ${ev.username} 赠送 ${ev.giftCount ?? 1} 个 ${ev.giftName ?? '礼物'}`
        : ''
    case 'danmaku':
      return ev.message ? `${ev.username} 说：${ev.message}` : ''
    default:
      return ''
  }
}

export default function LiveDashboardPage() {
  const { account, isDemoMode } = useAccount()
  return (
    <LiveDashboardRoom
      key={isDemoMode ? 'demo' : account?.id}
      account={account}
      isDemoMode={isDemoMode}
    />
  )
}

function LiveDashboardRoom({
  account,
  isDemoMode,
}: {
  account: AccountInfo | null
  isDemoMode: boolean
}) {
  const router = useRouter()
  const bridge = useStudioDanmakuBridge({ autoConnect: true })

  const [stream] = useState(createDashboardEventStream)
  const { append } = stream.getState()
  const { cancelPending } = stream
  const seqRef = useRef(0)
  const { onEvent } = bridge

  // --- 轻量 Web Speech 播报队列（供播控台顶部胶囊与右键朗读） ---
  const [canSpeech, setCanSpeech] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [speakingText, setSpeakingText] = useState('')
  const [queueCount, setQueueCount] = useState(0)
  const speechQueueRef = useRef<string[]>([])
  const isSpeakingRef = useRef(false)
  const isPausedRef = useRef(false)
  const canSpeechRef = useRef(false)

  useEffect(() => {
    canSpeechRef.current = canSpeech
  }, [canSpeech])

  useEffect(() => {
    isPausedRef.current = isPaused
  }, [isPaused])

  const pumpSpeechQueueRef = useRef<() => void>(() => {})

  const pumpSpeechQueue = useCallback(() => {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      !canSpeechRef.current ||
      isPausedRef.current ||
      isSpeakingRef.current
    ) {
      return
    }
    const nextText = speechQueueRef.current.shift()
    setQueueCount(speechQueueRef.current.length)
    if (!nextText) return

    isSpeakingRef.current = true
    setIsSpeaking(true)
    setSpeakingText(nextText)

    const utter = new SpeechSynthesisUtterance(nextText)
    utter.lang = 'zh-CN'
    utter.rate = 1.05
    utter.addEventListener('end', () => {
      isSpeakingRef.current = false
      setIsSpeaking(false)
      setSpeakingText('')
      pumpSpeechQueueRef.current()
    })
    utter.addEventListener('error', () => {
      isSpeakingRef.current = false
      setIsSpeaking(false)
      setSpeakingText('')
      pumpSpeechQueueRef.current()
    })
    window.speechSynthesis.speak(utter)
  }, [])

  useEffect(() => {
    pumpSpeechQueueRef.current = pumpSpeechQueue
  }, [pumpSpeechQueue])

  const enqueueSpeechText = useCallback(
    (text: string, force = false) => {
      const trimmed = text.trim()
      if (!trimmed || typeof window === 'undefined' || !('speechSynthesis' in window)) return
      if (force) {
        window.speechSynthesis.cancel()
        speechQueueRef.current = [trimmed, ...speechQueueRef.current]
        isSpeakingRef.current = false
        canSpeechRef.current = true
        setCanSpeech(true)
        setIsPaused(false)
        isPausedRef.current = false
        pumpSpeechQueue()
        return
      }
      if (!canSpeechRef.current) return
      speechQueueRef.current.push(trimmed)
      setQueueCount(speechQueueRef.current.length)
      pumpSpeechQueue()
    },
    [pumpSpeechQueue],
  )

  const receiveEvent = useCallback(
    (event: DashboardEvent | null) => {
      if (!event) return
      append(event)
      if (canSpeechRef.current) enqueueSpeechText(formatSpeechText(event))
    },
    [append, enqueueSpeechText],
  )

  useEffect(
    () => onEvent((event) => receiveEvent(fromDanmakuEventModel(event))),
    [onEvent, receiveEvent],
  )

  const userEventsTopic =
    !isDemoMode && bridge.isServerFetcherOnline && account?.id && account.id > 0
      ? `user:events:${account.id}`
      : null

  useRealtimeTopic(
    userEventsTopic,
    'NewDanmaku',
    (payload) => {
      seqRef.current += 1
      receiveEvent(mapSignalRDanmaku(payload as DanmakuModel, seqRef.current))
    },
    { enabled: Boolean(userEventsTopic) },
  )

  useEffect(() => {
    return () => {
      cancelPending()
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [cancelPending])

  const speechState: SpeechControlState = useMemo(
    () => ({
      canSpeech,
      isSpeaking,
      isPaused,
      speakingText,
      queueCount,
    }),
    [canSpeech, isPaused, isSpeaking, queueCount, speakingText],
  )

  const speechActions: SpeechControlActions = useMemo(
    () => ({
      start: () => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
          toast.error('当前浏览器不支持语音合成读弹幕')
          return
        }
        canSpeechRef.current = true
        setCanSpeech(true)
        setIsPaused(false)
        isPausedRef.current = false
        toast.success('已开启弹幕语音播报')
        pumpSpeechQueue()
      },
      togglePause: () => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
        setIsPaused((prev) => {
          const next = !prev
          isPausedRef.current = next
          if (next) {
            window.speechSynthesis.pause()
          } else {
            window.speechSynthesis.resume()
            pumpSpeechQueue()
          }
          return next
        })
      },
      skipCurrent: () => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
        window.speechSynthesis.cancel()
        isSpeakingRef.current = false
        setIsSpeaking(false)
        setSpeakingText('')
        pumpSpeechQueue()
      },
      stop: () => {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel()
        }
        speechQueueRef.current = []
        setQueueCount(0)
        isSpeakingRef.current = false
        setIsSpeaking(false)
        setSpeakingText('')
        canSpeechRef.current = false
        setCanSpeech(false)
        setIsPaused(false)
        isPausedRef.current = false
      },
      speakEvent: (ev) => {
        const text = formatSpeechText(ev) || ev.message || `${ev.username}`
        enqueueSpeechText(text, true)
      },
    }),
    [enqueueSpeechText, pumpSpeechQueue],
  )

  const danmakuConnection: DanmakuConnectionInfo = useMemo(
    () => ({
      status: bridge.status,
      error: bridge.error || undefined,
      isServerFetcherOnline: bridge.isServerFetcherOnline,
      onReconnect: () => {
        void bridge.connect()
      },
    }),
    [bridge],
  )

  const handleNavigateManage = useCallback(
    (path: string) => {
      router.history.push(path)
    },
    [router],
  )

  const roomId = bridge.roomId ?? account?.biliRoomId ?? account?.roomId ?? 223344
  const roomTitle =
    account?.streamerInfo?.title ||
    (account?.name ? `${account.name} 的直播播控台` : 'VTsuru 实时播控台')

  return (
    <div className="h-screen overflow-hidden bg-background p-2.5 sm:p-3">
      <LiveDashboardView
        roomId={roomId}
        roomTitle={roomTitle}
        isLive={Boolean(account?.streamerInfo?.isStreaming) || bridge.status === 'connected'}
        onlineCount={account?.streamerInfo?.lastDanmakuCount ?? 0}
        accountId={account?.id}
        accountName={account?.name}
        biliAuthCode={account?.biliAuthCode}
        isDemoMode={isDemoMode}
        incomingEvents={stream}
        defaultDemoRunning={isDemoMode}
        danmakuConnection={danmakuConnection}
        speech={speechState}
        speechActions={speechActions}
        onNavigateManage={handleNavigateManage}
      />
    </div>
  )
}
