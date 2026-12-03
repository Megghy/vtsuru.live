import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '../primitives/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../primitives/select'
import {
  dayOfWeek,
  localDateKey,
  type ScheduleTemplateId,
  type ResolveScheduleAsset,
  type SchedulePosterWeek,
  weekDateRange,
  weekKey,
} from './schedule-model'
import { DefaultSchedule, SchedulePoster } from './SchedulePoster'

interface SchedulePosterPreviewProps {
  template: ScheduleTemplateId
  config: Record<string, unknown>
  resolveFileUrl: ResolveScheduleAsset
  weeks: SchedulePosterWeek[]
  name: string
  avatar: string
  initialWeek?: string
  showDownload?: boolean
}

async function downloadPoster(node: HTMLElement, filename: string) {
  const { snapdom } = await import('@zumer/snapdom')
  await document.fonts.ready
  const blob = await snapdom.toBlob(node, {
    backgroundColor: null,
    type: 'png',
    embedFonts: true,
    dpr: Math.max(window.devicePixelRatio, 2),
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function SchedulePosterPreview({
  template,
  config,
  resolveFileUrl,
  weeks,
  name,
  avatar,
  initialWeek,
  showDownload = true,
}: SchedulePosterPreviewProps) {
  const posterRef = useRef<HTMLElement>(null)
  const [selectedWeek, setSelectedWeek] = useState(initialWeek)
  const [isSaving, setIsSaving] = useState(false)
  const [now] = useState(() => new Date())
  const ordered = weeks.toSorted((a, b) => a.year - b.year || a.week - b.week)
  const today = localDateKey(now)
  const active =
    ordered.find((week) => weekKey(week) === selectedWeek) ??
    ordered.find(
      (week) => dayOfWeek(week).getTime() <= today && dayOfWeek(week, 6).getTime() >= today,
    ) ??
    weeks[0]
  const index = active ? ordered.indexOf(active) : -1
  const items = ordered.map((week) => ({
    value: weekKey(week),
    label: `${week.year} 年第 ${week.week} 周 · ${weekDateRange(week)}`,
  }))

  const changeWeek = (offset: number) => {
    const week = ordered[index + offset]
    if (week) setSelectedWeek(weekKey(week))
  }

  const save = async () => {
    if (!posterRef.current || isSaving) return
    setIsSaving(true)
    try {
      const safeName = name.replace(/[<>:"/\\|?*]/g, '_')
      await downloadPoster(
        posterRef.current,
        `直播日程_${active ? weekKey(active) : '本周'}_${safeName}.png`,
      )
    } catch {
      toast.error('保存图片失败，请重试')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="flex min-w-0 flex-col gap-3">
      <nav
        aria-label="日程周次与导出"
        data-site-surface="bar"
        className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-border bg-card p-2 text-card-foreground"
      >
        {active && (
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="上一周"
              disabled={index <= 0 || isSaving}
              onClick={() => changeWeek(-1)}
            >
              <ChevronLeft />
            </Button>
            <Select
              items={items}
              value={weekKey(active)}
              disabled={isSaving}
              onValueChange={(value) => {
                if (value) setSelectedWeek(value)
              }}
            >
              <SelectTrigger
                aria-label="选择日程周次"
                className="max-w-full"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {items.map(({ value, label }) => (
                  <SelectItem
                    value={value}
                    key={value}
                  >
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="下一周"
              disabled={index >= ordered.length - 1 || isSaving}
              onClick={() => changeWeek(1)}
            >
              <ChevronRight />
            </Button>
          </div>
        )}
        {showDownload && (
          <Button
            type="button"
            variant="outline"
            disabled={isSaving || !active}
            onClick={() => void save()}
          >
            <Download />
            {isSaving ? '正在生成…' : '保存图片'}
          </Button>
        )}
      </nav>
      {template === 'default' ? (
        <DefaultSchedule
          weeks={active ? [active] : []}
          name={name}
          posterRef={posterRef}
        />
      ) : (
        <SchedulePoster
          template={template}
          config={config}
          resolveFileUrl={resolveFileUrl}
          name={name}
          avatar={avatar}
          week={active}
          posterRef={posterRef}
        />
      )}
    </section>
  )
}
