import {
  createDashboardEventStream,
  fromDanmakuEventModel,
  LiveDashboardView,
  type DanmakuConnectionInfo,
  type SpeechControlActions,
  type SpeechControlState,
  type TranscriptEntry,
} from '@vtsuru/live-dashboard'
import { useEffect, useMemo, useState } from 'react'

import { danmakuClientStore, useDanmakuClientStore } from '../stores/danmakuClientStore'
import { useDesktopAuth } from '../stores/desktopAuthStore'
import { useDesktopInfo } from '../stores/infoStore'
import { speechStore, useSpeechStore } from '../stores/speechAndMediaStore'
import { useTranscriptionStore } from '../stores/transcriptionStore'

export function DesktopLiveDashboardPage() {
  const account = useDesktopAuth((s) => s.account)
  const isDemoMode = useDesktopAuth((s) => s.isDemoMode)
  const roomInfo = useDesktopInfo((s) => s.roomInfo)
  const isLive = useDesktopInfo((s) => s.isLiveStreaming)
  const onlineCount = useDesktopInfo((s) => s.officialStats.onlineCount)

  const danmakuPhase = useDanmakuClientStore((s) => s.phase)
  const danmakuError = useDanmakuClientStore((s) => s.error)
  const recentEvents = useDanmakuClientStore((s) => s.recentEvents)
  const startDanmaku = useDanmakuClientStore((s) => s.start)

  const speechCanSpeech = useSpeechStore((s) => s.canSpeech)
  const speechSpeaking = useSpeechStore((s) => s.isSpeaking)
  const speechPaused = useSpeechStore((s) => s.isPaused)
  const speechText = useSpeechStore((s) => s.speakingText)
  const speechQueueCount = useSpeechStore((s) => s.queue.length)

  const transcriptLines = useTranscriptionStore((s) => s.lines)
  const partialText = useTranscriptionStore((s) => s.partialText)

  const [stream] = useState(createDashboardEventStream)

  useEffect(() => {
    for (const ev of recentEvents) {
      const converted = fromDanmakuEventModel(ev)
      if (converted) stream.getState().append(converted)
    }
    return danmakuClientStore.getState().onEvent((ev) => {
      const converted = fromDanmakuEventModel(ev)
      if (converted) stream.getState().append(converted)
    })
  }, [recentEvents, stream])

  const danmakuConnection: DanmakuConnectionInfo = useMemo(
    () => ({
      status:
        danmakuPhase === 'connected'
          ? 'connected'
          : danmakuPhase === 'connecting'
            ? 'connecting'
            : danmakuPhase === 'error'
              ? 'error'
              : 'disconnected',
      error: danmakuError || undefined,
      isServerFetcherOnline: danmakuPhase === 'connected',
      onReconnect: () => {
        void startDanmaku()
      },
    }),
    [danmakuError, danmakuPhase, startDanmaku],
  )

  const speechState: SpeechControlState = useMemo(
    () => ({
      canSpeech: speechCanSpeech,
      isSpeaking: speechSpeaking,
      isPaused: speechPaused,
      speakingText: speechText,
      queueCount: speechQueueCount,
    }),
    [speechCanSpeech, speechPaused, speechQueueCount, speechSpeaking, speechText],
  )

  const speechActions: SpeechControlActions = useMemo(
    () => ({
      start: () => speechStore.getState().init(),
      togglePause: () => speechStore.getState().togglePause(),
      skipCurrent: () => speechStore.getState().skipCurrent(),
      stop: () => speechStore.getState().stopAndClear(),
      speakEvent: (ev) => {
        const text = ev.message
          ? `${ev.username} 说 ${ev.message}`
          : `${ev.username} 送出 ${ev.giftName || ev.type}`
        speechStore.getState().speakText(text)
      },
    }),
    [],
  )

  const transcripts: TranscriptEntry[] = useMemo(() => {
    const base = transcriptLines.map((l) => ({
      id: l.id,
      timestamp: l.endedAt,
      text: l.text,
      isFinal: true,
    }))
    if (partialText.trim()) {
      base.push({
        id: 'partial-live',
        timestamp: transcriptLines[transcriptLines.length - 1]?.endedAt ?? 0,
        text: partialText,
        isFinal: false,
      })
    }
    return base
  }, [partialText, transcriptLines])

  return (
    <div className="p-2 md:p-4">
      <LiveDashboardView
        roomId={roomInfo?.roomId ?? account?.biliRoomId ?? 223344}
        roomTitle={roomInfo?.title || 'VTsuru 桌面现场播控台'}
        isLive={isLive}
        onlineCount={onlineCount}
        accountId={account?.id}
        accountName={account?.name}
        isDemoMode={isDemoMode}
        incomingEvents={stream}
        defaultDemoRunning={isDemoMode}
        danmakuConnection={danmakuConnection}
        speech={speechState}
        speechActions={speechActions}
        transcripts={transcripts}
      />
    </div>
  )
}
