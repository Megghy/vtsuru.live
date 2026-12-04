import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  CopyButton,
  SurfaceCard,
  toast,
} from '@vtsuru/ui'
import {
  ArrowUpRight,
  Calendar,
  ExternalLink,
  FileText,
  Gift,
  Heart,
  Link2,
  Megaphone,
  MessageCircleQuestion,
  MessagesSquare,
  Music,
  Play,
  PlayCircle,
  Radio,
  Sparkles,
  Square,
  Trophy,
  Users,
  Video,
  Volume2,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'

import { toggleFollowStreamer } from '../api/public-mutations'
import type { PublicIndexVideo, PublicLiveReserve, PublicVoiceSample } from '../api/types'
import { ShowcaseItemCard } from '../blocks/BlockCard'
import { safeExternalHref } from '../blocks/types'
import { type PublicNavItem } from '../context/public-page-context'
import { useViewerAuth } from '../context/viewer-auth'

const FEATURE_DESCRIPTIONS: Record<string, string> = {
  'song-list': '曲目检索、点歌指令与排队进度',
  'question-box': '匿名或实名投递提问与公开回复',
  schedule: '本周直播排班与日历订阅',
  goods: '积分余额查询与限定周边兑换',
  'check-in': '每日签到打卡与连续签到排行',
  queue: '实时水友排队与自助入队',
  'video-collect': '二创与直播切片征集投稿',
  forum: '粉丝社区话题讨论与留言互动',
}

function renderFeatureIcon(iconName: string): ReactNode {
  switch (iconName) {
    case 'music':
      return <Music className="size-4 text-primary" />
    case 'message-circle-question':
      return <MessageCircleQuestion className="size-4 text-primary" />
    case 'calendar':
      return <Calendar className="size-4 text-primary" />
    case 'gift':
      return <Gift className="size-4 text-primary" />
    case 'trophy':
      return <Trophy className="size-4 text-primary" />
    case 'users':
      return <Users className="size-4 text-primary" />
    case 'video':
      return <Video className="size-4 text-primary" />
    case 'messages-square':
      return <MessagesSquare className="size-4 text-primary" />
    case 'file-text':
      return <FileText className="size-4 text-primary" />
    default:
      return <Sparkles className="size-4 text-primary" />
  }
}

export function formatCompactCount(val: number): string {
  if (val >= 10000) return `${(val / 10000).toFixed(1)} 万`
  return val.toLocaleString()
}

function formatReserveTime(ts: number): string {
  const date = new Date(ts < 1e12 ? ts * 1000 : ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getMonth() + 1}/${date.getDate()} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export interface ResolvedLinkItem {
  key: string
  label: string
  href: string
  host: string
}

const LINK_LABELS: Record<string, string> = {
  live: 'B站直播间',
  bilibili: 'B站个人空间',
  music: '网易云音乐',
  weibo: '微博主页',
  twitter: 'X / Twitter',
  youtube: 'YouTube',
  github: 'GitHub',
  qq: '粉丝群',
}

export function resolveOrderedLinks(
  rawLinks: Record<string, string> | undefined,
  linkOrder?: string[],
): ResolvedLinkItem[] {
  if (!rawLinks) return []
  const keys =
    linkOrder && linkOrder.length > 0
      ? [...linkOrder, ...Object.keys(rawLinks).filter((k) => !linkOrder.includes(k))]
      : Object.keys(rawLinks)
  const out: ResolvedLinkItem[] = []
  for (const key of keys) {
    const safe = safeExternalHref(rawLinks[key])
    if (!safe) continue
    let host = 'EXTERNAL'
    try {
      host = new URL(safe).hostname.replace(/^www\./, '')
    } catch {
      host = 'EXTERNAL'
    }
    out.push({
      key,
      label: LINK_LABELS[key.toLowerCase()] ?? key,
      href: safe,
      host,
    })
  }
  return out
}

export function HomeLiveActions({
  targetId,
  isFollowingInitial,
  isStreaming,
  biliSpaceUrl,
  liveRoomUrl,
  shareUrl,
  isDemoFallback,
}: {
  targetId: number
  isFollowingInitial?: boolean
  isStreaming: boolean
  biliSpaceUrl: string
  liveRoomUrl: string
  shareUrl: string
  isDemoFallback: boolean
}) {
  const { isSiteLoggedIn, openAuthDialog } = useViewerAuth()
  const queryClient = useQueryClient()
  const [optimisticFollowing, setOptimisticFollowing] = useState<boolean | null>(null)
  const isFollowing = optimisticFollowing ?? Boolean(isFollowingInitial)

  const followMutation = useMutation({
    mutationFn: (nextFollow: boolean) =>
      toggleFollowStreamer({ targetId, follow: nextFollow, isDemo: isDemoFallback }),
    onSuccess: (_data, nextFollow) => {
      setOptimisticFollowing(nextFollow)
      toast.success(nextFollow ? '已关注主播' : '已取消关注')
      if (!isDemoFallback) {
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'bootstrap'] })
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '操作失败')
    },
  })

  const handleFollow = () => {
    if (!isSiteLoggedIn) {
      openAuthDialog()
      return
    }
    followMutation.mutate(!isFollowing)
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {liveRoomUrl && (
        <a
          href={liveRoomUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius)] bg-primary px-3 text-xs font-medium text-primary-foreground no-underline transition-opacity hover:opacity-90"
        >
          <Radio className="size-3.5" />
          <span>{isStreaming ? '进入直播间' : '查看直播间'}</span>
          <ExternalLink className="size-3" />
        </a>
      )}
      {biliSpaceUrl && (
        <a
          href={biliSpaceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius)] border border-border bg-card px-3 text-xs font-medium text-foreground no-underline transition-colors hover:bg-muted"
        >
          <span>B站主页</span>
          <ExternalLink className="size-3 text-muted-foreground" />
        </a>
      )}
      <Button
        variant={isFollowing ? 'secondary' : 'default'}
        disabled={followMutation.isPending}
        onClick={handleFollow}
        className="gap-1.5"
      >
        <Heart className={`size-3.5 ${isFollowing ? 'fill-primary text-primary' : ''}`} />
        <span>{isFollowing ? '已关注' : '关注'}</span>
      </Button>
      {shareUrl && (
        <CopyButton
          text={shareUrl}
          label="复制主页链接"
          copiedLabel="已复制链接"
          toastMessage="已复制公开主页链接"
        />
      )}
    </div>
  )
}

