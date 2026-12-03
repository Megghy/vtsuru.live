import { appCacheDir, dirname, join } from '@tauri-apps/api/path'
import { mkdir, writeTextFile } from '@tauri-apps/plugin-fs'
import type { DanmakuEventModel } from '@vtsuru/danmaku'
import EasySpeech from 'easy-speech'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { isTauriRuntime, safeInvoke, strictInvoke } from '../tauri/runtime'
import { desktopKvGet, desktopKvSet, readPreviousDesktopKv } from '../tauri/storage'
import { danmakuClientStore } from './danmakuClientStore'
import { desktopAuthStore } from './desktopAuthStore'

// --- TTS 读弹幕服务 ---

export interface SpeechSettings {
  enabled: boolean
  provider: 'browser' | 'custom-api'
  voiceName: string
  rate: number
  pitch: number
  volume: number
  readDanmaku: boolean
  readGift: boolean
  readSc: boolean
  readGuard: boolean
  readEnter: boolean
  minGiftPrice: number
  danmakuTemplate: string
  giftTemplate: string
  scTemplate: string
  guardTemplate: string
  enterTemplate: string
  blockWords: string[]
  customApiUrl: string
  outputDeviceId: string
}

const DEFAULT_SPEECH_SETTINGS: SpeechSettings = {
  enabled: false,
  provider: 'browser',
  voiceName: '',
  rate: 1.05,
  pitch: 1.0,
  volume: 0.9,
  readDanmaku: true,
  readGift: true,
  readSc: true,
  readGuard: true,
  readEnter: false,
  minGiftPrice: 1,
  danmakuTemplate: '{uname} 说 {msg}',
  giftTemplate: '感谢 {uname} 赠送的 {num} 个 {gift}',
  scTemplate: '{uname} 发送 {price} 元醒目留言 {msg}',
  guardTemplate: '感谢 {uname} 开通 {gift}',
  enterTemplate: '欢迎 {uname} 来到直播间',
  blockWords: [],
  customApiUrl: '',
  outputDeviceId: 'default',
}

interface SpeechHistoryItem {
  id: string
  text: string
  reason?: string
  rejected: boolean
  timestamp: number
}

const SPEECH_KEY = 'Setting.Speech'

type LegacySpeechSettings = {
  speechInfo?: { voice: string; rate: number; pitch: number; volume: number }
  outputDeviceId?: string
  blacklistKeywords?: string[]
  enabledEvents?: Partial<Record<'message' | 'gift' | 'sc' | 'guard' | 'enter', boolean>>
}

async function readSpeechSettings(): Promise<SpeechSettings> {
  const saved = await desktopKvGet<Partial<SpeechSettings>>(SPEECH_KEY)
  if (saved) return { ...DEFAULT_SPEECH_SETTINGS, ...saved }
  const legacy = await readPreviousDesktopKv<LegacySpeechSettings>('vtsuru:setting:speech')
  if (!legacy) return DEFAULT_SPEECH_SETTINGS
  const { speechInfo, enabledEvents } = legacy
  return {
    ...DEFAULT_SPEECH_SETTINGS,
    ...(speechInfo && {
      voiceName: speechInfo.voice,
      rate: speechInfo.rate,
      pitch: speechInfo.pitch,
      volume: speechInfo.volume,
    }),
    outputDeviceId: legacy.outputDeviceId ?? DEFAULT_SPEECH_SETTINGS.outputDeviceId,
    blockWords: legacy.blacklistKeywords ?? [],
    readDanmaku: enabledEvents?.message ?? DEFAULT_SPEECH_SETTINGS.readDanmaku,
    readGift: enabledEvents?.gift ?? DEFAULT_SPEECH_SETTINGS.readGift,
    readSc: enabledEvents?.sc ?? DEFAULT_SPEECH_SETTINGS.readSc,
    readGuard: enabledEvents?.guard ?? DEFAULT_SPEECH_SETTINGS.readGuard,
    readEnter: enabledEvents?.enter ?? DEFAULT_SPEECH_SETTINGS.readEnter,
  }
}

