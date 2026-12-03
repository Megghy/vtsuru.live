import { useQuery, useQueryClient } from '@tanstack/react-query'
import { unwrapOk, useSettingDraft } from '@vtsuru/api'
import type {
  AddSongModel,
  GetApiMusicResolveParams,
  SongPlatform,
  GetApiSongListGetNeteaseListParams,
  MusicStreamResolveResult,
  PlaybackSyncState,
  PostApiAccountBlackListAddBiliParams,
  ResponseSongModel,
  WitingListModel,
} from '@vtsuru/api/generated'
import { getApiMusicSearch } from '@vtsuru/api/generated/music'
import {
  getApiMusicRequestSearchKugouList,
  getApiMusicRequestSearchNeteaseList,
} from '@vtsuru/api/generated/music-request'
import {
  Button,
  CopyButton,
  PageHeader,
  StatMetric,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
  type OverlaySurfaceStyle,
} from '@vtsuru/ui'
import {
  Copy,
  Disc3,
  ExternalLink,
  History,
  ListMusic,
  Power,
  Settings2,
  Volume2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { saveAccountSetting, studioGet, studioPost, withAsParam } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { buildObsUrl } from './_helpers'
import { MusicHistoryTab, MusicLibraryTab } from './music-request/MusicLibraryAndHistoryTabs'
import { MusicPlayerAndQueueTab } from './music-request/MusicPlayerAndQueueTab'
import { MusicPlayerBar } from './music-request/MusicPlayerBar'
import { MusicRulesTab } from './music-request/MusicRulesTab'
import {
  createDemoRequester,
  createDemoWaitingQueue,
  DEMO_LIBRARY_SONGS,
  getPlatformLabel,
  isSameSong,
  normalizeFullMusicRequestSettings,
  normalizeSongModel,
  resolveSongFallbackUrl,
  SONG_PLATFORM,
  type CooldownEntry,
  type FullMusicRequestSettings,
  type MusicHistoryItem,
  type MusicSearchPlatform,
  type RepeatMode,
  type SongModel,
  type WaitingMusicItem,
} from './music-request/types'

const STORAGE_KEY_WAITING = 'vtsuru:studio:music-request:waiting'
const STORAGE_KEY_HISTORY = 'vtsuru:studio:music-request:history'
const STORAGE_KEY_COOLDOWNS = 'vtsuru:studio:music-request:cooldowns'

function readJsonStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJsonStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore storage quota errors
  }
}

function platformToEnum(platform: MusicSearchPlatform): SongPlatform {
  switch (platform) {
    case 'kugou':
      return SONG_PLATFORM.Kugou
    case 'bilibili':
      return SONG_PLATFORM.Bilibili
    case 'fivesing':
      return SONG_PLATFORM.FiveSing
    default:
      return SONG_PLATFORM.Netease
  }
}

function toOuid(uid?: number | null, oid?: string | null): string {
  if (oid && oid.trim()) return oid.trim()
  if (uid && uid > 0) return String(uid)
  return ''
}

