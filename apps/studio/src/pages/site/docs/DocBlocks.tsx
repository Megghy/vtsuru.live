import { useNavigate } from '@tanstack/react-router'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Progress,
  SurfaceCard,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@vtsuru/ui'
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  Compass,
  ExternalLink,
  Flame,
  Info,
  Lightbulb,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import { useAccount } from '../../../auth/useAccount'
import type { DocBlock } from './markdown'
import { resolveDocManageRoute } from './registry'

interface DocFigureProps {
  block: Extract<DocBlock, { kind: 'figure' }>
  onPreviewImage: (src: string, alt?: string, caption?: string) => void
}

export function DocFigureBlock({ block, onPreviewImage }: DocFigureProps) {
  const displayAlt = block.alt || block.title || '文档配图'

  return (
    <figure className="my-5 overflow-hidden rounded-lg border border-border bg-card">
      {block.title || block.badge ? (
        <div className="flex-between gap-2 border-b border-border bg-muted/40 px-3.5 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="flex items-center gap-1"
              aria-hidden="true"
            >
              <span className="size-2 rounded-full bg-border" />
              <span className="size-2 rounded-full bg-border" />
              <span className="size-2 rounded-full bg-border" />
            </span>
            {block.title ? (
              <span className="truncate text-xs font-medium text-foreground">{block.title}</span>
            ) : null}
          </div>
          {block.badge ? (
            <Badge
              variant="brand"
              size="xs"
            >
              {block.badge}
            </Badge>
          ) : null}
        </div>
      ) : null}

      <div className="bg-inset/50 p-3 sm:p-4">
        {block.src ? (
          <Button
            variant="ghost"
            className="group relative block h-auto w-full overflow-hidden rounded-md border border-border bg-card p-0 hover:bg-card"
            onClick={() => onPreviewImage(block.src!, displayAlt, block.caption)}
            aria-label={`查看大图：${displayAlt}`}
          >
            <img
              src={block.src}
              alt={displayAlt}
              loading="lazy"
              decoding="async"
              data-no-preview="true"
              className="m-0 block w-full max-h-[460px] object-contain border-0 rounded-none"
            />
            <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md border border-border bg-background/90 px-2 py-1 text-[11px] font-medium text-foreground opacity-0 shadow-xs backdrop-blur-sm transition-opacity duration-150 group-hover:opacity-100">
              <Maximize2 className="size-3" />
              查看大图
            </span>
          </Button>
        ) : block.svgHtml ? (
          <div
            className="w-full overflow-x-auto"
            dangerouslySetInnerHTML={{ __html: block.svgHtml }}
          />
        ) : null}
      </div>

      {block.caption ? (
        <figcaption className="border-t border-border/70 bg-card px-3.5 py-2 text-center text-xs text-muted-foreground">
          {block.caption}
        </figcaption>
      ) : null}
    </figure>
  )
}

export function DocStepsBlock({ block }: { block: Extract<DocBlock, { kind: 'steps' }> }) {
  return (
    <div className="my-5 space-y-5 border-l-2 border-border pl-5">
      {block.steps.map((step, index) => (
        <div
          key={step.title}
          className="relative"
        >
          <span className="absolute -left-[31px] top-0.5 flex-center size-5 rounded-full border border-brand/40 bg-card text-[11px] font-bold text-brand">
            {index + 1}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="my-0 text-sm font-semibold text-foreground">{step.title}</h4>
            {step.badge ? (
              <Badge
                variant="brand"
                size="xs"
              >
                {step.badge}
              </Badge>
            ) : null}
          </div>
          <div
            className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground [&>p]:my-1.5 [&>p:first-child]:mt-0 [&>p:last-child]:mb-0"
            dangerouslySetInnerHTML={{ __html: step.html }}
          />
        </div>
      ))}
    </div>
  )
}

