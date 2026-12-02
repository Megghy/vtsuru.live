import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  CopyButton,
  StatMetric,
  SurfaceCard,
} from '@vtsuru/ui'
import {
  ArrowUpRight,
  Calendar,
  ExternalLink,
  FileText,
  Gift,
  Link2,
  Megaphone,
  MessageCircleQuestion,
  MessagesSquare,
  Music,
  PlayCircle,
  Radio,
  Sparkles,
  Terminal,
  Trophy,
  Tv,
  Users,
  Video,
} from 'lucide-react'
import type { ReactNode } from 'react'

import { userIndexQueryOptions } from '../api/public-queries'
import { ShowcaseItemCard } from '../blocks/BlockCard'
import { safeExternalHref } from '../blocks/types'
import { type PublicNavItem, usePublicPage } from '../context/public-page-context'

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

function formatCompactCount(val: number): string {
  if (val >= 10000) return `${(val / 10000).toFixed(1)} 万`
  return val.toLocaleString()
}

interface ResolvedLinkItem {
  key: string
  label: string
  href: string
}

export function HomeStageTemplates() {
  const { userInfo, biliInfo, templateId, navItems, navigateTo, isDemoFallback } = usePublicPage()
  const indexQuery = useQuery(userIndexQueryOptions(userInfo.name, isDemoFallback))
  const indexData = indexQuery.data

  const displayName = userInfo.streamerInfo?.name || biliInfo?.name || userInfo.name
  const avatarUrl = userInfo.streamerInfo?.faceUrl || userInfo.faceUrl || biliInfo?.face || ''
  const bio = biliInfo?.sign || userInfo.description || '欢迎来到公开展示主页。'
  const isStreaming = userInfo.streamerInfo?.isStreaming === true
  const liveTitle = userInfo.streamerInfo?.title || ''
  const areaName = userInfo.streamerInfo?.areaName || ''
  const liveRoomUrl = userInfo.biliRoomId ? `https://live.bilibili.com/${userInfo.biliRoomId}` : ''
  const shareUrl = typeof window !== 'undefined' ? window.location.href : ''

  const fans = biliInfo?.fans ?? biliInfo?.follower ?? userInfo.followers ?? 0
  const videosCount = biliInfo?.archive_count ?? biliInfo?.video ?? 0
  const likesCount = biliInfo?.likes ?? biliInfo?.like_num ?? 0
  const onlineCount = userInfo.streamerInfo?.online ?? 0

  const featureNav = navItems.filter((item) => item.key !== 'home')
  const navigateFeature = (item: PublicNavItem) => {
    navigateTo(item.key.startsWith('page:') ? item.key.slice(5) : item.key)
  }

  const orderedLinks: ResolvedLinkItem[] = []
  const rawLinks = indexData?.links ?? {}
  const keys =
    indexData?.linkOrder && indexData.linkOrder.length > 0
      ? [
          ...indexData.linkOrder,
          ...Object.keys(rawLinks).filter((k) => !indexData.linkOrder?.includes(k)),
        ]
      : Object.keys(rawLinks)
  for (const key of keys) {
    const safe = safeExternalHref(rawLinks[key])
    if (safe) {
      orderedLinks.push({
        key,
        label: LINK_LABELS[key.toLowerCase()] ?? key,
        href: safe,
      })
    }
  }

  const videos = indexData?.videos ?? []
  const notification = indexData?.notification?.trim() ?? ''

  const metricItems = [
    { label: '频道粉丝', value: formatCompactCount(fans), icon: <Users className="size-3.5" /> },
    {
      label: '投稿作品',
      value: formatCompactCount(videosCount),
      icon: <Tv className="size-3.5" />,
    },
    {
      label: '累计获赞',
      value: formatCompactCount(likesCount),
      icon: <Sparkles className="size-3.5" />,
    },
    ...(isStreaming && onlineCount > 0
      ? [
          {
            label: '当前人气',
            value: formatCompactCount(onlineCount),
            icon: <Radio className="size-3.5 text-primary" />,
          },
        ]
      : []),
  ]

  const noticeBlock = notification ? (
    <Alert>
      <Megaphone className="size-4" />
      <AlertTitle>频道公告</AlertTitle>
      <AlertDescription>{notification}</AlertDescription>
    </Alert>
  ) : null

  const linksSection =
    orderedLinks.length > 0 ? (
      <SurfaceCard className="space-y-3">
        <div className="flex-between gap-2">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <Link2 className="size-4 text-primary" />
            <span>相关链接</span>
          </div>
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {orderedLinks.length} 项
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {orderedLinks.map((item) => (
            <a
              key={item.key}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-between min-w-0 gap-2 rounded-[var(--radius)] border border-border bg-muted/40 px-3 py-2 text-xs font-medium text-foreground no-underline transition-colors hover:border-primary/50 hover:bg-muted"
            >
              <span className="truncate">{item.label}</span>
              <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
            </a>
          ))}
        </div>
      </SurfaceCard>
    ) : null

  const videosSection =
    videos.length > 0 ? (
      <SurfaceCard className="space-y-3">
        <div className="flex-between gap-2">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <PlayCircle className="size-4 text-primary" />
            <span>精选视频</span>
          </div>
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {videos.length} 个作品
          </span>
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
    ) : null

  const featureGrid = (
    <SurfaceCard className="space-y-3">
      <div className="flex-between gap-2">
        <span className="text-sm font-semibold text-foreground">频道功能入口</span>
        <span className="text-[11px] text-muted-foreground tabular-nums">
          {featureNav.length} 项
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {featureNav.map((item) => (
          <Button
            key={item.key}
            variant="outline"
            onClick={() => navigateFeature(item)}
            className="h-auto w-full min-w-0 justify-between gap-2 px-3 py-2.5 text-left"
          >
            <span className="flex min-w-0 items-center gap-2">
              {renderFeatureIcon(item.iconName)}
              <span className="truncate">{item.label}</span>
            </span>
            <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" />
          </Button>
        ))}
      </div>
    </SurfaceCard>
  )

  const liveActions = (
    <div className="flex flex-wrap items-center gap-2">
      {liveRoomUrl && (
        <a
          href={liveRoomUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground no-underline transition-opacity hover:opacity-90"
        >
          <Radio className="size-3.5" />
          <span>{isStreaming ? '进入直播间' : '查看直播间'}</span>
          <ExternalLink className="size-3" />
        </a>
      )}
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

  // ==================== 1. BROADCAST HUD ====================
  if (templateId === 'broadcast-hud') {
    return (
      <div className="flex min-w-0 flex-col gap-4">
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
          <SurfaceCard
            className="flex min-w-0 flex-col justify-between gap-4 lg:col-span-5"
            padding="lg"
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2 font-mono text-[11px] text-muted-foreground">
                <span>SIGNAL // @{userInfo.name}</span>
                <Badge variant={isStreaming ? 'default' : 'secondary'}>
                  {isStreaming ? 'ON AIR' : 'STANDBY'}
                </Badge>
              </div>
              <div className="flex min-w-0 items-center gap-3.5">
                <Avatar className="size-16 shrink-0 border border-primary/50">
                  {avatarUrl && (
                    <AvatarImage
                      src={avatarUrl}
                      alt={displayName}
                    />
                  )}
                  <AvatarFallback className="text-lg font-bold">
                    {displayName.slice(0, 1).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1 space-y-1">
                  <h1 className="m-0 truncate text-xl font-bold text-foreground">{displayName}</h1>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {areaName && <Badge variant="outline">{areaName}</Badge>}
                    {userInfo.biliRoomId && (
                      <span className="font-mono tabular-nums">RM:{userInfo.biliRoomId}</span>
                    )}
                  </div>
                </div>
              </div>
              {liveTitle && (
                <div className="rounded-[var(--radius)] border border-primary/30 bg-primary/8 px-3 py-2 text-xs text-foreground">
                  <span className="font-mono text-[10px] text-primary">NOW STREAMING // </span>
                  <span>{liveTitle}</span>
                </div>
              )}
              <p className="m-0 text-xs leading-relaxed text-muted-foreground">{bio}</p>
            </div>
            {liveActions}
          </SurfaceCard>

          <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {metricItems.map((m) => (
                <StatMetric
                  key={m.label}
                  label={m.label}
                  value={m.value}
                  icon={m.icon}
                />
              ))}
            </div>
            {noticeBlock}
            {featureGrid}
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
          {linksSection}
          {videosSection}
        </div>
      </div>
    )
  }

  // ==================== 2. EDITORIAL ZINE ====================
  if (templateId === 'editorial-zine') {
    return (
      <div className="flex min-w-0 flex-col gap-5">
        <SurfaceCard
          padding="lg"
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2 text-[11px] tracking-widest text-muted-foreground uppercase">
            <span>ISSUE // @{userInfo.name}</span>
            <span>{areaName || 'CREATOR ARCHIVE'}</span>
          </div>
          <div className="grid min-w-0 grid-cols-1 items-center gap-5 md:grid-cols-12">
            <div className="min-w-0 space-y-3 md:col-span-8">
              <h1 className="m-0 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {displayName}
              </h1>
              {liveTitle && <p className="m-0 text-sm font-medium text-primary">{liveTitle}</p>}
              <p className="m-0 text-xs leading-relaxed text-muted-foreground">{bio}</p>
              {liveActions}
            </div>
            <div className="flex justify-start md:col-span-4 md:justify-end">
              <Avatar className="size-24 border border-border">
                {avatarUrl && (
                  <AvatarImage
                    src={avatarUrl}
                    alt={displayName}
                  />
                )}
                <AvatarFallback className="text-2xl font-bold">
                  {displayName.slice(0, 1).toUpperCase()}
                </AvatarFallback>
              </Avatar>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 border-t border-border pt-4 sm:grid-cols-4">
            {metricItems.map((m) => (
              <StatMetric
                key={m.label}
                label={m.label}
                value={m.value}
                icon={m.icon}
              />
            ))}
          </div>
        </SurfaceCard>
        {noticeBlock}
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-5">{featureGrid}</div>
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
            {videosSection}
            {linksSection}
          </div>
        </div>
      </div>
    )
  }

  // ==================== 3. LIQUID PRISM ====================
  if (templateId === 'liquid-prism') {
    return (
      <div className="flex min-w-0 flex-col gap-5">
        <SurfaceCard
          padding="lg"
          className="flex flex-col items-center gap-4 text-center"
        >
          <Avatar className="size-20 border-2 border-primary/40 shadow-sm">
            {avatarUrl && (
              <AvatarImage
                src={avatarUrl}
                alt={displayName}
              />
            )}
            <AvatarFallback className="text-xl font-bold">
              {displayName.slice(0, 1).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="max-w-xl space-y-1.5">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <h1 className="m-0 text-2xl font-bold text-foreground">{displayName}</h1>
              {isStreaming && (
                <Badge
                  variant="default"
                  className="gap-1"
                >
                  <Radio className="size-3" />
                  <span>直播中</span>
                </Badge>
              )}
            </div>
            {liveTitle && <div className="text-xs font-medium text-primary">{liveTitle}</div>}
            <p className="m-0 text-xs leading-relaxed text-muted-foreground">{bio}</p>
          </div>
          {liveActions}
          <div className="grid w-full grid-cols-2 gap-2.5 pt-2 sm:grid-cols-4">
            {metricItems.map((m) => (
              <StatMetric
                key={m.label}
                label={m.label}
                value={m.value}
                icon={m.icon}
              />
            ))}
          </div>
        </SurfaceCard>
        {noticeBlock}
        {featureGrid}
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
          {linksSection}
          {videosSection}
        </div>
      </div>
    )
  }

  // ==================== 4. ACID DESKTOP 2000 ====================
  if (templateId === 'acid-desktop') {
    return (
      <div className="flex min-w-0 flex-col gap-4">
        <SurfaceCard
          padding="none"
          className="overflow-hidden"
        >
          <div className="flex-between border-b border-border bg-primary/15 px-3 py-1.5 font-mono text-[11px] font-semibold text-foreground">
            <span className="flex items-center gap-1.5">
              <Terminal className="size-3.5 text-primary" />
              <span>PROFILE.EXE — @{userInfo.name}</span>
            </span>
            <span>{isStreaming ? '[ON_AIR]' : '[IDLE]'}</span>
          </div>
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
            <Avatar className="size-16 shrink-0 border-2 border-primary">
              {avatarUrl && (
                <AvatarImage
                  src={avatarUrl}
                  alt={displayName}
                />
              )}
              <AvatarFallback className="font-mono text-lg font-bold">
                {displayName.slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 space-y-1.5">
              <h1 className="m-0 truncate text-xl font-bold text-foreground">{displayName}</h1>
              {liveTitle && <div className="font-mono text-xs text-primary">&gt; {liveTitle}</div>}
              <p className="m-0 text-xs leading-relaxed text-muted-foreground">{bio}</p>
            </div>
            <div className="shrink-0">{liveActions}</div>
          </div>
        </SurfaceCard>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {metricItems.map((m) => (
            <StatMetric
              key={m.label}
              label={m.label}
              value={m.value}
              icon={m.icon}
            />
          ))}
        </div>
        {noticeBlock}
        {featureGrid}
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
          {linksSection}
          {videosSection}
        </div>
      </div>
    )
  }

  // ==================== 5. RAW BRUTALIST ====================
  if (templateId === 'raw-brutalist') {
    return (
      <div className="flex min-w-0 flex-col gap-4">
        <SurfaceCard
          padding="lg"
          className="space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <Avatar className="size-16 shrink-0 border-2 border-foreground">
                {avatarUrl && (
                  <AvatarImage
                    src={avatarUrl}
                    alt={displayName}
                  />
                )}
                <AvatarFallback className="text-lg font-extrabold">
                  {displayName.slice(0, 1).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 space-y-1">
                <div className="font-mono text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
                  @{userInfo.name} {areaName ? `// ${areaName}` : ''}
                </div>
                <h1 className="m-0 truncate text-2xl font-extrabold text-foreground sm:text-3xl">
                  {displayName}
                </h1>
              </div>
            </div>
            <Badge variant={isStreaming ? 'default' : 'outline'}>
              {isStreaming ? 'LIVE NOW' : 'OFFLINE'}
            </Badge>
          </div>
          {liveTitle && (
            <div className="border-l-4 border-primary bg-muted/50 px-3 py-2 text-xs font-semibold text-foreground">
              {liveTitle}
            </div>
          )}
          <p className="m-0 text-xs leading-relaxed text-muted-foreground">{bio}</p>
          {liveActions}
        </SurfaceCard>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {metricItems.map((m) => (
            <StatMetric
              key={m.label}
              label={m.label}
              value={m.value}
              icon={m.icon}
            />
          ))}
        </div>
        {noticeBlock}
        {featureGrid}
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
          {linksSection}
          {videosSection}
        </div>
      </div>
    )
  }

  // ==================== 6. KINETIC STAGE ====================
  if (templateId === 'kinetic-stage') {
    return (
      <div className="flex min-w-0 flex-col gap-5">
        <SurfaceCard
          padding="lg"
          className="space-y-5"
        >
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div className="flex min-w-0 items-center gap-4">
              <Avatar className="size-18 shrink-0 border-2 border-primary/40">
                {avatarUrl && (
                  <AvatarImage
                    src={avatarUrl}
                    alt={displayName}
                  />
                )}
                <AvatarFallback className="text-xl font-bold">
                  {displayName.slice(0, 1).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">@{userInfo.name}</Badge>
                  {isStreaming && (
                    <Badge
                      variant="default"
                      className="gap-1"
                    >
                      <Radio className="size-3" />
                      <span>ON STAGE</span>
                    </Badge>
                  )}
                </div>
                <h1 className="m-0 truncate text-2xl font-bold text-foreground sm:text-3xl">
                  {displayName}
                </h1>
                {liveTitle && <div className="truncate text-xs text-primary">{liveTitle}</div>}
              </div>
            </div>
            {liveActions}
          </div>
          <p className="m-0 max-w-2xl text-xs leading-relaxed text-muted-foreground">{bio}</p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {metricItems.map((m) => (
              <StatMetric
                key={m.label}
                label={m.label}
                value={m.value}
                icon={m.icon}
              />
            ))}
          </div>
        </SurfaceCard>
        {noticeBlock}
        {featureGrid}
        {videosSection}
        {linksSection}
      </div>
    )
  }

  // ==================== 7. DEFAULT STAGE ====================
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SurfaceCard
        padding="lg"
        className="space-y-4"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <Avatar className="size-16 shrink-0 border border-border">
              {avatarUrl && (
                <AvatarImage
                  src={avatarUrl}
                  alt={displayName}
                />
              )}
              <AvatarFallback className="text-lg font-semibold">
                {displayName.slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="m-0 truncate text-lg font-bold text-foreground sm:text-xl">
                  {displayName}
                </h1>
                {isStreaming && (
                  <Badge
                    variant="default"
                    className="gap-1"
                  >
                    <Radio className="size-3" />
                    <span>正在直播</span>
                  </Badge>
                )}
                {areaName && <Badge variant="secondary">{areaName}</Badge>}
              </div>
              <div className="text-xs text-muted-foreground">@{userInfo.name}</div>
              {liveTitle && <div className="text-xs font-medium text-primary">{liveTitle}</div>}
            </div>
          </div>
          {liveActions}
        </div>
        <p className="m-0 text-xs leading-relaxed text-muted-foreground">{bio}</p>
      </SurfaceCard>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {metricItems.map((m) => (
          <StatMetric
            key={m.label}
            label={m.label}
            value={m.value}
            icon={m.icon}
          />
        ))}
      </div>

      {noticeBlock}
      {featureGrid}

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        {linksSection}
        {videosSection}
      </div>
    </div>
  )
}
