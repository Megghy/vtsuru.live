import { useQuery } from '@tanstack/react-query'
import type {
  GetApiVideoCollectMyAllSubmissionsParams,
  PostApiVideoCollectWithdrawParams,
} from '@vtsuru/api/generated'
import { VideoStatus, type ResponseMyVideoSubmissionModel } from '@vtsuru/api/generated'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Empty,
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
  toast,
  type StatusTone,
} from '@vtsuru/ui'
import { Clapperboard, ExternalLink, Play, RefreshCw, Undo2 } from 'lucide-react'
import { useState } from 'react'

import { biliPost } from '../../../auth/biliAuth'
import { useAccount } from '../../../auth/useAccount'
import {
  biliGetPaginated,
  extractErrorMessage,
  formatDateTime,
  formatVideoDuration,
  normalizeBiliCoverUrl,
} from './userCenterApi'
import { BiliVideoPreviewDialog, PaginationBar } from './UserCenterPrimitives'
import { createDemoVideoSubmissions } from './userDemoData'

function videoStatusMeta(status?: VideoStatus): { label: string; tone: StatusTone } {
  switch (status) {
    case VideoStatus.Accepted:
      return { label: '已通过', tone: 'success' }
    case VideoStatus.Rejected:
      return { label: '已拒绝', tone: 'danger' }
    default:
      return { label: '待审核', tone: 'warning' }
  }
}

