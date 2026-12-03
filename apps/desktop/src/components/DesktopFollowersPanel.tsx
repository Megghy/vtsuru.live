import { usePlatform } from '@vtsuru/platform'
import {
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Empty,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  toast,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import { ExternalLink, UserRoundSearch } from 'lucide-react'
import { useId, useState } from 'react'

import type { BiliFollowerItem } from '../api/biliLiveApi'
import { useBiliAccountStore } from '../stores/biliAccountStore'
import { DesktopFanProfile } from './DesktopFanProfile'
import { SectionCard } from './SectionCard'
import { useLoadAllFollowers, type useDesktopFollowers } from './useDesktopFollowers'
import { useFollowerStats } from './useFollowerStats'

type RelationFilter = 'all' | 'unreciprocated' | 'mutual'

function FollowerFilters({
  search,
  setSearch,
  relation,
  setRelation,
}: {
  search: string
  setSearch: (value: string) => void
  relation: RelationFilter
  setRelation: (value: RelationFilter) => void
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <FormField label="搜索粉丝">
        <Input
          aria-label="搜索粉丝"
          placeholder="昵称或 UID"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </FormField>
      <FormField label="关注关系">
        <Select
          value={relation}
          onValueChange={(value) => value && setRelation(value)}
        >
          <SelectTrigger aria-label="关注关系">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部粉丝</SelectItem>
            <SelectItem value="unreciprocated">仅看未回关</SelectItem>
            <SelectItem value="mutual">互相关注</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
    </div>
  )
}

export function DesktopFollowersPanel({
  query,
  onToggleFollow,
  demo,
}: {
  demo: boolean
  query: ReturnType<typeof useDesktopFollowers>
  onToggleFollow: (mid: number, followed: boolean) => Promise<void>
}) {
  const loadAll = useLoadAllFollowers(query)
  const {
    query: statsQuery,
    batch: statsBatch,
    load: loadStats,
    stop: stopStats,
  } = useFollowerStats(demo)
  const [minFollowers, setMinFollowers] = useState(0)
  const [sort, setSort] = useState<'recent' | 'followers'>('recent')
  const [search, setSearch] = useState('')
  const [relation, setRelation] = useState<RelationFilter>('all')
  const [profileUid, setProfileUid] = useState<number | null>(null)
  const [working, setWorking] = useState<number | null>(null)
  const byId = new Map(
    query.data?.pages.flatMap(({ list }) => list.map((entry) => [entry.mid, entry] as const)),
  )
  const keyword = search.trim().toLowerCase()
  const ranked = [...byId.values()].map((entry) => ({
    ...entry,
    followers: statsQuery.data?.[entry.mid]?.follower,
  }))
  const hasMissingStats = ranked.some(({ followers }) => followers === undefined)
  const entries = ranked
    .filter(
      (entry) =>
        (minFollowers === 0 || (entry.followers ?? 0) >= minFollowers) &&
        (relation === 'all' || entry.attribute === (relation === 'mutual' ? 6 : 0)) &&
        (!keyword ||
          entry.uname.toLowerCase().includes(keyword) ||
          String(entry.mid).includes(keyword)),
    )
    .toSorted((first, second) => {
      const recent = second.mtime - first.mtime
      return sort === 'followers'
        ? (second.followers ?? -1) - (first.followers ?? -1) || recent
        : recent
    })

  const toggleRelation = async (mid: number, followed: boolean) => {
    setWorking(mid)
    try {
      await onToggleFollow(mid, followed)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setWorking(null)
    }
  }
  return (
    <SectionCard
      title="粉丝列表"
      actions={
        loadAll.running ? (
          <Button
            variant="outline"
            onClick={loadAll.stop}
          >
            停止拉取
          </Button>
        ) : (
          <Button
            variant="outline"
            disabled={query.isFetching || statsBatch.isPending || !query.hasNextPage}
            onClick={() => void loadAll.loadAll()}
          >
            拉取全部粉丝
          </Button>
        )
      }
    >
      <div className="space-y-3">
        <FollowerFilters
          search={search}
          setSearch={setSearch}
          relation={relation}
          setRelation={setRelation}
        />
        <FollowerStatsControls
          minFollowers={minFollowers}
          setMinFollowers={setMinFollowers}
          sort={sort}
          setSort={setSort}
          pending={statsBatch.isPending}
          disabled={statsQuery.isPending || loadAll.running || query.isFetching || !hasMissingStats}
          onQuery={() => loadStats([...byId.keys()])}
          onStop={stopStats}
        />
        {(statsBatch.error || statsQuery.error) && (
          <Alert variant="destructive">
            <AlertDescription>{(statsBatch.error || statsQuery.error)?.message}</AlertDescription>
          </Alert>
        )}
        {query.error && (
          <Alert variant="destructive">
            <AlertDescription>{query.error.message}</AlertDescription>
          </Alert>
        )}
        {query.isLoading ? (
          <Spin />
        ) : entries.length === 0 ? (
          <Empty description="暂无符合条件的粉丝" />
        ) : (
          <ul className="divide-y">
            {entries.map((entry) => (
              <FollowerRow
                key={entry.mid}
                entry={entry}
                working={working !== null}
                onToggle={toggleRelation}
                onOpenProfile={() => setProfileUid(entry.mid)}
              />
            ))}
          </ul>
        )}
        {query.data && (
          <p
            className="text-muted-foreground"
            role="status"
          >
            已加载 {byId.size} / {query.data.pages.at(-1)?.total ?? 0} 位粉丝
          </p>
        )}
        {query.hasNextPage && (
          <Button
            variant="outline"
            disabled={query.isFetching || loadAll.running || statsBatch.isPending}
            onClick={() => void query.fetchNextPage()}
          >
            加载更多
          </Button>
        )}
      </div>
      {profileUid !== null && (
        <DesktopFanProfile
          uid={profileUid}
          entries={entries}
          demo={demo}
          onSelect={setProfileUid}
          onClose={() => setProfileUid(null)}
        />
      )}
    </SectionCard>
  )
}

function FollowerStatsControls({
  minFollowers,
  setMinFollowers,
  sort,
  setSort,
  pending,
  disabled,
  onQuery,
  onStop,
}: {
  minFollowers: number
  setMinFollowers: (value: number) => void
  sort: 'recent' | 'followers'
  setSort: (value: 'recent' | 'followers') => void
  pending: boolean
  disabled: boolean
  onQuery: () => void
  onStop: () => void
}) {
  const minimumId = useId()
  return (
    <div className="flex flex-wrap items-end gap-3">
      <FormField
        label="最低粉丝量"
        htmlFor={minimumId}
      >
        <NumberField
          id={minimumId}
          min={0}
          value={minFollowers}
          onValueChange={(value) => setMinFollowers(value ?? 0)}
          showButtons={false}
        />
      </FormField>
      <FormField label="排序">
        <Select
          value={sort}
          onValueChange={(value) => value && setSort(value)}
        >
          <SelectTrigger aria-label="排序">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="recent">最近关注</SelectItem>
            <SelectItem value="followers">粉丝量从高到低</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
      {pending ? (
        <Button
          variant="outline"
          onClick={onStop}
        >
          停止查询粉丝量
        </Button>
      ) : (
        <Button
          variant="outline"
          disabled={disabled}
          onClick={onQuery}
        >
          查询粉丝量
        </Button>
      )}
    </div>
  )
}

function FollowerRow({
  entry,
  working,
  onToggle,
  onOpenProfile,
}: {
  entry: BiliFollowerItem & { followers?: number }
  working: boolean
  onToggle: (mid: number, followed: boolean) => Promise<void>
  onOpenProfile: () => void
}) {
  const addBatchPmRecipients = useBiliAccountStore((state) => state.addBatchPmRecipients)
  const platform = usePlatform()
  const followed = entry.attribute === 2 || entry.attribute === 6
  return (
    <li className="flex-between flex-wrap gap-2 py-2">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Avatar className="size-7 shrink-0">
          <AvatarImage
            src={entry.face}
            referrerPolicy="no-referrer"
          />
          <AvatarFallback>{entry.uname.slice(0, 1)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="wrap-anywhere font-medium">{entry.uname}</span>
            <Badge variant="outline">
              {entry.attribute === 6 ? '互相关注' : followed ? '已关注' : '未回关'}
            </Badge>
          </div>
          <span className="text-muted-foreground">
            UID {entry.mid} · {dayjs.unix(entry.mtime).format('YYYY-MM-DD HH:mm')}
            {entry.followers !== undefined && ` · 粉丝 ${entry.followers.toLocaleString()}`}
          </span>
        </div>
      </div>
      <div className="flex gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label="查看或编辑粉丝档案"
          onClick={onOpenProfile}
        >
          <UserRoundSearch />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="打开 B 站空间"
          onClick={() => void platform.openExternal(`https://space.bilibili.com/${entry.mid}`)}
        >
          <ExternalLink />
        </Button>
        <Button
          variant="outline"
          disabled={working}
          onClick={() => void onToggle(entry.mid, followed)}
        >
          {followed ? '取关' : '回关'}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            addBatchPmRecipients([{ uid: entry.mid, uname: entry.uname }])
            toast.success(`已添加 ${entry.uname} 到私信列表`)
          }}
        >
          加入私信
        </Button>
      </div>
    </li>
  )
}
