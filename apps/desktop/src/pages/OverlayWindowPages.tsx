import { getCurrentWindow } from '@tauri-apps/api/window'
import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { Badge, Button, SimpleTooltip } from '@vtsuru/ui'
import { Copy, Coins, Lock, MessageSquare, Unlock, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import type { OfficialStatsSnapshot } from '../stores/infoStore'
import {
  DANMAKU_OVERLAY_CHANNEL,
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

export function GiftOverlayWindowPage() {
  const [gifts, setGifts] = useState<AggregatedGiftEntry[]>([])
  const [settings, setSettings] = useState<Partial<GiftWindowSettings>>({
    theme: 'dark',
    interactive: true,
  })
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
        if (ev.data.settings) setSettings(ev.data.settings)
      } else if (ev.data.type === 'gifts' && ev.data.gifts) {
        setGifts(ev.data.gifts)
      } else if (ev.data.type === 'settings' && ev.data.settings) {
        setSettings(ev.data.settings)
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

  const surfaceCls =
    settings.theme === 'light'
      ? 'bg-white/90 text-zinc-900 border-zinc-200'
      : 'bg-zinc-950/90 text-zinc-100 border-white/10'

  return (
    <main
      data-host="desktop"
      className={`h-screen w-screen flex flex-col rounded-[var(--radius)] border overflow-hidden ${surfaceCls}`}
      onMouseDown={(e) => {
        if (!isTauriRuntime() || e.buttons !== 1 || !settings.interactive) return
        const target = e.target as HTMLElement
        if (target.closest('button, [role="button"]')) return
        void getCurrentWindow()
          .startDragging()
          .catch(() => {})
      }}
    >
      <div className="px-3 py-1.5 border-b border-current/10 flex-between text-xs shrink-0">
        <div className="flex items-center gap-1.5">
          <Coins className="size-3.5 text-amber-400" />
          <span className="font-medium">礼物感谢榜</span>
          <Badge variant="secondary">{gifts.length}</Badge>
        </div>
        <div
          className="flex items-center gap-1"
          ref={lockBtnRef}
        >
          <SimpleTooltip content="复制感谢列表">
            <Button
              size="icon-xs"
              variant="ghost"
              onClick={() => {
                const txt = gifts.map((g) => `${g.uname} (${g.name} x${g.count})`).join('、')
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

      <div className="flex-1 overflow-y-auto scrollbar-thin p-2.5 space-y-1.5">
        {gifts.length === 0 ? (
          <div className="h-full flex-center text-xs opacity-60">暂无本场打赏记录</div>
        ) : (
          gifts.map((g) => (
            <div
              key={g.id}
              className="flex-between gap-2 rounded-md bg-black/20 px-2.5 py-1.5 text-xs"
            >
              <div className="min-w-0">
                <div className="font-medium truncate">{g.uname}</div>
                <div className="opacity-70 truncate">
                  {g.name} ×{g.count}
                </div>
              </div>
              <Badge
                variant="outline"
                className="tabular-nums shrink-0 text-amber-400 border-amber-400/30"
              >
                ¥{g.totalPrice}
              </Badge>
            </div>
          ))
        )}
      </div>
    </main>
  )
}
