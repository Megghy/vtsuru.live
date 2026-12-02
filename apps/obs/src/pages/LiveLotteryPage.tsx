import { getDefaultApiClient } from '@vtsuru/api'
import { Badge, cn, Empty, OverlaySurface } from '@vtsuru/ui/lite'
import { Gift, Sparkles, Trophy, Users } from 'lucide-react'
import { useState } from 'react'

import { ObsMissingParam } from '../components/ObsMissingParam'
import { useObsRealtimeSync } from '../hooks/use-obs-realtime'
import {
  asRecord,
  getOverlayToneClasses,
  parseLotteryStyle,
  parseStrParam,
  readArray,
  readBool,
  readStr,
  unwrapApiPayload,
} from '../lib/obs-params'

type LotteryMode = 'card' | 'banner' | 'compact' | 'grid'

interface LotteryUser {
  id: string
  uname: string
  avatar?: string
  isWinner: boolean
}

interface LotterySnapshot {
  title: string
  keyword: string
  status: string
  isDrawing: boolean
  users: LotteryUser[]
}

function parseLotteryMode(raw?: string | null): LotteryMode {
  switch (raw?.trim().toLowerCase()) {
    case 'banner':
      return 'banner'
    case 'compact':
      return 'compact'
    case 'grid':
      return 'grid'
    default:
      return 'card'
  }
}

function parseLotterySnapshot(raw: unknown): LotterySnapshot {
  const unwrapped = unwrapApiPayload(raw)
  const rec = asRecord(unwrapped)
  const list = Array.isArray(unwrapped)
    ? unwrapped
    : readArray(rec, ['users', 'participants', 'list', 'items'])
  const winnersRaw = readArray(rec, ['winners'])
  const winnerIds = new Set<string>(
    winnersRaw.map((w) => {
      const wr = asRecord(w)
      return readStr(wr, ['uid', 'id', 'uname'])
    }),
  )

  const users: LotteryUser[] = list.map((entry, idx) => {
    const item = asRecord(entry)
    const uid = readStr(item, ['uid', 'id'], `u-${idx}`)
    const uname = readStr(item, ['uname', 'name', 'userName'], `观众 #${idx + 1}`)
    return {
      id: uid,
      uname,
      avatar: readStr(item, ['avatar', 'uface', 'face']) || undefined,
      isWinner:
        readBool(item, ['isWinner', 'winner', 'won'], false) ||
        winnerIds.has(uid) ||
        winnerIds.has(uname),
    }
  })

  return {
    title: readStr(rec, ['title', 'name', 'prizeName'], '直播间抽奖'),
    keyword: readStr(rec, ['keyword', 'danmaku', 'condition'], ''),
    status: readStr(rec, ['status'], users.some((u) => u.isWinner) ? '已开奖' : '参与中'),
    isDrawing: readBool(rec, ['isDrawing', 'drawing', 'rolling'], false),
    users,
  }
}

export interface LiveLotteryPageProps {
  params: URLSearchParams
  embedded?: boolean
}

