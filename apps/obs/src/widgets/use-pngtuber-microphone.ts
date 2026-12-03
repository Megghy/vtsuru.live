import { useEffect, useEffectEvent, useMemo, useState } from 'react'

const deviceKey = 'pngtuber:obs:microphone'
const defaultDevice = 'default'
const idle = { volume: 0, speaking: false }

type CaptureState = 'idle' | 'starting' | 'listening' | 'error'
interface VoiceSettings {
  gain: number
  threshold: number
  closeThreshold: number
  attackDelay: number
  releaseDelay: number
  noiseSuppression: boolean
}

function measureVolume(analyser: AnalyserNode, data: Float32Array<ArrayBuffer>, gain: number) {
  analyser.getFloatTimeDomainData(data)
  let energy = 0
  for (const sample of data) energy += sample * sample
  return Math.min(100, Math.sqrt(energy / data.length) * 260 * gain)
}

function createVoiceGate() {
  let speaking = false
  let crossedAt: number | undefined
  return (volume: number, cfg: VoiceSettings) => {
    const crossed = speaking ? volume < cfg.closeThreshold : volume >= cfg.threshold
    if (!crossed) {
      crossedAt = undefined
      return speaking
    }
    const now = performance.now()
    crossedAt ??= now
    if (now - crossedAt >= (speaking ? cfg.releaseDelay : cfg.attackDelay)) {
      speaking = !speaking
      crossedAt = undefined
    }
    return speaking
  }
}

function stopTracks(stream: MediaStream | undefined) {
  for (const track of stream?.getTracks() ?? []) track.stop()
}

function useInputDevices(enabled: boolean) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [deviceError, setDeviceError] = useState('')
  const [enumeration, setEnumeration] = useState({})
  const refreshDevices = () => setEnumeration({})

  useEffect(() => {
    const media = navigator.mediaDevices
    if (!enabled || !media) return
    const onChange = () => setEnumeration({})
    media.addEventListener('devicechange', onChange)
    return () => media.removeEventListener('devicechange', onChange)
  }, [enabled])

  useEffect(() => {
    if (!enabled || !navigator.mediaDevices) return
    const abort = new AbortController()
    const media = navigator.mediaDevices
    const enumerate = async () => {
      try {
        const list = await media.enumerateDevices()
        if (abort.signal.aborted) return
        setDevices(
          list.filter(
            ({ kind, deviceId }) =>
              kind === 'audioinput' && !!deviceId && deviceId !== defaultDevice,
          ),
        )
        setDeviceError('')
      } catch {
        if (!abort.signal.aborted) setDeviceError('无法读取麦克风列表')
      }
    }
    if (enumeration) void enumerate()
    return () => abort.abort()
  }, [enabled, enumeration])

  return { devices, deviceError, refreshDevices }
}

export function usePngtuberMicrophone(enabled: boolean, debug: boolean, cfg: VoiceSettings) {
  const [deviceId, setDeviceId] = useState(() => localStorage.getItem(deviceKey) || defaultDevice)
  const [intent, setIntent] = useState<object | null>({})
  const { noiseSuppression } = cfg
  const request = useMemo(
    () => enabled && intent && { intent, deviceId, noiseSuppression },
    [enabled, intent, deviceId, noiseSuppression],
  )
  const [result, setResult] = useState<{
    request: typeof request
    sample: typeof idle
    error?: string
  }>()
  const current = result?.request === request ? result : undefined
  let capture: CaptureState = 'idle'
  if (request) capture = current ? (current.error ? 'error' : 'listening') : 'starting'
  const { devices, deviceError, refreshDevices } = useInputDevices(enabled && debug)
  const refreshAfterPermission = useEffectEvent(refreshDevices)
  const getSettings = useEffectEvent(() => cfg)

  useEffect(() => {
    if (!request) return
    const { deviceId, noiseSuppression } = request
    const abort = new AbortController()
    let stream: MediaStream | undefined
    let audio: AudioContext | undefined
    let frame = 0
    const release = () => {
      cancelAnimationFrame(frame)
      stopTracks(stream)
      if (audio && audio.state !== 'closed') void audio.close()
    }
    const fail = (reason: unknown) => {
      if (abort.signal.aborted) return
      abort.abort()
      release()
      setResult({
        request,
        sample: idle,
        error: reason instanceof Error ? reason.message : '麦克风不可用',
      })
    }
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') {
        throw new Error('当前环境不支持麦克风采集')
      }
      const input = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(deviceId !== defaultDevice ? { deviceId: { exact: deviceId } } : {}),
          noiseSuppression,
          echoCancellation: false,
          autoGainControl: false,
        },
      })
      if (abort.signal.aborted) {
        stopTracks(input)
        return
      }
      stream = input
      for (const track of input.getAudioTracks()) {
        track.addEventListener('ended', () => fail(new Error('麦克风已断开')), {
          signal: abort.signal,
        })
      }
      refreshAfterPermission()
      audio = new AudioContext()
      const analyser = audio.createAnalyser()
      analyser.fftSize = 512
      audio.createMediaStreamSource(input).connect(analyser)
      if (audio.state === 'suspended') await audio.resume()
      if (abort.signal.aborted) return
      const data = new Float32Array(analyser.fftSize)
      const gate = createVoiceGate()
      const tick = () => {
        const settings = getSettings()
        const volume = measureVolume(analyser, data, settings.gain)
        const speaking = gate(volume, settings)
        setResult((last) =>
          last?.request === request &&
          last.sample.volume === volume &&
          last.sample.speaking === speaking
            ? last
            : { request, sample: { volume, speaking } },
        )
        frame = requestAnimationFrame(tick)
      }
      setResult({ request, sample: idle })
      frame = requestAnimationFrame(tick)
    }
    void start().catch(fail)
    return () => {
      if (!abort.signal.aborted) {
        abort.abort()
        release()
      }
    }
  }, [request])

  return {
    sample: current?.sample ?? idle,
    capture,
    error: current?.error || deviceError,
    devices,
    deviceId,
    refreshDevices,
    chooseDevice(value: string) {
      localStorage.setItem(deviceKey, value)
      setDeviceId(value)
    },
    start() {
      setIntent({})
    },
    stop() {
      setIntent(null)
    },
  }
}
