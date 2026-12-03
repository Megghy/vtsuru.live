import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { Avatar, AvatarFallback, AvatarImage, Badge } from '@vtsuru/ui'
import { useEffect, useState } from 'react'

import { giftGuardLabel } from '../stores/giftThanks'
import type { DanmakuWindowSettings } from '../stores/overlayWindowStore'

const events = {
  danmaku: '弹幕',
  gift: '礼物',
  sc: 'SC',
  guard: '大航海',
  enter: '进场',
  like: '点赞',
} as const

export function useVisibleDanmaku(events: DanmakuEventModel[], settings: DanmakuWindowSettings) {
  const [clock, setClock] = useState(Date.now)
  const expiry = settings.autoDisappearSeconds * 1000
  useEffect(() => {
    if (!expiry) return
    const timer = window.setInterval(() => setClock(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [expiry])
  const visible = events
    .filter(
      ({ kind, timestamp }) =>
        settings.filterTypes[kind as keyof typeof settings.filterTypes] &&
        (!expiry || timestamp + expiry >= clock),
    )
    .slice(-settings.maxDanmakuCount)
  return settings.reverseOrder ? visible.toReversed() : visible
}

function danmakuMessage(event: DanmakuEventModel): string {
  switch (event.kind) {
    case 'gift':
      return `赠送 ${event.giftName || '礼物'} ×${event.num ?? 1}`
    case 'guard':
      return `开通 ${event.giftName || '大航海'}`
    case 'enter':
      return '进入直播间'
    case 'like':
      return '点赞了直播间'
    default:
      return event.msg ?? ''
  }
}

export function DanmakuOverlayEntry({
  event,
  settings,
  hideIncome = false,
}: {
  event: DanmakuEventModel
  settings: DanmakuWindowSettings
  hideIncome?: boolean
}) {
  const textMode = settings.style === 'text'
  const kindLabel = events[event.kind as keyof typeof events]
  const guard = settings.showGuardBadge && giftGuardLabel(event.guardLevel)
  const price = event.price && !settings.hideIncomeAmount && !hideIncome ? `¥${event.price}` : ''
  return (
    <div
      data-danmaku-id={event.id}
      className={`${settings.enableAnimation ? 'motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1' : ''} ${textMode ? (settings.textStyleCompact ? 'leading-tight' : 'leading-relaxed') : 'rounded-md bg-black/15 px-2.5 py-1.5'} wrap-anywhere`}
      style={{
        fontSize: settings.fontSize,
        backgroundColor: textMode ? undefined : settings.backgroundColor || undefined,
        borderRadius: textMode ? undefined : settings.borderRadius,
        textShadow: settings.enableShadow ? `0 1px 3px ${settings.shadowColor}` : undefined,
        animationDuration: settings.enableAnimation ? `${settings.animationDuration}ms` : undefined,
      }}
    >
      {settings.showAvatar && (
        <Avatar className="mr-1.5 inline-flex size-6 align-middle">
          <AvatarImage
            src={event.uface}
            referrerPolicy="no-referrer"
          />
          <AvatarFallback>{event.uname.slice(0, 1)}</AvatarFallback>
        </Avatar>
      )}
      {kindLabel && event.kind !== 'danmaku' && (!textMode || settings.textStyleShowType) && (
        <Badge
          variant="outline"
          className="mr-1.5 border-current/35 bg-transparent text-current"
        >
          {kindLabel}
        </Badge>
      )}
      {guard && (
        <Badge
          variant="outline"
          className="mr-1.5 border-current/35 bg-transparent text-current"
        >
          {guard}
        </Badge>
      )}
      {settings.showMedal && Boolean(event.fansMedalLevel) && (
        <Badge
          variant="outline"
          className="mr-1.5 border-current/35 bg-transparent text-current"
        >
          {event.fansMedalName || '粉丝'} Lv.{event.fansMedalLevel}
        </Badge>
      )}
      {settings.showUsername && (
        <span className="font-semibold">
          {event.uname}
          {textMode ? settings.textStyleNameSeparator : ': '}
        </span>
      )}
      {event.emojiUrl ? (
        <img
          src={event.emojiUrl}
          alt={event.msg || '弹幕表情'}
          className="inline size-7 object-contain align-middle"
          referrerPolicy="no-referrer"
        />
      ) : (
        <span>{danmakuMessage(event)}</span>
      )}
      {price && <span className="ml-1.5 tabular-nums text-amber-400">{price}</span>}
    </div>
  )
}
