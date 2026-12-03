import { stat } from '@tauri-apps/plugin-fs'
import { toast } from '@vtsuru/ui'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { getFfmpegJob } from '../tauri/ffmpeg'
import { isTauriRuntime } from '../tauri/runtime'
import { desktopKvSet, readPreviousDesktopKv } from '../tauri/storage'
import {
  exportClip,
  releaseClipBuffer,
  removeClipBufferFiles,
  startClipBuffer,
  type ClipBuffer,
} from '../tauri/streamClip'
import { resolveBilibiliStream } from '../transcription/bilibili'
import { danmakuClientStore } from './danmakuClientStore'
import { desktopAuthStore } from './desktopAuthStore'

interface StreamClipConfig {
  bufferSeconds: number
  segmentSeconds: number
  defaultClipSeconds: number
  outputDir: string
  autoTriggerOnBurst: boolean
  burstWindowSeconds: number
  burstThreshold: number
  burstCooldownSeconds: number
}

type SavedStreamClip = Awaited<ReturnType<typeof exportClip>>
type BufferState = 'idle' | 'starting' | 'recording' | 'stopping'

const CONFIG_KEY = 'vtsuru-stream-clip-config-v1'
const HISTORY_KEY = 'vtsuru-stream-clip-history-v1'
const DEFAULT_CONFIG: StreamClipConfig = {
  bufferSeconds: 180,
  segmentSeconds: 10,
  defaultClipSeconds: 45,
  outputDir: '',
  autoTriggerOnBurst: false,
  burstWindowSeconds: 15,
  burstThreshold: 35,
  burstCooldownSeconds: 90,
}

