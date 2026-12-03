import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { unwrapOk } from '@vtsuru/api'
import type { DirectoryEntry } from '@vtsuru/api/generated'
import { getApiFollowingDirectory, postApiFollowingId } from '@vtsuru/api/generated/following'
import {
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Empty,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  Spin,
  StatusBadge,
  SurfaceCard,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import {
  ExternalLink,
  Heart,
  LogIn,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { withAsParam } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { PublicSiteHeader } from '../../layout/PublicSiteHeader'

type DirectoryTab = 'live' | 'following-live' | 'following'
type DirectorySort = 'default' | 'updated' | 'name'

function createDemoEntries(): DirectoryEntry[] {
  const nowSec = Math.floor(Date.now() / 1000)
  return [
    {
      id: 10001,
      name: 'demo',
      avatar: '',
      roomId: 223344,
      title: '【歌回】晚间点歌台，支持弹幕点播与 SC 插队',
      cover: '',
      area: '虚拟唱见',
      status: 'live',
      updatedAt: nowSec - 18,
      isFollowing: true,
    },
    {
      id: 10002,
      name: 'kiri',
      avatar: '',
      roomId: 334455,
      title: '【杂谈+棉花糖】本周日程公布与观众提问回复',
      cover: '',
      area: '虚拟日常',
      status: 'live',
      updatedAt: nowSec - 32,
      isFollowing: true,
    },
    {
      id: 10003,
      name: 'sora_vt',
      avatar: '',
      roomId: 556677,
      title: '【水友赛】弹幕排队上车，每局 4 人轮换',
      cover: '',
      area: '虚拟游戏',
      status: 'live',
      updatedAt: nowSec - 45,
      isFollowing: false,
    },
    {
      id: 10004,
      name: 'yuki_ch',
      avatar: '',
      roomId: 778899,
      title: '【绘茶与新衣草图】边画边聊，欢迎投稿视频征集',
      cover: '',
      area: '虚拟绘画',
      status: 'live',
      updatedAt: nowSec - 64,
      isFollowing: false,
    },
    {
      id: 10005,
      name: 'mio_live',
      avatar: '',
      roomId: 990011,
      title: '【深夜电台】点歌机已开启，伴你写代码',
      cover: '',
      area: '虚拟唱见',
      status: 'live',
      updatedAt: nowSec - 27,
      isFollowing: true,
    },
    {
      id: 10006,
      name: 'haru_v',
      avatar: '',
      roomId: 112299,
      title: '【日常回】新日程与积分兑换礼物整理',
      cover: '',
      area: '虚拟日常',
      status: 'offline',
      updatedAt: nowSec - 3600,
      isFollowing: true,
    },
  ]
}

const COVER_GRADIENTS = [
  'from-sky-950 via-slate-900 to-cyan-900',
  'from-rose-950 via-slate-900 to-pink-900',
  'from-indigo-950 via-slate-900 to-sky-900',
  'from-emerald-950 via-slate-900 to-teal-900',
] as const

function readInitialTab(): DirectoryTab {
  if (typeof window === 'undefined') return 'live'
  const val = new URLSearchParams(window.location.search).get('tab')
  if (val === 'following' || val === 'following-live' || val === 'live') {
    return val
  }
  return 'live'
}

function getFreshStatus(entry: DirectoryEntry, nowMs: number): 'live' | 'offline' | 'unknown' {
  if (!entry.updatedAt || nowMs / 1000 - entry.updatedAt > 120) {
    return 'unknown'
  }
  if (entry.status === 'live') return 'live'
  if (entry.status === 'offline') return 'offline'
  return 'unknown'
}

function formatUpdatedTime(sec: number): string {
  if (!sec) return ''
  try {
    return new Date(sec * 1000).toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  } catch {
    return ''
  }
}

export default function LiveDirectoryPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { account, isDemoMode, enterDemoMode } = useAccount()
  const isLoggedIn = Boolean(account)

  const [tab, setTab] = useState<DirectoryTab>(readInitialTab)
  const effectiveTab: DirectoryTab = isLoggedIn ? tab : 'live'
  const [keyword, setKeyword] = useState('')
  const [areaFilter, setAreaFilter] = useState<string>('all')
  const [sortBy, setSortBy] = useState<DirectorySort>('default')
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [pendingFollowId, setPendingFollowId] = useState<number | null>(null)
  const [loginPromptOpen, setLoginPromptOpen] = useState(false)
  const [demoFollowMap, setDemoFollowMap] = useState<Record<number, boolean>>(() => {
    const initial: Record<number, boolean> = {}
    for (const item of createDemoEntries()) {
      initial[item.id] = item.isFollowing
    }
    return initial
  })

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [])

  const directoryQuery = useQuery<DirectoryEntry[]>({
    queryKey: ['site', 'live-directory', effectiveTab, account?.id ?? 0, isDemoMode],
    queryFn: async ({ signal }) => {
      if (isDemoMode) {
        const list = createDemoEntries().map((entry) => ({
          ...entry,
          isFollowing: demoFollowMap[entry.id] ?? entry.isFollowing,
        }))
        return list.filter((entry) => {
          if (effectiveTab === 'following-live') return entry.isFollowing && entry.status === 'live'
          if (effectiveTab === 'following') return entry.isFollowing
          return entry.status === 'live'
        })
      }
      const response = await getApiFollowingDirectory(
        { followingOnly: effectiveTab !== 'live', liveOnly: effectiveTab !== 'following' },
        withAsParam({ signal }),
      )
      return unwrapOk(response) ?? []
    },
    refetchInterval: 30_000,
    staleTime: 15_000,
    retry: false,
  })

  const entries = useMemo(() => {
    const raw = directoryQuery.data ?? []
    if (!isDemoMode) return raw
    return raw.map((entry) => ({
      ...entry,
      isFollowing: demoFollowMap[entry.id] ?? entry.isFollowing,
    }))
  }, [directoryQuery.data, isDemoMode, demoFollowMap])

  const areaOptions = useMemo(() => {
    const set = new Set<string>()
    for (const entry of entries) {
      if (entry.area?.trim()) {
        set.add(entry.area.trim())
      }
    }
    return Array.from(set).toSorted((a, b) => a.localeCompare(b, 'zh-CN'))
  }, [entries])

  const effectiveAreaFilter =
    areaFilter !== 'all' && areaOptions.includes(areaFilter) ? areaFilter : 'all'

  const visibleEntries = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    const filtered = entries.filter((entry) => {
      if (effectiveTab === 'following' && isDemoMode && !entry.isFollowing) return false
      if (effectiveTab !== 'following' && getFreshStatus(entry, nowMs) !== 'live') return false
      if (effectiveAreaFilter !== 'all' && entry.area?.trim() !== effectiveAreaFilter) return false
      if (!q) return true
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.title.toLowerCase().includes(q) ||
        entry.area.toLowerCase().includes(q) ||
        String(entry.roomId).includes(q)
      )
    })

    if (sortBy === 'updated') {
      return filtered.toSorted((a, b) => b.updatedAt - a.updatedAt)
    }
    if (sortBy === 'name') {
      return filtered.toSorted((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    }
    return filtered
  }, [entries, effectiveTab, isDemoMode, nowMs, effectiveAreaFilter, keyword, sortBy])

  const handleTabChange = (nextVal: string) => {
    const nextTab: DirectoryTab =
      nextVal === 'following-live' || nextVal === 'following' ? nextVal : 'live'
    setTab(nextTab)
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      if (nextTab === 'live') {
        url.searchParams.delete('tab')
      } else {
        url.searchParams.set('tab', nextTab)
      }
      window.history.replaceState(null, '', url.toString())
    }
  }

  const handleToggleFollow = async (entry: DirectoryEntry) => {
    if (!isLoggedIn) {
      setLoginPromptOpen(true)
      return
    }
    const nextFollowing = !entry.isFollowing
    if (isDemoMode) {
      setDemoFollowMap((prev) => ({ ...prev, [entry.id]: nextFollowing }))
      toast.success(nextFollowing ? `已关注 ${entry.name}` : `已取消关注 ${entry.name}`)
      return
    }
    setPendingFollowId(entry.id)
    try {
      unwrapOk(await postApiFollowingId(entry.id, { following: nextFollowing }, withAsParam()))
      queryClient.setQueryData<DirectoryEntry[]>(
        ['site', 'live-directory', effectiveTab, account?.id ?? 0, isDemoMode],
        (prev) => {
          if (!prev) return prev
          if (!nextFollowing && effectiveTab !== 'live') {
            return prev.filter((item) => item.id !== entry.id)
          }
          return prev.map((item) =>
            item.id === entry.id ? { ...item, isFollowing: nextFollowing } : item,
          )
        },
      )
      toast.success(nextFollowing ? `已关注 ${entry.name}` : `已取消关注 ${entry.name}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '关注操作失败')
    } finally {
      setPendingFollowId(null)
    }
  }

  const emptyDescription =
    effectiveTab === 'following'
      ? '还没有关注的主播，可从主播公开主页或全部直播中添加。'
      : keyword.trim() || effectiveAreaFilter !== 'all'
        ? '没有符合当前筛选条件的直播间，尝试调整关键词或分区。'
        : '暂无正在直播的主播，稍后刷新查看。'

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />

      <div className="max-w-6xl mx-auto w-full px-4 py-8 space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border/70 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-foreground">正在直播</h1>
              <StatusBadge
                tone="success"
                pulse={visibleEntries.some((item) => getFreshStatus(item, nowMs) === 'live')}
              >
                {visibleEntries.length} 位{effectiveTab === 'following' ? '已关注主播' : '正在开播'}
              </StatusBadge>
              {isDemoMode ? <Badge variant="secondary">演示模式</Badge> : null}
            </div>
            <p className="text-xs text-muted-foreground">
              浏览当前开播的主播房间，每 30
              秒自动刷新；点击头像或昵称可进入主播公开主页（/@用户名）。
            </p>
          </div>

          <Button
            variant="outline"
            disabled={directoryQuery.isFetching}
            onClick={() => void directoryQuery.refetch()}
          >
            <RefreshCw className={`size-3.5 ${directoryQuery.isFetching ? 'animate-spin' : ''}`} />
            {directoryQuery.isFetching ? '刷新中...' : '刷新列表'}
          </Button>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            value={effectiveTab}
            onValueChange={handleTabChange}
          >
            <TabsList>
              <TabsTrigger value="live">全部直播</TabsTrigger>
              {isLoggedIn ? (
                <>
                  <TabsTrigger value="following-live">关注的直播</TabsTrigger>
                  <TabsTrigger value="following">全部关注</TabsTrigger>
                </>
              ) : null}
            </TabsList>
          </Tabs>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="搜索主播、标题、分区或房间号..."
                className="pl-8"
              />
            </div>

            {areaOptions.length > 0 ? (
              <Select
                value={effectiveAreaFilter}
                onValueChange={(val) => {
                  if (val) setAreaFilter(val)
                }}
              >
                <SelectTrigger className="w-32">
                  <SelectValue placeholder="全部分区" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部分区</SelectItem>
                  {areaOptions.map((area) => (
                    <SelectItem
                      key={area}
                      value={area}
                    >
                      {area}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}

            <Select
              value={sortBy}
              onValueChange={(val) => {
                if (val === 'default' || val === 'updated' || val === 'name') {
                  setSortBy(val)
                }
              }}
            >
              <SelectTrigger className="w-28">
                <SelectValue placeholder="排序" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">默认排序</SelectItem>
                <SelectItem value="updated">最近更新</SelectItem>
                <SelectItem value="name">主播名称</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {directoryQuery.isError ? (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {directoryQuery.error instanceof Error
                  ? directoryQuery.error.message
                  : '加载直播列表失败'}
              </span>
              <Button
                variant="outline"
                size="xs"
                onClick={() => void directoryQuery.refetch()}
              >
                重试
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}

        {directoryQuery.isPending && entries.length === 0 ? (
          <div className="py-20 flex-center">
            <Spin label="正在加载直播列表..." />
          </div>
        ) : visibleEntries.length === 0 ? (
          <SurfaceCard padding="lg">
            <Empty
              icon={<Radio className="size-8" />}
              title="暂无符合条件的直播间"
              description={emptyDescription}
              action={
                keyword.trim() || effectiveAreaFilter !== 'all' || effectiveTab !== 'live' ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setKeyword('')
                      setAreaFilter('all')
                      setTab('live')
                    }}
                  >
                    重置筛选
                  </Button>
                ) : !isLoggedIn ? (
                  <Button
                    variant="outline"
                    onClick={() => setLoginPromptOpen(true)}
                  >
                    <LogIn className="size-3.5" />
                    登录查看关注列表
                  </Button>
                ) : undefined
              }
            />
          </SurfaceCard>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {visibleEntries.map((entry, idx) => {
              const status = getFreshStatus(entry, nowMs)
              const profileHref = `/@${encodeURIComponent(entry.name || String(entry.id))}`
              const roomHref = entry.roomId ? `https://live.bilibili.com/${entry.roomId}` : null
              const isOwnCard = account?.id === entry.id
              const isFollowBusy = pendingFollowId === entry.id
              const fallbackGrad =
                COVER_GRADIENTS[idx % COVER_GRADIENTS.length] ?? COVER_GRADIENTS[0]
              const formattedUpdate = formatUpdatedTime(entry.updatedAt)

              return (
                <article
                  key={entry.id}
                  className="group flex flex-col rounded-xl border border-border/80 bg-card overflow-hidden shadow-[var(--shadow-1)] hover:border-brand/50 hover:shadow-[var(--shadow-2)] transition-all duration-150"
                >
                  {roomHref ? (
                    <a
                      href={roomHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="relative aspect-video bg-muted/40 overflow-hidden block"
                      aria-label={`前往 ${entry.name} 的 B 站直播间`}
                    >
                      {entry.cover ? (
                        <img
                          src={entry.cover}
                          alt={entry.title || entry.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div
                          className={`w-full h-full bg-gradient-to-br ${fallbackGrad} flex-center`}
                        >
                          <Radio className="size-7 text-white/35" />
                        </div>
                      )}
                      <div className="absolute inset-x-0 top-0 p-2 flex items-center justify-between gap-2 pointer-events-none">
                        <Badge
                          size="xs"
                          variant={status === 'live' ? 'success' : 'secondary'}
                          className={
                            status === 'live'
                              ? 'bg-emerald-500 text-white border-transparent'
                              : 'bg-black/65 text-white/90 border-transparent backdrop-blur-xs'
                          }
                        >
                          {status === 'live'
                            ? '直播中'
                            : status === 'offline'
                              ? '未开播'
                              : '状态待更新'}
                        </Badge>
                        <span className="rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-mono text-white/90 backdrop-blur-xs">
                          #{entry.roomId}
                        </span>
                      </div>
                    </a>
                  ) : (
                    <div
                      className={`relative aspect-video bg-gradient-to-br ${fallbackGrad} flex-center`}
                    >
                      <Radio className="size-7 text-white/35" />
                    </div>
                  )}

                  <div className="p-3.5 flex flex-col flex-1 gap-2.5 min-w-0">
                    <SimpleTooltip content={entry.title || entry.name}>
                      <h2 className="text-sm font-semibold text-foreground line-clamp-1 group-hover:text-brand transition-colors">
                        {entry.title || entry.name}
                      </h2>
                    </SimpleTooltip>

                    <div className="flex-between gap-2 mt-auto pt-0.5 min-w-0">
                      <a
                        href={profileHref}
                        className="flex items-center gap-2 min-w-0 hover:text-brand transition-colors no-underline text-foreground"
                      >
                        <Avatar className="size-7 shrink-0 border border-border/50">
                          {entry.avatar ? (
                            <AvatarImage
                              src={entry.avatar}
                              alt={entry.name}
                              referrerPolicy="no-referrer"
                            />
                          ) : null}
                          <AvatarFallback className="text-[11px] font-medium">
                            {entry.name.slice(0, 1).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-xs font-medium truncate">{entry.name}</span>
                      </a>

                      {!isOwnCard ? (
                        <SimpleTooltip content={entry.isFollowing ? '取消关注' : '关注主播'}>
                          <Button
                            variant={entry.isFollowing ? 'outline' : 'default'}
                            size="xs"
                            disabled={isFollowBusy}
                            onClick={() => void handleToggleFollow(entry)}
                          >
                            <Heart
                              className={`size-3 ${entry.isFollowing ? 'fill-rose-500 text-rose-500' : ''}`}
                            />
                            {entry.isFollowing ? '已关注' : '关注'}
                          </Button>
                        </SimpleTooltip>
                      ) : null}
                    </div>

                    <div className="flex-between gap-2 pt-2 border-t border-border/60 text-[11px] text-muted-foreground min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 truncate">
                        <span className="truncate">{entry.area || '未分区'}</span>
                        <span>·</span>
                        <span className="font-mono shrink-0">
                          {formattedUpdate ? `${formattedUpdate} 更新` : '状态待更新'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <SimpleTooltip content="访问主播公开主页">
                          <a
                            href={profileHref}
                            className="inline-flex-center size-6 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                            aria-label={`访问 ${entry.name} 公开主页`}
                          >
                            <Users className="size-3.5" />
                          </a>
                        </SimpleTooltip>
                        {roomHref ? (
                          <SimpleTooltip content="打开 B 站直播间">
                            <a
                              href={roomHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex-center size-6 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                              aria-label={`打开 ${entry.name} B 站直播间`}
                            >
                              <ExternalLink className="size-3.5" />
                            </a>
                          </SimpleTooltip>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      <Dialog
        open={loginPromptOpen}
        onOpenChange={setLoginPromptOpen}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>登录后管理关注</DialogTitle>
            <DialogDescription>
              登录账号或完成 B 站弹幕快捷认证后，即可关注主播并筛选「关注的直播」。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 pt-1">
            <Button
              variant="brand"
              className="w-full"
              onClick={() => {
                setLoginPromptOpen(false)
                void navigate({ to: '/manage' })
              }}
            >
              <LogIn className="size-3.5" />
              登录 / 注册账号
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                setLoginPromptOpen(false)
                void navigate({ to: '/bili-auth' })
              }}
            >
              <UserCheck className="size-3.5" />
              B 站弹幕一键认证
            </Button>
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => {
                enterDemoMode()
                setLoginPromptOpen(false)
                toast.info('已启用本地演示模式，可体验关注列表筛选')
              }}
            >
              <Sparkles className="size-3.5 text-brand" />
              以演示模式体验
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
