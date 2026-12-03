import { getCurrentWindow } from '@tauri-apps/api/window'
import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { acquireGoogleFont } from '@vtsuru/shared'
import { Avatar, AvatarFallback, AvatarImage, Badge, Button, SimpleTooltip } from '@vtsuru/ui'
import { Copy, Coins, Eye, Lock, ThumbsUp, Unlock, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { DanmakuOverlayEntry, useVisibleDanmaku } from '../components/DanmakuOverlayEntry'
import { GiftOverlayRankings, useGiftRankingSnapshot } from '../components/GiftOverlayRankings'
import { useGiftOverlayEntries } from '../stores/giftOverlayPresentation'
import { dedupeGiftThanks, formatGiftThanks } from '../stores/giftThanks'
import type { OfficialStatsSnapshot } from '../stores/infoStore'
import {
  DANMAKU_FEED_LIMIT,
  DANMAKU_OVERLAY_CHANNEL,
  DEFAULT_DANMAKU_SETTINGS,
  DEFAULT_GIFT_SETTINGS,
  GIFT_OVERLAY_CHANNEL,
  reportOverlayInteractiveRects,
  type AggregatedGiftEntry,
  type DanmakuWindowSettings,
  type GiftWindowSettings,
} from '../stores/overlayWindowStore'
import { isTauriRuntime } from '../tauri/runtime'

function useDanmakuOverlayState() {
  const [feed, setFeed] = useState<DanmakuEventModel[]>([])
  const [stats, setStats] = useState<OfficialStatsSnapshot>({
    popularity: 0,
    watched: 0,
    watchedText: '0',
    likeCount: 0,
    onlineCount: 0,
  })
  const [settings, setSettings] = useState(DEFAULT_DANMAKU_SETTINGS)
  const [income, setIncome] = useState(0)
  const [hideIncome, setHideIncome] = useState(false)
  const channelRef = useRef<BroadcastChannel | null>(null)

  useEffect(() => {
    document.documentElement.classList.add('bg-transparent')
    document.body.classList.add('bg-transparent')
    const channel = new BroadcastChannel(DANMAKU_OVERLAY_CHANNEL)
    channelRef.current = channel
    channel.addEventListener(
      'message',
      ({
        data,
      }: MessageEvent<{
        type: string
        event?: DanmakuEventModel
        feed?: DanmakuEventModel[]
        stats?: OfficialStatsSnapshot
        settings?: DanmakuWindowSettings
        income?: number
        hideIncome?: boolean
      }>) => {
        if (data.feed) setFeed(data.feed)
        if (data.stats) setStats(data.stats)
        if (data.settings) setSettings({ ...DEFAULT_DANMAKU_SETTINGS, ...data.settings })
        if (data.income !== undefined) setIncome(data.income)
        if (data.hideIncome !== undefined) setHideIncome(data.hideIncome)
        if (data.type === 'event' && data.event) {
          const event = data.event
          setFeed((previous) => [...previous, event].slice(-DANMAKU_FEED_LIMIT))
        } else if (data.type === 'clear') {
          setFeed([])
        }
      },
    )
    channel.postMessage({ type: 'request-sync' })
    return () => channel.close()
  }, [])

  return { feed, stats, settings, income, hideIncome, channelRef }
}

function DanmakuOverlayStats({
  stats,
  settings,
  income,
  hideIncome,
}: {
  stats: OfficialStatsSnapshot
  settings: DanmakuWindowSettings
  income: number
  hideIncome: boolean
}) {
  const metrics = [
    {
      show: settings.showWatchedCount,
      label: '累计观看',
      icon: Eye,
      value: stats.watchedText || stats.watched,
    },
    { show: settings.showLikeCount, label: '点赞', icon: ThumbsUp, value: stats.likeCount },
    { show: settings.showOnlineCount, label: '在线观众', icon: Users, value: stats.onlineCount },
    {
      show: settings.showIncome,
      label: '本场收益',
      icon: Coins,
      value: `¥${hideIncome ? '***' : income.toFixed(1)}`,
    },
  ]
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {metrics
        .filter((metric) => metric.show)
        .map(({ label, icon: Icon, value }) => (
          <SimpleTooltip
            key={label}
            content={label}
          >
            <span
              aria-label={label}
              className="inline-flex items-center gap-1 opacity-75 tabular-nums"
            >
              <Icon className="size-3" />
              {value}
            </span>
          </SimpleTooltip>
        ))}
    </div>
  )
}

