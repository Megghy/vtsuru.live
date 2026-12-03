import { appCacheDir, dirname, join } from '@tauri-apps/api/path'
import { mkdir, writeTextFile } from '@tauri-apps/plugin-fs'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { isTauriRuntime, safeInvoke, strictInvoke } from '../tauri/runtime'
import { desktopKvGet, desktopKvSet } from '../tauri/storage'
import { desktopAuthStore } from './desktopAuthStore'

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
