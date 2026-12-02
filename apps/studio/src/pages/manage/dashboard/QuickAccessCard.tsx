import { useNavigate } from '@tanstack/react-router'
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Empty,
  Input,
  ScrollArea,
  Separator,
  SimpleTooltip,
  toast,
} from '@vtsuru/ui'
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Bookmark,
  CalendarClock,
  Clock,
  Coins,
  Disc3,
  Gift,
  LayoutGrid,
  ListOrdered,
  Lock,
  MessageSquareHeart,
  MessageSquareText,
  Mic,
  Music,
  Palette,
  Radio,
  Search,
  SlidersHorizontal,
  Store,
  Trash2,
  Users,
  Video,
  Vote,
} from 'lucide-react'
import type { ComponentType } from 'react'
import { useMemo, useState } from 'react'

interface QuickNavItem {
  key: string
  label: string
  description: string
  to: string
  group: 'showcase' | 'live' | 'interact' | 'data'
  icon: ComponentType<{ className?: string }>
  accent?: 'brand' | 'neutral'
  requiresBili?: boolean
}

const GROUP_LABELS: Record<QuickNavItem['group'], string> = {
  showcase: '主页与内容展示',
  live: '直播与 OBS 叠加',
  interact: '观众互动玩法',
  data: '数据与粉丝管理',
}

const ALL_NAV_ITEMS: QuickNavItem[] = [
  {
    key: 'user-page-builder',
    label: '主页装修',
    description: '编排公开主页区块、主题配色与背景',
    to: '/manage/user-page-builder',
    group: 'showcase',
    icon: Palette,
    accent: 'brand',
  },
  {
    key: 'song-list',
    label: '歌单管理',
    description: '维护演唱曲库、标签与 SC 点歌门槛',
    to: '/manage/song-list',
    group: 'showcase',
    icon: Music,
    accent: 'brand',
  },
  {
    key: 'live-request',
    label: '弹幕点播',
    description: '处理直播点歌队列与同步 OBS 挂件',
    to: '/manage/live-request',
    group: 'live',
    icon: Mic,
    accent: 'brand',
    requiresBili: true,
  },
  {
    key: 'question-box',
    label: '提问箱',
    description: '审核回复棉花糖并一键投屏展示',
    to: '/manage/question-box',
    group: 'interact',
    icon: MessageSquareHeart,
    accent: 'brand',
  },
  {
    key: 'schedule',
    label: '直播日程表',
    description: '规划每周开播排班并同步公开页',
    to: '/manage/schedule',
    group: 'showcase',
    icon: CalendarClock,
  },
  {
    key: 'obs-store',
    label: 'OBS 组件库',
    description: '配置实时同步的透明直播叠加组件',
    to: '/manage/obs-store',
    group: 'live',
    icon: Store,
    accent: 'brand',
  },
  {
    key: 'obs-scene-editor',
    label: 'OBS 场景编辑器',
    description: '多图层可视化编排直播画面布局',
    to: '/manage/obs-scene-editor',
    group: 'live',
    icon: LayoutGrid,
  },
  {
    key: 'danmuji',
    label: '弹幕机',
    description: '定制透明弹幕样式与过滤规则',
    to: '/manage/danmuji',
    group: 'live',
    icon: MessageSquareText,
    requiresBili: true,
  },
  {
    key: 'live-dashboard',
    label: '直播中控台',
    description: '同屏监控弹幕、SC、礼物与点歌切歌',
    to: '/live-dashboard',
    group: 'live',
    icon: Radio,
    accent: 'brand',
    requiresBili: true,
  },
  {
    key: 'point',
    label: '积分与商城',
    description: '设置签到礼物积分与兑换礼遇',
    to: '/manage/point',
    group: 'interact',
    icon: Coins,
  },
  {
    key: 'queue',
    label: '弹幕排队',
    description: '管理水友赛与连麦互动排队队列',
    to: '/manage/queue',
    group: 'interact',
    icon: ListOrdered,
    requiresBili: true,
  },
  {
    key: 'music-request',
    label: '自动点歌机',
    description: '网易云自动拉取播放队列',
    to: '/manage/music-request',
    group: 'live',
    icon: Disc3,
    requiresBili: true,
  },
  {
    key: 'lottery',
    label: '动态与直播抽奖',
    description: '按关键词、舰长或动态评论抽取中奖观众',
    to: '/manage/live-lottery',
    group: 'interact',
    icon: Gift,
  },
  {
    key: 'vote',
    label: '弹幕投票',
    description: '创建直播间实时弹幕投票并投屏统计',
    to: '/manage/vote',
    group: 'interact',
    icon: Vote,
    requiresBili: true,
  },
  {
    key: 'video-collect',
    label: '视频征集',
    description: '征集切片与二创视频投稿并在线审核',
    to: '/manage/video-collect',
    group: 'showcase',
    icon: Video,
  },
  {
    key: 'analyze',
    label: '场次与数据统计',
    description: '查看历次直播弹幕活跃度与营收明细',
    to: '/manage/analyze',
    group: 'data',
    icon: BarChart3,
    requiresBili: true,
  },
  {
    key: 'fans',
    label: '粉丝档案',
    description: '管理常驻观众记录与互动标签',
    to: '/manage/fans',
    group: 'data',
    icon: Users,
    requiresBili: true,
  },
]

