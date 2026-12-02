import { useQuery } from '@tanstack/react-query'
import {
  Badge,
  Button,
  CopyButton,
  Empty,
  Progress,
  Spin,
  StatMetric,
  SurfaceCard,
} from '@vtsuru/ui'
import {
  BarChart3,
  Disc3,
  ExternalLink,
  Gift,
  Music,
  PlayCircle,
  Radio,
  Trophy,
  Tv,
  Users,
  Video,
} from 'lucide-react'

import {
  fetchBiliSpaceDynamics,
  fetchBiliSpaceVideos,
  fetchPublicCheckInRanking,
  fetchPublicPointGoods,
  fetchPublicQueueState,
  fetchPublicVideoCollects,
  fetchPublicVoteData,
  scheduleQueryOptions,
  songListQueryOptions,
  songRequestStateQueryOptions,
} from '../api/public-queries'
import { ScheduleWeekBoard } from '../components/ScheduleWeekBoard'
import { usePublicPage } from '../context/public-page-context'
import { BlockCard, ShowcaseItemCard } from './BlockCard'
import {
  arrProp,
  asRecord,
  type BlockRendererProps,
  boolProp,
  numProp,
  resolveBlockImage,
  strProp,
} from './types'

export function LiveStatusBlock({ node }: BlockRendererProps) {
  const { userInfo } = usePublicPage()
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '直播间状态')
  const isStreaming = userInfo.streamerInfo?.isStreaming === true
  const roomUrl = userInfo.biliRoomId ? `https://live.bilibili.com/${userInfo.biliRoomId}` : ''

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Radio className={`size-4 ${isStreaming ? 'text-primary' : 'text-muted-foreground'}`} />
          <span>{title}</span>
        </div>
      }
      headerExtra={
        <Badge variant={isStreaming ? 'default' : 'secondary'}>
          {isStreaming ? '正在直播' : '未开播'}
        </Badge>
      }
    >
      <div className="space-y-2">
        <div className="text-sm font-medium text-foreground">
          {userInfo.streamerInfo?.title || '暂无直播间标题'}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {userInfo.streamerInfo?.areaName && <span>分区：{userInfo.streamerInfo.areaName}</span>}
          {userInfo.biliRoomId && (
            <span className="tabular-nums">房间号：{userInfo.biliRoomId}</span>
          )}
        </div>
        {roomUrl && (
          <div className="pt-1">
            <a
              href={roomUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <span>前往 B站直播间</span>
              <ExternalLink className="size-3" />
            </a>
          </div>
        )}
      </div>
    </BlockCard>
  )
}

export function StreamScheduleBlock({ node }: BlockRendererProps) {
  const { userInfo, isDemoFallback } = usePublicPage()
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '本周直播日程')
  const query = useQuery(scheduleQueryOptions(userInfo.id, isDemoFallback))

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={<div className="text-sm font-semibold">{title}</div>}
    >
      {query.isLoading ? (
        <div className="flex-center py-6">
          <Spin label="加载日程表..." />
        </div>
      ) : (
        <ScheduleWeekBoard
          weeks={query.data ?? []}
          reserve={userInfo.liveReserve}
          streamerName={userInfo.streamerInfo?.name || userInfo.name}
          compact
          showIcsAction={boolProp(p, 'showIcsAction', false)}
        />
      )}
    </BlockCard>
  )
}

export function SongListBlock({ node }: BlockRendererProps) {
  const { userInfo, isDemoFallback, navigateTo } = usePublicPage()
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '精选歌单')
  const limit = Math.min(30, Math.max(1, numProp(p, 'limit', 8)))
  const songsQuery = useQuery(songListQueryOptions(userInfo.id, isDemoFallback))
  const reqQuery = useQuery(songRequestStateQueryOptions(userInfo.id, isDemoFallback))
  const prefix = reqQuery.data?.setting?.orderPrefix || '点歌'

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Music className="size-4 text-primary" />
          <span>{title}</span>
        </div>
      }
      headerExtra={
        <Button
          variant="ghost"
          size="xs"
          onClick={() => navigateTo('song-list')}
        >
          查看全部
        </Button>
      }
    >
      {songsQuery.isLoading ? (
        <div className="flex-center py-6">
          <Spin />
        </div>
      ) : (songsQuery.data ?? []).length === 0 ? (
        <Empty title="歌单暂未开放" />
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(songsQuery.data ?? []).slice(0, limit).map((song) => {
            const cmd = `${prefix} ${song.name}`
            return (
              <SurfaceCard
                key={song.id}
                variant="muted"
                padding="sm"
                interactive
                className="flex-between min-w-0 gap-2"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-foreground">{song.name}</div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    {song.author.join(' / ') || '未知原唱'}
                  </div>
                </div>
                <CopyButton
                  text={cmd}
                  iconOnly
                  variant="ghost"
                  tooltip={`复制点歌指令：${cmd}`}
                  toastMessage={`已复制：${cmd}`}
                />
              </SurfaceCard>
            )
          })}
        </div>
      )}
    </BlockCard>
  )
}

