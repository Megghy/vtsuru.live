import { getDefaultRealtimeBus } from '@vtsuru/api'
import { useEffect, useState } from 'react'

import { asRecord, readBool, readNum, readStr } from '../lib/obs-params'
import type { ObsWidgetRenderProps } from './widget-types'

interface VoiceSample {
  speaking: boolean
  volume: number
}

interface RuntimeState {
  expressionId?: string
  isSpeaking?: boolean
  volume?: number
  muted?: boolean
  away?: boolean
}

function usePngtuberChannel(userId: string, channel: string, mock: boolean) {
  const [runtime, setRuntime] = useState<RuntimeState>({})
  const [connected, setConnected] = useState(false)
  useEffect(() => {
    if (!userId || mock) return
    let latestTimestamp = 0
    const topic = `pngtuber:channel:${userId}:${channel}`
    return getDefaultRealtimeBus().subscribe(
      topic,
      'state',
      (payload) => {
        const value = asRecord(payload)
        if (!value) return
        const timestamp = readNum(value, ['updatedAt'])
        if (timestamp && timestamp < latestTimestamp) return
        latestTimestamp = Math.max(timestamp, latestTimestamp)
        setRuntime((previous) => ({
          expressionId:
            value.expressionId == null ? previous.expressionId : readStr(value, ['expressionId']),
          isSpeaking:
            typeof value.isSpeaking === 'boolean' ? value.isSpeaking : previous.isSpeaking,
          volume: value.volume == null ? previous.volume : readNum(value, ['volume']),
          muted: typeof value.muted === 'boolean' ? value.muted : previous.muted,
          away: typeof value.away === 'boolean' ? value.away : previous.away,
        }))
      },
      null,
      (online) => {
        setConnected(online)
        if (!online) setRuntime((previous) => ({ ...previous, isSpeaking: false, volume: 0 }))
      },
    )
  }, [channel, mock, userId])
  return { runtime, connected, setRuntime }
}

function sampleFromPayload(
  payload: Record<string, unknown>,
  threshold: number,
  normalizedLevel: boolean,
): VoiceSample {
  const rawVolume = readNum(payload, ['volume', 'level'], Number.NaN)
  const volume = Number.isFinite(rawVolume)
    ? Math.max(0, Math.min(100, normalizedLevel && rawVolume <= 1 ? rawVolume * 100 : rawVolume))
    : readBool(payload, ['speaking', 'isSpeaking'])
      ? Math.max(threshold, 60)
      : 0
  return { volume, speaking: readBool(payload, ['speaking', 'isSpeaking'], volume >= threshold) }
}

export function usePngtuberSignals(
  {
    userId = '',
    channel = 'default',
    mock = false,
    subscribeAction,
    subscribeFrame,
  }: ObsWidgetRenderProps,
  threshold: number,
  shoutThreshold: number,
) {
  const { runtime, connected, setRuntime } = usePngtuberChannel(userId, channel, mock)
  const [audio, setAudio] = useState<VoiceSample>()
  const [testVoice, setTestVoice] = useState<VoiceSample>()

  useEffect(() => {
    let testTimer = 0
    let audioTimer = 0
    const receiveAudio = (sample: VoiceSample) => {
      window.clearTimeout(audioTimer)
      setAudio(sample)
      audioTimer = window.setTimeout(() => setAudio(undefined), 1500)
    }
    const removeAction = subscribeAction?.((action) => {
      switch (action.type) {
        case 'SET_EXPRESSION':
          setRuntime((previous) => ({
            ...previous,
            expressionId: readStr(action, ['expressionId']),
          }))
          break
        case 'TEST_VOICE': {
          const speaking = readBool(action, ['speaking'], true)
          const shout = readBool(action, ['shout'])
          const volume = shout
            ? 100
            : Math.min(Math.max(threshold, 50), Math.max(0, shoutThreshold - 1))
          setTestVoice({ speaking, volume: speaking ? volume : 0 })
          window.clearTimeout(testTimer)
          testTimer = window.setTimeout(() => setTestVoice(undefined), 1000)
          break
        }
        case 'AUDIO_FRAME':
          receiveAudio(sampleFromPayload(action, threshold, false))
          break
      }
    })
    const removeFrame = subscribeFrame?.((frame) =>
      receiveAudio(sampleFromPayload(frame, threshold, true)),
    )
    return () => {
      window.clearTimeout(testTimer)
      window.clearTimeout(audioTimer)
      removeFrame?.()
      removeAction?.()
    }
  }, [setRuntime, shoutThreshold, subscribeAction, subscribeFrame, threshold])

  return { runtime, connected, audio, testVoice }
}
