import { unwrapOk } from '@vtsuru/api'
import {
  DuplicateVideoPolicy,
  VideoFrom,
  VideoStatus,
  type ReponseVideoCollectVideo,
  type ResponseVideoCollectModel,
} from '@vtsuru/api/generated'
import {
  getApiVideoCollectGet,
  getApiVideoCollectGetAll,
  postApiVideoCollectSetStatus,
  postApiVideoCollectSetWatched,
} from '@vtsuru/api/generated/video-collect'
import { parseObsStoreData } from '@vtsuru/shared'
import {
  Button,
  CopyButton,
  Empty,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  StatusBadge,
  Tabs,
  TabsList,
  TabsTrigger,
  cn,
  toast,
} from '@vtsuru/ui'
import {
  CheckCircle2,
  Circle,
  ExternalLink,
  Film,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { hasAuthToken } from '../api'
import { INITIAL_VIDEOS } from '../demoStream'
import { patchObsStoreRuntime, updateObsStoreState } from '../obs-store-sync'

function demoTables(): ResponseVideoCollectModel[] {
  const now = Date.now()
  return [
    {
      id: 'demo-vc-1',
      owner: { id: 1, name: '演示主播', isBiliAuthed: true },
      shortId: 'demo-vc-1',
      name: '观众投稿鉴赏活动（演示）',
      description: '',
      createAt: now,
      startAt: now,
      endAt: now + 86_400_000,
      videoCount: INITIAL_VIDEOS.length,
      maxVideoCount: 50,
      minVideoDuration: 0,
      maxVideoDuration: 3600,
      allowedPartitions: [],
      allowUnregisteredUser: true,
      maxVideoPerUser: 3,
      requireDescription: false,
      duplicatePolicy: DuplicateVideoPolicy.MergeRecommendations,
      isFinish: false,
    },
  ]
}

function parseDurationToSeconds(duration: string): number {
  const parts = duration.split(':').map(Number)
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return (parts[0] ?? 0) * 60 + (parts[1] ?? 0)
  }
  return 180
}