interface StreamClipState {
  config: StreamClipConfig
  bufferState: BufferState
  saving: boolean
  error: string
  clips: SavedStreamClip[]
  init: () => Promise<void>
  updateConfig: (patch: Partial<StreamClipConfig>) => Promise<void>
  start: () => Promise<void>
  stop: () => Promise<void>
  saveStreamClip: (label?: string, seconds?: number) => Promise<void>
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function reportStreamClipError(error: unknown): void {
  toast.error(errorText(error))
}

function clipSeconds(value: number, minimum: number, maximum: number): number {
  if (!Number.isFinite(value)) throw new Error('高能切片时长无效')
  return Math.min(Math.max(Math.round(value), minimum), maximum)
}

async function restoreClips() {
  if (!isTauriRuntime()) return []
  const stored =
    await readPreviousDesktopKv<Array<Partial<SavedStreamClip> & { filePath?: string }>>(
      HISTORY_KEY,
    )
  const records = await Promise.all(
    (stored ?? []).slice(0, 50).map(async (clip) => {
      const path = clip.path ?? clip.filePath
      if (!path || !clip.id || !clip.label || !clip.durationSeconds || !clip.createdAt) return null
      const file = await stat(path).catch(() => null)
      if (!file?.isFile || !file.size) return null
      return {
        id: clip.id,
        label: clip.label,
        path,
        durationSeconds: clip.durationSeconds,
        createdAt: clip.createdAt,
      }
    }),
  )
  return records.filter((clip) => clip !== null)
}

export const streamClipStore = createStore<StreamClipState>((set, get) => {
  let buffer: ClipBuffer | null = null
  let bufferSpan = DEFAULT_CONFIG.bufferSeconds
  let disposeMonitoring: (() => void) | null = null
  let saving: Promise<void> | null = null

  function monitor(active: ClipBuffer) {
    let recentDanmaku: number[] = []
    let scheduled: ReturnType<typeof setTimeout> | undefined
    let lastBurst = -Infinity
    const unsubscribe = danmakuClientStore.getState().onEvent((event) => {
      const cfg = get().config
      if (event.kind !== 'danmaku' || !cfg.autoTriggerOnBurst || scheduled) return
      const now = Date.now()
      recentDanmaku = recentDanmaku.filter(
        (received) => received >= now - cfg.burstWindowSeconds * 1000,
      )
      recentDanmaku.push(now)
      if (
        recentDanmaku.length < cfg.burstThreshold ||
        now - lastBurst < cfg.burstCooldownSeconds * 1000
      )
        return
      const count = recentDanmaku.length
      lastBurst = now
      recentDanmaku = []
      scheduled = setTimeout(() => {
        scheduled = undefined
        if (buffer === active && get().config.autoTriggerOnBurst && !saving) {
          void get().saveStreamClip(`弹幕高能_${count}条`).catch(reportStreamClipError)
        }
      }, 15_000)
    })

    const poll = setInterval(() => {
      void getFfmpegJob(active.id)
        .then(async (status) => {
          if (buffer !== active || status.state === 'running' || get().bufferState !== 'recording')
            return
          disposeMonitoring?.()
          buffer = null
          set({ bufferState: 'idle', error: status.message || 'FFmpeg 缓存已停止' })
          await saving?.catch(() => undefined)
          await removeClipBufferFiles(active)
        })
        .catch((error) => set({ error: errorText(error) }))
    }, 3000)

    return () => {
      unsubscribe()
      clearInterval(poll)
      clearTimeout(scheduled)
    }
  }

  return {
    config: DEFAULT_CONFIG,
    bufferState: 'idle',
    saving: false,
    error: '',
    clips: [],
    async init() {
      const [stored, clips] = await Promise.all([
        readPreviousDesktopKv<Partial<StreamClipConfig>>(CONFIG_KEY),
        restoreClips(),
      ])
      set({ config: { ...DEFAULT_CONFIG, ...stored }, clips })
    },
    async updateConfig(patch) {
      const config = { ...get().config, ...patch }
      set({ config })
      await desktopKvSet(CONFIG_KEY, config)
    },
    async start() {
      if (get().bufferState !== 'idle') return
      const { account, isDemoMode } = desktopAuthStore.getState()
      if (!isTauriRuntime() || isDemoMode || !account?.biliRoomId) {
        throw new Error('请在桌面客户端登录并绑定 B 站直播间')
      }
      set({ bufferState: 'starting', error: '' })
      try {
        const { config } = get()
        bufferSpan = clipSeconds(config.bufferSeconds, 30, 1800)
        const segmentSpan = clipSeconds(config.segmentSeconds, 5, 30)
        const source = await resolveBilibiliStream(account.biliRoomId)
        if (desktopAuthStore.getState().account?.id !== account.id) {
          throw new Error('账号已切换，请重新启动缓存')
        }
        buffer = await startClipBuffer(source.url, bufferSpan, segmentSpan)
        disposeMonitoring = monitor(buffer)
        set({ bufferState: 'recording' })
      } catch (error) {
        set({ bufferState: 'idle' })
        throw error
      }
    },
    async stop() {
      const active = buffer
      if (!active || get().bufferState !== 'recording') return
      set({ bufferState: 'stopping' })
      try {
        await saving?.catch(() => undefined)
        await releaseClipBuffer(active)
        disposeMonitoring?.()
        disposeMonitoring = null
        buffer = null
        set({ bufferState: 'idle', error: '' })
      } catch (error) {
        set({ bufferState: 'recording' })
        throw error
      }
    },
    async saveStreamClip(label, seconds) {
      if (saving) throw new Error('已有切片正在导出')
      if (!buffer || get().bufferState !== 'recording') throw new Error('请先启动直播缓存')
      const { config } = get()
      const duration = clipSeconds(seconds ?? config.defaultClipSeconds, 1, bufferSpan)
      set({ saving: true })
      saving = exportClip(buffer, label?.trim() || '高光时刻', duration, config.outputDir).then(
        async (clip) => {
          const clips = [clip, ...get().clips].slice(0, 50)
          set({ clips })
          await desktopKvSet(HISTORY_KEY, clips)
          toast.success(`已保存高能切片「${clip.label}」`)
        },
      )
      try {
        await saving
      } finally {
        saving = null
        set({ saving: false })
      }
    },
  }
})

export function useStreamClipStore<T>(selector: (state: StreamClipState) => T): T {
  return useStore(streamClipStore, selector)
}