export function NowPlayingBlock({ node }: BlockRendererProps) {
  const { userInfo, isDemoFallback } = usePublicPage()
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '当前点歌队列')
  const query = useQuery(songRequestStateQueryOptions(userInfo.id, isDemoFallback))
  const songs = query.data?.songs ?? []
  const current = songs[0]

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Disc3 className="size-4 text-primary" />
          <span>{title}</span>
        </div>
      }
      headerExtra={
        <Badge
          variant="secondary"
          className="tabular-nums"
        >
          {songs.length} 首待唱
        </Badge>
      }
    >
      {query.isLoading ? (
        <Spin />
      ) : !current ? (
        <Empty title="当前暂无点歌曲目" />
      ) : (
        <div className="space-y-2">
          <div className="rounded-md border border-primary/40 bg-primary/8 p-3">
            <div className="text-[11px] font-medium text-primary">正在演唱 / 队首</div>
            <div className="mt-0.5 text-sm font-semibold text-foreground">{current.songName}</div>
            {current.requestBy && (
              <div className="text-xs text-muted-foreground">点歌人：{current.requestBy}</div>
            )}
          </div>
          {songs.slice(1, 5).map((item, idx) => (
            <div
              key={item.id}
              className="flex-between gap-2 text-xs text-muted-foreground"
            >
              <span className="truncate">
                #{idx + 2} {item.songName}
              </span>
              {item.requestBy && <span className="shrink-0">{item.requestBy}</span>}
            </div>
          ))}
        </div>
      )}
    </BlockCard>
  )
}

export function CheckInRankingBlock({ node }: BlockRendererProps) {
  const { userInfo, isDemoFallback, navigateTo } = usePublicPage()
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '签到排行')
  const limit = Math.min(20, Math.max(3, numProp(p, 'limit', 5)))
  const query = useQuery({
    queryKey: ['public-page', 'block-checkin', userInfo.id, limit, isDemoFallback],
    queryFn: ({ signal }) =>
      fetchPublicCheckInRanking(userInfo.id, isDemoFallback, { count: limit }, signal),
  })

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Trophy className="size-4 text-primary" />
          <span>{title}</span>
        </div>
      }
      headerExtra={
        <Button
          variant="ghost"
          size="xs"
          onClick={() => navigateTo('check-in')}
        >
          完整榜单
        </Button>
      }
    >
      {query.isLoading ? (
        <Spin />
      ) : (query.data ?? []).length === 0 ? (
        <Empty title="暂无签到记录" />
      ) : (
        <div className="space-y-1.5">
          {(query.data ?? []).slice(0, limit).map((item, idx) => (
            <div
              key={`${item.name}-${idx}`}
              className="flex-between gap-2 rounded-md border border-border/70 bg-muted/40 px-3 py-1.5 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Badge
                  variant={idx < 3 ? 'default' : 'secondary'}
                  className="tabular-nums"
                >
                  #{idx + 1}
                </Badge>
                <span className="truncate font-medium text-foreground">{item.name}</span>
              </div>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                连签 {item.consecutiveDays} 天 · {item.points} 分
              </span>
            </div>
          ))}
        </div>
      )}
    </BlockCard>
  )
}

export function FeaturedGoodsBlock({ node }: BlockRendererProps) {
  const { userInfo, isDemoFallback, navigateTo } = usePublicPage()
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '推荐积分商品')
  const limit = Math.min(12, Math.max(1, numProp(p, 'limit', 4)))
  const query = useQuery({
    queryKey: ['public-page', 'block-goods', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicPointGoods(userInfo.id, isDemoFallback, signal),
  })

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Gift className="size-4 text-primary" />
          <span>{title}</span>
        </div>
      }
      headerExtra={
        <Button
          variant="ghost"
          size="xs"
          onClick={() => navigateTo('goods')}
        >
          全部商品
        </Button>
      }
    >
      {query.isLoading ? (
        <Spin />
      ) : (query.data ?? []).length === 0 ? (
        <Empty title="暂无上架商品" />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(query.data ?? []).slice(0, limit).map((item) => (
            <ShowcaseItemCard
              key={item.id}
              title={item.name}
              description={item.description}
              coverUrl={item.coverUrl}
              badge={`${item.price} 积分`}
              meta={item.canPurchase ? '可兑换' : (item.cannotPurchaseReason ?? '暂不可兑')}
              onClick={() => navigateTo('goods')}
            />
          ))}
        </div>
      )}
    </BlockCard>
  )
}

