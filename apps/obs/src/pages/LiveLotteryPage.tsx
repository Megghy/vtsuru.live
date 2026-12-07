import { unwrapOk } from '@vtsuru/api'
import { getApiLotteryLiveGetUsers } from '@vtsuru/api/generated/lottery'
import { isSafeHttpUrl } from '@vtsuru/shared'
import { Badge, cn, Empty, OverlaySurface } from '@vtsuru/ui/lite'
import { Gift, Sparkles, Trophy, Users } from 'lucide-react'
import { useState } from 'react'

import { AutoScrollList } from '../components/AutoScrollList'
import { ObsMissingParam } from '../components/ObsMissingParam'
import { useObsRealtimeSync } from '../hooks/use-obs-realtime'
import {
  asRecord,
  getOverlayToneClasses,
  parseLotteryStyle,
  parseStrParam,
  readArray,
  readBool,
  readNum,
  readStr,
  unwrapApiPayload,
} from '../lib/obs-params'

type LotteryMode = 'card' | 'banner' | 'compact' | 'grid'

interface LotteryUser {
  id: string
  uname: string
  avatar?: string
  medal?: string
  isWinner: boolean
}

interface LotterySnapshot {
  title: string
  keyword: string
  isDrawing: boolean
  isResult: boolean
  users: LotteryUser[]
  winners: LotteryUser[]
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

function mapUser(entry: unknown, idx: number, isWinner: boolean): LotteryUser {
  const item = asRecord(entry)
  const avatar = readStr(item, ['avatar', 'uface', 'face'])
  const medalName = readStr(item, ['fans_medal_name', 'fansMedalName'])
  const medalLv = readNum(item, ['fans_medal_level', 'fansMedalLevel'], 0)
  return {
    id: readStr(item, ['openId', 'uId', 'uid', 'id'], `u-${idx}`),
    uname: readStr(item, ['name', 'uname', 'userName'], `观众 #${idx + 1}`),
    avatar: avatar && isSafeHttpUrl(avatar) ? avatar : undefined,
    medal: medalName && medalLv > 0 ? `${medalName} ${medalLv}` : undefined,
    isWinner,
  }
}

function parseLotterySnapshot(raw: unknown): LotterySnapshot {
  const unwrapped = unwrapApiPayload(raw)
  const rec = asRecord(unwrapped)
  const list = Array.isArray(unwrapped)
    ? unwrapped
    : readArray(rec, ['users', 'participants', 'list', 'items'])
  const winnersRaw = readArray(rec, ['resultUsers', 'winners'])

  const typeVal = readStr(rec, ['type'], '').toLowerCase()
  const typeNum = readNum(rec, ['type'], -1)
  const isDrawing =
    typeVal === 'drawing' ||
    typeNum === 1 ||
    readBool(rec, ['isDrawing', 'drawing', 'rolling'], false)
  const isResult = typeVal === 'result' || typeNum === 2 || winnersRaw.length > 0

  const winnerIds = new Set<string>(
    winnersRaw.map((w) => {
      const wr = asRecord(w)
      return readStr(wr, ['openId', 'uId', 'uid', 'id', 'name', 'uname'])
    }),
  )

  const users: LotteryUser[] = list.map((entry, idx) => {
    const mapped = mapUser(entry, idx, false)
    const won =
      readBool(asRecord(entry), ['isWinner', 'winner', 'won'], false) ||
      winnerIds.has(mapped.id) ||
      winnerIds.has(mapped.uname)
    return { ...mapped, isWinner: won }
  })

  const winners =
    winnersRaw.length > 0
      ? winnersRaw.map((entry, idx) => mapUser(entry, idx, true))
      : users.filter((u) => u.isWinner)

  return {
    title: readStr(rec, ['title', 'name', 'prizeName'], isResult ? '中奖结果' : '直播抽奖'),
    keyword: readStr(rec, ['keyword', 'danmaku', 'condition'], ''),
    isDrawing,
    isResult,
    users,
    winners,
  }
}

function UserAvatar({ user, size = 'sm' }: { user: LotteryUser; size?: 'sm' | 'lg' }) {
  const dim = size === 'lg' ? 'size-12 text-base' : 'size-6 text-[10px]'
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-slate-800/90 font-bold text-slate-100',
        dim,
      )}
    >
      {user.avatar ? (
        <img
          src={user.avatar}
          alt={user.uname}
          referrerPolicy="no-referrer"
          className="size-full object-cover"
        />
      ) : (
        user.uname.slice(0, 1).toUpperCase()
      )}
    </div>
  )
}

