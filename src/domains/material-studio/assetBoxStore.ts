import { createStore, del, get, set } from 'idb-keyval'
import { computed, ref, toRaw } from 'vue'

import { extractPaletteFromImage } from './palette'
import type { AssetCategory, BrandAsset, ExtractedPalette } from './types'

const assetStore = createStore('vtsuru-material-studio', 'assets')
const draftStore = createStore('vtsuru-material-studio-drafts', 'drafts')
const ASSETS_KEY = 'brand-assets-v1'

const assets = ref<BrandAsset[]>([])
const ready = ref(false)
const loading = ref(false)
const loadFailed = ref(false)
let initPromise: Promise<void> | null = null
let mutationChain: Promise<void> = Promise.resolve()

function runSerializedMutation<T>(fn: () => Promise<T>): Promise<T> {
  const task = mutationChain.then(fn)
  mutationChain = task.then(
    () => undefined,
    () => undefined,
  )
  return task
}

function cloneAssetForIdb(item: BrandAsset): BrandAsset {
  const raw = toRaw(item)
  return {
    id: raw.id,
    name: raw.name,
    category: raw.category,
    dataUrl: raw.dataUrl,
    width: raw.width,
    height: raw.height,
    createdAt: raw.createdAt,
    palette: raw.palette
      ? {
          primary: raw.palette.primary,
          secondary: raw.palette.secondary,
          paper: raw.palette.paper,
          surface: raw.palette.surface,
          ink: raw.palette.ink,
          muted: raw.palette.muted,
          border: raw.palette.border,
          swatches: [...raw.palette.swatches],
        }
      : undefined,
  }
}

async function persistAssetsList(list: BrandAsset[]) {
  await set(
    ASSETS_KEY,
    list.map((item) => cloneAssetForIdb(item)),
    assetStore,
  )
}

async function commitAssets(next: BrandAsset[]) {
  await persistAssetsList(next)
  assets.value = next
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('读取文件失败'))
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('无法解析图片内容'))
    img.src = src
  })
}

/**
 * 保留透明通道的前提下限制最大边长，避免超大原图拖慢 IndexedDB 与 snapdom 导出。
 */
export async function optimizeLocalImageFile(file: File, maxEdge = 1600): Promise<{ dataUrl: string; width: number; height: number }> {
  const rawUrl = await readFileAsDataUrl(file)
  if (file.type === 'image/svg+xml') {
    const img = await loadImage(rawUrl)
    return { dataUrl: rawUrl, width: img.naturalWidth || 512, height: img.naturalHeight || 512 }
  }
  const img = await loadImage(rawUrl)
  const w = img.naturalWidth || img.width
  const h = img.naturalHeight || img.height
  if (Math.max(w, h) <= maxEdge) {
    return { dataUrl: rawUrl, width: w, height: h }
  }
  const ratio = maxEdge / Math.max(w, h)
  const tw = Math.max(1, Math.round(w * ratio))
  const th = Math.max(1, Math.round(h * ratio))
  const canvas = document.createElement('canvas')
  canvas.width = tw
  canvas.height = th
  const ctx = canvas.getContext('2d')
  if (!ctx) return { dataUrl: rawUrl, width: w, height: h }
  ctx.drawImage(img, 0, 0, tw, th)
  const outType = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png'
  const outUrl = outType === 'image/jpeg' ? canvas.toDataURL('image/jpeg', 0.92) : canvas.toDataURL('image/png')
  return { dataUrl: outUrl, width: tw, height: th }
}

async function ensureLoaded() {
  if (ready.value) return
  if (initPromise) return initPromise
  loading.value = true
  loadFailed.value = false
  initPromise = (async () => {
    try {
      const saved = await get<BrandAsset[]>(ASSETS_KEY, assetStore)
      assets.value = Array.isArray(saved) ? saved : []
      ready.value = true
      loadFailed.value = false
    } catch (error) {
      console.warn('[material-studio] 读取品牌素材箱失败', error)
      loadFailed.value = true
      ready.value = false
      initPromise = null
    } finally {
      loading.value = false
    }
  })()
  return initPromise
}

