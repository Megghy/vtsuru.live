import type { Ref } from 'vue'

import { postApiLiveRequestPlaybackState } from '@/api/generated/live-request/live-request'
import { type DanmakuUserInfo, type PlaybackSyncState, type ResponseSongModel } from '@/api/generated/model'
import { postApiMusicRequestUpdateWaiting } from '@/api/generated/music-request/music-request'

import { type Music } from './musicRequestHelpers'
import type { MusicRequestSettings, WaitMusicInfo } from './useMusicRequest'

const PLAYBACK_SYNC_CHANNEL = 'vtsuru:playback-sync'

export function createMusicRequestObsSync({
  accountId,
  isLoggedIn,
  waitingMusics,
  settings,
  currentOriginMusic,
  currentLibrarySong,
  currentMusic,
  currentTime,
  duration,
  isPlaying,
  lyricOffsetMs,
}: {
  accountId: Ref<number>
  isLoggedIn: Ref<boolean>
  waitingMusics: Ref<WaitMusicInfo[]>
  settings: Ref<MusicRequestSettings>
  currentOriginMusic: Ref<WaitMusicInfo | undefined>
  currentLibrarySong: Ref<ResponseSongModel | undefined>
  currentMusic: Ref<Music>
  currentTime: Ref<number>
  duration: Ref<number>
  isPlaying: Ref<boolean>
  lyricOffsetMs: Ref<number>
}) {
  let snapshotTimer: ReturnType<typeof setTimeout> | null = null
  let playbackSyncTimer: ReturnType<typeof setTimeout> | null = null
  let snapshotSeq = 0
  let syncChannel: BroadcastChannel | null = null

  function ensureSyncChannel(): BroadcastChannel | null {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null
    if (!syncChannel) {
      syncChannel = new BroadcastChannel(PLAYBACK_SYNC_CHANNEL)
    }
    return syncChannel
  }

  /** 推送点歌机播放进度到 OBS 歌词源与 NowPlayingDisplay */
  function syncMusicPlaybackState(immediate = false, forceClear = false) {
    if (!isLoggedIn.value) return

    const activeSong =
      currentOriginMusic.value?.music ?? (settings.value.showIdlePlaybackInObs ? currentLibrarySong.value : undefined)
    const shouldClear = forceClear || !activeSong
    if (!forceClear && !activeSong && !currentMusic.value.title) return

    const payload: PlaybackSyncState = shouldClear
      ? {
          source: 'music_request',
          songId: '',
          title: '',
          artist: null,
          cover: null,
          platform: undefined,
          positionMs: 0,
          durationMs: 0,
          isPlaying: false,
          lyricOffsetMs: 0,
          keyShiftSemitones: 0,
          syncedAtUnixMs: Date.now(),
        }
      : {
          source: 'music_request',
          songId: activeSong.sourceId ?? (activeSong.id ? String(activeSong.id) : activeSong.name),
          title: activeSong.name,
          artist: activeSong.author?.join(' / ') ?? currentMusic.value.artist ?? null,
          cover: activeSong.cover ?? currentMusic.value.pic ?? null,
          platform: activeSong.from ?? currentMusic.value.from,
          positionMs: Math.max(0, Math.round(currentTime.value * 1000)),
          durationMs: Math.max(
            0,
            Math.round((duration.value || (activeSong.durationMs ? activeSong.durationMs / 1000 : 0)) * 1000),
          ),
          isPlaying: isPlaying.value,
          lyricOffsetMs: lyricOffsetMs.value,
          keyShiftSemitones: 0,
          syncedAtUnixMs: Date.now(),
        }

    ensureSyncChannel()?.postMessage({
      ...payload,
      ownerUserId: accountId.value,
    })

    const send = () => {
      void postApiLiveRequestPlaybackState(payload).catch(() => {})
    }

    if (playbackSyncTimer) {
      clearTimeout(playbackSyncTimer)
      playbackSyncTimer = null
    }
    if (immediate) {
      send()
    } else {
      playbackSyncTimer = setTimeout(send, 180)
    }
  }

  /** 向后端 Redis & OBS 实时同步当前正在播放与待播列表 */
  function scheduleSnapshotSync() {
    if (!isLoggedIn.value) return
    if (snapshotTimer) clearTimeout(snapshotTimer)
    const seq = ++snapshotSeq
    snapshotTimer = setTimeout(() => {
      snapshotTimer = null
      const playingItem = currentOriginMusic.value
        ? {
            from: currentOriginMusic.value.from,
            music: currentOriginMusic.value.music,
            isPinned: Boolean(currentOriginMusic.value.isPinned),
          }
        : settings.value.showIdlePlaybackInObs && currentLibrarySong.value
          ? {
              from: { uid: 0, name: '闲置轮播' } as DanmakuUserInfo,
              music: currentLibrarySong.value,
              isPinned: false,
            }
          : undefined
      void postApiMusicRequestUpdateWaiting({
        playing: playingItem,
        waiting: waitingMusics.value.map((w) => ({
          from: w.from,
          music: w.music,
          isPinned: Boolean(w.isPinned),
        })),
        obsTitle: settings.value.obsTitle || '点歌机',
        hideWhenEmpty: settings.value.hideWhenEmpty,
        maxDisplayCount: settings.value.obsMaxDisplayCount,
      })
        .then((res) => {
          if (seq === snapshotSeq && res && res.code !== 200) {
            console.warn('[MUSIC-REQUEST] 同步待播快照返回异常状态', res.code, res.message)
          }
        })
        .catch((err) => {
          console.warn('[MUSIC-REQUEST] 同步待播快照失败', err)
        })
    }, 250)
  }

  function disposeSync() {
    if (snapshotTimer) {
      clearTimeout(snapshotTimer)
      snapshotTimer = null
    }
    if (playbackSyncTimer) {
      clearTimeout(playbackSyncTimer)
      playbackSyncTimer = null
    }
    syncChannel?.close()
    syncChannel = null
  }

  return { syncMusicPlaybackState, scheduleSnapshotSync, disposeSync }
}
