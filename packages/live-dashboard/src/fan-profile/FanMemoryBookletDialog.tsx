import type { FanDetailResponse } from '@vtsuru/api/generated'
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  FormField,
  ScrollArea,
  Separator,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { Download, Loader2, ShieldCheck, Sparkles } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'

import { downloadBlob, getFanDisplayName } from './types'

type BookletTheme = 'cyan-letter' | 'cream-receipt'

function formatBookletDate(iso?: string | null): string {
  if (!iso) return ''
  return iso.slice(0, 10).replace(/-/g, '.')
}

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  for (const para of text.split(/\r?\n/)) {
    if (!para) {
      lines.push('')
      continue
    }
    let current = ''
    for (const ch of para) {
      if (ctx.measureText(current + ch).width > maxWidth && current) {
        lines.push(current)
        current = ch
      } else {
        current += ch
      }
    }
    if (current) lines.push(current)
  }
  return lines
}

async function renderBookletPng(params: {
  theme: BookletTheme
  fanTitle: string
  streamerName: string
  todayText: string
  detail: FanDetailResponse
  accompanyDays: number
  includeStats: boolean
  includeMilestones: boolean
  includeBirthday: boolean
  includeSpending: boolean
  includeAiSummary: boolean
  memories: FanDetailResponse['memories']
  milestones: FanDetailResponse['milestones']
  streamerMessage: string
}): Promise<Blob> {
  const width = 760
  const pad = 48
  const innerW = width - pad * 2
  const isCyan = params.theme === 'cyan-letter'

  const measureCanvas = document.createElement('canvas')
  measureCanvas.width = width
  const mctx = measureCanvas.getContext('2d')!
  mctx.font = '14px sans-serif'

  let height = 210
  if (params.includeStats) height += 110
  if (params.milestones.length > 0) {
    height += 48
    for (const ms of params.milestones) {
      height += 26 + wrapCanvasText(mctx, ms.detail, innerW - 24).length * 20
    }
  }
  if (params.memories.length > 0) {
    height += 48
    for (const m of params.memories) {
      height += 24 + wrapCanvasText(mctx, `「${m.content}」`, innerW - 28).length * 22
    }
  }
  if (params.includeAiSummary && params.detail.aiSummary) {
    height += 32 + wrapCanvasText(mctx, params.detail.aiSummary, innerW - 24).length * 20
  }
  if (params.streamerMessage.trim()) {
    height += 54 + wrapCanvasText(mctx, params.streamerMessage.trim(), innerW).length * 22
  }
  height += 80

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = isCyan ? '#f3fafb' : '#fbf7ee'
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = isCyan ? '#bfe4e8' : '#e5dac3'
  ctx.lineWidth = 2
  ctx.strokeRect(12, 12, width - 24, height - 24)

  let y = 56
  ctx.fillStyle = isCyan ? '#0e7490' : '#8c7656'
  ctx.font = '600 13px sans-serif'
  ctx.fillText(isCyan ? 'LETTER OF MEMORIES' : 'MEMORY RECEIPT', pad, y)
  ctx.textAlign = 'right'
  ctx.fillText(params.todayText, width - pad, y)
  ctx.textAlign = 'left'

  y += 28
  ctx.fillStyle = isCyan ? '#0c2c33' : '#2b2319'
  ctx.font = 'bold 30px sans-serif'
  ctx.fillText(isCyan ? `Dear ${params.fanTitle}` : `${params.streamerName} 的回忆小票`, pad, y)

  y += 26
  ctx.fillStyle = isCyan ? '#3f666f' : '#7c6b54'
  ctx.font = '14px sans-serif'
  const metaParts: string[] = [`致 ${params.fanTitle}`]
  if (params.detail.firstActiveAt) {
    metaParts.push(`初遇于 ${formatBookletDate(params.detail.firstActiveAt)}`)
  }
  if (params.accompanyDays > 0) metaParts.push(`已相伴 ${params.accompanyDays} 天`)
  if (params.includeBirthday && params.detail.birthdayMonth && params.detail.birthdayDay) {
    metaParts.push(`生日 ${params.detail.birthdayMonth}月${params.detail.birthdayDay}日`)
  }
  ctx.fillText(metaParts.join(' · '), pad, y)
  y += 24

  if (params.includeStats) {
    ctx.fillStyle = isCyan ? 'rgba(14,116,144,0.06)' : 'rgba(140,118,86,0.08)'
    ctx.fillRect(pad, y, innerW, 82)
    const statItems = [
      { k: '共同场次', v: `${params.detail.liveCount} 场` },
      { k: '互动弹幕', v: `${params.detail.danmakuCount} 条` },
      {
        k: params.includeSpending ? '累计支持' : '总互动',
        v: params.includeSpending
          ? `¥${params.detail.totalPrice.toFixed(0)}`
          : `${params.detail.interactCount} 次`,
      },
    ]
    const colW = innerW / 3
    ctx.textAlign = 'center'
    statItems.forEach((st, idx) => {
      const cx = pad + colW * idx + colW / 2
      ctx.fillStyle = isCyan ? '#4b6b73' : '#7c6b54'
      ctx.font = '13px sans-serif'
      ctx.fillText(st.k, cx, y + 28)
      ctx.fillStyle = isCyan ? '#0e7490' : '#2b2319'
      ctx.font = 'bold 20px sans-serif'
      ctx.fillText(st.v, cx, y + 58)
    })
    ctx.textAlign = 'left'
    y += 104
  }

  if (params.milestones.length > 0) {
    ctx.fillStyle = isCyan ? '#0e7490' : '#8c7656'
    ctx.font = '600 13px sans-serif'
    ctx.fillText('一起经历的事', pad, y)
    y += 22
    for (const ms of params.milestones) {
      ctx.fillStyle = isCyan ? '#0c2c33' : '#2b2319'
      ctx.font = '600 14px sans-serif'
      ctx.fillText(`• ${ms.title} (${formatBookletDate(ms.date)})`, pad + 8, y)
      y += 20
      ctx.fillStyle = isCyan ? '#4b6b73' : '#6b5c48'
      ctx.font = '13px sans-serif'
      for (const line of wrapCanvasText(ctx, ms.detail, innerW - 24)) {
        ctx.fillText(line, pad + 18, y)
        y += 19
      }
    }
    y += 12
  }

  if (params.memories.length > 0) {
    ctx.fillStyle = isCyan ? '#0e7490' : '#8c7656'
    ctx.font = '600 13px sans-serif'
    ctx.fillText('珍藏片段', pad, y)
    y += 20
    for (const m of params.memories) {
      const lines = wrapCanvasText(ctx, `「${m.content}」`, innerW - 28)
      const boxH = lines.length * 22 + 16
      ctx.fillStyle = isCyan ? '#ffffff' : 'rgba(255,255,255,0.6)'
      ctx.fillRect(pad, y, innerW, boxH)
      ctx.strokeStyle = isCyan ? '#d4ecef' : '#dfd2b8'
      ctx.lineWidth = 1
      ctx.strokeRect(pad, y, innerW, boxH)
      ctx.fillStyle = isCyan ? '#163238' : '#3a3126'
      ctx.font = '14px sans-serif'
      lines.forEach((line, idx) => {
        ctx.fillText(line, pad + 14, y + 22 + idx * 22)
      })
      y += boxH + 10
    }
    y += 8
  }

  if (params.includeAiSummary && params.detail.aiSummary) {
    ctx.fillStyle = isCyan ? '#365a62' : '#5b4d3c'
    ctx.font = '13px sans-serif'
    for (const line of wrapCanvasText(ctx, params.detail.aiSummary, innerW - 12)) {
      ctx.fillText(line, pad, y)
      y += 20
    }
    y += 12
  }

  if (params.streamerMessage.trim()) {
    ctx.fillStyle = isCyan ? '#0e7490' : '#8c7656'
    ctx.font = '600 12px sans-serif'
    ctx.fillText(`FROM ${params.streamerName}`, pad, y)
    y += 22
    ctx.fillStyle = isCyan ? '#163238' : '#3a3126'
    ctx.font = '15px sans-serif'
    for (const line of wrapCanvasText(ctx, params.streamerMessage.trim(), innerW)) {
      ctx.fillText(line, pad, y)
      y += 22
    }
    y += 10
  }

  ctx.fillStyle = isCyan ? '#70929a' : '#8c7656'
  ctx.font = '12px sans-serif'
  ctx.fillText('VTsuru 粉丝纪念手册', pad, height - 30)
  ctx.textAlign = 'right'
  ctx.fillText(params.streamerName, width - pad, height - 30)

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('生成图片失败'))), 'image/png')
  })
}