export function HomeNoticeAndReserve({
  isStreaming,
  liveReserve,
  liveRoomUrl,
  notification,
}: {
  isStreaming: boolean
  liveReserve?: PublicLiveReserve | null
  liveRoomUrl: string
  notification: string
}) {
  return (
    <>
      {!isStreaming && liveReserve && (
        <SurfaceCard
          padding="sm"
          className="flex flex-wrap items-center justify-between gap-2 border-l-3 border-l-primary bg-primary/8"
        >
          <div className="flex min-w-0 items-center gap-2 text-xs text-foreground">
            <Calendar className="size-4 shrink-0 text-primary" />
            <span className="font-medium">
              下次直播：{formatReserveTime(liveReserve.planStart)} · {liveReserve.title}
            </span>
          </div>
          {liveRoomUrl && (
            <a
              href={liveRoomUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary no-underline hover:underline"
            >
              <span>打开直播间</span>
              <ExternalLink className="size-3" />
            </a>
          )}
        </SurfaceCard>
      )}
      {notification && (
        <Alert>
          <Megaphone className="size-4" />
          <AlertTitle>频道公告</AlertTitle>
          <AlertDescription>{notification}</AlertDescription>
        </Alert>
      )}
    </>
  )
}

function playSynthSample(index: number, onEnded: () => void): () => void {
  if (typeof window === 'undefined' || !window.AudioContext) {
    const timer = window.setTimeout(onEnded, 900)
    return () => window.clearTimeout(timer)
  }
  const ctx = new window.AudioContext()
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  const notes = [523.25, 587.33, 659.25, 783.99]
  const freq = notes[index % notes.length] ?? 523.25
  osc.type = 'sine'
  osc.frequency.setValueAtTime(freq, ctx.currentTime)
  osc.frequency.exponentialRampToValueAtTime(freq * 1.18, ctx.currentTime + 0.35)
  gain.gain.setValueAtTime(0.08, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.65)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start()
  osc.stop(ctx.currentTime + 0.68)
  const timer = window.setTimeout(() => {
    void ctx.close().catch(() => {})
    onEnded()
  }, 700)
  return () => {
    window.clearTimeout(timer)
    try {
      osc.stop()
      void ctx.close()
    } catch {
      // ignore cleanup errors
    }
  }
}

export function HomeVoiceBoardCard({ voices }: { voices: PublicVoiceSample[] }) {
  const [playingId, setPlayingId] = useState<string | null>(null)
  const cleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    return () => {
      cleanupRef.current?.()
    }
  }, [])

  if (voices.length === 0) return null

  const togglePlay = (sample: PublicVoiceSample, idx: number) => {
    if (playingId === sample.id) {
      cleanupRef.current?.()
      cleanupRef.current = null
      setPlayingId(null)
      return
    }
    cleanupRef.current?.()
    cleanupRef.current = null

    if (sample.src) {
      const audio = new Audio(sample.src)
      audio.onended = () => setPlayingId((cur) => (cur === sample.id ? null : cur))
      audio.onerror = () => {
        setPlayingId(null)
        toast.error('语音片段加载失败')
      }
      setPlayingId(sample.id)
      cleanupRef.current = () => {
        audio.pause()
        audio.src = ''
      }
      void audio.play().catch(() => setPlayingId(null))
      return
    }

    setPlayingId(sample.id)
    cleanupRef.current = playSynthSample(idx, () => {
      setPlayingId((cur) => (cur === sample.id ? null : cur))
    })
  }

  return (
    <SurfaceCard className="space-y-3">
      <div className="flex-between gap-2">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <Volume2 className="size-4 text-primary" />
          <span>语音试听板</span>
        </div>
        <span className="text-[11px] text-muted-foreground tabular-nums">
          {voices.length} 条语音
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {voices.map((sample, idx) => {
          const active = playingId === sample.id
          return (
            <Button
              key={sample.id}
              variant={active ? 'default' : 'outline'}
              size="auto"
              onClick={() => togglePlay(sample, idx)}
              className="w-full min-w-0 justify-between gap-2 py-2 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium">{sample.label}</span>
                {sample.category && (
                  <span className="block truncate text-[10px] font-normal opacity-75">
                    {sample.category}
                  </span>
                )}
              </span>
              {active ? (
                <Square className="size-3 shrink-0 fill-current" />
              ) : (
                <Play className="size-3 shrink-0" />
              )}
            </Button>
          )
        })}
      </div>
    </SurfaceCard>
  )
}

