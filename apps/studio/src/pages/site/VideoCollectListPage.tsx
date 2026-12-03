import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from '@tanstack/react-router'
import { unwrapOk } from '@vtsuru/api'
import {
  VideoStatus,
  type ReponseVideoCollectVideo,
  type ResponseVideoCollectDetail,
} from '@vtsuru/api/generated'
import {
  getApiVideoCollectGet,
  postApiVideoCollectSetWatched,
} from '@vtsuru/api/generated/video-collect'
import { attachObsStoreSession, createObsStoreScope } from '@vtsuru/obs-controls/session'
import { getVideoCollectLifecycleState } from '@vtsuru/shared'
import {
  Button,
  Empty,
  Input,
  Popconfirm,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  SurfaceCard,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import {
  Eye,
  EyeOff,
  LayoutGrid,
  PlayCircle,
  Radio,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { withAsParam } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { PublicSiteHeader } from '../../layout/PublicSiteHeader'
import { BiliVideoPreviewDialog } from '../manage/video-collect/BiliVideoPreviewDialog'
import { demoSetWatched, getDemoDetail, isDemoTableId } from '../manage/video-collect/demoStore'
import { buildBiliVideoUrl } from '../manage/video-collect/utils'
import { VideoCollectDrawStage } from '../manage/video-collect/VideoCollectDrawStage'
import { VideoCollectListHeader } from '../manage/video-collect/VideoCollectListHeader'
import { VideoCollectResultCard } from '../manage/video-collect/VideoCollectResultCard'
import { VideoCollectSequenceStage } from '../manage/video-collect/VideoCollectSequenceStage'

type ViewMode = 'list' | 'draw' | 'sequence' | 'flip'
type WatchFilter = 'all' | 'unwatched' | 'watched'
type SortOption = 'default' | 'duration-asc' | 'duration-desc' | 'senders-desc'

function readLocalWatched(key: string): string[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : []
  } catch {
    localStorage.removeItem(key)
    return []
  }
}

function writeLocalWatched(key: string, ids: string[]): void {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(key, JSON.stringify(ids))
}

function shuffleList<T>(items: T[]): T[] {
  const deck = [...items]
  for (let i = deck.length - 1; i > 0; i--) {
    const target = Math.floor(Math.random() * (i + 1))
    const a = deck[i]
    const b = deck[target]
    if (a !== undefined && b !== undefined) {
      deck[i] = b
      deck[target] = a
    }
  }
  return deck
}

export default function VideoCollectListPage() {
  const params = useParams({ strict: false }) as { id?: string }
  const id = params.id ?? ''
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { account, isDemoMode } = useAccount()

  const useDemoData = isDemoMode || isDemoTableId(id)
  const accountId = account?.id

  const [demoRevision, setDemoRevision] = useState(0)
  const [mode, setMode] = useState<ViewMode>('list')
  const [searchQuery, setSearchQuery] = useState('')
  const [partitionFilter, setPartitionFilter] = useState('all')
  const [watchFilter, setWatchFilter] = useState<WatchFilter>('all')
  const [sortBy, setSortBy] = useState<SortOption>('default')

  const [watchedOverride, setWatchedOverride] = useState<{
    key: string
    ids: string[]
  } | null>(null)
  const [revealedIds, setRevealedIds] = useState<string[]>([])
  const [sequenceIndex, setSequenceIndex] = useState(0)
  const [shuffledBvids, setShuffledBvids] = useState<string[] | null>(null)

  const [drawnIds, setDrawnIds] = useState<string[]>([])
  const [drawnHistory, setDrawnHistory] = useState<ReponseVideoCollectVideo[]>([])
  const [drawnVideo, setDrawnVideo] = useState<ReponseVideoCollectVideo>()
  const [drawPreview, setDrawPreview] = useState<ReponseVideoCollectVideo>()
  const [isDrawing, setIsDrawing] = useState(false)
  const drawRunIdRef = useRef(0)

  const [playerOpen, setPlayerOpen] = useState(false)
  const [playerItem, setPlayerItem] = useState<ReponseVideoCollectVideo | null>(null)
  const [autoSyncObs, setAutoSyncObs] = useState(false)

  const detailQuery = useQuery({
    queryKey: ['video-collect', 'list', id],
    queryFn: async ({ signal }) =>
      unwrapOk(await getApiVideoCollectGet({ id }, withAsParam({ signal }))),
    enabled: !useDemoData && Boolean(id),
    staleTime: 15_000,
    retry: false,
  })

  const videoDetail = useMemo(
    () => (useDemoData ? (void demoRevision, getDemoDetail(id)) : (detailQuery.data ?? null)),
    [useDemoData, demoRevision, id, detailQuery.data],
  )
  const isLoading = !useDemoData && detailQuery.isPending
  const loadError =
    !useDemoData && detailQuery.isError
      ? detailQuery.error instanceof Error
        ? detailQuery.error.message
        : '网络异常，加载失败'
      : null

  const table = videoDetail?.table
  const isOwner = Boolean(useDemoData || (accountId && table && accountId === table.owner.id))
  const isCollecting = table ? getVideoCollectLifecycleState(table) === 'active' : false

  const acceptedVideos = useMemo(
    () => (videoDetail?.videos ?? []).filter((v) => v.info.status === VideoStatus.Accepted),
    [videoDetail],
  )

  const storageKey = `video-collect-result:${table?.id ?? id}`

  const watchedIds = useMemo(() => {
    if (watchedOverride && watchedOverride.key === storageKey) {
      return watchedOverride.ids
    }
    const serverWatched = acceptedVideos
      .filter((v) => v.info.watched && v.info.bvid)
      .map((v) => v.info.bvid as string)
    if (isOwner) return serverWatched
    const localWatched = readLocalWatched(storageKey)
    return Array.from(new Set([...serverWatched, ...localWatched]))
  }, [watchedOverride, storageKey, acceptedVideos, isOwner])

  const shuffledVideos = useMemo(() => {
    if (!shuffledBvids) return acceptedVideos
    const byBvid = new Map(acceptedVideos.map((item) => [item.info.bvid ?? '', item]))
    const ordered: ReponseVideoCollectVideo[] = []
    for (const bvid of shuffledBvids) {
      const found = byBvid.get(bvid)
      if (found) ordered.push(found)
    }
    for (const item of acceptedVideos) {
      if (!shuffledBvids.includes(item.info.bvid ?? '')) {
        ordered.push(item)
      }
    }
    return ordered
  }, [acceptedVideos, shuffledBvids])

  const availablePartitions = useMemo(() => {
    const set = new Set<string>()
    for (const item of acceptedVideos) {
      if (item.video.partitionName) set.add(item.video.partitionName)
    }
    return [...set].toSorted((a, b) => a.localeCompare(b, 'zh-CN'))
  }, [acceptedVideos])

  const totalDuration = useMemo(
    () => acceptedVideos.reduce((sum, item) => sum + item.video.length, 0),
    [acceptedVideos],
  )
  const watchedVideos = useMemo(
    () => acceptedVideos.filter((item) => watchedIds.includes(item.info.bvid ?? '')),
    [acceptedVideos, watchedIds],
  )
  const watchedDuration = useMemo(
    () => watchedVideos.reduce((sum, item) => sum + item.video.length, 0),
    [watchedVideos],
  )
  const progressPercentage =
    totalDuration === 0 ? 0 : Math.round((watchedDuration / totalDuration) * 100)
  const isAllWatched = acceptedVideos.length > 0 && watchedVideos.length === acceptedVideos.length

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const list = acceptedVideos.filter((item) => {
      if (partitionFilter !== 'all' && item.video.partitionName !== partitionFilter) return false
      if (watchFilter === 'unwatched' && watchedIds.includes(item.info.bvid ?? '')) return false
      if (watchFilter === 'watched' && !watchedIds.includes(item.info.bvid ?? '')) return false
      if (!q) return true
      const senderMatch = item.info.senders.some(
        (s) =>
          (s.sender && s.sender.toLowerCase().includes(q)) ||
          (s.description && s.description.toLowerCase().includes(q)),
      )
      return (
        item.video.title.toLowerCase().includes(q) ||
        item.video.ownerName.toLowerCase().includes(q) ||
        (item.info.bvid ?? '').toLowerCase().includes(q) ||
        (item.video.partitionName ?? '').toLowerCase().includes(q) ||
        senderMatch
      )
    })

    return list.toSorted((a, b) => {
      if (sortBy === 'duration-asc') return a.video.length - b.video.length
      if (sortBy === 'duration-desc') return b.video.length - a.video.length
      if (sortBy === 'senders-desc') return b.info.senders.length - a.info.senders.length
      return 0
    })
  }, [acceptedVideos, searchQuery, partitionFilter, watchFilter, watchedIds, sortBy])

  const sequenceVideo = acceptedVideos[sequenceIndex]
  const drawDisplayVideo = drawnVideo ?? drawPreview

  const pushToObs = useCallback(
    (item: ReponseVideoCollectVideo, silent = false) => {
      if (!isOwner || !table || !item.info.bvid) return
      const index = Math.max(
        0,
        acceptedVideos.findIndex((v) => v.info.bvid === item.info.bvid),
      )
      const recommendation = item.info.senders[0]
      const scope = createObsStoreScope(
        String(table.owner.id),
        'video-collect',
        'default',
        useDemoData,
      )
      const { session, release } = attachObsStoreSession(scope)
      void session
        .pushPatch(
          {
            mode: 'watch',
            selectedTableId: table.id,
            currentIndex: index,
            currentBvid: item.info.bvid,
            useSampleData: false,
            currentVideo: {
              bvid: item.info.bvid,
              title: item.video.title,
              sender: recommendation?.sender ?? '',
              upName: item.video.ownerName,
              message: recommendation?.description ?? '',
              indexLabel: `${index + 1} / ${acceptedVideos.length}`,
            },
          },
          silent,
        )
        .finally(release)
    },
    [isOwner, table, acceptedVideos, useDemoData],
  )

  const persistWatchedChange = useCallback(
    async (bvids: string[], watched: boolean, nextIds: string[]) => {
      writeLocalWatched(storageKey, nextIds)
      if (!isOwner || !table || bvids.length === 0) return
      try {
        if (useDemoData) {
          demoSetWatched(table.id, bvids, watched)
          setDemoRevision((v) => v + 1)
        } else {
          unwrapOk(
            await postApiVideoCollectSetWatched({ id: table.id, bvids, watched }, withAsParam()),
          )
          queryClient.setQueryData<ResponseVideoCollectDetail>(
            ['video-collect', 'list', id],
            (prev) => {
              if (!prev) return prev
              return {
                ...prev,
                videos: prev.videos.map((v) =>
                  v.info.bvid && bvids.includes(v.info.bvid)
                    ? { ...v, info: { ...v.info, watched } }
                    : v,
                ),
              }
            },
          )
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : '同步已看状态到服务端失败')
      }
    },
    [storageKey, isOwner, table, useDemoData, id, queryClient],
  )

  const toggleWatched = useCallback(
    (bvid: string) => {
      if (!bvid) return
      const nextWatched = !watchedIds.includes(bvid)
      const nextIds = nextWatched
        ? [...watchedIds, bvid]
        : watchedIds.filter((item) => item !== bvid)
      setWatchedOverride({ key: storageKey, ids: nextIds })
      void persistWatchedChange([bvid], nextWatched, nextIds)
    },
    [watchedIds, storageKey, persistWatchedChange],
  )

  const markWatched = useCallback(
    (item: ReponseVideoCollectVideo) => {
      const bvid = item.info.bvid
      if (!bvid || watchedIds.includes(bvid)) return
      const nextIds = [...watchedIds, bvid]
      setWatchedOverride({ key: storageKey, ids: nextIds })
      void persistWatchedChange([bvid], true, nextIds)
    },
    [watchedIds, storageKey, persistWatchedChange],
  )

  const openVideo = useCallback(
    (item: ReponseVideoCollectVideo) => {
      markWatched(item)
      if (autoSyncObs) pushToObs(item, true)
      window.open(
        buildBiliVideoUrl(item.info.bvid, item.info.page),
        '_blank',
        'noopener,noreferrer',
      )
    },
    [markWatched, autoSyncObs, pushToObs],
  )

  const playVideoInline = useCallback(
    (item: ReponseVideoCollectVideo) => {
      markWatched(item)
      if (autoSyncObs) pushToObs(item, true)
      setPlayerItem(item)
      setPlayerOpen(true)
    },
    [markWatched, autoSyncObs, pushToObs],
  )

  const drawRandomVideo = useCallback(async () => {
    if (isDrawing || acceptedVideos.length === 0) return
    const runId = ++drawRunIdRef.current
    let pool = acceptedVideos.filter((item) => !drawnIds.includes(item.info.bvid ?? ''))
    if (pool.length === 0) {
      setDrawnIds([])
      pool = acceptedVideos
      toast.info('本轮已抽完所有视频，已重新开启新一轮')
    }

    setIsDrawing(true)
    setDrawnVideo(undefined)

    const intervals = [40, 40, 40, 45, 45, 50, 50, 60, 70, 90, 120, 160, 220, 300, 420]
    for (const interval of intervals) {
      if (runId !== drawRunIdRef.current) return
      const pick = acceptedVideos[Math.floor(Math.random() * acceptedVideos.length)]
      setDrawPreview(pick)
      await new Promise((resolve) => window.setTimeout(resolve, interval))
    }
    if (runId !== drawRunIdRef.current) return

    const selected = pool[Math.floor(Math.random() * pool.length)]
    if (!selected) {
      setIsDrawing(false)
      return
    }
    setDrawnVideo(selected)
    setDrawPreview(undefined)
    if (selected.info.bvid) {
      const selectedBvid = selected.info.bvid
      setDrawnIds((prev) => (prev.includes(selectedBvid) ? prev : [...prev, selectedBvid]))
    }
    setDrawnHistory((prev) => [selected, ...prev.filter((v) => v.info.bvid !== selected.info.bvid)])
    setIsDrawing(false)
    if (autoSyncObs) pushToObs(selected, true)
  }, [isDrawing, acceptedVideos, drawnIds, autoSyncObs, pushToObs])

  const openSequenceVideo = useCallback(() => {
    if (!sequenceVideo) return
    openVideo(sequenceVideo)
    if (sequenceIndex < acceptedVideos.length) {
      setSequenceIndex((i) => i + 1)
    }
  }, [sequenceVideo, openVideo, sequenceIndex, acceptedVideos.length])

  const skipSequenceVideo = useCallback(() => {
    if (sequenceIndex < acceptedVideos.length) {
      const nextIdx = sequenceIndex + 1
      setSequenceIndex(nextIdx)
      const nextItem = acceptedVideos[nextIdx]
      if (autoSyncObs && nextItem) {
        pushToObs(nextItem, true)
      }
    }
  }, [sequenceIndex, acceptedVideos, autoSyncObs, pushToObs])

  const prevSequenceVideo = useCallback(() => {
    if (sequenceIndex > 0) {
      const nextIdx = sequenceIndex - 1
      setSequenceIndex(nextIdx)
      const nextItem = acceptedVideos[nextIdx]
      if (autoSyncObs && nextItem) {
        pushToObs(nextItem, true)
      }
    }
  }, [sequenceIndex, acceptedVideos, autoSyncObs, pushToObs])

  const handleModeChange = (nextMode: ViewMode) => {
    drawRunIdRef.current++
    setIsDrawing(false)
    setDrawPreview(undefined)
    setMode(nextMode)
    if (nextMode === 'flip') {
      const deck = shuffleList(acceptedVideos)
        .map((v) => v.info.bvid ?? '')
        .filter(Boolean)
      setShuffledBvids(deck)
      setRevealedIds([])
    }
  }

  const handleResetProgress = async () => {
    const prevWatched = [...watchedIds]
    setWatchedOverride({ key: storageKey, ids: [] })
    setRevealedIds([])
    setSequenceIndex(0)
    setDrawnIds([])
    setDrawnHistory([])
    setDrawnVideo(undefined)
    setDrawPreview(undefined)
    await persistWatchedChange(prevWatched, false, [])
    toast.success('已重置所有进度')
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        playerOpen ||
        (target &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable))
      ) {
        return
      }
      if (mode === 'draw' && e.code === 'Space') {
        e.preventDefault()
        void drawRandomVideo()
      } else if (mode === 'sequence') {
        if (e.code === 'ArrowRight' || e.code === 'Space') {
          e.preventDefault()
          if (sequenceVideo) openSequenceVideo()
        } else if (e.code === 'ArrowLeft') {
          e.preventDefault()
          prevSequenceVideo()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mode, playerOpen, sequenceVideo, drawRandomVideo, openSequenceVideo, prevSequenceVideo])

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />

      <main className="w-[min(calc(100%-32px),1200px)] min-w-0 flex-1 mx-auto pt-8 pb-16">
        {isLoading && !videoDetail ? (
          <div className="py-24 flex-center">
            <Spin label="正在加载鉴赏工作台..." />
          </div>
        ) : loadError ? (
          <div className="text-center py-24 space-y-3">
            <h2 className="text-2xl font-bold text-destructive">加载结果失败</h2>
            <p className="text-sm text-muted-foreground">{loadError}</p>
            <Button
              type="button"
              className="mx-auto"
              onClick={() => void detailQuery.refetch()}
            >
              <RotateCcw className="size-3.5" />
              重新加载
            </Button>
          </div>
        ) : !videoDetail || !table ? (
          <div className="text-center py-24 space-y-3">
            <h2 className="text-2xl font-bold">视频征集不存在</h2>
            <p className="text-sm text-muted-foreground">链接可能有误，或该征集已被删除。</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => void navigate({ to: '/' })}
            >
              返回首页
            </Button>
          </div>
        ) : (
          <>
            <VideoCollectListHeader
              table={table}
              acceptedCount={acceptedVideos.length}
              totalDuration={totalDuration}
              watchedCount={watchedVideos.length}
              progressPercentage={progressPercentage}
              isAllWatched={isAllWatched}
              isOwner={isOwner}
              autoSyncObs={autoSyncObs}
              onToggleObsSync={() => setAutoSyncObs((v) => !v)}
              onOpenManageDetail={() =>
                void navigate({
                  to: '/manage/video-collect/$id',
                  params: { id: table.id },
                })
              }
              onOpenSubmitPage={() =>
                void navigate({
                  to: '/video-collect/$id',
                  params: { id: table.shortId },
                })
              }
            />

            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-xl border border-border/80 bg-muted/20">
                <ToggleGroup
                  value={[mode]}
                  onValueChange={(vals) => {
                    const next = vals[0] as ViewMode | undefined
                    if (next) handleModeChange(next)
                  }}
                  className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex"
                >
                  <ToggleGroupItem value="list">
                    <LayoutGrid className="size-3.5" />
                    全部视频
                  </ToggleGroupItem>
                  <ToggleGroupItem value="draw">
                    <Shuffle className="size-3.5" />
                    随机抽取
                  </ToggleGroupItem>
                  <ToggleGroupItem value="sequence">
                    <PlayCircle className="size-3.5" />
                    逐个观看
                  </ToggleGroupItem>
                  <ToggleGroupItem value="flip">
                    <Sparkles className="size-3.5" />
                    随机翻牌
                  </ToggleGroupItem>
                </ToggleGroup>

                <div className="flex items-center gap-2 flex-wrap text-xs w-full sm:w-auto">
                  {mode === 'list' ? (
                    <>
                      <div className="relative flex-1 sm:flex-none sm:w-48">
                        <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="搜索标题、UP 主、分区..."
                          className="pl-8"
                        />
                      </div>

                      {availablePartitions.length > 1 ? (
                        <div className="w-32">
                          <Select
                            value={partitionFilter}
                            onValueChange={(val) => {
                              if (val) setPartitionFilter(val)
                            }}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="全部分区" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">全部分区</SelectItem>
                              {availablePartitions.map((p) => (
                                <SelectItem
                                  key={p}
                                  value={p}
                                >
                                  {p}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      ) : null}

                      <ToggleGroup
                        value={[watchFilter]}
                        onValueChange={(vals) => {
                          const next = vals[0] as WatchFilter | undefined
                          if (next) setWatchFilter(next)
                        }}
                        size="sm"
                      >
                        <ToggleGroupItem value="all">全部</ToggleGroupItem>
                        <ToggleGroupItem value="unwatched">未看</ToggleGroupItem>
                        <ToggleGroupItem value="watched">已看</ToggleGroupItem>
                      </ToggleGroup>

                      <div className="w-36">
                        <Select
                          value={sortBy}
                          onValueChange={(val) => {
                            if (val) setSortBy(val as SortOption)
                          }}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="排序方式" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="default">默认投稿顺序</SelectItem>
                            <SelectItem value="duration-asc">时长：从短到长</SelectItem>
                            <SelectItem value="duration-desc">时长：从长到短</SelectItem>
                            <SelectItem value="senders-desc">推荐人数：由多到少</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </>
                  ) : null}

                  {mode === 'flip' ? (
                    <>
                      <span className="text-muted-foreground text-xs font-mono tabular-nums">
                        已揭晓 {revealedIds.length} / {shuffledVideos.length}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          const deck = shuffleList(acceptedVideos)
                            .map((v) => v.info.bvid ?? '')
                            .filter(Boolean)
                          setShuffledBvids(deck)
                          setRevealedIds([])
                        }}
                      >
                        <Shuffle className="size-3.5" />
                        重新洗牌
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          setRevealedIds(
                            shuffledVideos
                              .map((v) => v.info.bvid)
                              .filter((b): b is string => Boolean(b)),
                          )
                        }
                      >
                        <Eye className="size-3.5" />
                        全部翻开
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setRevealedIds([])}
                      >
                        <EyeOff className="size-3.5" />
                        全部盖上
                      </Button>
                    </>
                  ) : null}

                  {watchedIds.length > 0 || drawnIds.length > 0 ? (
                    <Popconfirm
                      title="确定重置进度？"
                      description="确定要重置所有已观看与抽取记录吗？此操作无法撤销。"
                      confirmText="重置"
                      destructive
                      onConfirm={handleResetProgress}
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <RotateCcw className="size-3.5" />
                        重置进度
                      </Button>
                    </Popconfirm>
                  ) : null}
                </div>
              </div>

              {acceptedVideos.length === 0 ? (
                <SurfaceCard
                  padding="lg"
                  className="py-12"
                >
                  <Empty
                    title="暂无通过的视频"
                    description={
                      isCollecting
                        ? '征集进行中，主播审核通过后会显示在这里。'
                        : '审核通过后，视频会显示在这里。'
                    }
                  />
                </SurfaceCard>
              ) : mode === 'list' ? (
                filteredVideos.length === 0 ? (
                  <SurfaceCard
                    padding="lg"
                    className="py-12"
                  >
                    <Empty
                      title="未找到匹配的视频"
                      description="可以尝试调整搜索关键词或筛选条件"
                      action={
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setSearchQuery('')
                            setPartitionFilter('all')
                            setWatchFilter('all')
                          }}
                        >
                          清除筛选
                        </Button>
                      }
                    />
                  </SurfaceCard>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {filteredVideos.map((item, idx) => {
                      const bvid = item.info.bvid ?? ''
                      return (
                        <VideoCollectResultCard
                          key={`list-${bvid}-${idx}`}
                          item={item}
                          index={idx}
                          presentation="plain"
                          revealed
                          watched={watchedIds.includes(bvid)}
                          canPushObs={isOwner}
                          onSelect={() => openVideo(item)}
                          onPlay={() => playVideoInline(item)}
                          onPushToObs={() => pushToObs(item)}
                          onToggleWatched={() => {
                            if (bvid) toggleWatched(bvid)
                          }}
                        />
                      )
                    })}
                  </div>
                )
              ) : mode === 'draw' ? (
                <VideoCollectDrawStage
                  acceptedVideos={acceptedVideos}
                  drawnIds={drawnIds}
                  drawnHistory={drawnHistory}
                  drawnVideo={drawnVideo}
                  drawDisplayVideo={drawDisplayVideo}
                  isDrawing={isDrawing}
                  watchedIds={watchedIds}
                  canPushObs={isOwner}
                  onDraw={() => void drawRandomVideo()}
                  onSelectVideo={openVideo}
                  onPlayVideo={playVideoInline}
                  onPushToObs={(item) => pushToObs(item)}
                  onToggleWatched={toggleWatched}
                  onSelectHistory={(item) => setDrawnVideo(item)}
                />
              ) : mode === 'sequence' ? (
                <VideoCollectSequenceStage
                  acceptedVideos={acceptedVideos}
                  sequenceVideo={sequenceVideo}
                  sequenceIndex={sequenceIndex}
                  watchedIds={watchedIds}
                  watchedCount={watchedVideos.length}
                  watchedDuration={watchedDuration}
                  canPushObs={isOwner}
                  onPrev={prevSequenceVideo}
                  onSkip={skipSequenceVideo}
                  onOpenCurrent={openSequenceVideo}
                  onPlayCurrent={() => {
                    if (sequenceVideo) playVideoInline(sequenceVideo)
                  }}
                  onPushToObs={(item) => pushToObs(item)}
                  onToggleWatched={toggleWatched}
                  onSetIndex={(idx) => {
                    setSequenceIndex(idx)
                    const nextItem = acceptedVideos[idx]
                    if (autoSyncObs && nextItem) {
                      pushToObs(nextItem, true)
                    }
                  }}
                  onRestart={() => setSequenceIndex(0)}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {shuffledVideos.map((item, idx) => {
                    const bvid = item.info.bvid ?? ''
                    return (
                      <VideoCollectResultCard
                        key={`flip-${bvid}-${idx}`}
                        item={item}
                        index={idx}
                        presentation="flip"
                        revealed={revealedIds.includes(bvid)}
                        watched={watchedIds.includes(bvid)}
                        canPushObs={isOwner}
                        onSelect={() => openVideo(item)}
                        onPlay={() => playVideoInline(item)}
                        onPushToObs={() => pushToObs(item)}
                        onToggleReveal={() => {
                          if (!bvid) return
                          setRevealedIds((prev) =>
                            prev.includes(bvid)
                              ? prev.filter((idItem) => idItem !== bvid)
                              : [...prev, bvid],
                          )
                        }}
                        onToggleWatched={() => {
                          if (bvid) toggleWatched(bvid)
                        }}
                      />
                    )
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <BiliVideoPreviewDialog
        open={playerOpen}
        onOpenChange={setPlayerOpen}
        bvid={playerItem?.info.bvid ?? ''}
        title={playerItem?.video.title ?? ''}
        page={playerItem?.info.page ?? 1}
        subtitle={
          playerItem?.info.senders[0]?.sender ? `推荐人：${playerItem.info.senders[0].sender}` : ''
        }
        footerExtra={
          isOwner && playerItem ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => pushToObs(playerItem)}
            >
              <Radio className="size-3.5" />
              同步到 OBS 角标
            </Button>
          ) : null
        }
      />
    </div>
  )
}
