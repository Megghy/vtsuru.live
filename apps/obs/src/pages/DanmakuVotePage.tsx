import { getDefaultApiClient } from '@vtsuru/api'
import { computeVoteStandings, type VoteOptionInput } from '@vtsuru/danmaku/engines'
import { acquireGoogleFont, getGoogleFontFamilyCss } from '@vtsuru/shared'
import { Badge, cn, Empty, OverlaySurface } from '@vtsuru/ui/lite'
import { BarChart3, Clock, Pause, Sparkles, Trophy } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { ObsMissingParam } from '../components/ObsMissingParam'
import { useObsRealtimeSync } from '../hooks/use-obs-realtime'
import {
  asRecord,
  getOverlayToneClasses,
  parseBoolParam,
  parseNumParam,
  parseOverlayStyle,
  parseStrParam,
  readArray,
  readBool,
  readNum,
  readStr,
  unwrapApiPayload,
} from '../lib/obs-params'

interface VoteSnapshot {
  sessionId: string
  title: string
  theme: string
  isActive: boolean
  isPaused: boolean
  isUnlimited: boolean
  isEnding: boolean
  endTimeMs: number
  showResults: boolean
  winnerByDraw: boolean
  winnerOption?: number
  recentVoterName?: string
  recentVoterOption?: string
  duelLeftColor?: string
  duelRightColor?: string
  accentColor?: string
  fontFamily?: string
  fontScale?: number
  borderRadius?: number
  options: VoteOptionInput[]
}

const BAR_COLORS = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#fb7185', '#f97316']

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function parseVoteData(raw: unknown): VoteSnapshot {
  const unwrapped = unwrapApiPayload(raw)
  const rec = asRecord(unwrapped)
  const payload = asRecord(rec?.snapshot) ?? rec
  const list = readArray(payload, ['options', 'items', 'choices'])

  const options: VoteOptionInput[] = list.map((entry, idx) => {
    const item = asRecord(entry)
    return {
      id: readStr(item, ['index', 'id', 'key'], String(idx + 1)),
      label: readStr(item, ['text', 'label', 'name', 'title'], `选项 ${idx + 1}`),
      votes: readNum(item, ['count', 'votes', 'score'], 0),
      color: readStr(item, ['color']) || BAR_COLORS[idx % BAR_COLORS.length],
    }
  })

  const rawEnd = readNum(payload, ['endTime'], 0)
  const endTimeMs = rawEnd > 0 && rawEnd < 1_000_000_000_000 ? rawEnd * 1000 : rawEnd

  return {
    sessionId: readStr(payload, ['sessionId'], 'vote'),
    title: readStr(payload, ['title', 'question', 'name'], '弹幕投票'),
    theme: readStr(payload, ['theme'], 'glass').toLowerCase(),
    isActive: readBool(payload, ['isActive'], true),
    isPaused: readBool(payload, ['isPaused'], false),
    isUnlimited: readBool(payload, ['isUnlimited'], true),
    isEnding: readBool(payload, ['isEnding'], false),
    endTimeMs,
    showResults: readBool(payload, ['showResults'], true),
    winnerByDraw: readBool(payload, ['winnerByDraw'], false),
    winnerOption: readNum(payload, ['winnerOption'], Number.NaN),
    recentVoterName: readStr(payload, ['recentVoterName']) || undefined,
    recentVoterOption: readStr(payload, ['recentVoterOption']) || undefined,
    duelLeftColor: readStr(payload, ['duelLeftColor']) || undefined,
    duelRightColor: readStr(payload, ['duelRightColor']) || undefined,
    accentColor: readStr(payload, ['accentColor']) || undefined,
    fontFamily: readStr(payload, ['fontFamily']) || undefined,
    fontScale: readNum(payload, ['fontScale'], 1),
    borderRadius: readNum(payload, ['borderRadius'], Number.NaN),
    options,
  }
}

function getPositionAlignmentClass(position: string): string {
  switch (position.toLowerCase()) {
    case 'top-left':
      return 'justify-start items-start'
    case 'top-right':
      return 'justify-end items-start'
    case 'bottom-left':
      return 'justify-start items-end'
    case 'bottom-right':
      return 'justify-end items-end'
    case 'center':
      return 'justify-center items-center'
    default:
      return 'justify-start items-stretch'
  }
}

export interface DanmakuVotePageProps {
  params: URLSearchParams
  embedded?: boolean
}

