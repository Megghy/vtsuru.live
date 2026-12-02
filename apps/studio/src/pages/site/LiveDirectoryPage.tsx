import { useQuery } from '@tanstack/react-query'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Empty,
  Input,
  SimpleTooltip,
  Spin,
  StatusBadge,
  SurfaceCard,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@vtsuru/ui'
import { ExternalLink, Heart, Radio, RefreshCw, Search, Users } from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioGet } from '../../auth/account'
import { PublicSiteHeader } from '../../layout/PublicSiteHeader'

interface LiveRoomItem {
  id: number
  userName: string
  displayName: string
  roomId: number
  title: string
  areaName: string
  online: number
  avatarUrl: string
  startedAt: string
  isFollowing: boolean
  tags: string[]
}

const DEMO_ROOMS: LiveRoomItem[] = [
  {
    id: 1,
    userName: 'demo',
    displayName: '星野璃音',
    roomId: 223344,
    title: '【歌回】晚间点歌台，支持弹幕点播与 SC 插队',
    areaName: '虚拟唱见',
    online: 1420,
    avatarUrl: '',
    startedAt: '48 分钟前开播',
    isFollowing: true,
    tags: ['歌回', '弹幕点播'],
  },
  {
    id: 2,
    userName: 'kiri',
    displayName: '白雾 Kirika',
    roomId: 334455,
    title: '【杂谈+棉花糖】本周日程公布与观众提问回复',
    areaName: '虚拟日常',
    online: 860,
    avatarUrl: '',
    startedAt: '1 小时前开播',
    isFollowing: true,
    tags: ['提问箱', '杂谈'],
  },
  {
    id: 3,
    userName: 'sora_vt',
    displayName: '苍空 Sora',
    roomId: 556677,
    title: '【水友赛】弹幕排队上车，每局 4 人轮换',
    areaName: '虚拟游戏',
    online: 2150,
    avatarUrl: '',
    startedAt: '25 分钟前开播',
    isFollowing: false,
    tags: ['弹幕排队', '水友赛'],
  },
  {
    id: 4,
    userName: 'yuki_ch',
    displayName: '雪见 Yuki',
    roomId: 778899,
    title: '【绘茶与新衣草图】边画边聊，欢迎投稿视频征集',
    areaName: '虚拟绘画',
    online: 530,
    avatarUrl: '',
    startedAt: '2 小时前开播',
    isFollowing: false,
    tags: ['绘画', '视频征集'],
  },
  {
    id: 5,
    userName: 'mio_live',
    displayName: '水濑澪 Mio',
    roomId: 990011,
    title: '【深夜电台】点歌机已开启，伴你写代码',
    areaName: '虚拟唱见',
    online: 940,
    avatarUrl: '',
    startedAt: '15 分钟前开播',
    isFollowing: true,
    tags: ['点歌机', '电台'],
  },
  {
    id: 6,
    userName: 'haru_v',
    displayName: '春日晴 Haru',
    roomId: 112299,
    title: '【新歌练习】日语流行与怀旧动漫曲目试唱',
    areaName: '虚拟唱见',
    online: 675,
    avatarUrl: '',
    startedAt: '36 分钟前开播',
    isFollowing: false,
    tags: ['练歌', '日语'],
  },
]

