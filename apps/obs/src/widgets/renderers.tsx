import { Badge, cn, Empty, OverlaySurface } from '@vtsuru/ui/lite'
import {
  Bell,
  Calendar,
  CheckSquare,
  Coins,
  Disc3,
  Film,
  Gift,
  Heart,
  Keyboard,
  Mic,
  Music2,
  Package,
  Radio,
  Sparkles,
  Square,
  Subtitles,
  Target,
  Users,
} from 'lucide-react'
import type { ReactNode } from 'react'

import { asRecord, readArray, readBool, readNum, readStr } from '../lib/obs-params'
import {
  ClockWidget,
  GamepadWidget,
  KeycastWidget,
  PngTuberWidget,
  type HighFreqWidgetProps,
} from './high-freq-widgets'

export interface ObsWidgetRenderProps extends HighFreqWidgetProps {
  widgetId: string
}

function WidgetCard({
  icon,
  title,
  badge,
  children,
  className,
}: {
  icon: ReactNode
  title: string
  badge?: string
  children: ReactNode
  className?: string
}) {
  return (
    <OverlaySurface
      overlayStyle="classic"
      padding="md"
      className={cn('w-full max-w-[440px] rounded-2xl', className)}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-xs font-semibold">
          {icon}
          <span className="truncate">{title}</span>
        </div>
        {badge && (
          <Badge
            variant="secondary"
            className="shrink-0 border-sky-400/20 bg-sky-500/18 text-sky-300 tabular-nums"
          >
            {badge}
          </Badge>
        )}
      </div>
      {children}
    </OverlaySurface>
  )
}

function CounterWidget({ config, runtime }: HighFreqWidgetProps) {
  const title = readStr(config, ['title', 'label'], '计数器')
  const count = readNum(runtime, ['count', 'value'], readNum(config, ['count', 'value'], 0))
  const unit = readStr(config, ['unit'], '')
  const accent = readStr(config, ['accentColor', 'color'], '#38bdf8')

  return (
    <WidgetCard
      icon={
        <Sparkles
          className="size-4 shrink-0"
          style={{ color: accent }}
        />
      }
      title={title}
      className="max-w-[280px]"
    >
      <div className="flex items-baseline gap-1.5 tabular-nums">
        <span
          className="text-[38px] font-extrabold leading-none"
          style={{ color: accent }}
        >
          {count}
        </span>
        {unit && <span className="text-sm text-slate-300">{unit}</span>}
      </div>
    </WidgetCard>
  )
}

function GoalWidget({ config, runtime }: HighFreqWidgetProps) {
  const title = readStr(config, ['title', 'label'], '直播目标')
  const current = readNum(runtime, ['current', 'value'], readNum(config, ['current'], 42))
  const target = Math.max(1, readNum(config, ['target', 'goal', 'max'], 100))
  const unit = readStr(config, ['unit'], '')
  const accent = readStr(config, ['accentColor', 'color'], '#34d399')
  const pct = Math.min(100, Math.max(0, (current / target) * 100))

  return (
    <WidgetCard
      icon={
        <Target
          className="size-4 shrink-0"
          style={{ color: accent }}
        />
      }
      title={title}
      badge={`${Math.round(pct)}%`}
    >
      <div className="mb-2 flex justify-between text-xs tabular-nums">
        <span className="font-bold">
          {current}
          {unit}
        </span>
        <span className="text-slate-400">
          目标 {target}
          {unit}
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-slate-400/20">
        <div
          className="h-full rounded-full transition-[width] duration-200 ease-out"
          style={{ width: `${pct}%`, backgroundColor: accent }}
        />
      </div>
    </WidgetCard>
  )
}