function formatVideoLength(seconds: number): string {
  if (!seconds || seconds <= 0) return ''
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${String(secs).padStart(2, '0')}`
}

function demoVideos(): ReponseVideoCollectVideo[] {
  const isoNow = new Date().toISOString()
  return INITIAL_VIDEOS.map((v) => ({
    info: {
      bvid: v.bvid,
      page: 1,
      status:
        v.status === 'approved'
          ? VideoStatus.Accepted
          : v.status === 'rejected'
            ? VideoStatus.Rejected
            : VideoStatus.Pending,
      watched: false,
      senders: [
        { sender: v.author, isRegistered: false, sendAt: Date.now(), from: VideoFrom.Collect },
      ],
    },
    video: {
      id: v.bvid,
      title: v.title,
      description: '',
      publistTime: Date.now(),
      ownerName: v.author,
      ownerUId: 0,
      cover: '',
      length: parseDurationToSeconds(v.duration),
      partitionId: 0,
      partitionName: '音乐',
      createTime: isoNow,
      updateTime: isoNow,
      isDeleted: false,
      sort: 0,
    },
  }))
}

export function VideoCollectPanel({
  isDemoMode,
  onNavigateManage,
}: {
  isDemoMode: boolean
  onNavigateManage?: (path: string) => void
}) {
  const [tables, setTables] = useState<ResponseVideoCollectModel[]>(() =>
    isDemoMode ? demoTables() : [],
  )
  const [selectedTableId, setSelectedTableId] = useState<string>(() =>
    isDemoMode ? 'demo-vc-1' : '',
  )
  const [videos, setVideos] = useState<ReponseVideoCollectVideo[]>(() =>
    isDemoMode ? demoVideos() : [],
  )
  const [filterMode, setFilterMode] = useState<'unwatched' | 'accepted' | 'pending' | 'all'>(
    'unwatched',
  )
  const [loading, setLoading] = useState(false)

  const isLocalOffline = isDemoMode || !hasAuthToken()

  const loadVideos = useCallback(
    async (tableId: string) => {
      if (!tableId || isLocalOffline) return
      setLoading(true)
      try {
        const detail = unwrapOk(
          await getApiVideoCollectGet({
            id: tableId,
          }),
        )
        setVideos(detail?.videos ?? [])
      } catch (err) {
        toast.error(err instanceof Error ? err.message : '获取投稿视频失败')
      } finally {
        setLoading(false)
      }
    },
    [isLocalOffline],
  )

  const loadTables = useCallback(async () => {
    if (isLocalOffline) return
    setLoading(true)
    try {
      const list = unwrapOk(await getApiVideoCollectGetAll())
      const sorted = Array.isArray(list)
        ? list.toSorted(
            (a, b) => Number(a.isFinish) - Number(b.isFinish) || b.createAt - a.createAt,
          )
        : []
      setTables(sorted)
      const nextId = sorted.some((t) => t.id === selectedTableId)
        ? selectedTableId
        : (sorted[0]?.id ?? '')
      if (nextId) {
        setSelectedTableId(nextId)
        await loadVideos(nextId)
      } else {
        setVideos([])
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '获取视频征集列表失败')
    } finally {
      setLoading(false)
    }
  }, [isLocalOffline, loadVideos, selectedTableId])

  useEffect(() => {
    if (isLocalOffline) return
    const timer = window.setTimeout(() => void loadTables(), 0)
    return () => window.clearTimeout(timer)
  }, [isLocalOffline, loadTables])

  const acceptedVideos = useMemo(
    () => videos.filter((v) => v.info.status === VideoStatus.Accepted),
    [videos],
  )
  const pendingVideos = useMemo(
    () => videos.filter((v) => v.info.status === VideoStatus.Pending),
    [videos],
  )
  const watchedCount = useMemo(
    () => acceptedVideos.filter((v) => v.info.watched).length,
    [acceptedVideos],
  )

  const visibleVideos = useMemo(() => {
    if (filterMode === 'all') return videos
    if (filterMode === 'accepted') return acceptedVideos
    if (filterMode === 'pending') return pendingVideos
    return acceptedVideos.filter((v) => !v.info.watched)
  }, [acceptedVideos, filterMode, pendingVideos, videos])

  const handleToggleWatched = async (item: ReponseVideoCollectVideo) => {
    const bvid = item.info.bvid
    if (!bvid) return
    const next = !item.info.watched
    setVideos((prev) =>
      prev.map((v) => (v.info.bvid === bvid ? { ...v, info: { ...v.info, watched: next } } : v)),
    )
    if (isLocalOffline || !selectedTableId) return
    try {
      unwrapOk(
        await postApiVideoCollectSetWatched({
          id: selectedTableId,
          bvids: [bvid],
          watched: next,
        }),
      )
    } catch (err) {
      setVideos((prev) =>
        prev.map((v) => (v.info.bvid === bvid ? { ...v, info: { ...v.info, watched: !next } } : v)),
      )
      toast.error(err instanceof Error ? err.message : '同步已看状态失败')
    }
  }

  const handleSetStatus = async (item: ReponseVideoCollectVideo, status: VideoStatus) => {
    const bvid = item.info.bvid
    if (!bvid) return
    setVideos((prev) =>
      prev.map((v) => (v.info.bvid === bvid ? { ...v, info: { ...v.info, status } } : v)),
    )
    if (isLocalOffline || !selectedTableId) {
      toast.success(status === VideoStatus.Accepted ? '已通过投稿' : '已驳回投稿')
      return
    }
    try {
      unwrapOk(
        await postApiVideoCollectSetStatus({
          id: selectedTableId,
          bvid,
          status,
        }),
      )
      toast.success(status === VideoStatus.Accepted ? '已通过投稿' : '已驳回投稿')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新审核状态失败')
      await loadVideos(selectedTableId)
    }
  }

  const handleResetWatched = async () => {
    const bvids = acceptedVideos
      .filter((v) => v.info.watched && v.info.bvid)
      .map((v) => v.info.bvid!)
    if (bvids.length === 0) return
    setVideos((prev) => prev.map((v) => ({ ...v, info: { ...v.info, watched: false } })))
    if (isLocalOffline || !selectedTableId) {
      toast.success('已重置观看进度')
      return
    }
    try {
      unwrapOk(
        await postApiVideoCollectSetWatched({
          id: selectedTableId,
          bvids,
          watched: false,
        }),
      )
      toast.success('已重置本表观看进度')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '重置失败')
      await loadVideos(selectedTableId)
    }
  }

  const handlePushToObs = async (item: ReponseVideoCollectVideo) => {
    const bvid = item.info.bvid
    if (!bvid || !selectedTableId) return
    const index = Math.max(
      0,
      acceptedVideos.findIndex((v) => v.info.bvid === bvid),
    )
    const statePayload = {
      mode: 'watch',
      selectedTableId,
      currentIndex: index,
      currentBvid: bvid,
      useSampleData: false,
    }
    if (isLocalOffline) {
      toast.success(`演示模式：已同步到 OBS 鉴赏角标 (${item.video.title})`)
      return
    }
    try {
      const sender = item.info.senders[0]
      const currentVideo = {
        bvid,
        title: item.video.title,
        sender: sender?.sender ?? '',
        upName: item.video.ownerName,
        message: sender?.description ?? '',
        indexLabel: `${index + 1} / ${acceptedVideos.length}`,
      }
      await updateObsStoreState('video-collect', 'default', (state) => {
        const config = parseObsStoreData(state.config ?? state.settings)
        const next = config
          ? { ...state, config: { ...config, ...statePayload } }
          : { ...state, ...statePayload }
        return patchObsStoreRuntime(next, { currentVideo })
      })
      toast.success(`已同步到 OBS 角标：${item.video.title}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'OBS 同步失败')
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2.5 text-xs">
      <div className="flex items-center gap-1.5">
        <Select
          value={selectedTableId}
          onValueChange={(v) => {
            if (!v) return
            setSelectedTableId(v)
            void loadVideos(v)
          }}
        >
          <SelectTrigger className="min-w-0 flex-1">
            <SelectValue placeholder="选择征集活动表" />
          </SelectTrigger>
          <SelectContent>
            {tables.map((t) => (
              <SelectItem
                key={t.id}
                value={t.id}
              >
                {t.name}
                {t.isFinish ? '（已结束）' : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {watchedCount > 0 && (
          <SimpleTooltip content="清空已观看标记">
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => void handleResetWatched()}
              aria-label="清空已观看标记"
            >
              <RotateCcw />
            </Button>
          </SimpleTooltip>
        )}
        {!isLocalOffline && (
          <SimpleTooltip content="刷新视频列表">
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => void (selectedTableId ? loadVideos(selectedTableId) : loadTables())}
              aria-label="刷新视频列表"
            >
              <RefreshCw className={cn(loading && 'animate-spin')} />
            </Button>
          </SimpleTooltip>
        )}
        <SimpleTooltip content="打开视频征集管理页">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => {
              const path = selectedTableId
                ? `/manage/video-collect/${selectedTableId}`
                : '/manage/video-collect'
              if (onNavigateManage) onNavigateManage(path)
              else window.open(path, '_blank', 'noopener,noreferrer')
            }}
            aria-label="打开视频征集管理"
          >
            <ExternalLink />
          </Button>
        </SimpleTooltip>
      </div>

      <Tabs
        value={filterMode}
        onValueChange={(v) => setFilterMode(v as typeof filterMode)}
      >
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="unwatched">
            未看 ({Math.max(0, acceptedVideos.length - watchedCount)})
          </TabsTrigger>
          <TabsTrigger value="pending">待审 ({pendingVideos.length})</TabsTrigger>
          <TabsTrigger value="accepted">已过 ({acceptedVideos.length})</TabsTrigger>
          <TabsTrigger value="all">全部 ({videos.length})</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="scrollbar-thin flex-1 space-y-1.5 overflow-y-auto">
        {visibleVideos.length === 0 ? (
          <Empty
            icon={<Film className="size-5" />}
            title={tables.length === 0 ? '暂无视频征集活动表' : '当前筛选下暂无投稿视频'}
          />
        ) : (
          visibleVideos.map((item, idx) => {
            const bvid = item.info.bvid ?? ''
            const status = item.info.status
            return (
              <div
                key={bvid || idx}
                className={cn(
                  'space-y-1.5 rounded-md border border-border bg-card/70 p-2 transition-opacity',
                  item.info.watched && 'opacity-60',
                )}
              >
                <div className="flex-between gap-2">
                  <span className="truncate font-medium text-foreground">
                    {item.video.title || bvid}
                  </span>
                  <StatusBadge
                    tone={
                      status === VideoStatus.Accepted
                        ? 'success'
                        : status === VideoStatus.Rejected
                          ? 'danger'
                          : 'warning'
                    }
                  >
                    {status === VideoStatus.Accepted
                      ? '已通过'
                      : status === VideoStatus.Rejected
                        ? '已驳回'
                        : '待审核'}
                  </StatusBadge>
                </div>

                <div className="flex-between gap-2 text-[11px] text-muted-foreground">
                  <span className="truncate">
                    {item.video.ownerName || '-'} · {bvid}
                    {item.video.length > 0 ? ` · ${formatVideoLength(item.video.length)}` : ''}
                  </span>
                  <div className="flex shrink-0 items-center gap-0.5">
                    {bvid && (
                      <>
                        <SimpleTooltip content="在 B 站打开观看">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={() =>
                              window.open(
                                `https://www.bilibili.com/video/${bvid}`,
                                '_blank',
                                'noopener,noreferrer',
                              )
                            }
                            aria-label="打开 B 站视频"
                          >
                            <Play />
                          </Button>
                        </SimpleTooltip>
                        <CopyButton
                          text={bvid}
                          variant="ghost"
                          iconOnly
                          tooltip="复制 BV 号"
                        />
                      </>
                    )}
                    <SimpleTooltip content={item.info.watched ? '标为未观看' : '标为已观看'}>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => void handleToggleWatched(item)}
                        aria-label="切换观看状态"
                      >
                        {item.info.watched ? (
                          <CheckCircle2 className="text-emerald-500" />
                        ) : (
                          <Circle />
                        )}
                      </Button>
                    </SimpleTooltip>
                    {status === VideoStatus.Accepted ? (
                      <SimpleTooltip content="同步到 OBS 鉴赏角标">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => void handlePushToObs(item)}
                          aria-label="同步到 OBS"
                        >
                          <Radio className="text-primary" />
                        </Button>
                      </SimpleTooltip>
                    ) : (
                      <>
                        <SimpleTooltip content="通过投稿">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => void handleSetStatus(item, VideoStatus.Accepted)}
                            aria-label="通过投稿"
                          >
                            <CheckCircle2 className="text-emerald-500" />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content="驳回投稿">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => void handleSetStatus(item, VideoStatus.Rejected)}
                            aria-label="驳回投稿"
                          >
                            <XCircle className="text-destructive" />
                          </Button>
                        </SimpleTooltip>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
