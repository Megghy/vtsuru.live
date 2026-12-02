import { getDefaultRealtimeBus } from '@vtsuru/api'
import {
  DanmakuEventEmitter,
  DEFAULT_DANMUJI_CONFIG,
  normalizeRawDanmakuPacket,
  type DanmakuEmoteInfo,
  type DanmakuEventModel,
  type DanmujiConfig,
} from '@vtsuru/danmaku'
import {
  appendOrMergeMessage,
  convertToPronunciation,
  loadPronunciationDict,
  SmoothMessageQueue,
  tokenizeRichContent,
  type PronunciationDictName,
  type RenderedDanmakuMessage,
} from '@vtsuru/danmaku/blivechat'
import { DanmakuSessionCoordinator } from '@vtsuru/danmaku/election'
import { getGuardColor, getGuardLabel, getSuperChatColor } from '@vtsuru/danmaku/engines'
import { acquireGoogleFont, getGoogleFontFamilyCss } from '@vtsuru/shared'
import { cn } from '@vtsuru/ui/lite'
import { Crown, Gift, Shield, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { ObsMissingParam } from '../components/ObsMissingParam'
import { asRecord, parseBoolParam, parseNumParam, parseStrParam } from '../lib/obs-params'

export interface DanmujiPageProps {
  params: URLSearchParams
}

interface PinnedSuperChat {
  id: string
  uname: string
  price: number
  msg: string
  bg: string
  header: string
  expiresAt: number
}

const DEMO_USERS = [
  {
    uid: 1001,
    uname: '星川奈奈',
    guardLevel: 3 as const,
    medal: '星光',
    medalLv: 18,
    isAdmin: false,
  },
  {
    uid: 1002,
    uname: '白羽巡查',
    guardLevel: 2 as const,
    medal: '星光',
    medalLv: 24,
    isAdmin: true,
  },
  {
    uid: 1003,
    uname: '雾岛晴空',
    guardLevel: 1 as const,
    medal: '星光',
    medalLv: 30,
    isAdmin: false,
  },
  {
    uid: 1004,
    uname: '抹茶奶盖',
    guardLevel: 0 as const,
    medal: '路人',
    medalLv: 7,
    isAdmin: false,
  },
  {
    uid: 1005,
    uname: '夜航船长',
    guardLevel: 3 as const,
    medal: '星光',
    medalLv: 15,
    isAdmin: false,
  },
]

const DEMO_MESSAGES = [
  '今天直播间画质超清晰！',
  '刚刚那首歌太好听了，再来一首吧',
  '哈哈哈笑死我了',
  '前排打卡报道',
  '这个新背景设计得很精致',
  '声音稍微大一点点就完美了',
  '666666',
]

function parseConfigFromParams(params: URLSearchParams): DanmujiConfig {
  const rawPreset = parseStrParam(params, 'preset', DEFAULT_DANMUJI_CONFIG.preset)
  const preset: DanmujiConfig['preset'] =
    rawPreset === 'bubble' || rawPreset === 'minimal' ? rawPreset : 'classic'
  const rawPron = parseStrParam(params, 'pronunciation', '')
  const pron: DanmujiConfig['giftUsernamePronunciation'] =
    rawPron === 'pinyin' || rawPron === 'kana' ? rawPron : ''

  return {
    ...DEFAULT_DANMUJI_CONFIG,
    preset,
    opacity: parseNumParam(params, 'opacity', DEFAULT_DANMUJI_CONFIG.opacity, 0.1, 1),
    fontSize: parseNumParam(params, 'fontSize', DEFAULT_DANMUJI_CONFIG.fontSize, 11, 36),
    fontFamily: parseStrParam(params, 'fontFamily', ''),
    reverse: parseBoolParam(params, 'reverse', false),
    autoHideSec: parseNumParam(params, 'autoHide', 0, 0, 600),
    showPinned: parseBoolParam(params, 'pinned', true),
    pinnedMinPrice: parseNumParam(params, 'pinnedMinPrice', 30, 0, 10000),
    showAvatar: parseBoolParam(params, 'showAvatar', true),
    showMedal: parseBoolParam(params, 'showMedal', true),
    showGift: parseBoolParam(params, 'showGift', true),
    showSc: parseBoolParam(params, 'showSc', true),
    showGuard: parseBoolParam(params, 'showGuard', true),
    showEnter: parseBoolParam(params, 'showEnter', false),
    mergeSimilarDanmaku: parseBoolParam(params, 'merge', true),
    mergeGift: parseBoolParam(params, 'mergeGift', true),
    giftUsernamePronunciation: pron,
    maxMessages: parseNumParam(params, 'maxMessages', DEFAULT_DANMUJI_CONFIG.maxMessages, 20, 300),
  }
}

function coerceIncomingEvent(payload: unknown): DanmakuEventModel | null {
  const rec = asRecord(payload)
  if (!rec) return null
  if (typeof rec.kind === 'string' && typeof rec.uname === 'string') {
    return payload as DanmakuEventModel
  }
  return normalizeRawDanmakuPacket(payload)
}

export default function DanmujiPage({ params }: DanmujiPageProps) {
  const token = parseStrParam(params, 'token')
  const demoMode = parseBoolParam(params, 'demo', false)
  const config = parseConfigFromParams(params)

  const [messages, setMessages] = useState<RenderedDanmakuMessage[]>([])
  const [pinnedScs, setPinnedScs] = useState<PinnedSuperChat[]>([])
  const [emoticons] = useState<ReadonlyMap<string, DanmakuEmoteInfo>>(() => new Map())
  const dictRef = useRef<Map<string, string> | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!config.fontFamily) return
    return acquireGoogleFont(config.fontFamily)
  }, [config.fontFamily])

  useEffect(() => {
    const pron = config.giftUsernamePronunciation
    if (!pron) {
      dictRef.current = null
      return
    }
    let active = true
    const loadDict = async () => {
      try {
        const dict = await loadPronunciationDict(pron as PronunciationDictName)
        if (active) dictRef.current = dict
      } catch {
        // Optional pronunciation dictionary may not exist in dev environment
      }
    }
    void loadDict()
    return () => {
      active = false
    }
  }, [config.giftUsernamePronunciation])

  useEffect(() => {
    if (!token && !demoMode) return

    const emitter = new DanmakuEventEmitter()
    const queue = new SmoothMessageQueue<DanmakuEventModel>((batch) => {
      const now = Date.now()
      const newPins: PinnedSuperChat[] = []
      const deletedIds = new Set<string>()

      for (const ev of batch) {
        if (ev.kind === 'scDel' && ev.msg) {
          for (const rawId of ev.msg.split(',')) {
            if (rawId.trim()) deletedIds.add(`open-sc-${rawId.trim()}`)
            if (rawId.trim()) deletedIds.add(`sc-${rawId.trim()}`)
          }
        }
        if (config.showPinned && ev.kind === 'sc' && (ev.price ?? 0) >= config.pinnedMinPrice) {
          const colors = getSuperChatColor(ev.price ?? 30)
          newPins.push({
            id: ev.id,
            uname: ev.uname,
            price: ev.price ?? 30,
            msg: ev.msg ?? '',
            bg: ev.scBgColor || colors.bg,
            header: ev.scHeaderColor || colors.header,
            expiresAt: now + Math.max(30, ev.scDuration ?? 60) * 1000,
          })
        }
      }

      if (newPins.length > 0 || deletedIds.size > 0) {
        setPinnedScs((prev) => {
          const filtered = prev.filter((item) => item.expiresAt > now && !deletedIds.has(item.id))
          return [...filtered, ...newPins].slice(-4)
        })
      }

      setMessages((prev) => {
        let next = prev
        for (const ev of batch) {
          if (ev.kind === 'scDel' || ev.kind === 'liveStart' || ev.kind === 'liveEnd') continue
          if (ev.kind === 'gift' && !config.showGift) continue
          if (ev.kind === 'sc' && !config.showSc) continue
          if (ev.kind === 'guard' && !config.showGuard) continue
          if (ev.kind === 'enter' && !config.showEnter) continue

          const dict = dictRef.current
          const authorPronunciation =
            dict && (ev.kind === 'gift' || ev.kind === 'sc' || ev.kind === 'guard')
              ? convertToPronunciation(ev.uname, dict) || undefined
              : undefined

          next = appendOrMergeMessage(next, ev, {
            mergeSimilarDanmaku: config.mergeSimilarDanmaku,
            mergeGift: config.mergeGift,
            maxMessages: config.maxMessages,
            authorPronunciation,
          })
        }
        return next
      })
    }, 24)

    const unsubEmitter = emitter.on('*', (event) => {
      queue.push(event)
    })

    const coordinator = new DanmakuSessionCoordinator({
      channelName: demoMode ? 'vtsuru.danmaku.demo.v2' : `vtsuru.danmaku.${token.slice(0, 16)}.v2`,
      lockName: demoMode ? 'vtsuru.danmaku.demo.lock' : `vtsuru.danmaku.${token.slice(0, 16)}.lock`,
      onEvent: (event) => {
        emitter.emit(event)
      },
      onBecomeLeader: (signal) => {
        if (demoMode) {
          coordinator.updateStatus('connected', { roomId: 21452505 })
          let seq = 0
          const pushDemo = () => {
            seq += 1
            const user = DEMO_USERS[seq % DEMO_USERS.length] ?? DEMO_USERS[0]!
            const now = Date.now()
            if (seq % 11 === 0) {
              coordinator.broadcastEvent({
                id: `demo-sc-${seq}-${now}`,
                kind: 'sc',
                roomId: 21452505,
                timestamp: now,
                uid: user.uid,
                uname: user.uname,
                guardLevel: user.guardLevel,
                fansMedalName: user.medal,
                fansMedalLevel: user.medalLv,
                msg: '辛苦啦！这是一条用于视觉与帧率测试的醒目留言。',
                price: seq % 22 === 0 ? 100 : 30,
                scDuration: 45,
              })
            } else if (seq % 7 === 0) {
              coordinator.broadcastEvent({
                id: `demo-gift-${seq}-${now}`,
                kind: 'gift',
                roomId: 21452505,
                timestamp: now,
                uid: user.uid,
                uname: user.uname,
                guardLevel: user.guardLevel,
                giftName: '小花花',
                num: 3,
                price: 0.3,
              })
            } else if (seq % 15 === 0) {
              coordinator.broadcastEvent({
                id: `demo-guard-${seq}-${now}`,
                kind: 'guard',
                roomId: 21452505,
                timestamp: now,
                uid: user.uid,
                uname: user.uname,
                guardLevel: 3,
                num: 1,
                price: 198,
              })
            } else {
              coordinator.broadcastEvent({
                id: `demo-dm-${seq}-${now}`,
                kind: 'danmaku',
                roomId: 21452505,
                timestamp: now,
                uid: user.uid,
                uname: user.uname,
                guardLevel: user.guardLevel,
                fansMedalName: user.medal,
                fansMedalLevel: user.medalLv,
                isAdmin: user.isAdmin,
                msg: DEMO_MESSAGES[seq % DEMO_MESSAGES.length] ?? '测试弹幕',
              })
            }
          }
          pushDemo()
          const timer = window.setInterval(pushDemo, 750)
          signal.addEventListener('abort', () => window.clearInterval(timer), { once: true })
          return
        }

        const bus = getDefaultRealtimeBus()
        const unsubSignalR = bus.subscribe(`obs:danmuji:${token}`, '*', (payload) => {
          coordinator.updateStatus('connected')
          const ev = coerceIncomingEvent(payload)
          if (ev) coordinator.broadcastEvent(ev)
        })
        signal.addEventListener('abort', () => unsubSignalR(), { once: true })
      },
    })

    coordinator.start()

    const cleanupTimer = window.setInterval(() => {
      const now = Date.now()
      setPinnedScs((prev) => {
        const next = prev.filter((item) => item.expiresAt > now)
        return next.length === prev.length ? prev : next
      })
      if (config.autoHideSec > 0) {
        const cutoff = now - config.autoHideSec * 1000
        setMessages((prev) => {
          const next = prev.filter((item) => item.receivedAt > cutoff)
          return next.length === prev.length ? prev : next
        })
      }
    }, 1000)

    return () => {
      window.clearInterval(cleanupTimer)
      coordinator.stop()
      unsubEmitter()
      emitter.clear()
      queue.dispose()
    }
  }, [
    config.autoHideSec,
    config.maxMessages,
    config.mergeGift,
    config.mergeSimilarDanmaku,
    config.pinnedMinPrice,
    config.showEnter,
    config.showGift,
    config.showGuard,
    config.showPinned,
    config.showSc,
    demoMode,
    token,
  ])

  useEffect(() => {
    const el = listRef.current
    if (!el || messages.length === 0) return
    el.scrollTop = config.reverse ? 0 : el.scrollHeight
  }, [config.reverse, messages.length])

  if (!token && !demoMode) {
    return (
      <ObsMissingParam
        moduleName="弹幕机"
        requiredParams={['token']}
        exampleQuery="/obs/danmuji?token=YOUR_TOKEN&preset=classic"
        demoHref="/obs/danmuji?demo=1"
      />
    )
  }

  const fontCss = getGoogleFontFamilyCss(config.fontFamily)
  const displayed = config.reverse ? messages.toReversed() : messages

  return (
    <div
      className="flex h-full w-full flex-col gap-2 p-2.5 text-slate-50"
      style={{
        fontFamily: fontCss,
        fontSize: config.fontSize,
        opacity: config.opacity,
      }}
    >
      {config.showPinned && pinnedScs.length > 0 && (
        <div className="flex shrink-0 flex-wrap gap-1.5">
          {pinnedScs.map((sc) => (
            <div
              key={sc.id}
              className="obs-anim-slide-up inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.82em] font-semibold text-white shadow-md"
              style={{ backgroundColor: sc.bg }}
            >
              <span className="tabular-nums">￥{sc.price}</span>
              <span className="opacity-92">{sc.uname}</span>
              {sc.msg && <span className="max-w-45 truncate opacity-85">{sc.msg}</span>}
            </div>
          ))}
        </div>
      )}

      <div
        ref={listRef}
        className={cn(
          'flex min-h-0 flex-1 flex-col overflow-y-auto',
          config.reverse ? 'justify-start' : 'justify-end',
          config.preset === 'minimal' ? 'gap-1' : 'gap-1.5',
        )}
      >
        {displayed.map((item) => {
          const ev = item.event
          const guardColor = getGuardColor(ev.guardLevel)
          const guardLabel = getGuardLabel(ev.guardLevel)

          if (ev.kind === 'sc') {
            const colors = getSuperChatColor(ev.price ?? 30)
            return (
              <div
                key={item.id}
                className="obs-anim-slide-up shrink-0 overflow-hidden rounded-xl shadow-lg"
                style={{ backgroundColor: ev.scBgColor || colors.bg }}
              >
                <div className="flex items-center justify-between bg-black/22 px-3 py-1.5 text-[0.88em] font-bold">
                  <span>
                    {ev.uname}
                    {item.authorPronunciation ? ` (${item.authorPronunciation})` : ''}
                  </span>
                  <span className="tabular-nums">SC ￥{ev.price ?? 0}</span>
                </div>
                <div className="break-words px-3 py-2 leading-snug">{ev.msg}</div>
              </div>
            )
          }

          if (ev.kind === 'guard') {
            return (
              <div
                key={item.id}
                className="obs-anim-slide-up flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 font-semibold"
                style={{
                  background: `linear-gradient(135deg, ${guardColor}dd, rgba(15, 23, 42, 0.9))`,
                  borderColor: guardColor,
                }}
              >
                <Crown className="size-4 shrink-0 text-amber-200" />
                <span>
                  {ev.uname}
                  {item.authorPronunciation ? ` (${item.authorPronunciation})` : ''} 开通了{' '}
                  {guardLabel || '大航海'} ×{item.mergedNum}
                </span>
              </div>
            )
          }

          if (ev.kind === 'gift') {
            return (
              <div
                key={item.id}
                className="obs-anim-slide-up flex shrink-0 items-center gap-2 rounded-[10px] border border-amber-400/35 bg-slate-900/78 px-2.5 py-1.5 text-[0.92em]"
              >
                <Gift className="size-4 shrink-0 text-amber-400" />
                <span className="font-semibold text-amber-200">
                  {ev.uname}
                  {item.authorPronunciation ? ` (${item.authorPronunciation})` : ''}
                </span>
                <span>
                  赠送了 {ev.giftName} ×{item.mergedNum}
                </span>
                {item.mergedPrice > 0 && (
                  <span className="ml-auto text-[0.85em] tabular-nums text-amber-400">
                    ￥{item.mergedPrice.toFixed(1)}
                  </span>
                )}
              </div>
            )
          }

          const segments = tokenizeRichContent(ev.msg ?? '', emoticons).map((seg, n) => ({
            ...seg,
            segKey: `${item.id}-${seg.type}-${n}`,
          }))

          return (
            <div
              key={item.id}
              className={cn(
                'obs-anim-slide-up flex shrink-0 items-start gap-2',
                config.preset === 'minimal'
                  ? 'rounded-lg bg-transparent px-1 py-0.5 [text-shadow:0_1px_3px_rgba(0,0,0,0.9),0_0_2px_rgba(0,0,0,0.9)]'
                  : config.preset === 'bubble'
                    ? 'rounded-2xl border border-slate-400/22 bg-slate-900/84 px-2.5 py-1.5'
                    : 'rounded-lg bg-slate-900/64 px-2.5 py-1.5',
              )}
            >
              {config.showAvatar && config.preset !== 'minimal' && (
                <div
                  className={cn(
                    'flex size-[1.55em] shrink-0 items-center justify-center overflow-hidden rounded-full text-[0.68em] font-bold',
                    ev.guardLevel > 0
                      ? 'border-[1.5px]'
                      : 'border border-slate-400/30 bg-slate-700/85',
                  )}
                  style={
                    ev.guardLevel > 0
                      ? { backgroundColor: `${guardColor}44`, borderColor: guardColor }
                      : undefined
                  }
                >
                  {ev.uface ? (
                    <img
                      src={ev.uface}
                      alt={ev.uname}
                      className="size-full object-cover"
                    />
                  ) : (
                    ev.uname.slice(0, 1)
                  )}
                </div>
              )}

              <div className="min-w-0 flex-1 leading-snug">
                <div className="mr-1.5 inline-flex flex-wrap items-center gap-1">
                  {ev.isAdmin && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-orange-500/25 px-1.5 py-0.5 text-[0.68em] font-bold text-orange-300">
                      <Shield className="size-3" />
                      房管
                    </span>
                  )}
                  {guardLabel && (
                    <span
                      className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[0.68em] font-bold"
                      style={{ backgroundColor: `${guardColor}33`, color: guardColor }}
                    >
                      <Sparkles className="size-2.5" />
                      {guardLabel}
                    </span>
                  )}
                  {config.showMedal && ev.fansMedalName && (
                    <span className="inline-flex items-center overflow-hidden rounded border border-blue-400/50 text-[0.68em]">
                      <span className="bg-blue-600/70 px-1">{ev.fansMedalName}</span>
                      <span className="bg-slate-900/85 px-1 tabular-nums">
                        {ev.fansMedalLevel ?? 1}
                      </span>
                    </span>
                  )}
                  <span
                    className={cn('font-bold', ev.guardLevel === 0 && 'text-slate-300')}
                    style={ev.guardLevel > 0 ? { color: guardColor } : undefined}
                  >
                    {ev.uname}
                  </span>
                </div>

                <span className="break-words">
                  {ev.emojiUrl ? (
                    <img
                      src={ev.emojiUrl}
                      alt={ev.msg || '表情'}
                      className="inline h-[2.2em] align-middle"
                    />
                  ) : (
                    segments.map((seg) =>
                      seg.type === 'emote' && seg.url ? (
                        <img
                          key={seg.segKey}
                          src={seg.url}
                          alt={seg.text}
                          className="mx-0.5 inline h-[1.4em] align-middle"
                        />
                      ) : (
                        <span key={seg.segKey}>{seg.text}</span>
                      ),
                    )
                  )}
                </span>

                {item.repeatCount > 1 && (
                  <span className="ml-1.5 rounded-full bg-sky-400/25 px-1.5 py-0.5 text-[0.75em] font-bold text-sky-300">
                    ×{item.repeatCount}
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
