import {
  Badge,
  Button,
  ColorPicker,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  toast,
} from '@vtsuru/ui'
import { useMemo, useState } from 'react'

import {
  getAllWeeksForYear,
  getCurrentYearAndWeek,
  TAG_COLOR_SWATCHES,
  WEEKDAYS,
  type ScheduleDayItem,
  type ScheduleWeekModel,
} from './types'

export interface ItemEditorState {
  dayIndex: number
  itemIndex: number | null
  title: string
  tag: string
  time: string
  tagColor: string
}

function ScheduleItemForm({
  initialState,
  existingTags,
  saving,
  onCancel,
  onSubmit,
}: {
  initialState: ItemEditorState
  existingTags: Array<{ tag: string; color: string }>
  saving: boolean
  onCancel: () => void
  onSubmit: (state: ItemEditorState) => Promise<void>
}) {
  const [form, setForm] = useState<ItemEditorState>(initialState)

  const handleSave = async () => {
    const title = form.title.trim()
    const tag = form.tag.trim()
    const time = form.time.trim()
    if (!title && !tag && !time) {
      toast.warning('请至少填写主题、标签或开播时间中的一项')
      return
    }
    if (time && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      toast.warning('时间格式应为 HH:mm，例如 20:00')
      return
    }
    await onSubmit({
      ...form,
      title,
      tag,
      time,
    })
  }

  return (
    <>
      <div className="space-y-3 py-1">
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
          <FormField label="开播时间 (HH:mm)">
            <Input
              type="time"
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
            maxLength={50}
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="例如：晚间歌回点播场（最多 50 字）"
          />
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label="分类标签 (最多 10 字)">
            <Input
              maxLength={10}
              value={form.tag}
              onChange={(e) => setForm((f) => ({ ...f, tag: e.target.value }))}
              placeholder="歌回 / 杂谈 / 游戏"
            />
          </FormField>
          <FormField label="标签颜色">
            <ColorPicker
              value={form.tagColor}
              onChange={(color) => setForm((f) => ({ ...f, tagColor: color }))}
            />
          </FormField>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {TAG_COLOR_SWATCHES.map((hex) => (
            <Button
              key={hex}
              size="xs"
              variant={form.tagColor.toUpperCase() === hex ? 'secondary' : 'outline'}
              onClick={() => setForm((f) => ({ ...f, tagColor: hex }))}
            >
              <span
                className="size-2.5 rounded-full inline-block"
                style={{ backgroundColor: hex }}
              />
              {hex}
            </Button>
          ))}
        </div>

        {existingTags.length > 0 ? (
          <FormField label="快捷复用已有标签">
            <div className="flex flex-wrap gap-1.5">
              {existingTags.slice(0, 8).map((item) => (
                <Button
                  key={`${item.tag}-${item.color}`}
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      tag: item.tag,
                      tagColor: item.color || f.tagColor,
                    }))
                  }
                >
                  <Badge
                    variant="secondary"
                    style={
                      item.color
                        ? { backgroundColor: `${item.color}22`, color: item.color }
                        : undefined
                    }
                  >
                    {item.tag}
                  </Badge>
                </Button>
              ))}
            </div>
          </FormField>
        ) : null}
      </div>
      <DialogFooter>
        <Button
          variant="outline"
          onClick={onCancel}
        >
          取消
        </Button>
        <Button
          variant="brand"
          disabled={saving}
          onClick={() => void handleSave()}
        >
          {saving ? '保存中...' : '保存日程'}
        </Button>
      </DialogFooter>
    </>
  )
}

