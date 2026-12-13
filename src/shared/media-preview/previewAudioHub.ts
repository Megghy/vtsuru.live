import { readonly, ref } from 'vue'

const VOLUME_STORAGE_KEY = 'vtsuru:preview-audio-volume'

function readStoredVolume(): number {
  if (typeof window === 'undefined') return 0.85
  try {
    const raw = window.localStorage.getItem(VOLUME_STORAGE_KEY)
    const parsed = raw == null ? Number.NaN : Number(raw)
    if (Number.isFinite(parsed)) return Math.min(1, Math.max(0, parsed))
  } catch {
    // 忽略隐私模式存储异常
  }
  return 0.85
}

const activeId = ref<string | null>(null)
const activeUrl = ref<string | null>(null)
const isPlaying = ref(false)
const isLoading = ref(false)
const currentTime = ref(0)
const duration = ref(0)
const volume = ref(readStoredVolume())
const errorMessage = ref<string | null>(null)

const externalStoppers = new Map<string, () => void>()
let audioEl: HTMLAudioElement | null = null

function notifyExternalStoppers(exceptId?: string) {
  for (const [id, stop] of externalStoppers.entries()) {
    if (id === exceptId) continue
    try {
      stop()
    } catch {
      // 忽略已卸载外部播放器的停止异常
    }
  }
}

function ensureAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null
  if (!audioEl) {
    const el = new Audio()
    el.preload = 'metadata'
    el.volume = volume.value
    el.addEventListener('loadedmetadata', () => {
      duration.value = Number.isFinite(el.duration) ? el.duration : 0
    })
    el.addEventListener('durationchange', () => {
      duration.value = Number.isFinite(el.duration) ? el.duration : 0
    })
    el.addEventListener('timeupdate', () => {
      currentTime.value = el.currentTime || 0
    })
    el.addEventListener('playing', () => {
      isPlaying.value = true
      isLoading.value = false
      errorMessage.value = null
    })
    el.addEventListener('waiting', () => {
      isLoading.value = true
    })
    el.addEventListener('canplay', () => {
      isLoading.value = false
    })
    el.addEventListener('pause', () => {
      isPlaying.value = false
      isLoading.value = false
    })
    el.addEventListener('ended', () => {
      isPlaying.value = false
      isLoading.value = false
      currentTime.value = 0
    })
    el.addEventListener('error', () => {
      isPlaying.value = false
      isLoading.value = false
      errorMessage.value = '音频加载失败'
    })
    audioEl = el
  }
  return audioEl
}

export function registerPreviewMediaStopper(id: string, stopper: () => void): () => void {
  externalStoppers.set(id, stopper)
  return () => {
    if (externalStoppers.get(id) === stopper) {
      externalStoppers.delete(id)
    }
  }
}

export function claimPreviewPlayback(ownerId: string) {
  notifyExternalStoppers(ownerId)
  if (audioEl && activeId.value !== ownerId) {
    audioEl.pause()
    isPlaying.value = false
    isLoading.value = false
  }
}

export async function playPreviewAudio(id: string, url: string) {
  const el = ensureAudio()
  if (!el || !url) return

  notifyExternalStoppers(id)
  errorMessage.value = null

  if (activeId.value !== id || activeUrl.value !== url) {
    el.pause()
    activeId.value = id
    activeUrl.value = url
    currentTime.value = 0
    duration.value = 0
    isLoading.value = true
    el.src = url
    el.load()
  }

  el.volume = volume.value
  try {
    await el.play()
  } catch (err) {
    isPlaying.value = false
    isLoading.value = false
    if (err instanceof DOMException && err.name === 'AbortError') return
    errorMessage.value = '无法播放音频'
  }
}

export function pausePreviewAudio() {
  if (audioEl) audioEl.pause()
  isPlaying.value = false
  isLoading.value = false
}

export function stopPreviewAudio(id?: string) {
  if (id && activeId.value !== id) return
  if (audioEl) {
    audioEl.pause()
    audioEl.currentTime = 0
  }
  activeId.value = null
  activeUrl.value = null
  isPlaying.value = false
  isLoading.value = false
  currentTime.value = 0
  duration.value = 0
  errorMessage.value = null
}

export function stopAllPreviewMedia() {
  notifyExternalStoppers()
  stopPreviewAudio()
}

export async function togglePreviewAudio(id: string, url: string) {
  if (activeId.value === id && activeUrl.value === url && isPlaying.value) {
    pausePreviewAudio()
    return
  }
  await playPreviewAudio(id, url)
}

export function seekPreviewAudio(id: string, seconds: number) {
  if (activeId.value !== id || !audioEl) return
  const max = Number.isFinite(audioEl.duration) ? audioEl.duration : duration.value
  const target = Math.max(0, Math.min(seconds, max || seconds))
  audioEl.currentTime = target
  currentTime.value = target
}

export function setPreviewAudioVolume(nextVolume: number) {
  const clamped = Math.min(1, Math.max(0, nextVolume))
  volume.value = clamped
  if (audioEl) audioEl.volume = clamped
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped))
    } catch {
      // 忽略存储异常
    }
  }
}

export function usePreviewAudioHub() {
  return {
    activeId: readonly(activeId),
    activeUrl: readonly(activeUrl),
    isPlaying: readonly(isPlaying),
    isLoading: readonly(isLoading),
    currentTime: readonly(currentTime),
    duration: readonly(duration),
    volume: readonly(volume),
    errorMessage: readonly(errorMessage),
    play: playPreviewAudio,
    pause: pausePreviewAudio,
    stop: stopPreviewAudio,
    stopAll: stopAllPreviewMedia,
    toggle: togglePreviewAudio,
    seek: seekPreviewAudio,
    setVolume: setPreviewAudioVolume,
    claimPlayback: claimPreviewPlayback,
    registerStopper: registerPreviewMediaStopper,
  }
}
