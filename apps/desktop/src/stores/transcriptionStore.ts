import { listen } from '@tauri-apps/api/event'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { isTauriRuntime, strictInvoke } from '../tauri/runtime'
import { desktopKvSet, readPreviousDesktopKv } from '../tauri/storage'
import { stopStaleTranscriptionJobs } from '../transcription/ffmpeg'
import {
  createSession,
  type TranscriptLine,
  type TranscriptionPhase,
} from '../transcription/session'
import {
  createProfile,
  validateProfile,
  type TranscriptionSettings,
} from '../transcription/settings'
import { desktopAuthStore } from './desktopAuthStore'

const key = 'transcription.settings'
const defaultProfile = createProfile('tencent')
const defaults: TranscriptionSettings = {
  activeProfileId: defaultProfile.id,
  profiles: [defaultProfile],
  syncObsSubtitle: false,
  obsSubtitleChannel: 'default',
  customFfmpegPath: '',
}

interface TranscriptionState {
  running: boolean
  phase: TranscriptionPhase
  ffmpegAvailable: boolean
  ffmpegDownloading: boolean
  ffmpegDownloadPct: number
  settings: TranscriptionSettings
  partialText: string
  lines: TranscriptLine[]
  archivedCount: number
  archiveError: string
  obsError: string
  runtimeError: string
  stderrLine: string
  archivePending: boolean
  init: () => Promise<void>
  updateSettings: (patch: Partial<TranscriptionSettings>) => Promise<void>
  checkFfmpeg: () => Promise<void>
  downloadFfmpeg: () => Promise<void>
  setCustomFfmpegPath: (path: string) => Promise<void>
  start: () => Promise<void>
  stop: () => Promise<void>
}

let demoTimer: ReturnType<typeof setInterval> | undefined
let session: ReturnType<typeof createSession> | undefined
let starting: Promise<void> | undefined
let stopping: Promise<void> | undefined

export const transcriptionStore = createStore<TranscriptionState>((set, get) => ({
  running: false,
  phase: 'idle',
  ffmpegAvailable: false,
  ffmpegDownloading: false,
  ffmpegDownloadPct: 0,
  settings: defaults,
  partialText: '',
  lines: [],
  archivedCount: 0,
  archiveError: '',
  obsError: '',
  runtimeError: '',
  stderrLine: '',
  archivePending: false,

  async init() {
    const saved = await readPreviousDesktopKv<Partial<TranscriptionSettings>>(key)
    const profiles = saved?.profiles?.length ? saved.profiles : defaults.profiles
    const settings = {
      ...defaults,
      ...saved,
      profiles,
      activeProfileId:
        profiles.find(({ id }) => id === saved?.activeProfileId)?.id ?? profiles[0]!.id,
    }
    set({ settings })
    if (!isTauriRuntime()) return
    try {
      if (settings.customFfmpegPath) {
        await strictInvoke('set_custom_ffmpeg_path', { path: settings.customFfmpegPath })
      }
      await stopStaleTranscriptionJobs()
      await get().checkFfmpeg()
    } catch (error) {
      set({ runtimeError: String(error) })
    }
  },

  async updateSettings(patch) {
    const settings = { ...get().settings, ...patch }
    set({ settings })
    await desktopKvSet(key, settings)
  },

  async checkFfmpeg() {
    if (!isTauriRuntime()) {
      set({ ffmpegAvailable: desktopAuthStore.getState().isDemoMode })
      return
    }
    const { available } = await strictInvoke<{ available: boolean }>('get_ffmpeg_status')
    set({ ffmpegAvailable: available })
  },

  async downloadFfmpeg() {
    set({ ffmpegDownloading: true, ffmpegDownloadPct: 0 })
    try {
      const unlisten = await listen<{ percent: number }>(
        'ffmpeg://download-progress',
        ({ payload }) => {
          set({ ffmpegDownloadPct: Math.round(payload.percent) })
        },
      )
      try {
        await strictInvoke('download_ffmpeg')
        await get().checkFfmpeg()
      } finally {
        unlisten()
      }
    } catch (error) {
      set({ runtimeError: String(error) })
    } finally {
      set({ ffmpegDownloading: false })
    }
  },

  async setCustomFfmpegPath(path) {
    try {
      await strictInvoke('set_custom_ffmpeg_path', { path })
      await get().updateSettings({ customFfmpegPath: path })
      await get().checkFfmpeg()
      set({ runtimeError: '' })
    } catch (error) {
      set({ runtimeError: String(error) })
    }
  },

  async start() {
    if (get().running || stopping || session) return
    set({
      running: true,
      phase: 'resolving_stream',
      runtimeError: '',
      archiveError: '',
      obsError: '',
      stderrLine: '',
      partialText: '',
      lines: [],
      archivedCount: 0,
    })
    const { isDemoMode, account } = desktopAuthStore.getState()
    const onLine = (line: TranscriptLine) => set((s) => ({ lines: [...s.lines, line].slice(-200) }))
    if (isDemoMode) {
      set({ phase: 'running' })
      demoTimer = setInterval(() => {
        const now = Date.now()
        onLine({
          id: String(now),
          text: '欢迎大家来到今晚的直播间！',
          startedAt: now - 2000,
          endedAt: now,
        })
      }, 3200)
      return
    }
    try {
      if (!isTauriRuntime()) throw new Error('请在桌面客户端启动转写')
      if (!get().ffmpegAvailable) throw new Error('请先安装或指定 FFmpeg')
      if (!account?.biliRoomId) throw new Error('当前账户未绑定 B 站直播间')
      const { settings } = get()
      const profile = settings.profiles.find(({ id }) => id === settings.activeProfileId)
      if (!profile) throw new Error('请选择识别配置')
      validateProfile(profile)
      session = createSession({
        profile,
        roomId: account.biliRoomId,
        obsChannel: settings.syncObsSubtitle ? settings.obsSubtitleChannel : undefined,
        onPhase: (phase) => set({ phase }),
        onStderr: (stderrLine) => set({ stderrLine }),
        onLine,
        onPartial: (partialText) => set({ partialText }),
        onUploaded: (count) => set((s) => ({ archivedCount: s.archivedCount + count })),
        onError: (error) => set({ runtimeError: String(error) }),
        onArchiveError: (archiveError) => set({ archiveError }),
        onObsError: (obsError) => set({ obsError }),
        onFatal(error) {
          set({ runtimeError: error.message })
          void get().stop()
        },
      })
      starting = session.start()
      await starting
    } catch (error) {
      if (stopping) return
      set({ runtimeError: String(error) })
      await get().stop()
    } finally {
      starting = undefined
    }
  },

  async stop() {
    if (stopping) return stopping
    const current = session
    current?.cancel()
    set({ phase: 'stopping' })
    clearInterval(demoTimer)
    stopping = Promise.resolve().then(async () => {
      try {
        // Startup owns any resources acquired before cancellation.
        await starting?.catch(() => undefined)
        await current?.finish()
        session = undefined
        set({ archivePending: false, archiveError: '' })
      } catch (error) {
        set({ archivePending: true, archiveError: String(error) })
      } finally {
        const { runtimeError, archivePending } = get()
        set({
          running: false,
          phase: runtimeError || archivePending ? 'error' : 'idle',
          partialText: '',
        })
        stopping = undefined
      }
    })
    return stopping
  },
}))

export function useTranscriptionStore<T>(selector: (state: TranscriptionState) => T): T {
  return useStore(transcriptionStore, selector)
}
