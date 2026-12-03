import { useQuery } from '@tanstack/react-query'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  StatMetric,
  SurfaceCard,
} from '@vtsuru/ui'
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Radio,
  Sparkles,
  Terminal,
  Tv,
  Users,
} from 'lucide-react'
import { type CSSProperties, type PointerEvent as ReactPointerEvent, useRef, useState } from 'react'

import { userIndexQueryOptions } from '../api/public-queries'
import type { PublicUserIndexData } from '../api/types'
import { ShowcaseItemCard } from '../blocks/BlockCard'
import { type PublicNavItem, usePublicPage } from '../context/public-page-context'
import {
  formatCompactCount,
  HomeFeatureNavCard,
  HomeLinksCard,
  HomeLiveActions,
  HomeNoticeAndReserve,
  HomeVideosCard,
  HomeVoiceBoardCard,
  resolveOrderedLinks,
} from './HomeStageSections'

const CURRENT_YEAR = new Date().getFullYear()

export function HomeStageTemplates() {
  const {
    userInfo,
    biliInfo,
    templateId,
    navItems,
    navigateTo,
    isDemoFallback,
    classicIndexPreview,
  } = usePublicPage()
  const indexQuery = useQuery(userIndexQueryOptions(userInfo.name, isDemoFallback))
  const indexData: PublicUserIndexData | undefined = classicIndexPreview
    ? { ...indexQuery.data, ...classicIndexPreview }
    : indexQuery.data

  const [bannerFailed, setBannerFailed] = useState(false)
  const [pendantFailed, setPendantFailed] = useState(false)
  const [holoState, setHoloState] = useState({ rx: 0, ry: 0, mx: 50, my: 30 })
  const [collapsedWindows, setCollapsedWindows] = useState<Record<string, boolean>>({})
  const reelRef = useRef<HTMLDivElement | null>(null)

  const displayName = userInfo.streamerInfo?.name || biliInfo?.name || userInfo.name
  const avatarUrl = userInfo.streamerInfo?.faceUrl || userInfo.faceUrl || biliInfo?.face || ''
  const bannerUrl = bannerFailed
    ? ''
    : biliInfo?.top_photo || biliInfo?.top_photo_v2 || userInfo.streamerInfo?.coverUrl || ''
  const pendantUrl = pendantFailed
    ? ''
    : biliInfo?.pendant?.image_enhance_frame ||
      biliInfo?.pendant?.image_enhance ||
      biliInfo?.pendant?.image ||
      ''
  const bio = biliInfo?.sign || userInfo.description || '欢迎来到公开展示主页。'
  const isStreaming = userInfo.streamerInfo?.isStreaming === true
  const liveTitle = userInfo.streamerInfo?.title || ''
  const areaName = userInfo.streamerInfo?.areaName || userInfo.streamerInfo?.area || ''
  const biliUid = userInfo.streamerInfo?.uId || userInfo.biliId
  const biliLevel = biliInfo?.level_info?.current_level ?? biliInfo?.level
  const honorText =
    biliInfo?.Official?.title ||
    biliInfo?.official?.title ||
    biliInfo?.official_verify?.desc ||
    biliInfo?.nameplate?.name ||
    ''
  const biliSpaceUrl = userInfo.biliId ? `https://space.bilibili.com/${userInfo.biliId}` : ''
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

  const orderedLinks = resolveOrderedLinks(indexData?.links, indexData?.linkOrder)
  const videos = indexData?.videos ?? []
  const voices = indexData?.voices ?? []
  const ocTags = indexData?.ocTags ?? (areaName ? [areaName] : [])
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

  const liveActions = (
    <HomeLiveActions
      targetId={userInfo.id}
      isFollowingInitial={userInfo.isFollowing}
      isStreaming={isStreaming}
      biliSpaceUrl={biliSpaceUrl}
      liveRoomUrl={liveRoomUrl}
      shareUrl={shareUrl}
      isDemoFallback={isDemoFallback}
    />
  )

  const noticeBlock = (
    <HomeNoticeAndReserve
      isStreaming={isStreaming}
      liveReserve={userInfo.liveReserve}
      liveRoomUrl={liveRoomUrl}
      notification={notification}
    />
  )

  const featureGrid = (
    <HomeFeatureNavCard
      featureNav={featureNav}
      onNavigate={navigateFeature}
    />
  )

  const voiceBoard = <HomeVoiceBoardCard voices={voices} />
  const linksSection = <HomeLinksCard links={orderedLinks} />
  const videosSection = <HomeVideosCard videos={videos} />

  const ocTagsRow =
    ocTags.length > 0 ? (
      <div className="flex flex-wrap items-center gap-1.5">
        {ocTags.map((tag) => (
          <Badge
            key={tag}
            variant="secondary"
          >
            {tag}
          </Badge>
        ))}
      </div>
    ) : null

  const renderBannerMedia = (heightClass = 'h-40 sm:h-56 md:h-64') => (
    <div className={`relative w-full overflow-hidden ${heightClass}`}>
      {bannerUrl ? (
        <img
          src={bannerUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setBannerFailed(true)}
          className="h-full w-full object-cover object-center"
        />
      ) : (
        <div className="home-banner-fallback h-full w-full" />
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-background via-background/40 to-transparent" />
    </div>
  )

  const renderBreakoutAvatar = (sizeClass = 'size-24 sm:size-32') => (
    <div className={`relative shrink-0 ${sizeClass}`}>
      <Avatar className="h-full w-full border-4 border-background bg-background shadow-md">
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
      {pendantUrl && (
        <img
          src={pendantUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setPendantFailed(true)}
          className="pointer-events-none absolute top-1/2 left-1/2 z-10 h-[136%] w-[136%] -translate-x-1/2 -translate-y-1/2 object-contain"
        />
      )}
      {isStreaming && (
        <Badge
          variant="default"
          className="absolute -right-1 bottom-1 z-20 gap-1 rounded-full shadow-sm"
        >
          <span className="vtsuru-live-dot" />
          <span>LIVE</span>
        </Badge>
      )}
    </div>
  )

  // ==================== 1. BROADCAST HUD ====================
  if (templateId === 'broadcast-hud') {
    return (
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border border-primary/30 bg-card/80 px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-primary">[SYS.01 // BROADCAST_MONITOR]</span>
            <span>CH // @{userInfo.name}</span>
            {biliUid && <span className="tabular-nums">UID {biliUid}</span>}
          </div>
          <Badge variant={isStreaming ? 'default' : 'secondary'}>
            {isStreaming ? 'ON_AIR' : 'STANDBY'}
          </Badge>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
          <SurfaceCard
            className="flex min-w-0 flex-col justify-between gap-4 overflow-hidden lg:col-span-5"
            padding="none"
          >
            {renderBannerMedia('h-32 sm:h-40')}
            <div className="space-y-3 px-4 pb-4">
              <div className="flex min-w-0 items-end gap-3 -mt-10 relative z-10">
                <Avatar className="size-16 shrink-0 border-2 border-primary bg-background">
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
                <div className="min-w-0 flex-1 space-y-1 pb-0.5">
                  <h1 className="m-0 truncate text-xl font-bold text-foreground">{displayName}</h1>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {areaName && <Badge variant="outline">{areaName}</Badge>}
                    {biliLevel && <Badge variant="secondary">LV{biliLevel}</Badge>}
                  </div>
                </div>
              </div>
              {liveTitle && (
                <div className="rounded-[2px] border border-primary/30 bg-primary/8 px-3 py-2 text-xs text-foreground">
                  <span className="font-mono text-[10px] text-primary">NOW STREAMING // </span>
                  <span>{liveTitle}</span>
                </div>
              )}
              <p className="m-0 text-xs leading-relaxed text-muted-foreground">{bio}</p>
              {ocTagsRow}
              {liveActions}
            </div>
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
        {voiceBoard}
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
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2 font-mono text-[11px] tracking-widest text-muted-foreground uppercase">
            <span>ISSUE NO.01 — {CURRENT_YEAR}</span>
            <span>VTSURU SPECIAL // @{userInfo.name}</span>
            <span>{areaName || 'CREATOR ARCHIVE'}</span>
          </div>
          <div className="grid min-w-0 grid-cols-1 items-center gap-5 md:grid-cols-12">
            <div className="min-w-0 space-y-3 md:col-span-8">
              <div className="relative overflow-hidden border border-border">
                {renderBannerMedia('h-40 sm:h-52')}
                <Badge
                  variant={isStreaming ? 'default' : 'secondary'}
                  className="absolute top-3 left-3 z-10 rounded-none"
                >
                  {isStreaming ? 'ON AIR' : 'ARCHIVE'}
                </Badge>
              </div>
              <h1 className="m-0 text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
                {displayName}
              </h1>
              {liveTitle && <p className="m-0 text-sm font-medium text-primary">{liveTitle}</p>}
              <p className="m-0 text-xs leading-relaxed text-muted-foreground">{bio}</p>
              {ocTagsRow}
              {liveActions}
            </div>
            <div className="flex flex-col items-start gap-3 border-t border-border pt-4 md:col-span-4 md:items-end md:border-t-0 md:border-l md:pt-0 md:pl-5">
              <Avatar className="size-24 rounded-none border border-border">
                {avatarUrl && (
                  <AvatarImage
                    src={avatarUrl}
                    alt={displayName}
                  />
                )}
                <AvatarFallback className="rounded-none text-2xl font-bold">
                  {displayName.slice(0, 1).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="space-y-1 text-left text-xs text-muted-foreground md:text-right">
                {biliUid && <div className="font-mono tabular-nums">UID {biliUid}</div>}
                {honorText && <div className="font-medium text-primary">{honorText}</div>}
                {biliLevel && <div>LV{biliLevel} 认证创作者</div>}
              </div>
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
        {voiceBoard}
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
    const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'touch') return
      const rect = e.currentTarget.getBoundingClientRect()
      const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
      const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height))
      setHoloState({
        rx: Number(((0.5 - py) * 8).toFixed(2)),
        ry: Number(((px - 0.5) * 9).toFixed(2)),
        mx: Math.round(px * 100),
        my: Math.round(py * 100),
      })
    }

    const holoStyle: CSSProperties = {
      transform: `perspective(900px) rotateX(${holoState.rx}deg) rotateY(${holoState.ry}deg)`,
      transition: 'transform 160ms ease-out',
    }

    return (
      <div className="flex min-w-0 flex-col gap-5">
        <div
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoloState({ rx: 0, ry: 0, mx: 50, my: 30 })}
          style={holoStyle}
        >
          <SurfaceCard
            padding="none"
            className="overflow-hidden"
          >
            {renderBannerMedia('h-36 sm:h-48')}
            <div className="flex flex-col items-center gap-4 px-5 pb-6 text-center -mt-12 relative z-10">
              {renderBreakoutAvatar('size-24')}
              <div className="max-w-xl space-y-1.5">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <h1 className="m-0 text-2xl font-bold text-foreground">{displayName}</h1>
                  {areaName && <Badge variant="secondary">{areaName}</Badge>}
                </div>
                {liveTitle && <div className="text-xs font-medium text-primary">{liveTitle}</div>}
                <p className="m-0 text-xs leading-relaxed text-muted-foreground">{bio}</p>
              </div>
              {ocTagsRow}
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
            </div>
          </SurfaceCard>
        </div>
        {noticeBlock}
        {voiceBoard}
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
    const toggleCollapse = (key: string) =>
      setCollapsedWindows((prev) => ({ ...prev, [key]: !prev[key] }))

    return (
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-primary/60 bg-card px-3 py-1.5 font-mono text-[11px]">
          <span className="truncate font-semibold text-foreground">
            C:\VTSURU\USERS\{userInfo.name.toUpperCase()}
          </span>
          <span className="text-primary">
            {isStreaming ? '[STATUS: ON_AIR]' : '[STATUS: IDLE]'}
          </span>
        </div>

        <SurfaceCard
          padding="none"
          className="overflow-hidden"
        >
          <div className="flex-between border-b-2 border-primary/50 bg-primary/15 px-3 py-1.5 font-mono text-[11px] font-semibold text-foreground">
            <span className="flex items-center gap-1.5">
              <Terminal className="size-3.5 text-primary" />
              <span>PROFILE.EXE — @{userInfo.name}</span>
            </span>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={collapsedWindows.profile ? '展开窗口' : '折叠窗口'}
              onClick={() => toggleCollapse('profile')}
            >
              {collapsedWindows.profile ? (
                <Plus className="size-3" />
              ) : (
                <Minus className="size-3" />
              )}
            </Button>
          </div>
          {!collapsedWindows.profile && (
            <div className="space-y-4 p-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <Avatar className="size-16 shrink-0 rounded-none border-2 border-primary">
                  {avatarUrl && (
                    <AvatarImage
                      src={avatarUrl}
                      alt={displayName}
                    />
                  )}
                  <AvatarFallback className="rounded-none font-mono text-lg font-bold">
                    {displayName.slice(0, 1).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <h1 className="m-0 truncate text-xl font-bold text-foreground">{displayName}</h1>
                  {liveTitle && (
                    <div className="font-mono text-xs text-primary">&gt; {liveTitle}</div>
                  )}
                  <p className="m-0 text-xs leading-relaxed text-muted-foreground">{bio}</p>
                </div>
                <div className="shrink-0">{liveActions}</div>
              </div>
              {ocTagsRow}
            </div>
          )}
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
        {voiceBoard}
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
          padding="none"
          className="overflow-hidden"
        >
          {renderBannerMedia('h-36 sm:h-48')}
          <div className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3.5">
                <Avatar className="size-16 shrink-0 rounded-none border-2 border-foreground">
                  {avatarUrl && (
                    <AvatarImage
                      src={avatarUrl}
                      alt={displayName}
                    />
                  )}
                  <AvatarFallback className="rounded-none text-lg font-extrabold">
                    {displayName.slice(0, 1).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 space-y-1">
                  <div className="font-mono text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
                    VTSURU // POSTER_01 // @{userInfo.name}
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
            {ocTagsRow}
            {liveActions}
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
        {voiceBoard}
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
    const scrollReel = (dir: -1 | 1) => {
      const el = reelRef.current
      if (!el) return
      el.scrollBy({
        left: dir * Math.max(260, Math.floor(el.clientWidth * 0.7)),
        behavior: 'smooth',
      })
    }

    return (
      <div className="flex min-w-0 flex-col gap-5">
        <SurfaceCard
          padding="none"
          className="overflow-hidden"
        >
          {renderBannerMedia('h-44 sm:h-60')}
          <div className="space-y-5 px-5 pb-5 -mt-12 relative z-10">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
              <div className="flex min-w-0 items-end gap-4">
                {renderBreakoutAvatar('size-20 sm:size-28')}
                <div className="min-w-0 space-y-1 pb-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">@{userInfo.name}</Badge>
                    {areaName && <Badge variant="outline">{areaName}</Badge>}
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
            {ocTagsRow}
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
          </div>
        </SurfaceCard>
        {noticeBlock}
        {voiceBoard}
        {featureGrid}
        {videos.length > 0 && (
          <SurfaceCard className="space-y-3">
            <div className="flex-between gap-2">
              <span className="text-sm font-semibold text-foreground">舞台放映厅</span>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon-xs"
                  aria-label="向左滚动"
                  onClick={() => scrollReel(-1)}
                >
                  <ChevronLeft className="size-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="icon-xs"
                  aria-label="向右滚动"
                  onClick={() => scrollReel(1)}
                >
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
            <div
              ref={reelRef}
              className="no-scrollbar flex gap-3 overflow-x-auto pb-1"
            >
              {videos.map((v, idx) => (
                <div
                  key={v.bvid ?? idx}
                  className="w-64 shrink-0 sm:w-72"
                >
                  <ShowcaseItemCard
                    title={v.title || v.bvid || `视频 ${idx + 1}`}
                    description={v.description}
                    coverUrl={v.cover}
                    badge={v.bvid}
                    href={v.url || (v.bvid ? `https://www.bilibili.com/video/${v.bvid}` : null)}
                  />
                </div>
              ))}
            </div>
          </SurfaceCard>
        )}
        {linksSection}
      </div>
    )
  }

  // ==================== 7. DEFAULT STAGE（经典默认首页舞台） ====================
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SurfaceCard
        padding="none"
        className="overflow-hidden"
      >
        {renderBannerMedia('h-40 sm:h-56 md:h-64')}

        <div className="space-y-4 px-4 pb-5 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between -mt-12 sm:-mt-16 relative z-10">
            {renderBreakoutAvatar('size-24 sm:size-32')}
            <div className="pb-1">{liveActions}</div>
          </div>

          <div className="min-w-0 space-y-2">
            <div className="font-mono text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              VTsuru / @{userInfo.name}
            </div>
            <h1 className="m-0 break-words text-2xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              {displayName}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5">
              {biliUid && (
                <Badge
                  variant="secondary"
                  className="tabular-nums"
                >
                  UID {biliUid}
                </Badge>
              )}
              {areaName && <Badge variant="secondary">{areaName}</Badge>}
              {biliLevel && <Badge variant="outline">LV{biliLevel}</Badge>}
              {honorText && <Badge variant="outline">{honorText}</Badge>}
              {isStreaming && (
                <Badge
                  variant="default"
                  className="gap-1.5"
                >
                  <span className="vtsuru-live-dot" />
                  <span>正在直播</span>
                </Badge>
              )}
            </div>
            {liveTitle && <div className="text-xs font-medium text-primary">{liveTitle}</div>}
            <p className="m-0 max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {bio}
            </p>
            {ocTagsRow}
          </div>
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
      {voiceBoard}
      {featureGrid}

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        {linksSection}
        {videosSection}
      </div>
    </div>
  )
}
