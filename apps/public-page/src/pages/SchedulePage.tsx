import { useQuery } from '@tanstack/react-query'
import { getDefaultApiEndpoints } from '@vtsuru/api'
import { CopyButton, Spin, SurfaceCard } from '@vtsuru/ui'
import { Calendar } from 'lucide-react'

import { scheduleQueryOptions } from '../api/public-queries'
import { ScheduleWeekBoard } from '../components/ScheduleWeekBoard'
import { usePublicPage } from '../context/public-page-context'

function SchedulePage() {
  const { userInfo, isDemoFallback } = usePublicPage()
  const query = useQuery(scheduleQueryOptions(userInfo.id, isDemoFallback))

  const apiOrigin = getDefaultApiEndpoints().origin.replace(/\/+$/, '')
  const icsSubscribeUrl = `${apiOrigin}/api/schedule/ics?id=${encodeURIComponent(String(userInfo.id))}`
  const streamerName = userInfo.streamerInfo?.name || userInfo.name

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="min-w-0">
        <h1 className="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
          <Calendar className="size-5 text-primary" />
          <span>直播日程表</span>
        </h1>
        <p className="m-0 mt-0.5 text-xs text-muted-foreground">
          查看本周排班安排，支持将日程导出或订阅至系统日历。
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
            extraActions={
              <CopyButton
                text={icsSubscribeUrl}
                size="xs"
                label="复制 ICS 订阅链接"
                copiedLabel="已复制订阅链接"
                toastMessage="已复制 ICS 日历订阅链接"
              />
            }
          />
        )}
      </SurfaceCard>
    </div>
  )
}

export default SchedulePage