export function VideoCollectBlock({ node }: BlockRendererProps) {
  const { userInfo, isDemoFallback, navigateTo } = usePublicPage()
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '进行中的视频征集')
  const query = useQuery({
    queryKey: ['public-page', 'block-video-collect', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicVideoCollects(userInfo.id, isDemoFallback, signal),
  })

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Video className="size-4 text-primary" />
          <span>{title}</span>
        </div>
      }
      headerExtra={
        <Button
          variant="ghost"
          size="xs"
          onClick={() => navigateTo('video-collect')}
        >
          查看详情
        </Button>
      }
    >
      {query.isLoading ? (
        <Spin />
      ) : (query.data ?? []).length === 0 ? (
        <Empty title="当前没有进行中的征集活动" />
      ) : (
        <div className="space-y-2.5">
          {(query.data ?? []).map((item) => (
            <div
              key={item.id}
              className="rounded-md border border-border bg-muted/40 p-3"
            >
              <div className="flex-between gap-2">
                <span className="text-xs font-semibold text-foreground">{item.name}</span>
                <Badge
                  variant="secondary"
                  className="tabular-nums"
                >
                  已收 {item.videoCount}/{item.maxVideoCount}
                </Badge>
              </div>
              {item.description && (
                <p className="m-0 mt-1 line-clamp-2 text-xs text-muted-foreground">
                  {item.description}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </BlockCard>
  )
}

export function BiliInfoBlock({ node }: BlockRendererProps) {
  const { userInfo, biliInfo } = usePublicPage()
  const p = asRecord(node.props)
  const title = strProp(p, 'title', 'B站频道概览')
  const stats = [
    { label: '粉丝数', value: biliInfo?.fans ?? biliInfo?.follower ?? userInfo.followers ?? 0 },
    { label: '投稿数', value: biliInfo?.archive_count ?? biliInfo?.video ?? 0 },
    { label: '获赞数', value: biliInfo?.likes ?? biliInfo?.like_num ?? 0 },
  ]

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Tv className="size-4 text-primary" />
          <span>{title}</span>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {stats.map((s) => (
          <StatMetric
            key={s.label}
            label={s.label}
            value={
              s.value >= 10000 ? `${(s.value / 10000).toFixed(1)}万` : s.value.toLocaleString()
            }
          />
        ))}
      </div>
    </BlockCard>
  )
}

export function BiliVideosBlock({ node }: BlockRendererProps) {
  const { userInfo, isDemoFallback } = usePublicPage()
  const p = asRecord(node.props)
  const title = strProp(p, 'title', 'B站最新投稿')
  const limit = Math.min(12, Math.max(1, numProp(p, 'limit', 4)))
  const query = useQuery({
    queryKey: ['public-page', 'block-bili-videos', userInfo.biliId ?? 0, isDemoFallback],
    queryFn: ({ signal }) => fetchBiliSpaceVideos(userInfo.biliId ?? 0, isDemoFallback, signal),
  })

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <PlayCircle className="size-4 text-primary" />
          <span>{title}</span>
        </div>
      }
    >
      {query.isLoading ? (
        <Spin />
      ) : (query.data ?? []).length === 0 ? (
        <Empty title="暂无投稿视频" />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(query.data ?? []).slice(0, limit).map((v) => (
            <ShowcaseItemCard
              key={v.bvid}
              title={v.title}
              description={v.description}
              coverUrl={v.pic}
              badge={v.length}
              meta={`${v.play.toLocaleString()} 播放`}
              href={`https://www.bilibili.com/video/${v.bvid}`}
            />
          ))}
        </div>
      )}
    </BlockCard>
  )
}

export function VideoListBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '推荐视频列表')
  const items =
    arrProp<Record<string, unknown>>(p, 'items').length > 0
      ? arrProp<Record<string, unknown>>(p, 'items')
      : arrProp<Record<string, unknown>>(p, 'videos')

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={<div className="text-sm font-semibold">{title}</div>}
    >
      {items.length === 0 ? (
        <Empty title="暂未添加推荐视频" />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {items.map((item, idx) => {
            const bvid = strProp(item, 'bvid')
            const href =
              strProp(item, 'url') || (bvid ? `https://www.bilibili.com/video/${bvid}` : '')
            return (
              <ShowcaseItemCard
                key={bvid || idx}
                title={strProp(item, 'title') || bvid || `视频 ${idx + 1}`}
                description={strProp(item, 'description')}
                coverUrl={resolveBlockImage(item.cover ?? item.pic)}
                href={href}
              />
            )
          })}
        </div>
      )}
    </BlockCard>
  )
}