function WheelWidget({ config, runtime }: HighFreqWidgetProps) {
  const rawItems = readArray(config, ['items', 'options'])
  const items =
    rawItems.length > 0
      ? rawItems.map((entry, i) => {
          if (typeof entry === 'string') return entry
          const rec = asRecord(entry)
          return readStr(rec, ['label', 'name', 'text'], `选项 ${i + 1}`)
        })
      : ['再来一次', '唱歌一首', '加播半小时', '神秘奖励']
  const angle = readNum(runtime, ['angle', 'rotation'], 0)
  const winner = readStr(runtime, ['winner', 'result'])
  const colors = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#fb7185', '#f97316']

  const segmentAngle = 360 / items.length
  const gradientStops = items
    .map((_, i) => {
      const c = colors[i % colors.length]
      return `${c} ${(i * segmentAngle).toFixed(2)}deg ${((i + 1) * segmentAngle).toFixed(2)}deg`
    })
    .join(', ')

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="relative size-50">
        <div className="absolute -top-2 left-1/2 z-10 h-0 w-0 -translate-x-1/2 border-x-8 border-t-[14px] border-x-transparent border-t-slate-50" />
        <div
          className="size-full rounded-full border-4 border-white/28 shadow-xl transition-transform duration-[2200ms] ease-[cubic-bezier(0.15,0.85,0.25,1)]"
          style={{
            background: `conic-gradient(${gradientStops})`,
            transform: `rotate(${angle}deg)`,
          }}
        />
      </div>
      {winner && (
        <OverlaySurface
          overlayStyle="classic"
          padding="none"
          className="rounded-full border-amber-400/50 px-3.5 py-1 text-xs font-semibold text-amber-200"
        >
          结果：{winner}
        </OverlaySurface>
      )}
    </div>
  )
}

function SubtitleWidget({ config, runtime }: HighFreqWidgetProps) {
  const text = readStr(
    runtime,
    ['text', 'subtitle', 'content'],
    readStr(config, ['text'], '等待字幕输入…'),
  )
  const translation = readStr(runtime, ['translation', 'subText'])
  const fontSize = readNum(config, ['fontSize'], 22)

  return (
    <OverlaySurface
      overlayStyle="classic"
      padding="none"
      className="max-w-2xl px-4.5 py-2.5 text-center"
    >
      <div
        className="inline-flex items-center gap-1.5 font-semibold text-slate-50"
        style={{ fontSize }}
      >
        <Subtitles className="size-4 shrink-0 text-sky-400" />
        <span>{text}</span>
      </div>
      {translation && (
        <div
          className="mt-1 text-slate-300"
          style={{ fontSize: Math.max(12, fontSize - 6) }}
        >
          {translation}
        </div>
      )}
    </OverlaySurface>
  )
}

function PngTuberCollabWidget({ config, runtime }: HighFreqWidgetProps) {
  const rawMembers =
    readArray(runtime, ['members']).length > 0
      ? readArray(runtime, ['members'])
      : readArray(config, ['members'])
  const members =
    rawMembers.length > 0
      ? rawMembers.map((m, i) => {
          const rec = asRecord(m)
          return {
            id: readStr(rec, ['id'], String(i)),
            name: readStr(rec, ['name'], `成员 ${i + 1}`),
            avatar: readStr(rec, ['avatar', 'idleImage']),
            speaking: readBool(rec, ['speaking', 'active'], false),
          }
        })
      : [
          { id: '1', name: '主播 A', avatar: '', speaking: true },
          { id: '2', name: '嘉宾 B', avatar: '', speaking: false },
        ]

  return (
    <div className="flex flex-wrap items-center gap-3.5">
      {members.map((m) => (
        <div
          key={m.id}
          className={cn(
            'flex flex-col items-center gap-1.5 transition-transform duration-160 ease-out',
            m.speaking ? '-translate-y-1.5' : 'translate-y-0',
          )}
        >
          <div
            className={cn(
              'flex size-19 items-center justify-center overflow-hidden rounded-full border-2 bg-slate-900/90 font-bold text-slate-50',
              m.speaking ? 'border-emerald-400' : 'border-slate-400/30',
            )}
          >
            {m.avatar ? (
              <img
                src={m.avatar}
                alt={m.name}
                className="size-full object-cover"
              />
            ) : (
              m.name.slice(0, 2)
            )}
          </div>
          <Badge
            variant="secondary"
            className="border-white/10 bg-slate-900/80 text-slate-50"
          >
            {m.name}
          </Badge>
        </div>
      ))}
    </div>
  )
}