interface SpeechState {
  initialized: boolean
  canSpeech: boolean
  isPaused: boolean
  isSpeaking: boolean
  speakingText: string
  voices: Array<{ name: string; lang: string }>
  queue: Array<{ id: string; text: string }>
  history: SpeechHistoryItem[]
  settings: SpeechSettings
  init: () => Promise<void>
  updateSettings: (patch: Partial<SpeechSettings>) => Promise<void>
  speakText: (text: string) => void
  skipCurrent: () => void
  togglePause: () => void
  stopAndClear: () => void
}

let unsubSpeechDanmaku: (() => void) | null = null
let activeAudioEl: HTMLAudioElement | null = null

function formatSpeechByEvent(ev: DanmakuEventModel, s: SpeechSettings): string | null {
  if (s.blockWords.some((w) => w && (ev.msg ?? '').includes(w))) return null
  if (ev.kind === 'danmaku' && s.readDanmaku && ev.msg) {
    return s.danmakuTemplate.replaceAll('{uname}', ev.uname).replaceAll('{msg}', ev.msg)
  }
  if (ev.kind === 'gift' && s.readGift && (ev.price ?? 0) >= s.minGiftPrice) {
    return s.giftTemplate
      .replaceAll('{uname}', ev.uname)
      .replaceAll('{gift}', ev.giftName || '礼物')
      .replaceAll('{num}', String(ev.num ?? 1))
  }
  if (ev.kind === 'sc' && s.readSc) {
    return s.scTemplate
      .replaceAll('{uname}', ev.uname)
      .replaceAll('{price}', String(ev.price ?? 0))
      .replaceAll('{msg}', ev.msg ?? '')
  }
  if (ev.kind === 'guard' && s.readGuard) {
    return s.guardTemplate
      .replaceAll('{uname}', ev.uname)
      .replaceAll('{gift}', ev.giftName || '大航海')
  }
  if (ev.kind === 'enter' && s.readEnter) {
    return s.enterTemplate.replaceAll('{uname}', ev.uname)
  }
  return null
}

async function pumpSpeechQueue() {
  const st = speechStore.getState()
  if (st.isSpeaking || st.isPaused || st.queue.length === 0) return
  const next = st.queue[0]!
  speechStore.setState((s) => ({
    queue: s.queue.slice(1),
    isSpeaking: true,
    speakingText: next.text,
  }))

  const cfg = speechStore.getState().settings
  try {
    if (cfg.provider === 'custom-api' && cfg.customApiUrl.trim()) {
      const target = cfg.customApiUrl.replaceAll('{text}', encodeURIComponent(next.text))
      const audio = new Audio(target)
      audio.volume = cfg.volume
      const audioWithSink = audio as HTMLAudioElement & {
        setSinkId?: (id: string) => Promise<void>
      }
      if (cfg.outputDeviceId && cfg.outputDeviceId !== 'default' && audioWithSink.setSinkId) {
        await audioWithSink.setSinkId(cfg.outputDeviceId).catch(() => {})
      }
      activeAudioEl = audio
      await new Promise<void>((resolve) => {
        audio.onended = () => resolve()
        audio.onerror = () => resolve()
        void audio.play().catch(() => resolve())
      })
      activeAudioEl = null
    } else if (st.canSpeech) {
      const voices = EasySpeech.voices()
      const picked = voices.find((v) => v.name === cfg.voiceName) ?? voices[0]
      await EasySpeech.speak({
        text: next.text,
        voice: picked,
        rate: cfg.rate,
        pitch: cfg.pitch,
        volume: cfg.volume,
      }).catch(() => {})
    }
    speechStore.setState((s) => ({
      history: [
        { id: next.id, text: next.text, rejected: false, timestamp: Date.now() },
        ...s.history,
      ].slice(0, 100),
    }))
  } finally {
    speechStore.setState({ isSpeaking: false, speakingText: '' })
    void pumpSpeechQueue()
  }
}

