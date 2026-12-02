import { useQuery } from '@tanstack/react-query'
import { Badge, CopyButton, Empty, Progress, Spin, StatMetric, SurfaceCard } from '@vtsuru/ui'
import { Calendar, Clock, Film, Video } from 'lucide-react'

import { fetchPublicVideoCollects } from '../api/public-queries'
import { usePublicPage } from '../context/public-page-context'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatDate(ts: number): string {
  const date = new Date(ts < 1e12 ? ts * 1000 : ts)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec} 秒`
  const min = Math.floor(sec / 60)
  const rem = sec % 60
  return rem > 0 ? `${min} 分 ${rem} 秒` : `${min} 分钟`
}

function VideoCollectPage() {
  const { userInfo, isDemoFallback } = usePublicPage()
  const query = useQuery({
    queryKey: ['public-page', 'video-collects', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicVideoCollects(userInfo.id, isDemoFallback, signal),
  })

  const items = query.data ?? []

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="min-w-0">
        <h1 className="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
          <Video className="size-5 text-primary" />
          <span>视频征集</span>
        </h1>
        <p className="m-0 mt-0.5 text-xs text-muted-foreground">
          查看当前正在进行的二创、切片或活动投稿征集及作品要求。
        </p>
      </div>

      {query.isLoading ? (
        <div className="flex-center py-12">
          <Spin label="加载视频征集活动..." />
        </div>
      ) : items.length === 0 ? (
        <Empty
          icon={<Video className="size-5" />}
          title="暂无进行中的视频征集"
          description="主播目前没有开启公开视频征集活动。"
        />
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((item) => {
            const pct =
              item.maxVideoCount > 0
                ? Math.min(100, Math.round((item.videoCount / item.maxVideoCount) * 100))
                : 0
            return (
              <SurfaceCard
                key={item.id}
                padding="lg"
                className="space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="m-0 text-base font-bold text-foreground">{item.name}</h2>
                      <Badge variant={item.isFinish ? 'secondary' : 'default'}>
                        {item.isFinish ? '已截止' : '征集中'}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="size-3" />
                        {formatDate(item.startAt)} 至 {formatDate(item.endAt)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" />
                        时长 {formatDuration(item.minVideoDuration)} -{' '}
                        {formatDuration(item.maxVideoDuration)}
                      </span>
                    </div>
                  </div>
                  {item.shortId && (
                    <CopyButton
                      text={item.shortId}
                      size="xs"
                      label={`活动码 ${item.shortId}`}
                      copiedLabel="已复制活动码"
                      toastMessage={`已复制活动码：${item.shortId}`}
                    />
                  )}
                </div>

                {item.description && (
                  <p className="m-0 whitespace-pre-wrap text-xs leading-relaxed text-foreground/90">
                    {item.description}
                  </p>
                )}

                <div className="space-y-1.5">
                  <div className="flex-between text-xs">
                    <span className="text-muted-foreground">投稿进度</span>
                    <span className="font-medium text-foreground tabular-nums">
                      {item.videoCount} / {item.maxVideoCount} 个作品 ({pct}%)
                    </span>
                  </div>
                  <Progress value={pct} />
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <StatMetric
                    label="每人最多投稿"
                    value={`${item.maxVideoPerUser} 个`}
                    icon={<Film className="size-3.5" />}
                  />
                  <StatMetric
                    label="游客投稿"
                    value={item.allowUnregisteredUser ? '允许免登录' : '需登录账号'}
                  />
                  <StatMetric
                    label="作品说明"
                    value={item.requireDescription ? '必填说明' : '选填说明'}
                  />
                </div>

                {item.allowedPartitions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-3">
                    <span className="text-[11px] text-muted-foreground">允许分区：</span>
                    {item.allowedPartitions.map((part) => (
                      <Badge
                        key={part}
                        variant="secondary"
                      >
                        {part}
                      </Badge>
                    ))}
                  </div>
                )}
              </SurfaceCard>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default VideoCollectPage
