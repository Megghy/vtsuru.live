import {
  Badge,
  Button,
  Card,
  CardContent,
  Checkbox,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Switch,
} from '@vtsuru/ui'
import { Crown, Gift, MessageSquareMore, Shield, Sparkles, UserPlus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  hexToRgba,
  type DanmujiFullConfig,
  type PreviewDanmakuEvent,
  type PreviewDanmakuKind,
} from './types'

type PreviewBg = 'checker' | 'dark' | 'light' | 'game'

const SAMPLE_TEXTS = [
  '晚上好！今天的歌单好好听',
  '点歌 群青',
  '这一段高音太稳了，辛苦主播',
  '这是一条较长的测试弹幕，用来查看换行、行间距和气泡宽度效果。',
  '666666',
]

const GUARD_META: Record<number, { label: string; color: string }> = {
  1: { label: '总督', color: '#E11D48' },
  2: { label: '提督', color: '#A855F7' },
  3: { label: '舰长', color: '#38BDF8' },
}

function createInitialEvents(): PreviewDanmakuEvent[] {
  return [
    {
      id: 'init-1',
      kind: 'danmaku',
      uname: '星野观众',
      guardLevel: 3,
      medalName: '璃音',
      medalLevel: 18,
      isAdmin: false,
      msg: '晚上好！今天的歌单好好听',
      num: 1,
      repeatCount: 1,
      time: '20:10',
    },
    {
      id: 'init-2',
      kind: 'gift',
      uname: '白雾旅人',
      guardLevel: 0,
      medalName: '璃音',
      medalLevel: 9,
      msg: '',
      giftName: '小花花',
      price: 1.5,
      num: 3,
      repeatCount: 1,
      time: '20:11',
    },
    {
      id: 'init-3',
      kind: 'sc',
      uname: '雾岛晴空',
      guardLevel: 2,
      medalName: '璃音',
      medalLevel: 24,
      msg: '辛苦啦！这是用于测试置顶栏与醒目留言样式的示例消息。',
      price: 50,
      num: 1,
      repeatCount: 1,
      time: '20:12',
    },
    {
      id: 'init-4',
      kind: 'guard',
      uname: '夜航船长',
      guardLevel: 3,
      medalName: '璃音',
      medalLevel: 15,
      msg: '',
      price: 198,
      num: 1,
      repeatCount: 1,
      time: '20:13',
    },
  ]
}

