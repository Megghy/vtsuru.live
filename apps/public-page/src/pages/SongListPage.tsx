import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation } from '@tanstack/react-router'
import { unwrapOk } from '@vtsuru/api'
import { SongRequestStatus } from '@vtsuru/api/generated'
import { getApiUserConfigGetUser } from '@vtsuru/api/generated/config'
import {
  Badge,
  Button,
  Checkbox,
  cn,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  Input,
  Label,
  parseSongListAppearance,
  resolveSongListTemplate,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SongListAppearanceHeader,
  songListConfigName,
  songListTemplates,
  Spin,
  StatMetric,
  SurfaceCard,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import {
  ArrowUp,
  Copy,
  Disc3,
  Heart,
  ListMusic,
  Music,
  Radio,
  Search,
  Sparkles,
  Undo2,
  Volume2,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import {
  addSongRequestFromWeb,
  cancelSongRequestFromWeb,
  prioritySongRequestFromWeb,
} from '../api/public-mutations'
import {
  fetchViewerPoints,
  resolveFileUrl,
  songListQueryOptions,
  songRequestStateQueryOptions,
} from '../api/public-queries'
import type { PublicSongItem, PublicSongRequestItem, PublicSongRequestState } from '../api/types'
import { usePublicPage } from '../context/public-page-context'
import { useViewerAuth } from '../context/viewer-auth'
import { CardSongList } from './song-list/CardSongList'
import { CompactSongList } from './song-list/CompactSongList'
import { GallerySongList } from './song-list/GallerySongList'
import { ImmersiveSongList } from './song-list/ImmersiveSongList'
import { SongFloatingPlayer } from './song-list/SongFloatingPlayer'
import { SongListCard, type SongListActionProps } from './song-list/SongListCard'
import { previewAudioUrl } from './song-list/songPreview'
import { SongRandomDraw } from './song-list/SongRandomDraw'
import type { SongFacetProps, SongStatus } from './song-list/SongTemplateDetails'
import { TraditionalSongList } from './song-list/TraditionalSongList'
import { useSongFavorites } from './song-list/useSongFavorites'

const PINYIN_BOUNDARIES: ReadonlyArray<readonly [string, string]> = [
  ['A', '阿'],
  ['B', '芭'],
  ['C', '擦'],
  ['D', '搭'],
  ['E', '蛾'],
  ['F', '发'],
  ['G', '噶'],
  ['H', '哈'],
  ['J', '击'],
  ['K', '喀'],
  ['L', '垃'],
  ['M', '妈'],
  ['N', '拿'],
  ['O', '哦'],
  ['P', '啪'],
  ['Q', '期'],
  ['R', '然'],
  ['S', '撒'],
  ['T', '塌'],
  ['W', '挖'],
  ['X', '昔'],
  ['Y', '压'],
  ['Z', '匝'],
]

const ZH_COLLATOR = new Intl.Collator('zh-CN')
const ALPHABET_LETTERS = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
  'M',
  'N',
  'O',
  'P',
  'Q',
  'R',
  'S',
  'T',
  'U',
  'V',
  'W',
  'X',
  'Y',
  'Z',
  '#',
] as const

function getSongInitial(name: string): string {
  const first = name.trim().charAt(0)
  if (!first) return '#'
  if (/[A-Za-z]/.test(first)) return first.toUpperCase()
  if (/[\u4e00-\u9fff]/.test(first)) {
    for (let i = PINYIN_BOUNDARIES.length - 1; i >= 0; i -= 1) {
      const boundary = PINYIN_BOUNDARIES[i]
      if (boundary && ZH_COLLATOR.compare(first, boundary[1]) >= 0) {
        return boundary[0]
      }
    }
  }
  return '#'
}

function readCooldownMs(ownerId: number): number {
  if (typeof window === 'undefined') return 0
  try {
    const raw = window.localStorage.getItem(`SongList.Cooldown.${ownerId}`)
    const parsed = raw ? Number(raw) : 0
    return Number.isFinite(parsed) ? parsed : 0
  } catch {
    return 0
  }
}

function writeCooldownMs(ownerId: number, nextMs: number): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(`SongList.Cooldown.${ownerId}`, String(nextMs))
  } catch {
    // ignore storage quota errors
  }
}