export default function MusicRequestManagePage() {
  const queryClient = useQueryClient()
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const [activeTab, setActiveTab] = useState('queue')
  const [obsStyle, setObsStyle] = useState<OverlaySurfaceStyle>('glass')
  const [togglingEnabled, setTogglingEnabled] = useState(false)

  // 待播队列、历史、冷却状态
  const [waitingList, setWaitingList] = useState<WaitingMusicItem[]>(() =>
    isDemoMode ? createDemoWaitingQueue() : readJsonStorage(STORAGE_KEY_WAITING, []),
  )
  const [history, setHistory] = useState<MusicHistoryItem[]>(() =>
    isDemoMode ? [] : readJsonStorage(STORAGE_KEY_HISTORY, []),
  )
  const [cooldowns, setCooldowns] = useState<CooldownEntry[]>(() =>
    isDemoMode ? [] : readJsonStorage(STORAGE_KEY_COOLDOWNS, []),
  )
  const [demoLibrary, setDemoLibrary] = useState<SongModel[]>(DEMO_LIBRARY_SONGS)

  // 播放状态
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const resolveSeqRef = useRef(0)
  const [currentWaiting, setCurrentWaiting] = useState<WaitingMusicItem | null>(null)
  const [currentLibrarySong, setCurrentLibrarySong] = useState<SongModel | null>(null)
  const [isPlayingOrderMusic, setIsPlayingOrderMusic] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [muted, setMuted] = useState(false)

  const activeSong = currentWaiting?.music ?? currentLibrarySong

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } =
    useSettingDraft<FullMusicRequestSettings>({
      source: normalizeFullMusicRequestSettings(account?.settings.musicRequest),
      normalize: normalizeFullMusicRequestSettings,
      onSave: async (normalized) => {
        await saveAccountSetting('MusicRequest', normalized, isDemoMode)
        patchLocalSettings('musicRequest', normalized)
        toast.success('点歌机规则配置已保存')
        return true
      },
    })

  // 持久化本地队列与历史
  useEffect(() => {
    if (!isDemoMode) writeJsonStorage(STORAGE_KEY_WAITING, waitingList)
  }, [waitingList, isDemoMode])

  useEffect(() => {
    if (!isDemoMode) writeJsonStorage(STORAGE_KEY_HISTORY, history)
  }, [history, isDemoMode])

  useEffect(() => {
    if (!isDemoMode) writeJsonStorage(STORAGE_KEY_COOLDOWNS, cooldowns)
  }, [cooldowns, isDemoMode])

  // 加载闲置曲库
  const libraryQuery = useQuery({
    queryKey: ['music-request', 'library', account?.id, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return demoLibrary
      const list = await studioGet<ResponseSongModel[]>('/api/music-request/get')
      return (Array.isArray(list) ? list : []).map(normalizeSongModel)
    },
    enabled: Boolean(account?.id || isDemoMode),
    staleTime: 30_000,
  })

  const library = useMemo(
    () => (isDemoMode ? demoLibrary : (libraryQuery.data ?? [])),
    [demoLibrary, isDemoMode, libraryQuery.data],
  )

  const obsUrl = buildObsUrl('/obs/music-request', {
    id: account?.id || 10001,
    style: obsStyle,
  })

  // 同步音量到音频元素
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : Math.min(1, Math.max(0, draft.volume))
    }
  }, [draft.volume, muted])

  // 防抖同步待播快照到后端 Redis & OBS
  useEffect(() => {
    if (isDemoMode || !account?.id) return
    const timer = window.setTimeout(() => {
      const playing = currentWaiting
        ? {
            from: currentWaiting.from,
            music: currentWaiting.music,
            isPinned: currentWaiting.isPinned,
          }
        : draft.showIdlePlaybackInObs && currentLibrarySong
          ? {
              from: createDemoRequester('闲置轮播'),
              music: currentLibrarySong,
              isPinned: false,
            }
          : undefined

      void studioPost<WitingListModel>('/api/music-request/update-waiting', {
        playing,
        waiting: waitingList.map((w) => ({
          from: w.from,
          music: w.music,
          isPinned: w.isPinned,
        })),
        obsTitle: draft.obsTitle || '点歌机',
        hideWhenEmpty: draft.hideWhenEmpty,
        maxDisplayCount: draft.obsMaxDisplayCount,
      } satisfies WitingListModel).catch(() => {})
    }, 300)
    return () => window.clearTimeout(timer)
  }, [
    account?.id,
    currentLibrarySong,
    currentWaiting,
    draft.hideWhenEmpty,
    draft.obsMaxDisplayCount,
    draft.obsTitle,
    draft.showIdlePlaybackInObs,
    isDemoMode,
    waitingList,
  ])

  const syncPlaybackState = useCallback(
    (playingState: boolean, song: SongModel | null, posSec: number, durSec: number) => {
      if (isDemoMode || !account?.id || !song) return
      void studioPost<PlaybackSyncState>('/api/live-request/playback-state', {
        source: 'music_request',
        songId: song.sourceId ?? (song.id > 0 ? String(song.id) : song.name),
        title: song.name,
        artist: song.author.join(' / ') || null,
        cover: song.cover ?? null,
        platform: song.from,
        positionMs: Math.max(0, Math.round(posSec * 1000)),
        durationMs: Math.max(
          0,
          Math.round((durSec || (song.durationMs ? song.durationMs / 1000 : 0)) * 1000),
        ),
        isPlaying: playingState,
        lyricOffsetMs: song.lyricOffsetMs ?? 0,
        keyShiftSemitones: 0,
        syncedAtUnixMs: Date.now(),
      } satisfies PlaybackSyncState).catch(() => {})
    },
    [account?.id, isDemoMode],
  )

  const appendHistory = useCallback((item: WaitingMusicItem, status: 'played' | 'cancelled') => {
    setHistory((prev) =>
      [
        {
          id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          from: item.from,
          music: item.music,
          status,
          time: Date.now(),
        },
        ...prev,
      ].slice(0, 200),
    )
  }, [])

  const resolveAndPlaySong = useCallback(
    async (song: SongModel) => {
      const seq = ++resolveSeqRef.current
      setCurrentTime(0)
      setDuration(song.durationMs ? song.durationMs / 1000 : 0)

      let playableUrl = resolveSongFallbackUrl(song)
      if (!isDemoMode && song.from !== SONG_PLATFORM.Custom) {
        try {
          const resolved = await studioGet<MusicStreamResolveResult>('/api/music/resolve', {
            params: {
              platform: song.from,
              sourceId: song.sourceId ?? undefined,
              id: song.id > 0 ? song.id : undefined,
              name: song.name,
              artist: song.author[0],
            } satisfies GetApiMusicResolveParams,
          })
          if (seq !== resolveSeqRef.current) return
          if (resolved.playableUrl) playableUrl = resolved.playableUrl
        } catch {
          // 回退外链 URL
        }
      }

      if (seq !== resolveSeqRef.current) return
      const el = audioRef.current
      if (!el) return
      if (!playableUrl) {
        setIsPlaying(false)
        toast.warning(`「${song.name}」暂无可用音频流，仅保留状态展示`)
        syncPlaybackState(false, song, 0, song.durationMs ? song.durationMs / 1000 : 0)
        return
      }
      el.src = playableUrl
      el.volume = muted ? 0 : Math.min(1, Math.max(0, draft.volume))
      try {
        await el.play()
        setIsPlaying(true)
        syncPlaybackState(true, song, 0, song.durationMs ? song.durationMs / 1000 : 0)
      } catch {
        setIsPlaying(false)
      }
    },
    [draft.volume, isDemoMode, muted, syncPlaybackState],
  )

  const playLibrarySong = useCallback(
    (song: SongModel) => {
      setCurrentWaiting(null)
      setIsPlayingOrderMusic(false)
      setCurrentLibrarySong(song)
      void resolveAndPlaySong(song)
    },
    [resolveAndPlaySong],
  )

  const playWaitingNow = useCallback(
    (item: WaitingMusicItem) => {
      if (currentWaiting) {
        appendHistory(currentWaiting, 'played')
      }
      setWaitingList((prev) => prev.filter((w) => w.requestId !== item.requestId))
      setCurrentLibrarySong(null)
      setCurrentWaiting(item)
      setIsPlayingOrderMusic(true)
      void resolveAndPlaySong(item.music)
      toast.success(`正在播放 [${item.from.name || '观众'}] 点的《${item.music.name}》`)
    },
    [appendHistory, currentWaiting, resolveAndPlaySong],
  )

  const playNext = useCallback(() => {
    if (currentWaiting) {
      appendHistory(currentWaiting, 'played')
    }
    const nextWait = waitingList[0]
    if (nextWait) {
      setWaitingList((prev) => prev.slice(1))
      setCurrentLibrarySong(null)
      setCurrentWaiting(nextWait)
      setIsPlayingOrderMusic(true)
      void resolveAndPlaySong(nextWait.music)
      return
    }
    setCurrentWaiting(null)
    setIsPlayingOrderMusic(false)

    if (!draft.playMusicWhenFree || library.length === 0) {
      setIsPlaying(false)
      setCurrentLibrarySong(null)
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.removeAttribute('src')
      }
      return
    }

    if (draft.repeat === 'repeat-one' && currentLibrarySong) {
      void resolveAndPlaySong(currentLibrarySong)
      return
    }

    const candidates = library.filter((s) => !s.isDisabled)
    if (candidates.length === 0) return

    let nextLib: SongModel | undefined
    if (draft.shuffle) {
      const pool = candidates.filter((s) => s.key !== currentLibrarySong?.key)
      const list = pool.length > 0 ? pool : candidates
      nextLib = list[Math.floor(Math.random() * list.length)]
    } else {
      const idx = candidates.findIndex((s) => s.key === currentLibrarySong?.key)
      if (idx >= 0 && idx + 1 < candidates.length) {
        nextLib = candidates[idx + 1]
      } else if (draft.repeat === 'repeat-all') {
        nextLib = candidates[0]
      }
    }

    if (nextLib) {
      playLibrarySong(nextLib)
    } else {
      setIsPlaying(false)
    }
  }, [
    appendHistory,
    currentLibrarySong,
    currentWaiting,
    draft.playMusicWhenFree,
    draft.repeat,
    draft.shuffle,
    library,
    playLibrarySong,
    resolveAndPlaySong,
    waitingList,
  ])

  const playPrevious = () => {
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0
      setCurrentTime(0)
      return
    }
    if (library.length === 0) return
    const idx = library.findIndex((s) => s.key === activeSong?.key)
    const target = idx > 0 ? library[idx - 1] : library[library.length - 1]
    if (target) playLibrarySong(target)
  }

  const togglePlayPause = () => {
    const el = audioRef.current
    if (!activeSong) {
      if (waitingList[0]) {
        playWaitingNow(waitingList[0])
      } else if (library[0]) {
        playLibrarySong(library[0])
      } else {
        toast.warning('待播队列与闲置曲库均为空')
      }
      return
    }
    if (!el) return
    if (!el.src) {
      void resolveAndPlaySong(activeSong)
      return
    }
    if (el.paused) {
      void (async () => {
        await el.play()
        setIsPlaying(true)
        syncPlaybackState(true, activeSong, el.currentTime, el.duration || duration)
      })()
    } else {
      el.pause()
      setIsPlaying(false)
      syncPlaybackState(false, activeSong, el.currentTime, el.duration || duration)
    }
  }

  const toggleAccepting = async () => {
    if (togglingEnabled) return
    setTogglingEnabled(true)
    try {
      const next = !draft.enabled
      updateDraft((d) => {
        d.enabled = next
      })
      await saveAccountSetting('MusicRequest', { ...draft, enabled: next }, isDemoMode)
      toast.success(next ? '已开启观众弹幕点歌接单' : '已暂停观众弹幕点歌接单')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '切换接单状态失败')
    } finally {
      setTogglingEnabled(false)
    }
  }

  const handleSearchOnline = async (
    keyword: string,
    platform: MusicSearchPlatform,
  ): Promise<SongModel[]> => {
    if (isDemoMode) {
      const lower = keyword.toLowerCase()
      const matched = DEMO_LIBRARY_SONGS.filter(
        (s) =>
          s.name.toLowerCase().includes(lower) ||
          s.author.some((a) => a.toLowerCase().includes(lower)),
      )
      if (matched.length > 0) return matched
      return [
        normalizeSongModel({
          key: `demo-search-${Date.now()}`,
          id: Math.floor(100000 + Math.random() * 900000),
          name: keyword,
          author: ['示例歌手'],
          from: platformToEnum(platform),
          durationMs: 225000,
        }),
      ]
    }
    try {
      const response = await getApiMusicSearch(
        { keyword, platform: platformToEnum(platform), limit: 10 },
        withAsParam(),
      )
      return (unwrapOk(response) ?? []).map(normalizeSongModel)
    } catch {
      if (platform === 'netease' || platform === 'kugou') {
        const search =
          platform === 'netease'
            ? getApiMusicRequestSearchNeteaseList
            : getApiMusicRequestSearchKugouList
        const list = await search({ keyword }, withAsParam())
          .then((response) => unwrapOk(response))
          .catch(() => [])
        return (list ?? []).map(normalizeSongModel)
      }
      return []
    }
  }

  const enqueueSong = (song: SongModel, playNow: boolean) => {
    const item: WaitingMusicItem = {
      requestId: `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      from: createDemoRequester(account?.name || '主播'),
      music: song,
      isPinned: false,
      addedAt: Date.now(),
    }
    if (playNow) {
      playWaitingNow(item)
      return
    }
    if (
      draft.preventDuplicateInQueue &&
      (isSameSong(currentWaiting?.music, song) ||
        waitingList.some((w) => isSameSong(w.music, song)))
    ) {
      toast.warning(`《${song.name}》已在队列中`)
      return
    }
    setWaitingList((prev) => [...prev, item])
    toast.success(`已将《${song.name}》加入待播队列`)
  }

  const handleBlockCurrentAndSkip = async () => {
    const name = activeSong?.name.trim()
    if (!name) return
    const nextBlacklist = draft.blacklist.includes(name)
      ? draft.blacklist
      : [...draft.blacklist, name]
    updateDraft((d) => {
      d.blacklist = nextBlacklist
    })
    await saveAccountSetting(
      'MusicRequest',
      { ...draft, blacklist: nextBlacklist },
      isDemoMode,
    ).catch(() => {})
    toast.success(`已将「${name}」加入黑名单并切歌`)
    playNext()
  }

  const handleBlockSongKeyword = async (item: WaitingMusicItem) => {
    const kw = item.music.name.trim()
    if (!kw) return
    const nextBlacklist = draft.blacklist.includes(kw) ? draft.blacklist : [...draft.blacklist, kw]
    updateDraft((d) => {
      d.blacklist = nextBlacklist
    })
    await saveAccountSetting(
      'MusicRequest',
      { ...draft, blacklist: nextBlacklist },
      isDemoMode,
    ).catch(() => {})
    setWaitingList((prev) => prev.filter((w) => w.requestId !== item.requestId))
    appendHistory(item, 'cancelled')
    toast.success(`已屏蔽歌曲关键词「${kw}」并移出待播`)
  }

  const handleBlockUser = async (item: WaitingMusicItem) => {
    const ouid = toOuid(item.from.uid, item.from.oid)
    if (!ouid) {
      toast.warning('该观众暂无有效 UID/OpenID')
      return
    }
    if (!isDemoMode) {
      try {
        await studioPost('/api/account/black-list/add-bili', undefined, {
          params: { id: ouid, name: item.from.name } satisfies PostApiAccountBlackListAddBiliParams,
        })
      } catch (err) {
        toast.error(err instanceof Error ? err.message : '拉黑失败')
        return
      }
    }
    setWaitingList((prev) => prev.filter((w) => w.requestId !== item.requestId))
    appendHistory(item, 'cancelled')
    toast.success(`已将观众「${item.from.name}」加入 B 站黑名单`)
  }

  const handlePinWaiting = (index: number) => {
    setWaitingList((prev) => {
      const target = prev[index]
      if (!target) return prev
      const nextPinned = !target.isPinned
      const updated = { ...target, isPinned: nextPinned }
      const rest = prev.filter((_, i) => i !== index)
      if (nextPinned) {
        toast.success(`已将《${target.music.name}》置顶至下一首`)
        return [updated, ...rest]
      }
      const pinned = rest.filter((w) => w.isPinned)
      const normal = rest.filter((w) => !w.isPinned)
      toast.success(`已取消置顶《${target.music.name}》`)
      return [...pinned, ...normal, updated]
    })
  }

  const handleMoveWaiting = (index: number, dir: 'up' | 'down') => {
    setWaitingList((prev) => {
      const targetIdx = dir === 'up' ? index - 1 : index + 1
      if (index < 0 || index >= prev.length || targetIdx < 0 || targetIdx >= prev.length) {
        return prev
      }
      const next = [...prev]
      const a = next[index]
      const b = next[targetIdx]
      if (!a || !b) return prev
      next[index] = b
      next[targetIdx] = a
      return next
    })
  }

  const handleReorderWaiting = (fromIndex: number, toIndex: number) => {
    setWaitingList((prev) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length
      ) {
        return prev
      }
      const next = [...prev]
      const targetPinned = Boolean(next[toIndex]?.isPinned)
      const [moved] = next.splice(fromIndex, 1)
      if (!moved) return prev
      next.splice(toIndex, 0, { ...moved, isPinned: targetPinned })
      return next
    })
  }

  const handleAddSongsToLibrary = async (songs: SongModel[]): Promise<number> => {
    if (songs.length === 0) return 0
    if (isDemoMode) {
      let added = 0
      setDemoLibrary((prev) => {
        const next = [...prev]
        for (const s of songs) {
          if (!next.some((e) => isSameSong(e, s))) {
            next.push(s)
            added += 1
          }
        }
        return next
      })
      toast.success(`已收录 ${added} 首曲目到演示曲库`)
      return added
    }
    const res = await studioPost<ResponseSongModel[]>(
      '/api/music-request/add',
      songs satisfies AddSongModel[],
    )
    const count = Array.isArray(res) ? res.length : songs.length
    toast.success(`已成功添加 ${count} 首歌曲到闲置曲库`)
    await queryClient.invalidateQueries({ queryKey: ['music-request', 'library'] })
    return count
  }

  const handleDeleteSong = async (song: SongModel) => {
    if (isDemoMode) {
      setDemoLibrary((prev) => prev.filter((s) => s.key !== song.key))
      toast.success(`已删除《${song.name}》`)
      return
    }
    await studioPost<number>('/api/music-request/delete', [song.key] satisfies string[])
    toast.success(`已删除《${song.name}》`)
    await queryClient.invalidateQueries({ queryKey: ['music-request', 'library'] })
  }

  const handleClearLibrary = async () => {
    if (isDemoMode) {
      setDemoLibrary([])
      toast.success('已清空演示曲库')
      return
    }
    await studioPost('/api/music-request/clear')
    toast.success('已清空闲置曲库')
    await queryClient.invalidateQueries({ queryKey: ['music-request', 'library'] })
  }

  const handleSyncMySongList = async () => {
    if (isDemoMode) {
      toast.info('演示模式下已预置曲库，无需从我的歌单同步')
      return
    }
    const songs = await studioGet<ResponseSongModel[]>('/api/song-list/get')
    const playable = (Array.isArray(songs) ? songs : [])
      .map(normalizeSongModel)
      .filter(
        (s) =>
          !s.isDisabled &&
          (Boolean(s.url?.trim()) || (s.from === SONG_PLATFORM.Netease && s.id > 0)),
      )
    if (playable.length === 0) {
      toast.warning('我的歌单中暂无可播放曲目可同步')
      return
    }
    await handleAddSongsToLibrary(playable)
  }

  const handleFetchNeteasePlaylist = async (playlistId: number): Promise<SongModel[]> => {
    if (isDemoMode) return DEMO_LIBRARY_SONGS
    const list = await studioGet<ResponseSongModel[]>('/api/song-list/get-netease-list', {
      params: { id: playlistId } satisfies GetApiSongListGetNeteaseListParams,
    })
    return (Array.isArray(list) ? list : []).map(normalizeSongModel)
  }

  const cycleRepeat = () => {
    const modes: RepeatMode[] = ['repeat-all', 'repeat-one', 'no-repeat']
    const idx = modes.indexOf(draft.repeat)
    const next = modes[(idx + 1) % modes.length] ?? 'repeat-all'
    updateDraft((d) => {
      d.repeat = next
    })
  }

  const copyWaitingText = async () => {
    if (waitingList.length === 0) {
      toast.warning('当前待播队列为空')
      return
    }
    const text = waitingList
      .map((w, idx) => `${idx + 1}. ${w.music.name} - ${w.from.name || '观众'}`)
      .join('\n')
    await navigator.clipboard.writeText(text)
    toast.success('待播清单已复制到剪贴板')
  }

  const copyLibraryText = async () => {
    if (library.length === 0) {
      toast.warning('当前闲置曲库为空')
      return
    }
    const text = library
      .map((m, idx) => `${idx + 1}. ${m.name} - ${m.author.join('/') || '未知'}`)
      .join('\n')
    await navigator.clipboard.writeText(text)
    toast.success('闲置曲库清单已复制到剪贴板')
  }

  const repeatLabel =
    draft.repeat === 'repeat-one'
      ? '单曲循环'
      : draft.repeat === 'repeat-all'
        ? '列表循环'
        : '播完停止'

  const headerStatusTone = draft.enabled ? 'success' : 'neutral'
  const headerStatusText = draft.enabled ? '接单中' : '已暂停接单'

  const cooldownList = useMemo(() => cooldowns, [cooldowns])

  return (
    <div className="space-y-4">
      <audio
        ref={audioRef}
        onTimeUpdate={() => {
          const el = audioRef.current
          if (el) setCurrentTime(el.currentTime)
        }}
        onLoadedMetadata={() => {
          const el = audioRef.current
          if (el && Number.isFinite(el.duration)) setDuration(el.duration)
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => playNext()}
        onError={() => {
          setIsPlaying(false)
        }}
      />

      <PageHeader
        title="点歌机系统"
        description="自动播放闲置曲库并接收弹幕点歌插播，支持多平台搜歌、门槛规则与 OBS 实时排队展示。"
        badge={<StatusBadge tone={headerStatusTone}>{headerStatusText}</StatusBadge>}
        actions={
          <>
            <Button
              variant={draft.enabled ? 'brand' : 'outline'}
              disabled={togglingEnabled}
              onClick={() => void toggleAccepting()}
            >
              <Power className="size-3.5" />
              {draft.enabled ? '接单中' : '开启接单'}
            </Button>
            <Button
              variant="outline"
              onClick={() => void copyWaitingText()}
            >
              <Copy className="size-3.5" />
              复制待播单
            </Button>
            <Button
              variant="outline"
              onClick={() => void copyLibraryText()}
            >
              <Disc3 className="size-3.5" />
              复制曲库
            </Button>
            <CopyButton
              text={obsUrl}
              label="复制 OBS 地址"
              toastMessage="OBS 点歌机地址已复制"
            />
            <Button
              variant="outline"
              onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              预览 OBS
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="正在播放"
          value={activeSong ? activeSong.name : '空闲'}
          hint={
            currentWaiting
              ? `点歌：${currentWaiting.from.name}`
              : currentLibrarySong
                ? '闲置曲库轮播'
                : '等待播放'
          }
          icon={<Disc3 className="size-3.5" />}
        />
        <StatMetric
          label="待播点歌"
          value={waitingList.length}
          hint={draft.maxWaitingSize > 0 ? `队列上限 ${draft.maxWaitingSize}` : '不限制上限'}
        />
        <StatMetric
          label="闲置曲库"
          value={library.length}
          hint={`主平台：${getPlatformLabel(platformToEnum(draft.platform))}`}
        />
        <StatMetric
          label="播放音量"
          value={`${Math.round(draft.volume * 100)}%`}
          hint={repeatLabel}
          icon={<Volume2 className="size-3.5" />}
        />
      </div>

      <MusicPlayerBar
        activeSong={activeSong}
        currentWaiting={currentWaiting}
        isPlayingOrderMusic={isPlayingOrderMusic}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={draft.volume}
        muted={muted}
        repeat={draft.repeat}
        shuffle={draft.shuffle}
        onTogglePlayPause={togglePlayPause}
        onPrevious={playPrevious}
        onNext={playNext}
        onCycleRepeat={cycleRepeat}
        onToggleShuffle={() =>
          updateDraft((d) => {
            d.shuffle = !d.shuffle
          })
        }
        onToggleMute={() => setMuted((m) => !m)}
        onVolumeChange={(nextVolume) => {
          setMuted(false)
          updateDraft((d) => {
            d.volume = nextVolume
          })
        }}
        onSeekPct={(pct) => {
          if (audioRef.current && duration > 0) {
            const target = (pct / 100) * duration
            audioRef.current.currentTime = target
            setCurrentTime(target)
          }
        }}
      />

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(String(v))}
      >
        <TabsList>
          <TabsTrigger value="queue">
            <ListMusic className="size-3.5" />
            待播点歌 ({waitingList.length})
          </TabsTrigger>
          <TabsTrigger value="library">
            <Disc3 className="size-3.5" />
            闲置曲库 ({library.length})
          </TabsTrigger>
          <TabsTrigger value="history">
            <History className="size-3.5" />
            点歌历史 ({history.length})
          </TabsTrigger>
          <TabsTrigger value="rules">
            <Settings2 className="size-3.5" />
            规则与 OBS 预览
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="queue"
          className="pt-2"
        >
          <MusicPlayerAndQueueTab
            waitingList={waitingList}
            currentPlaying={currentWaiting}
            isPlayingOrderMusic={isPlayingOrderMusic}
            libraryCount={library.length}
            isPlaying={isPlaying}
            rulesEnabled={draft.enabled}
            defaultPlatform={draft.platform}
            cooldowns={cooldownList}
            onClearCooldown={(key) => setCooldowns((prev) => prev.filter((c) => c.userKey !== key))}
            onClearAllCooldowns={() => setCooldowns([])}
            onSearchOnline={handleSearchOnline}
            onEnqueueSong={enqueueSong}
            onPlayWaitingNow={playWaitingNow}
            onSkipNext={playNext}
            onBlockCurrentAndSkip={() => void handleBlockCurrentAndSkip()}
            onCancelWaiting={(item) => {
              setWaitingList((prev) => prev.filter((w) => w.requestId !== item.requestId))
              appendHistory(item, 'cancelled')
              toast.info(`已移出《${item.music.name}》`)
            }}
            onClearWaiting={() => {
              setWaitingList([])
              toast.success('待播队列已清空')
            }}
            onPinWaiting={handlePinWaiting}
            onMoveWaiting={handleMoveWaiting}
            onReorderWaiting={handleReorderWaiting}
            onBlockSongKeyword={(item) => void handleBlockSongKeyword(item)}
            onBlockUser={(item) => void handleBlockUser(item)}
            onPreviewSong={(song) => playLibrarySong(song)}
            onStartLibraryPlayback={() => {
              if (library[0]) playLibrarySong(library[0])
            }}
          />
        </TabsContent>

        <TabsContent
          value="library"
          className="pt-2"
        >
          <MusicLibraryTab
            library={library}
            isLoading={libraryQuery.isLoading}
            defaultPlatform={draft.platform}
            onSearchOnline={handleSearchOnline}
            onAddSongs={handleAddSongsToLibrary}
            onDeleteSong={handleDeleteSong}
            onClearLibrary={handleClearLibrary}
            onSyncMySongList={handleSyncMySongList}
            onFetchNeteasePlaylist={handleFetchNeteasePlaylist}
            onPlaySong={playLibrarySong}
            onEnqueueSong={(song) => enqueueSong(song, false)}
          />
        </TabsContent>

        <TabsContent
          value="history"
          className="pt-2"
        >
          <MusicHistoryTab
            history={history}
            onRequeue={(item) => enqueueSong(item.music, false)}
            onClearHistory={() => {
              setHistory([])
              toast.success('点歌历史已清空')
            }}
          />
        </TabsContent>

        <TabsContent
          value="rules"
          className="pt-2"
        >
          <MusicRulesTab
            draft={draft}
            isDirty={isDirty}
            isSaving={isSaving}
            obsStyle={obsStyle}
            obsUrl={obsUrl}
            previewWaiting={waitingList}
            onObsStyleChange={setObsStyle}
            onUpdateDraft={updateDraft}
            onSave={saveDraft}
            onReset={resetDraft}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
