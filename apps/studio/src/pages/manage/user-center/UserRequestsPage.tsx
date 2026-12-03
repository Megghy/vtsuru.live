import { useQuery } from '@tanstack/react-query'
import type {
  GetApiLiveRequestMyRequestsParams,
  GetApiQueueMyRecordsParams,
  PostApiLiveRequestCancelFromWebParams,
  PostApiQueueCancelFromWebParams,
} from '@vtsuru/api/generated'
import {
  QueueFrom,
  QueueStatus,
  SongRequestFrom,
  SongRequestStatus,
  type CancelFromWebResult,
  type CancelQueueFromWebResult,
  type ResponseMyQueueModel,
  type ResponseMySongRequestModel,
} from '@vtsuru/api/generated'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Empty,
  Input,
  PageHeader,
  Popconfirm,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  StatusBadge,
  SurfaceCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
  type StatusTone,
} from '@vtsuru/ui'
import { ExternalLink, ListMusic, RefreshCw, Search, Undo2, Users } from 'lucide-react'
import { useState } from 'react'

import { biliPost } from '../../../auth/biliAuth'
import { useAccount } from '../../../auth/useAccount'
import { biliGetPaginated, extractErrorMessage, formatDateTime } from './userCenterApi'
import { PaginationBar } from './UserCenterPrimitives'
import { createDemoQueueRecords, createDemoSongRequests } from './userDemoData'

function songStatusMeta(status: SongRequestStatus): { label: string; tone: StatusTone } {
  switch (status) {
    case SongRequestStatus.Waiting:
      return { label: '等待演唱', tone: 'warning' }
    case SongRequestStatus.Singing:
      return { label: '演唱中', tone: 'info' }
    case SongRequestStatus.Finish:
      return { label: '已完成', tone: 'success' }
    case SongRequestStatus.Cancel:
      return { label: '已取消', tone: 'neutral' }
  }
}

function songFromLabel(from: SongRequestFrom): string {
  switch (from) {
    case SongRequestFrom.Web:
      return '网页点歌'
    case SongRequestFrom.Danmaku:
      return '弹幕'
    case SongRequestFrom.SC:
      return 'SC'
    case SongRequestFrom.Gift:
      return '礼物'
    case SongRequestFrom.Manual:
      return '主播添加'
  }
}

function queueStatusMeta(status: QueueStatus): { label: string; tone: StatusTone } {
  switch (status) {
    case QueueStatus.Waiting:
      return { label: '排队中', tone: 'warning' }
    case QueueStatus.Progressing:
      return { label: '进行中', tone: 'info' }
    case QueueStatus.Finish:
      return { label: '已完成', tone: 'success' }
    case QueueStatus.Cancel:
      return { label: '已取消', tone: 'neutral' }
  }
}

function queueFromLabel(from: QueueFrom): string {
  switch (from) {
    case QueueFrom.Web:
      return '网页排队'
    case QueueFrom.Danmaku:
      return '弹幕'
    case QueueFrom.SC:
      return 'SC'
    case QueueFrom.Gift:
      return '礼物'
    case QueueFrom.Manual:
      return '主播添加'
  }
}

