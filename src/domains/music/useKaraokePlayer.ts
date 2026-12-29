import { SoundTouchNode } from '@soundtouchjs/audio-worklet'
import soundTouchProcessorUrl from '@soundtouchjs/audio-worklet/processor?url'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import { postApiLiveRequestPlaybackState } from '@/api/generated/live-request/live-request'
import {
  type BilibiliPageItem,
  type PlaybackSyncState,
  type ResponseSongModel,
  SongPlatform,
} from '@/api/generated/model'
import { getApiMusicSearchInstrumental } from '@/api/generated/music/music'
import { getBilibiliPagesWithLocalFirst } from '@/domains/music/localMusicBridge'
import { postApiSongListAdd, postApiSongListUpdate } from '@/api/generated/song-list/song-list'
import { postApiLiveRequestUpdateItem } from '@/api/songRequestExtras'
import {
  ensureLocalMediaBridgeReady,
  localAudioEntries,
  searchLocalAudioEntries,
} from '@/domains/music/localMediaBridge'
import { isDesktopBridgeAvailable, refreshDesktopBridgeAvailability } from '@/shared/rpc/desktopBridge'
import { usePersistedStorage } from '@/shared/storage/persist'
import { fetchUnifiedSyncedLyric, type SyncedLyricLine } from '@/domains/music/lyric'
import { getUserErrorMessage } from '@/shared/utils/userError'

import { notifyKaraokePlayStarted, notifyKaraokePlayStopped } from './audioCoordinator'
import {
  formatKeyShiftSemitones,
  getSongPlatformLabel,
  parseKeyShiftSemitones,
  resolvePlayableAudio,
} from './resolvePlayableAudio'

export interface KaraokeTargetSong {
  requestId?: number | null
  songKey?: string | null
  songName: string
  artist?: string | null
  cover?: string | null
  song?: ResponseSongModel | null
}

export interface InstrumentalCandidateItem {
  id: number
  platform: SongPlatform
  sourceId?: string | null
  name: string
  author: string[]
  cover?: string | null
  durationMs?: number | null
  url?: string | null
  externalUrl?: string | null
  versionTag?: string | null
  isBound?: boolean
}

const SOUNDTOUCH_BUFFER_LAG_MS = 60
const PLAYBACK_SYNC_CHANNEL = 'vtsuru:playback-sync'

export const supportsAudioContextSinkId =
  typeof window !== 'undefined' &&
  typeof AudioContext !== 'undefined' &&
  'setSinkId' in AudioContext.prototype

