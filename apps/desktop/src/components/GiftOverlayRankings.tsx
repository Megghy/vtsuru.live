import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@vtsuru/ui'
import { useEffect, useState } from 'react'

import { giftGuardLabel, giftThankSummary, type GiftViewer } from '../stores/giftThanks'
import type { GiftWindowSettings } from '../stores/overlayWindowStore'
import { GIFT_OVERLAY_RANKING_CHANNEL, type GiftRankingSnapshot } from './GiftOverlayRankingBridge'

type Mode = GiftWindowSettings['rankViewMode']

const modes: { value: Mode; label: string; empty: string }[] = [
  { value: 'thank', label: '感谢名单', empty: '暂无打赏或在场大航海' },
  { value: 'rank', label: '本场打赏', empty: '暂无本场打赏记录' },
  { value: 'guard', label: '在场大航海', empty: '暂无在场大航海' },
  { value: 'online', label: '在场观众', empty: '暂无在场观众' },
]

export function useGiftRankingSnapshot() {
  const [snapshot, setSnapshot] = useState<GiftRankingSnapshot | null>(null)
  useEffect(() => {
    const channel = new BroadcastChannel(GIFT_OVERLAY_RANKING_CHANNEL)
    channel.addEventListener('message', ({ data }: MessageEvent<GiftRankingSnapshot | string>) => {
      if (typeof data !== 'string') setSnapshot(data)
    })
    channel.postMessage('request-sync')
    return () => channel.close()
  }, [])
  return snapshot
}

function GiftOverlayRankRow({
  viewer,
  settings,
  mode,
  cutoff,
  hideIncome,
  index,
}: {
  viewer: GiftViewer
  settings: GiftWindowSettings
  mode: Mode
  cutoff: number
  hideIncome: boolean
  index: number
}) {
  const guard = giftGuardLabel(viewer.guardLevel)
  const paid = 'totalPaid' in viewer ? Number(viewer.totalPaid) : null
  return (
    <li className={`flex items-center gap-2 ${settings.compactMode ? 'py-1' : 'py-2'}`}>
      {paid !== null && (
        <span className="w-5 shrink-0 text-center tabular-nums opacity-65">{index + 1}</span>
      )}
      {settings.showAvatar && (
        <Avatar className="size-6 shrink-0">
          <AvatarImage
            src={viewer.face}
            referrerPolicy="no-referrer"
          />
          <AvatarFallback>{viewer.name.slice(0, 1)}</AvatarFallback>
        </Avatar>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1">
          <span className="truncate font-medium">{viewer.name}</span>
          {guard && (
            <Badge
              variant="outline"
              className="border-current/35 bg-transparent text-current"
            >
              {guard}
            </Badge>
          )}
          {!guard && viewer.formerGuard && (
            <Badge
              variant="outline"
              className="border-current/35 bg-transparent text-current"
            >
              老舰长
            </Badge>
          )}
        </div>
        {mode === 'online' && viewer.medalLevel > 0 && (
          <span className="opacity-65">
            {viewer.medal || '粉丝'} Lv.{viewer.medalLevel}
          </span>
        )}
      </div>
      <div className="shrink-0 text-right">
        {settings.showPrice && !hideIncome && paid !== null && (
          <div
            className="text-amber-400 tabular-nums"
            style={{ color: settings.highlightColor || undefined }}
          >
            ¥{paid}
          </div>
        )}
        <div className="opacity-65">
          {viewer.timestamp < cutoff ? '已离开' : viewer.action || '在场'}
        </div>
      </div>
    </li>
  )
}

export function GiftOverlayRankings({
  snapshot,
  settings,
  onModeChange,
}: {
  snapshot: GiftRankingSnapshot | null
  settings: GiftWindowSettings
  onModeChange: (mode: Mode) => void
}) {
  const sections = snapshot?.sections
  const lists = {
    thank: sections ? giftThankSummary(sections) : [],
    rank: sections?.ranking ?? [],
    guard: sections?.guards ?? [],
    online: sections?.audience ?? [],
  }
  return (
    <Tabs
      className="px-2.5 pt-2"
      value={settings.rankViewMode}
      onValueChange={onModeChange}
    >
      <TabsList
        className="grid w-full grid-cols-4"
        aria-label="礼物窗排行"
      >
        {modes.map(({ value, label }) => (
          <TabsTrigger
            key={value}
            value={value}
          >
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      {modes.map(({ value, empty }) => (
        <TabsContent
          key={value}
          value={value}
        >
          {lists[value].length ? (
            <ul className="divide-y divide-current/15">
              {lists[value].map((viewer, index) => (
                <GiftOverlayRankRow
                  key={viewer.id}
                  viewer={viewer}
                  settings={settings}
                  mode={value}
                  cutoff={snapshot?.cutoff ?? 0}
                  hideIncome={snapshot?.hideIncome ?? false}
                  index={index}
                />
              ))}
            </ul>
          ) : (
            <div className="py-3 text-center opacity-60">{empty}</div>
          )}
        </TabsContent>
      ))}
    </Tabs>
  )
}
