import { getDefaultApiClient } from '@vtsuru/api'
import { computeVoteStandings, type VoteOptionInput } from '@vtsuru/danmaku/engines'
import { acquireGoogleFont, getGoogleFontFamilyCss } from '@vtsuru/shared'
import { Badge, cn, Empty, OverlaySurface } from '@vtsuru/ui/lite'
import { BarChart3 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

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
  readNum,
  readStr,
  unwrapApiPayload,
} from '../lib/obs-params'

interface VoteSnapshot {
  title: string
  status: string
  options: VoteOptionInput[]
}

const BAR_COLORS = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#fb7185', '#f97316']

function parseVoteData(raw: unknown): VoteSnapshot {
  const unwrapped = unwrapApiPayload(raw)
  const rec = asRecord(unwrapped)
  const list = readArray(rec, ['options', 'items', 'choices'])

  const options: VoteOptionInput[] = list.map((entry, idx) => {
    const item = asRecord(entry)
    return {
      id: readStr(item, ['id', 'key'], String(idx + 1)),
      label: readStr(item, ['label', 'name', 'title', 'text'], `选项 ${idx + 1}`),
      votes: readNum(item, ['votes', 'count', 'score'], 0),
      color: readStr(item, ['color']) || BAR_COLORS[idx % BAR_COLORS.length],
    }
  })

  return {
    title: readStr(rec, ['title', 'question', 'name'], '弹幕投票'),
    status: readStr(rec, ['status'], '进行中'),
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
  const themeName = parseOverlayStyle(params.get('theme') ?? params.get('style'))
  const position = parseStrParam(params, 'position', '')
  const rawLayout = parseStrParam(params, 'layout', 'auto')
  const layout: 'auto' | 'card' | 'banner' =
    rawLayout === 'card' || rawLayout === 'banner' ? rawLayout : 'auto'
  const maxItems = Math.round(parseNumParam(params, 'max', 8, 1, 20))
  const fontFamily = parseStrParam(params, 'fontFamily', '')
  const showResults = parseBoolParam(params, 'showResults', true)

  const [vote, setVote] = useState<VoteSnapshot>({
    title: '弹幕投票',
    status: '等待数据',
    options: [],
  })
  const lastHashRef = useRef<string>('')

  useEffect(() => {
    if (!fontFamily) return
    return acquireGoogleFont(fontFamily)
  }, [fontFamily])

  const fetchVoteData = async (signal?: AbortSignal, force = false) => {
    if (!id) return
    const client = getDefaultApiClient()
    const reqParams: Record<string, string> = { id }
    if (token) reqParams.token = token

    if (!force && lastHashRef.current) {
      try {
        const hashRaw = await client.request<unknown>('/api/vote/obs-hash', {
          params: reqParams,
          signal,
        })
        const nextHash = String(unwrapApiPayload(hashRaw) ?? '')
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
    enabled: Boolean(id),
    pollIntervalMs: 4000,
    onSync: (signal) => fetchVoteData(signal, false),
    onEvent: (payload) => {
      const parsed = parseVoteData(payload)
      if (parsed.options.length > 0) {
        setVote(parsed)
      } else {
        void fetchVoteData(undefined, true)
      }
    },
  })

  if (!id) {
    return (
      <ObsMissingParam
        moduleName="弹幕投票"
        requiredParams={['id']}
        exampleQuery="/obs/danmaku-vote?id=10001&layout=card"
      />
    )
  }

  const tone = getOverlayToneClasses(themeName)
  const { totalVotes, standings } = computeVoteStandings(vote.options.slice(0, maxItems))
  const isBanner = layout === 'banner'
  const fontCss = fontFamily ? getGoogleFontFamilyCss(fontFamily) : undefined

  return (
    <div
      className={cn(
        'flex h-full w-full',
        embedded ? 'p-0' : 'p-3',
        getPositionAlignmentClass(position),
      )}
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
      <OverlaySurface
        overlayStyle={themeName}
        padding="none"
        className={cn('flex max-h-full flex-col', position ? 'w-full max-w-[480px]' : 'w-full')}
      >
        <div className={cn('flex items-center justify-between gap-2.5 px-3.5 py-2.5', tone.header)}>
          <div className="flex min-w-0 items-center gap-2 text-sm font-bold">
            <BarChart3 className={cn('size-4 shrink-0', tone.accent)} />
            <span className="truncate">{vote.title}</span>
          </div>
          <Badge
            variant="secondary"
            className="shrink-0 border-white/10 bg-white/10 tabular-nums text-current"
          >
            总计 {totalVotes} 票
          </Badge>
        </div>

        <div
          className={cn('gap-2.5 px-3.5 py-3', isBanner ? 'grid' : 'flex flex-col')}
          style={
            isBanner
              ? { gridTemplateColumns: `repeat(${Math.max(1, standings.length)}, minmax(0, 1fr))` }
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
              return (
                <div
                  key={item.id}
                  className={cn('flex flex-col gap-1.5 px-2.5 py-2', tone.item)}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-semibold">
                      {idx + 1}. {item.label}
                    </span>
                    {showResults && (
                      <span className={cn('shrink-0 tabular-nums', tone.muted)}>
                        {item.votes} 票 ({item.percent.toFixed(1)}%)
                      </span>
                    )}
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-400/20">
                    <div
                      className="h-full rounded-full transition-[width] duration-200 ease-out"
                      style={{
                        width: showResults ? `${Math.min(100, item.percent)}%` : '0%',
                        backgroundColor: barColor,
                      }}
                    />
                  </div>
                </div>
              )
            })
          )}
        </div>
      </OverlaySurface>
    </div>
  )
}