const CALLOUT_META = {
  info: {
    icon: Info,
    defaultTitle: '说明',
    className: 'border-sky-500/30 bg-sky-500/8 text-foreground',
    iconClassName: 'text-sky-600 dark:text-sky-400',
  },
  tip: {
    icon: Lightbulb,
    defaultTitle: '提示',
    className: 'border-emerald-500/30 bg-emerald-500/8 text-foreground',
    iconClassName: 'text-emerald-600 dark:text-emerald-400',
  },
  warning: {
    icon: AlertTriangle,
    defaultTitle: '注意',
    className: 'border-amber-500/35 bg-amber-500/10 text-foreground',
    iconClassName: 'text-amber-600 dark:text-amber-400',
  },
  danger: {
    icon: ShieldAlert,
    defaultTitle: '重要提醒',
    className: 'border-destructive/35 bg-destructive/8 text-foreground',
    iconClassName: 'text-destructive',
  },
} as const

export function DocCalloutBlock({ block }: { block: Extract<DocBlock, { kind: 'callout' }> }) {
  const meta = CALLOUT_META[block.type]
  const Icon = meta.icon

  return (
    <Alert
      variant={block.type === 'danger' ? 'destructive' : 'default'}
      className={`my-4 ${meta.className}`}
    >
      <Icon className={`size-4 ${meta.iconClassName}`} />
      <AlertTitle className="text-xs font-semibold tracking-wide">
        {block.title ?? meta.defaultTitle}
      </AlertTitle>
      <AlertDescription className="mt-1 text-[13px] leading-relaxed [&>p]:my-1 [&>p:first-child]:mt-0 [&>p:last-child]:mb-0">
        <div dangerouslySetInnerHTML={{ __html: block.html }} />
      </AlertDescription>
    </Alert>
  )
}

export function DocActionBarBlock({ block }: { block: Extract<DocBlock, { kind: 'action-bar' }> }) {
  const navigate = useNavigate()
  const { account } = useAccount()

  const buttonLabel = block.useCurrentUserPage
    ? account?.name
      ? `打开我的主页 (@${account.name})`
      : '登录并预览我的主页'
    : (block.buttonText ?? '前往配置')

  const handleAction = () => {
    if (block.href) {
      window.open(block.href, '_blank', 'noopener,noreferrer')
      return
    }
    if (block.useCurrentUserPage) {
      if (account?.name) {
        window.open(`/@${encodeURIComponent(account.name)}`, '_blank', 'noopener,noreferrer')
      } else {
        void navigate({ to: '/manage/user-page-builder' })
      }
      return
    }
    const target = resolveDocManageRoute(block.routeName)
    if (!target) return
    if (target.external) {
      window.open(target.to, '_blank', 'noopener,noreferrer')
      return
    }
    void navigate({ to: target.to as never })
  }

  return (
    <SurfaceCard
      padding="md"
      className="my-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Compass className="size-4 shrink-0 text-brand" />
          <span>{block.title}</span>
        </div>
        {block.description ? (
          <p className="mt-1 mb-0 text-xs leading-relaxed text-muted-foreground">
            {block.description}
          </p>
        ) : null}
      </div>
      <Button
        variant="brand"
        className="shrink-0"
        onClick={handleAction}
      >
        <span>{buttonLabel}</span>
        {block.href ? <ExternalLink className="size-3.5" /> : <ArrowUpRight className="size-3.5" />}
      </Button>
    </SurfaceCard>
  )
}

function formatTimeDigits(date: Date): string {
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}

