import { unwrapOk } from '@vtsuru/api'
import type { ResponseBasePointGoodsModel, ResponseUserCheckInModel } from '@vtsuru/api/generated'
import { getApiCheckinRanking } from '@vtsuru/api/generated/check-in'
import { getApiMusicRequestGetWaiting } from '@vtsuru/api/generated/music-request'
import { getApiPointGetGoods } from '@vtsuru/api/generated/point'
import { getApiScheduleGet } from '@vtsuru/api/generated/schedule'
import { getApiUserInfo } from '@vtsuru/api/generated/user'
import { normalizeObsStoreUserId } from '@vtsuru/shared'
import { Badge, cn, Empty } from '@vtsuru/ui/lite'
import {
  Calendar,
  CheckCircle2,
  CheckSquare,
  Coins,
  Disc3,
  Film,
  Gift,
  Radio,
  Sparkles,
  Square,
  Subtitles,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { asRecord, readArray, readBool, readNum, readStr } from '../lib/obs-params'
import {
  getWidgetThemeSurfaceClass,
  parseWidgetTheme,
  useWidgetGoogleFont,
  type ObsWidgetRenderProps,
} from './widget-types'

function formatCount(v: number): string {
  const safe = Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0
  if (safe >= 10_000) return `${(safe / 10_000).toFixed(1)}万`
  return safe.toLocaleString('zh-CN')
}

export function LiveHudWidget({ config, runtime }: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const layout = readStr(config, ['layout'], 'pill')
  const size = readStr(config, ['size'], 'standard')
  const accent = readStr(config, ['accentColor'], '#38bdf8')
  const showLiveDot = readBool(config, ['showLiveDot'], true)
  const liveLabel = readStr(config, ['liveLabel'], 'LIVE')
  const useSampleData = readBool(config, ['useSampleData'], true)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const vis = asRecord(config.visibleMetrics) ?? {}
  const metrics = asRecord(config.metrics) ?? runtime

  const isLive = useSampleData ? true : readBool(metrics, ['isLive', 'live'], true)
  const onlineRank = useSampleData ? 1286 : readNum(metrics, ['onlineRank', 'viewers', 'online'], 0)
  const totalLikes = useSampleData
    ? 38420
    : readNum(metrics, ['totalLikes', 'likes', 'likeCount'], 0)
  const watchedCount = useSampleData ? 19650 : readNum(metrics, ['watchedCount', 'watched'], 0)
  const fansCount = useSampleData ? 54280 : readNum(metrics, ['fansCount', 'fans'], 0)
  const guardCount = useSampleData ? 92 : readNum(metrics, ['guardCount', 'guards'], 0)
  const danmakuCount = useSampleData ? 4318 : readNum(metrics, ['danmakuCount'], 0)
  const liveStartAt = readNum(metrics, ['liveStartAt'], 0)

  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const diffSec = liveStartAt > 0 ? Math.max(0, Math.floor((nowMs - liveStartAt) / 1000)) : 5420
  const durStr = [Math.floor(diffSec / 3600), Math.floor((diffSec % 3600) / 60), diffSec % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')

  const metricItems: Array<{ key: string; label: string; value: string }> = []
  if (vis.onlineRank !== false)
    metricItems.push({ key: 'onlineRank', label: '在线', value: formatCount(onlineRank) })
  if (vis.totalLikes !== false)
    metricItems.push({ key: 'totalLikes', label: '点赞', value: formatCount(totalLikes) })
  if (vis.watchedCount === true)
    metricItems.push({ key: 'watchedCount', label: '看过', value: formatCount(watchedCount) })
  if (vis.fansCount !== false)
    metricItems.push({ key: 'fansCount', label: '粉丝', value: formatCount(fansCount) })
  if (vis.guardCount !== false)
    metricItems.push({ key: 'guardCount', label: '舰长', value: formatCount(guardCount) })
  if (vis.liveDuration !== false)
    metricItems.push({ key: 'liveDuration', label: '时长', value: durStr })
  if (vis.danmakuCount === true)
    metricItems.push({ key: 'danmakuCount', label: '弹幕', value: formatCount(danmakuCount) })

  return (
    <div
      className={cn(
        'border text-slate-50 tabular-nums',
        getWidgetThemeSurfaceClass(theme),
        layout === 'pill'
          ? 'inline-flex flex-wrap items-center gap-3 rounded-full px-4 py-2'
          : layout === 'vertical'
            ? 'flex w-52 flex-col gap-2 rounded-2xl p-3.5'
            : 'grid grid-cols-3 gap-2.5 rounded-2xl p-3.5',
        size === 'compact' ? 'text-[11px]' : 'text-xs',
      )}
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
      <span className="inline-flex items-center gap-1.5 font-bold">
        {showLiveDot && (
          <Radio
            className={cn('size-3.5', isLive ? 'animate-pulse text-rose-400' : 'text-slate-500')}
          />
        )}
        <span style={isLive ? { color: accent } : undefined}>{isLive ? liveLabel : '离线'}</span>
      </span>

      {metricItems.map((m) => (
        <span
          key={m.key}
          className={cn(
            'inline-flex items-center gap-1',
            layout === 'vertical' && 'justify-between',
          )}
        >
          <span className="text-slate-400">{m.label}</span>
          <strong className="font-bold text-slate-50">{m.value}</strong>
        </span>
      ))}
    </div>
  )
}

export function GiftBoardWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const viewMode = readStr(config, ['viewMode'], 'ranking')
  const cycleIntervalSec = Math.max(3, readNum(config, ['cycleIntervalSec'], 10))
  const accent = readStr(config, ['accentColor'], '#f59e0b')
  const maxItems = Math.max(1, Math.min(20, readNum(config, ['maxItems'], 8)))
  const showEmptySample = readBool(config, ['showEmptySample'], true)
  const showPrice = readBool(config, ['showPrice'], true)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const titles: Record<string, string> = {
    ranking: readStr(config, ['titleRanking'], '本场投喂排行'),
    thanks: readStr(config, ['titleThanks'], '实时感谢流'),
    guards: readStr(config, ['titleGuards'], '本场大航海'),
  }

  const [tab, setTab] = useState<'ranking' | 'thanks' | 'guards'>(
    viewMode === 'thanks' || viewMode === 'guards' ? viewMode : 'ranking',
  )

  useEffect(() => {
    if (viewMode !== 'auto_cycle') return
    const order: Array<'ranking' | 'thanks' | 'guards'> = ['ranking', 'thanks', 'guards']
    const timer = window.setInterval(() => {
      setTab((prev) => order[(order.indexOf(prev) + 1) % order.length]!)
    }, cycleIntervalSec * 1000)
    return () => window.clearInterval(timer)
  }, [cycleIntervalSec, viewMode])

  useEffect(() => {
    return subscribeAction?.((action) => {
      if (readStr(action, ['type']) === 'SWITCH_TAB') {
        const next = readStr(action, ['tab'])
        if (next === 'ranking' || next === 'thanks' || next === 'guards') setTab(next)
      }
    })
  }, [subscribeAction])

  const activeTab =
    viewMode === 'auto_cycle'
      ? tab
      : viewMode === 'thanks' || viewMode === 'guards'
        ? viewMode
        : 'ranking'

  const rawRank =
    readArray(config, ['ranking']).length > 0
      ? readArray(config, ['ranking'])
      : readArray(runtime, ['items', 'ranks'])
  const rawThanks = readArray(config, ['thanks'])
  const rawGuards = readArray(config, ['guards'])

  const sampleList = showEmptySample
    ? [
        { id: 's1', name: '星海巡航官', sub: '提督', price: 1998 },
        { id: 's2', name: '早安打call机', sub: '醒目留言', price: 520 },
        { id: 's3', name: '奶油泡芙控', sub: '璀璨星河 ×3', price: 298 },
      ]
    : []

  const listSource =
    activeTab === 'thanks' ? rawThanks : activeTab === 'guards' ? rawGuards : rawRank

  const rows =
    listSource.length > 0
      ? listSource.slice(0, maxItems).map((item, idx) => {
          const r = asRecord(item)
          return {
            id: readStr(r, ['id', 'uid'], String(idx)),
            name: readStr(r, ['uname', 'name'], `观众 ${idx + 1}`),
            sub: readStr(r, ['itemName'], ''),
            price: readNum(r, ['totalPaid', 'totalPrice', 'price', 'total'], 0),
          }
        })
      : sampleList

  return (
    <div
      className={cn(
        'w-full max-w-[380px] rounded-2xl border p-3.5 text-slate-50',
        getWidgetThemeSurfaceClass(theme),
      )}
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold">
          <Gift
            className="size-4 shrink-0"
            style={{ color: accent }}
          />
          <span>{titles[activeTab] ?? '礼物感谢榜'}</span>
        </div>
        <Badge
          variant="secondary"
          className="border-white/15 bg-white/10 tabular-nums text-slate-100"
        >
          {rows.length} 条
        </Badge>
      </div>
      {rows.length === 0 ? (
        <Empty
          title="暂无记录"
          className="py-3 text-slate-400"
        />
      ) : (
        <div className="flex flex-col gap-1.5">
          {rows.map((item, idx) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-white/6 px-2.5 py-1.5 text-xs"
            >
              <span className="min-w-0 truncate">
                <span className="mr-1.5 font-mono opacity-60">#{idx + 1}</span>
                <span className="font-semibold">{item.name}</span>
                {item.sub && <span className="ml-1.5 text-slate-400">{item.sub}</span>}
              </span>
              {showPrice && (
                <span className="shrink-0 font-bold tabular-nums text-amber-200">
                  ￥{item.price.toFixed(0)}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const WEEK_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const SAMPLE_DAYS = [
  [{ id: 's1', time: '20:00', title: '杂谈开播 · 聊聊本周新计划', tag: '杂谈' }],
  [{ id: 's2', time: '20:30', title: '游戏联机派对', tag: '游戏' }],
  [],
  [{ id: 's4', time: '21:00', title: '吉他弹唱 & 点歌回', tag: '歌回' }],
  [{ id: 's5', time: '20:00', title: '水友赛互动', tag: '联动' }],
  [{ id: 's6', time: '20:30', title: '周末歌回', tag: '歌回' }],
  [],
]

export function ScheduleWidget({ userId = '', config }: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const title = readStr(config, ['title'], '本周直播日程')
  const subtitle = readStr(config, ['subtitle'], '')
  const layout = readStr(config, ['layout'], 'list')
  const accent = readStr(config, ['accentColor'], '#38bdf8')
  const hideEmptyDays = readBool(config, ['hideEmptyDays'], false)
  const restDayText = readStr(config, ['restDayText'], '休息日')
  const useSampleData = readBool(config, ['useSampleData'], false)
  const refreshMinutes = Math.max(1, readNum(config, ['refreshIntervalMinutes'], 10))
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const [schedule, setSchedule] = useState<{ userId: string; days: typeof SAMPLE_DAYS }>()

  useEffect(() => {
    if (useSampleData || !userId) return
    const controller = new AbortController()
    const fetchSchedule = async () => {
      try {
        const weeks = unwrapOk(
          await getApiScheduleGet({ id: userId }, { signal: controller.signal }),
        )
        const now = new Date()
        const thursday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
        thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7))
        const year = thursday.getUTCFullYear()
        const week = Math.ceil(((thursday.getTime() - Date.UTC(year, 0, 1)) / 86_400_000 + 1) / 7)
        const current = (weeks ?? []).find((item) => item.year === year && item.week === week)
        if (!controller.signal.aborted) {
          const days =
            current?.days.map((entries, day) =>
              entries.map((entry, index) => ({
                id: entry.id || `d-${day}-${index}`,
                time: entry.time ?? '',
                title: entry.title || '待定',
                tag: entry.tag ?? '',
              })),
            ) ?? []
          setSchedule({ userId, days })
        }
      } catch {
        if (!controller.signal.aborted) setSchedule({ userId, days: [] })
      }
    }
    void fetchSchedule()
    const timer = window.setInterval(() => void fetchSchedule(), refreshMinutes * 60_000)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [refreshMinutes, useSampleData, userId])

  const daysData = useSampleData ? SAMPLE_DAYS : schedule?.userId === userId ? schedule.days : []
  const dayRows = WEEK_LABELS.map((label, idx) => ({
    label,
    entries: daysData[idx] ?? [],
  })).filter((d) => !hideEmptyDays || d.entries.length > 0)

  return (
    <div
      className={cn(
        'rounded-2xl border p-3.5 text-slate-50',
        getWidgetThemeSurfaceClass(theme),
        layout === 'strip' ? 'w-full max-w-[780px]' : 'w-full max-w-[440px]',
      )}
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold">
          <Calendar
            className="size-4 shrink-0"
            style={{ color: accent }}
          />
          <span>{title}</span>
        </div>
        {subtitle && <span className="text-[11px] text-slate-400">{subtitle}</span>}
      </div>

      <div
        className={cn(
          'gap-1.5',
          layout === 'strip'
            ? 'grid grid-cols-7'
            : layout === 'cards'
              ? 'grid grid-cols-2'
              : 'flex flex-col',
        )}
      >
        {dayRows.map((day) => (
          <div
            key={day.label}
            className="rounded-lg bg-white/6 px-2.5 py-1.5 text-xs"
          >
            <div
              className="font-bold"
              style={{ color: accent }}
            >
              {day.label}
            </div>
            {day.entries.length === 0 ? (
              <div className="mt-0.5 text-[11px] text-slate-400">{restDayText}</div>
            ) : (
              day.entries.map((entry) => (
                <div
                  key={entry.id}
                  className="mt-0.5 flex items-center justify-between gap-1.5"
                >
                  <span className="truncate">{entry.title}</span>
                  {entry.time && (
                    <span className="shrink-0 font-mono text-[10px] text-slate-400">
                      {entry.time}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export function NowPlayingWidget({
  userId = '',
  config,
  runtime,
  subscribeAction,
}: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const source = readStr(config, ['source'], 'manual')
  const layout = readStr(config, ['layout'], 'vinyl')
  const accent = readStr(config, ['accentColor'], '#38bdf8')
  const showRequester = readBool(config, ['showRequester'], true)
  const showProgress = readBool(config, ['showProgress'], true)
  const showVisualizer = readBool(config, ['showVisualizer'], true)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const [musicReqPlaying, setMusicReqPlaying] = useState<{
    title: string
    artist: string
    cover: string
    requester: string
  } | null>(null)
  const [playOverride, setPlayOverride] = useState<boolean | null>(null)

  useEffect(() => {
    return subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      if (t === 'PLAY') setPlayOverride(true)
      else if (t === 'PAUSE') setPlayOverride(false)
    })
  }, [subscribeAction])

  useEffect(() => {
    if (source !== 'music_request' || !userId) return
    let disposed = false
    const poll = async () => {
      try {
        const { playing } = unwrapOk(await getApiMusicRequestGetWaiting({ id: Number(userId) }))
        if (disposed) return
        setMusicReqPlaying(
          playing
            ? {
                title: playing.music.name,
                artist: playing.music.author.join(' / '),
                cover: playing.music.cover ?? '',
                requester: playing.from?.name || '主播添加',
              }
            : null,
        )
      } catch {
        // Optional sync
      }
    }
    void poll()
    const timer = window.setInterval(() => void poll(), 8000)
    return () => {
      disposed = true
      window.clearInterval(timer)
    }
  }, [source, userId])

  const title =
    (source === 'music_request' ? musicReqPlaying?.title : '') ||
    readStr(config, ['title'], readStr(runtime, ['title', 'songName'], '夜に駆ける'))
  const artist =
    (source === 'music_request' ? musicReqPlaying?.artist : '') ||
    readStr(config, ['artist'], readStr(runtime, ['artist', 'singer'], 'YOASOBI'))
  const cover =
    (source === 'music_request' ? musicReqPlaying?.cover : '') ||
    readStr(config, ['coverUrl', 'cover'], readStr(runtime, ['cover'], ''))
  const requester =
    (source === 'music_request' ? musicReqPlaying?.requester : '') ||
    readStr(config, ['requester'], '')
  const playing =
    playOverride ?? readBool(config, ['isPlaying'], readBool(runtime, ['playing'], true))
  const durationSec = Math.max(1, readNum(config, ['durationSec'], 240))
  const elapsedSec = readNum(config, ['elapsedSec'], 64)
  const pct = Math.min(100, Math.max(0, (elapsedSec / durationSec) * 100))
  const lyricsText = readStr(config, ['lyricsText'], '')
  const firstLyric = lyricsText
    .split(/\r?\n/)
    .map((l) => l.replace(/\[[^\]]+\]/g, '').trim())
    .find(Boolean)

  return (
    <div
      className={cn(
        'flex w-full max-w-[380px] flex-col gap-2 rounded-2xl border px-3.5 py-2.5 text-slate-50',
        getWidgetThemeSurfaceClass(theme),
      )}
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
      <div className="flex items-center gap-3">
        <div
          className={cn(
            'flex size-12 shrink-0 items-center justify-center overflow-hidden bg-slate-800/90',
            layout === 'vinyl' ? 'rounded-full border border-white/20' : 'rounded-lg',
          )}
        >
          {cover ? (
            <img
              src={cover}
              alt={title}
              className={cn(
                'size-full object-cover',
                layout === 'vinyl' && playing && 'animate-[obs-spin_6s_linear_infinite]',
              )}
            />
          ) : (
            <Disc3
              className={cn('size-6', playing && 'animate-[obs-spin_4s_linear_infinite]')}
              style={{ color: accent }}
            />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-bold">{title}</div>
          <div className="mt-0.5 flex items-center gap-2 truncate text-xs text-slate-400">
            {artist && <span>{artist}</span>}
            {showRequester && requester && <span>· {requester}</span>}
          </div>
        </div>
        {showVisualizer && playing && (
          <div className="flex h-4 items-end gap-0.5">
            <span
              className="w-1 animate-pulse rounded-full bg-sky-400"
              style={{ height: '65%', backgroundColor: accent }}
            />
            <span
              className="w-1 animate-pulse rounded-full bg-sky-400"
              style={{ height: '100%', backgroundColor: accent }}
            />
            <span
              className="w-1 animate-pulse rounded-full bg-sky-400"
              style={{ height: '45%', backgroundColor: accent }}
            />
          </div>
        )}
      </div>

      {layout === 'lyric' && firstLyric && (
        <div
          className="truncate text-center text-xs font-medium"
          style={{ color: accent }}
        >
          {firstLyric}
        </div>
      )}

      {showProgress && (
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full"
            style={{ width: `${pct}%`, backgroundColor: accent }}
          />
        </div>
      )}
    </div>
  )
}

export function ChecklistWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const title = readStr(config, ['title'], '今日直播清单')
  const subtitle = readStr(config, ['subtitle'], '')
  const accent = readStr(config, ['accentColor'], '#38bdf8')
  const hideCompleted = readBool(config, ['hideCompleted'], false)
  const maxVisible = Math.max(1, Math.min(20, readNum(config, ['maxVisible'], 6)))
  const showProgress = readBool(config, ['showProgress'], true)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const raw =
    readArray(config, ['items']).length > 0
      ? readArray(config, ['items'])
      : readArray(runtime, ['items'])

  const [statusOverride, setStatusOverride] = useState<Record<string, string>>({})

  useEffect(() => {
    return subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      if (t === 'RESET_ALL') {
        setStatusOverride({})
      } else if (t === 'STATUS_CHANGED') {
        const id = readStr(action, ['id'])
        const status = readStr(action, ['status'], 'pending')
        if (id) setStatusOverride((prev) => ({ ...prev, [id]: status }))
      }
    })
  }, [subscribeAction])

  const items = raw.map((entry, i) => {
    const rec = asRecord(entry)
    const id = readStr(rec, ['id'], String(i))
    const baseStatus =
      readStr(rec, ['status']) ||
      (readBool(rec, ['done', 'checked', 'completed'], false) ? 'done' : 'pending')
    const status = statusOverride[id] ?? baseStatus
    return {
      id,
      text: readStr(rec, ['text', 'title', 'label'], `待办 ${i + 1}`),
      status,
    }
  })

  const doneCount = items.filter((i) => i.status === 'done').length
  const visible = (hideCompleted ? items.filter((i) => i.status !== 'done') : items).slice(
    0,
    maxVisible,
  )

  return (
    <div
      className={cn(
        'w-full max-w-[380px] rounded-2xl border p-3.5 text-slate-50',
        getWidgetThemeSurfaceClass(theme),
      )}
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold">
            <CheckSquare
              className="size-4 shrink-0"
              style={{ color: accent }}
            />
            <span className="truncate">{title}</span>
          </div>
          {subtitle && <div className="text-[10px] text-slate-400">{subtitle}</div>}
        </div>
        {showProgress && (
          <Badge
            variant="secondary"
            className="border-white/15 bg-white/10 tabular-nums text-slate-100"
          >
            {doneCount}/{items.length}
          </Badge>
        )}
      </div>

      {visible.length === 0 ? (
        <Empty
          title="暂无清单条目"
          className="py-3 text-slate-400"
        />
      ) : (
        <div className="flex flex-col gap-1.5">
          {visible.map((item) => (
            <div
              key={item.id}
              className={cn(
                'flex items-center gap-2 rounded-lg px-2 py-1 text-xs',
                item.status === 'active' && 'bg-white/10 font-semibold',
              )}
            >
              {item.status === 'done' ? (
                <CheckCircle2 className="size-3.5 shrink-0 text-emerald-400" />
              ) : item.status === 'active' ? (
                <Sparkles
                  className="size-3.5 shrink-0"
                  style={{ color: accent }}
                />
              ) : (
                <Square className="size-3.5 shrink-0 text-slate-500" />
              )}
              <span
                className={cn(
                  'truncate',
                  item.status === 'done' ? 'text-slate-400 line-through' : 'text-slate-50',
                )}
              >
                {item.text}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

type ShowcaseGoods = Pick<ResponseBasePointGoodsModel, 'id' | 'name' | 'price'>
type ShowcaseCheckIn = Pick<ResponseUserCheckInModel, 'ouId' | 'name' | 'points'>

const SAMPLE_GOODS: ShowcaseGoods[] = [
  { id: 1, name: '限定亚克力立牌', price: 1200 },
  { id: 2, name: '定制专属起床铃声', price: 680 },
  { id: 3, name: '点歌插队券', price: 300 },
]
const SAMPLE_CHECKINS: ShowcaseCheckIn[] = [
  { name: '星尘观测者', points: 3860 },
  { name: '夜航船长', points: 2940 },
]

export function PointShowcaseWidget({ userId = '', config }: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const mode = readStr(config, ['mode'], 'cycle')
  const title = readStr(config, ['title'], '积分商城 · 签到榜')
  const ctaText = readStr(config, ['ctaText'], '直播间发送「签到」领积分兑换好礼')
  const rotateSec = Math.max(3, readNum(config, ['rotateIntervalSeconds'], 8))
  const maxItems = Math.max(1, Math.min(10, readNum(config, ['maxItems'], 5)))
  const accent = readStr(config, ['accentColor'], '#f59e0b')
  const useSampleData = readBool(config, ['useSampleData'], false)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const [results, setResults] = useState<{
    userId: string
    goods: ShowcaseGoods[]
    checkins: ShowcaseCheckIn[]
  }>()
  const [slide, setSlide] = useState<'goods' | 'checkin'>(mode === 'checkin' ? 'checkin' : 'goods')

  useEffect(() => {
    if (mode !== 'cycle') return
    const timer = window.setInterval(() => {
      setSlide((s) => (s === 'goods' ? 'checkin' : 'goods'))
    }, rotateSec * 1000)
    return () => window.clearInterval(timer)
  }, [mode, rotateSec])

  useEffect(() => {
    if (useSampleData || !userId) return
    const controller = new AbortController()
    const options = { signal: controller.signal }
    const loadRanking = async () => {
      const normalizedId = normalizeObsStoreUserId(userId)
      const vId = normalizedId
        ? Number(normalizedId)
        : unwrapOk(await getApiUserInfo({ id: userId }, options)).id
      return unwrapOk(await getApiCheckinRanking({ vId, count: maxItems }, options))
    }
    void Promise.allSettled([
      mode === 'checkin'
        ? []
        : getApiPointGetGoods({ id: userId }, options).then((res) => unwrapOk(res)),
      mode === 'goods' ? [] : loadRanking(),
    ]).then(([goods, checkins]) => {
      if (controller.signal.aborted) return
      setResults({
        userId,
        goods: goods.status === 'fulfilled' ? (goods.value ?? []) : [],
        checkins: checkins.status === 'fulfilled' ? (checkins.value ?? []) : [],
      })
    })
    return () => controller.abort()
  }, [maxItems, mode, useSampleData, userId])

  const liveResults = results?.userId === userId ? results : undefined
  const goods = useSampleData ? SAMPLE_GOODS : (liveResults?.goods ?? [])
  const checkins = useSampleData ? SAMPLE_CHECKINS : (liveResults?.checkins ?? [])
  const activeSlide = mode === 'goods' ? 'goods' : mode === 'checkin' ? 'checkin' : slide
  const empty = activeSlide === 'goods' ? goods.length === 0 : checkins.length === 0

  return (
    <div
      className={cn(
        'w-full max-w-[360px] rounded-2xl border p-3.5 text-slate-50',
        getWidgetThemeSurfaceClass(theme),
      )}
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold">
          <Coins
            className="size-4 shrink-0"
            style={{ color: accent }}
          />
          <span>{title}</span>
        </div>
        <Badge
          variant="secondary"
          className="border-white/15 bg-white/10 text-[10px] text-slate-200"
        >
          {activeSlide === 'goods' ? '积分兑换' : '签到榜'}
        </Badge>
      </div>
      <div className="space-y-1.5">
        {empty && (
          <Empty
            title={activeSlide === 'goods' ? '暂无可展示的商品' : '暂无签到排行'}
            className="py-3 text-slate-400"
          />
        )}
        {activeSlide === 'goods'
          ? goods.slice(0, maxItems).map((g) => (
              <div
                key={g.id}
                className="flex justify-between rounded-lg bg-white/6 px-2.5 py-1.5 text-xs"
              >
                <span className="truncate font-medium">{g.name}</span>
                <span
                  className="shrink-0 font-bold tabular-nums"
                  style={{ color: accent }}
                >
                  {g.price} 积分
                </span>
              </div>
            ))
          : checkins.slice(0, maxItems).map((c, idx) => (
              <div
                key={c.ouId ?? idx}
                className="flex justify-between rounded-lg bg-white/6 px-2.5 py-1.5 text-xs"
              >
                <span className="truncate font-medium">
                  #{idx + 1} {c.name}
                </span>
                <span
                  className="shrink-0 font-bold tabular-nums"
                  style={{ color: accent }}
                >
                  {c.points} 分
                </span>
              </div>
            ))}
      </div>
      {ctaText && <div className="mt-2 truncate text-[11px] text-slate-400">{ctaText}</div>}
    </div>
  )
}

export function VideoCollectWidget({ config, runtime }: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const mode = readStr(config, ['mode'], 'watch')
  const badgeLabel = readStr(config, ['badgeLabel'], '正在鉴赏')
  const accent = readStr(config, ['accentColor'], '#ec4899')
  const showMessage = readBool(config, ['showMessage'], true)
  const showUpName = readBool(config, ['showUpName'], true)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const pushed = asRecord(runtime.currentVideo)
  const currentVideo =
    mode === 'watch' &&
    !readBool(config, ['useSampleData'], true) &&
    pushed?.bvid === config.currentBvid
      ? pushed
      : null
  const title = readStr(
    currentVideo,
    ['title'],
    readStr(
      config,
      ['manualTitle'],
      readStr(runtime, ['currentTitle', 'title'], '【手书】主播一周年高能名场面混剪'),
    ),
  )
  const sender = currentVideo
    ? readStr(currentVideo, ['sender'])
    : readStr(config, ['manualSender'], readStr(runtime, ['sender'], '茶话会课代表'))
  const upName = currentVideo
    ? readStr(currentVideo, ['upName'])
    : readStr(config, ['manualUpName'], '剪辑小能手')
  const message = currentVideo
    ? readStr(currentVideo, ['message'])
    : readStr(config, ['manualMessage'], '欢迎投递视频征集！')
  const indexLabel = readStr(
    currentVideo,
    ['indexLabel'],
    readStr(config, ['manualIndexLabel'], '1 / 12'),
  )

  return (
    <div
      className={cn(
        'w-full max-w-[400px] rounded-2xl border p-3.5 text-slate-50',
        getWidgetThemeSurfaceClass(theme),
      )}
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold">
          <Film
            className="size-4 shrink-0"
            style={{ color: accent }}
          />
          <span>{badgeLabel}</span>
        </div>
        <Badge
          variant="secondary"
          className="border-white/15 bg-white/10 tabular-nums text-slate-200"
        >
          {mode === 'summary' ? '征集汇总' : indexLabel}
        </Badge>
      </div>
      <div className="text-sm font-bold leading-snug">{title}</div>
      <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-slate-400">
        {sender && <span>推荐：{sender}</span>}
        {showUpName && upName && <span>UP：{upName}</span>}
      </div>
      {showMessage && message && (
        <div className="mt-1.5 rounded-lg bg-white/6 px-2.5 py-1.5 text-xs text-slate-200">
          {message}
        </div>
      )}
    </div>
  )
}

export function CounterWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const title = readStr(config, ['title', 'label'], '计数器')
  const baseCount = readNum(runtime, ['count', 'value'], readNum(config, ['count', 'value'], 0))
  const target = readNum(config, ['target'], 0)
  const prefix = readStr(config, ['prefix'], '')
  const suffix = readStr(config, ['suffix', 'unit'], '')
  const showProgress = readBool(config, ['showProgress'], false)
  const accent = readStr(config, ['accentColor', 'color'], '#38bdf8')
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const [delta, setDelta] = useState(0)
  const prevBaseRef = useRef(baseCount)

  useEffect(() => {
    if (prevBaseRef.current !== baseCount) {
      prevBaseRef.current = baseCount
      const timer = window.setTimeout(() => setDelta(0), 0)
      return () => window.clearTimeout(timer)
    }
  }, [baseCount])

  useEffect(() => {
    return subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      if (t === 'INCREMENT') setDelta((d) => d + readNum(action, ['amount'], 1))
      else if (t === 'DECREMENT') setDelta((d) => d - readNum(action, ['amount'], 1))
      else if (t === 'RESET') setDelta(-baseCount)
    })
  }, [baseCount, subscribeAction])

  const count = Math.max(0, baseCount + delta)
  const pct = target > 0 ? Math.min(100, Math.max(0, (count / target) * 100)) : 0

  return (
    <div
      className={cn(
        'w-full max-w-[300px] rounded-2xl border p-3.5 text-slate-50',
        getWidgetThemeSurfaceClass(theme),
      )}
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold">
        <span className="inline-flex items-center gap-1.5">
          <Sparkles
            className="size-4 shrink-0"
            style={{ color: accent }}
          />
          {title}
        </span>
        {prefix && <span className="font-mono text-[10px] text-slate-400">{prefix}</span>}
      </div>

      <div className="flex items-baseline gap-1.5 tabular-nums">
        <span
          className="text-4xl font-extrabold leading-none"
          style={{ color: accent }}
        >
          {count}
        </span>
        {suffix && <span className="text-sm text-slate-300">{suffix}</span>}
        {target > 0 && <span className="ml-auto text-xs text-slate-400">/ {target}</span>}
      </div>

      {showProgress && target > 0 && (
        <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-400/20">
          <div
            className="h-full rounded-full transition-[width] duration-200 ease-out"
            style={{ width: `${pct}%`, backgroundColor: accent }}
          />
        </div>
      )}
    </div>
  )
}

export function SubtitleWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const maxLines = Math.max(1, Math.min(6, readNum(config, ['maxLines'], 2)))
  const fadeSeconds = Math.max(0, readNum(config, ['fadeSeconds'], 8))
  const fontSize = Math.max(14, Math.min(64, readNum(config, ['fontSize'], 28)))
  const fontWeight = readNum(config, ['fontWeight'], 700)
  const textColor = readStr(config, ['textColor'], '#ffffff')
  const strokeColor = readStr(config, ['strokeColor'], '#000000')
  const bgColor = readStr(config, ['bgColor'], 'rgba(15, 23, 42, 0.55)')
  const align = readStr(config, ['align'], 'center')
  const showPartial = readBool(config, ['showPartial'], true)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const [pushedLines, setPushedLines] = useState<Array<{ text: string; ts: number }>>([])
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (fadeSeconds <= 0) return
    const timer = window.setInterval(() => setNowMs(Date.now()), 500)
    return () => window.clearInterval(timer)
  }, [fadeSeconds])

  useEffect(() => {
    return subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      if (t === 'clear') {
        setPushedLines([])
      } else if (t === 'push') {
        const text = readStr(action, ['text'])
        if (text) {
          setPushedLines((prev) => [...prev.slice(-8), { text, ts: Date.now() }])
        }
      }
    })
  }, [subscribeAction])

  const subtitle = { ...config, ...runtime }
  const configLines = readArray(subtitle, ['lines']).map((item) => {
    const r = asRecord(item)
    return {
      text: readStr(r, ['text']),
      ts: readNum(r, ['ts'], 0),
    }
  })

  const allLines = [...configLines, ...pushedLines]
    .filter((l) => l.text)
    .filter((l) => fadeSeconds <= 0 || l.ts === 0 || nowMs - l.ts <= fadeSeconds * 1000)
    .slice(-maxLines)

  const partial = showPartial
    ? readStr(subtitle, ['partialText', 'text', 'subtitle', 'content'], '')
    : ''

  const alignClass =
    align === 'left' ? 'text-left' : align === 'right' ? 'text-right' : 'text-center'

  return (
    <div
      className={cn('max-w-2xl rounded-xl px-4.5 py-2.5', alignClass)}
      style={{
        backgroundColor: bgColor,
        color: textColor,
        fontSize,
        fontWeight,
        fontFamily: fontCss,
        textShadow: strokeColor ? `0 2px 6px ${strokeColor}, 0 0 2px ${strokeColor}` : undefined,
      }}
    >
      {allLines.length === 0 && !partial ? (
        <div className="inline-flex items-center gap-1.5 text-sm font-medium opacity-75">
          <Subtitles className="size-4 shrink-0 text-sky-400" />
          <span>等待字幕输入…</span>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          {allLines.map((line, i) => (
            <div key={`${line.ts}-${i}`}>{line.text}</div>
          ))}
          {partial && <div className="opacity-80">{partial}</div>}
        </div>
      )}
    </div>
  )
}
