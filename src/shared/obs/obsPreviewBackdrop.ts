import { del, get, set } from 'idb-keyval'
import { computed, reactive, ref, watch } from 'vue'

export type BackdropChromaKey = 'none' | 'green' | 'white' | 'black'
export type BackdropFit = 'cover' | 'contain'

export interface ObsPreviewBackdropConfig {
  enabled: boolean
  imageDataUrl: string
  fileName: string
  chromaKey: BackdropChromaKey
  chromaTolerance: number
  fit: BackdropFit
  scale: number
  offsetX: number
  offsetY: number
  opacity: number
}

const STORAGE_KEY = 'vtsuru:obs-preview-backdrop:v1'

const DEFAULT_CONFIG: ObsPreviewBackdropConfig = {
  enabled: false,
  imageDataUrl: '',
  fileName: '',
  chromaKey: 'none',
  chromaTolerance: 42,
  fit: 'cover',
  scale: 100,
  offsetX: 0,
  offsetY: 0,
  opacity: 100,
}

const state = reactive<ObsPreviewBackdropConfig>({ ...DEFAULT_CONFIG })
const processedDataUrl = ref('')
const loaded = ref(false)
let loadStarted = false
let processingSeq = 0
let lastProcessedKey = ''
let inFlightKey = ''
let inFlightPromise: Promise<void> | null = null
let persistTimer: ReturnType<typeof setTimeout> | null = null

async function ensureLoaded() {
  if (loadStarted || typeof indexedDB === 'undefined') return
  loadStarted = true
  try {
    const saved = await get<Partial<ObsPreviewBackdropConfig>>(STORAGE_KEY)
    if (saved && typeof saved === 'object') {
      Object.assign(state, DEFAULT_CONFIG, saved)
    }
  } catch {
    // ignore storage read failures in restricted contexts
  } finally {
    loaded.value = true
  }
}

function schedulePersist() {
  if (typeof indexedDB === 'undefined') return
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    void set(STORAGE_KEY, { ...state }).catch(() => {})
  }, 200)
}

async function applyChromaKey(
  sourceUrl: string,
  mode: BackdropChromaKey,
  tolerance: number,
): Promise<string> {
  if (!sourceUrl || mode === 'none' || typeof document === 'undefined') return sourceUrl

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('load failed'))
    el.src = sourceUrl
  })

  const maxSide = 1440
  const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1))
  const w = Math.max(1, Math.round((img.naturalWidth || 1) * ratio))
  const h = Math.max(1, Math.round((img.naturalHeight || 1) * ratio))

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return sourceUrl
  ctx.drawImage(img, 0, 0, w, h)

  const imageData = ctx.getImageData(0, 0, w, h)
  const data = imageData.data
  const threshold = Math.max(5, Math.min(150, tolerance))
  const feather = Math.max(10, threshold * 0.45)

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]!
    const g = data[i + 1]!
    const b = data[i + 2]!
    const a = data[i + 3]!
    if (a === 0) continue

    let dist = 999
    if (mode === 'green') {
      const greenExcess = g - Math.max(r, b)
      if (g > 70 && greenExcess > 0) {
        dist = Math.max(0, 120 - greenExcess)
      }
    } else if (mode === 'white') {
      dist = Math.hypot(255 - r, 255 - g, 255 - b)
    } else if (mode === 'black') {
      dist = Math.hypot(r, g, b)
    }

    if (dist <= threshold) {
      data[i + 3] = 0
    } else if (dist < threshold + feather) {
      const factor = (dist - threshold) / feather
      data[i + 3] = Math.round(a * factor)
    }
  }

  ctx.putImageData(imageData, 0, 0)
  return canvas.toDataURL('image/png')
}

function currentProcessKey() {
  return `${state.imageDataUrl}|${state.chromaKey}|${state.chromaTolerance}`
}

async function recomputeProcessedUrl(): Promise<void> {
  const key = currentProcessKey()
  if (key === lastProcessedKey) {
    // 命中已完成缓存时使其他仍在途的处理失效，防止旧任务晚到覆盖当前画面
    processingSeq += 1
    inFlightKey = ''
    inFlightPromise = null
    return
  }
  if (key === inFlightKey && inFlightPromise) {
    return inFlightPromise
  }

  const seq = ++processingSeq
  if (!state.imageDataUrl) {
    processedDataUrl.value = ''
    lastProcessedKey = key
    inFlightKey = ''
    inFlightPromise = null
    return
  }
  if (state.chromaKey === 'none') {
    processedDataUrl.value = state.imageDataUrl
    lastProcessedKey = key
    inFlightKey = ''
    inFlightPromise = null
    return
  }

  inFlightKey = key
  const task = (async () => {
    try {
      const out = await applyChromaKey(state.imageDataUrl, state.chromaKey, state.chromaTolerance)
      if (seq === processingSeq && currentProcessKey() === key) {
        processedDataUrl.value = out
        lastProcessedKey = key
      }
    } catch {
      if (seq === processingSeq && currentProcessKey() === key) {
        processedDataUrl.value = state.imageDataUrl
        lastProcessedKey = key
      }
    } finally {
      if (inFlightKey === key) {
        inFlightKey = ''
        inFlightPromise = null
      }
    }
  })()
  inFlightPromise = task
  return task
}

watch(
  () => [state.imageDataUrl, state.chromaKey, state.chromaTolerance] as const,
  () => {
    void recomputeProcessedUrl()
  },
)

watch(
  () => ({ ...state }),
  () => {
    if (loaded.value) schedulePersist()
  },
  { deep: true },
)

async function setImageFile(file: File): Promise<void> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.readAsDataURL(file)
  })
  state.imageDataUrl = dataUrl
  state.fileName = file.name
  state.enabled = true
  loaded.value = true
  schedulePersist()
  await recomputeProcessedUrl()
}

async function clearBackdrop(): Promise<void> {
  if (persistTimer) {
    clearTimeout(persistTimer)
    persistTimer = null
  }
  processingSeq += 1
  lastProcessedKey = ''
  inFlightKey = ''
  inFlightPromise = null
  Object.assign(state, DEFAULT_CONFIG)
  processedDataUrl.value = ''
  if (typeof indexedDB !== 'undefined') {
    await del(STORAGE_KEY).catch(() => {})
  }
}

export function useObsPreviewBackdrop() {
  void ensureLoaded()

  const activeImageUrl = computed(() =>
    state.enabled && processedDataUrl.value ? processedDataUrl.value : '',
  )

  return {
    config: state,
    activeImageUrl,
    setImageFile,
    clearBackdrop,
  }
}
