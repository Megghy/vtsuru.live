import { useQuery } from '@tanstack/react-query'
import { getDefaultApiEndpoints } from '@vtsuru/api'
import { getGetApiScheduleIdIcsUrl } from '@vtsuru/api/generated/schedule'
import { Alert, AlertDescription, CopyButton, Spin, SurfaceCard } from '@vtsuru/ui'
import {
  DefaultSchedule,
  resolveScheduleTemplate,
  SchedulePosterPreview,
} from '@vtsuru/ui/schedule'
import { Radio, Rss } from 'lucide-react'
import { useMemo } from 'react'

import { resolveFileUrl, scheduleQueryOptions } from '../api/public-queries'
import {
  mergeScheduleReserves,
  scheduleConfigOptions,
  scheduleReserveOptions,
} from '../components/schedule/schedule-model'
import { usePublicPage } from '../context/public-page-context'

export default function SchedulePage() {
  const { userInfo, biliInfo, isDemoFallback, searchParams } = usePublicPage()
  const template = resolveScheduleTemplate(
    searchParams.scheduleTemplate ??
      searchParams.template ??
      userInfo.extra?.templateTypes?.schedule,
  )
  const schedule = useQuery(scheduleQueryOptions(userInfo.id, isDemoFallback))
  const config = useQuery(scheduleConfigOptions(template, userInfo.id, isDemoFallback))
  const reserve = useQuery(scheduleReserveOptions(userInfo.id, isDemoFallback))
  const weeks = useMemo(() => {
    const data = schedule.data ?? []
    return reserve.data?.syncEnabled ? mergeScheduleReserves(data, reserve.data.items) : data
  }, [schedule.data, reserve.data])
  const reserveItems = reserve.data?.items ?? (userInfo.liveReserve ? [userInfo.liveReserve] : [])
  const streamerName = userInfo.streamerInfo?.name || userInfo.name
  const avatar = userInfo.faceUrl || userInfo.streamerInfo?.faceUrl || biliInfo?.face || ''
  const shareUrl = typeof window !== 'undefined' ? window.location.href : ''
  const icsSubscribeUrl = new URL(
    getGetApiScheduleIdIcsUrl(encodeURIComponent(String(userInfo.id))),
    getDefaultApiEndpoints().origin,
  ).toString()

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[var(--vtsuru-page-max-width,1180px)] flex-col gap-4">
      {reserveItems.length > 0 && (
        <SurfaceCard>
          <h2 className="m-0 flex items-center gap-2 text-sm font-semibold">
            <Radio className="size-4 text-primary" /> B站直播预约
          </h2>
          <ul className="m-0 mt-2 list-none space-y-1 p-0">
            {reserveItems.map((item) => (
              <li
                key={item.sid}
                className="flex min-w-0 flex-wrap items-center gap-x-3 text-sm break-words"
              >
                <strong className="min-w-0">{item.title}</strong>
                <time className="tabular-nums text-muted-foreground">
                  {new Date(item.planStart * 1000).toLocaleString('zh-CN', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </time>
              </li>
            ))}
          </ul>
        </SurfaceCard>
      )}
      {config.isError && (
        <Alert>
          <AlertDescription>日程模板配置加载失败，已使用模板默认样式。</AlertDescription>
        </Alert>
      )}
      {schedule.isLoading || config.isLoading ? (
        <div className="flex-center py-12">
          <Spin label="加载直播日程…" />
        </div>
      ) : schedule.isError ? (
        <Alert>
          <AlertDescription>直播日程加载失败，请刷新页面重试。</AlertDescription>
        </Alert>
      ) : template === 'default' ? (
        <DefaultSchedule
          weeks={weeks}
          name={streamerName}
        />
      ) : (
        <SchedulePosterPreview
          key={userInfo.id}
          template={template}
          config={config.data ?? {}}
          resolveFileUrl={resolveFileUrl}
          weeks={weeks}
          name={streamerName}
          avatar={avatar}
        />
      )}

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