function TypingCatWidget({ runtime }: HighFreqWidgetProps) {
  const kpm = readNum(runtime, ['kpm', 'speed'], 0)
  const active = readBool(runtime, ['typing', 'active'], false)
  return (
    <WidgetCard
      icon={<Keyboard className="size-4 shrink-0 text-amber-400" />}
      title="打字猫"
      badge={active ? '输入中' : '待机'}
      className="max-w-[260px]"
    >
      <div className="flex items-center justify-between">
        <div
          className={cn(
            'flex size-14 items-center justify-center rounded-xl border transition-transform duration-150 ease-out',
            active
              ? '-translate-y-1 border-amber-400 bg-amber-400/20'
              : 'translate-y-0 border-slate-400/24 bg-slate-800/80',
          )}
        >
          <Keyboard className={cn('size-6', active ? 'text-amber-200' : 'text-slate-400')} />
        </div>
        <div className="text-right tabular-nums">
          <div className="text-2xl font-bold">{kpm}</div>
          <div className="text-[11px] text-slate-400">键 / 分钟</div>
        </div>
      </div>
    </WidgetCard>
  )
}

function AlertBoxWidget({ runtime }: HighFreqWidgetProps) {
  const title = readStr(runtime, ['title', 'uname'], '')
  const message = readStr(runtime, ['message', 'text'], '')
  const amount = readStr(runtime, ['amount', 'badge'], '')

  if (!title && !message) {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-400/35 bg-slate-900/45 px-3 py-2 text-xs text-slate-300">
        <Bell className="size-3.5 text-sky-400" />
        <span>提醒盒待命</span>
      </div>
    )
  }

  return (
    <WidgetCard
      icon={<Bell className="size-4 shrink-0 text-amber-400" />}
      title={title || '新事件提醒'}
      badge={amount || undefined}
      className="border-amber-400/45"
    >
      <div className="text-sm leading-relaxed">{message}</div>
    </WidgetCard>
  )
}

function LiveHudWidget({ runtime }: HighFreqWidgetProps) {
  const viewers = readNum(runtime, ['viewers', 'online', 'watched'], 0)
  const likes = readNum(runtime, ['likes', 'likeCount'], 0)
  const guards = readNum(runtime, ['guards', 'guardCount'], 0)
  const live = readBool(runtime, ['live', 'isLive'], true)

  return (
    <OverlaySurface
      overlayStyle="classic"
      padding="none"
      className="inline-flex items-center gap-3.5 rounded-full px-3.5 py-2 text-xs tabular-nums"
    >
      <span className="inline-flex items-center gap-1.5 font-semibold">
        <Radio className={cn('size-3.5', live ? 'text-rose-400' : 'text-slate-400')} />
        {live ? 'LIVE' : '离线'}
      </span>
      <span className="inline-flex items-center gap-1">
        <Users className="size-3.5 text-sky-400" />
        {viewers}
      </span>
      <span className="inline-flex items-center gap-1">
        <Heart className="size-3.5 text-rose-400" />
        {likes}
      </span>
      <span className="inline-flex items-center gap-1">
        <Sparkles className="size-3.5 text-amber-400" />
        {guards}
      </span>
    </OverlaySurface>
  )
}

