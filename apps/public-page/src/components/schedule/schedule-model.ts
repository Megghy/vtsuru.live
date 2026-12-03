import { queryOptions } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import type { ResponseBiliLiveReserveItem } from '@vtsuru/api/generated'
import { getApiUserConfigGetUser } from '@vtsuru/api/generated/config'
import { getApiScheduleBiliReserve } from '@vtsuru/api/generated/schedule'
import { asRecord } from '@vtsuru/shared'
import { scheduleConfigName, weekKey, type ScheduleTemplateId } from '@vtsuru/ui/schedule'

import type { PublicScheduleWeek } from '../../api/types'

export function scheduleConfigOptions(
  template: ScheduleTemplateId,
  userId: number,
  isDemo: boolean,
) {
  const name = scheduleConfigName(template)
  return queryOptions({
    queryKey: ['public-page', 'schedule-config', userId, name],
    enabled: Boolean(name) && !isDemo,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const response = await getApiUserConfigGetUser({ id: userId, name: name! }, { signal })
      if (response.code === 404) return {}
      const raw = unwrapOk(response, '日程模板配置加载失败')
      return asRecord(raw ? JSON.parse(raw) : null)
    },
  })
}

export function scheduleReserveOptions(userId: number, isDemo: boolean) {
  return queryOptions({
    queryKey: ['public-page', 'schedule-reserve', userId],
    enabled: !isDemo,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const response = await getApiScheduleBiliReserve({ id: String(userId) }, { signal })
      if (response.code === 404) return null
      return unwrapOk(response, 'B站预约加载失败')
    },
  })
}

const RESERVE_TAG = '预约'
const RESERVE_TAG_COLOR = '#FB7299'

export function mergeScheduleReserves(
  weeks: PublicScheduleWeek[],
  items: ResponseBiliLiveReserveItem[],
) {
  if (!items.length) return weeks
  const byWeek = new Map(
    weeks.map((week) => [weekKey(week), { ...week, days: week.days.map((day) => [...day]) }]),
  )
  for (const item of items) {
    if (item.planStart < Date.now() / 1000 - 7200 || item.dayOfWeek < 0 || item.dayOfWeek > 6)
      continue
    const key = weekKey(item)
    const week = byWeek.get(key) ?? {
      year: item.year,
      week: item.week,
      days: Array.from({ length: 7 }, () => []),
    }
    const entries = (week.days[item.dayOfWeek] ??= [])
    if (
      !entries.some(
        (entry) =>
          entry.id === `bili-${item.sid}` ||
          (entry.tag === RESERVE_TAG && entry.title === item.title && entry.time === item.time),
      )
    ) {
      entries.push({
        id: `bili-${item.sid}`,
        title: item.title,
        time: item.time,
        tag: RESERVE_TAG,
        tagColor: RESERVE_TAG_COLOR,
      })
    }
    byWeek.set(key, week)
  }
  return [...byWeek.values()].sort((a, b) => b.year - a.year || b.week - a.week)
}