export function DocObsDemoBlock({ block }: { block: Extract<DocBlock, { kind: 'obs-demo' }> }) {
  const [deathCount, setDeathCount] = useState(42)
  const [guardCount, setGuardCount] = useState(7)
  const guardTarget = 10
  const [extraSeconds, setExtraSeconds] = useState(3600)
  const [clockStyle, setClockStyle] = useState<'swiss' | 'retro' | 'minimal'>('swiss')
  const [nowStr, setNowStr] = useState(() => formatTimeDigits(new Date()))

  useEffect(() => {
    if (block.demoKind !== 'clock') return
    const timer = window.setInterval(() => {
      setNowStr(formatTimeDigits(new Date()))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [block.demoKind])

  const goalPercent = Math.min(100, Math.round((guardCount / guardTarget) * 100))
  const hours = String(Math.floor(extraSeconds / 3600)).padStart(2, '0')
  const minutes = String(Math.floor((extraSeconds % 3600) / 60)).padStart(2, '0')
  const seconds = String(extraSeconds % 60).padStart(2, '0')
  const countdownFormatted = `${hours}:${minutes}:${seconds}`

  return (
    <div className="my-5 overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex-between border-b border-border bg-muted/40 px-3.5 py-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <Sparkles className="size-3.5 text-brand" />
          <span>实时交互演示（模拟 OBS 透明源效果）</span>
        </div>
        <Badge
          variant="brand"
          size="xs"
        >
          可点击体验
        </Badge>
      </div>

      <div className="grid gap-4 p-4 sm:grid-cols-[1fr_auto] sm:items-center bg-inset/45">
        {block.demoKind === 'counter' ? (
          <>
            <div className="flex items-center gap-4 rounded-lg border border-dashed border-border bg-background/80 p-4">
              <div className="flex-center size-10 rounded-lg bg-amber-500/12 text-amber-500">
                <Flame className="size-5" />
              </div>
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  BOSS 战受苦次数
                </div>
                <div className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-foreground">
                  {String(deathCount).padStart(3, '0')}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="减 1"
                onClick={() => setDeathCount((c) => Math.max(0, c - 1))}
              >
                <Minus className="size-3.5" />
              </Button>
              <Button
                variant="brand"
                onClick={() => setDeathCount((c) => c + 1)}
              >
                <Plus className="size-3.5" />
                死亡 +1
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="重置"
                onClick={() => setDeathCount(42)}
              >
                <RotateCcw className="size-3.5" />
              </Button>
            </div>
          </>
        ) : block.demoKind === 'goal' ? (
          <>
            <div className="space-y-2.5 rounded-lg border border-dashed border-border bg-background/80 p-4">
              <div className="flex-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                  <Target className="size-3.5 text-pink-500" />
                  本月舰长目标
                </span>
                <span className="font-mono font-bold tabular-nums text-foreground">
                  {guardCount} / {guardTarget} ({goalPercent}%)
                </span>
              </div>
              <Progress value={goalPercent} />
              <div className="flex-between text-[11px] text-muted-foreground">
                <span>耐久剩余倒计时</span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {countdownFormatted}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setGuardCount((c) => Math.min(guardTarget + 5, c + 1))
                  setExtraSeconds((s) => s + 1800)
                }}
              >
                模拟上舰 (+30 分钟)
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="重置"
                onClick={() => {
                  setGuardCount(7)
                  setExtraSeconds(3600)
                }}
              >
                <RotateCcw className="size-3.5" />
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="flex-center rounded-lg border border-dashed border-border bg-background/80 p-4">
              <div
                className={`inline-flex items-center gap-2.5 px-4 py-2 rounded-md transition-colors duration-150 ${
                  clockStyle === 'swiss'
                    ? 'font-mono text-2xl font-bold tracking-tight text-foreground'
                    : clockStyle === 'retro'
                      ? 'font-mono text-2xl font-bold tracking-widest text-amber-500 bg-zinc-950/90 border border-amber-500/30 shadow-inner'
                      : 'text-xl font-medium tracking-wide text-muted-foreground'
                }`}
              >
                <Clock className="size-4 opacity-70" />
                <span className="tabular-nums">{nowStr}</span>
              </div>
            </div>
            <Tabs
              value={clockStyle}
              onValueChange={(val) => {
                if (val === 'swiss' || val === 'retro' || val === 'minimal') {
                  setClockStyle(val)
                }
              }}
            >
              <TabsList className="grid grid-cols-3">
                <TabsTrigger value="swiss">瑞士</TabsTrigger>
                <TabsTrigger value="retro">辉光</TabsTrigger>
                <TabsTrigger value="minimal">极简</TabsTrigger>
              </TabsList>
            </Tabs>
          </>
        )}
      </div>
    </div>
  )
}