export default function LiveLotteryPage({ params, embedded = false }: LiveLotteryPageProps) {
  const id = parseStrParam(params, 'id')
  const code = parseStrParam(params, 'code')
  const styleName = parseLotteryStyle(params.get('style'))
  const mode = parseLotteryMode(params.get('mode'))

  const [snapshot, setSnapshot] = useState<LotterySnapshot>({
    title: '直播间抽奖',
    keyword: '',
    status: '等待参与',
    isDrawing: false,
    users: [],
  })

  const topic = id
    ? `obs:display:lottery:id:${id}`
    : code
      ? `obs:display:lottery:code:${code}`
      : null

  const fetchLottery = async (signal?: AbortSignal) => {
    if (!id && !code) return
    const query: Record<string, string> = {}
    if (id) query.id = id
    if (code) query.code = code
    const res = await getDefaultApiClient().request<unknown>('/api/lottery/live/get-users', {
      params: query,
      signal,
    })
    setSnapshot(parseLotterySnapshot(res))
  }

  useObsRealtimeSync({
    topic,
    enabled: Boolean(topic),
    pollIntervalMs: 6000,
    onSync: (signal) => fetchLottery(signal),
    onEvent: (payload) => {
      const parsed = parseLotterySnapshot(payload)
      if (parsed.users.length > 0 || parsed.keyword || parsed.title !== '直播间抽奖') {
        setSnapshot(parsed)
      } else {
        void fetchLottery()
      }
    },
  })

  if (!id && !code) {
    return (
      <ObsMissingParam
        moduleName="直播抽奖"
        requiredParams={['id 或 code']}
        exampleQuery="/obs/live-lottery?id=10001&style=slate&mode=card"
      />
    )
  }

  const tone = getOverlayToneClasses(styleName)
  const winners = snapshot.users.filter((u) => u.isWinner)
  const displayUsers = winners.length > 0 ? winners : snapshot.users

  if (mode === 'banner') {
    return (
      <div className={cn('w-full', embedded ? 'p-0' : 'p-2.5')}>
        <OverlaySurface
          overlayStyle={styleName}
          padding="none"
          className="flex items-center justify-between gap-3.5 px-4 py-2.5"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <Gift className={cn('size-4.5 shrink-0', tone.accent)} />
            <span className="whitespace-nowrap text-sm font-bold">{snapshot.title}</span>
            {snapshot.keyword && (
              <Badge
                variant="secondary"
                className={cn('shrink-0 border-white/15 bg-white/10', tone.accent)}
              >
                发送：{snapshot.keyword}
              </Badge>
            )}
          </div>
          <div className={cn('flex shrink-0 items-center gap-2.5 text-xs', tone.muted)}>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Users className={cn('size-3.5', tone.accent)} />
              {snapshot.users.length} 人参与
            </span>
            {winners.length > 0 && (
              <span className="font-bold text-amber-300">
                中奖：{winners.map((w) => w.uname).join('、')}
              </span>
            )}
          </div>
        </OverlaySurface>
      </div>
    )
  }

  return (
    <div className={cn('h-full w-full', embedded ? 'p-0' : 'p-2.5')}>
      <OverlaySurface
        overlayStyle={styleName}
        padding="none"
        className={cn(
          'flex h-full w-full flex-col gap-2.5',
          mode === 'compact' ? 'px-3 py-2.5' : 'px-4 py-3.5',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {winners.length > 0 ? (
              <Trophy className="size-4.5 shrink-0 text-amber-400" />
            ) : (
              <Gift className={cn('size-4.5 shrink-0', tone.accent)} />
            )}
            <span
              className={cn('truncate font-bold', mode === 'compact' ? 'text-sm' : 'text-base')}
            >
              {snapshot.title}
            </span>
          </div>
          <Badge
            variant="secondary"
            className={cn('shrink-0 border-white/12 bg-white/10 tabular-nums', tone.accent)}
          >
            {snapshot.users.length} 人
          </Badge>
        </div>

        {snapshot.keyword && (
          <div className={cn('text-xs', tone.muted)}>
            参与口令：<strong className={tone.accent}>{snapshot.keyword}</strong>
          </div>
        )}

        <div
          className={cn(
            'min-h-0 flex-1 overflow-hidden gap-1.5',
            mode === 'grid'
              ? 'grid auto-rows-min grid-cols-[repeat(auto-fill,minmax(112px,1fr))] content-start'
              : 'flex flex-col',
          )}
        >
          {displayUsers.length === 0 ? (
            <div className="m-auto">
              <Empty
                title="等待观众发送弹幕参与…"
                className={cn('py-4', tone.muted)}
              />
            </div>
          ) : (
            displayUsers.slice(0, mode === 'grid' ? 24 : 12).map((user) => (
              <div
                key={user.id}
                className={cn(
                  'flex items-center gap-1.5',
                  tone.item,
                  mode === 'compact' ? 'px-2 py-1' : 'px-2.5 py-1.5',
                  user.isWinner && 'border-amber-400/65',
                )}
              >
                {user.isWinner && <Sparkles className="size-3.5 shrink-0 text-amber-400" />}
                <span
                  className={cn(
                    'truncate text-xs',
                    user.isWinner ? 'font-bold text-amber-200' : 'font-medium',
                  )}
                >
                  {user.uname}
                </span>
              </div>
            ))
          )}
        </div>
      </OverlaySurface>
    </div>
  )
}