export const speechStore = createStore<SpeechState>((set, get) => ({
  initialized: false,
  canSpeech: false,
  isPaused: false,
  isSpeaking: false,
  speakingText: '',
  voices: [],
  queue: [],
  history: [],
  settings: DEFAULT_SPEECH_SETTINGS,

  async init() {
    set({ settings: await readSpeechSettings() })

    let canSpeech = false
    let voices: Array<{ name: string; lang: string }> = []
    try {
      canSpeech = await EasySpeech.init({ maxTimeout: 3000, interval: 150 })
      voices = EasySpeech.voices().map((v) => ({ name: v.name, lang: v.lang }))
    } catch {
      canSpeech = false
    }
    set({ initialized: true, canSpeech, voices })

    if (!unsubSpeechDanmaku) {
      unsubSpeechDanmaku = danmakuClientStore.getState().onEvent((ev) => {
        const cfg = get().settings
        if (!cfg.enabled) return
        const text = formatSpeechByEvent(ev, cfg)
        if (text) get().speakText(text)
      })
    }
  },

  async updateSettings(patch) {
    const next = { ...get().settings, ...patch }
    set({ settings: next })
    await desktopKvSet(SPEECH_KEY, next)
  },

  speakText(text) {
    const clean = text.trim()
    if (!clean) return
    set((s) => ({
      queue: [
        ...s.queue,
        { id: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, text: clean },
      ].slice(0, 50),
    }))
    void pumpSpeechQueue()
  },

  skipCurrent() {
    try {
      EasySpeech.cancel()
    } catch {
      // ignore
    }
    if (activeAudioEl) {
      activeAudioEl.pause()
      activeAudioEl = null
    }
    set({ isSpeaking: false, speakingText: '' })
    void pumpSpeechQueue()
  },

  togglePause() {
    const next = !get().isPaused
    set({ isPaused: next })
    if (!next) void pumpSpeechQueue()
  },

  stopAndClear() {
    set({ queue: [] })
    get().skipCurrent()
  },
}))

export function useSpeechStore<T>(selector: (state: SpeechState) => T): T {
  return useStore(speechStore, selector)
}

// --- 网易云原生协议 & NowPlaying 落盘 ---

interface NeteaseStatus {
  loggedIn: boolean
  hasVip: boolean
  nickname?: string
}

export interface NeteaseSearchResult {
  id: number
  name: string
  artist: string
}

interface NowPlayingConfig {
  enabled: boolean
  path: string
  template: string
}

type PlayingTrack = { title: string; artist?: string; playing: boolean } | null
const NOW_PLAYING_KEY = 'client.songRequest.nowPlaying'
let nowPlayingTrack: PlayingTrack = null
let lastNowPlayingWrite: { path: string; text: string } | null = null
let pendingNowPlayingWrite = Promise.resolve()

interface MusicBridgeState {
  netease: NeteaseStatus
  checkingNetease: boolean
  nowPlayingEnabled: boolean
  nowPlayingPath: string
  nowPlayingTemplate: string
  lastNowPlayingText: string
  refreshNeteaseStatus: () => Promise<void>
  createNeteaseQr: () => Promise<{ key: string; qrUrl: string } | null>
  checkNeteaseQr: (key: string) => Promise<{ code: number; message: string }>
  importNeteaseCookie: (cookie: string) => Promise<void>
  logoutNetease: () => Promise<void>
  searchNetease: (keyword: string) => Promise<NeteaseSearchResult[]>
  initNowPlayingConfig: () => Promise<void>
  syncNowPlayingFile: (track: PlayingTrack) => Promise<void>
  updateNowPlayingConfig: (patch: Partial<NowPlayingConfig>) => Promise<void>
}