export const useKaraokePlayer = defineStore('karaokePlayer', () => {
  const account = useAccount()

  const targetSong = ref<KaraokeTargetSong | null>(null)
  const searchKeyword = ref('')
  const candidates = ref<InstrumentalCandidateItem[]>([])
  const selectedCandidate = ref<InstrumentalCandidateItem | null>(null)
  const bilibiliPagesMap = ref<Record<string, BilibiliPageItem[]>>({})
  const loadingPagesBvid = ref<string | null>(null)

  const isSearching = ref(false)
  const isResolvingStream = ref(false)
  const isPlaying = ref(false)
  const currentTimeSec = ref(0)
  const durationSec = ref(0)
  const errorMessage = ref<string | null>(null)
  const pitchWorkletAvailable = ref(true)

  const keyShiftSemitones = ref(0)
  const lyricOffsetMs = ref(0)
  const volume = usePersistedStorage<number>('karaoke.volume', 0.85)
  const deviceId = usePersistedStorage<string>('karaoke.deviceId', 'default')

  const lyricLines = ref<SyncedLyricLine[]>([])
  const lyricSource = ref<string | null>(null)
  const isLoadingLyrics = ref(false)
  const isSavingToSongList = ref(false)

  let audioEl: HTMLAudioElement | null = null
  let audioCtx: AudioContext | null = null
  let sourceNode: MediaElementAudioSourceNode | null = null
  let soundTouchNode: SoundTouchNode | null = null
  let gainNode: GainNode | null = null
  let workletInitPromise: Promise<void> | null = null
  let sinkQueue: Promise<void> = Promise.resolve()
  let remoteSyncTimer: ReturnType<typeof setTimeout> | null = null
  let syncChannel: BroadcastChannel | null = null
  let sessionSeq = 0

  const activeLyricIndex = computed(() => {
    const lines = lyricLines.value
    if (lines.length === 0) return -1
    const effectiveMs = Math.max(0, currentTimeSec.value * 1000 - SOUNDTOUCH_BUFFER_LAG_MS + lyricOffsetMs.value)
    let idx = 0
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].timeMs <= effectiveMs) idx = i
      else break
    }
    return idx
  })

  function ensureSyncChannel(): BroadcastChannel | null {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null
    if (!syncChannel) {
      syncChannel = new BroadcastChannel(PLAYBACK_SYNC_CHANNEL)
    }
    return syncChannel
  }

  function buildPlaybackStateSnapshot(): PlaybackSyncState | null {
    if (!targetSong.value) return null
    const rawPosMs = Math.round(currentTimeSec.value * 1000)
    const compensatedPosMs = pitchWorkletAvailable.value && soundTouchNode
      ? Math.max(0, rawPosMs - SOUNDTOUCH_BUFFER_LAG_MS)
      : Math.max(0, rawPosMs)
    return {
      source: 'karaoke',
      requestId: targetSong.value.requestId ?? null,
      songId: targetSong.value.songKey ?? selectedCandidate.value?.sourceId ?? targetSong.value.songName,
      title: targetSong.value.songName,
      artist: targetSong.value.artist ?? targetSong.value.song?.author?.join(' / ') ?? null,
      cover: targetSong.value.cover ?? targetSong.value.song?.cover ?? null,
      platform: selectedCandidate.value?.platform ?? targetSong.value.song?.from,
      positionMs: compensatedPosMs,
      durationMs: Math.round(durationSec.value * 1000),
      isPlaying: isPlaying.value,
      lyricOffsetMs: lyricOffsetMs.value,
      keyShiftSemitones: keyShiftSemitones.value,
      syncedAtUnixMs: Date.now(),
    }
  }

  function broadcastPlaybackState(immediateRemote = false) {
    const snapshot = buildPlaybackStateSnapshot()
    if (!snapshot) return

    ensureSyncChannel()?.postMessage(snapshot)

    if (!account.value?.id) return
    const sendRemote = () => {
      void postApiLiveRequestPlaybackState(snapshot).catch(() => {
        // 忽略网络瞬断
      })
    }

    if (remoteSyncTimer) {
      clearTimeout(remoteSyncTimer)
      remoteSyncTimer = null
    }
    if (immediateRemote) {
      sendRemote()
    } else {
      remoteSyncTimer = setTimeout(sendRemote, 150)
    }
  }

  function ensureAudioElement(): HTMLAudioElement {
    if (audioEl) return audioEl
    const el = new Audio()
    el.crossOrigin = 'anonymous'
    el.preload = 'auto'
    el.preservesPitch = false

    el.addEventListener('play', () => {
      isPlaying.value = true
      notifyKaraokePlayStarted()
      broadcastPlaybackState(true)
    })
    el.addEventListener('pause', () => {
      isPlaying.value = false
      notifyKaraokePlayStopped()
      broadcastPlaybackState(true)
    })
    el.addEventListener('ended', () => {
      isPlaying.value = false
      currentTimeSec.value = durationSec.value
      notifyKaraokePlayStopped()
      broadcastPlaybackState(true)
    })
    el.addEventListener('seeked', () => {
      currentTimeSec.value = el.currentTime || 0
      broadcastPlaybackState(true)
    })
    el.addEventListener('timeupdate', () => {
      currentTimeSec.value = el.currentTime || 0
      const snap = buildPlaybackStateSnapshot()
      if (snap) ensureSyncChannel()?.postMessage(snap)
    })
    el.addEventListener('loadedmetadata', () => {
      durationSec.value = Number.isFinite(el.duration) ? el.duration : 0
      broadcastPlaybackState(true)
    })
    el.addEventListener('error', () => {
      isPlaying.value = false
      errorMessage.value = '伴奏音频加载失败或流已过期，请切换其他伴奏源重试'
      notifyKaraokePlayStopped()
      broadcastPlaybackState(true)
    })

    audioEl = el
    return el
  }

  async function ensureAudioGraph(): Promise<void> {
    const el = ensureAudioElement()
    if (audioCtx) {
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume()
      }
      return
    }

    if (!workletInitPromise) {
      workletInitPromise = (async () => {
        const ctx = new AudioContext()
        audioCtx = ctx
        sourceNode = ctx.createMediaElementSource(el)
        gainNode = ctx.createGain()
        gainNode.gain.value = Math.max(0, Math.min(1, volume.value))

        try {
          await SoundTouchNode.register(ctx, soundTouchProcessorUrl)
          const stNode = new SoundTouchNode({ context: ctx })
          stNode.playbackRate.value = 1
          stNode.pitchSemitones.value = keyShiftSemitones.value
          soundTouchNode = stNode
          sourceNode.connect(stNode)
          stNode.connect(gainNode)
          gainNode.connect(ctx.destination)
          pitchWorkletAvailable.value = true
        } catch (err) {
          console.error('[Karaoke] SoundTouch Worklet 初始化失败，回退直连输出:', err)
          pitchWorkletAvailable.value = false
          soundTouchNode = null
          sourceNode.connect(gainNode)
          gainNode.connect(ctx.destination)
          toast.error('升降调功能初始化失败，当前将以原调播放')
        }

        if (supportsAudioContextSinkId && deviceId.value && deviceId.value !== 'default') {
          await applySinkId(deviceId.value)
        }
      })()
    }

    await workletInitPromise
    if (audioCtx && audioCtx.state === 'suspended') {
      await audioCtx.resume()
    }
  }

  function applySinkId(targetDeviceId: string): Promise<void> {
    deviceId.value = targetDeviceId || 'default'
    if (!supportsAudioContextSinkId || !audioCtx) return Promise.resolve()

    const sinkTarget = !targetDeviceId || targetDeviceId === 'default' ? '' : targetDeviceId
    sinkQueue = sinkQueue.then(async () => {
      try {
        const ctxWithSink = audioCtx as AudioContext & { setSinkId?: (id: string) => Promise<void> }
        await ctxWithSink.setSinkId?.(sinkTarget)
      } catch (err) {
        console.warn('[Karaoke] 切换输出声卡失败:', err)
        toast.error('切换伴奏输出设备失败，已保留当前设备')
      }
    })
    return sinkQueue
  }

  function setVolume(nextVolume: number) {
    const clamped = Math.max(0, Math.min(1, nextVolume))
    volume.value = clamped
    if (gainNode) {
      gainNode.gain.value = clamped
    }
  }

  function setKeyShift(semitones: number) {
    const clamped = Math.max(-6, Math.min(6, Math.round(semitones)))
    keyShiftSemitones.value = clamped
    if (soundTouchNode) {
      soundTouchNode.pitchSemitones.value = clamped
    }
    broadcastPlaybackState()
  }

  function adjustLyricOffset(deltaMs: number) {
    lyricOffsetMs.value = Math.max(-15000, Math.min(15000, lyricOffsetMs.value + deltaMs))
    broadcastPlaybackState()
  }

  async function loadLyricsForTarget(target: KaraokeTargetSong) {
    const seq = sessionSeq
    isLoadingLyrics.value = true
    lyricLines.value = []
    lyricSource.value = null
    try {
      const song = target.song
      const res = await fetchUnifiedSyncedLyric({
        platform: song?.from,
        sourceId: song?.lyricSourceId ?? song?.sourceId ?? null,
        id: song?.id ?? null,
        name: target.songName,
        artist: target.artist ?? song?.author?.join(' ') ?? null,
        durationMs: song?.durationMs ?? null,
      })
      if (seq === sessionSeq && targetSong.value?.songName === target.songName) {
        lyricLines.value = res.lines
        lyricSource.value = res.source ?? null
      }
    } finally {
      if (seq === sessionSeq) {
        isLoadingLyrics.value = false
      }
    }
  }

  function buildBoundCandidate(song: ResponseSongModel): InstrumentalCandidateItem | null {
    const instPlatform = song.instrumentalPlatform
    const instSourceId = song.instrumentalSourceId
    const instUrl = song.instrumentalUrl
    if (instPlatform !== undefined && instPlatform !== null && instSourceId) {
      return {
        id: 0,
        platform: instPlatform,
        sourceId: instSourceId,
        name: `${song.name} (已绑定伴奏)`,
        author: song.author ?? [],
        cover: song.cover,
        durationMs: song.durationMs,
        url: instUrl,
        versionTag: `已绑定 · ${getSongPlatformLabel(instPlatform)}`,
        isBound: true,
      }
    }
    if (instUrl && /^https?:\/\//i.test(instUrl)) {
      const biliMatch = instUrl.match(/(BV[0-9A-Za-z]{10})/i)
      if (biliMatch) {
        return {
          id: 0,
          platform: SongPlatform.Bilibili,
          sourceId: biliMatch[1],
          name: `${song.name} (已绑定 B站伴奏)`,
          author: song.author ?? [],
          cover: song.cover,
          url: instUrl,
          externalUrl: instUrl,
          versionTag: '已绑定 · B站',
          isBound: true,
        }
      }
      if (/\.(mp3|wav|flac|m4a|ogg|aac)(\?|$)/i.test(instUrl)) {
        return {
          id: 0,
          platform: SongPlatform.Custom,
          sourceId: instUrl,
          name: `${song.name} (已绑定直链)`,
          author: song.author ?? [],
          cover: song.cover,
          url: instUrl,
          externalUrl: instUrl,
          versionTag: '已绑定直链',
          isBound: true,
        }
      }
    }
    return null
  }

  async function searchInstrumentalCandidates(keyword: string, artist?: string | null) {
    const kw = keyword.trim()
    if (!kw) {
      candidates.value = []
      return
    }
    const seq = sessionSeq
    searchKeyword.value = kw
    isSearching.value = true
    errorMessage.value = null
    try {
      const bound = targetSong.value?.song ? buildBoundCandidate(targetSong.value.song) : null

      const bridgeReady = isDesktopBridgeAvailable.value || (await refreshDesktopBridgeAvailability(false))
      if (seq !== sessionSeq) return
      if (bridgeReady) {
        await ensureLocalMediaBridgeReady()
        if (seq !== sessionSeq) return
      }
      const localMatches = bridgeReady
        ? searchLocalAudioEntries(kw, 6).map<InstrumentalCandidateItem>((entry) => ({
            id: 0,
            platform: SongPlatform.Local,
            sourceId: entry.relativePath,
            name: entry.fileName.replace(/\.[a-z0-9]{2,5}$/i, ''),
            author: ['本地曲库'],
            versionTag: `本地 · ${entry.ext.toUpperCase()}`,
          }))
        : []

      const res = await getApiMusicSearchInstrumental({
        keyword: kw,
        artist: artist?.trim() || undefined,
        limit: 16,
      })
      if (seq !== sessionSeq) return

      const onlineItems: InstrumentalCandidateItem[] =
        res.code === 200 && res.data
          ? res.data.map((item) => ({
              id: item.id,
              platform: item.from,
              sourceId: item.sourceId ?? (item.id > 0 ? String(item.id) : null),
              name: item.name,
              author: item.author ?? [],
              cover: item.cover,
              durationMs: item.durationMs,
              url: item.url,
              externalUrl: item.externalUrl,
              versionTag: item.description ?? getSongPlatformLabel(item.from),
            }))
          : []

      const merged = [
        ...(bound ? [bound] : []),
        ...localMatches,
        ...onlineItems,
      ]
      const deduped: InstrumentalCandidateItem[] = []
      const seen = new Set<string>()
      for (const item of merged) {
        const key = `${item.platform}:${item.sourceId ?? item.id}:${item.name}`
        if (seen.has(key)) continue
        seen.add(key)
        deduped.push(item)
      }
      candidates.value = deduped

      if (!selectedCandidate.value && bound) {
        selectedCandidate.value = bound
      }
    } catch (err) {
      if (seq !== sessionSeq) return
      console.error('[Karaoke] 伴奏搜索失败:', err)
      toast.error('伴奏搜索请求失败，请稍后重试')
    } finally {
      if (seq === sessionSeq) {
        isSearching.value = false
      }
    }
  }

  async function loadBilibiliPages(bvid: string): Promise<BilibiliPageItem[]> {
    const cleanBvid = bvid.split(':')[0]
    if (!cleanBvid) return []
    if (bilibiliPagesMap.value[cleanBvid]) {
      return bilibiliPagesMap.value[cleanBvid]
    }
    loadingPagesBvid.value = cleanBvid
    try {
      const pages = await getBilibiliPagesWithLocalFirst(cleanBvid)
      if (pages.length > 0) {
        bilibiliPagesMap.value = {
          ...bilibiliPagesMap.value,
          [cleanBvid]: pages,
        }
        return pages
      }
      return []
    } finally {
      loadingPagesBvid.value = null
    }
  }

  async function playCandidate(candidate: InstrumentalCandidateItem) {
    const seq = sessionSeq
    selectedCandidate.value = candidate
    errorMessage.value = null
    isResolvingStream.value = true
    try {
      await ensureAudioGraph()
      if (seq !== sessionSeq) return
      const resolved = await resolvePlayableAudio(
        {
          platform: candidate.platform,
          sourceId: candidate.sourceId,
          id: candidate.id,
          name: candidate.name,
          artist: candidate.author?.[0],
          durationMs: candidate.durationMs,
          url: candidate.url,
        },
        { requireCors: true, allowFallback: false },
      )
      if (seq !== sessionSeq) return
      if (!resolved.url) {
        errorMessage.value = getUserErrorMessage(resolved.reason, '未能获取该伴奏的可播放音频流')
        toast.error(errorMessage.value)
        return
      }

      const el = ensureAudioElement()
      el.pause()
      el.src = resolved.url
      el.currentTime = 0
      currentTimeSec.value = 0
      durationSec.value = 0
      await el.play()
    } catch (err) {
      if (seq !== sessionSeq) return
      console.error('[Karaoke] 起播伴奏失败:', err)
      errorMessage.value = getUserErrorMessage(err, '伴奏播放失败')
      toast.error(errorMessage.value)
    } finally {
      if (seq === sessionSeq) {
        isResolvingStream.value = false
      }
    }
  }

  async function togglePlay() {
    const el = audioEl
    if (!el || !el.src) {
      if (selectedCandidate.value) {
        await playCandidate(selectedCandidate.value)
      } else if (candidates.value[0]) {
        await playCandidate(candidates.value[0])
      }
      return
    }
    await ensureAudioGraph()
    if (el.paused) {
      await el.play()
    } else {
      el.pause()
    }
  }

  async function restartFromBeginning() {
    const el = audioEl
    if (!el || !el.src) {
      await togglePlay()
      return
    }
    await ensureAudioGraph()
    el.currentTime = 0
    currentTimeSec.value = 0
    if (el.paused) {
      await el.play()
    } else {
      broadcastPlaybackState(true)
    }
  }

  function seekToSeconds(sec: number) {
    const el = audioEl
    if (!el || !el.src) return
    const clamped = Math.max(0, Math.min(durationSec.value || el.duration || 0, sec))
    el.currentTime = clamped
    currentTimeSec.value = clamped
    broadcastPlaybackState(true)
  }

  function stopPlayback() {
    if (audioEl) {
      audioEl.pause()
      audioEl.currentTime = 0
    }
    isPlaying.value = false
    currentTimeSec.value = 0
    notifyKaraokePlayStopped()
    broadcastPlaybackState(true)
  }

  function resetSession() {
    sessionSeq += 1
    if (remoteSyncTimer) {
      clearTimeout(remoteSyncTimer)
      remoteSyncTimer = null
    }
    if (isPlaying.value || targetSong.value) {
      stopPlayback()
    }
    if (audioEl) {
      audioEl.removeAttribute('src')
      audioEl.load()
    }
    targetSong.value = null
    searchKeyword.value = ''
    candidates.value = []
    selectedCandidate.value = null
    lyricLines.value = []
    lyricSource.value = null
    errorMessage.value = null
    durationSec.value = 0
    isSearching.value = false
    isResolvingStream.value = false
    isLoadingLyrics.value = false
  }

  async function loadTargetSong(target: KaraokeTargetSong, autoSearch = true) {
    const seq = sessionSeq
    const isSameSong =
      targetSong.value?.songName === target.songName &&
      targetSong.value?.requestId === target.requestId &&
      targetSong.value?.songKey === target.songKey

    targetSong.value = target
    errorMessage.value = null

    if (!isSameSong) {
      selectedCandidate.value = null
      if (audioEl && !audioEl.paused) {
        audioEl.pause()
      }
      isPlaying.value = false
      currentTimeSec.value = 0
      durationSec.value = 0
    }

    const semitones = parseKeyShiftSemitones(
      target.song?.keyShift,
      target.song?.keyShiftSemitones,
    )
    setKeyShift(semitones)
    lyricOffsetMs.value = target.song?.lyricOffsetMs ?? 0

    const artist = target.artist ?? target.song?.author?.join(' ') ?? null
    await Promise.all([
      loadLyricsForTarget(target),
      autoSearch ? searchInstrumentalCandidates(target.songName, artist) : Promise.resolve(),
    ])
    if (seq !== sessionSeq) return
    broadcastPlaybackState(true)
  }

  async function saveCurrentSettingsToSongList() {
    if (!targetSong.value) {
      toast.error('请先选择一首曲目')
      return false
    }
    isSavingToSongList.value = true
    try {
      const current = targetSong.value
      const song = current.song
      const chosen = selectedCandidate.value
      const keyShiftText = formatKeyShiftSemitones(keyShiftSemitones.value)

      if (song?.key) {
        const res = await postApiSongListUpdate({
          key: song.key,
          song: {
            name: song.name,
            translateName: song.translateName,
            id: song.id,
            sourceId: song.sourceId,
            durationMs: song.durationMs,
            from: song.from,
            author: song.author ?? [],
            url: song.url,
            externalUrl: song.externalUrl,
            description: song.description,
            language: song.language,
            tags: song.tags,
            options: song.options,
            cover: song.cover,
            sortOrder: song.sortOrder,
            isPinned: song.isPinned,
            isDisabled: song.isDisabled,
            aliases: song.aliases,
            proficiency: song.proficiency,
            keyShift: keyShiftText,
            keyShiftSemitones: keyShiftSemitones.value,
            instrumentalUrl: chosen?.externalUrl ?? chosen?.url ?? song.instrumentalUrl,
            instrumentalPlatform: chosen?.platform ?? song.instrumentalPlatform,
            instrumentalSourceId: chosen?.sourceId ?? song.instrumentalSourceId,
            lyricSource: lyricSource.value ?? song.lyricSource,
            lyricSourceId: song.lyricSourceId,
            lyricOffsetMs: lyricOffsetMs.value,
          },
        })
        if (res.code === 200 && res.data) {
          targetSong.value = { ...current, song: res.data }
          toast.success('已保存伴奏源、升降调与歌词偏移到常驻歌单')
          return true
        }
        toast.error(getUserErrorMessage(res.message, '保存到歌单失败'))
        return false
      }

      // 曲目尚未在常驻歌单中：新增曲目并自动绑定到点播单
      const addRes = await postApiSongListAdd([
        {
          name: current.songName,
          id: 0,
          from: SongPlatform.Custom,
          author: current.artist ? [current.artist] : [],
          keyShift: keyShiftText,
          keyShiftSemitones: keyShiftSemitones.value,
          instrumentalUrl: chosen?.externalUrl ?? chosen?.url ?? null,
          instrumentalPlatform: chosen?.platform ?? null,
          instrumentalSourceId: chosen?.sourceId ?? null,
          lyricSource: lyricSource.value,
          lyricOffsetMs: lyricOffsetMs.value,
        },
      ])
      if (addRes.code === 200 && addRes.data?.[0]) {
        const created = addRes.data[0]
        targetSong.value = { ...current, songKey: created.key, song: created }
        if (current.requestId) {
          await postApiLiveRequestUpdateItem({
            id: current.requestId,
            songListKey: created.key,
          }).catch(() => null)
        }
        toast.success('已收录到常驻歌单并绑定伴奏设置')
        return true
      }
      toast.error(getUserErrorMessage(addRes.message, '添加到常驻歌单失败'))
      return false
    } finally {
      isSavingToSongList.value = false
    }
  }

  return {
    targetSong,
    searchKeyword,
    candidates,
    selectedCandidate,
    bilibiliPagesMap,
    loadingPagesBvid,
    isSearching,
    isResolvingStream,
    isPlaying,
    currentTimeSec,
    durationSec,
    errorMessage,
    pitchWorkletAvailable,
    keyShiftSemitones,
    lyricOffsetMs,
    volume,
    deviceId,
    lyricLines,
    lyricSource,
    isLoadingLyrics,
    isSavingToSongList,
    activeLyricIndex,
    localAudioCount: computed(() => localAudioEntries.value.length),
    loadTargetSong,
    searchInstrumentalCandidates,
    loadBilibiliPages,
    playCandidate,
    togglePlay,
    restartFromBeginning,
    seekToSeconds,
    stopPlayback,
    resetSession,
    setVolume,
    setKeyShift,
    adjustLyricOffset,
    applySinkId,
    saveCurrentSettingsToSongList,
  }
})