function GiftBoardWidget({ runtime }: HighFreqWidgetProps) {
  const raw = readArray(runtime, ['items', 'gifts', 'ranks'])
  const items = raw.slice(0, 6).map((item, idx) => {
    const rec = asRecord(item)
    return {
      id: readStr(rec, ['id', 'uid'], String(idx)),
      uname: readStr(rec, ['uname', 'name'], `观众 ${idx + 1}`),
      value: readNum(rec, ['total', 'price', 'score'], 0),
    }
  })

  return (
    <WidgetCard
      icon={<Gift className="size-4 shrink-0 text-rose-400" />}
      title="礼物榜"
      badge={`${items.length} 人`}
    >
      {items.length === 0 ? (
        <Empty
          title="暂无礼物记录"
          className="py-3 text-slate-400"
        />
      ) : (
        <div className="flex flex-col gap-1.5">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className="flex justify-between rounded-lg bg-slate-800/65 px-2.5 py-1.5 text-xs"
            >
              <span className="truncate">
                #{idx + 1} {item.uname}
              </span>
              <span className="shrink-0 tabular-nums text-amber-200">
                ￥{item.value.toFixed(1)}
              </span>
            </div>
          ))}
        </div>
      )}
    </WidgetCard>
  )
}

function ScheduleWidget({ config, runtime }: HighFreqWidgetProps) {
  const raw =
    readArray(runtime, ['items', 'days']).length > 0
      ? readArray(runtime, ['items', 'days'])
      : readArray(config, ['items', 'days'])
  const items = raw.slice(0, 7).map((entry, idx) => {
    const rec = asRecord(entry)
    return {
      day: readStr(rec, ['day', 'date', 'label'], `Day ${idx + 1}`),
      title: readStr(rec, ['title', 'content'], '待定'),
      time: readStr(rec, ['time'], ''),
    }
  })

  return (
    <WidgetCard
      icon={<Calendar className="size-4 shrink-0 text-sky-400" />}
      title={readStr(config, ['title'], '本周日程')}
    >
      {items.length === 0 ? (
        <Empty
          title="暂无日程安排"
          className="py-3 text-slate-400"
        />
      ) : (
        <div className="flex flex-col gap-1.5">
          {items.map((item) => (
            <div
              key={`${item.day}-${item.title}-${item.time}`}
              className="flex items-center justify-between gap-2.5 rounded-lg bg-slate-800/60 px-2.5 py-1.5 text-xs"
            >
              <span className="shrink-0 font-semibold text-sky-300">{item.day}</span>
              <span className="min-w-0 flex-1 truncate">{item.title}</span>
              {item.time && <span className="shrink-0 text-slate-400">{item.time}</span>}
            </div>
          ))}
        </div>
      )}
    </WidgetCard>
  )
}

function PointShowcaseWidget({ config, runtime }: HighFreqWidgetProps) {
  const name = readStr(runtime, ['name', 'itemName'], readStr(config, ['name'], '积分兑换项'))
  const cost = readNum(runtime, ['cost', 'points'], readNum(config, ['cost'], 100))
  const count = readNum(runtime, ['redeemCount', 'count'], 0)

  return (
    <WidgetCard
      icon={<Coins className="size-4 shrink-0 text-amber-400" />}
      title="积分展示"
      badge={`${cost} 积分`}
    >
      <div className="mb-1 text-sm font-bold">{name}</div>
      <div className="text-xs text-slate-400">已兑换 {count} 次</div>
    </WidgetCard>
  )
}

function VideoCollectWidget({ runtime }: HighFreqWidgetProps) {
  const title = readStr(runtime, ['title'], '视频征集队列')
  const count = readNum(runtime, ['count', 'total'], readArray(runtime, ['items']).length)
  const current = readStr(runtime, ['currentTitle', 'current'], '等待投稿播放')

  return (
    <WidgetCard
      icon={<Film className="size-4 shrink-0 text-violet-400" />}
      title={title}
      badge={`${count} 条`}
    >
      <div className="text-xs text-slate-200">{current}</div>
    </WidgetCard>
  )
}

