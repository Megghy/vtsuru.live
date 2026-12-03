import { formatYuan, readMysteryBoxStats } from '@vtsuru/shared'
import { Badge, cn } from '@vtsuru/ui/lite'
import { Gift, Package, TrendingDown, TrendingUp } from 'lucide-react'
import { useEffect, useState } from 'react'

import { asRecord, readBool, readNum, readStr } from '../lib/obs-params'
import {
  getWidgetThemeSurfaceClass,
  parseWidgetTheme,
  useWidgetGoogleFont,
  type ObsWidgetRenderProps,
} from './widget-types'

function MysteryRanking({
  label,
  icon: Icon,
  entries,
}: {
  label: string
  icon: typeof TrendingUp
  entries: ReturnType<typeof readMysteryBoxStats>['userStats']
}) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex items-center gap-1 text-xs text-slate-300">
        <Icon className="size-3" />
        {label}
      </div>
      {entries.map((user) => (
        <div
          key={user.key}
          className="flex justify-between gap-1 rounded bg-white/6 px-2 py-1 text-xs"
        >
          <span className="truncate">{user.uname}</span>
          <span
            className={cn(
              'shrink-0 font-semibold tabular-nums',
              user.netProfit > 0 ? 'text-emerald-300' : 'text-rose-300',
            )}
          >
            {formatYuan(user.netProfit, true)}
          </span>
        </div>
      ))}
    </div>
  )
}

export function MysteryBoxWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const title = readStr(config, ['title'], '盲盒盈亏统计')
  const viewMode = readStr(config, ['viewMode'], 'full')
  const accent = readStr(config, ['accentColor'], '#f59e0b')
  const showRankings = readBool(config, ['showRankings'], true)
  const showGiftStats = readBool(config, ['showGiftStats'], true)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const totalOpens = readNum(config, ['totalOpens'], readNum(runtime, ['totalOpens'], 0))
  const totalCost = readNum(config, ['totalCost'], readNum(runtime, ['totalCost'], 0))
  const totalValue = readNum(config, ['totalValue'], readNum(runtime, ['totalValue'], 0))
  const netProfit = totalValue - totalCost

  const [flashPull, setFlashPull] = useState<{
    uname: string
    giftName: string
    profit: number
  } | null>(null)

  useEffect(() => {
    let timer = 0
    const unsub = subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      if (t === 'RESET') {
        setFlashPull(null)
      } else if (t === 'PULL_FLASH') {
        const pull = asRecord(action.pull)
        if (!pull) return
        setFlashPull({
          uname: readStr(pull, ['uname'], '观众'),
          giftName: readStr(pull, ['giftName'], '盲盒礼物'),
          profit: readNum(pull, ['profit'], 0),
        })
        window.clearTimeout(timer)
        timer = window.setTimeout(() => setFlashPull(null), 3500)
      }
    })
    return () => {
      window.clearTimeout(timer)
      unsub?.()
    }
  }, [subscribeAction])

  const { userStats, giftStats } = readMysteryBoxStats(config)
  const sortedUsers = userStats.toSorted((a, b) => b.netProfit - a.netProfit)
  const lastPull = asRecord(config.lastPull)

  return (
    <div
      className={cn(
        'w-full max-w-[400px] rounded-2xl border p-3.5 text-slate-50',
        getWidgetThemeSurfaceClass(theme),
      )}
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold">
          <Package
            className="size-4 shrink-0"
            style={{ color: accent }}
          />
          <span>{title}</span>
        </div>
        <Badge
          variant="secondary"
          className="border-white/15 bg-white/10 tabular-nums text-slate-100"
        >
          {totalOpens} 盒 · {formatYuan(netProfit, true)}
        </Badge>
      </div>

      {flashPull && (
        <div className="obs-anim-toast mb-2 flex items-center justify-between rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-xs">
          <span className="truncate font-semibold">
            {flashPull.uname} 开出 {flashPull.giftName}
          </span>
          <span
            className={cn(
              'shrink-0 font-bold tabular-nums',
              flashPull.profit >= 0 ? 'text-emerald-300' : 'text-rose-300',
            )}
          >
            {formatYuan(flashPull.profit, true)}
          </span>
        </div>
      )}

      <dl className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
        {[
          { label: '总投入', value: formatYuan(totalCost) },
          { label: '开出价值', value: formatYuan(totalValue) },
          { label: '净盈亏', value: formatYuan(netProfit, true) },
        ].map(({ label, value }) => (
          <div
            key={label}
            className="rounded-md bg-white/8 p-2"
          >
            <dt className="text-slate-300">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {viewMode === 'compact' && lastPull && (
        <p className="mt-2 text-xs">
          {readStr(lastPull, ['uname'])} 开出 {readStr(lastPull, ['giftName'])} ·{' '}
          {formatYuan(readNum(lastPull, ['profit']), true)}
        </p>
      )}
      {viewMode === 'full' && showRankings && sortedUsers.length > 0 && (
        <div className="my-2 grid grid-cols-2 gap-2">
          <MysteryRanking
            label="欧皇榜"
            icon={TrendingUp}
            entries={sortedUsers.filter((user) => user.netProfit > 0).slice(0, 3)}
          />
          <MysteryRanking
            label="非酋榜"
            icon={TrendingDown}
            entries={sortedUsers
              .filter((user) => user.netProfit < 0)
              .reverse()
              .slice(0, 3)}
          />
        </div>
      )}

      {viewMode === 'full' && showGiftStats && giftStats.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {giftStats.slice(0, 6).map((g) => (
            <Badge
              key={g.name}
              variant="secondary"
              className="border-white/10 bg-white/8 text-[11px] text-slate-200"
            >
              <Gift className="mr-1 size-3 text-amber-300" />
              {g.name} ×{g.count} · {formatYuan(g.totalValue)}
            </Badge>
          ))}
        </div>
      )}
    </div>
  )
}
