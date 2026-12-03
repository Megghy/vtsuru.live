import { useInfiniteQuery, useMutation } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import { postApiFanProfileSyncMedals } from '@vtsuru/api/generated/fan-profile'
import {
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Empty,
  Spin,
  toast,
} from '@vtsuru/ui'

import { fetchFanMedalMembers, type FanMedalMember } from '../api/biliLiveApi'
import { SectionCard } from './SectionCard'

const demoMembers: FanMedalMember[] = [
  {
    uid: 30001,
    uname: '云端守望者',
    face: '',
    medalLevel: 24,
    intimacy: 520,
    guardLevel: 3,
    isLighted: true,
  },
  {
    uid: 30002,
    uname: '星汐糖',
    face: '',
    medalLevel: 28,
    intimacy: 330,
    guardLevel: 2,
    isLighted: false,
  },
]

export function DesktopFanMedalsPanel({
  cookie,
  mid,
  accountId,
  ownerId,
  demo,
}: {
  cookie: string
  mid: number
  accountId?: string
  ownerId?: number
  demo: boolean
}) {
  const query = useInfiniteQuery({
    queryKey: ['desktop-fan-medals', mid, accountId, demo],
    enabled: demo || Boolean(cookie && mid),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      demo
        ? Promise.resolve({ list: demoMembers, total: demoMembers.length, nextPage: undefined })
        : fetchFanMedalMembers(cookie, mid, pageParam),
    getNextPageParam: (page) => page.nextPage,
  })
  const sync = useMutation({
    mutationFn: async (members: FanMedalMember[]) => {
      if (demo) return { created: 0, updated: members.length }
      const data = unwrapOk(
        await postApiFanProfileSyncMedals({
          members: members.map(({ uid, uname, medalLevel, intimacy, guardLevel, isLighted }) => ({
            uid,
            uname,
            medalLevel,
            intimacy,
            guardLevel,
            isLighted,
          })),
        }),
      ) as { created: number; updated: number }
      return data
    },
    onSuccess: ({ created, updated }) =>
      toast.success(`已同步粉丝团至粉丝档案（新增 ${created} / 更新 ${updated}）`),
  })
  const byId = new Map(
    query.data?.pages.flatMap(({ list }) => list.map((member) => [member.uid, member] as const)),
  )
  const members = [...byId.values()]
  const total = query.data?.pages.at(-1)?.total ?? 0
  const error = query.error ?? sync.error
  return (
    <SectionCard
      title="粉丝团成员"
      actions={
        <>
          <Button
            variant="outline"
            disabled={!query.isEnabled || query.isFetching || sync.isPending}
            onClick={() => void query.refetch()}
          >
            刷新粉丝团
          </Button>
          <Button
            disabled={
              members.length === 0 || (!ownerId && !demo) || query.isFetching || sync.isPending
            }
            onClick={() => sync.mutate(members)}
          >
            同步已加载成员至粉丝档案
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        )}
        {query.isLoading && <Spin />}
        {!query.isLoading && members.length === 0 && <Empty description="暂无粉丝团成员" />}
        {members.length > 0 && <MedalMemberList members={members} />}
        {query.data && (
          <div
            role="status"
            className="text-muted-foreground"
          >
            已加载 {members.length} / {total} 位粉丝团成员
          </div>
        )}
        {query.hasNextPage && (
          <Button
            variant="outline"
            disabled={query.isFetching || sync.isPending}
            onClick={() => void query.fetchNextPage()}
          >
            加载更多粉丝团成员
          </Button>
        )}
      </div>
    </SectionCard>
  )
}

function MedalMemberList({ members }: { members: FanMedalMember[] }) {
  return (
    <ul className="divide-y">
      {members.map((member) => (
        <li
          key={member.uid}
          className="flex flex-wrap items-center gap-2 py-2"
        >
          <Avatar className="size-7 shrink-0">
            <AvatarImage
              src={member.face}
              referrerPolicy="no-referrer"
            />
            <AvatarFallback>{member.uname.slice(0, 1)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="font-medium">{member.uname}</div>
            <div className="text-muted-foreground">
              UID {member.uid} · 亲密度 {member.intimacy.toLocaleString()}
            </div>
          </div>
          <Badge variant="outline">粉丝牌 Lv.{member.medalLevel}</Badge>
          <Badge variant={member.isLighted ? 'secondary' : 'outline'}>
            {member.isLighted ? '已点亮' : '未点亮'}
          </Badge>
        </li>
      ))}
    </ul>
  )
}
