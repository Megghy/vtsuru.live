import {
  Badge,
  Button,
  confirm,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  StatMetric,
  SurfaceCard,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { CalendarClock, Copy, Edit3, ExternalLink, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { studioPost } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { getStudioOrigin } from './_helpers'

interface ScheduleItem {
  id: number
  dayIndex: number
  time: string
  title: string
  category: string
  note: string
}

const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const

const TEMPLATES = [
  { value: 'default', label: '标准周历卡片 (default)' },
  { value: 'compact-list', label: '紧凑时间线 (compact-list)' },
  { value: 'poster-grid', label: '海报宫格 (poster-grid)' },
  { value: 'broadcast', label: '节目单 HUD (broadcast)' },
] as const

const INITIAL_ITEMS: ScheduleItem[] = [
  {
    id: 1,
    dayIndex: 0,
    time: '20:00',
    title: '晚间歌回与弹幕点播',
    category: '歌回',
    note: '开启 SC 优先',
  },
  {
    id: 2,
    dayIndex: 2,
    time: '20:30',
    title: '棉花糖杂谈与日程预告',
    category: '杂谈',
    note: '提问箱公开回答',
  },
  {
    id: 3,
    dayIndex: 4,
    time: '21:00',
    title: '水友赛弹幕排队上车',
    category: '游戏',
    note: '4 人轮换',
  },
  {
    id: 4,
    dayIndex: 5,
    time: '19:30',
    title: '周末长歌回与新歌练习',
    category: '歌回',
    note: '附歌词叠加',
  },
]

export default function ScheduleManagePage() {
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const [items, setItems] = useState<ScheduleItem[]>(INITIAL_ITEMS)
  const [template, setTemplate] = useState(account?.settings.scheduleTemplate || 'default')
  const [syncing, setSyncing] = useState(false)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState({
    dayIndex: 0,
    time: '20:00',
    title: '',
    category: '歌回',
    note: '',
  })

  const publicUrl = `${getStudioOrigin()}/@${encodeURIComponent(account?.name || 'demo')}/schedule`

  const openCreate = (dayIndex = 0) => {
    setEditingId(null)
    setForm({ dayIndex, time: '20:00', title: '', category: '歌回', note: '' })
    setDialogOpen(true)
  }

  const openEdit = (item: ScheduleItem) => {
    setEditingId(item.id)
    setForm({
      dayIndex: item.dayIndex,
      time: item.time,
      title: item.title,
      category: item.category,
      note: item.note,
    })
    setDialogOpen(true)
  }

  const handleSaveItem = () => {
    const title = form.title.trim()
    if (!title) {
      toast.warning('请填写日程标题')
      return
    }
    const nextItem: ScheduleItem = {
      id: editingId ?? Date.now(),
      dayIndex: form.dayIndex,
      time: form.time.trim() || '20:00',
      title,
      category: form.category.trim() || '直播',
      note: form.note.trim(),
    }
    setItems((prev) =>
      editingId !== null
        ? prev.map((it) => (it.id === editingId ? nextItem : it))
        : [...prev, nextItem],
    )
    setDialogOpen(false)
    toast.success(editingId !== null ? '日程已更新' : '日程项已添加')
  }

  const handleDuplicate = (item: ScheduleItem) => {
    const nextDay = (item.dayIndex + 1) % 7
    setItems((prev) => [...prev, { ...item, id: Date.now(), dayIndex: nextDay }])
    toast.success(`已复制到${WEEKDAYS[nextDay] ?? '次日'}`)
  }

  const handleDelete = async (item: ScheduleItem) => {
    const ok = await confirm({
      title: `删除日程「${item.title}」？`,
      description: `${WEEKDAYS[item.dayIndex] ?? ''} ${item.time}`,
      confirmText: '确认删除',
      destructive: true,
    })
    if (!ok) return
    setItems((prev) => prev.filter((it) => it.id !== item.id))
    toast.success('已删除日程项')
  }

  const handleSyncBiliReserve = async () => {
    setSyncing(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/schedule/sync-bili-reserve')
      }
      toast.success('已同步 B 站直播预约列表')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '同步预约失败，请确认 B 站身份绑定')
    } finally {
      setSyncing(false)
    }
  }

  const handleTemplateChange = (nextVal: string) => {
    setTemplate(nextVal)
    patchLocalSettings('scheduleTemplate', nextVal)
    toast.success('已切换日程表展示模板')
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="日程表管理"
        description="按周编排开播计划，同步 B 站直播预约并在公开主页展示。"
        actions={
          <>
            <CopyButton
              text={publicUrl}
              label="复制日程页链接"
              toastMessage="日程页链接已复制"
            />
            <Button
              variant="outline"
              onClick={() => window.open(publicUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              预览公开页
            </Button>
            <Button
              variant="outline"
              disabled={syncing}
              onClick={() => void handleSyncBiliReserve()}
            >
              <RefreshCw className={`size-3.5 ${syncing ? 'animate-spin' : ''}`} />
              同步 B 站预约
            </Button>
            <Button
              variant="brand"
              onClick={() => openCreate(0)}
            >
              <Plus className="size-3.5" />
              新增日程
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_280px] gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <StatMetric
            label="本周排班场次"
            value={items.length}
            icon={<CalendarClock className="size-3.5" />}
          />
          <StatMetric
            label="覆盖天数"
            value={`${new Set(items.map((i) => i.dayIndex)).size} / 7 天`}
          />
          <StatMetric
            label="休息日"
            value={`${7 - new Set(items.map((i) => i.dayIndex)).size} 天`}
          />
        </div>

        <SurfaceCard
          padding="sm"
          className="flex flex-col justify-center"
        >
          <FormField label="公开展示模板">
            <Select
              value={template}
              onValueChange={(v) => {
                if (v) handleTemplateChange(v)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TEMPLATES.map((tpl) => (
                  <SelectItem
                    key={tpl.value}
                    value={tpl.value}
                  >
                    {tpl.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        </SurfaceCard>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {WEEKDAYS.map((dayLabel, dayIndex) => {
          const dayItems = items
            .filter((i) => i.dayIndex === dayIndex)
            .toSorted((a, b) => a.time.localeCompare(b.time))
          return (
            <SurfaceCard
              key={dayLabel}
              padding="md"
              className="flex flex-col gap-3"
            >
              <div className="flex-between border-b border-border/60 pb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-foreground">{dayLabel}</span>
                  <Badge variant={dayItems.length > 0 ? 'secondary' : 'outline'}>
                    {dayItems.length > 0 ? `${dayItems.length} 场` : '休息'}
                  </Badge>
                </div>
                <SimpleTooltip content={`在${dayLabel}新增日程`}>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`在${dayLabel}新增日程`}
                    onClick={() => openCreate(dayIndex)}
                  >
                    <Plus className="size-3.5" />
                  </Button>
                </SimpleTooltip>
              </div>

              {dayItems.length === 0 ? (
                <Empty
                  title="暂未安排直播"
                  className="py-4"
                />
              ) : (
                <div className="space-y-2">
                  {dayItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-md border border-border bg-muted/40 p-2.5 space-y-1.5"
                    >
                      <div className="flex-between gap-1">
                        <Badge
                          variant="outline"
                          className="font-mono"
                        >
                          {item.time}
                        </Badge>
                        <Badge variant="secondary">{item.category}</Badge>
                      </div>
                      <div className="text-xs font-medium text-foreground">{item.title}</div>
                      {item.note ? (
                        <div className="text-[11px] text-muted-foreground">{item.note}</div>
                      ) : null}
                      <div className="flex justify-end gap-1 pt-1">
                        <SimpleTooltip content="复制到次日">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="复制到次日"
                            onClick={() => handleDuplicate(item)}
                          >
                            <Copy className="size-3" />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content="编辑日程">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="编辑日程"
                            onClick={() => openEdit(item)}
                          >
                            <Edit3 className="size-3" />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content="删除日程">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="删除日程"
                            onClick={() => void handleDelete(item)}
                          >
                            <Trash2 className="size-3 text-destructive" />
                          </Button>
                        </SimpleTooltip>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SurfaceCard>
          )
        })}
      </div>

      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId !== null ? '编辑日程项' : '新增日程项'}</DialogTitle>
            <DialogDescription>设置开播星期、时间、分区分类与补充说明。</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <FormField label="星期">
                <Select
                  value={String(form.dayIndex)}
                  onValueChange={(v) => {
                    if (v !== null) setForm((f) => ({ ...f, dayIndex: Number(v) }))
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEKDAYS.map((label, idx) => (
                      <SelectItem
                        key={label}
                        value={String(idx)}
                      >
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="开播时间">
                <Input
                  value={form.time}
                  onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
                  placeholder="20:00"
                />
              </FormField>
            </div>
            <FormField
              label="直播主题"
              required
            >
              <Input
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="例如：晚间歌回点播场"
              />
            </FormField>
            <FormField label="内容分类">
              <Input
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                placeholder="歌回 / 杂谈 / 游戏 / 联动"
              />
            </FormField>
            <FormField label="备注说明">
              <Textarea
                rows={3}
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                placeholder="选填：联动嘉宾或互动说明"
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDialogOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              onClick={handleSaveItem}
            >
              保存日程
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
