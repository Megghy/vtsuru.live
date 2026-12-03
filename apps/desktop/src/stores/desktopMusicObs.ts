import { unwrapOk } from '@vtsuru/api'
import { GuardLevel, SongPlatform, type WaitingMusicModel } from '@vtsuru/api/generated'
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
  let dirty = false
  let sending = false
  let disposed = false
  let publishedAccount: number | undefined
  const controller = new AbortController()

  function schedule() {
    dirty = true
    if (!disposed && !sending && timer === undefined) timer = setTimeout(() => void sync(), 250)
  }

  async function sync() {
    timer = undefined
    dirty = false
    const { account, isDemoMode } = desktopAuthStore.getState()
    if (!account?.musicRequest || isDemoMode) return
    const settings = account.musicRequest
    const { queue, current, currentRequest, playing } = desktopMusicPlayer.getState()
    const active = currentRequest
      ? obsEntry(currentRequest.id, currentRequest.track, currentRequest)
      : settings.showIdlePlaybackInObs && playing && current
        ? obsEntry('idle', current)
        : undefined
    if (!queue.length && !active && publishedAccount !== account.id) return
    const waiting = queue
      .filter(({ id }) => id !== currentRequest?.id)
      .map((entry) => obsEntry(entry.id, entry.track, entry))
    sending = true
    try {
      unwrapOk(
        await postApiMusicRequestUpdateWaiting(
          {
            playing: active,
            waiting,
            obsTitle: settings.obsTitle || '点歌机',
            hideWhenEmpty: settings.hideWhenEmpty ?? false,
            maxDisplayCount: settings.obsMaxDisplayCount ?? 0,
          },
          { signal: controller.signal },
        ),
      )
      publishedAccount = account.id
    } catch (error) {
      if (!disposed) console.warn('同步 OBS 点歌队列失败', error)
    } finally {
      sending = false
      if (dirty) schedule()
    }
  }

  const unsubscribe = desktopMusicPlayer.subscribe((state, previous) => {
    if (
      state.queue !== previous.queue ||
      state.currentRequest !== previous.currentRequest ||
      state.current !== previous.current ||
      state.playing !== previous.playing
    )
      schedule()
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
      schedule()
  })
  schedule()
  return () => {
    disposed = true
    clearTimeout(timer)
    controller.abort()
    unsubscribe()
    unsubscribeAuth()
  }
}