export function HomeFeatureNavCard({
  featureNav,
  onNavigate,
}: {
  featureNav: PublicNavItem[]
  onNavigate: (item: PublicNavItem) => void
}) {
  if (featureNav.length === 0) return null

  return (
    <SurfaceCard className="space-y-3">
      <div className="flex-between gap-2">
        <span className="text-sm font-semibold text-foreground">频道功能入口</span>
        <span className="text-[11px] text-muted-foreground tabular-nums">
          {featureNav.length} 项
        </span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {featureNav.map((item) => {
          const desc = FEATURE_DESCRIPTIONS[item.key] ?? '访问自定义展示页面'
          return (
            <Button
              key={item.key}
              variant="outline"
              size="auto"
              onClick={() => onNavigate(item)}
              className="w-full min-w-0 items-start justify-between gap-2 py-2.5 text-left whitespace-normal"
            >
              <span className="flex min-w-0 items-start gap-2.5">
                <span className="mt-0.5 shrink-0">{renderFeatureIcon(item.iconName)}</span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold">{item.label}</span>
                  <span className="mt-0.5 line-clamp-1 text-[11px] font-normal text-muted-foreground">
                    {desc}
                  </span>
                </span>
              </span>
              <ArrowUpRight className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
            </Button>
          )
        })}
      </div>
    </SurfaceCard>
  )
}

export function HomeLinksCard({ links }: { links: ResolvedLinkItem[] }) {
  if (links.length === 0) return null
  return (
    <SurfaceCard className="space-y-3">
      <div className="flex-between gap-2">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <Link2 className="size-4 text-primary" />
          <span>找到我</span>
        </div>
        <Badge
          variant="secondary"
          className="font-mono text-[10px] tabular-nums"
        >
          LINKS / {String(links.length).padStart(2, '0')}
        </Badge>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {links.map((item) => (
          <a
            key={item.key}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-between min-w-0 gap-2 rounded-[var(--radius)] border border-border bg-muted/40 px-3 py-2 text-xs font-medium text-foreground no-underline transition-colors hover:border-primary/50 hover:bg-muted"
          >
            <div className="min-w-0">
              <div className="truncate">{item.label}</div>
              <div className="truncate text-[10px] text-muted-foreground">{item.host}</div>
            </div>
            <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
          </a>
        ))}
      </div>
    </SurfaceCard>
  )
}

export function HomeVideosCard({ videos }: { videos: PublicIndexVideo[] }) {
  if (videos.length === 0) return null
  return (
    <SurfaceCard className="space-y-3">
      <div className="flex-between gap-2">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <PlayCircle className="size-4 text-primary" />
          <span>精选片段</span>
        </div>
        <Badge
          variant="secondary"
          className="font-mono text-[10px] tabular-nums"
        >
          WATCH / {String(videos.length).padStart(2, '0')}
        </Badge>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {videos.map((v, idx) => (
          <ShowcaseItemCard
            key={v.bvid ?? idx}
            title={v.title || v.bvid || `视频 ${idx + 1}`}
            description={v.description}
            coverUrl={v.cover}
            badge={v.bvid}
            href={v.url || (v.bvid ? `https://www.bilibili.com/video/${v.bvid}` : null)}
          />
        ))}
      </div>
    </SurfaceCard>
  )
}
