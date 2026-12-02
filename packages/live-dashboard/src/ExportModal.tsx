import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  RadioGroup,
  RadioGroupItem,
  toast,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import { Download, FileSpreadsheet, FileText, FileJson, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'

import {
  exportEventsToCsv,
  exportEventsToJson,
  exportEventsToXlsx,
  importEventsFromJson,
  queryPersistedEventsInRange,
  triggerTextDownload,
} from './db'
import type { DashboardEvent, DashboardMarker } from './types'

type RangePreset = 'session' | 'today' | '1h' | 'all' | 'custom'
type ExportFormat = 'json' | 'csv' | 'xlsx'

export interface ExportModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessionEvents: readonly DashboardEvent[]
  markers: readonly DashboardMarker[]
  persistToDb: boolean
  onImportedEvents?: (events: DashboardEvent[]) => void
}

export function ExportModal({
  open,
  onOpenChange,
  sessionEvents,
  markers,
  persistToDb,
  onImportedEvents,
}: ExportModalProps) {
  const [range, setRange] = useState<RangePreset>('session')
  const [format, setFormat] = useState<ExportFormat>('xlsx')
  const [customStart, setCustomStart] = useState(() =>
    dayjs().startOf('day').format('YYYY-MM-DDTHH:mm'),
  )
  const [customEnd, setCustomEnd] = useState(() => dayjs().format('YYYY-MM-DDTHH:mm'))
  const [dbPreviewCount, setDbPreviewCount] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [nowSnapshot, setNowSnapshot] = useState(() => Date.now())
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) setNowSnapshot(Date.now())
    onOpenChange(nextOpen)
  }

  const resolvedBounds = useMemo(() => {
    switch (range) {
      case '1h':
        return { start: nowSnapshot - 3_600_000, end: nowSnapshot }
      case 'today':
        return { start: dayjs(nowSnapshot).startOf('day').valueOf(), end: nowSnapshot }
      case 'all':
        return { start: 0, end: nowSnapshot + 86_400_000 }
      case 'custom': {
        const s = dayjs(customStart).valueOf()
        const e = dayjs(customEnd).valueOf()
        return {
          start: Number.isFinite(s) ? s : 0,
          end: Number.isFinite(e) ? e : nowSnapshot,
        }
      }
      case 'session':
      default:
        return null
    }
  }, [customEnd, customStart, nowSnapshot, range])

  useEffect(() => {
    if (!open || range === 'session' || !persistToDb || !resolvedBounds) return
    let active = true
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const rows = await queryPersistedEventsInRange(
            resolvedBounds.start,
            resolvedBounds.end,
            50_000,
          )
          if (active) setDbPreviewCount(rows.length)
        } catch {
          if (active) setDbPreviewCount(null)
        }
      })()
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [open, persistToDb, range, resolvedBounds])

  const effectiveCount =
    range === 'session' || !persistToDb
      ? range === 'session'
        ? sessionEvents.length
        : sessionEvents.filter((ev) =>
            resolvedBounds
              ? ev.timestamp >= resolvedBounds.start && ev.timestamp <= resolvedBounds.end
              : true,
          ).length
      : (dbPreviewCount ?? sessionEvents.length)

  const handleExport = async () => {
    setBusy(true)
    try {
      let targetEvents: readonly DashboardEvent[] = sessionEvents
      if (range !== 'session' && resolvedBounds) {
        if (persistToDb) {
          targetEvents = await queryPersistedEventsInRange(
            resolvedBounds.start,
            resolvedBounds.end,
            50_000,
          )
        } else {
          targetEvents = sessionEvents.filter(
            (ev) => ev.timestamp >= resolvedBounds.start && ev.timestamp <= resolvedBounds.end,
          )
        }
      }

      const stamp = dayjs().format('YYYYMMDD-HHmmss')
      if (format === 'json') {
        const scopedMarkers =
          range !== 'session' && resolvedBounds
            ? markers.filter(
                (m) => m.timestamp >= resolvedBounds.start && m.timestamp <= resolvedBounds.end,
              )
            : markers
        const content = exportEventsToJson(targetEvents, scopedMarkers)
        triggerTextDownload(`vtsuru-dashboard-${stamp}.json`, content, 'application/json')
      } else if (format === 'csv') {
        const content = exportEventsToCsv(targetEvents)
        triggerTextDownload(`vtsuru-dashboard-${stamp}.csv`, content, 'text/csv;charset=utf-8')
      } else {
        exportEventsToXlsx(targetEvents, `vtsuru-dashboard-${stamp}.xlsx`)
      }

      toast.success(`已导出 ${targetEvents.length} 条记录（${format.toUpperCase()}）`)
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出失败')
    } finally {
      setBusy(false)
    }
  }

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const text = await file.text()
      const imported = await importEventsFromJson(text)
      onImportedEvents?.(imported)
      toast.success(`已导入并恢复 ${imported.length} 条历史记录`)
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导入归档失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
    >
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>导出与归档管理</DialogTitle>
          <DialogDescription>
            导出本场或本机 IndexedDB 历史弹幕与打点数据，也支持从 JSON 归档恢复。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1 text-xs">
          <FormField label="导出范围">
            <RadioGroup
              value={range}
              onValueChange={(v) => setRange(v as RangePreset)}
              className="grid grid-cols-2 gap-2 sm:grid-cols-3"
            >
              {(
                [
                  ['session', '当前内存会话'],
                  ['1h', '最近 1 小时'],
                  ['today', '今天全天'],
                  ['all', '本机全部历史'],
                  ['custom', '自定义时间段'],
                ] as const
              ).map(([value, label]) => (
                <label
                  key={value}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 py-2 hover:bg-muted/50"
                >
                  <RadioGroupItem value={value} />
                  <span>{label}</span>
                </label>
              ))}
            </RadioGroup>
          </FormField>

          {range === 'custom' && (
            <div className="grid grid-cols-2 gap-2">
              <FormField label="起始时间">
                <Input
                  type="datetime-local"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                />
              </FormField>
              <FormField label="结束时间">
                <Input
                  type="datetime-local"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                />
              </FormField>
            </div>
          )}

          <FormField label="导出格式">
            <div className="grid grid-cols-3 gap-2">
              <Button
                variant={format === 'xlsx' ? 'default' : 'outline'}
                onClick={() => setFormat('xlsx')}
              >
                <FileSpreadsheet />
                XLSX 表格
              </Button>
              <Button
                variant={format === 'csv' ? 'default' : 'outline'}
                onClick={() => setFormat('csv')}
              >
                <FileText />
                CSV 表格
              </Button>
              <Button
                variant={format === 'json' ? 'default' : 'outline'}
                onClick={() => setFormat('json')}
              >
                <FileJson />
                JSON 归档
              </Button>
            </div>
          </FormField>

          <div className="flex-between rounded-md border border-border bg-muted/40 px-3 py-2">
            <span className="text-muted-foreground">预计导出记录数</span>
            <Badge
              variant="secondary"
              className="tabular-nums"
            >
              {effectiveCount} 条
            </Badge>
          </div>
        </div>

        <DialogFooter className="flex-between gap-2 sm:justify-between">
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => void handleImportFile(e)}
            />
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload />
              导入 JSON 归档
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={busy || effectiveCount === 0}
              onClick={() => void handleExport()}
            >
              <Download />
              {busy ? '导出中...' : '确认导出'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
