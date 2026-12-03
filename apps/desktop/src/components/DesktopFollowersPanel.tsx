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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  toast,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import { useState } from 'react'

import { useBiliAccountStore } from '../stores/biliAccountStore'
import { SectionCard } from './SectionCard'
import { useLoadAllFollowers, type useDesktopFollowers } from './useDesktopFollowers'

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
}: {
  query: ReturnType<typeof useDesktopFollowers>
  onToggleFollow: (mid: number, followed: boolean) => Promise<void>
}) {
  const loadAll = useLoadAllFollowers(query)
  const [search, setSearch] = useState('')
  const [relation, setRelation] = useState<RelationFilter>('all')
  const [working, setWorking] = useState<number | null>(null)
  const addBatchPmRecipients = useBiliAccountStore((state) => state.addBatchPmRecipients)
  const byId = new Map(
    query.data?.pages.flatMap(({ list }) => list.map((entry) => [entry.mid, entry] as const)),
  )
  const keyword = search.trim().toLowerCase()
  const entries = [...byId.values()]
    .filter(
      (entry) =>
        (relation === 'all' || entry.attribute === (relation === 'mutual' ? 6 : 0)) &&
        (!keyword ||
          entry.uname.toLowerCase().includes(keyword) ||
          String(entry.mid).includes(keyword)),
    )
    .toSorted((first, second) => second.mtime - first.mtime)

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
            disabled={query.isFetching || !query.hasNextPage}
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
            {entries.map((entry) => {
              const followed = entry.attribute === 2 || entry.attribute === 6
              return (
                <li
                  key={entry.mid}
                  className="flex-between flex-wrap gap-2 py-2"
                >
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
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="outline"
                      disabled={working !== null}
                      onClick={() => void toggleRelation(entry.mid, followed)}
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
            })}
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
            disabled={query.isFetching || loadAll.running}
            onClick={() => void query.fetchNextPage()}
          >
            加载更多
          </Button>
        )}
      </div>
    </SectionCard>
  )
}
