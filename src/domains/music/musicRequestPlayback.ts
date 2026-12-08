import type { Ref } from 'vue'

import { type ResponseSongModel, SongPlatform } from '@/api/generated/model'
import { notifyMusicRequestPlayStarted } from '@/domains/music/audioCoordinator'
import { resolvePlayableAudio } from '@/domains/music/resolvePlayableAudio'
import { message } from '@/shared/utils'

import { isSongPlayable, type Music, songToMusic } from './musicRequestHelpers'
import type { MusicHistoryEntry, MusicRequestSettings, WaitMusicInfo } from './useMusicRequest'
export function createMusicRequestPlayback({
  waitingMusics,
  settings,
  originMusics,
  currentMusic,
  currentOriginMusic,
  currentLibrarySong,
  isPlayingOrderMusic,
  audioEl,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  isPlayerDismissed,
  syncMusicPlaybackState,
  pushHistory,
  createEmptyMusic,
  lyricOffsetMs,
}: {
  waitingMusics: Ref<WaitMusicInfo[]>
  settings: Ref<MusicRequestSettings>
  originMusics: Ref<ResponseSongModel[]>
  currentMusic: Ref<Music>
  currentOriginMusic: Ref<WaitMusicInfo | undefined>
  currentLibrarySong: Ref<ResponseSongModel | undefined>
  isPlayingOrderMusic: Ref<boolean>
  audioEl: Ref<HTMLAudioElement | null>
  isPlaying: Ref<boolean>
  isBuffering: Ref<boolean>
  currentTime: Ref<number>
  duration: Ref<number>
  isPlayerDismissed: Ref<boolean>
  syncMusicPlaybackState: (immediate?: boolean, forceClear?: boolean) => void
  pushHistory: (info: WaitMusicInfo, status: MusicHistoryEntry['status']) => void
  createEmptyMusic: () => Music
  lyricOffsetMs: Ref<number>
}) {
  let playResolveSeq = 0
  let consecutiveErrorCount = 0
  let pendingPlayOnReady = false
  let pendingHistoryTrack: WaitMusicInfo | null = null
  function attachAudioElement(el: HTMLAudioElement | null) {
    audioEl.value = el
    if (!el) return
    el.volume = Math.min(1, Math.max(0, settings.value.volume ?? 0.5))
    void applySinkId(el)
    if (currentMusic.value.src && pendingPlayOnReady) {
      pendingPlayOnReady = false
      void triggerAudioPlay(el)
    }
  }

  async function applySinkId(el: HTMLAudioElement | null = audioEl.value) {
    if (!el) return
    const sinkTarget = el as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }
    if (!sinkTarget.setSinkId) return
    try {
      await sinkTarget.setSinkId(settings.value.deviceId ?? 'default')
    } catch (err) {
      console.error('[MUSIC-REQUEST] 设置音频输出设备失败', err)
    }
  }

  async function triggerAudioPlay(el: HTMLAudioElement | null = audioEl.value) {
    if (!el || !currentMusic.value.src) return
    if (el.src !== currentMusic.value.src) {
      el.src = currentMusic.value.src
    }
    el.volume = Math.min(1, Math.max(0, settings.value.volume ?? 0.5))
    try {
      await el.play()
    } catch (err) {
      // 浏览器自动播放策略限制或切歌中断不作为音频坏链处理
      if (err instanceof DOMException && (err.name === 'AbortError' || err.name === 'NotAllowedError')) {
        isPlaying.value = false
        return
      }
      console.warn('[MUSIC-REQUEST] 触发音频播放异常', err)
    }
  }

  /** 播放一首音频（统一动态解析最新可播流并支持跨源解灰） */
  function playMusic(music: ResponseSongModel) {
    isPlayerDismissed.value = false
    const converted = songToMusic(music)
    currentMusic.value = converted
    lyricOffsetMs.value = music.lyricOffsetMs ?? 0
    currentTime.value = 0
    duration.value = 0

    const seq = ++playResolveSeq
    void (async () => {
      try {
        let playableUrl = converted.src
        if (music.from !== SongPlatform.Custom || !playableUrl) {
          const resolved = await resolvePlayableAudio(
            {
              platform: music.from,
              sourceId: music.sourceId,
              id: music.id,
              name: music.name,
              artist: music.author?.[0],
              durationMs: music.durationMs,
              url: music.url,
            },
            { requireCors: false, allowFallback: true },
          )
          if (seq !== playResolveSeq) return
          if (resolved.url) {
            playableUrl = resolved.url
          }
        }

        if (seq !== playResolveSeq) return
        if (!playableUrl) {
          onMusicError()
          return
        }

        currentMusic.value = { ...converted, src: playableUrl }
        if (audioEl.value) {
          pendingPlayOnReady = false
          void triggerAudioPlay(audioEl.value)
        } else {
          pendingPlayOnReady = true
        }
        syncMusicPlaybackState(true)
      } catch (err) {
        console.warn('[MUSIC-REQUEST] 音频流解析异常', err)
        if (seq === playResolveSeq && !converted.src) {
          onMusicError()
        }
      }
    })()
  }

  /** 试听/手动播放闲置曲库歌曲（同时重置观众点歌状态，避免 OBS 与主界面误显） */
  function playLibrarySong(music: ResponseSongModel) {
    pendingHistoryTrack = null
    isPlayingOrderMusic.value = false
    currentOriginMusic.value = undefined
    currentLibrarySong.value = music
    playMusic(music)
  }

  /** 开始播放（有待播点歌优先播点歌，否则开始轮播闲置曲库） */
  function startPlayback() {
    if (currentMusic.value.src && audioEl.value) {
      isPlayerDismissed.value = false
      void triggerAudioPlay(audioEl.value)
      return
    }
    if (playWaitingMusic()) return
    const bg = pickNextBackgroundSong(true)
    if (bg) {
      playLibrarySong(bg)
    } else {
      message.warning('待播队列与闲置曲库均为空')
    }
  }

  function pauseMusic() {
    pendingPlayOnReady = false
    if (audioEl.value && !audioEl.value.paused) {
      audioEl.value.pause()
    }
    isPlaying.value = false
  }

  /** 仅中止本机音频播放与在途流地址解析（不向云端覆盖 OBS 播放状态） */
  function stopLocalPlayback() {
    playResolveSeq++
    pendingPlayOnReady = false
    isBuffering.value = false
    if (audioEl.value && !audioEl.value.paused) {
      audioEl.value.pause()
    }
    isPlaying.value = false
  }

  /** 停止当前播放并关闭底部播放器（保留曲库与待播队列） */
  function closePlayer() {
    playResolveSeq++
    pendingPlayOnReady = false
    pendingHistoryTrack = null
    consecutiveErrorCount = 0
    isPlaying.value = false
    isBuffering.value = false
    isPlayingOrderMusic.value = false
    currentOriginMusic.value = undefined
    currentLibrarySong.value = undefined
    currentMusic.value = createEmptyMusic()
    lyricOffsetMs.value = 0
    currentTime.value = 0
    duration.value = 0
    isPlayerDismissed.value = true
    if (audioEl.value) {
      if (!audioEl.value.paused) {
        audioEl.value.pause()
      }
      audioEl.value.removeAttribute('src')
      audioEl.value.load()
    }
    syncMusicPlaybackState(true, true)
  }

  function togglePlay() {
    if (!currentMusic.value.src) {
      startPlayback()
      return
    }
    if (audioEl.value && !audioEl.value.paused) {
      pauseMusic()
    } else {
      void triggerAudioPlay()
    }
  }

  function seekTo(seconds: number) {
    if (!audioEl.value || !Number.isFinite(seconds)) return
    const maxTime = Number.isFinite(audioEl.value.duration) ? audioEl.value.duration : duration.value
    const clamped = Math.max(0, maxTime > 0 ? Math.min(seconds, maxTime) : seconds)
    audioEl.value.currentTime = clamped
    currentTime.value = clamped
    syncMusicPlaybackState(true)
  }

  function playPrevious() {
    if (audioEl.value && audioEl.value.currentTime > 3) {
      seekTo(0)
      return
    }
    const playable = originMusics.value.filter((m) => isSongPlayable(m))
    if (playable.length === 0) {
      seekTo(0)
      return
    }
    const currentIndex = playable.findIndex((m) => m.id === currentMusic.value.id)
    const target = currentIndex > 0 ? playable[currentIndex - 1] : playable[playable.length - 1]
    playLibrarySong(target)
  }

  /** 立即切播指定待播点歌 */
  function pickNextBackgroundSong(forceAdvance = false): ResponseSongModel | undefined {
    const library = originMusics.value.filter((m) => isSongPlayable(m))
    if (library.length === 0) return undefined

    const currentIdx = library.findIndex((m) => m.id === currentMusic.value.id)
    if (!forceAdvance && settings.value.repeat === 'repeat-one' && currentIdx > -1) {
      return library[currentIdx]
    }
    if (settings.value.shuffle) {
      if (library.length === 1) return library[0]
      let randomIdx = Math.floor(Math.random() * library.length)
      if (randomIdx === currentIdx) {
        randomIdx = (randomIdx + 1) % library.length
      }
      return library[randomIdx]
    }
    if (currentIdx === -1) {
      return library[0]
    }
    if (!forceAdvance && settings.value.repeat === 'no-repeat' && currentIdx >= library.length - 1) {
      return undefined
    }
    return library[(currentIdx + 1) % library.length]
  }

  function advanceAfterTrack(forceBackgroundAdvance: boolean) {
    const wasOrderTrack = isPlayingOrderMusic.value
    isPlayingOrderMusic.value = false

    if (playWaitingMusic()) {
      return
    }

    currentOriginMusic.value = undefined
    pendingHistoryTrack = null
    if (originMusics.value.length === 0) {
      currentLibrarySong.value = undefined
      pauseMusic()
      currentMusic.value = createEmptyMusic()
      syncMusicPlaybackState(true, true)
      return
    }

    if (!forceBackgroundAdvance && !settings.value.playMusicWhenFree) {
      message.info('根据配置，点歌播完后已暂停背景播放')
      currentLibrarySong.value = undefined
      pauseMusic()
      currentMusic.value = createEmptyMusic()
      syncMusicPlaybackState(true, true)
      return
    }

    const nextBg = pickNextBackgroundSong(forceBackgroundAdvance || wasOrderTrack)
    if (nextBg) {
      currentLibrarySong.value = nextBg
      playMusic(nextBg)
    } else {
      currentLibrarySong.value = undefined
      pauseMusic()
      currentMusic.value = createEmptyMusic()
      syncMusicPlaybackState(true, true)
    }
  }

  function onMusicEnd() {
    isPlaying.value = false
    advanceAfterTrack(false)
  }

  function onMusicError() {
    if (!currentMusic.value.src) return
    const failedName = currentMusic.value.title || currentOriginMusic.value?.music?.name || '当前曲目'
    const maxRetries = Math.max(1, waitingMusics.value.length + originMusics.value.length)
    pendingHistoryTrack = null
    isPlaying.value = false
    isBuffering.value = false
    consecutiveErrorCount++
    if (consecutiveErrorCount > maxRetries) {
      isPlayingOrderMusic.value = false
      currentOriginMusic.value = undefined
      pauseMusic()
      message.error('连续多首歌曲播放失败，已停止自动切歌')
      return
    }
    message.warning(`播放失败或资源不可用: ${failedName}，尝试切换下一首`)
    advanceAfterTrack(true)
  }

  function onMusicPlay() {
    consecutiveErrorCount = 0
    isPlaying.value = true
    isBuffering.value = false
    notifyMusicRequestPlayStarted()
    if (pendingHistoryTrack && currentOriginMusic.value === pendingHistoryTrack) {
      pushHistory(pendingHistoryTrack, 'played')
      pendingHistoryTrack = null
    }
    syncMusicPlaybackState(true)
  }

  function onMusicPause() {
    isPlaying.value = false
    syncMusicPlaybackState(true)
  }

  function onTimeUpdate(time: number, dur: number) {
    currentTime.value = Number.isFinite(time) ? time : 0
    if (Number.isFinite(dur) && dur > 0) {
      duration.value = dur
    }
  }

  function playWaitingMusic() {
    const info = waitingMusics.value.shift()
    if (!info) return false

    isPlayingOrderMusic.value = true
    currentOriginMusic.value = info
    currentLibrarySong.value = undefined
    pendingHistoryTrack = info
    playMusic(info.music)
    message.success(`正在播放 [${info.from?.name || '观众'}] 点的 ${info.music.name}`)
    return true
  }

  function setSinkId() {
    void applySinkId()
  }

  function nextMusic() {
    advanceAfterTrack(true)
  }

  function setPendingHistoryTrack(info: WaitMusicInfo) {
    pendingHistoryTrack = info
  }

  return {
    attachAudioElement,
    playMusic,
    playLibrarySong,
    startPlayback,
    pauseMusic,
    stopLocalPlayback,
    closePlayer,
    togglePlay,
    seekTo,
    playPrevious,
    onMusicEnd,
    onMusicError,
    onMusicPlay,
    onMusicPause,
    onTimeUpdate,
    playWaitingMusic,
    setSinkId,
    nextMusic,
    setPendingHistoryTrack,
  }
}
