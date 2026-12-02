import { useNavigate } from '@tanstack/react-router'
import { Button, SurfaceCard } from '@vtsuru/ui'
import { ArrowUpRight, ExternalLink } from 'lucide-react'
import { useEffect, useState } from 'react'

import { OBS_WIDGETS, type ObsWidgetItem } from './indexData'

interface IndexObsWidgetsStripProps {
  scrollY: number
  isReduced: boolean
}

const ACCENT_CLASSES: Record<ObsWidgetItem['accent'], string> = {
  brand: 'text-brand bg-brand-soft ring-brand/20',
  sakura: 'text-pink-500 bg-pink-500/12 ring-pink-500/20',
  amber: 'text-amber-600 dark:text-amber-400 bg-amber-500/12 ring-amber-500/20',
  emerald: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/12 ring-emerald-500/20',
}

const SAMPLE_KEYS = ['W', 'A', 'S', 'D'] as const

function formatNowClock(): string {
  const d = new Date()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

export function IndexObsWidgetsStrip({ scrollY, isReduced }: IndexObsWidgetsStripProps) {
  const navigate = useNavigate()
  const [nowText, setNowText] = useState(formatNowClock)
  const [pressedKeyIndex, setPressedKeyIndex] = useState(0)

  useEffect(() => {
    if (isReduced) return
    const timer = window.setInterval(() => {
      setNowText(formatNowClock())
      setPressedKeyIndex((prev) => (prev + 1) % SAMPLE_KEYS.length)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [isReduced])

  const wheelAngle = isReduced ? 0 : (scrollY * 0.4) % 360
  const wave = isReduced ? 0 : Math.sin(scrollY * 0.008)
  const gamepadBarPercent = Math.round(58 + wave * 24)
  const gamepadStickOffset = wave * 4
  const pngAvatarOffset = wave * 4

  const renderWidgetPreview = (kind: ObsWidgetItem['previewKind']) => {
    switch (kind) {
      case 'clock':
        return (
          <div className="font-mono text-lg font-bold tracking-wider text-brand tabular-nums">
            {nowText}
          </div>
        )
      case 'goal':
        return (
          <div className="w-full">
            <div className="flex-between text-[11px] font-semibold">
              <span className="text-foreground">舰长耐久目标</span>
              <span className="text-pink-500 tabular-nums">78 / 100</span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full w-[78%] rounded-full bg-gradient-to-r from-brand to-pink-400" />
            </div>
          </div>
        )
      case 'pngtuber':
        return (
          <div className="flex items-center gap-2.5">
            <span
              className="flex-center size-8 rounded-full bg-brand/15 text-xs font-bold text-brand ring-2 ring-brand/40 will-change-transform"
              style={
                isReduced
                  ? undefined
                  : { transform: `translate3d(0, ${pngAvatarOffset.toFixed(1)}px, 0)` }
              }
            >
              A
            </span>
            <span
              className="flex-center size-8 rounded-full bg-pink-500/15 text-xs font-bold text-pink-500 ring-2 ring-pink-400/40 will-change-transform"
              style={
                isReduced
                  ? undefined
                  : { transform: `translate3d(0, ${(-pngAvatarOffset).toFixed(1)}px, 0)` }
              }
            >
              B
            </span>
            <span className="rounded-md bg-background px-2 py-0.5 font-mono text-[10px] text-muted-foreground ring-1 ring-border">
              #842910
            </span>
          </div>
        )
      case 'subtitle':
        return (
          <div className="w-full rounded-md bg-slate-900/90 dark:ring-1 dark:ring-white/12 px-2.5 py-1.5 text-center text-[11px] text-white/95 truncate">
            “今晚我们挑战无伤通关！”
          </div>
        )
      case 'wheel':
        return (
          <div className="flex items-center gap-3">
            <span
              className="home-wheel-disc size-10 rounded-full ring-2 ring-border shrink-0 will-change-transform"
              style={isReduced ? undefined : { transform: `rotate(${wheelAngle.toFixed(1)}deg)` }}
            />
            <span className="text-[11px] font-medium text-muted-foreground">
              权重抽奖 · 同步开奖
            </span>
          </div>
        )
      case 'counter':
        return (
          <div className="flex items-baseline gap-2">
            <span className="text-[11px] text-muted-foreground">DEATHS</span>
            <span className="font-mono text-xl font-extrabold text-amber-500 tabular-nums">
              042
            </span>
          </div>
        )
      case 'gamepad':
        return (
          <div className="flex items-center gap-2">
            <span
              className="flex-center size-6 rounded-full border border-brand/50 bg-brand-soft text-[10px] font-bold text-brand will-change-transform"
              style={
                isReduced
                  ? undefined
                  : { transform: `translate3d(${gamepadStickOffset.toFixed(1)}px, 0, 0)` }
              }
            >
              L
            </span>
            <span className="h-1.5 w-10 rounded-full bg-muted overflow-hidden">
              <span
                className="block h-full bg-brand rounded-full"
                style={{ width: `${gamepadBarPercent}%` }}
              />
            </span>
            <span className="flex-center size-6 rounded-full border border-pink-400/50 bg-pink-500/12 text-[10px] font-bold text-pink-500">
              A
            </span>
          </div>
        )
      case 'keycast':
        return (
          <div className="flex items-center gap-1.5">
            {SAMPLE_KEYS.map((keyLabel, idx) => (
              <span
                key={keyLabel}
                className={`flex-center size-7 rounded-md border font-mono text-xs font-bold transition-colors duration-150 ${
                  pressedKeyIndex === idx
                    ? 'border-emerald-500 bg-emerald-500 text-white'
                    : 'border-border bg-background text-foreground'
                }`}
              >
                {keyLabel}
              </span>
            ))}
          </div>
        )
    }
  }

  return (
    <section
      id="obs-widgets"
      className="relative overflow-x-clip border-y border-border/70 bg-inset/40 dark:bg-muted/20 backdrop-blur-[2px] py-16 sm:py-20"
    >
      <div className="mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              OBS 组件库：8 类直播挂件快速接入
            </h2>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">
              无需编写 HTML 或 CSS，在网页端调好样式后复制链接贴入 OBS
              浏览器源，或直接加入场景编辑器画布。
            </p>
          </div>

          <Button
            variant="outline"
            className="self-start sm:self-auto"
            onClick={() => void navigate({ to: '/manage/obs-store' })}
          >
            进入 OBS 组件库
            <ArrowUpRight className="size-3.5" />
          </Button>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {OBS_WIDGETS.map((widget) => {
            const Icon = widget.icon
            return (
              <SurfaceCard
                key={widget.id}
                padding="md"
                className="group flex flex-col justify-between gap-3 rounded-xl bg-card/92 backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-[var(--shadow-2)]"
              >
                <div>
                  <div className="mb-3.5 flex-center h-16 overflow-hidden rounded-lg border border-border/75 bg-inset/85 px-3">
                    {renderWidgetPreview(widget.previewKind)}
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex-center size-8 shrink-0 rounded-lg ring-1 ${ACCENT_CLASSES[widget.accent]}`}
                      >
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-foreground">
                          {widget.name}
                        </h3>
                        <div className="text-[11px] text-muted-foreground">{widget.subtitle}</div>
                      </div>
                    </div>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                    {widget.desc}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 pt-2 border-t border-border/60">
                  <Button
                    variant="outline"
                    size="xs"
                    className="flex-1"
                    onClick={() => window.open(widget.previewHref, '_blank', 'noopener,noreferrer')}
                  >
                    <ExternalLink className="size-3" />
                    预览
                  </Button>
                  <Button
                    variant="ghost"
                    size="xs"
                    className="flex-1 text-muted-foreground hover:text-brand"
                    onClick={() => void navigate({ to: '/manage/obs-store' })}
                  >
                    配置
                    <ArrowUpRight className="size-3" />
                  </Button>
                </div>
              </SurfaceCard>
            )
          })}
        </div>
      </div>
    </section>
  )
}