export default function DanmakuVotePage({ params, embedded = false }: DanmakuVotePageProps) {
  const id = parseStrParam(params, 'id') || parseStrParam(params, 'uid')
  const token = parseStrParam(params, 'token')
  const rawThemeParam = params.get('theme') ?? params.get('style')
  const themeName = parseOverlayStyle(rawThemeParam)
  const position = parseStrParam(params, 'position', '')
  const rawLayout = parseStrParam(params, 'layout', 'auto')
  const layout: 'auto' | 'card' | 'banner' =
    rawLayout === 'card' || rawLayout === 'banner' ? rawLayout : 'auto'
  const maxItems = Math.round(parseNumParam(params, 'max', 8, 1, 20))
  const paramFontFamily = parseStrParam(params, 'fontFamily', '')
  const showResultsParam = params.get('showResults')
  const showResultsOverride =
    showResultsParam !== null ? parseBoolParam(params, 'showResults', true) : null

  const [vote, setVote] = useState<VoteSnapshot>({
    sessionId: 'init',
    title: '弹幕投票',
    theme: 'glass',
    isActive: true,
    isPaused: false,
    isUnlimited: true,
    isEnding: false,
    endTimeMs: 0,
    showResults: true,
    winnerByDraw: false,
    options: [],
  })
  const [nowMs, setNowMs] = useState(() => Date.now())
  const lastHashRef = useRef<string>('')

  const effectiveFontFamily = paramFontFamily || vote.fontFamily || ''

  useEffect(() => {
    if (!effectiveFontFamily) return
    return acquireGoogleFont(effectiveFontFamily)
  }, [effectiveFontFamily])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 500)
    return () => window.clearInterval(timer)
  }, [])

  const fetchVoteData = async (signal?: AbortSignal, force = false) => {
    if (!id && !token) return
    const client = getDefaultApiClient()
    const reqParams: Record<string, string> = {}
    if (id) reqParams.id = id
    if (token) reqParams.token = token

    if (!force && lastHashRef.current) {
      try {
        const hashRaw = await client.request<unknown>('/api/vote/obs-hash', {
          params: reqParams,
          signal,
        })
        const nextHash = String(unwrapApiPayload(hashRaw) ?? '')
        if (nextHash === 'empty') {
          lastHashRef.current = 'empty'
          setVote((prev) => ({ ...prev, options: [] }))
          return
        }
        if (nextHash && nextHash === lastHashRef.current) {
          return
        }
        lastHashRef.current = nextHash
      } catch {
        // Proceed to fetch full vote data
      }
    }

    const res = await client.request<unknown>('/api/vote/obs-data', {
      params: reqParams,
      signal,
    })
    setVote(parseVoteData(res))
  }

  useObsRealtimeSync({
    topic: id ? `obs:display:vote:${id}` : null,
    enabled: Boolean(id || token),
    pollIntervalMs: 4000,
    onSync: (signal) => fetchVoteData(signal, false),
    onEvent: (payload, eventName) => {
      const rec = asRecord(payload)
      if (eventName.toLowerCase() === 'snapshot' && rec) {
        if (typeof rec.hash === 'string') lastHashRef.current = rec.hash
        if (rec.snapshot) {
          setVote(parseVoteData(rec.snapshot))
          return
        }
      }
      const parsed = parseVoteData(payload)
      if (parsed.options.length > 0) {
        setVote(parsed)
      } else {
        void fetchVoteData(undefined, true)
      }
    },
  })

  if (!id && !token) {
    return (
      <ObsMissingParam
        moduleName="弹幕投票"
        requiredParams={['id']}
        exampleQuery="/obs/danmaku-vote?id=10001&layout=card"
      />
    )
  }

  const tone = getOverlayToneClasses(themeName)
  const effectiveShowResults = vote.isEnding ? true : (showResultsOverride ?? vote.showResults)
  const effectiveTheme = rawThemeParam?.toLowerCase() || vote.theme
  const isDuel = effectiveTheme === 'duel' && vote.options.length === 2
  const isBanner =
    layout === 'banner' || (isDuel && layout === 'auto' && position.startsWith('top'))
  const { totalVotes, standings } = computeVoteStandings(vote.options.slice(0, maxItems))

  const timeLeftMs =
    !vote.isUnlimited && !vote.isPaused && vote.endTimeMs > 0
      ? Math.max(0, vote.endTimeMs - nowMs)
      : null
  const isUrgent =
    vote.isActive && !vote.isPaused && timeLeftMs !== null && timeLeftMs > 0 && timeLeftMs <= 10_000

  const rootStyle: CSSProperties = {}
  if (effectiveFontFamily) rootStyle.fontFamily = getGoogleFontFamilyCss(effectiveFontFamily)

  return (
    <div
      className={cn(
        'flex h-full w-full',
        embedded ? 'p-0' : 'p-3',
        getPositionAlignmentClass(position),
      )}
      style={rootStyle}
    >
      <OverlaySurface
        overlayStyle={themeName}
        padding="none"
        className={cn(
          'flex max-h-full flex-col',
          position ? 'w-full max-w-[520px]' : 'w-full',
          isUrgent && 'border-rose-400/65',
        )}
      >
        <div className={cn('flex items-center justify-between gap-2.5 px-3.5 py-2.5', tone.header)}>
          <div className="flex min-w-0 items-center gap-2 text-sm font-bold">
            {vote.isEnding ? (
              <Trophy className="size-4 shrink-0 text-amber-400" />
            ) : (
              <BarChart3 className={cn('size-4 shrink-0', tone.accent)} />
            )}
            <span className="truncate">{vote.title}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {vote.isEnding ? (
              <Badge className="bg-amber-400/20 text-amber-300">已结算</Badge>
            ) : vote.isPaused ? (
              <Badge
                variant="secondary"
                className="gap-1 bg-white/10 text-slate-300"
              >
                <Pause className="size-3" />
                已暂停
              </Badge>
            ) : timeLeftMs !== null ? (
              <Badge
                variant="secondary"
                className={cn(
                  'gap-1 tabular-nums',
                  isUrgent ? 'bg-rose-500/25 text-rose-200' : 'bg-white/10 text-slate-200',
                )}
              >
                <Clock className="size-3" />
                {formatCountdown(timeLeftMs)}
              </Badge>
            ) : null}
            <Badge
              variant="secondary"
              className="border-white/10 bg-white/10 tabular-nums text-current"
            >
              {totalVotes} 票
            </Badge>
          </div>
        </div>

        {isDuel && standings[0] && standings[1] ? (
          <div className="flex flex-col gap-2.5 px-3.5 py-3">
            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              <span className="truncate text-sky-300">
                1. {standings[0].label}
                {effectiveShowResults ? ` (${standings[0].votes} 票)` : ''}
              </span>
              <span className="shrink-0 text-[10px] text-slate-400">VS</span>
              <span className="truncate text-right text-rose-300">
                {effectiveShowResults ? `(${standings[1].votes} 票) ` : ''}
                2. {standings[1].label}
              </span>
            </div>
            <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-800/80">
              <div
                className="h-full transition-[width] duration-250 ease-out"
                style={{
                  width: effectiveShowResults
                    ? `${Math.max(8, Math.min(92, standings[0].percent || 50))}%`
                    : '50%',
                  backgroundColor: vote.duelLeftColor || '#38bdf8',
                }}
              />
              <div
                className="h-full flex-1 transition-[width] duration-250 ease-out"
                style={{
                  backgroundColor: vote.duelRightColor || '#f43f5e',
                }}
              />
            </div>
          </div>
        ) : (
          <div
            className={cn('gap-2.5 px-3.5 py-3', isBanner ? 'grid' : 'flex flex-col')}
            style={
              isBanner
                ? {
                    gridTemplateColumns: `repeat(${Math.max(1, standings.length)}, minmax(0, 1fr))`,
                  }
                : undefined
            }
          >
            {standings.length === 0 ? (
              <Empty
                title="暂无进行中的投票选项"
                className={cn('py-4', tone.muted)}
              />
            ) : (
              standings.map((item, idx) => {
                const barColor = item.color || BAR_COLORS[idx % BAR_COLORS.length]
                const isWinner = vote.isEnding && item.rank === 1 && totalVotes > 0
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex flex-col gap-1.5 px-2.5 py-2',
                      tone.item,
                      isWinner && 'border-amber-400/60',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold">
                        {idx + 1}. {item.label}
                        {isWinner && (
                          <span className="ml-1.5 text-amber-300">
                            {vote.winnerByDraw ? '· 抽签胜出' : '· 胜出'}
                          </span>
                        )}
                      </span>
                      {effectiveShowResults && (
                        <span className={cn('shrink-0 tabular-nums', tone.muted)}>
                          {item.votes} 票 ({item.percent.toFixed(1)}%)
                        </span>
                      )}
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-400/20">
                      <div
                        className="h-full rounded-full transition-[width] duration-200 ease-out"
                        style={{
                          width: effectiveShowResults ? `${Math.min(100, item.percent)}%` : '0%',
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )}

        {!vote.isEnding && vote.recentVoterName && (
          <div
            className={cn(
              'flex items-center gap-1.5 border-t border-white/10 px-3.5 py-1.5 text-[11px]',
              tone.muted,
            )}
          >
            <Sparkles className="size-3 shrink-0 text-amber-300" />
            <span className="truncate">
              <strong className="text-current">{vote.recentVoterName}</strong>
              {effectiveShowResults && vote.recentVoterOption
                ? ` 投给了「${vote.recentVoterOption}」`
                : ' 刚刚投了一票'}
            </span>
          </div>
        )}
      </OverlaySurface>
    </div>
  )
}
