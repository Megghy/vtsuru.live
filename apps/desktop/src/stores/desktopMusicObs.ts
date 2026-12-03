import { unwrapOk } from '@vtsuru/api'
import {
  GuardLevel,
  SongPlatform,
  type PlaybackSyncState,
  type WaitingMusicModel,
} from '@vtsuru/api/generated'
import { postApiLiveRequestPlaybackState } from '@vtsuru/api/generated/live-request'
import { postApiMusicRequestUpdateWaiting } from '@vtsuru/api/generated/music-request'

import { desktopAuthStore } from './desktopAuthStore'
import type { DesktopMusicTrack, QueueEntry } from './musicPlayerLibrary'
import { desktopMusicPlayer } from './musicPlayerStore'

function obsEntry(id: string, track: DesktopMusicTrack, entry?: QueueEntry): WaitingMusicModel {
  const song = track.source === 'library' ? track.song : undefined
  const from = song?.from ?? (track.source === 'local' ? SongPlatform.Local : SongPlatform.Netease)
  return {
    from: {
      name: entry?.requester || (entry ? '主播添加' : '闲置轮播'),
      guard_level: GuardLevel.None,
      fans_medal_level: 0,
      fans_medal_name: '',
      fans_medal_wearing_status: false,
      face: '',
    },
    music: {
      key: id,
      id: song?.id ?? (track.source === 'netease' ? track.songId : 0),
      name: track.title,
      author: song?.author ?? (track.artist ? [track.artist] : []),
      from,
      cover: song?.cover,
      aliases: [],
      tags: [],
      lyricOffsetMs: 0,
      createTime: 0,
      updateTime: 0,
    },
    isPinned: Boolean(entry?.pinned),
  }
}

export function startDesktopMusicObs() {
  let timer: ReturnType<typeof setTimeout> | undefined
  let queueDirty = false
  let playbackDirty = false
  let sending = false
  let disposed = false
  let publishedAccount: number | undefined
  let playbackAccount: number | undefined
  const controller = new AbortController()

  function schedule(queue: boolean, playback: boolean) {
    queueDirty ||= queue
    playbackDirty ||= playback
    if (!queueDirty && !playbackDirty) return
    if (!disposed && !sending && timer === undefined) timer = setTimeout(() => void sync(), 250)
  }

  async function sync() {
    timer = undefined
    const writeQueue = queueDirty
    const writePlayback = playbackDirty
    queueDirty = false
    playbackDirty = false
    const { account, isDemoMode } = desktopAuthStore.getState()
    if (!account?.musicRequest || isDemoMode) return
    const settings = account.musicRequest
    const { queue, current, currentRequest, playing, position, duration } =
      desktopMusicPlayer.getState()
    const showIdle =
      settings.showIdlePlaybackInObs && (playing || (duration > 0 && position < duration))
    const track = currentRequest?.track ?? (showIdle ? current : null)
    const active = track
      ? obsEntry(currentRequest?.id ?? 'idle', track, currentRequest ?? undefined)
      : undefined
    const options = { signal: controller.signal }
    const writes: Promise<unknown>[] = []
    if (writeQueue && (queue.length || active || publishedAccount === account.id)) {
      const waiting = queue
        .filter(({ id }) => id !== currentRequest?.id)
        .map((entry) => obsEntry(entry.id, entry.track, entry))
      writes.push(
        postApiMusicRequestUpdateWaiting(
          {
            playing: active,
            waiting,
            obsTitle: settings.obsTitle || '点歌机',
            hideWhenEmpty: settings.hideWhenEmpty ?? false,
            maxDisplayCount: settings.obsMaxDisplayCount ?? 0,
          },
          options,
        ).then((response) => {
          unwrapOk(response)
          publishedAccount = account.id
        }),
      )
    }
    if (writePlayback && (track || playbackAccount === account.id)) {
      const song = track?.source === 'library' ? track.song : undefined
      const onlineId =
        song && song.from !== SongPlatform.Local && song.from !== SongPlatform.Custom
          ? song.sourceId
          : undefined
      const snapshot: PlaybackSyncState = {
        source: 'music_request',
        songId: onlineId ?? (active?.music.id ? String(active.music.id) : track?.title),
        title: track?.title ?? '',
        artist: track?.artist,
        cover: song?.cover,
        platform: active?.music.from,
        positionMs: track ? Math.round(position * 1000) : 0,
        durationMs: track ? Math.round(duration * 1000) || song?.durationMs || 0 : 0,
        isPlaying: Boolean(track && playing),
        lyricOffsetMs: song?.lyricOffsetMs ?? 0,
        keyShiftSemitones: 0,
        syncedAtUnixMs: Date.now(),
      }
      writes.push(
        postApiLiveRequestPlaybackState(snapshot, options).then((response) => {
          unwrapOk(response)
          playbackAccount = track ? account.id : undefined
        }),
      )
    }
    sending = true
    const results = await Promise.allSettled(writes)
    sending = false
    for (const result of results) {
      if (!disposed && result.status === 'rejected')
        console.warn('同步 OBS 点歌状态失败', result.reason)
    }
    schedule(false, false)
  }

  const unsubscribe = desktopMusicPlayer.subscribe((state, previous) => {
    const trackChanged =
      state.current !== previous.current || state.currentRequest !== previous.currentRequest
    const seeked = Math.abs(state.position - previous.position) >= 1
    const ticked = Math.floor(state.position / 2) !== Math.floor(previous.position / 2)
    schedule(
      trackChanged || state.queue !== previous.queue || state.playing !== previous.playing,
      trackChanged ||
        seeked ||
        ticked ||
        state.playing !== previous.playing ||
        state.duration !== previous.duration,
    )
  })
  const unsubscribeAuth = desktopAuthStore.subscribe(({ account }, previous) => {
    const a = account?.musicRequest
    const b = previous.account?.musicRequest
    if (
      account?.id !== previous.account?.id ||
      a?.obsTitle !== b?.obsTitle ||
      a?.hideWhenEmpty !== b?.hideWhenEmpty ||
      a?.obsMaxDisplayCount !== b?.obsMaxDisplayCount ||
      a?.showIdlePlaybackInObs !== b?.showIdlePlaybackInObs
    )
      schedule(true, true)
  })
  schedule(true, true)
  return () => {
    disposed = true
    clearTimeout(timer)
    controller.abort()
    unsubscribe()
    unsubscribeAuth()
  }
}
