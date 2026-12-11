import { removeBackground, removeForeground, segmentForeground, preload, type Config } from '@imgly/background-removal'
import { reactive, ref } from 'vue'

import { hasServerAuth, removeBgServer, ServerToolError } from '@/api/ai-tools'

export type RemoveBgEngine = 'server' | 'local'
export type ServerModelType = 'anime' | 'general'
export type ProcessMode = 'remove-bg' | 'remove-fg' | 'mask'
export type OutputFormat = 'image/png' | 'image/jpeg' | 'image/webp'
export type DeviceType = 'cpu' | 'gpu'
export type ModelType = 'isnet' | 'isnet_fp16' | 'isnet_quint8'

export interface RemoveBgOptions {
  engine: RemoveBgEngine
  serverModel: ServerModelType
  mode: ProcessMode
  model: ModelType
  device: DeviceType
  format: OutputFormat
  quality: number
  proxyToWorker: boolean
}

const STORAGE_KEY = 'remove-bg-options'

function defaultOptions(): RemoveBgOptions {
  return {
    engine: 'server',
    serverModel: 'anime',
    mode: 'remove-bg',
    model: 'isnet_fp16',
    device: 'cpu',
    format: 'image/png',
    quality: 0.8,
    proxyToWorker: true,
  }
}

function loadOptions(): RemoveBgOptions {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) return { ...defaultOptions(), ...JSON.parse(saved) }
  } catch (err) {
    console.warn('[useRemoveBg] 读取本地配置失败，已恢复默认配置:', err)
  }
  return defaultOptions()
}

function saveOptions(opts: RemoveBgOptions) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(opts))
}

const options = reactive<RemoveBgOptions>(loadOptions())
const supported = ref<boolean | null>(null)
const webgpuSupported = ref<boolean | null>(null)
const progress = ref<{ key: string; current: number; total: number } | null>(null)
const lastUsedEngine = ref<RemoveBgEngine | null>(null)
const fallbackNotice = ref<string | null>(null)

export async function checkSupport(): Promise<boolean> {
  if (supported.value !== null) return supported.value
  supported.value = typeof WebAssembly !== 'undefined'
  if ((navigator as any).gpu) {
    try {
      const adapter = await (navigator as any).gpu.requestAdapter()
      webgpuSupported.value = adapter !== null
    } catch (err) {
      console.warn('[useRemoveBg] WebGPU 探测失败，降级为 CPU:', err)
      webgpuSupported.value = false
    }
  } else {
    webgpuSupported.value = false
  }
  if (options.device === 'gpu' && !webgpuSupported.value) options.device = 'cpu'
  return supported.value
}

function buildConfig(): Config {
  return {
    model: options.model,
    device: options.device,
    proxyToWorker: options.proxyToWorker,
    output: { format: options.format, quality: options.quality },
    progress: (key, current, total) => {
      progress.value = { key, current, total }
    },
  }
}

export async function preloadModel() {
  saveOptions(options)
  await preload(buildConfig())
  progress.value = null
}

async function runWithConfig(input: string | Blob, mode: ProcessMode, config: Config): Promise<Blob> {
  switch (mode) {
    case 'remove-fg':
      return removeForeground(input, config)
    case 'mask':
      return segmentForeground(input, config)
    default:
      return removeBackground(input, config)
  }
}

function toServerFormat(format: OutputFormat): 'png' | 'webp' | 'jpeg' {
  if (format === 'image/jpeg') return 'jpeg'
  if (format === 'image/webp') return 'webp'
  return 'png'
}

export async function processRemoveBg(input: string | Blob, modeOverride?: ProcessMode): Promise<Blob> {
  saveOptions(options)
  fallbackNotice.value = null
  const mode = modeOverride ?? options.mode

  if (options.engine === 'server') {
    if (hasServerAuth()) {
      try {
        const blobInput = typeof input === 'string' ? await (await fetch(input)).blob() : input
        progress.value = { key: '服务端处理中', current: 50, total: 100 }
        const result = await removeBgServer(blobInput, {
          model: options.serverModel,
          mode,
          format: toServerFormat(options.format),
          quality: Math.round(options.quality * 100),
        })
        progress.value = null
        lastUsedEngine.value = 'server'
        return result
      } catch (e: any) {
        progress.value = null
        const canFallback = e instanceof ServerToolError && e.recoverable && (await checkSupport())
        if (!canFallback) throw e
        console.warn('[useRemoveBg] 服务端抠图不可用，回退本地处理:', e.message)
        fallbackNotice.value = '服务端暂不可用，已自动切换为本地处理'
      }
    } else if (await checkSupport()) {
      fallbackNotice.value = '当前未登录，已自动使用本地处理'
    } else {
      throw new Error('请先登录后使用服务端抠图，或更换支持 WebAssembly 的浏览器')
    }
  }

  if (!(await checkSupport())) throw new Error('当前浏览器不支持（需要 WebAssembly）')
  const config = buildConfig()
  try {
    const result = await runWithConfig(input, mode, config)
    progress.value = null
    lastUsedEngine.value = 'local'
    return result
  } catch (e: any) {
    if (options.device === 'gpu' && /backend|webgpu|session/i.test(e?.message ?? '')) {
      console.warn('[useRemoveBg] WebGPU failed, falling back to CPU:', e.message)
      options.device = 'cpu'
      saveOptions(options)
      const cpuConfig = buildConfig()
      const result = await runWithConfig(input, mode, cpuConfig)
      progress.value = null
      lastUsedEngine.value = 'local'
      return result
    }
    throw e
  }
}

export function useRemoveBg() {
  return {
    options,
    supported,
    webgpuSupported,
    progress,
    lastUsedEngine,
    fallbackNotice,
    checkSupport,
    preloadModel,
    processRemoveBg,
  }
}