export function UserRequestsPage() {
  const { account, biliAuth, isDemoMode } = useAccount()
  const hasStationSession = Boolean(account?.id)

  const [activeTab, setActiveTab] = useState<'song' | 'queue'>('song')

  const [demoSongs, setDemoSongs] = useState<ResponseMySongRequestModel[]>(createDemoSongRequests)
  const [songPage, setSongPage] = useState(1)
  const [songKeywordInput, setSongKeywordInput] = useState('')
  const [songKeywordQuery, setSongKeywordQuery] = useState('')
  const [songStatus, setSongStatus] = useState<string>('all')
  const [cancellingSongId, setCancellingSongId] = useState<number | null>(null)

  const [demoQueues, setDemoQueues] = useState<ResponseMyQueueModel[]>(createDemoQueueRecords)
  const [queuePage, setQueuePage] = useState(1)
  const [queueStatus, setQueueStatus] = useState<string>('all')
  const [cancellingQueueId, setCancellingQueueId] = useState<number | null>(null)

  const pageSize = 20

  const songsQuery = useQuery({
    queryKey: [
      'user-center',
      'my-requests',
      account?.id ?? 0,
      biliAuth?.id ?? 0,
      songPage,
      songKeywordQuery,
      songStatus,
      isDemoMode,
    ],
    queryFn: async () => {
      if (isDemoMode) {
        const kw = songKeywordQuery.trim().toLowerCase()
        const filtered = demoSongs.filter((item) => {
          if (songStatus !== 'all' && item.status !== Number(songStatus)) return false
          if (kw && !item.songName.toLowerCase().includes(kw)) return false
          return true
        })
        return {
          data: filtered.slice((songPage - 1) * pageSize, songPage * pageSize),
          total: filtered.length,
        }
      }
      return biliGetPaginated<ResponseMySongRequestModel>(
        '/api/live-request/my-requests',
        {
          pageNum: songPage - 1,
          pageSize,
          keyword: songKeywordQuery.trim() || undefined,
          status: songStatus === 'all' ? undefined : (Number(songStatus) as SongRequestStatus),
        } satisfies GetApiLiveRequestMyRequestsParams,
        hasStationSession,
      )
    },
    enabled: activeTab === 'song',
    staleTime: 20_000,
  })

  const queuesQuery = useQuery({
    queryKey: [
      'user-center',
      'my-queues',
      account?.id ?? 0,
      biliAuth?.id ?? 0,
      queuePage,
      queueStatus,
      isDemoMode,
    ],
    queryFn: async () => {
      if (isDemoMode) {
        const filtered = demoQueues.filter((item) =>
          queueStatus === 'all' ? true : item.status === Number(queueStatus),
        )
        return {
          data: filtered.slice((queuePage - 1) * pageSize, queuePage * pageSize),
          total: filtered.length,
        }
      }
      return biliGetPaginated<ResponseMyQueueModel>(
        '/api/queue/my-records',
        {
          pageNum: queuePage - 1,
          pageSize,
          status: queueStatus === 'all' ? undefined : (Number(queueStatus) as QueueStatus),
        } satisfies GetApiQueueMyRecordsParams,
        hasStationSession,
      )
    },
    enabled: activeTab === 'queue',
    staleTime: 20_000,
  })

  const handleSongSearch = () => {
    setSongPage(1)
    setSongKeywordQuery(songKeywordInput)
  }

  const handleCancelSong = async (item: ResponseMySongRequestModel) => {
    setCancellingSongId(item.id)
    try {
      if (isDemoMode) {
        setDemoSongs((prev) =>
          prev.map((row) =>
            row.id === item.id
              ? {
                  ...row,
                  status: SongRequestStatus.Cancel,
                  canCancel: false,
                  pointRefunded: Boolean(row.pointCost && row.pointCost > 0),
                }
              : row,
          ),
        )
        toast.success(
          item.pointCost && item.pointCost > 0
            ? `已撤回点歌并退还 ${item.pointCost} 积分`
            : '已撤回点歌',
        )
        return
      }
      const res = await biliPost<CancelFromWebResult>(
        '/api/live-request/cancel-from-web',
        undefined,
        {
          params: {
            target: item.target,
            id: item.id,
          } satisfies PostApiLiveRequestCancelFromWebParams,
        },
        hasStationSession,
      )
      toast.success(
        res?.pointRefunded && res.refundedAmount > 0
          ? `已撤回点歌并退还 ${res.refundedAmount} 积分`
          : '已撤回点歌',
      )
      await songsQuery.refetch()
    } catch (err) {
      toast.error(`撤回失败：${extractErrorMessage(err)}`)
    } finally {
      setCancellingSongId(null)
    }
  }

  const handleCancelQueue = async (item: ResponseMyQueueModel) => {
    setCancellingQueueId(item.id)
    try {
      if (isDemoMode) {
        setDemoQueues((prev) =>
          prev.map((row) =>
            row.id === item.id
              ? {
                  ...row,
                  status: QueueStatus.Cancel,
                  canCancel: false,
                  pointRefunded: Boolean(row.pointCost && row.pointCost > 0),
                }
              : row,
          ),
        )
        toast.success(
          item.pointCost && item.pointCost > 0
            ? `已撤回排队并退还 ${item.pointCost} 积分`
            : '已撤回排队',
        )
        return
      }
      const res = await biliPost<CancelQueueFromWebResult>(
        '/api/queue/cancel-from-web',
        undefined,
        { params: { target: item.target, id: item.id } satisfies PostApiQueueCancelFromWebParams },
        hasStationSession,
      )
      toast.success(
        res?.pointRefunded && res.refundedAmount > 0
          ? `已撤回排队并退还 ${res.refundedAmount} 积分`
          : '已撤回排队',
      )
      await queuesQuery.refetch()
    } catch (err) {
      toast.error(`撤回失败：${extractErrorMessage(err)}`)
    } finally {
      setCancellingQueueId(null)
    }
  }

  const isFetching = activeTab === 'song' ? songsQuery.isFetching : queuesQuery.isFetching
  const songItems = songsQuery.data?.data ?? []
  const songTotal = songsQuery.data?.total ?? 0
  const queueItems = queuesQuery.data?.data ?? []
  const queueTotal = queuesQuery.data?.total ?? 0

  return (
    <div className="space-y-4">
      <PageHeader
        title="点播与排队记录"
        description="聚合查看你在各直播间通过弹幕、SC、礼物或网页提交的点歌与排队历史，等待中的记录支持直接撤回。"
        actions={
          <Button
            variant="outline"
            disabled={isFetching}
            onClick={() =>
              void (activeTab === 'song' ? songsQuery.refetch() : queuesQuery.refetch())
            }
          >
            <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            刷新
          </Button>
        }
      />

      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab((val as 'song' | 'queue') || 'song')}
      >
        <TabsList>
          <TabsTrigger value="song">
            <ListMusic className="size-3.5" />
            点播与点歌
          </TabsTrigger>
          <TabsTrigger value="queue">
            <Users className="size-3.5" />
            排队记录
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="song"
          className="space-y-3 mt-3"
        >
          <SurfaceCard
            padding="sm"
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <div className="relative flex-1 min-w-0">
              <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <Input
                value={songKeywordInput}
                onChange={(e) => setSongKeywordInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSongSearch()
                }}
                placeholder="搜索点播歌曲名，回车查询..."
                className="pl-8"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="w-36">
                <Select
                  value={songStatus}
                  onValueChange={(val) => {
                    setSongStatus(val || 'all')
                    setSongPage(1)
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部状态</SelectItem>
                    <SelectItem value={String(SongRequestStatus.Waiting)}>等待演唱</SelectItem>
                    <SelectItem value={String(SongRequestStatus.Singing)}>演唱中</SelectItem>
                    <SelectItem value={String(SongRequestStatus.Finish)}>已完成</SelectItem>
                    <SelectItem value={String(SongRequestStatus.Cancel)}>已取消</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                variant="secondary"
                onClick={handleSongSearch}
              >
                搜索
              </Button>
            </div>
          </SurfaceCard>

          {songsQuery.isPending ? (
            <div className="py-14 flex-center">
              <Spin label="正在加载点播记录..." />
            </div>
          ) : songsQuery.isError ? (
            <SurfaceCard padding="lg">
              <Empty
                icon={<ListMusic className="size-7" />}
                title="获取点播记录失败"
                description={extractErrorMessage(songsQuery.error)}
              />
            </SurfaceCard>
          ) : songItems.length === 0 ? (
            <SurfaceCard padding="lg">
              <Empty
                icon={<ListMusic className="size-7" />}
                title="暂无点播记录"
              />
            </SurfaceCard>
          ) : (
            <div className="space-y-2.5">
              {songItems.map((item) => {
                const meta = songStatusMeta(item.status)
                const slug = encodeURIComponent(item.owner.name || String(item.target))
                return (
                  <SurfaceCard
                    key={item.id}
                    padding="md"
                    className="flex flex-col sm:flex-row sm:items-center gap-3"
                  >
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <Avatar className="size-9 shrink-0">
                        <AvatarImage src={item.owner.faceUrl ?? undefined} />
                        <AvatarFallback>{(item.owner.name || '主').slice(0, 1)}</AvatarFallback>
                      </Avatar>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <strong className="text-sm font-semibold text-foreground truncate max-w-full">
                            {item.songName}
                          </strong>
                          <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                          <Badge variant="outline">{songFromLabel(item.from)}</Badge>
                          {item.priorityLevel > 0 ? <Badge variant="secondary">插队</Badge> : null}
                        </div>

                        <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
                          <Button
                            variant="link"
                            size="xs"
                            className="h-auto p-0 text-xs"
                            onClick={() =>
                              window.open(`/@${slug}/song-list`, '_blank', 'noopener,noreferrer')
                            }
                          >
                            {item.owner.name}
                          </Button>
                          <span className="font-mono tabular-nums">
                            {formatDateTime(item.createAt)}
                          </span>
                          {item.pointCost && item.pointCost > 0 ? (
                            <span className="font-mono tabular-nums">
                              · 消耗 {item.pointCost} 积分{item.pointRefunded ? '（已退还）' : ''}
                            </span>
                          ) : item.price && item.price > 0 ? (
                            <span className="font-mono tabular-nums">· ¥{item.price}</span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 justify-end">
                      {item.canCancel ? (
                        <Popconfirm
                          title="确认撤回这条待唱点播？"
                          description="撤回后将从主播待唱队列移除，如消耗了积分将自动退还。"
                          confirmText="确认撤回"
                          destructive
                          onConfirm={() => handleCancelSong(item)}
                        >
                          <Button
                            size="xs"
                            variant="outline"
                            disabled={cancellingSongId === item.id}
                          >
                            <Undo2 className="size-3" />
                            撤回
                          </Button>
                        </Popconfirm>
                      ) : null}
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() =>
                          window.open(`/@${slug}/song-list`, '_blank', 'noopener,noreferrer')
                        }
                      >
                        歌单页
                        <ExternalLink className="size-3" />
                      </Button>
                    </div>
                  </SurfaceCard>
                )
              })}

              <PaginationBar
                page={songPage}
                pageSize={pageSize}
                total={songTotal}
                onPageChange={setSongPage}
              />
            </div>
          )}
        </TabsContent>

        <TabsContent
          value="queue"
          className="space-y-3 mt-3"
        >
          <SurfaceCard
            padding="sm"
            className="flex-between flex-wrap gap-2"
          >
            <span className="text-xs text-muted-foreground">按状态筛选排队记录</span>
            <div className="w-40">
              <Select
                value={queueStatus}
                onValueChange={(val) => {
                  setQueueStatus(val || 'all')
                  setQueuePage(1)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部状态</SelectItem>
                  <SelectItem value={String(QueueStatus.Waiting)}>排队中</SelectItem>
                  <SelectItem value={String(QueueStatus.Progressing)}>进行中</SelectItem>
                  <SelectItem value={String(QueueStatus.Finish)}>已完成</SelectItem>
                  <SelectItem value={String(QueueStatus.Cancel)}>已取消</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </SurfaceCard>

          {queuesQuery.isPending ? (
            <div className="py-14 flex-center">
              <Spin label="正在加载排队记录..." />
            </div>
          ) : queuesQuery.isError ? (
            <SurfaceCard padding="lg">
              <Empty
                icon={<Users className="size-7" />}
                title="获取排队记录失败"
                description={extractErrorMessage(queuesQuery.error)}
              />
            </SurfaceCard>
          ) : queueItems.length === 0 ? (
            <SurfaceCard padding="lg">
              <Empty
                icon={<Users className="size-7" />}
                title="暂无排队记录"
              />
            </SurfaceCard>
          ) : (
            <div className="space-y-2.5">
              {queueItems.map((item) => {
                const meta = queueStatusMeta(item.status)
                const slug = encodeURIComponent(item.owner.name || String(item.target))
                return (
                  <SurfaceCard
                    key={item.id}
                    padding="md"
                    className="flex flex-col sm:flex-row sm:items-center gap-3"
                  >
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <Avatar className="size-9 shrink-0">
                        <AvatarImage src={item.owner.faceUrl ?? undefined} />
                        <AvatarFallback>{(item.owner.name || '主').slice(0, 1)}</AvatarFallback>
                      </Avatar>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Button
                            variant="link"
                            size="xs"
                            className="h-auto p-0 text-sm font-semibold text-foreground"
                            onClick={() =>
                              window.open(`/@${slug}/queue`, '_blank', 'noopener,noreferrer')
                            }
                          >
                            {item.owner.name}
                          </Button>
                          <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                          <Badge variant="outline">{queueFromLabel(item.from)}</Badge>
                          {item.batchNo ? (
                            <Badge variant="secondary">第 {item.batchNo} 车</Badge>
                          ) : null}
                          {item.priorityLevel > 0 ? <Badge variant="secondary">插队</Badge> : null}
                        </div>

                        {item.content ? (
                          <p className="text-xs text-foreground break-words">
                            备注：{item.content}
                          </p>
                        ) : null}

                        <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
                          <span className="font-mono tabular-nums">
                            {formatDateTime(item.createAt)}
                          </span>
                          {item.pointCost && item.pointCost > 0 ? (
                            <span className="font-mono tabular-nums">
                              · 消耗 {item.pointCost} 积分{item.pointRefunded ? '（已退还）' : ''}
                            </span>
                          ) : item.giftPrice && item.giftPrice > 0 ? (
                            <span className="font-mono tabular-nums">· 礼物 ¥{item.giftPrice}</span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 justify-end">
                      {item.canCancel ? (
                        <Popconfirm
                          title="确认撤回这条排队？"
                          description="撤回后将退出当前排队，如消耗了积分将自动退还。"
                          confirmText="确认撤回"
                          destructive
                          onConfirm={() => handleCancelQueue(item)}
                        >
                          <Button
                            size="xs"
                            variant="outline"
                            disabled={cancellingQueueId === item.id}
                          >
                            <Undo2 className="size-3" />
                            撤回
                          </Button>
                        </Popconfirm>
                      ) : null}
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() =>
                          window.open(`/@${slug}/queue`, '_blank', 'noopener,noreferrer')
                        }
                      >
                        排队页
                        <ExternalLink className="size-3" />
                      </Button>
                    </div>
                  </SurfaceCard>
                )
              })}

              <PaginationBar
                page={queuePage}
                pageSize={pageSize}
                total={queueTotal}
                onPageChange={setQueuePage}
              />
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
