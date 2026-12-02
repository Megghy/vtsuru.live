import {
  Badge,
  Button,
  Checkbox,
  Empty,
  Input,
  Popconfirm,
  Progress,
  SimpleTooltip,
  cn,
  toast,
} from '@vtsuru/ui'
import { CalendarPlus, ClipboardCheck, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { apiGet, getIsoWeekOrder, hasAuthToken } from '../api'
import { INITIAL_CHECKLIST } from '../demoStream'

interface ChecklistEntry {
  id: string
  label: string
  group: string
  checked: boolean
}

interface ScheduleDayItem {
  id?: string | null
  title?: string | null
  tag?: string | null
  time?: string | null
}

interface ScheduleWeekDto {
  year: number
  week: number
  days?: ScheduleDayItem[][]
}

const STORAGE_KEY = 'vtsuru:live-dashboard:checklist:v1'

function loadChecklist(): ChecklistEntry[] {
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as ChecklistEntry[]
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
    } catch {
      // 忽略解析异常
    }
  }
  return INITIAL_CHECKLIST.map((item) => ({ ...item }))
}

export function ChecklistPanel({
  accountId,
  isDemoMode,
}: {
  accountId?: number
  isDemoMode: boolean
}) {
  const [items, setItems] = useState<ChecklistEntry[]>(loadChecklist)
  const [draft, setDraft] = useState('')
  const [importing, setImporting] = useState(false)

  useEffect(() => {
    if (typeof localStorage === 'undefined') return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    } catch {
      // 忽略存储限制
    }
  }, [items])

  const completed = items.filter((item) => item.checked).length
  const pct = items.length > 0 ? Math.round((completed / items.length) * 100) : 0

  const handleAdd = () => {
    const label = draft.trim()
    if (!label) return
    setItems((prev) => [
      ...prev,
      { id: `chk-${Date.now()}`, label, group: '自定义', checked: false },
    ])
    setDraft('')
  }

  const handleImportSchedule = async () => {
    if (importing) return
    if (isDemoMode || !hasAuthToken() || !accountId) {
      const demoSchedule: ChecklistEntry[] = [
        { id: `sched-${Date.now()}-1`, label: '20:00 歌回开场杂谈', group: '日程', checked: false },
        {
          id: `sched-${Date.now()}-2`,
          label: '21:30 提问箱读棉互动',
          group: '日程',
          checked: false,
        },
      ]
      setItems((prev) => {
        const existing = new Set(prev.map((i) => i.label))
        const added = demoSchedule.filter((d) => !existing.has(d.label))
        return [...prev, ...added]
      })
      toast.success('已导入今日直播日程条目')
      return
    }

    setImporting(true)
    try {
      const weeks = await apiGet<ScheduleWeekDto[]>('/api/schedule/get', {
        id: String(accountId),
      })
      const now = new Date()
      const { year, week } = getIsoWeekOrder(now)
      const targetOrder = year * 100 + week
      const currentWeek = weeks.find((w) => w.year * 100 + w.week === targetOrder) ?? weeks[0]
      if (!currentWeek || !Array.isArray(currentWeek.days)) {
        toast.info('本周暂无日程表内容')
        return
      }
      const dayIdx = (now.getDay() + 6) % 7
      const todayItems = currentWeek.days[dayIdx] ?? []
      if (todayItems.length === 0) {
        toast.info('今日日程表暂无安排条目')
        return
      }
      const existingLabels = new Set(items.map((i) => i.label))
      const appended: ChecklistEntry[] = []
      for (const entry of todayItems) {
        const label = [entry.time, entry.title].filter(Boolean).join(' ').trim()
        if (!label || existingLabels.has(label)) continue
        appended.push({
          id: `sched-${Date.now()}-${appended.length}`,
          label,
          group: entry.tag || '日程',
          checked: false,
        })
      }
      if (appended.length === 0) {
        toast.info('今日日程条目已在清单中')
        return
      }
      setItems((prev) => [...prev, ...appended])
      toast.success(`已导入 ${appended.length} 条今日日程`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导入日程失败')
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 p-2.5 text-xs">
      <div className="flex-between gap-2">
        <span className="tabular-nums text-muted-foreground">
          已完成 {completed}/{items.length} ({pct}%)
        </span>
        <div className="flex items-center gap-1">
          <SimpleTooltip content="导入今日日程表条目">
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={importing}
              onClick={() => void handleImportSchedule()}
              aria-label="导入今日日程"
            >
              <CalendarPlus />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="全部取消勾选">
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => setItems((prev) => prev.map((item) => ({ ...item, checked: false })))}
              aria-label="重置勾选"
            >
              <RotateCcw />
            </Button>
          </SimpleTooltip>
          {completed > 0 && (
            <Popconfirm
              title={`确定清除已勾选的 ${completed} 条核对项？`}
              onConfirm={() => setItems((prev) => prev.filter((item) => !item.checked))}
            >
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="清除已完成项"
              >
                <Trash2 className="text-destructive" />
              </Button>
            </Popconfirm>
          )}
        </div>
      </div>

      <Progress value={pct} />

      <div className="flex items-center gap-1.5">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleAdd()
          }}
          placeholder="添加本场话题、口播或开播核对项..."
        />
        <Button
          variant="outline"
          size="sm"
          disabled={!draft.trim()}
          onClick={handleAdd}
        >
          <Plus />
          添加
        </Button>
      </div>

      <div className="scrollbar-thin flex-1 space-y-1.5 overflow-y-auto">
        {items.length === 0 ? (
          <Empty
            icon={<ClipboardCheck className="size-5" />}
            title="核对清单为空"
          />
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="group flex items-center gap-2 rounded-md border border-border/60 px-2.5 py-2"
            >
              <Checkbox
                checked={item.checked}
                onCheckedChange={(checked) =>
                  setItems((prev) =>
                    prev.map((row) =>
                      row.id === item.id ? { ...row, checked: Boolean(checked) } : row,
                    ),
                  )
                }
              />
              <Badge
                variant="outline"
                size="xs"
              >
                {item.group}
              </Badge>
              <span
                className={cn(
                  'min-w-0 flex-1 truncate text-foreground',
                  item.checked && 'text-muted-foreground line-through',
                )}
              >
                {item.label}
              </span>
              <Button
                variant="ghost"
                size="icon-xs"
                className="opacity-0 transition-opacity group-hover:opacity-100"
                onClick={() => setItems((prev) => prev.filter((row) => row.id !== item.id))}
                aria-label="删除条目"
              >
                <X />
              </Button>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
