import { getCurrentWindow } from '@tauri-apps/api/window'
import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { acquireGoogleFont } from '@vtsuru/shared'
import { Avatar, AvatarFallback, AvatarImage, Badge, Button, SimpleTooltip } from '@vtsuru/ui'
import { Copy, Coins, Lock, MessageSquare, Unlock, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { GiftOverlayRankings, useGiftRankingSnapshot } from '../components/GiftOverlayRankings'
import { useGiftOverlayEntries } from '../stores/giftOverlayPresentation'
import { dedupeGiftThanks, formatGiftThanks } from '../stores/giftThanks'
import type { OfficialStatsSnapshot } from '../stores/infoStore'
import {
  DANMAKU_OVERLAY_CHANNEL,
  DEFAULT_GIFT_SETTINGS,
  GIFT_OVERLAY_CHANNEL,
  reportOverlayInteractiveRects,
  type AggregatedGiftEntry,
  type DanmakuWindowSettings,
  type GiftWindowSettings,
} from '../stores/overlayWindowStore'
import { isTauriRuntime } from '../tauri/runtime'

export function DanmakuOverlayWindowPage() {
  const [feed, setFeed] = useState<DanmakuEventModel[]>([])
  const [stats, setStats] = useState<OfficialStatsSnapshot>({
    popularity: 0,
    watched: 0,
    watchedText: '0',
    likeCount: 0,
    onlineCount: 0,
  })
  const [settings, setSettings] = useState<Partial<DanmakuWindowSettings>>({
    theme: 'dark',
    interactive: true,
    showStatusBar: true,
    fontSize: 13,
    opacity: 0.88,
  })
  const channelRef = useRef<BroadcastChannel | null>(null)
  const lockBtnRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    document.documentElement.classList.add('bg-transparent')
    document.body.classList.add('bg-transparent')
    const bc = new BroadcastChannel(DANMAKU_OVERLAY_CHANNEL)
    channelRef.current = bc
    bc.onmessage = (
      ev: MessageEvent<{
        type: string
        event?: DanmakuEventModel
        feed?: DanmakuEventModel[]
        stats?: OfficialStatsSnapshot
        settings?: DanmakuWindowSettings
      }>,
    ) => {
      const msg = ev.data
      if (msg.type === 'sync-state') {
        if (msg.feed) setFeed(msg.feed)
        if (msg.stats) setStats(msg.stats)
        if (msg.settings) setSettings(msg.settings)
      } else if (msg.type === 'event' && msg.event) {
        setFeed((prev) => [...prev, msg.event!].slice(-80))
      } else if (msg.type === 'stats' && msg.stats) {
        setStats(msg.stats)
      } else if (msg.type === 'settings' && msg.settings) {
        setSettings(msg.settings)
      } else if (msg.type === 'clear') {
        setFeed([])
      }
    }
    bc.postMessage({ type: 'request-sync' })
    return () => {
      bc.close()
    }
  }, [])

  useEffect(() => {
    const syncHotzone = () => {
      const el = lockBtnRef.current
      if (!el) return
      const r = el.getBoundingClientRect()
      void reportOverlayInteractiveRects('danmaku-window', [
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

  const surfaceCls =
    settings.theme === 'light'
      ? 'bg-white/85 text-zinc-900 border-zinc-200'
      : settings.theme === 'transparent'
        ? 'bg-black/30 text-white border-white/15'
        : 'bg-zinc-950/85 text-zinc-100 border-white/10'

  return (
    <main
      data-host="desktop"
      className={`h-screen w-screen flex flex-col rounded-[var(--radius)] border overflow-hidden select-none ${surfaceCls}`}
      onMouseDown={(e) => {
        if (!isTauriRuntime() || e.buttons !== 1 || !settings.interactive) return
        const target = e.target as HTMLElement
        if (target.closest('button, [role="button"]')) return
        void getCurrentWindow()
          .startDragging()
          .catch(() => {})
      }}
    >
      {settings.showStatusBar && (
        <div className="px-3 py-1.5 border-b border-current/10 flex-between text-xs shrink-0">
          <div className="flex items-center gap-2">
            <MessageSquare className="size-3.5 text-brand" />
            <span className="font-medium">弹幕浮窗</span>
            <span className="inline-flex items-center gap-1 opacity-75 tabular-nums">
              <Users className="size-3" /> {stats.onlineCount}
            </span>
          </div>
          <div ref={lockBtnRef}>
            <SimpleTooltip content={settings.interactive ? '锁定穿透' : '解锁拖动'}>
              <Button
                size="icon-xs"
                variant="ghost"
                onClick={() => channelRef.current?.postMessage({ type: 'toggle-interactive' })}
                aria-label="切换弹幕浮窗交互"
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
      )}

      <div className="flex-1 overflow-y-auto scrollbar-thin p-2.5 space-y-1.5">
        {feed.length === 0 ? (
          <div className="h-full flex-center text-xs opacity-60">等待弹幕事件流入...</div>
        ) : (
          feed.map((ev) => (
            <div
              key={ev.id}
              className="rounded-md bg-black/15 px-2.5 py-1.5 text-xs leading-relaxed break-words"
              style={{ fontSize: `${settings.fontSize ?? 13}px` }}
            >
              <span className="font-semibold text-brand mr-1.5">{ev.uname}:</span>
              <span>
                {ev.kind === 'gift'
                  ? `赠送 ${ev.giftName ?? '礼物'} x${ev.num ?? 1}`
                  : ev.kind === 'sc'
                    ? `[SC ¥${ev.price ?? 0}] ${ev.msg ?? ''}`
                    : ev.kind === 'guard'
                      ? `开通 ${ev.giftName ?? '舰长'}`
                      : (ev.msg ?? '')}
              </span>
            </div>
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