function assertStoreWritable() {
  if (loadFailed.value || !ready.value) {
    throw new Error('本地素材库读取失败，已阻止写入以防止覆盖已有素材')
  }
}

export function useBrandAssetBox() {
  void ensureLoaded()

  const assetsByCategory = computed<Record<AssetCategory, BrandAsset[]>>(() => {
    const grouped: Record<AssetCategory, BrandAsset[]> = {
      portrait: [],
      chibi: [],
      sticker: [],
      backdrop: [],
    }
    for (const item of assets.value) {
      grouped[item.category]?.push(item)
    }
    return grouped
  })

  function findAsset(id: string | null | undefined): BrandAsset | undefined {
    if (!id) return undefined
    return assets.value.find((item) => item.id === id)
  }

  async function addAssetFromFile(file: File, category: AssetCategory): Promise<BrandAsset> {
    await ensureLoaded()
    assertStoreWritable()
    const maxEdge = category === 'backdrop' ? 2048 : category === 'portrait' ? 1600 : 1024
    const { dataUrl, width, height } = await optimizeLocalImageFile(file, maxEdge)
    let palette: ExtractedPalette | undefined
    if (category === 'portrait' || category === 'chibi' || category === 'backdrop') {
      try {
        palette = await extractPaletteFromImage(dataUrl)
      } catch {
        palette = undefined
      }
    }
    const cleanName = file.name.replace(/\.[^/.]+$/, '').trim() || '未命名素材'
    const entry: BrandAsset = {
      id: `${category}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName.slice(0, 48),
      category,
      dataUrl,
      width,
      height,
      createdAt: Date.now(),
      palette,
    }
    return runSerializedMutation(async () => {
      await ensureLoaded()
      assertStoreWritable()
      const next = [entry, ...assets.value]
      await commitAssets(next)
      return entry
    })
  }

  async function renameAsset(id: string, name: string) {
    const trimmed = name.trim().slice(0, 48)
    if (!trimmed) return
    return runSerializedMutation(async () => {
      await ensureLoaded()
      assertStoreWritable()
      const next = assets.value.map((item) => (item.id === id ? { ...item, name: trimmed } : item))
      await commitAssets(next)
    })
  }

  async function removeAsset(id: string) {
    return runSerializedMutation(async () => {
      await ensureLoaded()
      assertStoreWritable()
      const next = assets.value.filter((item) => item.id !== id)
      await commitAssets(next)
    })
  }

  async function extractAndSavePalette(id: string): Promise<ExtractedPalette | null> {
    return runSerializedMutation(async () => {
      await ensureLoaded()
      assertStoreWritable()
      const target = assets.value.find((item) => item.id === id)
      if (!target) return null
      const palette = await extractPaletteFromImage(target.dataUrl)
      const next = assets.value.map((item) => (item.id === id ? { ...item, palette } : item))
      await commitAssets(next)
      return palette
    })
  }

  return {
    assets,
    assetsByCategory,
    ready,
    loading,
    loadFailed,
    ensureLoaded,
    findAsset,
    addAssetFromFile,
    renameAsset,
    removeAsset,
    extractAndSavePalette,
  }
}

export async function loadStudioDraft<T>(key: string): Promise<T | null> {
  const raw = await get<T>(key, draftStore)
  return raw ?? null
}

export async function saveStudioDraft<T>(key: string, value: T): Promise<void> {
  // 经 JSON 往返剥离 Vue 响应式 Proxy，避免 IndexedDB DataCloneError
  const serializable = JSON.parse(JSON.stringify(value)) as T
  await set(key, serializable, draftStore)
}

export async function clearStudioDraft(key: string): Promise<void> {
  await del(key, draftStore)
}