export default function LiveDirectoryPage() {
  const [filterTab, setFilterTab] = useState<'all' | 'following'>('all')
  const [keyword, setKeyword] = useState('')
  const [followedIds, setFollowedIds] = useState<number[]>(() =>
    DEMO_ROOMS.filter((r) => r.isFollowing).map((r) => r.id),
  )

  const roomsQuery = useQuery({
    queryKey: ['site', 'live-directory'],
    queryFn: async () => {
      try {
        const res = await studioGet<LiveRoomItem[]>('/api/live/directory')
        if (Array.isArray(res) && res.length > 0) {
          return res
        }
        return DEMO_ROOMS
      } catch {
        return DEMO_ROOMS
      }
    },
    staleTime: 30_000,
    retry: false,
  })

  const rooms = roomsQuery.data ?? DEMO_ROOMS

  const filteredRooms = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return rooms.filter((room) => {
      const following = followedIds.includes(room.id) || room.isFollowing
      if (filterTab === 'following' && !following) return false
      if (!q) return true
      return (
        room.displayName.toLowerCase().includes(q) ||
        room.userName.toLowerCase().includes(q) ||
        room.title.toLowerCase().includes(q) ||
        room.areaName.toLowerCase().includes(q) ||
        room.tags.some((t) => t.toLowerCase().includes(q))
      )
    })
  }, [rooms, filterTab, keyword, followedIds])

  const toggleFollow = (id: number) => {
    setFollowedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />

      <div className="max-w-6xl mx-auto w-full px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border/70 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-foreground">直播广场</h1>
              <StatusBadge
                tone="success"
                pulse
              >
                {rooms.length} 间正在直播
              </StatusBadge>
            </div>
            <p className="text-xs text-muted-foreground">
              浏览当前开播的主播房间，点击卡片直接访问主播公开主页（/@用户名）参与点播与互动。
            </p>
          </div>
          <Button
            variant="outline"
            disabled={roomsQuery.isFetching}
            onClick={() => void roomsQuery.refetch()}
          >
            <RefreshCw className={`size-3.5 ${roomsQuery.isFetching ? 'animate-spin' : ''}`} />
            刷新列表
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            value={filterTab}
            onValueChange={(val) => setFilterTab(val === 'following' ? 'following' : 'all')}
          >
            <TabsList>
              <TabsTrigger value="all">全部直播 ({rooms.length})</TabsTrigger>
              <TabsTrigger value="following">
                关注中 ({rooms.filter((r) => followedIds.includes(r.id)).length})
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索主播名称、标题、分区或标签..."
              className="pl-8"
            />
          </div>
        </div>

        {roomsQuery.isPending ? (
          <div className="py-16 flex-center">
            <Spin label="正在获取直播列表..." />
          </div>
        ) : filteredRooms.length === 0 ? (
          <SurfaceCard>
            <Empty
              icon={<Radio className="size-8" />}
              title="没有符合条件的直播间"
              description="尝试清除搜索关键词，或切换到全部直播查看当前开播的主播。"
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setKeyword('')
                    setFilterTab('all')
                  }}
                >
                  重置筛选
                </Button>
              }
            />
          </SurfaceCard>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRooms.map((room) => {
              const isFollowing = followedIds.includes(room.id)
              const profileUrl = `/@${encodeURIComponent(room.userName)}`
              return (
                <SurfaceCard
                  key={room.id}
                  padding="md"
                  interactive
                  className="flex flex-col justify-between gap-3"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="size-9 shrink-0">
                          {room.avatarUrl ? (
                            <AvatarImage
                              src={room.avatarUrl}
                              alt={room.displayName}
                            />
                          ) : null}
                          <AvatarFallback className="text-xs font-medium">
                            {room.displayName.slice(0, 2)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-foreground truncate">
                            {room.displayName}
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            @{room.userName} · 房间 {room.roomId}
                          </div>
                        </div>
                      </div>
                      <SimpleTooltip content={isFollowing ? '取消关注' : '加入关注列表'}>
                        <Button
                          variant={isFollowing ? 'secondary' : 'ghost'}
                          size="icon-sm"
                          aria-label={isFollowing ? '取消关注' : '加入关注列表'}
                          onClick={() => toggleFollow(room.id)}
                        >
                          <Heart
                            className={`size-3.5 ${isFollowing ? 'fill-rose-500 text-rose-500' : ''}`}
                          />
                        </Button>
                      </SimpleTooltip>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-medium text-foreground leading-snug line-clamp-2">
                        {room.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="secondary">{room.areaName}</Badge>
                        {room.tags.map((tag) => (
                          <Badge
                            key={tag}
                            variant="outline"
                          >
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex-between gap-2 pt-2.5 border-t border-border/60">
                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Users className="size-3" />
                        {room.online.toLocaleString()}
                      </span>
                      <span>·</span>
                      <span>{room.startedAt}</span>
                    </div>
                    <Button
                      variant="outline"
                      onClick={() => window.open(profileUrl, '_blank', 'noopener,noreferrer')}
                    >
                      访问主页
                      <ExternalLink className="size-3.5" />
                    </Button>
                  </div>
                </SurfaceCard>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