export function DanmakuOverlayWindowPage() {
  const { feed, stats, settings, income, hideIncome, channelRef } = useDanmakuOverlayState()
  const displayed = useVisibleDanmaku(feed, settings)
  const lockBtnRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (settings.fontFamily.trim() && !settings.fontFamily.includes(','))
      return acquireGoogleFont(settings.fontFamily)
  }, [settings.fontFamily])
  useEffect(() => {
    const el = lockBtnRef.current
    if (!settings.showStatusBar || !el) {
      void reportOverlayInteractiveRects('danmaku-window', [])
      return
    }
    const syncHotzone = () => {
      const rect = el.getBoundingClientRect()
      void reportOverlayInteractiveRects('danmaku-window', [
        {
          x: Math.round(rect.left),
          y: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        },
      ])
    }
    syncHotzone()
    const observer = new ResizeObserver(syncHotzone)
    observer.observe(el)
    window.addEventListener('resize', syncHotzone)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', syncHotzone)
    }
  }, [settings.showStatusBar])

  const surfaceCls =
    settings.theme === 'light'
      ? 'bg-white/85 text-zinc-900 border-zinc-200'
      : settings.theme === 'transparent'
        ? 'bg-black/30 text-white border-white/15'
        : 'bg-zinc-950/85 text-zinc-100 border-white/10'
  const incomeHidden = settings.hideIncomeAmount || hideIncome
  return (
    <main
      data-host="desktop"
      className={`flex h-screen w-screen select-none flex-col overflow-hidden border ${surfaceCls}`}
      style={{
        backgroundColor: settings.windowBackgroundColor || undefined,
        color: settings.textColor || undefined,
        borderRadius: settings.borderRadius,
        opacity: settings.opacity,
        fontFamily: settings.fontFamily || undefined,
      }}
      onMouseDown={(e) => {
        if (!isTauriRuntime() || e.buttons !== 1 || !settings.interactive) return
        if ((e.target as HTMLElement).closest('button, [role="button"]')) return
        void getCurrentWindow()
          .startDragging()
          .catch(() => {})
      }}
    >
      {settings.showStatusBar && (
        <div className="flex-between shrink-0 gap-2 border-b border-current/10 px-3 py-1.5">
          <DanmakuOverlayStats
            stats={stats}
            settings={settings}
            income={income}
            hideIncome={incomeHidden}
          />
          <div ref={lockBtnRef}>
            <SimpleTooltip content={settings.interactive ? '锁定穿透' : '解锁拖动'}>
              <Button
                size="icon-xs"
                variant="ghost"
                className="text-current hover:text-current"
                onClick={() => channelRef.current?.postMessage({ type: 'toggle-interactive' })}
                aria-label="切换弹幕浮窗交互"
              >
                {settings.interactive ? <Unlock className="size-3" /> : <Lock className="size-3" />}
              </Button>
            </SimpleTooltip>
          </div>
        </div>
      )}
      <div
        className="flex flex-1 flex-col overflow-y-auto p-2.5 scrollbar-thin"
        style={{ gap: settings.itemSpacing }}
      >
        {displayed.length === 0 ? (
          <div className="flex-center h-full opacity-60">等待弹幕事件流入</div>
        ) : (
          displayed.map((event) => (
            <DanmakuOverlayEntry
              key={event.id}
              event={event}
              settings={settings}
              hideIncome={incomeHidden}
            />
          ))
        )}
      </div>
    </main>
  )
}

