import { useEffect, useEffectEvent, useState } from 'react'

interface MicFrame {
  speaking: boolean
  level: number
}
const silent: MicFrame = { speaking: false, level: 0 }

function analyseLevel(analyser: AnalyserNode, data: Float32Array<ArrayBuffer>) {
  analyser.getFloatTimeDomainData(data)
  let squared = 0
  for (const sample of data) squared += sample * sample
  return Math.min(100, Math.round(Math.sqrt(squared / data.length) * 240))
}

export function useVoiceAvatarsMic(threshold: number, onFrame: (frame: MicFrame) => void) {
  const [request, setRequest] = useState<object | null>(null)
  const [sample, setSample] = useState<{ request: object; level: number }>()
  const [failure, setFailure] = useState<{ request: object; message: string }>()
  const getThreshold = useEffectEvent(() => threshold)
  const send = useEffectEvent(onFrame)
  const error = failure?.request === request ? failure?.message : undefined
  const level = sample?.request === request ? sample?.level : undefined

  useEffect(() => {
    if (!request) return
    const captureRequest = request
    const abort = new AbortController()
    let media: MediaStream | undefined
    let context: AudioContext | undefined
    let frame = 0
    let wasSpeaking = false
    let holdUntil = 0
    let lastFrameAt = -Infinity

    function release() {
      cancelAnimationFrame(frame)
      for (const track of media?.getTracks() ?? []) track.stop()
      if (context && context.state !== 'closed') void context.close()
      if (wasSpeaking) send(silent)
    }

    function fail(cause: unknown) {
      if (abort.signal.aborted) return
      abort.abort()
      release()
      setFailure({
        request: captureRequest,
        message: cause instanceof Error ? cause.message : '麦克风不可用',
      })
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined')
        throw new Error('当前环境不支持麦克风采集')
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (abort.signal.aborted) {
        for (const track of stream.getTracks()) track.stop()
        return
      }
      media = stream
      for (const track of stream.getAudioTracks())
        track.addEventListener('ended', () => fail(new Error('麦克风已断开')), {
          signal: abort.signal,
        })
      context = new AudioContext()
      const analyser = context.createAnalyser()
      analyser.fftSize = 512
      context.createMediaStreamSource(stream).connect(analyser)
      if (context.state === 'suspended') await context.resume()
      if (abort.signal.aborted) return
      const data = new Float32Array(analyser.fftSize)
      const tick = (now: number) => {
        const measuredLevel = analyseLevel(analyser, data)
        if (measuredLevel >= getThreshold()) holdUntil = now + 220
        const speaking = now < holdUntil
        if (speaking !== wasSpeaking || now - lastFrameAt >= 120) {
          wasSpeaking = speaking
          lastFrameAt = now
          setSample({ request: captureRequest, level: measuredLevel })
          send({ speaking, level: speaking ? measuredLevel : 0 })
        }
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }

    void start().catch(fail)
    return () => {
      if (abort.signal.aborted) return
      abort.abort()
      release()
    }
  }, [request])

  return {
    level,
    error,
    active: Boolean(request && !error),
    toggle: () => setRequest(request && !error ? null : {}),
  }
}
