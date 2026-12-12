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
  shouldDeferAutoPlay,
  onDeferredByLiveRequest,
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
  shouldDeferAutoPlay?: () => boolean
  onDeferredByLiveRequest?: () => void
}) {
  let playResolveSeq = 0
  let activeResolveCount = 0
  let consecutiveErrorCount = 0
  let pendingPlayOnReady = false
  let pendingFadeInMs = 0
  let pendingHistoryTrack: WaitMusicInfo | null = null
  let fadeToken = 0
  let fadeTimer: ReturnType<typeof setInterval> | null = null
  let activeFadeKind: 'fade-in' | 'fade-out' | null = null
  let activeFadeResolver: ((completed: boolean) => void) | null = null

  function getTargetVolume(): number {
    return Math.min(1, Math.max(0, settings.value.volume ?? 0.5))
  }

  function isFadingOut(): boolean {
    return activeFadeKind === 'fade-out'
  }

  function hasActiveOrPendingPlayback(): boolean {
    return (
      isPlaying.value ||
      Boolean(audioEl.value && !audioEl.value.paused) ||
      pendingPlayOnReady ||
      activeResolveCount > 0
    )
  }

  function cancelActiveFade(options?: boolean | { restoreTargetVolume?: boolean; finishPendingPause?: boolean }) {
    const restoreTargetVolume = typeof options === 'boolean' ? options : Boolean(options?.restoreTargetVolume)
    const finishPendingPause = typeof options === 'object' && Boolean(options?.finishPendingPause)
    const wasFadingOut = activeFadeKind === 'fade-out'

    fadeToken++
    activeFadeKind = null
    if (fadeTimer) {
      clearInterval(fadeTimer)
      fadeTimer = null
    }
    const pendingResolve = activeFadeResolver
    activeFadeResolver = null
    if (pendingResolve) {
      pendingResolve(false)
    }

    if (finishPendingPause && wasFadingOut && audioEl.value) {
      if (!audioEl.value.paused) {
        audioEl.value.pause()
      }
      isPlaying.value = false
    }
    if (restoreTargetVolume && audioEl.value) {
      audioEl.value.volume = getTargetVolume()
    }
  }

  function runVolumeRamp(
    el: HTMLAudioElement,
    kind: 'fade-in' | 'fade-out',
    from: number,
    to: number,
    durationMs: number,
    onDone?: () => void,
  ): Promise<boolean> {
    cancelActiveFade(false)
    const token = fadeToken
    if (durationMs <= 0) {
      el.volume = Math.min(1, Math.max(0, to))
      onDone?.()
      return Promise.resolve(true)
    }

    const start = Date.now()
    const startVol = Math.min(1, Math.max(0, from))
    const endVol = Math.min(1, Math.max(0, to))
    el.volume = startVol
    activeFadeKind = kind

    return new Promise<boolean>((resolve) => {
      activeFadeResolver = resolve
      fadeTimer = setInterval(() => {
        if (token !== fadeToken) {
          if (fadeTimer) {
            clearInterval(fadeTimer)
            fadeTimer = null
          }
          if (activeFadeResolver === resolve) {
            activeFadeResolver = null
          }
          resolve(false)
          return
        }
        const progress = Math.min(1, (Date.now() - start) / durationMs)
        el.volume = Math.min(1, Math.max(0, startVol + (endVol - startVol) * progress))
        if (progress >= 1) {
          if (fadeTimer) {
            clearInterval(fadeTimer)
            fadeTimer = null
          }
          activeFadeKind = null
          if (activeFadeResolver === resolve) {
            activeFadeResolver = null
          }
          onDone?.()
          resolve(true)
        }
      }, 25)
    })
  }

  function attachAudioElement(el: HTMLAudioElement | null) {
    audioEl.value = el
    if (!el) return
    el.volume = getTargetVolume()
    void applySinkId(el)
    if (currentMusic.value.src && pendingPlayOnReady) {
      const fadeIn = pendingFadeInMs
      pendingPlayOnReady = false
      pendingFadeInMs = 0
      void triggerAudioPlay(el, fadeIn)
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

  async function triggerAudioPlay(el: HTMLAudioElement | null = audioEl.value, fadeInMs = 0) {
    if (!el || !currentMusic.value.src) return
    cancelActiveFade(false)
    if (el.src !== currentMusic.value.src) {
      el.src = currentMusic.value.src
    }
    const targetVol = getTargetVolume()
    const shouldFade = fadeInMs > 0 && targetVol > 0
    el.volume = shouldFade ? 0 : targetVol
    try {
      await el.play()
      if (shouldFade) {
        void runVolumeRamp(el, 'fade-in', 0, targetVol, fadeInMs)
      }
    } catch (err) {
      el.volume = targetVol
      // 浏览器自动播放策略限制或切歌中断不作为音频坏链处理
      if (err instanceof DOMException && (err.name === 'AbortError' || err.name === 'NotAllowedError')) {
        isPlaying.value = false
        return
      }
      console.warn('[MUSIC-REQUEST] 触发音频播放异常', err)
    }
  }

  /** 播放一首音频（统一动态解析最新可播流并支持跨源解灰） */
  function playMusic(music: ResponseSongModel, options?: { fadeInMs?: number; bypassLiveRequestBlock?: boolean }) {
    cancelActiveFade(true)
    isPlayerDismissed.value = false
    const converted = songToMusic(music)
    currentMusic.value = converted
    lyricOffsetMs.value = music.lyricOffsetMs ?? 0
    currentTime.value = 0
    duration.value = 0

    const fadeInMs = Math.max(0, options?.fadeInMs ?? 0)
    const bypassBlock = Boolean(options?.bypassLiveRequestBlock)
    const seq = ++playResolveSeq
    activeResolveCount++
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
        if (!bypassBlock && shouldDeferAutoPlay?.()) {
          pendingPlayOnReady = false
          pendingFadeInMs = 0
          onDeferredByLiveRequest?.()
          syncMusicPlaybackState(true)
          return
        }
        if (audioEl.value) {
          pendingPlayOnReady = false
          pendingFadeInMs = 0
          void triggerAudioPlay(audioEl.value, fadeInMs)
        } else {
          pendingPlayOnReady = true
          pendingFadeInMs = fadeInMs
        }
        syncMusicPlaybackState(true)
      } catch (err) {
        console.warn('[MUSIC-REQUEST] 音频流解析异常', err)
        if (seq === playResolveSeq && !converted.src) {
          onMusicError()
        }
      } finally {
        activeResolveCount = Math.max(0, activeResolveCount - 1)
      }
    })()
  }

  /** 试听/手动播放闲置曲库歌曲（同时重置观众点歌状态，避免 OBS 与主界面误显） */
  function playLibrarySong(music: ResponseSongModel, options?: { fadeInMs?: number; bypassLiveRequestBlock?: boolean }) {
    pendingHistoryTrack = null
    isPlayingOrderMusic.value = false
    currentOriginMusic.value = undefined
    currentLibrarySong.value = music
    playMusic(music, options)
  }

  /** 开始播放（有待播点歌优先播点歌，否则开始轮播闲置曲库） */
  function startPlayback(options?: { fadeInMs?: number; silentWhenEmpty?: boolean; bypassLiveRequestBlock?: boolean }) {
    const fadeInMs = Math.max(0, options?.fadeInMs ?? 0)
    const bypassLiveRequestBlock = Boolean(options?.bypassLiveRequestBlock)
    if (currentMusic.value.src && audioEl.value) {
      isPlayerDismissed.value = false
      void triggerAudioPlay(audioEl.value, fadeInMs)
      return
    }
    if (playWaitingMusic({ fadeInMs, bypassLiveRequestBlock })) return
    const bg = pickNextBackgroundSong(true)
    if (bg) {
      playLibrarySong(bg, { fadeInMs, bypassLiveRequestBlock })
    } else if (!options?.silentWhenEmpty) {
      message.warning('待播队列与闲置曲库均为空')
    }
  }

  function pauseMusic() {
    cancelActiveFade(true)
    pendingPlayOnReady = false
    pendingFadeInMs = 0
    if (audioEl.value && !audioEl.value.paused) {
      audioEl.value.pause()
    }
    isPlaying.value = false
  }

  async function fadeOutAndPause(fadeMs = 0): Promise<void> {
    pendingPlayOnReady = false
    pendingFadeInMs = 0
    const el = audioEl.value
    if (!el || el.paused) {
      cancelActiveFade(true)
      isPlaying.value = false
      return
    }
    if (fadeMs <= 0 || el.volume <= 0.001) {
      pauseMusic()
      return
    }
    const targetVol = getTargetVolume()
    await runVolumeRamp(el, 'fade-out', el.volume, 0, fadeMs, () => {
      if (!el.paused) {
        el.pause()
      }
      el.volume = targetVol
      isPlaying.value = false
    })
  }

  async function cancelFadeOutAndRestore(fadeMs = 0): Promise<void> {
    const el = audioEl.value
    if (!el) return
    const currentVol = el.volume
    cancelActiveFade(false)
    const targetVol = getTargetVolume()
    if (el.paused && currentMusic.value.src) {
      await triggerAudioPlay(el, Math.max(0, fadeMs))
      return
    }
    if (!el.paused) {
      await runVolumeRamp(el, 'fade-in', currentVol, targetVol, Math.max(0, fadeMs))
    } else {
      el.volume = targetVol
    }
  }

  async function resumeWithFadeIn(fadeMs = 0): Promise<void> {
    const el = audioEl.value
    if (!el || !currentMusic.value.src) return
    isPlayerDismissed.value = false
    await triggerAudioPlay(el, Math.max(0, fadeMs))
  }

  /** 仅中止本机音频播放与在途流地址解析（不向云端覆盖 OBS 播放状态） */
  function stopLocalPlayback() {
    playResolveSeq++
    cancelActiveFade(true)
    pendingPlayOnReady = false
    pendingFadeInMs = 0
    isBuffering.value = false
    if (audioEl.value && !audioEl.value.paused) {
      audioEl.value.pause()
    }
    isPlaying.value = false
  }

  /** 停止当前播放并关闭底部播放器（保留曲库与待播队列） */
  function closePlayer() {
    playResolveSeq++
    cancelActiveFade(true)
    pendingPlayOnReady = false
    pendingFadeInMs = 0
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

  function advanceAfterTrack(forceBackgroundAdvance: boolean, allowAutoDefer = false) {
    const wasOrderTrack = isPlayingOrderMusic.value
    isPlayingOrderMusic.value = false

    // 点播占用期间（如淡出途中刚好播完或遇坏链）不自动切播下一首，暂停待命等点播结束后再续播
    if (allowAutoDefer && shouldDeferAutoPlay?.()) {
      currentOriginMusic.value = undefined
      currentLibrarySong.value = undefined
      pendingHistoryTrack = null
      pauseMusic()
      currentMusic.value = createEmptyMusic()
      onDeferredByLiveRequest?.()
      syncMusicPlaybackState(true, true)
      return
    }

    if (playWaitingMusic({ bypassLiveRequestBlock: !allowAutoDefer })) {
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
    advanceAfterTrack(false, true)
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
    advanceAfterTrack(true, true)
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

  function playWaitingMusic(options?: { fadeInMs?: number; bypassLiveRequestBlock?: boolean }) {
    const info = waitingMusics.value.shift()
    if (!info) return false

    isPlayingOrderMusic.value = true
    currentOriginMusic.value = info
    currentLibrarySong.value = undefined
    pendingHistoryTrack = info
    playMusic(info.music, options)
    message.success(`正在播放 [${info.from?.name || '观众'}] 点的 ${info.music.name}`)
    return true
  }

  function setSinkId() {
    void applySinkId()
  }

  function nextMusic(options?: { allowAutoDefer?: boolean }) {
    advanceAfterTrack(true, Boolean(options?.allowAutoDefer))
  }

  function setPendingHistoryTrack(info: WaitMusicInfo) {
    pendingHistoryTrack = info
  }

  return {
    attachAudioElement,
    cancelActiveFade,
    isFadingOut,
    hasActiveOrPendingPlayback,
    playMusic,
    playLibrarySong,
    startPlayback,
    pauseMusic,
    fadeOutAndPause,
    cancelFadeOutAndRestore,
    resumeWithFadeIn,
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