function SongListPage() {
  const location = useLocation()
  const queryClient = useQueryClient()
  const { userInfo, isDemoFallback, searchParams } = usePublicPage()
  const { viewer, isAuthed, isSiteLoggedIn, openAuthDialog } = useViewerAuth()
  const templateId = resolveSongListTemplate(
    searchParams.songTemplate ?? userInfo.extra?.templateTypes?.songlist,
  )
  const template = songListTemplates[templateId]
  const config = useQuery({
    queryKey: ['public-page', 'song-list-appearance', userInfo.id],
    enabled: !isDemoFallback,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const response = await getApiUserConfigGetUser(
        { id: userInfo.id, name: songListConfigName },
        { signal },
      )
      return parseSongListAppearance(response.code === 404 ? null : unwrapOk(response))
    },
  })
  const appearance = config.data ?? parseSongListAppearance(null)

  const songsQuery = useQuery(songListQueryOptions(userInfo.id, isDemoFallback))
  const reqQuery = useQuery(songRequestStateQueryOptions(userInfo.id, isDemoFallback))
  const pointsQuery = useQuery({
    queryKey: ['public-page', 'viewer-points', userInfo.id, isAuthed, isDemoFallback],
    queryFn: ({ signal }) => fetchViewerPoints(userInfo.id, isDemoFallback, signal),
    enabled: isAuthed && userInfo.id > 0,
  })

  const [keyword, setKeyword] = useState('')
  const [selectedLang, setSelectedLang] = useState('all')
  const [selectedArtist, setSelectedArtist] = useState<string | null>(null)
  const [selectedTag, setSelectedTag] = useState('all')
  const [selectedProficiency, setSelectedProficiency] = useState('all')
  const [selectedInitial, setSelectedInitial] = useState('all')
  const [onlyFavorites, setOnlyFavorites] = useState(false)
  const [onlyPlayable, setOnlyPlayable] = useState(false)
  const [preview, setPreview] = useState<{ song: PublicSongItem; url: string } | null>(null)
  const [previewMinimized, setPreviewMinimized] = useState(false)
  const favorites = useSongFavorites(userInfo.id)
  const [specialFilter, setSpecialFilter] = useState<'all' | 'sc' | 'guard'>('all')
  const [queueOpen, setQueueOpen] = useState(() => location.pathname.endsWith('/live-request'))
  const [pendingSong, setPendingSong] = useState<PublicSongItem | null>(null)
  const [usePriority, setUsePriority] = useState(false)
  const [nextCooldownAt, setNextCooldownAt] = useState(() => readCooldownMs(userInfo.id))
  const [nowMs, setNowMs] = useState(() => Date.now())

  const songs = songsQuery.data ?? []
  const reqState = reqQuery.data
  const setting = reqState?.setting ?? null
  const orderPrefix = setting?.orderPrefix || '点歌'
  const queueSongs = reqState?.songs ?? []
  const currentSong = queueSongs[0]

  const cooldownRemainingSec = Math.max(0, Math.ceil((nextCooldownAt - nowMs) / 1000))

  useEffect(() => {
    if (cooldownRemainingSec <= 0) return
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldownRemainingSec])

  const languages = [...new Set(songs.flatMap((s) => s.language ?? []).filter(Boolean))]
  const tags = [...new Set(songs.flatMap((s) => s.tags ?? []).filter(Boolean))]
  const proficiencies = [
    ...new Set(songs.map((s) => s.proficiency?.trim()).filter((p): p is string => Boolean(p))),
  ]

  const availableInitials = new Set(songs.map((s) => getSongInitial(s.name)))
  const kw = keyword.trim().toLowerCase()

  const filteredSongs = songs.filter((song) => {
    if (selectedArtist && !song.author.includes(selectedArtist)) return false
    if (onlyFavorites && !favorites.keys.has(song.key)) return false
    if (onlyPlayable && !previewAudioUrl(song)) return false
    if (kw) {
      const haystack = [
        song.name,
        song.translateName ?? '',
        ...(song.aliases ?? []),
        ...song.author,
        ...song.tags,
        ...(song.language ?? []),
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(kw)) return false
    }
    if (selectedLang !== 'all' && !(song.language ?? []).includes(selectedLang)) return false
    if (selectedTag !== 'all' && !song.tags.includes(selectedTag)) return false
    if (selectedProficiency !== 'all' && song.proficiency?.trim() !== selectedProficiency) {
      return false
    }
    if (selectedInitial !== 'all' && getSongInitial(song.name) !== selectedInitial) return false
    if (specialFilter === 'sc' && !song.options?.scMinPrice) return false
    if (
      specialFilter === 'guard' &&
      !(song.options?.needJianzhang || song.options?.needTidu || song.options?.needZongdu)
    ) {
      return false
    }
    return true
  })

  const firstFilteredSong = filteredSongs[0]
  const hasActiveFilter =
    kw.length > 0 ||
    selectedArtist !== null ||
    selectedLang !== 'all' ||
    selectedTag !== 'all' ||
    selectedProficiency !== 'all' ||
    selectedInitial !== 'all' ||
    onlyFavorites ||
    onlyPlayable ||
    specialFilter !== 'all'

  const resetFilters = () => {
    setKeyword('')
    setSelectedLang('all')
    setSelectedArtist(null)
    setSelectedTag('all')
    setSelectedProficiency('all')
    setSelectedInitial('all')
    setOnlyFavorites(false)
    setOnlyPlayable(false)
    setSpecialFilter('all')
  }

  const basePointCost = setting?.enablePointRequest ? Math.max(0, setting.pointRequestCost ?? 0) : 0
  const priorityPointCost = setting?.allowPointPriority
    ? Math.max(0, setting.pointPriorityCost ?? 0)
    : 0
  const totalPointCost = basePointCost + (usePriority ? priorityPointCost : 0)

  const addMutation = useMutation({
    mutationFn: ({ song, priority }: { song: PublicSongItem; priority: boolean }) =>
      addSongRequestFromWeb({
        targetId: userInfo.id,
        songKey: song.key,
        usePriority: priority,
        isDemo: isDemoFallback,
      }),
    onSuccess: (_res, vars) => {
      const costSec =
        setting?.enableWebCooldown && (setting.webCooldownSecond ?? 0) > 0
          ? setting.webCooldownSecond!
          : 30
      const until = Date.now() + costSec * 1000
      setNextCooldownAt(until)
      setNowMs(Date.now())
      writeCooldownMs(userInfo.id, until)

      if (isDemoFallback) {
        const nextEntry: PublicSongRequestItem = {
          id: Date.now(),
          songName: vars.song.name,
          song: vars.song,
          status: 0,
          createAt: Date.now(),
          requestBy: viewer?.name ?? '网页点歌观众',
          user: viewer ? { uid: viewer.userId, name: viewer.name } : undefined,
          priorityLevel: vars.priority ? 1 : 0,
          pointCost: totalPointCost,
        }
        queryClient.setQueryData<PublicSongRequestState>(
          ['public-page', 'song-request', userInfo.id, isDemoFallback],
          (prev) => ({
            setting: prev?.setting ?? setting,
            songs: vars.priority
              ? [
                  ...(prev?.songs.filter((s) => s.status === 1) ?? []),
                  nextEntry,
                  ...(prev?.songs.filter((s) => s.status !== 1) ?? []),
                ]
              : [...(prev?.songs ?? []), nextEntry],
          }),
        )
      } else {
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'song-request'] })
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'viewer-points'] })
      }
      toast.success(
        vars.priority ? `已点歌《${vars.song.name}》并积分插队` : `已点歌《${vars.song.name}》`,
      )
      setPendingSong(null)
      setUsePriority(false)
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '点歌失败')
    },
  })

  const priorityMutation = useMutation({
    mutationFn: (requestId: number) =>
      prioritySongRequestFromWeb({
        targetId: userInfo.id,
        requestId,
        isDemo: isDemoFallback,
      }),
    onSuccess: (_res, requestId) => {
      if (isDemoFallback) {
        queryClient.setQueryData<PublicSongRequestState>(
          ['public-page', 'song-request', userInfo.id, isDemoFallback],
          (prev) => {
            if (!prev) return prev
            const target = prev.songs.find((s) => s.id === requestId)
            if (!target) return prev
            const updated = { ...target, priorityLevel: 1 }
            const singing = prev.songs.filter((s) => s.status === 1 && s.id !== requestId)
            const rest = prev.songs.filter((s) => s.status !== 1 && s.id !== requestId)
            return { ...prev, songs: [...singing, updated, ...rest] }
          },
        )
      } else {
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'song-request'] })
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'viewer-points'] })
      }
      toast.success('已使用积分插队提升顺位')
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '插队失败')
    },
  })

  const cancelMutation = useMutation({
    mutationFn: (requestId: number) =>
      cancelSongRequestFromWeb({
        targetId: userInfo.id,
        requestId,
        isDemo: isDemoFallback,
      }),
    onSuccess: (res, requestId) => {
      if (isDemoFallback) {
        queryClient.setQueryData<PublicSongRequestState>(
          ['public-page', 'song-request', userInfo.id, isDemoFallback],
          (prev) =>
            prev ? { ...prev, songs: prev.songs.filter((s) => s.id !== requestId) } : prev,
        )
      } else {
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'song-request'] })
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'viewer-points'] })
      }
      toast.success(
        res.pointRefunded && res.refundedAmount > 0
          ? `已撤回点歌，退还 ${res.refundedAmount} 积分`
          : '已撤回点歌',
      )
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '撤回失败')
    },
  })

  const copyCommand = async (song: PublicSongItem, notice?: string) => {
    const cmd = `${orderPrefix} ${song.name}`.trim()
    try {
      await navigator.clipboard.writeText(cmd)
      toast.info(notice ? `${notice}（已复制：${cmd}）` : `已复制点歌指令：${cmd}`)
    } catch {
      toast.warning(notice || `请复制点歌指令：${cmd}`)
    }
  }

  const handleRequestSong = (song: PublicSongItem) => {
    if (song.isDisabled) {
      toast.warning('主播暂未开放此曲目点歌')
      return
    }
    if ((song.options?.scMinPrice ?? 0) > 0) {
      void copyCommand(song, `此曲目需在直播间发送至少 ¥${song.options?.scMinPrice} 的 SC 醒目留言`)
      return
    }
    if ((song.options?.fanMedalMinLevel ?? 0) > 0) {
      void copyCommand(
        song,
        `此曲目需佩戴 ≥ ${song.options?.fanMedalMinLevel} 级粉丝牌发送弹幕点播`,
      )
      return
    }
    if (!setting?.allowFromWeb) {
      void copyCommand(song, '主播未开启网页点歌，请前往直播间发送弹幕')
      return
    }
    const needGuard = Boolean(
      song.options?.needJianzhang || song.options?.needTidu || song.options?.needZongdu,
    )
    if (needGuard && !isAuthed) {
      toast.warning('该曲目包含大航海要求，请先完成观众身份认证')
      openAuthDialog()
      return
    }
    if (!setting.allowAnonymousFromWeb && !isAuthed && !isSiteLoggedIn) {
      toast.warning('主播已关闭匿名网页点歌，请先认证观众身份')
      openAuthDialog()
      return
    }
    if (cooldownRemainingSec > 0 && !isSiteLoggedIn) {
      toast.warning(`网页点歌冷却中，请 ${cooldownRemainingSec} 秒后再试`)
      return
    }

    setUsePriority(false)
    setPendingSong(song)
  }

  const getActions = (song: PublicSongItem): SongListActionProps => ({
    orderPrefix,
    allowWebRequest: Boolean(setting?.allowFromWeb),
    favorite: favorites.keys.has(song.key),
    favoriteDisabled: favorites.loading || favorites.savingKey === song.key,
    favoriteUnavailable: favorites.unavailable,
    onFavorite: () => favorites.toggle(song.key),
    onPreview: (url) => {
      setPreviewMinimized(false)
      setPreview({ song, url })
    },
    onRequest: () => handleRequestSong(song),
  })
  const songStatuses = new Map<string, SongStatus>()
  for (const entry of queueSongs) {
    if (!entry.song?.key) continue
    if (entry.status === SongRequestStatus.Singing) songStatuses.set(entry.song.key, '演唱中')
    else if (entry.status === SongRequestStatus.Waiting && !songStatuses.has(entry.song.key))
      songStatuses.set(entry.song.key, '排队中')
  }

  const facetProps: SongFacetProps = {
    facets: { language: selectedLang, tag: selectedTag },
    onFacet: (facet, value) => {
      if (facet === 'language') setSelectedLang(value === selectedLang ? 'all' : value)
      else setSelectedTag(value === selectedTag ? 'all' : value)
    },
  }
  const songFilterKey = JSON.stringify([
    userInfo.id,
    kw,
    selectedArtist,
    selectedLang,
    selectedTag,
    selectedProficiency,
    selectedInitial,
    onlyFavorites,
    onlyPlayable,
    specialFilter,
  ])

  return (
    <div
      className="flex min-w-0 flex-col gap-4"
      data-song-template={templateId}
    >
      <SongListAppearanceHeader
        appearance={appearance}
        backgroundUrl={resolveFileUrl(appearance.backgroundFile[0]?.path)}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                setting?.allowFromWeb || setting?.enableOnStreaming ? 'default' : 'secondary'
              }
              className="gap-1"
            >
              <Radio className="size-3" />
              <span>
                {setting?.allowFromWeb
                  ? '网页点歌开放'
                  : setting?.enableOnStreaming
                    ? '弹幕点歌开放'
                    : '仅展示歌单'}
              </span>
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setQueueOpen(true)}
              className="gap-1.5"
            >
              <ListMusic className="size-3.5" />
              <span>待唱队列 ({queueSongs.length})</span>
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <StatMetric
          label="收录曲目"
          value={songs.length}
          icon={<Music className="size-3.5" />}
        />
        <StatMetric
          label="当前筛选"
          value={filteredSongs.length}
          icon={<Search className="size-3.5" />}
        />
        <StatMetric
          label="待唱队列"
          value={queueSongs.length}
          hint={currentSong ? `队首：${currentSong.songName}` : `指令前缀：${orderPrefix}`}
          icon={<Disc3 className="size-3.5" />}
        />
      </div>

      {currentSong && (
        <SurfaceCard className="flex flex-wrap items-center justify-between gap-2 bg-primary/8">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <Disc3 className="size-4 shrink-0 text-primary" />
            <span className="font-semibold text-primary">当前队列队首</span>
            <span className="truncate font-semibold text-foreground">{currentSong.songName}</span>
            {currentSong.requestBy && (
              <span className="shrink-0 text-muted-foreground">· {currentSong.requestBy}</span>
            )}
          </div>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setQueueOpen(true)}
            className="tabular-nums"
          >
            查看全部 {queueSongs.length} 首
          </Button>
        </SurfaceCard>
      )}

      <SurfaceCard className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-52">
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索歌名、译名、别名、歌手或标签..."
              aria-label="搜索歌单"
            />
          </div>
          <Tabs
            value={specialFilter}
            onValueChange={(v) => setSpecialFilter(v as 'all' | 'sc' | 'guard')}
          >
            <TabsList>
              <TabsTrigger value="all">全部条件</TabsTrigger>
              <TabsTrigger value="sc">SC 曲目</TabsTrigger>
              <TabsTrigger value="guard">舰长专属</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button
            variant={onlyFavorites ? 'secondary' : 'outline'}
            aria-pressed={onlyFavorites}
            disabled={favorites.loading || favorites.unavailable}
            onClick={() => setOnlyFavorites(!onlyFavorites)}
          >
            <Heart className={cn(onlyFavorites && 'fill-current')} />
            我的收藏
          </Button>
          <Button
            variant={onlyPlayable ? 'secondary' : 'outline'}
            aria-pressed={onlyPlayable}
            onClick={() => setOnlyPlayable(!onlyPlayable)}
          >
            <Volume2 />
            可试听
          </Button>
          <SongRandomDraw
            songs={filteredSongs}
            orderPrefix={orderPrefix}
            allowWebRequest={Boolean(setting?.allowFromWeb)}
            onRequest={handleRequestSong}
          />
          {hasActiveFilter && (
            <Button
              variant="ghost"
              size="sm"
              onClick={resetFilters}
            >
              <X className="size-3.5" />
              <span>重置</span>
            </Button>
          )}
        </div>

        {languages.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">语言：</span>
            <Button
              variant={selectedLang === 'all' ? 'default' : 'outline'}
              size="xs"
              onClick={() => setSelectedLang('all')}
            >
              全部
            </Button>
            {languages.map((lang) => (
              <Button
                key={lang}
                variant={selectedLang === lang ? 'default' : 'outline'}
                size="xs"
                onClick={() => setSelectedLang(lang)}
              >
                {lang}
              </Button>
            ))}
          </div>
        )}

        {proficiencies.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">熟练度：</span>
            <Button
              variant={selectedProficiency === 'all' ? 'default' : 'outline'}
              size="xs"
              onClick={() => setSelectedProficiency('all')}
            >
              全部
            </Button>
            {proficiencies.map((prof) => (
              <Button
                key={prof}
                variant={selectedProficiency === prof ? 'default' : 'outline'}
                size="xs"
                onClick={() => setSelectedProficiency(prof)}
              >
                {prof}
              </Button>
            ))}
          </div>
        )}

        {tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">风格：</span>
            <Button
              variant={selectedTag === 'all' ? 'default' : 'outline'}
              size="xs"
              onClick={() => setSelectedTag('all')}
            >
              全部
            </Button>
            {tags.map((tag) => (
              <Button
                key={tag}
                variant={selectedTag === tag ? 'default' : 'outline'}
                size="xs"
                onClick={() => setSelectedTag(tag)}
              >
                {tag}
              </Button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1 pt-1">
          <Button
            variant={selectedInitial === 'all' ? 'default' : 'ghost'}
            size="xs"
            onClick={() => setSelectedInitial('all')}
          >
            全部
          </Button>
          {ALPHABET_LETTERS.map((letter) => {
            const hasSongs = availableInitials.has(letter)
            return (
              <Button
                key={letter}
                variant={selectedInitial === letter ? 'default' : 'ghost'}
                size="xs"
                disabled={!hasSongs}
                onClick={() => setSelectedInitial(letter)}
                className="min-w-6 px-1.5 tabular-nums"
              >
                {letter}
              </Button>
            )
          })}
        </div>
      </SurfaceCard>

      {selectedArtist && (
        <Button
          variant="outline"
          aria-label={`清除歌手筛选：${selectedArtist}`}
          onClick={() => setSelectedArtist(null)}
        >
          {selectedArtist}
          <X />
        </Button>
      )}

      {songsQuery.isLoading ? (
        <div className="flex-center py-12">
          <Spin label="加载歌单..." />
        </div>
      ) : !firstFilteredSong ? (
        <Empty
          icon={<Music className="size-5" />}
          title="没有匹配的曲目"
          description={
            hasActiveFilter ? '尝试调整搜索关键词或清空筛选条件。' : '主播尚未添加公开歌单曲目。'
          }
          action={
            hasActiveFilter ? (
              <Button
                variant="outline"
                onClick={resetFilters}
              >
                清空筛选
              </Button>
            ) : undefined
          }
        />
      ) : templateId === 'traditional' ? (
        <TraditionalSongList
          songs={filteredSongs}
          fixedHeight={appearance.fixedHeight}
          getActions={getActions}
          getStatus={(song) => songStatuses.get(song.key)}
          selectedArtist={selectedArtist}
          onArtist={(artist) => setSelectedArtist(artist === selectedArtist ? null : artist)}
        />
      ) : templateId === 'immersive' ? (
        <ImmersiveSongList
          songs={filteredSongs}
          firstSong={firstFilteredSong}
          getActions={getActions}
          getStatus={(song) => songStatuses.get(song.key)}
          {...facetProps}
        />
      ) : templateId === 'card' ? (
        <CardSongList
          key={songFilterKey}
          songs={filteredSongs}
          fixedHeight={appearance.fixedHeight}
          getActions={getActions}
          getStatus={(song) => songStatuses.get(song.key)}
          nowMs={nowMs}
          {...facetProps}
        />
      ) : templateId === 'compact' ? (
        <CompactSongList
          key={songFilterKey}
          songs={filteredSongs}
          fixedHeight={appearance.fixedHeight}
          getActions={getActions}
          getStatus={(song) => songStatuses.get(song.key)}
          {...facetProps}
        />
      ) : templateId === 'gallery' ? (
        <GallerySongList
          key={songFilterKey}
          songs={filteredSongs}
          fixedHeight={appearance.fixedHeight}
          getActions={getActions}
          getStatus={(song) => songStatuses.get(song.key)}
          {...facetProps}
        />
      ) : (
        <div
          className={cn(
            template.grid,
            appearance.fixedHeight && 'max-h-[min(68dvh,44rem)] overflow-y-auto scrollbar-thin',
          )}
        >
          {filteredSongs.map((song) => (
            <SongListCard
              key={song.key}
              song={song}
              template={template}
              {...getActions(song)}
            />
          ))}
        </div>
      )}

      {/* 网页点歌确认弹窗 */}
      <Dialog
        open={pendingSong !== null}
        onOpenChange={(open) => !open && setPendingSong(null)}
      >
        <DialogContent className="sm:max-w-md">
          {pendingSong && (
            <>
              <DialogHeader>
                <DialogTitle>确认在线点歌</DialogTitle>
                <DialogDescription>
                  即将点播曲目《{pendingSong.name}》
                  {pendingSong.author.length > 0 ? ` · ${pendingSong.author.join(' / ')}` : ''}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-xs">
                {(basePointCost > 0 || setting?.allowPointPriority) && (
                  <>
                    <div className="flex-between rounded-[var(--radius)] border border-border bg-muted/40 px-3 py-2">
                      <span className="text-muted-foreground">基础点歌消耗</span>
                      <span className="font-mono font-semibold text-foreground tabular-nums">
                        {basePointCost > 0 ? `${basePointCost} 积分` : '免费'}
                      </span>
                    </div>

                    {setting?.allowPointPriority && (
                      <div className="flex-between rounded-[var(--radius)] border border-border px-3 py-2">
                        <div className="flex items-center gap-2">
                          <Checkbox
                            id="song-priority-check"
                            checked={usePriority}
                            onCheckedChange={(v) => setUsePriority(Boolean(v))}
                          />
                          <Label
                            htmlFor="song-priority-check"
                            className="cursor-pointer text-xs font-normal"
                          >
                            使用积分插队（排在普通队伍前）
                          </Label>
                        </div>
                        <span className="font-mono font-semibold text-primary tabular-nums">
                          +{priorityPointCost} 积分
                        </span>
                      </div>
                    )}

                    <div className="flex-between border-t border-border pt-2">
                      <span className="text-muted-foreground">
                        合计消耗：
                        <strong className="font-mono text-foreground tabular-nums">
                          {totalPointCost} 积分
                        </strong>
                      </span>
                      {isAuthed ? (
                        <span className="text-muted-foreground">
                          当前余额：
                          <strong className="font-mono text-foreground tabular-nums">
                            {pointsQuery.data ?? '...'}
                          </strong>
                        </span>
                      ) : (
                        <Button
                          variant="link"
                          size="xs"
                          onClick={openAuthDialog}
                          className="px-0"
                        >
                          需先认证 B站账号
                        </Button>
                      )}
                    </div>
                  </>
                )}

                {cooldownRemainingSec > 0 && !isSiteLoggedIn && (
                  <div className="rounded-[var(--radius)] border border-border bg-muted/40 px-3 py-2 text-muted-foreground">
                    距离下次点歌冷却还有 {cooldownRemainingSec} 秒
                  </div>
                )}
              </div>

              <DialogFooter className="flex-wrap gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void copyCommand(pendingSong)}
                  className="mr-auto gap-1.5 text-muted-foreground"
                >
                  <Copy className="size-3.5" />
                  <span>复制弹幕</span>
                </Button>
                <Button
                  variant="outline"
                  disabled={addMutation.isPending}
                  onClick={() => setPendingSong(null)}
                >
                  取消
                </Button>
                <Button
                  disabled={
                    addMutation.isPending ||
                    (totalPointCost > 0 && !isAuthed) ||
                    (cooldownRemainingSec > 0 && !isSiteLoggedIn)
                  }
                  onClick={() => addMutation.mutate({ song: pendingSong, priority: usePriority })}
                >
                  <Sparkles className="size-3.5" />
                  <span>
                    {addMutation.isPending
                      ? '提交中...'
                      : totalPointCost > 0
                        ? `确认消耗 ${totalPointCost} 积分点歌`
                        : '确认点歌'}
                  </span>
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* 待唱队列侧栏抽屉 */}
      {preview && (
        <SongFloatingPlayer
          key={preview.song.key}
          song={preview.song}
          url={preview.url}
          minimized={previewMinimized}
          onMinimize={() => setPreviewMinimized(!previewMinimized)}
          onClose={() => setPreview(null)}
        />
      )}

      <Sheet
        open={queueOpen}
        onOpenChange={setQueueOpen}
      >
        <SheetContent
          side="right"
          className="flex w-88 max-w-[92vw] flex-col p-0"
        >
          <SheetHeader className="border-b border-border px-4 py-3 text-left">
            <SheetTitle className="flex items-center gap-2 text-sm">
              <ListMusic className="size-4 text-primary" />
              <span>当前点歌队列 ({queueSongs.length})</span>
            </SheetTitle>
            <SheetDescription>
              查看当前正在演唱与待唱曲目，支持对本人点歌执行插队或撤回。
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-2.5 overflow-y-auto p-4 scrollbar-thin">
            {queueSongs.length === 0 ? (
              <Empty
                icon={<Disc3 className="size-5" />}
                title="当前队列空闲"
                description="快来点播第一首喜欢的曲目吧。"
              />
            ) : (
              queueSongs.map((item, idx) => {
                const isSinging = idx === 0 || item.status === 1
                const isMine = Boolean(viewer && item.user?.uid && item.user.uid === viewer.userId)
                return (
                  <SurfaceCard
                    key={item.id}
                    padding="sm"
                    className={`space-y-2 ${isSinging ? 'border-primary/50 bg-primary/8' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant={isSinging ? 'default' : 'secondary'}
                            className="tabular-nums"
                          >
                            {isSinging ? '演唱中' : `#${idx + 1}`}
                          </Badge>
                          {(item.priorityLevel ?? 0) > 0 && <Badge variant="outline">插队</Badge>}
                          <span className="truncate text-xs font-semibold text-foreground">
                            {item.songName}
                          </span>
                        </div>
                        {item.requestBy && (
                          <div className="mt-1 text-[11px] text-muted-foreground">
                            点歌人：{item.requestBy}
                          </div>
                        )}
                      </div>
                    </div>

                    {isMine && !isSinging && (
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-2">
                        {setting?.allowPointPriority && (item.priorityLevel ?? 0) <= 0 && (
                          <Button
                            variant="outline"
                            size="xs"
                            disabled={priorityMutation.isPending}
                            onClick={() => priorityMutation.mutate(item.id)}
                          >
                            <ArrowUp className="size-3" />
                            <span>积分插队 ({priorityPointCost})</span>
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="xs"
                          disabled={cancelMutation.isPending}
                          onClick={() => cancelMutation.mutate(item.id)}
                          className="border-destructive/40 text-destructive hover:bg-destructive/10"
                        >
                          <Undo2 className="size-3" />
                          <span>撤回点歌</span>
                        </Button>
                      </div>
                    )}
                  </SurfaceCard>
                )
              })
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}

export default SongListPage