export interface LiveLotteryPageProps {
  params: URLSearchParams
  embedded?: boolean
}

export default function LiveLotteryPage({ params, embedded = false }: LiveLotteryPageProps) {
  const id = parseStrParam(params, 'id')
  const code = parseStrParam(params, 'code')
  const styleName = parseLotteryStyle(params.get('style') ?? params.get('theme'))
  const mode = parseLotteryMode(params.get('mode'))

  const [snapshot, setSnapshot] = useState<LotterySnapshot>({
    title: '直播抽奖',
    keyword: '',
    isDrawing: false,
    isResult: false,
    users: [],
    winners: [],
  })

  const topic = id
    ? `obs:display:lottery:id:${id}`
    : code
      ? `obs:display:lottery:code:${code}`
      : null

  const fetchLottery = async (signal?: AbortSignal) => {
    if (!id && !code) return
    const res = unwrapOk(
      await getApiLotteryLiveGetUsers(
        { id: id ? Number(id) : undefined, code: code || undefined },
        { signal },
      ),
    )
    setSnapshot(parseLotterySnapshot(res))
  }

  useObsRealtimeSync({
    topic,
    enabled: Boolean(topic),
    pollIntervalMs: 6000,
    onSync: (signal) => fetchLottery(signal),
    onEvent: (payload) => {
      setSnapshot(parseLotterySnapshot(payload))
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
  const winners = snapshot.winners
  const displayUsers = snapshot.isResult && winners.length > 0 ? winners : snapshot.users

  if (mode === 'banner') {
    return (
      <div className={cn('w-full', embedded ? 'p-0' : 'p-2.5')}>
        <OverlaySurface
          overlayStyle={styleName}
          padding="none"
          className="flex items-center justify-between gap-3.5 px-4 py-2.5"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={cn(
                'size-2 shrink-0 rounded-full',
                snapshot.isDrawing
                  ? 'animate-pulse bg-amber-400'
                  : snapshot.isResult
                    ? 'bg-sky-400'
                    : 'bg-emerald-400',
              )}
            />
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
              {snapshot.isDrawing
                ? '正在抽取…'
                : snapshot.isResult
                  ? `中奖 ${winners.length} 人`
                  : `${snapshot.users.length} 人`}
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

  if (mode === 'compact') {
    const latest = winners[0] ?? snapshot.users[snapshot.users.length - 1]
    return (
      <div className={cn('w-full', embedded ? 'p-0' : 'p-2.5')}>
        <OverlaySurface
          overlayStyle={styleName}
          padding="none"
          className="flex flex-col gap-2 px-3 py-2.5"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  snapshot.isDrawing
                    ? 'bg-amber-400'
                    : snapshot.isResult
                      ? 'bg-sky-400'
                      : 'bg-emerald-400',
                )}
              />
              {snapshot.isResult ? '中奖' : '抽奖'}
            </span>
            <span className={cn('tabular-nums', tone.muted)}>
              {snapshot.isResult
                ? `${winners.length} 人`
                : snapshot.isDrawing
                  ? '抽取中'
                  : `${snapshot.users.length} 人`}
            </span>
          </div>
          {latest ? (
            <div className={cn('flex items-center gap-2 px-2 py-1', tone.item)}>
              <UserAvatar user={latest} />
              <span className="min-w-0 flex-1 truncate text-xs font-medium">{latest.uname}</span>
              {snapshot.isResult && winners.length > 1 && (
                <span className="text-[11px] font-semibold text-amber-300">
                  +{winners.length - 1}
                </span>
              )}
            </div>
          ) : (
            <div className={cn('text-xs', tone.muted)}>等待参与…</div>
          )}
        </OverlaySurface>
      </div>
    )
  }

  return (
    <div className={cn('h-full w-full', embedded ? 'p-0' : 'p-2.5')}>
      <OverlaySurface
        overlayStyle={styleName}
        padding="none"
        className="flex h-full w-full flex-col gap-2.5 px-4 py-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {snapshot.isResult ? (
              <Trophy className="size-4.5 shrink-0 text-amber-400" />
            ) : (
              <Gift className={cn('size-4.5 shrink-0', tone.accent)} />
            )}
            <span className="truncate text-base font-bold">{snapshot.title}</span>
          </div>
          <Badge
            variant="secondary"
            className={cn('shrink-0 border-white/12 bg-white/10 tabular-nums', tone.accent)}
          >
            {snapshot.isResult
              ? `中奖 ${winners.length} 人`
              : snapshot.isDrawing
                ? '正在抽取…'
                : `${snapshot.users.length} 人参与`}
          </Badge>
        </div>

        {snapshot.keyword && (
          <div className={cn('text-xs', tone.muted)}>
            参与口令：<strong className={tone.accent}>{snapshot.keyword}</strong>
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {displayUsers.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <Empty
                title={snapshot.isResult ? '未产生中奖用户' : '等待观众发送弹幕参与…'}
                className={cn('py-4', tone.muted)}
              />
            </div>
          ) : snapshot.isResult && winners.length === 1 && winners[0] ? (
            <div
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-2.5 p-4',
                tone.item,
              )}
            >
              <UserAvatar
                user={winners[0]}
                size="lg"
              />
              <Badge className="bg-amber-400/20 text-amber-300">中奖者</Badge>
              <div className="text-base font-bold text-amber-200">{winners[0].uname}</div>
              {winners[0].medal && (
                <span className={cn('text-xs', tone.muted)}>{winners[0].medal}</span>
              )}
            </div>
          ) : mode === 'grid' ? (
            <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(112px,1fr))] content-start gap-1.5 overflow-y-auto">
              {displayUsers.slice(0, 32).map((user) => (
                <div
                  key={user.id}
                  className={cn(
                    'flex flex-col items-center gap-1.5 p-2 text-center',
                    tone.item,
                    user.isWinner && 'border-amber-400/65',
                  )}
                >
                  <UserAvatar user={user} />
                  <span
                    className={cn(
                      'w-full truncate text-xs',
                      user.isWinner ? 'font-bold text-amber-200' : 'font-medium',
                    )}
                  >
                    {user.uname}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <AutoScrollList
              speed={snapshot.isDrawing ? 3 : 1}
              itemCount={displayUsers.length}
              gap={6}
            >
              {displayUsers.map((user) => (
                <div
                  key={user.id}
                  className={cn(
                    'flex items-center gap-2 px-2.5 py-1.5',
                    tone.item,
                    user.isWinner && 'border-amber-400/65',
                  )}
                >
                  <UserAvatar user={user} />
                  {user.isWinner && <Sparkles className="size-3.5 shrink-0 text-amber-400" />}
                  <span
                    className={cn(
                      'min-w-0 flex-1 truncate text-xs',
                      user.isWinner ? 'font-bold text-amber-200' : 'font-medium',
                    )}
                  >
                    {user.uname}
                  </span>
                  {user.medal && (
                    <span className={cn('shrink-0 text-[10px]', tone.muted)}>{user.medal}</span>
                  )}
                </div>
              ))}
            </AutoScrollList>
          )}
        </div>
      </OverlaySurface>
    </div>
  )
}