export function UserVideoCollectPage() {
  const { account, biliAuth, isDemoMode } = useAccount()
  const hasStationSession = Boolean(account?.id)

  const [demoItems, setDemoItems] = useState<ResponseMyVideoSubmissionModel[]>(
    createDemoVideoSubmissions,
  )
  const [page, setPage] = useState(1)
  const pageSize = 20
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [withdrawingKey, setWithdrawingKey] = useState<string | null>(null)
  const [previewItem, setPreviewItem] = useState<ResponseMyVideoSubmissionModel | null>(null)

  const submissionsQuery = useQuery({
    queryKey: [
      'user-center',
      'video-collect',
      account?.id ?? 0,
      biliAuth?.id ?? 0,
      page,
      statusFilter,
      isDemoMode,
    ],
    queryFn: async () => {
      if (isDemoMode) {
        const filtered =
          statusFilter === 'all'
            ? demoItems
            : demoItems.filter((item) => item.video.info.status === Number(statusFilter))
        return {
          data: filtered.slice((page - 1) * pageSize, page * pageSize),
          total: filtered.length,
        }
      }
      return biliGetPaginated<ResponseMyVideoSubmissionModel>(
        '/api/video-collect/my-all-submissions',
        {
          pageNum: page - 1,
          pageSize,
          status: statusFilter === 'all' ? undefined : (Number(statusFilter) as VideoStatus),
        } satisfies GetApiVideoCollectMyAllSubmissionsParams,
        hasStationSession,
      )
    },
    staleTime: 20_000,
  })

  const items = submissionsQuery.data?.data ?? []
  const total = submissionsQuery.data?.total ?? 0

  const handleWithdraw = async (item: ResponseMyVideoSubmissionModel) => {
    const bvid = item.video.info.bvid ?? item.video.video.id ?? ''
    const key = `${item.tableId}:${bvid}`
    setWithdrawingKey(key)
    try {
      if (isDemoMode) {
        setDemoItems((prev) =>
          prev.filter(
            (row) =>
              !(
                row.tableId === item.tableId &&
                (row.video.info.bvid ?? row.video.video.id ?? '') === bvid
              ),
          ),
        )
        toast.success('已撤回投稿')
        return
      }
      await biliPost(
        '/api/video-collect/withdraw',
        undefined,
        { params: { id: item.tableId, bvid } satisfies PostApiVideoCollectWithdrawParams },
        hasStationSession,
      )
      toast.success('已撤回投稿')
      await submissionsQuery.refetch()
    } catch (err) {
      toast.error(`撤回失败：${extractErrorMessage(err)}`)
    } finally {
      setWithdrawingKey(null)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="我的视频投稿"
        description="跨主播查看你在各视频征集活动中的投稿审核状态与拒绝原因，待审核投稿支持撤回。"
        actions={
          <Button
            variant="outline"
            disabled={submissionsQuery.isFetching}
            onClick={() => void submissionsQuery.refetch()}
          >
            <RefreshCw
              className={`size-3.5 ${submissionsQuery.isFetching ? 'animate-spin' : ''}`}
            />
            刷新
          </Button>
        }
      />

      <SurfaceCard
        padding="sm"
        className="flex-between flex-wrap gap-2"
      >
        <span className="text-xs text-muted-foreground tabular-nums">共 {total} 条投稿记录</span>
        <div className="w-40">
          <Select
            value={statusFilter}
            onValueChange={(val) => {
              setStatusFilter(val || 'all')
              setPage(1)
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value={String(VideoStatus.Pending)}>待审核</SelectItem>
              <SelectItem value={String(VideoStatus.Accepted)}>已通过</SelectItem>
              <SelectItem value={String(VideoStatus.Rejected)}>已拒绝</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </SurfaceCard>

      {submissionsQuery.isPending ? (
        <div className="py-14 flex-center">
          <Spin label="正在加载视频投稿..." />
        </div>
      ) : submissionsQuery.isError ? (
        <SurfaceCard padding="lg">
          <Empty
            icon={<Clapperboard className="size-7" />}
            title="获取视频投稿记录失败"
            description={extractErrorMessage(submissionsQuery.error)}
          />
        </SurfaceCard>
      ) : items.length === 0 ? (
        <SurfaceCard padding="lg">
          <Empty
            icon={<Clapperboard className="size-7" />}
            title="暂无视频投稿记录"
            description="在主播主页的视频征集活动中提交 B 站视频后，投稿状态会在此同步显示。"
          />
        </SurfaceCard>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const bvid = item.video.info.bvid ?? item.video.video.id ?? ''
            const key = `${item.tableId}:${bvid}`
            const sMeta = videoStatusMeta(item.video.info.status)
            const coverUrl = normalizeBiliCoverUrl(item.video.video.cover)
            const senders = item.video.info.senders ?? []
            const latestSendAt = senders[senders.length - 1]?.sendAt
            const descriptions = senders
              .map((s) => s.description)
              .filter((d): d is string => Boolean(d?.trim()))

            return (
              <SurfaceCard
                key={key}
                padding="md"
                className="flex flex-col sm:flex-row gap-3.5"
              >
                <Button
                  type="button"
                  variant="ghost"
                  className="relative w-full sm:w-44 h-auto aspect-video rounded-md overflow-hidden bg-muted shrink-0 p-0 group"
                  onClick={() => setPreviewItem(item)}
                  aria-label={`预览视频 ${item.video.video.title}`}
                >
                  {coverUrl ? (
                    <img
                      src={coverUrl}
                      alt={item.video.video.title}
                      referrerPolicy="no-referrer"
                      className="size-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : (
                    <div className="size-full flex-center text-muted-foreground">
                      <Clapperboard className="size-7" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex-center text-white">
                    <Play className="size-7 fill-white" />
                  </div>
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-white text-xs font-mono tabular-nums">
                    {formatVideoDuration(item.video.video.length)}
                  </span>
                </Button>

                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <StatusBadge tone={sMeta.tone}>{sMeta.label}</StatusBadge>
                      {item.video.info.watched ? <Badge variant="secondary">主播已看</Badge> : null}
                      {item.tableFinished ? <Badge variant="outline">活动已结束</Badge> : null}
                    </div>

                    <Button
                      variant="link"
                      className="h-auto p-0 text-sm font-semibold text-foreground hover:text-brand text-left line-clamp-1 justify-start"
                      onClick={() => setPreviewItem(item)}
                    >
                      {item.video.video.title}
                    </Button>

                    <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
                      <div className="flex items-center gap-1.5">
                        <Avatar className="size-4">
                          <AvatarImage src={item.owner.faceUrl ?? undefined} />
                          <AvatarFallback>{(item.owner.name || '主').slice(0, 1)}</AvatarFallback>
                        </Avatar>
                        <span>{item.owner.name}</span>
                      </div>
                      <span>·</span>
                      <span className="truncate max-w-52">{item.tableName}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">{formatDateTime(latestSendAt)}</span>
                    </div>

                    {item.video.info.rejectReason &&
                    item.video.info.status === VideoStatus.Rejected ? (
                      <div className="text-xs px-2.5 py-1.5 rounded bg-destructive/10 text-destructive border border-destructive/20">
                        拒绝理由：{item.video.info.rejectReason}
                      </div>
                    ) : null}

                    {descriptions.length > 0 ? (
                      <div className="text-xs text-muted-foreground bg-muted/40 rounded px-2.5 py-1.5 space-y-0.5">
                        {descriptions.map((desc) => (
                          <div
                            key={`${key}-${desc}`}
                            className="line-clamp-2"
                          >
                            推荐语：{desc}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex-between gap-2 flex-wrap pt-2 border-t border-border/50">
                    <span className="text-xs font-mono text-muted-foreground">
                      {item.video.info.bvid} · UP {item.video.video.ownerName}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {item.canWithdraw ? (
                        <Popconfirm
                          title="确认撤回这条待审核投稿？"
                          description="撤回后将从该视频征集活动中移除你的推荐记录。"
                          confirmText="确认撤回"
                          destructive
                          onConfirm={() => handleWithdraw(item)}
                        >
                          <Button
                            size="xs"
                            variant="outline"
                            disabled={withdrawingKey === key}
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
                          window.open(
                            `/@${encodeURIComponent(item.owner.name)}/video-collect`,
                            '_blank',
                            'noopener,noreferrer',
                          )
                        }
                      >
                        {item.tableFinished ? '查看结果' : '前往活动'}
                        <ExternalLink className="size-3" />
                      </Button>
                    </div>
                  </div>
                </div>
              </SurfaceCard>
            )
          })}

          <PaginationBar
            page={page}
            pageSize={pageSize}
            total={total}
            onPageChange={setPage}
          />
        </div>
      )}

      <BiliVideoPreviewDialog
        open={Boolean(previewItem)}
        onOpenChange={(open) => !open && setPreviewItem(null)}
        bvid={previewItem?.video.info.bvid ?? ''}
        title={previewItem?.video.video.title ?? ''}
        author={previewItem?.video.video.ownerName}
        page={previewItem?.video.info.page}
      />
    </div>
  )
}