export function DanmakuVoteBlock({ node }: BlockRendererProps) {
  const { userInfo, isDemoFallback } = usePublicPage()
  const p = asRecord(node.props)
  const fallbackTitle = strProp(p, 'title', '弹幕实时投票')
  const query = useQuery({
    queryKey: ['public-page', 'block-vote', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicVoteData(userInfo.id, isDemoFallback, signal),
  })

  const vote = query.data

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <BarChart3 className="size-4 text-primary" />
          <span>{vote?.title || fallbackTitle}</span>
        </div>
      }
      headerExtra={
        vote ? (
          <Badge
            variant={vote.active ? 'default' : 'secondary'}
            className="tabular-nums"
          >
            共 {vote.totalVotes} 票
          </Badge>
        ) : undefined
      }
    >
      {query.isLoading ? (
        <Spin />
      ) : !vote || vote.options.length === 0 ? (
        <Empty title="当前暂无进行中的投票" />
      ) : (
        <div className="space-y-2.5">
          {vote.options.map((opt) => {
            const pct = vote.totalVotes > 0 ? Math.round((opt.count / vote.totalVotes) * 100) : 0
            return (
              <div
                key={opt.id}
                className="space-y-1"
              >
                <div className="flex-between text-xs">
                  <span className="truncate font-medium text-foreground">{opt.label}</span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">
                    {opt.count} 票 ({pct}%)
                  </span>
                </div>
                <Progress value={pct} />
              </div>
            )
          })}
        </div>
      )}
    </BlockCard>
  )
}

export function QueueStatusBlock({ node }: BlockRendererProps) {
  const { userInfo, isDemoFallback, navigateTo } = usePublicPage()
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '实时排队状态')
  const query = useQuery({
    queryKey: ['public-page', 'block-queue', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicQueueState(userInfo.id, isDemoFallback, signal),
  })

  const state = query.data

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Users className="size-4 text-primary" />
          <span>{state?.title || title}</span>
        </div>
      }
      headerExtra={
        <Button
          variant="ghost"
          size="xs"
          onClick={() => navigateTo('queue')}
        >
          排队详情
        </Button>
      }
    >
      {query.isLoading ? (
        <Spin />
      ) : !state || state.items.length === 0 ? (
        <Empty title={state?.isOpen ? '队列空闲，可随时加入' : '当前未开启排队'} />
      ) : (
        <div className="space-y-1.5">
          {state.items.slice(0, 5).map((item, idx) => (
            <div
              key={item.id}
              className="flex-between rounded-md border border-border/70 bg-muted/40 px-3 py-1.5 text-xs"
            >
              <span className="truncate font-medium text-foreground">
                #{idx + 1} {item.name}
              </span>
              <Badge variant={idx === 0 ? 'default' : 'secondary'}>
                {item.note || (idx === 0 ? '进行中' : '等待中')}
              </Badge>
            </div>
          ))}
        </div>
      )}
    </BlockCard>
  )
}

export function BiliDynamicsBlock({ node }: BlockRendererProps) {
  const { userInfo, isDemoFallback } = usePublicPage()
  const p = asRecord(node.props)
  const title = strProp(p, 'title', 'B站最新动态')
  const limit = Math.min(10, Math.max(1, numProp(p, 'limit', 3)))
  const query = useQuery({
    queryKey: ['public-page', 'block-bili-dynamics', userInfo.biliId ?? 0, isDemoFallback],
    queryFn: ({ signal }) => fetchBiliSpaceDynamics(userInfo.biliId ?? 0, isDemoFallback, signal),
  })

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={<div className="text-sm font-semibold">{title}</div>}
    >
      {query.isLoading ? (
        <Spin />
      ) : (query.data ?? []).length === 0 ? (
        <Empty title="暂无动态更新" />
      ) : (
        <div className="space-y-2.5">
          {(query.data ?? []).slice(0, limit).map((dyn) => (
            <a
              key={dyn.id}
              href={dyn.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-md border border-border bg-muted/40 p-3 no-underline transition-colors hover:border-primary/50"
            >
              <p className="m-0 whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground">
                {dyn.text}
              </p>
              <div className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
                <span>赞 {dyn.likes}</span>
                <span>评 {dyn.comments}</span>
              </div>
            </a>
          ))}
        </div>
      )}
    </BlockCard>
  )
}
