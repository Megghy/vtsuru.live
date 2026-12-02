import { getDefaultApiClient, getDefaultRealtimeBus } from '@vtsuru/api'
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
import { acquireGoogleFont, getGoogleFontFamilyCss, isSafeHttpUrl } from '@vtsuru/shared'
import { cn } from '@vtsuru/ui/lite'
import { Crown, Gift, Shield, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { ObsMissingParam } from '../components/ObsMissingParam'
import {
  asRecord,
  parseBoolParam,
  parseNumParam,
  parseStrParam,
  readArray,
  readBool,
  readNum,
  readStr,
  unwrapApiPayload,
} from '../lib/obs-params'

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

interface ExtendedDanmujiConfig extends DanmujiConfig {
  showDanmaku: boolean
  minGiftPrice: number
  blockLevel: number
  blockMedalLevel: number
  blockKeywords: string[]
  blockUsers: Set<string>
  customCss: string
  emoticons: Array<{ keyword: string; url: string }>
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

function parseConfigFromParams(params: URLSearchParams): Partial<ExtendedDanmujiConfig> {
  const overrides: Partial<ExtendedDanmujiConfig> = {}
  const preset = params.get('preset')
  if (preset === 'classic' || preset === 'bubble' || preset === 'minimal') {
    overrides.preset = preset
  }
  if (params.has('opacity')) {
    overrides.opacity = parseNumParam(params, 'opacity', DEFAULT_DANMUJI_CONFIG.opacity, 0.1, 1)
  }
  if (params.has('fontSize')) {
    overrides.fontSize = parseNumParam(params, 'fontSize', DEFAULT_DANMUJI_CONFIG.fontSize, 11, 36)
  }
  if (params.has('fontFamily')) {
    overrides.fontFamily = parseStrParam(params, 'fontFamily', '')
  }
  if (params.has('reverse')) {
    overrides.reverse = parseBoolParam(params, 'reverse', false)
  }
  if (params.has('autoHide')) {
    overrides.autoHideSec = parseNumParam(params, 'autoHide', 0, 0, 600)
  }
  if (params.has('pinned')) {
    overrides.showPinned = parseBoolParam(params, 'pinned', true)
  }
  if (params.has('pinnedMinPrice')) {
    overrides.pinnedMinPrice = parseNumParam(params, 'pinnedMinPrice', 30, 0, 10000)
  }
  if (params.has('showAvatar')) overrides.showAvatar = parseBoolParam(params, 'showAvatar', true)
  if (params.has('showMedal')) overrides.showMedal = parseBoolParam(params, 'showMedal', true)
  if (params.has('showGift')) overrides.showGift = parseBoolParam(params, 'showGift', true)
  if (params.has('showSc')) overrides.showSc = parseBoolParam(params, 'showSc', true)
  if (params.has('showGuard')) overrides.showGuard = parseBoolParam(params, 'showGuard', true)
  if (params.has('showEnter')) overrides.showEnter = parseBoolParam(params, 'showEnter', false)
  if (params.has('merge')) overrides.mergeSimilarDanmaku = parseBoolParam(params, 'merge', true)
  if (params.has('mergeGift')) overrides.mergeGift = parseBoolParam(params, 'mergeGift', true)
  if (params.has('maxMessages')) {
    overrides.maxMessages = parseNumParam(
      params,
      'maxMessages',
      DEFAULT_DANMUJI_CONFIG.maxMessages,
      20,
      300,
    )
  }
  const pron = parseStrParam(params, 'pronunciation', '')
  if (pron === 'pinyin' || pron === 'kana') {
    overrides.giftUsernamePronunciation = pron
  }
  const customCss = parseStrParam(params, 'customCss', '')
  if (customCss) overrides.customCss = customCss
  return overrides
}

function parseCloudDanmujiConfig(raw: unknown): Partial<ExtendedDanmujiConfig> {
  const rec = asRecord(raw)
  if (!rec) return {}
  const style = asRecord(rec.style) ?? {}
  const presetRaw = readStr(style, ['preset'], DEFAULT_DANMUJI_CONFIG.preset)
  const preset: DanmujiConfig['preset'] =
    presetRaw === 'bubble' || presetRaw === 'minimal' ? presetRaw : 'classic'
  const pronRaw = readStr(rec, ['giftUsernamePronunciation'], '')
  const pron: DanmujiConfig['giftUsernamePronunciation'] =
    pronRaw === 'pinyin' || pronRaw === 'kana' ? pronRaw : ''

  const blockKeywords = readStr(rec, ['blockKeywords'], '')
    .split('\n')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)

  const blockUsers = new Set(
    readStr(rec, ['blockUsers'], '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean),
  )

  const emoticons = readArray(rec, ['emoticons'])
    .map((item) => {
      const r = asRecord(item)
      const keyword = readStr(r, ['keyword'])
      const url = readStr(r, ['url'])
      return keyword && url && isSafeHttpUrl(url) ? { keyword, url } : null
    })
    .filter((v): v is { keyword: string; url: string } => Boolean(v))

  return {
    preset,
    opacity: readNum(style, ['opacity'], DEFAULT_DANMUJI_CONFIG.opacity),
    fontSize: readNum(style, ['fontSize'], DEFAULT_DANMUJI_CONFIG.fontSize),
    fontFamily: readStr(style, ['fontFamily'], ''),
    reverse: readBool(style, ['reverse'], false),
    autoHideSec: readNum(style, ['autoHide', 'autoHideSec'], 0),
    showPinned: readBool(style, ['pinned', 'showPinned'], true),
    pinnedMinPrice: readNum(style, ['pinnedMinPrice'], 30),
    showAvatar: readBool(rec, ['showAvatar'], true),
    showMedal: readBool(rec, ['showMedal'], true),
    showDanmaku: readBool(rec, ['showDanmaku'], true),
    showGift: readBool(rec, ['showGift'], true),
    showSc: readBool(rec, ['showGift', 'showSc'], true),
    showGuard: readBool(rec, ['showGift', 'showGuard'], true),
    showEnter: readBool(rec, ['showEnter'], false),
    mergeSimilarDanmaku: readBool(rec, ['mergeSimilarDanmaku'], true),
    mergeGift: readBool(rec, ['mergeGift'], true),
    giftUsernamePronunciation: pron,
    minGiftPrice: readNum(rec, ['minGiftPrice'], 0),
    blockLevel: readNum(rec, ['blockLevel'], 0),
    blockMedalLevel: readNum(rec, ['blockMedalLevel'], 0),
    blockKeywords,
    blockUsers,
    customCss: readStr(rec, ['customCss'], ''),
    emoticons,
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
  const uidParam = parseStrParam(params, 'id') || parseStrParam(params, 'uid')
  const demoMode = parseBoolParam(params, 'demo', false)
  const queryOverrides = parseConfigFromParams(params)

  const [cloudConfig, setCloudConfig] = useState<Partial<ExtendedDanmujiConfig>>({})
  const [messages, setMessages] = useState<RenderedDanmakuMessage[]>([])
  const [pinnedScs, setPinnedScs] = useState<PinnedSuperChat[]>([])
  const [emoticons, setEmoticons] = useState<ReadonlyMap<string, DanmakuEmoteInfo>>(() => new Map())
  const dictRef = useRef<Map<string, string> | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const configHashRef = useRef<string | null>(null)

  const config: ExtendedDanmujiConfig = {
    ...DEFAULT_DANMUJI_CONFIG,
    showDanmaku: true,
    minGiftPrice: 0,
    blockLevel: 0,
    blockMedalLevel: 0,
    blockKeywords: [],
    blockUsers: new Set<string>(),
    customCss: '',
    emoticons: [],
    ...cloudConfig,
    ...queryOverrides,
  }

  const configRef = useRef(config)
  useEffect(() => {
    configRef.current = config
  })

  useEffect(() => {
    if (!config.fontFamily) return
    return acquireGoogleFont(config.fontFamily)
  }, [config.fontFamily])

  useEffect(() => {
    const map = new Map<string, DanmakuEmoteInfo>()
    for (const item of config.emoticons) {
      map.set(item.keyword, { id: item.keyword, url: item.url })
    }
    const timer = window.setTimeout(() => {
      setEmoticons(map)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [config.emoticons])

  // Cloud config polling (`danmuji-config`)
  useEffect(() => {
    if (demoMode || (!token && !uidParam)) return
    let disposed = false
    const client = getDefaultApiClient()

    const pollConfig = async () => {
      try {
        const hashParams: Record<string, string> = { name: 'danmuji-config' }
        if (token) hashParams.token = token
        const hashRes = await client.request<unknown>('/api/user-config/get-hash', {
          params: hashParams,
        })
        const nextHash = String(unwrapApiPayload(hashRes) ?? '')
        if (!disposed && nextHash && nextHash !== configHashRef.current) {
          const cfgPath = uidParam ? '/api/user-config/get-user' : '/api/user-config/get'
          const cfgParams: Record<string, string> = { name: 'danmuji-config' }
          if (uidParam) cfgParams.id = uidParam
          if (token) cfgParams.token = token
          const cfgRes = await client.request<unknown>(cfgPath, { params: cfgParams })
          const rawStr = unwrapApiPayload(cfgRes)
          const parsedObj =
            typeof rawStr === 'string' && rawStr.trim() ? JSON.parse(rawStr) : rawStr
          if (!disposed) {
            setCloudConfig(parseCloudDanmujiConfig(parsedObj))
            configHashRef.current = nextHash
          }
        }
      } catch {
        // Cloud config is optional in local/anonymous preview
      }
    }

    const initTimer = window.setTimeout(() => {
      void pollConfig()
    }, 0)
    const intervalId = window.setInterval(() => {
      void pollConfig()
    }, 5000)

    return () => {
      disposed = true
      window.clearTimeout(initTimer)
      window.clearInterval(intervalId)
    }
  }, [demoMode, token, uidParam])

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
        // Optional pronunciation dictionary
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
      const cfg = configRef.current
      const now = Date.now()
      const newPins: PinnedSuperChat[] = []
      const deletedIds = new Set<string>()

      const passesFilter = (ev: DanmakuEventModel): boolean => {
        if (ev.uname && cfg.blockUsers.has(ev.uname)) return false
        if (ev.uid != null && cfg.blockUsers.has(String(ev.uid))) return false
        if (ev.kind === 'danmaku') {
          if (!cfg.showDanmaku) return false
          if (cfg.blockLevel > 0 && ev.guardLevel < cfg.blockLevel) return false
          if (cfg.blockMedalLevel > 0 && (ev.fansMedalLevel ?? 0) < cfg.blockMedalLevel)
            return false
        }
        if (ev.kind === 'gift' || ev.kind === 'sc') {
          const total = ev.kind === 'gift' ? (ev.price ?? 0) * (ev.num ?? 1) : (ev.price ?? 0)
          if (total < cfg.minGiftPrice) return false
        }
        if (ev.msg && cfg.blockKeywords.length > 0) {
          const lower = ev.msg.toLowerCase()
          if (cfg.blockKeywords.some((kw) => lower.includes(kw))) return false
        }
        return true
      }

      for (const ev of batch) {
        if (ev.kind === 'scDel' && ev.msg) {
          for (const rawId of ev.msg.split(',')) {
            if (rawId.trim()) deletedIds.add(`open-sc-${rawId.trim()}`)
            if (rawId.trim()) deletedIds.add(`sc-${rawId.trim()}`)
          }
        }
        if (
          cfg.showPinned &&
          ev.kind === 'sc' &&
          (ev.price ?? 0) >= cfg.pinnedMinPrice &&
          passesFilter(ev)
        ) {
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
          if (ev.kind === 'gift' && !cfg.showGift) continue
          if (ev.kind === 'sc' && !cfg.showSc) continue
          if (ev.kind === 'guard' && !cfg.showGuard) continue
          if (ev.kind === 'enter' && !cfg.showEnter) continue
          if (!passesFilter(ev)) continue

          const dict = dictRef.current
          const authorPronunciation =
            dict && (ev.kind === 'gift' || ev.kind === 'sc' || ev.kind === 'guard')
              ? convertToPronunciation(ev.uname, dict) || undefined
              : undefined

          next = appendOrMergeMessage(next, ev, {
            mergeSimilarDanmaku: cfg.mergeSimilarDanmaku,
            mergeGift: cfg.mergeGift,
            maxMessages: cfg.maxMessages,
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
      const cfg = configRef.current
      const now = Date.now()
      setPinnedScs((prev) => {
        const next = prev.filter((item) => item.expiresAt > now)
        return next.length === prev.length ? prev : next
      })
      if (cfg.autoHideSec > 0) {
        const cutoff = now - cfg.autoHideSec * 1000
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
  }, [demoMode, token])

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
      className="obs-danmuji-root flex h-full w-full flex-col gap-2 p-2.5 text-slate-50"
      style={{
        fontFamily: fontCss,
        fontSize: config.fontSize,
        opacity: config.opacity,
      }}
    >
      {config.customCss && <style>{config.customCss}</style>}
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