export function FanMemoryBookletDialog({
  open,
  onOpenChange,
  detail,
  streamerName,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  detail: FanDetailResponse
  streamerName: string
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-[860px]">
        {open ? (
          <FanMemoryBookletBody
            key={detail.canonicalOUId}
            detail={detail}
            streamerName={streamerName}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function FanMemoryBookletBody({
  detail,
  streamerName,
}: {
  detail: FanDetailResponse
  streamerName: string
}) {
  const [exporting, setExporting] = useState(false)
  const [theme, setTheme] = useState<BookletTheme>('cyan-letter')
  const [includeStats, setIncludeStats] = useState(true)
  const [includeMilestones, setIncludeMilestones] = useState(true)
  const [includeBirthday, setIncludeBirthday] = useState(false)
  const [includeSpending, setIncludeSpending] = useState(false)
  const [includeAiSummary, setIncludeAiSummary] = useState(false)
  const [selectedMemoryIds, setSelectedMemoryIds] = useState<string[]>(() =>
    (detail.memories ?? []).slice(0, 3).map((m) => m.id),
  )
  const [streamerMessage, setStreamerMessage] = useState(
    '谢谢一直以来的陪伴，往后的每一场直播也要一起开心呀。',
  )

  const [nowMs] = useState(() => Date.now())
  const fanTitle = getFanDisplayName(detail)

  const accompanyDays = useMemo(() => {
    if (detail.guard?.accompanyDays && detail.guard.accompanyDays > 0) {
      return detail.guard.accompanyDays
    }
    if (!detail.firstActiveAt) return 0
    const ms = nowMs - new Date(detail.firstActiveAt).getTime()
    return Math.max(1, Math.floor(ms / 86_400_000))
  }, [detail.firstActiveAt, detail.guard?.accompanyDays, nowMs])

  const visibleMilestones = useMemo(
    () => (includeMilestones ? (detail.milestones ?? []).slice(0, 4) : []),
    [detail.milestones, includeMilestones],
  )

  const visibleMemories = useMemo(() => {
    const set = new Set(selectedMemoryIds)
    return (detail.memories ?? []).filter((m) => set.has(m.id)).slice(0, 4)
  }, [detail.memories, selectedMemoryIds])

  const todayText = useMemo(() => {
    const d = new Date(nowMs)
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
  }, [nowMs])

  const toggleMemory = useCallback((id: string) => {
    setSelectedMemoryIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= 4) {
        toast.info('纪念卡最多勾选 4 条记忆片段，以保持排版舒展')
        return prev
      }
      return [...prev, id]
    })
  }, [])

  const handleExportPng = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const blob = await renderBookletPng({
        theme,
        fanTitle,
        streamerName,
        todayText,
        detail,
        accompanyDays,
        includeStats,
        includeMilestones,
        includeBirthday,
        includeSpending,
        includeAiSummary,
        memories: visibleMemories,
        milestones: visibleMilestones,
        streamerMessage,
      })
      const safeName = fanTitle.replace(/[\\/:*?"<>|]/g, '_')
      downloadBlob(blob, `纪念手册_${safeName}_${todayText}.png`)
      toast.success('已导出高清 PNG 纪念手册')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出图片失败')
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <div className="border-b border-border px-5 py-4 pr-10">
        <DialogHeader className="space-y-0.5 text-left">
          <DialogTitle className="flex items-center gap-1.5 text-base">
            <Sparkles className="size-4 text-primary" />
            生成粉丝纪念手册
          </DialogTitle>
          <DialogDescription className="text-xs">
            挑选陪伴里程碑与回忆片段导出 PNG，适合上舰周年、生日回馈发给粉丝；生日与消费默认不勾选。
          </DialogDescription>
        </DialogHeader>
      </div>

      <div className="grid max-h-[78vh] grid-cols-1 md:grid-cols-[340px_1fr]">
        <ScrollArea className="border-b border-border md:border-r md:border-b-0">
          <div className="space-y-4 p-4">
            <FormField label="视觉模板">
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={theme === 'cyan-letter' ? 'secondary' : 'outline'}
                  className="h-auto flex-col items-start py-2 text-left"
                  onClick={() => setTheme('cyan-letter')}
                >
                  <span className="text-xs font-semibold">青色信纸</span>
                  <span className="text-[10px] opacity-75">LETTER OF MEMORIES</span>
                </Button>
                <Button
                  type="button"
                  variant={theme === 'cream-receipt' ? 'secondary' : 'outline'}
                  className="h-auto flex-col items-start py-2 text-left"
                  onClick={() => setTheme('cream-receipt')}
                >
                  <span className="text-xs font-semibold">奶油票据</span>
                  <span className="text-[10px] opacity-75">MEMORY RECEIPT</span>
                </Button>
              </div>
            </FormField>

            <div className="space-y-2">
              <div className="text-xs font-medium text-foreground">展示内容</div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="flex cursor-pointer items-center gap-2">
                  <Checkbox
                    checked={includeStats}
                    onCheckedChange={(v) => setIncludeStats(Boolean(v))}
                  />
                  <span>陪伴场次统计</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <Checkbox
                    checked={includeMilestones}
                    onCheckedChange={(v) => setIncludeMilestones(Boolean(v))}
                  />
                  <span>一起经历的事</span>
                </label>
              </div>
            </div>

            <div className="space-y-2 rounded-md border border-border bg-muted/30 p-2.5">
              <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <ShieldCheck className="size-3.5 text-emerald-500" />
                隐私项（默认不导出，按需手动勾选）
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {detail.birthdayMonth && detail.birthdayDay ? (
                  <label className="flex cursor-pointer items-center gap-2">
                    <Checkbox
                      checked={includeBirthday}
                      onCheckedChange={(v) => setIncludeBirthday(Boolean(v))}
                    />
                    <span>粉丝生日</span>
                  </label>
                ) : null}
                {detail.totalPrice > 0 ? (
                  <label className="flex cursor-pointer items-center gap-2">
                    <Checkbox
                      checked={includeSpending}
                      onCheckedChange={(v) => setIncludeSpending(Boolean(v))}
                    />
                    <span>累计支持金额</span>
                  </label>
                ) : null}
                {detail.aiSummary ? (
                  <label className="col-span-2 flex cursor-pointer items-center gap-2">
                    <Checkbox
                      checked={includeAiSummary}
                      onCheckedChange={(v) => setIncludeAiSummary(Boolean(v))}
                    />
                    <span>附带 AI 印象寄语</span>
                  </label>
                ) : null}
              </div>
            </div>

            {(detail.memories ?? []).length > 0 ? (
              <div className="space-y-2">
                <div className="text-xs font-medium text-foreground">
                  勾选回忆片段（{selectedMemoryIds.length}/4）
                </div>
                <div className="max-h-[140px] space-y-1.5 overflow-y-auto pr-1 scrollbar-thin">
                  {detail.memories.map((m) => (
                    <label
                      key={m.id}
                      className="flex cursor-pointer items-start gap-2 rounded-md border border-border bg-card p-2 text-xs hover:bg-accent/30"
                    >
                      <Checkbox
                        className="mt-0.5"
                        checked={selectedMemoryIds.includes(m.id)}
                        onCheckedChange={() => toggleMemory(m.id)}
                      />
                      <span className="line-clamp-2 leading-relaxed wrap-anywhere">
                        {m.content}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            <FormField label="主播的一句话">
              <Textarea
                value={streamerMessage}
                onChange={(e) => setStreamerMessage(e.target.value)}
                rows={3}
                maxLength={180}
                placeholder="写一句想送给 TA 的话…"
              />
            </FormField>

            <Separator />

            <Button
              className="w-full"
              disabled={exporting}
              onClick={() => void handleExportPng()}
            >
              {exporting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Download className="size-3.5" />
              )}
              导出高清 PNG 纪念手册
            </Button>
          </div>
        </ScrollArea>

        <ScrollArea className="bg-muted/40">
          <div className="flex justify-center p-6">
            {theme === 'cyan-letter' ? (
              <div className="w-[380px] rounded-xl border border-cyan-200 bg-gradient-to-b from-cyan-50 via-white to-cyan-50/70 p-6 text-slate-800 shadow-sm">
                <div className="flex items-center justify-between border-b border-cyan-200 pb-3">
                  <div>
                    <div className="text-[10px] font-semibold tracking-[0.2em] text-cyan-700 uppercase">
                      LETTER OF MEMORIES
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600">致 · 珍贵的陪伴回忆</div>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">{todayText}</div>
                </div>

                <div className="mt-4">
                  <div className="text-xl font-bold tracking-tight text-slate-900">
                    Dear {fanTitle}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                    {detail.firstActiveAt ? (
                      <span>初遇于 {formatBookletDate(detail.firstActiveAt)}</span>
                    ) : null}
                    {accompanyDays > 0 ? <span>· 已相伴 {accompanyDays} 天</span> : null}
                    {includeBirthday && detail.birthdayMonth && detail.birthdayDay ? (
                      <span>
                        · 生日 {detail.birthdayMonth}月{detail.birthdayDay}日
                      </span>
                    ) : null}
                  </div>
                </div>

                {includeStats ? (
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-cyan-100 bg-cyan-500/5 p-2.5 text-center">
                    <div>
                      <div className="text-[10px] text-slate-600">共同场次</div>
                      <div className="mt-0.5 text-sm font-bold tabular-nums text-cyan-700">
                        {detail.liveCount} 场
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-600">互动弹幕</div>
                      <div className="mt-0.5 text-sm font-bold tabular-nums text-cyan-700">
                        {detail.danmakuCount} 条
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-600">
                        {includeSpending ? '累计支持' : '总互动'}
                      </div>
                      <div className="mt-0.5 text-sm font-bold tabular-nums text-cyan-700">
                        {includeSpending
                          ? `¥${detail.totalPrice.toFixed(0)}`
                          : `${detail.interactCount} 次`}
                      </div>
                    </div>
                  </div>
                ) : null}

                {visibleMilestones.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    <div className="text-[11px] font-semibold tracking-wider text-cyan-700 uppercase">
                      一起经历的事
                    </div>
                    <div className="space-y-1.5 border-l-2 border-cyan-300 pl-3">
                      {visibleMilestones.map((ms) => (
                        <div
                          key={ms.key}
                          className="text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium">{ms.title}</span>
                            <span className="shrink-0 font-mono text-[10px] text-slate-500">
                              {formatBookletDate(ms.date)}
                            </span>
                          </div>
                          <div className="text-[11px] leading-snug text-slate-600">{ms.detail}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {visibleMemories.length > 0 ? (
                  <div className="mt-4 space-y-1.5">
                    <div className="text-[11px] font-semibold tracking-wider text-cyan-700 uppercase">
                      珍藏片段
                    </div>
                    {visibleMemories.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-md border border-cyan-100 bg-white px-2.5 py-2 text-xs leading-relaxed"
                      >
                        「{m.content}」
                      </div>
                    ))}
                  </div>
                ) : null}

                {includeAiSummary && detail.aiSummary ? (
                  <div className="mt-4 rounded-md bg-cyan-500/5 px-3 py-2 text-[11px] leading-relaxed text-slate-700">
                    {detail.aiSummary}
                  </div>
                ) : null}

                {streamerMessage.trim() ? (
                  <div className="mt-4 border-t border-cyan-200 pt-3">
                    <div className="mb-1 text-[10px] tracking-wider text-cyan-700 uppercase">
                      FROM {streamerName}
                    </div>
                    <p className="text-xs leading-relaxed whitespace-pre-wrap text-slate-800">
                      {streamerMessage.trim()}
                    </p>
                  </div>
                ) : null}

                <div className="mt-4 flex items-center justify-between border-t border-cyan-100 pt-2 text-[10px] text-slate-500">
                  <span>VTsuru 粉丝纪念手册</span>
                  <span>{streamerName}</span>
                </div>
              </div>
            ) : (
              <div className="w-[360px] rounded-md border border-amber-200 bg-amber-50/70 p-6 font-mono text-stone-800 shadow-sm">
                <div className="border-b border-dashed border-amber-300 pb-3 text-center">
                  <div className="text-[10px] tracking-[0.25em] text-amber-800 uppercase">
                    MEMORY RECEIPT
                  </div>
                  <div className="mt-1 text-base font-bold text-stone-900">
                    {streamerName} 的回忆小票
                  </div>
                  <div className="mt-0.5 text-[11px] text-stone-600">
                    DATE {todayText} · NO.{detail.canonicalOUId.slice(0, 6).toUpperCase()}
                  </div>
                </div>

                <div className="space-y-1 border-b border-dashed border-amber-300 py-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-stone-600">GUEST</span>
                    <span className="font-bold">{fanTitle}</span>
                  </div>
                  {detail.firstActiveAt ? (
                    <div className="flex justify-between">
                      <span className="text-stone-600">FIRST MET</span>
                      <span>{formatBookletDate(detail.firstActiveAt)}</span>
                    </div>
                  ) : null}
                  {includeBirthday && detail.birthdayMonth && detail.birthdayDay ? (
                    <div className="flex justify-between">
                      <span className="text-stone-600">BIRTHDAY</span>
                      <span>
                        {detail.birthdayMonth}/{detail.birthdayDay}
                      </span>
                    </div>
                  ) : null}
                </div>

                {includeStats ? (
                  <div className="space-y-1 border-b border-dashed border-amber-300 py-3 text-xs">
                    <div className="flex justify-between">
                      <span>共同直播场次</span>
                      <span className="font-semibold">{detail.liveCount} 场</span>
                    </div>
                    <div className="flex justify-between">
                      <span>留下弹幕</span>
                      <span className="font-semibold">{detail.danmakuCount} 条</span>
                    </div>
                    <div className="flex justify-between">
                      <span>累计互动</span>
                      <span className="font-semibold">{detail.interactCount} 次</span>
                    </div>
                    {includeSpending ? (
                      <div className="flex justify-between">
                        <span>心意支持</span>
                        <span className="font-semibold">¥{detail.totalPrice.toFixed(0)}</span>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {visibleMilestones.length > 0 ? (
                  <div className="space-y-2 border-b border-dashed border-amber-300 py-3">
                    <div className="text-[10px] tracking-widest text-amber-800 uppercase">
                      MILESTONES
                    </div>
                    {visibleMilestones.map((ms) => (
                      <div
                        key={ms.key}
                        className="space-y-0.5 text-[11px]"
                      >
                        <div className="flex justify-between gap-2 font-semibold">
                          <span>* {ms.title}</span>
                          <span className="text-stone-600">{formatBookletDate(ms.date)}</span>
                        </div>
                        <div className="pl-3 text-stone-600">{ms.detail}</div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {visibleMemories.length > 0 ? (
                  <div className="space-y-1.5 border-b border-dashed border-amber-300 py-3">
                    <div className="text-[10px] tracking-widest text-amber-800 uppercase">
                      MEMORIES
                    </div>
                    {visibleMemories.map((m) => (
                      <div
                        key={m.id}
                        className="text-[11px] leading-relaxed"
                      >
                        &gt; {m.content}
                      </div>
                    ))}
                  </div>
                ) : null}

                {includeAiSummary && detail.aiSummary ? (
                  <div className="border-b border-dashed border-amber-300 py-3 text-[11px] leading-relaxed text-stone-700">
                    {detail.aiSummary}
                  </div>
                ) : null}

                {streamerMessage.trim() ? (
                  <div className="py-3 text-xs leading-relaxed whitespace-pre-wrap">
                    “{streamerMessage.trim()}”
                  </div>
                ) : null}

                <div className="space-y-1 border-t border-dashed border-amber-300 pt-3 text-center text-[10px] text-amber-800">
                  <div className="tracking-[0.35em]">|||| ||| || |||| || |||</div>
                  <div>THANK YOU FOR STAYING · VTSURU</div>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
      </div>
    </>
  )
}