function NowPlayingWidget({ runtime }: HighFreqWidgetProps) {
  const title = readStr(runtime, ['title', 'name', 'songName'], '未在播放')
  const artist = readStr(runtime, ['artist', 'author', 'singer'], '')
  const cover = readStr(runtime, ['cover', 'coverUrl'])
  const playing = readBool(runtime, ['playing', 'isPlaying'], false)

  return (
    <OverlaySurface
      overlayStyle="classic"
      padding="none"
      className="flex w-full max-w-[360px] items-center gap-3 rounded-2xl px-3.5 py-2.5"
    >
      <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-800/90">
        {cover ? (
          <img
            src={cover}
            alt={title}
            className="size-full object-cover"
          />
        ) : (
          <Disc3
            className={cn(
              'size-6 text-sky-400',
              playing && 'animate-[obs-spin_4s_linear_infinite]',
            )}
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-bold">{title}</div>
        {artist && <div className="mt-0.5 truncate text-xs text-slate-400">{artist}</div>}
      </div>
    </OverlaySurface>
  )
}

function ChecklistWidget({ config, runtime }: HighFreqWidgetProps) {
  const raw =
    readArray(runtime, ['items']).length > 0
      ? readArray(runtime, ['items'])
      : readArray(config, ['items'])
  const items = raw.map((entry, i) => {
    const rec = asRecord(entry)
    return {
      id: readStr(rec, ['id'], String(i)),
      text: readStr(rec, ['text', 'title', 'label'], `待办 ${i + 1}`),
      done: readBool(rec, ['done', 'checked', 'completed'], false),
    }
  })
  const doneCount = items.filter((i) => i.done).length

  return (
    <WidgetCard
      icon={<CheckSquare className="size-4 shrink-0 text-emerald-400" />}
      title={readStr(config, ['title'], '直播清单')}
      badge={`${doneCount}/${items.length}`}
    >
      {items.length === 0 ? (
        <Empty
          title="暂无清单条目"
          className="py-3 text-slate-400"
        />
      ) : (
        <div className="flex flex-col gap-1.5">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-2 text-xs"
            >
              {item.done ? (
                <CheckSquare className="size-3.5 shrink-0 text-emerald-400" />
              ) : (
                <Square className="size-3.5 shrink-0 text-slate-500" />
              )}
              <span className={cn(item.done ? 'text-slate-400 line-through' : 'text-slate-50')}>
                {item.text}
              </span>
            </div>
          ))}
        </div>
      )}
    </WidgetCard>
  )
}

function SongPickerWidget({ runtime }: HighFreqWidgetProps) {
  const picked = readStr(runtime, ['picked', 'songName', 'current'], '等待随机选歌')
  const artist = readStr(runtime, ['artist', 'author'])
  return (
    <WidgetCard
      icon={<Music2 className="size-4 shrink-0 text-violet-400" />}
      title="随机选歌"
    >
      <div className="text-base font-bold">{picked}</div>
      {artist && <div className="mt-1 text-xs text-slate-400">{artist}</div>}
    </WidgetCard>
  )
}

function MysteryBoxWidget({ runtime }: HighFreqWidgetProps) {
  const item = readStr(runtime, ['itemName', 'result', 'reward'], '等待盲盒开启')
  const sender = readStr(runtime, ['uname', 'sender'])
  return (
    <WidgetCard
      icon={<Package className="size-4 shrink-0 text-amber-500" />}
      title="盲盒展示"
      badge={sender || undefined}
    >
      <div className="text-sm font-bold text-amber-200">{item}</div>
    </WidgetCard>
  )
}

function EmoteHypeWidget({ runtime }: HighFreqWidgetProps) {
  const count = readNum(runtime, ['count', 'combo'], 0)
  const emoteUrl = readStr(runtime, ['emoteUrl', 'url'])
  const label = readStr(runtime, ['label', 'name'], '表情热力')

  return (
    <WidgetCard
      icon={<Sparkles className="size-4 shrink-0 text-pink-400" />}
      title={label}
      badge={`×${count}`}
    >
      <div className="flex items-center gap-2.5">
        {emoteUrl ? (
          <img
            src={emoteUrl}
            alt={label}
            className="size-10.5 object-contain"
          />
        ) : (
          <Sparkles className="size-7 text-pink-400" />
        )}
        <div className="text-xs text-slate-300">
          {count > 0 ? `连续热力触发 ${count} 次` : '等待弹幕表情触发'}
        </div>
      </div>
    </WidgetCard>
  )
}