function GiftOverlayEntry({
  gift,
  settings,
  now,
}: {
  gift: AggregatedGiftEntry
  settings: GiftWindowSettings
  now: number
}) {
  const seconds = Math.max(0, Math.floor((now - gift.timestamp) / 1000))
  const age =
    seconds < 5 ? '刚刚' : seconds < 60 ? `${seconds} 秒前` : `${Math.floor(seconds / 60)} 分钟前`
  return (
    <div
      className={`flex-between gap-2 rounded-md bg-black/20 ${settings.compactMode ? 'px-2 py-1' : 'px-3 py-2'}`}
      style={{
        backgroundColor: settings.backgroundColor || undefined,
        borderRadius: settings.borderRadius,
      }}
    >
      {settings.showAvatar && (
        <Avatar className="size-6 shrink-0">
          <AvatarImage
            src={gift.uface}
            referrerPolicy="no-referrer"
          />
          <AvatarFallback>{gift.uname.slice(0, 1)}</AvatarFallback>
        </Avatar>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="truncate font-medium">{gift.uname}</span>
          {settings.showTime && <span className="shrink-0 opacity-65">{age}</span>}
        </div>
        <div className="truncate opacity-75">
          {gift.name} ×{gift.count}
        </div>
      </div>
      {settings.showPrice && (
        <Badge
          variant="outline"
          className="shrink-0 border-amber-400/30 text-amber-400 tabular-nums"
          style={{ color: settings.highlightColor || undefined }}
        >
          ¥{gift.totalPrice}
        </Badge>
      )}
    </div>
  )
}

export function GiftOverlayWindowPage() {
  const [gifts, setGifts] = useState<AggregatedGiftEntry[]>([])
  const [settings, setSettings] = useState(DEFAULT_GIFT_SETTINGS)
  const { clock, displayedGifts } = useGiftOverlayEntries(gifts, settings)
  const ranking = useGiftRankingSnapshot()
  const channelRef = useRef<BroadcastChannel | null>(null)
  const lockBtnRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    document.documentElement.classList.add('bg-transparent')
    document.body.classList.add('bg-transparent')
    const bc = new BroadcastChannel(GIFT_OVERLAY_CHANNEL)
    channelRef.current = bc
    bc.onmessage = (
      ev: MessageEvent<{
        type: string
        gifts?: AggregatedGiftEntry[]
        settings?: GiftWindowSettings
      }>,
    ) => {
      if (ev.data.type === 'sync-state') {
        if (ev.data.gifts) setGifts(ev.data.gifts)
        if (ev.data.settings) setSettings({ ...DEFAULT_GIFT_SETTINGS, ...ev.data.settings })
      } else if (ev.data.type === 'gifts' && ev.data.gifts) {
        setGifts(ev.data.gifts)
      } else if (ev.data.type === 'settings' && ev.data.settings) {
        setSettings({ ...DEFAULT_GIFT_SETTINGS, ...ev.data.settings })
      } else if (ev.data.type === 'clear') {
        setGifts([])
      }
    }
    bc.postMessage({ type: 'request-sync' })
    return () => bc.close()
  }, [])

  useEffect(() => {
    const syncHotzone = () => {
      const el = lockBtnRef.current
      if (!el) return
      const r = el.getBoundingClientRect()
      void reportOverlayInteractiveRects('gift-window', [
        {
          x: Math.round(r.left),
          y: Math.round(r.top),
          width: Math.round(r.width),
          height: Math.round(r.height),
        },
      ])
    }
    syncHotzone()
    window.addEventListener('resize', syncHotzone)
    return () => window.removeEventListener('resize', syncHotzone)
  }, [settings.interactive])

  useEffect(() => {
    if (settings.fontFamily.trim()) return acquireGoogleFont(settings.fontFamily)
  }, [settings.fontFamily])

  const surfaceCls =
    settings.theme === 'light'
      ? 'bg-white/90 text-zinc-900 border-zinc-200'
      : settings.theme === 'transparent'
        ? 'bg-transparent text-zinc-100 border-white/10'
        : 'bg-zinc-950/90 text-zinc-100 border-white/10'

  return (
    <main
      data-host="desktop"
      className={`h-screen w-screen flex flex-col rounded-[var(--radius)] border overflow-hidden ${surfaceCls}`}
      style={{
        color: settings.textColor || undefined,
        backgroundColor: settings.windowBackgroundColor || undefined,
        fontFamily: settings.fontFamily || undefined,
        fontSize: settings.fontSize,
        borderRadius: settings.borderRadius,
        opacity: settings.opacity,
      }}
      onMouseDown={(e) => {
        if (!isTauriRuntime() || e.buttons !== 1 || !settings.interactive) return
        const target = e.target as HTMLElement
        if (target.closest('button, [role="button"], [role="tab"]')) return
        void getCurrentWindow()
          .startDragging()
          .catch(() => {})
      }}
    >
      <div className="px-3 py-1.5 border-b border-current/10 flex-between text-xs shrink-0">
        <div className="flex items-center gap-1.5">
          <Coins className="size-3.5 text-amber-400" />
          <span className="font-medium">礼物感谢榜</span>
          <Badge variant="secondary">{displayedGifts.length}</Badge>
        </div>
        <div
          className="flex items-center gap-1"
          ref={lockBtnRef}
        >
          <SimpleTooltip content="复制感谢列表">
            <Button
              size="icon-xs"
              variant="ghost"
              className="text-current hover:text-current"
              onClick={() => {
                const txt =
                  ranking && settings.showRanking
                    ? formatGiftThanks(
                        settings.dedupeThankList
                          ? dedupeGiftThanks(ranking.sections)
                          : ranking.sections,
                        ranking.hideIncome || !settings.showPrice,
                        settings.dedupeThankList,
                      )
                    : displayedGifts.map((g) => `${g.uname} (${g.name} x${g.count})`).join('、')
                void navigator.clipboard.writeText(txt)
              }}
              aria-label="复制感谢名单"
            >
              <Copy className="size-3" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content={settings.interactive ? '锁定穿透' : '解锁拖动'}>
            <Button
              size="icon-xs"
              variant="ghost"
              className="text-current hover:text-current"
              onClick={() => channelRef.current?.postMessage({ type: 'toggle-interactive' })}
              aria-label="切换礼物浮窗交互"
            >
              {settings.interactive ? (
                <Unlock className="size-3" />
              ) : (
                <Lock className="size-3 text-brand" />
              )}
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      <div
        className={`flex min-h-0 flex-1 flex-col overflow-y-auto ${settings.showScrollbar ? 'scrollbar-thin' : 'no-scrollbar'}`}
      >
        {settings.showGiftList && (
          <div
            className="flex flex-col p-2.5"
            style={{ gap: settings.itemSpacing }}
          >
            {displayedGifts.length === 0 ? (
              <div className="py-3 text-center opacity-60">暂无本场打赏记录</div>
            ) : (
              displayedGifts.map((gift) => (
                <GiftOverlayEntry
                  key={gift.id}
                  gift={gift}
                  settings={settings}
                  now={clock}
                />
              ))
            )}
          </div>
        )}
        {settings.showRanking && ranking && (
          <GiftOverlayRankings
            snapshot={ranking}
            settings={settings}
            onModeChange={(mode) => {
              setSettings((current) => ({ ...current, rankViewMode: mode }))
              channelRef.current?.postMessage({ type: 'rank-view-mode', mode })
            }}
          />
        )}
      </div>
    </main>
  )
}
