import { computed, onScopeDispose, ref } from 'vue'

export interface RecordedVoice {
  file: File
  url: string
  durationSeconds: number
  mimeType: string
}

interface AudioFormatCandidate {
  mimeType: string
  ext: string
}

// 优先 m4a（Safari / 新版 Chrome 原生全端可播），其次 ogg（Firefox），最后 weba（Chromium 兜底）
const FORMAT_CANDIDATES: AudioFormatCandidate[] = [
  { mimeType: 'audio/mp4;codecs=mp4a.40.2', ext: 'm4a' },
  { mimeType: 'audio/mp4', ext: 'm4a' },
  { mimeType: 'audio/ogg;codecs=opus', ext: 'ogg' },
  { mimeType: 'audio/webm;codecs=opus', ext: 'weba' },
  { mimeType: 'audio/webm', ext: 'weba' },
]

export function pickSupportedVoiceFormat(): AudioFormatCandidate | null {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return null
  if (typeof MediaRecorder.isTypeSupported !== 'function') {
    return { mimeType: 'audio/webm', ext: 'weba' }
  }
  for (const candidate of FORMAT_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
      return candidate
    }
  }
  return null
}

export function formatVoiceDuration(seconds?: number | null): string {
  const total = Math.max(0, Math.round(seconds ?? 0))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function useVoiceRecorder(options: {
  maxDurationSeconds: () => number
  onError?: (msg: string) => void
  onRecorded?: (voice: RecordedVoice) => void
}) {
  const isRecording = ref(false)
  const isStarting = ref(false)
  const elapsedMs = ref(0)
  const level = ref(0) // 0..1 实时麦克风音量电平
  const recorded = ref<RecordedVoice | null>(null)
  const error = ref<string | null>(null)

  const isSupported = computed(
    () =>
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined' &&
      pickSupportedVoiceFormat() !== null,
  )

  const elapsedSeconds = computed(() => Math.floor(elapsedMs.value / 1000))
  const remainingSeconds = computed(() => Math.max(0, options.maxDurationSeconds() - elapsedSeconds.value))

  let mediaRecorder: MediaRecorder | null = null
  let mediaStream: MediaStream | null = null
  let audioContext: AudioContext | null = null
  let analyser: AnalyserNode | null = null
  let rafId = 0
  let tickTimer: number | undefined
  let startTimeMs = 0
  let chunks: Blob[] = []
  let cancelled = false
  let activeSessionId = 0
  let unmounted = false

  function stopTracksAndAnalyser() {
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
    if (tickTimer !== undefined) {
      window.clearInterval(tickTimer)
      tickTimer = undefined
    }
    if (audioContext) {
      void audioContext.close().catch(() => {})
      audioContext = null
      analyser = null
    }
    if (mediaStream) {
      for (const track of mediaStream.getTracks()) track.stop()
      mediaStream = null
    }
    level.value = 0
  }

  function clearRecorded() {
    if (recorded.value) {
      URL.revokeObjectURL(recorded.value.url)
      recorded.value = null
    }
  }

  function reportError(msg: string) {
    error.value = msg
    options.onError?.(msg)
  }

  function startMeter(stream: MediaStream) {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      audioContext = new AudioCtx()
      const source = audioContext.createMediaStreamSource(stream)
      analyser = audioContext.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      const data = new Uint8Array(analyser.frequencyBinCount)

      const sample = () => {
        if (!analyser || !isRecording.value) return
        analyser.getByteTimeDomainData(data)
        let sum = 0
        for (let i = 0; i < data.length; i++) {
          const norm = (data[i] - 128) / 128
          sum += norm * norm
        }
        const rms = Math.sqrt(sum / data.length)
        level.value = Math.min(1, rms * 3.2)
        rafId = requestAnimationFrame(sample)
      }
      rafId = requestAnimationFrame(sample)
    } catch {
      // 电平指示非核心路径，设备不支持 AudioContext 时静默退化
    }
  }

  async function start() {
    error.value = null
    if (isRecording.value || isStarting.value || unmounted) return
    const format = pickSupportedVoiceFormat()
    if (!format || !navigator.mediaDevices?.getUserMedia) {
      reportError('当前浏览器不支持麦克风录音')
      return
    }

    const sessionId = ++activeSessionId
    isStarting.value = true

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      if (unmounted || sessionId !== activeSessionId) {
        for (const track of stream.getTracks()) track.stop()
        return
      }
      mediaStream = stream
      chunks = []
      cancelled = false

      const recorder = new MediaRecorder(stream, {
        mimeType: format.mimeType,
        audioBitsPerSecond: 64000,
      })
      mediaRecorder = recorder

      recorder.ondataavailable = (ev) => {
        if (!cancelled && sessionId === activeSessionId && ev.data && ev.data.size > 0) {
          chunks.push(ev.data)
        }
      }

      recorder.onerror = () => {
        if (sessionId !== activeSessionId) return
        cancelled = true
        chunks = []
        activeSessionId++
        isRecording.value = false
        stopTracksAndAnalyser()
        if (recorder.state === 'recording') {
          try {
            recorder.stop()
          } catch {
            // ignore stop errors after recorder error
          }
        }
        mediaRecorder = null
        reportError('录音中断，请重试')
      }

      recorder.onstop = () => {
        const finalElapsedMs = Math.max(0, Date.now() - startTimeMs)
        if (unmounted || cancelled || sessionId !== activeSessionId) {
          return
        }

        isRecording.value = false
        stopTracksAndAnalyser()
        mediaRecorder = null

        const durationSec = Math.max(1, Math.min(options.maxDurationSeconds(), Math.round(finalElapsedMs / 1000)))
        if (finalElapsedMs < 800 || chunks.length === 0) {
          chunks = []
          reportError('录音时间太短，请至少录制 1 秒')
          return
        }

        const actualMime = recorder.mimeType || format.mimeType
        const blob = new Blob(chunks, { type: actualMime })
        chunks = []

        if (blob.size === 0) {
          reportError('未采集到音频数据，请检查麦克风权限')
          return
        }

        clearRecorded()
        const fileName = `voice-${Date.now()}.${format.ext}`
        const file = new File([blob], fileName, { type: actualMime })
        const url = URL.createObjectURL(blob)
        const result: RecordedVoice = {
          file,
          url,
          durationSeconds: durationSec,
          mimeType: actualMime,
        }
        recorded.value = result
        options.onRecorded?.(result)
      }

      startTimeMs = Date.now()
      elapsedMs.value = 0
      isRecording.value = true
      recorder.start(250)
      startMeter(stream)

      const maxMs = options.maxDurationSeconds() * 1000
      tickTimer = window.setInterval(() => {
        const next = Date.now() - startTimeMs
        elapsedMs.value = next
        if (next >= maxMs && mediaRecorder?.state === 'recording') {
          stop()
        }
      }, 100)
    } catch (err) {
      if (unmounted || sessionId !== activeSessionId) return
      stopTracksAndAnalyser()
      isRecording.value = false
      if (err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        reportError('未授予麦克风权限，请在浏览器地址栏允许访问麦克风')
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        reportError('未检测到可用的麦克风设备')
      } else {
        reportError(err instanceof Error ? err.message : '无法启动麦克风录音')
      }
    } finally {
      if (sessionId === activeSessionId) {
        isStarting.value = false
      }
    }
  }

  function stop() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop()
    }
  }

  function cancel() {
    cancelled = true
    activeSessionId++
    isStarting.value = false
    isRecording.value = false
    chunks = []
    const recorder = mediaRecorder
    mediaRecorder = null
    stopTracksAndAnalyser()
    if (recorder && recorder.state === 'recording') {
      try {
        recorder.stop()
      } catch {
        // ignore stop errors during cancel
      }
    }
  }

  onScopeDispose(() => {
    unmounted = true
    cancel()
    clearRecorded()
  })

  return {
    isSupported,
    isRecording,
    isStarting,
    elapsedMs,
    elapsedSeconds,
    remainingSeconds,
    level,
    recorded,
    error,
    start,
    stop,
    cancel,
    clearRecorded,
  }
}