export function ScheduleItemDialog({
  open,
  onOpenChange,
  initialState,
  existingTags,
  saving,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialState: ItemEditorState | null
  existingTags: Array<{ tag: string; color: string }>
  saving: boolean
  onSubmit: (state: ItemEditorState) => Promise<void>
}) {
  const effectiveInitial: ItemEditorState = initialState ?? {
    dayIndex: 0,
    itemIndex: null,
    title: '',
    tag: '',
    time: '20:00',
    tagColor: '#2080F0',
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {effectiveInitial.itemIndex !== null ? '编辑日程项' : '新增日程项'}
          </DialogTitle>
          <DialogDescription>设置开播星期、时间、分类标签与直播内容主题。</DialogDescription>
        </DialogHeader>
        {open ? (
          <ScheduleItemForm
            key={`${effectiveInitial.dayIndex}-${effectiveInitial.itemIndex ?? 'new'}-${effectiveInitial.title}`}
            initialState={effectiveInitial}
            existingTags={existingTags}
            saving={saving}
            onCancel={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

export function AddWeekDialog({
  open,
  onOpenChange,
  schedules,
  saving,
  onCreateWeek,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  schedules: ScheduleWeekModel[]
  saving: boolean
  onCreateWeek: (year: number, week: number) => Promise<void>
}) {
  const current = useMemo(() => getCurrentYearAndWeek(), [])
  const [year, setYear] = useState(String(current.year))
  const [week, setWeek] = useState(String(current.week))

  const weekOptions = useMemo(() => {
    const yr = Number(year)
    return getAllWeeksForYear(yr).map((meta) => {
      const exists = schedules.some((s) => s.year === yr && s.week === meta.week)
      return {
        value: String(meta.week),
        label: `${exists ? '(已安排) ' : ''}第${meta.week}周 (${meta.rangeLabel})`,
        disabled: exists,
      }
    })
  }, [schedules, year])

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>添加周程</DialogTitle>
          <DialogDescription>选择年份和未安排的周次以创建新的一周日程表。</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <FormField label="年份">
            <Select
              value={year}
              onValueChange={(v) => {
                if (v) setYear(v)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[current.year - 1, current.year, current.year + 1].map((yr) => (
                  <SelectItem
                    key={yr}
                    value={String(yr)}
                  >
                    {yr}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="第几周">
            <Select
              value={week}
              onValueChange={(v) => {
                if (v) setWeek(v)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {weekOptions.map((opt) => (
                  <SelectItem
                    key={opt.value}
                    value={opt.value}
                    disabled={opt.disabled}
                  >
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            variant="brand"
            disabled={saving}
            onClick={() => void onCreateWeek(Number(year), Number(week))}
          >
            {saving ? '创建中...' : '创建周程'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CopyWeekForm({
  sourceWeek,
  schedules,
  saving,
  onCancel,
  onCopyWeek,
}: {
  sourceWeek: { year: number; week: number }
  schedules: ScheduleWeekModel[]
  saving: boolean
  onCancel: () => void
  onCopyWeek: (params: {
    targetYear: number
    targetWeek: number
    mode: 'merge' | 'replace'
  }) => Promise<void>
}) {
  const current = useMemo(() => getCurrentYearAndWeek(), [])
  const [targetYear, setTargetYear] = useState(String(sourceWeek.year))
  const [targetWeek, setTargetWeek] = useState(String(Math.min(53, sourceWeek.week + 1)))
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')

  const weekOptions = useMemo(() => {
    const yr = Number(targetYear)
    return getAllWeeksForYear(yr).map((meta) => {
      const exists = schedules.some((s) => s.year === yr && s.week === meta.week)
      return {
        value: String(meta.week),
        label: `${exists ? '(已有行程) ' : ''}第${meta.week}周 (${meta.rangeLabel})`,
      }
    })
  }, [schedules, targetYear])

  return (
    <>
      <div className="space-y-3 py-1">
        <FormField label="目标年份">
          <Select
            value={targetYear}
            onValueChange={(v) => {
              if (v) setTargetYear(v)
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[current.year - 1, current.year, current.year + 1].map((yr) => (
                <SelectItem
                  key={yr}
                  value={String(yr)}
                >
                  {yr}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="目标周次">
          <Select
            value={targetWeek}
            onValueChange={(v) => {
              if (v) setTargetWeek(v)
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {weekOptions.map((opt) => (
                <SelectItem
                  key={opt.value}
                  value={opt.value}
                >
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="复制方式">
          <Select
            value={mode}
            onValueChange={(v) => {
              if (v === 'merge' || v === 'replace') setMode(v)
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="merge">合并（保留目标周已有行程）</SelectItem>
              <SelectItem value="replace">替换（覆盖目标周手工行程）</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>
      <DialogFooter>
        <Button
          variant="outline"
          onClick={onCancel}
        >
          取消
        </Button>
        <Button
          variant="brand"
          disabled={saving}
          onClick={() =>
            void onCopyWeek({
              targetYear: Number(targetYear),
              targetWeek: Number(targetWeek),
              mode,
            })
          }
        >
          {saving ? '复制中...' : '确认复制'}
        </Button>
      </DialogFooter>
    </>
  )
}

export function CopyWeekDialog({
  open,
  onOpenChange,
  sourceWeek,
  schedules,
  saving,
  onCopyWeek,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sourceWeek: { year: number; week: number }
  schedules: ScheduleWeekModel[]
  saving: boolean
  onCopyWeek: (params: {
    targetYear: number
    targetWeek: number
    mode: 'merge' | 'replace'
  }) => Promise<void>
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>跨周复制日程</DialogTitle>
          <DialogDescription>
            将 {sourceWeek.year} 年第 {sourceWeek.week} 周的手工行程复制到目标周（不影响 B
            站预约同步）。
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <CopyWeekForm
            key={`${sourceWeek.year}-${sourceWeek.week}`}
            sourceWeek={sourceWeek}
            schedules={schedules}
            saving={saving}
            onCancel={() => onOpenChange(false)}
            onCopyWeek={onCopyWeek}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

export function BatchAddScheduleDialog({
  open,
  onOpenChange,
  saving,
  onBatchAdd,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  saving: boolean
  onBatchAdd: (params: {
    year: number
    weekFrom: number
    weekTo: number
    dayIndex: number
    item: ScheduleDayItem
  }) => Promise<void>
}) {
  const current = useMemo(() => getCurrentYearAndWeek(), [])
  const [year, setYear] = useState(String(current.year))
  const [dayIndex, setDayIndex] = useState('0')
  const [weekFrom, setWeekFrom] = useState(String(current.week))
  const [weekTo, setWeekTo] = useState(String(current.week + 2))
  const [tag, setTag] = useState('歌回')
  const [title, setTitle] = useState('')
  const [time, setTime] = useState('20:00')
  const [tagColor, setTagColor] = useState('#2080F0')

  const weekOptions = useMemo(() => {
    const yr = Number(year)
    return getAllWeeksForYear(yr).map((meta) => ({
      value: String(meta.week),
      label: `第${meta.week}周 (${meta.rangeLabel})`,
    }))
  }, [year])

  const handleConfirm = async () => {
    const fromW = Number(weekFrom)
    const toW = Number(weekTo)
    if (toW < fromW) {
      toast.warning('结束周不能小于开始周')
      return
    }
    if (!title.trim() && !tag.trim() && !time.trim()) {
      toast.warning('请至少填写主题、标签或时间中的一项')
      return
    }
    if (time.trim() && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time.trim())) {
      toast.warning('时间格式应为 HH:mm')
      return
    }
    await onBatchAdd({
      year: Number(year),
      weekFrom: fromW,
      weekTo: toW,
      dayIndex: Number(dayIndex),
      item: {
        id: null,
        title: title.trim() || null,
        tag: tag.trim() || null,
        time: time.trim() || null,
        tagColor,
      },
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>批量添加固定行程</DialogTitle>
          <DialogDescription>
            一次性将同一条直播安排写入连续多周的同一天（未创建的周程会自动初始化）。
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="年份">
              <Select
                value={year}
                onValueChange={(v) => {
                  if (v) setYear(v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[current.year, current.year + 1].map((yr) => (
                    <SelectItem
                      key={yr}
                      value={String(yr)}
                    >
                      {yr}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="星期">
              <Select
                value={dayIndex}
                onValueChange={(v) => {
                  if (v !== null) setDayIndex(v)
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
          </div>

          <FormField label="连续周范围">
            <div className="flex items-center gap-2">
              <Select
                value={weekFrom}
                onValueChange={(v) => {
                  if (v) setWeekFrom(v)
                }}
              >
                <SelectTrigger className="flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {weekOptions.map((w) => (
                    <SelectItem
                      key={w.value}
                      value={w.value}
                    >
                      {w.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-xs text-muted-foreground">至</span>
              <Select
                value={weekTo}
                onValueChange={(v) => {
                  if (v) setWeekTo(v)
                }}
              >
                <SelectTrigger className="flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {weekOptions.map((w) => (
                    <SelectItem
                      key={w.value}
                      value={w.value}
                    >
                      {w.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </FormField>

          <Separator />

          <FormField label="直播主题">
            <Input
              maxLength={50}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：固定周三棉花糖杂谈"
            />
          </FormField>

          <div className="grid grid-cols-3 gap-3">
            <FormField label="标签">
              <Input
                maxLength={10}
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="杂谈"
              />
            </FormField>
            <FormField label="时间">
              <Input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </FormField>
            <FormField label="颜色">
              <ColorPicker
                value={tagColor}
                onChange={setTagColor}
              />
            </FormField>
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            variant="brand"
            disabled={saving}
            onClick={() => void handleConfirm()}
          >
            {saving ? '写入中...' : '批量添加'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