export const musicBridgeStore = createStore<MusicBridgeState>((set, get) => ({
  netease: { loggedIn: false, hasVip: false },
  checkingNetease: false,
  nowPlayingEnabled: false,
  nowPlayingPath: '',
  nowPlayingTemplate: '正在播放: {title} - {artist}',
  lastNowPlayingText: '',

  async refreshNeteaseStatus() {
    set({ checkingNetease: true })
    try {
      if (desktopAuthStore.getState().isDemoMode) {
        set({
          netease: { loggedIn: true, hasVip: true, nickname: '星汐点歌台(VIP)' },
          checkingNetease: false,
        })
        return
      }
      const res = await safeInvoke<{
        loggedIn: boolean
        nickname?: string
        vipType: number
        redVipLevel: number
      }>('netease_get_status')
      if (res) {
        const { loggedIn, nickname, vipType, redVipLevel } = res
        set({ netease: { loggedIn, nickname, hasVip: vipType > 0 || redVipLevel > 0 } })
      }
    } finally {
      set({ checkingNetease: false })
    }
  },

  async createNeteaseQr() {
    if (!isTauriRuntime()) return null
    const { unikey, qrUrl } = await strictInvoke<{ unikey: string; qrUrl: string }>(
      'netease_qr_create',
    )
    return { key: unikey, qrUrl }
  },

  async checkNeteaseQr(key) {
    if (!isTauriRuntime()) return { code: -1, message: '仅限桌面客户端' }
    const res = await strictInvoke<{ code: number; message: string }>('netease_qr_check', {
      unikey: key,
    })
    if (res.code === 803) await get().refreshNeteaseStatus()
    return res
  },

  async importNeteaseCookie(cookie) {
    await strictInvoke('netease_import_cookie', { cookie })
    await get().refreshNeteaseStatus()
  },

  async logoutNetease() {
    if (isTauriRuntime()) {
      await strictInvoke('netease_logout')
    }
    set({ netease: { loggedIn: false, hasVip: false } })
  },

  async searchNetease(keyword) {
    if (desktopAuthStore.getState().isDemoMode) {
      return [
        { id: 1901371647, name: `${keyword} (演示伴奏)`, artist: 'VTsuru Band' },
        { id: 186016, name: '晴天', artist: '周杰伦' },
      ]
    }
    const result = await strictInvoke<Array<{ id: number; name: string; author: string[] }>>(
      'netease_search',
      { keyword },
    )
    return result.map(({ id, name, author }) => ({ id, name, artist: author.join(' / ') }))
  },

  async initNowPlayingConfig() {
    const saved = await desktopKvGet<NowPlayingConfig>(NOW_PLAYING_KEY)
    if (!saved) return
    set({
      nowPlayingEnabled: saved.enabled,
      nowPlayingPath: saved.path,
      nowPlayingTemplate: saved.template,
    })
    if (nowPlayingTrack?.playing) await get().syncNowPlayingFile(nowPlayingTrack)
  },

  async updateNowPlayingConfig(patch) {
    set((s) => ({
      nowPlayingEnabled: patch.enabled ?? s.nowPlayingEnabled,
      nowPlayingPath: patch.path ?? s.nowPlayingPath,
      nowPlayingTemplate: patch.template ?? s.nowPlayingTemplate,
    }))
    await desktopKvSet(NOW_PLAYING_KEY, {
      enabled: get().nowPlayingEnabled,
      path: get().nowPlayingPath,
      template: get().nowPlayingTemplate,
    })
    await get().syncNowPlayingFile(nowPlayingTrack)
  },

  async syncNowPlayingFile(track) {
    nowPlayingTrack = track
    if (!get().nowPlayingEnabled) return
    const text = track?.playing
      ? get()
          .nowPlayingTemplate.replaceAll('{title}', () => track.title)
          .replaceAll('{artist}', () => track.artist || '未知歌手')
      : ''
    set({ lastNowPlayingText: text })
    if (!isTauriRuntime() || desktopAuthStore.getState().isDemoMode) return
    const customPath = get().nowPlayingPath.trim()
    const write = pendingNowPlayingWrite.then(async () => {
      const targetPath =
        customPath || (await join(await appCacheDir(), 'obs-text', 'now_playing.txt'))
      if (lastNowPlayingWrite?.path === targetPath && lastNowPlayingWrite.text === text) return
      const parentDir = await dirname(targetPath)
      if (parentDir) await mkdir(parentDir, { recursive: true })
      await writeTextFile(targetPath, text)
      lastNowPlayingWrite = { path: targetPath, text }
    })
    pendingNowPlayingWrite = write.catch(() => undefined)
    try {
      await write
    } catch (error) {
      throw new Error(
        `写入 OBS 播放文本失败：${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      )
    }
  },
}))

export function useMusicBridgeStore<T>(selector: (state: MusicBridgeState) => T): T {
  return useStore(musicBridgeStore, selector)
}
