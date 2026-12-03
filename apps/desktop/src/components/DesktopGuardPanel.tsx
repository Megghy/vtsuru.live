import { useInfiniteQuery } from '@tanstack/react-query'
import {
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Button,
  Empty,
  FormField,
  NumberField,
  Spin,
  StatusBadge,
  toast,
} from '@vtsuru/ui'
import { useId, useState } from 'react'

import { type AnchorGuardMember, fetchAnchorGuardList } from '../api/biliLiveApi'
import { useBiliAccountStore } from '../stores/biliAccountStore'
import { SectionCard } from './SectionCard'

const SECONDS_PER_DAY = 86_400
const expiryFormatter = new Intl.DateTimeFormat('zh-CN', {
  dateStyle: 'medium',
  timeZone: 'Asia/Shanghai',
})

export function useDesktopGuards({
  cookie,
  roomId,
  mid,
  accountId,
  demo,
}: {
  cookie: string
  roomId: number
  mid: number
  accountId?: string
  demo: boolean
}) {
  return useInfiniteQuery({
    queryKey: ['desktop-guards', roomId, mid, accountId, demo],
    enabled: demo || Boolean(cookie && roomId && mid),
    initialPageParam: 1,
    queryFn: ({ pageParam }) => {
      if (!demo) return fetchAnchorGuardList(cookie, roomId, mid, pageParam)
      const list: AnchorGuardMember[] = [
        {
          uid: 30001,
          username: '云端守望者',
          face: '',
          guardLevel: 3,
          medalLevel: 24,
          expiresAt: Math.floor(Date.now() / 1000) + 3 * SECONDS_PER_DAY,
          accompanyDays: 96,
        },
        {
          uid: 30002,
          username: '星汐糖',
          face: '',
          guardLevel: 2,
          medalLevel: 28,
          expiresAt: null,
          accompanyDays: 35,
        },
      ]
      return { list, total: list.length, nextPage: undefined }
    },
    getNextPageParam: (lastPage) => lastPage.nextPage,
  })
}

function guardLabel(level: number) {
  return level === 1 ? '总督' : level === 2 ? '提督' : '舰长'
}

function daysRemaining(guard: AnchorGuardMember, now: number) {
  return guard.expiresAt === null ? null : Math.ceil((guard.expiresAt - now) / SECONDS_PER_DAY)
}

function guardMessage(guard: AnchorGuardMember, now: number) {
  if (guard.expiresAt === null) return guardLabel(guard.guardLevel)
  const days = daysRemaining(guard, now) ?? 0
  const date = expiryFormatter.format(guard.expiresAt * 1000)
  if (guard.expiresAt <= now) return `已于 ${date} 到期`
  return `还有 ${days} 天到期（${date}）`
}

export function DesktopGuardPanel({ query }: { query: ReturnType<typeof useDesktopGuards> }) {
  const expiringDaysId = useId()
  const [days, setDays] = useState(7)
  const addBatchPmRecipients = useBiliAccountStore((state) => state.addBatchPmRecipients)
  const now = Math.floor(query.dataUpdatedAt / 1000)
  const byId = new Map(
    query.data?.pages.flatMap(({ list }) => list.map((guard) => [guard.uid, guard] as const)),
  )
  const members = [...byId.values()].toSorted(
    (a, b) => (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity),
  )
  const expiring = members.filter(
    (guard) =>
      guard.expiresAt !== null &&
      guard.expiresAt > now &&
      guard.expiresAt <= now + days * SECONDS_PER_DAY,
  )
  function addRecipients(guards: AnchorGuardMember[]) {
    addBatchPmRecipients(
      guards.map((guard) => ({
        uid: guard.uid,
        uname: guard.username,
        extra: guardMessage(guard, now),
      })),
    )
    toast.success('已添加到私信队列')
  }

  return (
    <SectionCard
      title="本直播间现役大航海"
      actions={
        <Button
          variant="outline"
          disabled={members.length === 0}
          onClick={() => addRecipients(members)}
        >
          全部加入私信队列
        </Button>
      }
    >
      <div className="space-y-3">
        {query.error && (
          <Alert variant="destructive">
            <AlertDescription>{query.error.message}</AlertDescription>
          </Alert>
        )}
        {query.isLoading && <Spin />}
        {members.length > 0 && (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <FormField
                label="到期提醒天数"
                htmlFor={expiringDaysId}
              >
                <NumberField
                  id={expiringDaysId}
                  min={1}
                  max={90}
                  value={days}
                  onValueChange={(value) => setDays(value ?? 7)}
                />
              </FormField>
              <Button
                variant="outline"
                disabled={expiring.length === 0}
                onClick={() => addRecipients(expiring)}
              >
                即将到期加入私信队列（{expiring.length}）
              </Button>
            </div>
            <ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
              {members.map((guard) => (
                <GuardRow
                  key={guard.uid}
                  guard={guard}
                  now={now}
                  onAdd={() => addRecipients([guard])}
                />
              ))}
            </ul>
          </>
        )}
        {!query.isLoading && members.length === 0 && (
          <Empty description="暂无大航海数据或未登录 B 站主账号" />
        )}
        {query.hasNextPage && (
          <Button
            variant="outline"
            disabled={query.isFetching}
            onClick={() => void query.fetchNextPage()}
          >
            加载更多大航海
          </Button>
        )}
      </div>
    </SectionCard>
  )
}

function GuardRow({
  guard,
  now,
  onAdd,
}: {
  guard: AnchorGuardMember
  now: number
  onAdd: () => void
}) {
  return (
    <li className="flex items-center justify-between gap-2 rounded-md border px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <Avatar className="size-7 shrink-0">
          <AvatarImage
            src={guard.face}
            referrerPolicy="no-referrer"
          />
          <AvatarFallback>{guard.username.slice(0, 1)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="font-medium truncate">{guard.username || `UID ${guard.uid}`}</div>
          <div className="text-muted-foreground">
            {guard.expiresAt === null ? '到期时间未公开' : guardMessage(guard, now)}
          </div>
          {guard.accompanyDays > 0 && (
            <div className="text-muted-foreground">陪伴 {guard.accompanyDays} 天</div>
          )}
          {guard.medalLevel > 0 && (
            <div className="text-muted-foreground">粉丝牌 Lv.{guard.medalLevel}</div>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <StatusBadge tone={guard.guardLevel <= 2 ? 'warning' : 'info'}>
          {guardLabel(guard.guardLevel)}
        </StatusBadge>
        <Button
          variant="ghost"
          onClick={onAdd}
        >
          加入私信
        </Button>
      </div>
    </li>
  )
}