function VoiceAvatarsWidget({ config, runtime }: HighFreqWidgetProps) {
  const raw =
    readArray(runtime, ['users', 'members']).length > 0
      ? readArray(runtime, ['users', 'members'])
      : readArray(config, ['users', 'members'])
  const users = raw.map((u, i) => {
    const rec = asRecord(u)
    return {
      id: readStr(rec, ['id'], String(i)),
      name: readStr(rec, ['name', 'uname'], `语音成员 ${i + 1}`),
      avatar: readStr(rec, ['avatar', 'uface']),
      speaking: readBool(rec, ['speaking', 'active'], false),
    }
  })

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {users.length === 0 ? (
        <OverlaySurface
          overlayStyle="classic"
          padding="none"
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-slate-300"
        >
          <Mic className="size-3.5 text-emerald-400" />
          <span>语音频道等待成员加入</span>
        </OverlaySurface>
      ) : (
        users.map((u) => (
          <OverlaySurface
            key={u.id}
            overlayStyle="classic"
            padding="none"
            className={cn(
              'inline-flex items-center gap-2 rounded-full py-1 pl-1.5 pr-2.5',
              u.speaking ? 'border-emerald-400' : 'border-slate-400/24',
            )}
          >
            <div className="flex size-7.5 items-center justify-center overflow-hidden rounded-full bg-slate-800/90 text-[11px] font-bold text-slate-50">
              {u.avatar ? (
                <img
                  src={u.avatar}
                  alt={u.name}
                  className="size-full object-cover"
                />
              ) : (
                u.name.slice(0, 1)
              )}
            </div>
            <span className="text-xs font-medium text-slate-50">{u.name}</span>
          </OverlaySurface>
        ))
      )}
    </div>
  )
}

export function ObsWidgetRenderer({ widgetId, ...props }: ObsWidgetRenderProps) {
  switch (widgetId.trim().toLowerCase()) {
    case 'gamepad':
      return <GamepadWidget {...props} />
    case 'counter':
      return <CounterWidget {...props} />
    case 'clock':
      return <ClockWidget {...props} />
    case 'goal':
      return <GoalWidget {...props} />
    case 'wheel':
      return <WheelWidget {...props} />
    case 'subtitle':
      return <SubtitleWidget {...props} />
    case 'pngtuber':
      return <PngTuberWidget {...props} />
    case 'pngtuber-collab':
      return <PngTuberCollabWidget {...props} />
    case 'keycast':
      return <KeycastWidget {...props} />
    case 'typing-cat':
      return <TypingCatWidget {...props} />
    case 'alert-box':
      return <AlertBoxWidget {...props} />
    case 'live-hud':
      return <LiveHudWidget {...props} />
    case 'gift-board':
      return <GiftBoardWidget {...props} />
    case 'schedule':
      return <ScheduleWidget {...props} />
    case 'point-showcase':
      return <PointShowcaseWidget {...props} />
    case 'video-collect':
      return <VideoCollectWidget {...props} />
    case 'now-playing':
      return <NowPlayingWidget {...props} />
    case 'checklist':
      return <ChecklistWidget {...props} />
    case 'song-picker':
      return <SongPickerWidget {...props} />
    case 'mystery-box':
      return <MysteryBoxWidget {...props} />
    case 'emote-hype':
      return <EmoteHypeWidget {...props} />
    case 'voice-avatars':
      return <VoiceAvatarsWidget {...props} />
    default:
      return (
        <OverlaySurface
          overlayStyle="classic"
          padding="md"
          className="w-full max-w-[340px]"
        >
          <div className="mb-1 text-xs font-semibold">未知挂件：{widgetId}</div>
          <div className="text-xs text-slate-400">请检查 OBS 链接中的挂件标识是否正确。</div>
        </OverlaySurface>
      )
  }
}
