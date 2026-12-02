import { useQuery } from '@tanstack/react-query'
import { getDefaultApiEndpoints } from '@vtsuru/api'
import { CopyButton, Spin, SurfaceCard } from '@vtsuru/ui'
import { Calendar, Rss } from 'lucide-react'

import { scheduleQueryOptions } from '../api/public-queries'
import { ScheduleWeekBoard } from '../components/ScheduleWeekBoard'
import { usePublicPage } from '../context/public-page-context'

function SchedulePage() {
  const { userInfo, isDemoFallback } = usePublicPage()
  const query = useQuery(scheduleQueryOptions(userInfo.id, isDemoFallback))

  const apiOrigin = getDefaultApiEndpoints().origin.replace(/\/+$/, '')
  const icsSubscribeUrl = `${apiOrigin}/api/schedule/${encodeURIComponent(String(userInfo.id))}.ics`
  const streamerName = userInfo.streamerInfo?.name || userInfo.name
  const shareUrl = typeof window !== 'undefined' ? window.location.href : ''

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="min-w-0">
        <h1 className="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
          <Calendar className="size-5 text-primary" />
          <span>直播日程表</span>
        </h1>
        <p className="m-0 mt-0.5 text-xs text-muted-foreground">
          查看主播多周直播排班与开播时段，今日日程已高亮提示。
        </p>
      </div>

      <SurfaceCard>
        {query.isLoading ? (
          <div className="flex-center py-12">
            <Spin label="加载直播日程..." />
          </div>
        ) : (
          <ScheduleWeekBoard
            weeks={query.data ?? []}
            reserve={userInfo.liveReserve}
            streamerName={streamerName}
            showIcsAction
          />
        )}
      </SurfaceCard>

      {/* 订阅与分享操作置于正文底部，不抢占主日程表视觉 */}
      <SurfaceCard className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <Rss className="size-4 shrink-0 text-primary" />
          <div className="min-w-0">
            <div className="font-medium text-foreground">日历订阅与分享</div>
            <div className="truncate text-[11px]">
              将 ICS 链接添加至系统日历，自动同步最新排班变更
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton
            text={icsSubscribeUrl}
            size="xs"
            label="复制 ICS 订阅链接"
            copiedLabel="已复制订阅链接"
            toastMessage="已复制 ICS 日历订阅链接"
          />
          {shareUrl && (
            <CopyButton
              text={shareUrl}
              size="xs"
              variant="outline"
              label="分享日程链接"
              copiedLabel="已复制链接"
              toastMessage="已复制日程页分享链接"
            />
          )}
        </div>
      </SurfaceCard>
    </div>
  )
}

export default SchedulePage
