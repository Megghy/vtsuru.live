import { VideoStatus, type ReponseVideoCollectVideo } from '@vtsuru/api/generated'
import { Button, Card, CardContent, Popconfirm, Skeleton, StatusBadge } from '@vtsuru/ui'
import { RotateCcw, Video } from 'lucide-react'

import { buildBiliVideoUrl, normalizeBiliCoverUrl } from './utils'

function submissionStatusLabel(status: VideoStatus): string {
  if (status === VideoStatus.Accepted) return '已通过'
  if (status === VideoStatus.Rejected) return '已拒绝'
  return '待审核'
}

function submissionStatusTone(status: VideoStatus): 'success' | 'danger' | 'warning' {
  if (status === VideoStatus.Accepted) return 'success'
  if (status === VideoStatus.Rejected) return 'danger'
  return 'warning'
}

interface MySubmissionsCardProps {
  submissions: ReponseVideoCollectVideo[]
  isLoading: boolean
  withdrawingBvid: string | null
  onWithdraw: (bvid?: string) => Promise<void>
  onOpenAllSubmissions: () => void
  onOpenStage: () => void
}

export function MySubmissionsCard({
  submissions,
  isLoading,
  withdrawingBvid,
  onWithdraw,
  onOpenAllSubmissions,
  onOpenStage,
}: MySubmissionsCardProps) {
  if (submissions.length === 0 && !isLoading) return null

  return (
    <Card className="min-w-0">
      <CardContent className="p-4 space-y-2.5">
        <div className="flex-between gap-2 flex-wrap text-xs">
          <span className="font-semibold text-foreground">我的本表投稿 ({submissions.length})</span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="link"
              size="xs"
              className="px-0"
              onClick={onOpenAllSubmissions}
            >
              全部投稿记录
            </Button>
            <Button
              type="button"
              variant="link"
              size="xs"
              className="px-0 text-muted-foreground"
              onClick={onOpenStage}
            >
              已通过展示页
            </Button>
          </div>
        </div>

        {isLoading && submissions.length === 0 ? (
          <Skeleton className="h-12 w-full rounded-md" />
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto scrollbar-thin pr-1">
            {submissions.map((item) => {
              const cover = normalizeBiliCoverUrl(item.video.cover)
              const bvid = item.info.bvid ?? ''
              return (
                <div
                  key={bvid}
                  className="flex items-center gap-2.5 p-2 rounded-md border border-border bg-muted/20 text-xs"
                >
                  {cover ? (
                    <img
                      src={cover}
                      alt={item.video.title}
                      referrerPolicy="no-referrer"
                      className="w-16 aspect-video rounded-sm object-cover shrink-0 bg-muted"
                    />
                  ) : (
                    <div className="w-16 aspect-video rounded-sm bg-muted flex-center shrink-0 text-muted-foreground">
                      <Video className="size-4" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <StatusBadge tone={submissionStatusTone(item.info.status)}>
                        {submissionStatusLabel(item.info.status)}
                      </StatusBadge>
                      <a
                        href={buildBiliVideoUrl(bvid, item.info.page)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-foreground hover:text-primary truncate"
                      >
                        {item.video.title}
                      </a>
                    </div>
                    {item.info.status === VideoStatus.Rejected && item.info.rejectReason ? (
                      <div className="text-[11px] text-destructive">
                        拒绝理由：{item.info.rejectReason}
                      </div>
                    ) : null}
                  </div>

                  {item.info.status === VideoStatus.Pending ? (
                    <Popconfirm
                      title="撤回该推荐？"
                      description="撤回后可重新提交其他视频，确定撤回吗？"
                      confirmText="撤回"
                      destructive
                      onConfirm={() => onWithdraw(bvid)}
                    >
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        disabled={withdrawingBvid === bvid}
                        className="text-muted-foreground hover:text-destructive shrink-0"
                      >
                        <RotateCcw className="size-3" />
                        撤回
                      </Button>
                    </Popconfirm>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