function nowHHMM(): string {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function DanmujiPreviewPanel({
  config,
  initialSize,
}: {
  config: DanmujiFullConfig
  initialSize?: { width: number; height: number }
}) {
  const [previewBg, setPreviewBg] = useState<PreviewBg>('checker')
  const [sourceWidth, setSourceWidth] = useState(initialSize?.width ?? 400)
  const [sourceHeight, setSourceHeight] = useState(initialSize?.height ?? 800)
  const [fullCanvas, setFullCanvas] = useState(false)

  const [events, setEvents] = useState<PreviewDanmakuEvent[]>(createInitialEvents)
  const [autoLoop, setAutoLoop] = useState(false)
  const [loopIntervalSec, setLoopIntervalSec] = useState(1.5)
  const [randomize, setRandomize] = useState(false)

  const [testName, setTestName] = useState('测试观众')
  const [testGift, setTestGift] = useState('小心心')
  const [testPrice, setTestPrice] = useState(30)
  const [testGuard, setTestGuard] = useState<'1' | '2' | '3'>('3')
  const [testMessage, setTestMessage] = useState('晚上好！这是一条测试弹幕。')

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const [viewportSize, setViewportSize] = useState({ width: 360, height: 380 })

  useEffect(() => {
    const el = viewportRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect) {
        setViewportSize({ width: rect.width, height: rect.height })
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const blockedUsersSet = useMemo(() => {
    return new Set(
      config.blockUsers
        .split(/\r?\n/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    )
  }, [config.blockUsers])

  const blockedKeywordsList = useMemo(() => {
    return config.blockKeywords
      .split(/\r?\n/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  }, [config.blockKeywords])

  const pushEvent = useCallback(
    (kind: PreviewDanmakuKind) => {
      const uname = randomize
        ? `测试观众${Math.floor(Math.random() * 90) + 10}`
        : testName.trim() || '测试观众'
      const msg = randomize
        ? (SAMPLE_TEXTS[Math.floor(Math.random() * SAMPLE_TEXTS.length)] ?? testMessage)
        : testMessage

      if (blockedUsersSet.has(uname.toLowerCase())) return
      if (kind === 'danmaku' && blockedKeywordsList.some((kw) => msg.toLowerCase().includes(kw))) {
        return
      }
      if (kind === 'gift' && testPrice < config.minGiftPrice) return

      const nextEv: PreviewDanmakuEvent = {
        id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind,
        uname,
        guardLevel: kind === 'guard' ? (Number(testGuard) as 1 | 2 | 3) : 3,
        medalName: '璃音',
        medalLevel: 21,
        isAdmin: false,
        msg,
        giftName: testGift.trim() || '小心心',
        price: kind === 'guard' ? 198 : testPrice,
        num: 1,
        repeatCount: 1,
        time: nowHHMM(),
      }

      setEvents((prev) => {
        if (
          config.mergeSimilarDanmaku &&
          kind === 'danmaku' &&
          prev.length > 0 &&
          prev[prev.length - 1]?.kind === 'danmaku' &&
          prev[prev.length - 1]?.msg === nextEv.msg
        ) {
          const last = prev[prev.length - 1]!
          return [...prev.slice(0, -1), { ...last, repeatCount: last.repeatCount + 1 }]
        }
        if (
          config.mergeGift &&
          kind === 'gift' &&
          prev.length > 0 &&
          prev[prev.length - 1]?.kind === 'gift' &&
          prev[prev.length - 1]?.uname === nextEv.uname &&
          prev[prev.length - 1]?.giftName === nextEv.giftName
        ) {
          const last = prev[prev.length - 1]!
          return [
            ...prev.slice(0, -1),
            {
              ...last,
              num: last.num + nextEv.num,
              price: (last.price ?? 0) + (nextEv.price ?? 0),
            },
          ]
        }
        return [...prev, nextEv].slice(-config.maxNumber)
      })
    },
    [
      blockedKeywordsList,
      blockedUsersSet,
      config.maxNumber,
      config.mergeGift,
      config.mergeSimilarDanmaku,
      config.minGiftPrice,
      randomize,
      testGift,
      testGuard,
      testMessage,
      testName,
      testPrice,
    ],
  )

  useEffect(() => {
    if (!autoLoop) return
    const ms = Math.max(300, Math.round(loopIntervalSec * 1000))
    const timer = window.setInterval(() => {
      const kinds: PreviewDanmakuKind[] = ['danmaku', 'danmaku', 'gift', 'sc']
      const picked = kinds[Math.floor(Math.random() * kinds.length)] ?? 'danmaku'
      pushEvent(picked)
    }, ms)
    return () => window.clearInterval(timer)
  }, [autoLoop, loopIntervalSec, pushEvent])

  const visibleEvents = useMemo(() => {
    const filtered = events.filter((ev) => {
      if (blockedUsersSet.has(ev.uname.toLowerCase())) return false
      if (ev.kind === 'danmaku') {
        if (!config.showDanmaku) return false
        if (blockedKeywordsList.some((kw) => ev.msg.toLowerCase().includes(kw))) return false
      }
      if (ev.kind === 'gift' && (!config.showGift || (ev.price ?? 0) < config.minGiftPrice)) {
        return false
      }
      if (ev.kind === 'sc' && !config.showSc) return false
      if (ev.kind === 'guard' && !config.showGuardEvent) return false
      if (ev.kind === 'enter' && !config.showEnter) return false
      if (config.blockMedalLevel > 0 && (ev.medalLevel ?? 0) < config.blockMedalLevel) {
        return false
      }
      return true
    })
    return config.style.reverse ? filtered.toReversed() : filtered
  }, [
    blockedKeywordsList,
    blockedUsersSet,
    config.blockMedalLevel,
    config.minGiftPrice,
    config.showDanmaku,
    config.showEnter,
    config.showGift,
    config.showGuardEvent,
    config.showSc,
    config.style.reverse,
    events,
  ])

  const pinnedScs = useMemo(() => {
    if (!config.style.pinned) return []
    return events
      .filter((e) => e.kind === 'sc' && (e.price ?? 0) >= config.style.pinnedMinPrice)
      .slice(-3)
  }, [config.style.pinned, config.style.pinnedMinPrice, events])

  const scale = fullCanvas
    ? Math.min(1, viewportSize.width / sourceWidth, viewportSize.height / sourceHeight)
    : 1

  const bubbleShadow =
    config.style.shadow === 'strong'
      ? '0 10px 26px rgb(0 0 0 / 40%)'
      : config.style.shadow === 'soft'
        ? '0 4px 14px rgb(0 0 0 / 22%)'
        : 'none'

  const textShadow = config.style.textOutline
    ? '0 1px 3px rgb(0 0 0 / 90%), 0 0 2px rgb(0 0 0 / 90%)'
    : 'none'

  const bubbleBg =
    config.style.preset === 'minimal'
      ? 'transparent'
      : hexToRgba(config.style.bubbleColor, config.style.bubbleOpacity)

  return (
    <Card className="lg:sticky lg:top-4">
      <CardContent className="p-4 space-y-3">
        <div className="flex-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <MessageSquareMore className="size-3.5 text-brand" />
            <span>实时模拟画布</span>
            <Badge variant="outline">{config.style.preset}</Badge>
          </div>
          <div className="flex items-center gap-1 rounded-md bg-muted p-0.5">
            {(
              [
                ['checker', '网格'],
                ['dark', '深色'],
                ['light', '浅色'],
                ['game', '游戏'],
              ] as const
            ).map(([key, label]) => (
              <Button
                key={key}
                size="xs"
                variant={previewBg === key ? 'secondary' : 'ghost'}
                onClick={() => setPreviewBg(key)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
          <span>宽</span>
          <NumberField
            size="xs"
            min={200}
            max={3840}
            showButtons={false}
            value={sourceWidth}
            className="w-16 font-mono"
            onValueChange={(v) => {
              if (v !== null) setSourceWidth(v)
            }}
          />
          <span>×</span>
          <span>高</span>
          <NumberField
            size="xs"
            min={200}
            max={2160}
            showButtons={false}
            value={sourceHeight}
            className="w-16 font-mono"
            onValueChange={(v) => {
              if (v !== null) setSourceHeight(v)
            }}
          />
          <label className="ml-auto flex items-center gap-1.5 cursor-pointer select-none text-foreground font-medium">
            <Checkbox
              checked={fullCanvas}
              onCheckedChange={(v) => setFullCanvas(Boolean(v))}
            />
            <span>完整画布</span>
          </label>
        </div>

        <div
          className={`h-[390px] p-3 rounded-lg border border-border overflow-hidden relative ${
            previewBg === 'dark'
              ? 'bg-zinc-950'
              : previewBg === 'light'
                ? 'bg-slate-100'
                : previewBg === 'game'
                  ? 'bg-slate-900'
                  : 'bg-[#202328] bg-[conic-gradient(#2c3036_25%,transparent_0_50%,#2c3036_0_75%,transparent_0)] bg-[length:20px_20px]'
          }`}
        >
          <div
            ref={viewportRef}
            className="w-full h-full flex-center"
          >
            <div
              className="relative shrink-0 outline-1 outline-dashed outline-slate-500/40"
              style={
                fullCanvas
                  ? { width: `${sourceWidth * scale}px`, height: `${sourceHeight * scale}px` }
                  : { width: '100%', height: '100%' }
              }
            >
              <div
                className="absolute inset-0 origin-top-left overflow-hidden flex flex-col gap-2 p-2"
                style={{
                  width: fullCanvas ? `${sourceWidth}px` : '100%',
                  height: fullCanvas ? `${sourceHeight}px` : '100%',
                  transform: fullCanvas ? `scale(${scale})` : 'none',
                  opacity: config.style.opacity,
                  fontSize: `${config.style.fontSize}px`,
                  fontFamily: config.style.fontFamily || undefined,
                }}
              >
                {pinnedScs.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    {pinnedScs.map((sc) => (
                      <div
                        key={`pin-${sc.id}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[0.78em] font-semibold text-white shadow"
                      >
                        <span className="tabular-nums">￥{sc.price}</span>
                        <span>{sc.uname}</span>
                      </div>
                    ))}
                  </div>
                ) : null}

                <div
                  ref={listRef}
                  className={`flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-thin gap-1.5 ${
                    config.style.reverse ? 'justify-start' : 'justify-end'
                  }`}
                >
                  {visibleEvents.map((ev) => {
                    const guardInfo = GUARD_META[ev.guardLevel]

                    if (ev.kind === 'sc') {
                      return (
                        <div
                          key={ev.id}
                          className="shrink-0 overflow-hidden shadow-md bg-sky-700/90 text-white"
                          style={{ borderRadius: `${config.style.borderRadius}px` }}
                        >
                          <div className="flex-between bg-black/20 px-3 py-1 text-[0.85em] font-bold">
                            <span>{ev.uname}</span>
                            <span className="tabular-nums">SC ￥{ev.price ?? 30}</span>
                          </div>
                          <div className="px-3 py-1.5 break-words leading-snug">{ev.msg}</div>
                        </div>
                      )
                    }

                    if (ev.kind === 'guard') {
                      return (
                        <div
                          key={ev.id}
                          className="flex shrink-0 items-center gap-2 border border-sky-400/50 bg-sky-950/80 px-3 py-1.5 font-semibold text-sky-100"
                          style={{ borderRadius: `${config.style.borderRadius}px` }}
                        >
                          <Crown className="size-4 shrink-0 text-amber-300" />
                          <span>
                            {ev.uname} 开通了 {guardInfo?.label ?? '舰长'} ×{ev.num}
                          </span>
                        </div>
                      )
                    }

                    if (ev.kind === 'gift') {
                      return (
                        <div
                          key={ev.id}
                          className="flex shrink-0 items-center gap-2 border border-amber-400/35 bg-slate-900/80 px-2.5 py-1.5 text-[0.9em] text-amber-100"
                          style={{ borderRadius: `${config.style.borderRadius}px` }}
                        >
                          <Gift className="size-4 shrink-0 text-amber-400" />
                          <span className="font-semibold text-amber-200">{ev.uname}</span>
                          <span>
                            赠送了 {config.showGiftName ? ev.giftName : '礼物'} ×{ev.num}
                          </span>
                          {(ev.price ?? 0) > 0 ? (
                            <span className="ml-auto tabular-nums text-[0.85em] text-amber-300">
                              ￥{(ev.price ?? 0).toFixed(1)}
                            </span>
                          ) : null}
                        </div>
                      )
                    }

                    if (ev.kind === 'enter') {
                      return (
                        <div
                          key={ev.id}
                          className="flex shrink-0 items-center gap-1.5 px-2 py-0.5 text-[0.85em] opacity-80"
                          style={{ color: config.style.textColor, textShadow }}
                        >
                          <UserPlus className="size-3.5 shrink-0" />
                          <span>{ev.uname} 进入了直播间</span>
                        </div>
                      )
                    }

                    return (
                      <div
                        key={ev.id}
                        className="flex shrink-0 items-start gap-2 px-2.5 py-1.5"
                        style={{
                          backgroundColor: bubbleBg,
                          borderRadius: `${config.style.borderRadius}px`,
                          border:
                            config.style.preset === 'minimal' || config.style.borderWidth === 0
                              ? 'none'
                              : `${config.style.borderWidth}px solid ${config.style.borderColor}`,
                          boxShadow: config.style.preset === 'minimal' ? 'none' : bubbleShadow,
                          color: config.style.textColor,
                          textShadow,
                        }}
                      >
                        {config.showAvatar && config.style.preset !== 'minimal' ? (
                          <div className="flex size-[1.5em] shrink-0 items-center justify-center rounded-full bg-slate-700 text-[0.68em] font-bold text-white">
                            {ev.uname.slice(0, 1)}
                          </div>
                        ) : null}

                        <div className="min-w-0 flex-1 leading-snug break-words">
                          {ev.isAdmin ? (
                            <span className="mr-1 inline-flex items-center gap-0.5 rounded bg-orange-500/25 px-1 py-0.5 text-[0.68em] font-bold text-orange-300">
                              <Shield className="size-2.5" />
                              房管
                            </span>
                          ) : null}
                          {config.showGuard && guardInfo ? (
                            <span
                              className="mr-1 inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[0.68em] font-bold"
                              style={{
                                backgroundColor: `${guardInfo.color}33`,
                                color: guardInfo.color,
                              }}
                            >
                              <Sparkles className="size-2.5" />
                              {guardInfo.label}
                            </span>
                          ) : null}
                          {config.showMedal && ev.medalName ? (
                            <span className="mr-1 inline-flex items-center overflow-hidden rounded border border-blue-400/50 text-[0.68em] text-white">
                              <span className="bg-blue-600/80 px-1">{ev.medalName}</span>
                              <span className="bg-slate-900/90 px-1 tabular-nums">
                                {ev.medalLevel ?? 1}
                              </span>
                            </span>
                          ) : null}
                          <span
                            className="mr-1.5 font-semibold"
                            style={{ color: guardInfo?.color ?? config.style.nameColor }}
                          >
                            {ev.uname}:
                          </span>
                          <span>{config.showEmoji ? ev.msg : ev.msg.replace(/\[.*?\]/g, '')}</span>
                          {ev.repeatCount > 1 ? (
                            <span className="ml-1.5 rounded-full bg-sky-400/25 px-1.5 py-0.5 text-[0.75em] font-bold text-sky-300">
                              ×{ev.repeatCount}
                            </span>
                          ) : null}
                          {config.showTime ? (
                            <span className="ml-2 text-[0.72em] opacity-60">{ev.time}</span>
                          ) : null}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        <Separator />

        {/* 测试弹幕发送条 */}
        <div className="flex-between gap-2 flex-wrap">
          <div className="flex items-center gap-1 flex-wrap">
            <span className="text-xs text-muted-foreground">测试:</span>
            {(
              [
                ['danmaku', '弹幕'],
                ['gift', '礼物'],
                ['sc', 'SC'],
                ['guard', '大航海'],
                ['enter', '进房'],
              ] as const
            ).map(([kind, label]) => (
              <Button
                key={kind}
                size="xs"
                variant="outline"
                onClick={() => pushEvent(kind)}
              >
                {label}
              </Button>
            ))}
          </div>
          <Button
            size="xs"
            variant="ghost"
            onClick={() => setEvents([])}
          >
            清空
          </Button>
        </div>

        <div className="flex-between gap-3 text-xs flex-wrap">
          <div className="flex items-center gap-2">
            <Switch
              checked={autoLoop}
              onCheckedChange={setAutoLoop}
            />
            <span className="text-muted-foreground">自动轮播</span>
            <NumberField
              size="xs"
              min={0.3}
              max={5}
              step={0.2}
              showButtons={false}
              value={loopIntervalSec}
              className="w-16 font-mono"
              onValueChange={(v) => {
                if (v !== null) setLoopIntervalSec(v)
              }}
            />
            <span className="text-muted-foreground">秒</span>
          </div>
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <Checkbox
              checked={randomize}
              onCheckedChange={(v) => setRandomize(Boolean(v))}
            />
            <span className="text-muted-foreground">随机内容</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-border">
          <FormField label="测试用户名">
            <Input
              value={testName}
              onChange={(e) => setTestName(e.target.value)}
            />
          </FormField>
          <FormField label="测试礼物">
            <Input
              value={testGift}
              onChange={(e) => setTestGift(e.target.value)}
            />
          </FormField>
          <FormField label="金额 (元)">
            <NumberField
              min={0}
              showButtons={false}
              value={testPrice}
              onValueChange={(v) => {
                if (v !== null) setTestPrice(v)
              }}
            />
          </FormField>
          <FormField label="大航海等级">
            <Select
              value={testGuard}
              onValueChange={(v) => {
                if (v === '1' || v === '2' || v === '3') setTestGuard(v)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="3">舰长</SelectItem>
                <SelectItem value="2">提督</SelectItem>
                <SelectItem value="1">总督</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            label="测试弹幕内容"
            className="col-span-2"
          >
            <Input
              value={testMessage}
              onChange={(e) => setTestMessage(e.target.value)}
            />
          </FormField>
        </div>
      </CardContent>
    </Card>
  )
}