const DEFAULT_RECOMMENDED_KEYS = [
  'user-page-builder',
  'song-list',
  'live-request',
  'question-box',
  'schedule',
  'obs-store',
  'obs-scene-editor',
  'point',
]

const STORAGE_FAV = 'vtsuru:studio:quick-favorites'
const STORAGE_RECENT = 'vtsuru:studio:quick-recent'

function readStringArray(key: string): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

function writeStringArray(key: string, values: string[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, JSON.stringify(values))
  } catch {
    // ignore quota error
  }
}

type ViewMode = 'smart' | 'favorites' | 'recent'

export function QuickAccessCard({
  isBiliVerified,
  onRequireBiliAuth,
}: {
  isBiliVerified: boolean
  onRequireBiliAuth: () => void
}) {
  const navigate = useNavigate()
  const [favoriteKeys, setFavoriteKeys] = useState<string[]>(() => readStringArray(STORAGE_FAV))
  const [recentKeys, setRecentKeys] = useState<string[]>(() => readStringArray(STORAGE_RECENT))
  const [viewMode, setViewMode] = useState<ViewMode>('smart')
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [searchKeyword, setSearchKeyword] = useState('')

  const itemMap = useMemo(() => new Map(ALL_NAV_ITEMS.map((item) => [item.key, item])), [])

  const favoriteItems = useMemo(
    () =>
      favoriteKeys
        .map((k) => itemMap.get(k))
        .filter((item): item is QuickNavItem => item !== undefined),
    [favoriteKeys, itemMap],
  )

  const displayEntries = useMemo(() => {
    const result: Array<{ item: QuickNavItem; source: 'favorite' | 'recent' | 'recommended' }> = []
    const seen = new Set<string>()

    const push = (key: string, source: 'favorite' | 'recent' | 'recommended') => {
      if (seen.has(key)) return
      const item = itemMap.get(key)
      if (!item) return
      seen.add(key)
      result.push({ item, source })
    }

    if (viewMode === 'favorites') {
      for (const key of favoriteKeys) push(key, 'favorite')
      return result.slice(0, 8)
    }

    if (viewMode === 'recent') {
      for (const key of recentKeys) push(key, 'recent')
      return result.slice(0, 8)
    }

    for (const key of favoriteKeys) {
      if (result.length >= 8) break
      push(key, 'favorite')
    }
    for (const key of recentKeys) {
      if (result.length >= 8) break
      push(key, 'recent')
    }
    for (const key of DEFAULT_RECOMMENDED_KEYS) {
      if (result.length >= 8) break
      push(key, 'recommended')
    }
    return result
  }, [favoriteKeys, recentKeys, viewMode, itemMap])

  const filteredGroups = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase()
    const groupOrder: QuickNavItem['group'][] = ['showcase', 'live', 'interact', 'data']
    return groupOrder
      .map((group) => ({
        id: group,
        label: GROUP_LABELS[group],
        items: ALL_NAV_ITEMS.filter(
          (item) =>
            item.group === group &&
            (!kw ||
              item.label.toLowerCase().includes(kw) ||
              item.description.toLowerCase().includes(kw)),
        ),
      }))
      .filter((g) => g.items.length > 0)
  }, [searchKeyword])

  const subtitleText = useMemo(() => {
    if (viewMode === 'favorites') {
      return favoriteItems.length > 0
        ? `已固定 ${favoriteItems.length} 项书签`
        : '尚未固定任何入口，点击卡片书签或「自定义」添加'
    }
    if (viewMode === 'recent') {
      return recentKeys.length > 0
        ? `最近访问过 ${recentKeys.length} 个管理页面`
        : '访问管理页面后将自动记录最近入口'
    }
    if (favoriteItems.length === 0) {
      return recentKeys.length > 0
        ? '按最近访问与常用推荐展示，点击书签可固定常用功能'
        : '点击卡片右上角书签或「自定义」固定常用功能'
    }
    if (displayEntries.length > favoriteItems.length) {
      return `已固定 ${favoriteItems.length} 项，其余按最近访问与常用推荐补齐至 8 格`
    }
    return `已固定 ${favoriteItems.length} 项常用功能`
  }, [viewMode, favoriteItems.length, recentKeys.length, displayEntries.length])

  const toggleFavorite = (key: string) => {
    setFavoriteKeys((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
      writeStringArray(STORAGE_FAV, next)
      return next
    })
  }

  const moveFavorite = (key: string, delta: -1 | 1) => {
    setFavoriteKeys((prev) => {
      const idx = prev.indexOf(key)
      const target = idx + delta
      if (idx === -1 || target < 0 || target >= prev.length) return prev
      const next = [...prev]
      const current = next[idx]
      const swapped = next[target]
      if (!current || !swapped) return prev
      next[idx] = swapped
      next[target] = current
      writeStringArray(STORAGE_FAV, next)
      return next
    })
  }

  const clearFavorites = () => {
    setFavoriteKeys([])
    writeStringArray(STORAGE_FAV, [])
    toast.success('已清空固定书签')
  }

  const recordRecent = (key: string) => {
    setRecentKeys((prev) => {
      const next = [key, ...prev.filter((k) => k !== key)].slice(0, 12)
      writeStringArray(STORAGE_RECENT, next)
      return next
    })
  }

  const openEntry = (item: QuickNavItem) => {
    if (item.requiresBili && !isBiliVerified) {
      toast.warning('该功能需要先绑定 B 站主播身份码')
      onRequireBiliAuth()
      return
    }
    recordRecent(item.key)
    void navigate({ to: item.to })
  }

  return (
    <>
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex-between gap-2 flex-wrap">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-foreground">快捷入口</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">{subtitleText}</div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="inline-flex items-center rounded-md border border-border/70 bg-muted/50 p-0.5">
                <Button
                  size="xs"
                  variant={viewMode === 'smart' ? 'secondary' : 'ghost'}
                  onClick={() => setViewMode('smart')}
                >
                  推荐 8 格
                </Button>
                <Button
                  size="xs"
                  variant={viewMode === 'favorites' ? 'secondary' : 'ghost'}
                  onClick={() => setViewMode('favorites')}
                >
                  固定 ({favoriteKeys.length})
                </Button>
                <Button
                  size="xs"
                  variant={viewMode === 'recent' ? 'secondary' : 'ghost'}
                  onClick={() => setViewMode('recent')}
                >
                  最近 ({Math.min(recentKeys.length, 8)})
                </Button>
              </div>

              <Button
                size="xs"
                variant="outline"
                onClick={() => setCustomizeOpen(true)}
              >
                <SlidersHorizontal />
                自定义
              </Button>
            </div>
          </div>

          {displayEntries.length === 0 ? (
            <Empty
              title={viewMode === 'favorites' ? '暂无固定书签' : '暂无最近访问记录'}
              description={
                viewMode === 'favorites'
                  ? '点击右上角「自定义」可勾选常用管理入口。'
                  : '打开任意管理模块后将在此自动记录。'
              }
              action={
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => setCustomizeOpen(true)}
                >
                  选择快捷入口
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {displayEntries.map(({ item, source }) => {
                const Icon = item.icon
                const locked = Boolean(item.requiresBili && !isBiliVerified)
                const pinned = favoriteKeys.includes(item.key)

                return (
                  <div
                    key={item.key}
                    role="button"
                    tabIndex={0}
                    onClick={() => openEntry(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        openEntry(item)
                      }
                    }}
                    className={`group relative flex flex-col gap-2 rounded-lg border border-border bg-card p-2.5 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
                      locked
                        ? 'opacity-65 hover:bg-muted/40'
                        : 'hover:border-brand/45 hover:bg-muted/35'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className={`size-8 rounded-md flex-center shrink-0 ${
                          item.accent === 'brand'
                            ? 'bg-brand-soft text-brand'
                            : 'bg-muted text-foreground'
                        }`}
                      >
                        <Icon className="size-4" />
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {source === 'recent' ? (
                          <SimpleTooltip content="最近访问">
                            <span className="inline-flex items-center gap-0.5 rounded bg-muted px-1 py-0.5 text-[10px] text-muted-foreground leading-none">
                              <Clock className="size-2.5" />
                              最近
                            </span>
                          </SimpleTooltip>
                        ) : null}

                        <SimpleTooltip content={pinned ? '取消固定' : '固定到快捷入口'}>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label={pinned ? '取消固定' : '固定到快捷入口'}
                            className={`transition-opacity duration-150 ${
                              pinned
                                ? 'opacity-100 text-amber-500 hover:bg-amber-500/15'
                                : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-muted-foreground hover:text-foreground'
                            }`}
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleFavorite(item.key)
                            }}
                          >
                            <Bookmark className={pinned ? 'fill-current' : ''} />
                          </Button>
                        </SimpleTooltip>
                      </div>
                    </div>

                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="text-xs font-medium text-foreground truncate">
                          {item.label}
                        </span>
                        {locked ? <Lock className="size-3 text-muted-foreground shrink-0" /> : null}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {locked ? '需先绑定 B 站身份码' : item.description}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>自定义快捷入口</DialogTitle>
            <DialogDescription>
              固定后的功能将优先排在首屏快捷入口前位；不足 8 项时按最近访问与常用推荐补齐。
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="搜索功能名称或说明..."
                className="pl-8"
              />
            </div>
            {favoriteItems.length > 0 ? (
              <Button
                size="xs"
                variant="ghost"
                className="text-muted-foreground hover:text-destructive shrink-0"
                onClick={clearFavorites}
              >
                <Trash2 />
                清空固定
              </Button>
            ) : null}
          </div>

          <ScrollArea className="max-h-[55vh] pr-2">
            <div className="space-y-4">
              {favoriteItems.length > 0 && !searchKeyword.trim() ? (
                <div className="space-y-2">
                  <div className="flex-between">
                    <span className="text-xs font-semibold text-foreground">已固定顺序</span>
                    <Badge variant="secondary">{favoriteItems.length} 项</Badge>
                  </div>
                  <div className="space-y-1">
                    {favoriteItems.map((item, idx) => {
                      const Icon = item.icon
                      return (
                        <div
                          key={item.key}
                          className="flex-between gap-2 rounded-md border border-border bg-muted/30 px-2.5 py-1.5"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Icon className="size-3.5 shrink-0 text-brand" />
                            <span className="text-xs font-medium text-foreground truncate">
                              {item.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <SimpleTooltip content="上移">
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                disabled={idx === 0}
                                aria-label="上移"
                                onClick={() => moveFavorite(item.key, -1)}
                              >
                                <ArrowUp />
                              </Button>
                            </SimpleTooltip>
                            <SimpleTooltip content="下移">
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                disabled={idx === favoriteItems.length - 1}
                                aria-label="下移"
                                onClick={() => moveFavorite(item.key, 1)}
                              >
                                <ArrowDown />
                              </Button>
                            </SimpleTooltip>
                            <SimpleTooltip content="取消固定">
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                className="text-amber-500 hover:bg-amber-500/15"
                                aria-label="取消固定"
                                onClick={() => toggleFavorite(item.key)}
                              >
                                <Bookmark className="fill-current" />
                              </Button>
                            </SimpleTooltip>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  <Separator />
                </div>
              ) : null}

              {filteredGroups.length > 0 ? (
                filteredGroups.map((group) => (
                  <div
                    key={group.id}
                    className="space-y-1.5"
                  >
                    <div className="text-[11px] font-medium text-muted-foreground">
                      {group.label}
                    </div>
                    <div className="space-y-1">
                      {group.items.map((item) => {
                        const Icon = item.icon
                        const pinned = favoriteKeys.includes(item.key)
                        return (
                          <div
                            key={item.key}
                            className="flex-between gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-muted/50"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`size-7 rounded-md flex-center shrink-0 ${
                                  item.accent === 'brand'
                                    ? 'bg-brand-soft text-brand'
                                    : 'bg-muted text-foreground'
                                }`}
                              >
                                <Icon className="size-3.5" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-foreground truncate">
                                  {item.label}
                                </div>
                                <div className="text-[11px] text-muted-foreground truncate">
                                  {item.description}
                                </div>
                              </div>
                            </div>
                            <Button
                              size="xs"
                              variant={pinned ? 'secondary' : 'outline'}
                              className="shrink-0"
                              onClick={() => toggleFavorite(item.key)}
                            >
                              <Bookmark className={pinned ? 'text-amber-500 fill-current' : ''} />
                              {pinned ? '已固定' : '固定'}
                            </Button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))
              ) : (
                <Empty
                  title="没有找到匹配的功能"
                  description="请尝试其他关键词。"
                />
              )}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </>
  )
}
