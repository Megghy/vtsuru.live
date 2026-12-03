import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { unwrapOk } from '@vtsuru/api'
import type { FanDetailResponse, FanListItemResponse, FanListResponse } from '@vtsuru/api/generated'
import {
  FanProfileDetailSheet,
  downloadBlob,
  getGuardLevelLabel,
  getRelationStageLabel,
  formatShortDate,
  useFanPrivacy,
  FAN_RELATION_STAGES,
} from '@vtsuru/live-dashboard'
import {
  Badge,
  Button,
  Checkbox,
  Empty,
  Input,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  Skeleton,
  SurfaceCard,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import {
  AlertTriangle,
  Cake,
  ChevronDown,
  ChevronUp,
  Crown,
  Download,
  Eye,
  EyeOff,
  History,
  IdCard,
  Inbox,
  ListTodo,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Tag,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { useAccount } from '../../../../auth/useAccount'
import {
  getApiFanProfileExport,
  getApiFanProfileList,
  postApiFanProfileBatchUpdate,
  postApiFanProfileStar,
} from './api'
import {
  CreateManualFanDialog,
  ExtractLiveFactsDialog,
  FanCardSettingsDialog,
  PendingFactsInboxDialog,
} from './FanDialogs'
import { buildDemoFanListResponse, buildDemoPendingInbox, createDemoFanDetails } from './types'

type FilterType =
  | 'all'
  | 'starred'
  | 'todo'
  | 'self'
  | 'birthday'
  | 'pending'
  | 'guard'
  | 'dormant'
  | 'profiled'

type SortType = 'lastActive' | 'price' | 'lives' | 'interacts' | 'birthday' | 'updated'

const PAGE_SIZE = 30

function filterDemoItems(
  base: FanListResponse,
  params: {
    keyword: string
    filter: FilterType
    tagFilter: string
    stageFilter: string
    sort: SortType
  },
): FanListItemResponse[] {
  const kw = params.keyword.trim().toLowerCase()
  let list = base.items.filter((fan) => {
    if (params.filter === 'starred' && !fan.isStarred) return false
    if (params.filter === 'todo' && fan.openTodoCount <= 0) return false
    if (params.filter === 'self' && !fan.hasSelfProfile) return false
    if (
      params.filter === 'birthday' &&
      (fan.daysUntilBirthday == null || fan.daysUntilBirthday > 30)
    ) {
      return false
    }
    if (params.filter === 'pending' && fan.pendingFactCount <= 0) return false
    if (params.filter === 'guard' && !fan.isActiveGuard) return false
    if (params.filter === 'dormant' && (fan.dormantDays ?? 0) < 14) return false
    if (params.filter === 'profiled' && !fan.profileId) return false
    if (params.tagFilter !== '__all__' && !fan.tags.includes(params.tagFilter)) return false
    if (params.stageFilter !== '__all__' && fan.relationStage !== params.stageFilter) return false
    if (kw) {
      const hay = [
        fan.displayName,
        fan.latestKnownName,
        fan.nickname,
        fan.likes,
        fan.notePreview,
        fan.tags.join(' '),
        fan.uId ? String(fan.uId) : '',
      ]
        .join(' ')
        .toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })

  list = [...list].toSorted((a, b) => {
    switch (params.sort) {
      case 'price':
        return b.totalPrice - a.totalPrice
      case 'lives':
        return b.liveCount - a.liveCount
      case 'interacts':
        return b.interactCount - a.interactCount
      case 'birthday':
        return (a.daysUntilBirthday ?? 999) - (b.daysUntilBirthday ?? 999)
      case 'updated':
        return String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? ''))
      default:
        return String(b.lastActiveAt ?? '').localeCompare(String(a.lastActiveAt ?? ''))
    }
  })
  return list
}

function FanListRow({
  fan,
  selected,
  privacyMode,
  birthdayRevealed,
  formatBirthday,
  formatPrice,
  onOpen,
  onToggleSelect,
  onToggleStar,
  onToggleBirthday,
}: {
  fan: FanListItemResponse
  selected: boolean
  privacyMode: boolean
  birthdayRevealed: boolean
  formatBirthday: (month?: number | null, day?: number | null, revealed?: boolean) => string
  formatPrice: (price: number) => string
  onOpen: () => void
  onToggleSelect: (checked: boolean) => void
  onToggleStar: () => void
  onToggleBirthday: () => void
}) {
  const stageLabel = getRelationStageLabel(fan.relationStage)
  const guardLabel = getGuardLevelLabel(fan.guardLevel)

  return (
    <div
      onClick={onOpen}
      className="flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/35"
    >
      <div
        className="flex shrink-0 items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <Checkbox
          checked={selected}
          onCheckedChange={(v) => onToggleSelect(Boolean(v))}
        />
      </div>

      <SimpleTooltip content={fan.isStarred ? '取消重点粉丝' : '设为重点粉丝'}>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="shrink-0"
          aria-label={fan.isStarred ? '取消重点粉丝' : '设为重点粉丝'}
          onClick={(e) => {
            e.stopPropagation()
            onToggleStar()
          }}
        >
          <Star
            className={`size-4 ${
              fan.isStarred
                ? 'fill-amber-400 text-amber-500'
                : 'text-muted-foreground/50 hover:text-amber-500'
            }`}
          />
        </Button>
      </SimpleTooltip>

      {fan.avatar ? (
        <img
          src={fan.avatar}
          referrerPolicy="no-referrer"
          loading="lazy"
          alt={fan.displayName}
          className="size-9 shrink-0 rounded-full border border-border object-cover"
        />
      ) : (
        <div className="flex-center size-9 shrink-0 rounded-full bg-muted text-xs font-semibold text-muted-foreground">
          {fan.displayName.slice(0, 1)}
        </div>
      )}

      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-medium text-foreground">{fan.displayName}</span>
          {fan.pronunciation ? (
            <span className="text-[11px] text-muted-foreground">[{fan.pronunciation}]</span>
          ) : null}
          {fan.nickname && fan.latestKnownName && fan.nickname !== fan.latestKnownName ? (
            <span className="text-xs text-muted-foreground">({fan.latestKnownName})</span>
          ) : null}
          {stageLabel ? (
            <Badge
              variant="secondary"
              size="xs"
            >
              {stageLabel}
            </Badge>
          ) : null}
          {fan.isActiveGuard ? (
            <Badge
              variant="secondary"
              size="xs"
              className="gap-0.5"
            >
              <Crown className="size-3 text-amber-500" />
              {guardLabel}
            </Badge>
          ) : null}
          {fan.hasSelfProfile ? (
            <Badge
              variant="outline"
              size="xs"
              className="border-primary/40 text-primary"
            >
              自填名片
            </Badge>
          ) : null}
          {fan.birthdayMonth && fan.birthdayDay ? (
            <SimpleTooltip content={privacyMode ? '已开启防露屏模式' : '点击展开或收起生日'}>
              <Button
                type="button"
                size="xs"
                variant="outline"
                className="rounded-full text-amber-600 dark:text-amber-400"
                onClick={(e) => {
                  e.stopPropagation()
                  onToggleBirthday()
                }}
              >
                <Cake className="size-3" />
                <span>{formatBirthday(fan.birthdayMonth, fan.birthdayDay, birthdayRevealed)}</span>
                {fan.birthdaySource === 'self' ? (
                  <span className="text-[10px] opacity-75">·自填</span>
                ) : null}
                {fan.daysUntilBirthday !== null &&
                fan.daysUntilBirthday !== undefined &&
                fan.daysUntilBirthday <= 30 ? (
                  <span className="text-[10px] opacity-80">
                    ({fan.daysUntilBirthday === 0 ? '今天' : `${fan.daysUntilBirthday}天`})
                  </span>
                ) : null}
              </Button>
            </SimpleTooltip>
          ) : null}
          {fan.openTodoCount > 0 ? (
            <Badge
              variant="secondary"
              size="xs"
              className="gap-0.5 tabular-nums text-amber-600 dark:text-amber-400"
            >
              <ListTodo className="size-3" />
              待办 {fan.openTodoCount}
            </Badge>
          ) : null}
          {fan.taboos && !privacyMode ? (
            <Badge
              variant="outline"
              size="xs"
              className="border-destructive/40 text-destructive"
            >
              有注意项
            </Badge>
          ) : null}
          {fan.pendingFactCount > 0 ? (
            <Badge
              variant="secondary"
              size="xs"
              className="tabular-nums text-[var(--brand)]"
            >
              {fan.pendingFactCount} 待确认
            </Badge>
          ) : null}
          {fan.tags.slice(0, 3).map((tag) => (
            <Badge
              key={tag}
              variant="outline"
              size="xs"
            >
              {tag}
            </Badge>
          ))}
        </div>

        {fan.aiSummary || fan.likes || fan.notePreview ? (
          <p className="truncate text-xs text-muted-foreground">
            {privacyMode && !fan.aiSummary ? (
              '已开启防露屏遮罩（备注与偏好已隐藏）'
            ) : (
              <>
                {fan.likes && !privacyMode ? (
                  <span className="mr-2 text-foreground/80">喜好：{fan.likes}</span>
                ) : null}
                {fan.aiSummary ? <span className="mr-1 text-[var(--brand)]">[AI]</span> : null}
                {fan.aiSummary || fan.notePreview}
              </>
            )}
          </p>
        ) : null}
      </div>

      <div className="hidden shrink-0 grid-cols-3 gap-4 text-right text-xs tabular-nums md:grid">
        <div>
          <div className="font-medium text-foreground">{fan.liveCount} 场</div>
          <div className="text-[11px] text-muted-foreground">弹幕 {fan.danmakuCount}</div>
        </div>
        <div>
          <div className="font-medium text-foreground">{formatPrice(fan.totalPrice)}</div>
          <div className="text-[11px] text-muted-foreground">累计消费</div>
        </div>
        <div>
          <div className="font-medium text-foreground">{formatShortDate(fan.lastActiveAt)}</div>
          <div className="text-[11px] text-muted-foreground">
            {fan.dormantDays ? `${fan.dormantDays}天前` : '近期活跃'}
          </div>
        </div>
      </div>
    </div>
  )
}

export function FanProfileConsole() {
  const queryClient = useQueryClient()
  const { account, isDemoMode } = useAccount()
  const navigate = useNavigate()
  const { privacyMode, togglePrivacyMode, formatBirthday, formatPrice } = useFanPrivacy()

  const [keyword, setKeyword] = useState('')
  const [debouncedKeyword, setDebouncedKeyword] = useState('')
  const [filter, setFilter] = useState<FilterType>('all')
  const [tagFilter, setTagFilter] = useState<string>('__all__')
  const [stageFilter, setStageFilter] = useState<string>('__all__')
  const [sort, setSort] = useState<SortType>('lastActive')
  const [page, setPage] = useState(1)
  const [revealedBirthdays, setRevealedBirthdays] = useState<Record<string, boolean>>({})
  const [remindersExpanded, setRemindersExpanded] = useState(false)

  const [selectedOuids, setSelectedOuids] = useState<Set<string>>(() => new Set())
  const [batchSubmitting, setBatchSubmitting] = useState(false)
  const [batchTagInput, setBatchTagInput] = useState('')
  const [batchStageValue, setBatchStageValue] = useState('__keep__')

  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [inboxDialogOpen, setInboxDialogOpen] = useState(false)
  const [cardSettingsOpen, setCardSettingsOpen] = useState(false)
  const [extractDialogOpen, setExtractDialogOpen] = useState(false)
  const [exporting, setExporting] = useState(false)

  const [detailOpen, setDetailOpen] = useState(false)
  const [selectedOuid, setSelectedOuid] = useState<string | undefined>()
  const [selectedUid, setSelectedUid] = useState<number | undefined>()

  const [demoDetails, setDemoDetails] = useState<FanDetailResponse[]>(createDemoFanDetails)
  const [demoCardSettings, setDemoCardSettings] = useState(() => ({
    enableSelfCard: account?.settings.fanProfile.enableSelfCard ?? true,
    selfCardPrompt: account?.settings.fanProfile.selfCardPrompt ?? '',
  }))

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword)
      setPage(1)
    }, 260)
    return () => window.clearTimeout(timer)
  }, [keyword])

  const listQuery = useQuery({
    queryKey: [
      'fan-profile',
      'list',
      isDemoMode,
      debouncedKeyword,
      filter,
      tagFilter,
      stageFilter,
      sort,
      page,
    ],
    queryFn: async (): Promise<FanListResponse> => {
      if (isDemoMode) {
        return buildDemoFanListResponse(demoDetails, demoCardSettings)
      }
      const res = await getApiFanProfileList({
        keyword: debouncedKeyword.trim() || undefined,
        filter,
        tag: tagFilter !== '__all__' ? tagFilter : undefined,
        stage: stageFilter !== '__all__' ? stageFilter : undefined,
        sort,
        page,
        pageSize: PAGE_SIZE,
      })
      return unwrapOk(res)
    },
    staleTime: 20_000,
  })

  const demoBase = useMemo(
    () => (isDemoMode ? buildDemoFanListResponse(demoDetails, demoCardSettings) : null),
    [demoCardSettings, demoDetails, isDemoMode],
  )

  const listData = isDemoMode ? demoBase : (listQuery.data ?? null)
  const stats = listData?.stats ?? {
    totalProfiles: 0,
    starredCount: 0,
    upcomingBirthdays: 0,
    pendingFactsCount: 0,
    openTodosCount: 0,
    selfSubmittedCount: 0,
    activeGuardsCount: 0,
    dormantOldFansCount: 0,
  }

  const items = useMemo(() => {
    if (!listData) return []
    if (!isDemoMode) return listData.items
    const allFiltered = filterDemoItems(listData, {
      keyword: debouncedKeyword,
      filter,
      tagFilter,
      stageFilter,
      sort,
    })
    const start = (page - 1) * PAGE_SIZE
    return allFiltered.slice(start, start + PAGE_SIZE)
  }, [debouncedKeyword, filter, isDemoMode, listData, page, sort, stageFilter, tagFilter])

  const total = useMemo(() => {
    if (!listData) return 0
    if (!isDemoMode) return listData.total
    return filterDemoItems(listData, {
      keyword: debouncedKeyword,
      filter,
      tagFilter,
      stageFilter,
      sort,
    }).length
  }, [debouncedKeyword, filter, isDemoMode, listData, sort, stageFilter, tagFilter])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const reminders = useMemo(() => listData?.upcomingReminders ?? [], [listData?.upcomingReminders])
  const allTags = listData?.allTags ?? []
  const enableSelfCard =
    listData?.enableSelfCard ?? account?.settings.fanProfile.enableSelfCard ?? true
  const selfCardPrompt =
    listData?.selfCardPrompt ?? account?.settings.fanProfile.selfCardPrompt ?? ''

  const todayReminders = useMemo(() => reminders.filter((r) => r.daysUntil === 0), [reminders])
  const visibleReminders = useMemo(
    () => (remindersExpanded ? reminders : reminders.slice(0, 5)),
    [reminders, remindersExpanded],
  )

  const demoInbox = useMemo(() => buildDemoPendingInbox(demoDetails), [demoDetails])

  const allPageSelected = items.length > 0 && items.every((f) => selectedOuids.has(f.canonicalOUId))

  const selectedIndex = useMemo(() => {
    if (!selectedOuid) return -1
    return items.findIndex((i) => i.canonicalOUId === selectedOuid)
  }, [items, selectedOuid])

  const refreshList = () => {
    void queryClient.invalidateQueries({ queryKey: ['fan-profile', 'list'] })
  }

  const openDetail = (ouid?: string, uid?: number | null) => {
    setSelectedOuid(ouid)
    setSelectedUid(uid ?? undefined)
    setDetailOpen(true)
  }

  const stepDetail = (delta: number) => {
    const target = items[selectedIndex + delta]
    if (!target) return
    setSelectedOuid(target.canonicalOUId)
    setSelectedUid(target.uId ?? undefined)
  }

  const applyStatFilter = (target: FilterType) => {
    setFilter((prev) => {
      const next = prev === target ? 'all' : target
      if (next === 'birthday') setSort('birthday')
      return next
    })
    setPage(1)
  }

  const toggleRowSelect = (ouid: string, checked: boolean) => {
    setSelectedOuids((prev) => {
      const next = new Set(prev)
      if (checked) next.add(ouid)
      else next.delete(ouid)
      return next
    })
  }

  const toggleSelectPage = (checked: boolean) => {
    setSelectedOuids((prev) => {
      const next = new Set(prev)
      for (const fan of items) {
        if (checked) next.add(fan.canonicalOUId)
        else next.delete(fan.canonicalOUId)
      }
      return next
    })
  }

  const toggleRevealBirthday = (ouid: string) => {
    if (privacyMode) {
      toast.info('当前处于防露屏模式，关闭后可单独展开生日')
      return
    }
    setRevealedBirthdays((prev) => ({ ...prev, [ouid]: !prev[ouid] }))
  }

  const handleToggleStar = async (fan: FanListItemResponse) => {
    const next = !fan.isStarred
    try {
      if (isDemoMode) {
        setDemoDetails((prev) =>
          prev.map((d) => (d.canonicalOUId === fan.canonicalOUId ? { ...d, isStarred: next } : d)),
        )
      } else {
        unwrapOk(
          await postApiFanProfileStar({
            ouId: fan.canonicalOUId,
            uId: fan.uId ?? undefined,
            latestKnownName: fan.latestKnownName || undefined,
            isStarred: next,
          }),
        )
        refreshList()
      }
      toast.success(
        next ? `已将「${fan.displayName}」设为重点粉丝` : `已取消「${fan.displayName}」的重点粉丝`,
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '星标操作失败')
    }
  }

  const runBatchUpdate = async (payload: {
    isStarred?: boolean
    addTags?: string[]
    relationStage?: string
  }) => {
    const ids = [...selectedOuids]
    if (ids.length === 0 || batchSubmitting) return
    setBatchSubmitting(true)
    try {
      let updatedCount = ids.length
      if (isDemoMode) {
        const idSet = new Set(ids)
        setDemoDetails((prev) =>
          prev.map((d) => {
            if (!idSet.has(d.canonicalOUId)) return d
            return {
              ...d,
              isStarred: payload.isStarred ?? d.isStarred,
              relationStage:
                payload.relationStage !== undefined ? payload.relationStage : d.relationStage,
              tags: payload.addTags ? Array.from(new Set([...d.tags, ...payload.addTags])) : d.tags,
            }
          }),
        )
      } else {
        const res = await postApiFanProfileBatchUpdate({
          canonicalOUIds: ids,
          ...payload,
        })
        updatedCount = unwrapOk(res) ?? ids.length
        refreshList()
      }
      toast.success(`已批量更新 ${updatedCount} 位粉丝档案`)
      setBatchTagInput('')
      setBatchStageValue('__keep__')
      setSelectedOuids(new Set())
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量更新失败')
    } finally {
      setBatchSubmitting(false)
    }
  }

  const handleBatchAddTag = () => {
    const raw = batchTagInput
      .split(/[,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (raw.length === 0) return
    void runBatchUpdate({ addTags: raw })
  }

  const handleBatchStageChange = (val: string | null) => {
    const stage = val ?? '__keep__'
    setBatchStageValue(stage)
    if (stage === '__keep__') return
    void runBatchUpdate({ relationStage: stage === '__clear__' ? '' : stage })
  }

  const handleExportBackup = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const exportData = isDemoMode
        ? {
            exportedAt: new Date().toISOString(),
            count: demoDetails.length,
            profiles: demoDetails,
          }
        : unwrapOk(await getApiFanProfileExport())
      const json = JSON.stringify(exportData, null, 2)
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
      const dateTag = new Date().toISOString().slice(0, 10)
      downloadBlob(blob, `vtsuru-fan-profiles-${dateTag}.json`)
      toast.success(`已导出 ${exportData.count} 份粉丝档案备份`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出失败')
    } finally {
      setExporting(false)
    }
  }

  const handleResolveDemoInbox = (
    targetItems: Array<{ canonicalOUId: string; factId: string }>,
    accept: boolean,
  ) => {
    void accept
    const byFan = new Map<string, Set<string>>()
    for (const item of targetItems) {
      const set = byFan.get(item.canonicalOUId) ?? new Set<string>()
      set.add(item.factId)
      byFan.set(item.canonicalOUId, set)
    }
    setDemoDetails((prev) =>
      prev.map((d) => {
        const factIds = byFan.get(d.canonicalOUId)
        if (!factIds) return d
        return {
          ...d,
          pendingFacts: d.pendingFacts.filter((f) => !factIds.has(f.id)),
        }
      }),
    )
  }

  return (
    <div className="min-w-0 space-y-3">
      <PageHeader
        title="粉丝档案"
        description="粉丝手记、自填名片、约定待办、生日提醒与直播中控台实时联动"
        actions={
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            <Button
              variant={privacyMode ? 'secondary' : 'outline'}
              onClick={togglePrivacyMode}
            >
              {privacyMode ? (
                <EyeOff className="size-3.5 text-amber-500" />
              ) : (
                <Eye className="size-3.5" />
              )}
              {privacyMode ? '防露屏中' : '防露屏'}
            </Button>

            <Button
              variant="outline"
              onClick={() => setCardSettingsOpen(true)}
            >
              <IdCard className="size-3.5 text-primary" />
              名片邀请
              <Badge
                variant="secondary"
                size="xs"
                className="ml-1"
              >
                {enableSelfCard ? '开启' : '关闭'}
              </Badge>
            </Button>

            <Button
              variant="outline"
              onClick={() => setInboxDialogOpen(true)}
            >
              <Inbox className="size-3.5 text-[var(--brand)]" />
              情报审核
              {stats.pendingFactsCount > 0 ? (
                <Badge
                  size="xs"
                  className="ml-1 tabular-nums"
                >
                  {stats.pendingFactsCount}
                </Badge>
              ) : null}
            </Button>

            <Button
              variant="secondary"
              onClick={() => setExtractDialogOpen(true)}
            >
              <Sparkles className="size-3.5 text-[var(--brand)]" />
              直播挖掘
            </Button>

            <Button
              variant="outline"
              onClick={() => setCreateDialogOpen(true)}
            >
              <Plus className="size-3.5" />
              添加粉丝
            </Button>

            <SimpleTooltip content="导出全量粉丝档案 JSON 备份">
              <Button
                variant="outline"
                size="icon"
                aria-label="导出 JSON 备份"
                disabled={exporting}
                onClick={() => void handleExportBackup()}
              >
                {exporting ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Download className="size-3.5" />
                )}
              </Button>
            </SimpleTooltip>

            <SimpleTooltip content="刷新列表">
              <Button
                variant="outline"
                size="icon"
                aria-label="刷新列表"
                disabled={listQuery.isFetching}
                onClick={refreshList}
              >
                <RefreshCw className={`size-3.5 ${listQuery.isFetching ? 'animate-spin' : ''}`} />
              </Button>
            </SimpleTooltip>
          </div>
        }
      />

      {todayReminders.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3.5 py-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Cake className="size-4 shrink-0 text-rose-500" />
            <span className="font-semibold text-foreground">
              今天有 {todayReminders.length} 位粉丝生日 / 纪念日
            </span>
            <Badge
              variant="outline"
              size="xs"
              className="gap-1 text-muted-foreground"
            >
              <Lock className="size-2.5" />
              仅提醒主播
            </Badge>
            {todayReminders.map((r) => (
              <Button
                key={`today-${r.profileId}-${r.kind}-${r.title}`}
                size="xs"
                variant="outline"
                className="rounded-full"
                onClick={() => openDetail(r.canonicalOUId, r.uId)}
              >
                <span className="font-medium">{privacyMode ? '•••' : r.displayName}</span>
                <span className="text-muted-foreground">
                  {r.kind === 'birthday' ? '生日' : r.title}
                </span>
              </Button>
            ))}
          </div>
          <Button
            size="xs"
            variant="ghost"
            onClick={() => applyStatFilter('birthday')}
          >
            查看近期生日 →
          </Button>
        </div>
      ) : null}

      <div className="space-y-2 rounded-lg border border-border bg-card px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Button
              size="xs"
              variant={filter === 'starred' ? 'default' : 'ghost'}
              className="tabular-nums"
              onClick={() => applyStatFilter('starred')}
            >
              <Star className="size-3.5 fill-amber-400 text-amber-500" />
              重点 {stats.starredCount}
            </Button>
            <Button
              size="xs"
              variant={filter === 'todo' ? 'default' : 'ghost'}
              className="tabular-nums"
              onClick={() => applyStatFilter('todo')}
            >
              <ListTodo className="size-3.5 text-amber-500" />
              待办 {stats.openTodosCount}
            </Button>
            <Button
              size="xs"
              variant={filter === 'self' ? 'default' : 'ghost'}
              className="tabular-nums"
              onClick={() => applyStatFilter('self')}
            >
              <IdCard className="size-3.5 text-primary" />
              自填名片 {stats.selfSubmittedCount}
            </Button>
            <Button
              size="xs"
              variant={filter === 'birthday' ? 'default' : 'ghost'}
              className="tabular-nums"
              onClick={() => applyStatFilter('birthday')}
            >
              <Cake className="size-3.5 text-rose-500" />
              30天生日 {stats.upcomingBirthdays}
            </Button>
            <Button
              size="xs"
              variant={filter === 'pending' ? 'default' : 'ghost'}
              className="tabular-nums"
              onClick={() => applyStatFilter('pending')}
            >
              <AlertTriangle className="size-3.5 text-[var(--brand)]" />
              待确认 {stats.pendingFactsCount}
            </Button>
            <Button
              size="xs"
              variant={filter === 'guard' ? 'default' : 'ghost'}
              className="tabular-nums"
              onClick={() => applyStatFilter('guard')}
            >
              <Crown className="size-3.5 text-amber-500" />
              在舰 {stats.activeGuardsCount}
            </Button>
            <Button
              size="xs"
              variant={filter === 'dormant' ? 'default' : 'ghost'}
              className="tabular-nums"
              onClick={() => applyStatFilter('dormant')}
            >
              <History className="size-3.5 text-muted-foreground" />
              沉睡老粉 {stats.dormantOldFansCount}
            </Button>
            <Button
              size="xs"
              variant={filter === 'profiled' ? 'default' : 'ghost'}
              className="tabular-nums"
              onClick={() => applyStatFilter('profiled')}
            >
              <Users className="size-3.5 text-muted-foreground" />
              已建档 {stats.totalProfiles}
            </Button>
          </div>

          {reminders.length > 0 ? (
            <Button
              size="xs"
              variant="ghost"
              className="text-muted-foreground"
              onClick={() => setRemindersExpanded((v) => !v)}
            >
              <Cake className="size-3 text-amber-500" />
              近期节点 ({reminders.length})
              {remindersExpanded ? (
                <ChevronUp className="size-3" />
              ) : (
                <ChevronDown className="size-3" />
              )}
            </Button>
          ) : null}
        </div>

        {reminders.length > 0 && (remindersExpanded || reminders.length <= 5) ? (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-1.5">
            {visibleReminders.map((r) => (
              <Button
                key={`${r.profileId}-${r.kind}-${r.title}`}
                size="xs"
                variant="outline"
                onClick={() => openDetail(r.canonicalOUId, r.uId)}
              >
                <span className="font-medium text-foreground">
                  {privacyMode ? '•••' : r.displayName}
                </span>
                <span className="text-muted-foreground">
                  {r.kind === 'birthday'
                    ? '生日'
                    : r.years
                      ? `${r.title || '纪念日'} ${r.years}周年`
                      : r.title || '纪念日'}{' '}
                  {privacyMode && r.kind === 'birthday' ? '••/••' : r.dateLabel}
                </span>
                <Badge
                  variant={r.daysUntil === 0 ? 'default' : 'secondary'}
                  size="xs"
                  className="tabular-nums"
                >
                  {r.daysUntil === 0 ? '今天' : `${r.daysUntil}天后`}
                </Badge>
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Tabs
          value={filter === 'profiled' ? 'all' : filter}
          onValueChange={(v) => {
            setFilter(v as FilterType)
            setPage(1)
          }}
          className="max-w-full min-w-0 overflow-x-auto scrollbar-thin xl:w-auto"
        >
          <TabsList>
            <TabsTrigger value="all">全部</TabsTrigger>
            <TabsTrigger value="starred">重点</TabsTrigger>
            <TabsTrigger value="todo">有待办</TabsTrigger>
            <TabsTrigger value="self">自填名片</TabsTrigger>
            <TabsTrigger value="birthday">近期生日</TabsTrigger>
            <TabsTrigger value="pending">待确认</TabsTrigger>
            <TabsTrigger value="guard">在舰</TabsTrigger>
            <TabsTrigger value="dormant">沉睡</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className="pl-8"
            placeholder="搜索称呼、昵称、喜好、标签、备注或 UID..."
          />
        </div>

        <Select
          value={stageFilter}
          onValueChange={(v) => {
            if (v) {
              setStageFilter(v)
              setPage(1)
            }
          }}
        >
          <SelectTrigger className="w-32">
            <SelectValue placeholder="关系阶段" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">全部阶段</SelectItem>
            {FAN_RELATION_STAGES.filter((s) => s.value).map((st) => (
              <SelectItem
                key={st.value}
                value={st.value}
              >
                {st.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={tagFilter}
          onValueChange={(v) => {
            if (v) {
              setTagFilter(v)
              setPage(1)
            }
          }}
        >
          <SelectTrigger className="w-36">
            <SelectValue placeholder="标签筛选" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">全部标签</SelectItem>
            {allTags.map((t) => (
              <SelectItem
                key={t.tag}
                value={t.tag}
              >
                {t.tag} ({t.count})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={sort}
          onValueChange={(v) => {
            if (v) {
              setSort(v as SortType)
              setPage(1)
            }
          }}
        >
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="lastActive">最近活跃</SelectItem>
            <SelectItem value="price">累计消费</SelectItem>
            <SelectItem value="lives">参与场次</SelectItem>
            <SelectItem value="interacts">累计互动</SelectItem>
            <SelectItem value="birthday">生日临近</SelectItem>
            <SelectItem value="updated">最近编辑</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {selectedOuids.size > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/40 bg-primary/5 px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold tabular-nums text-foreground">
              已选择 {selectedOuids.size} 位粉丝
            </span>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => toggleSelectPage(true)}
            >
              全选当页
            </Button>
            <Button
              size="xs"
              variant="ghost"
              className="text-muted-foreground"
              onClick={() => setSelectedOuids(new Set())}
            >
              <X className="size-3" />
              取消选择
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="xs"
              variant="secondary"
              disabled={batchSubmitting}
              onClick={() => void runBatchUpdate({ isStarred: true })}
            >
              <Star className="size-3 fill-amber-400 text-amber-500" />
              批量星标
            </Button>
            <Button
              size="xs"
              variant="outline"
              disabled={batchSubmitting}
              onClick={() => void runBatchUpdate({ isStarred: false })}
            >
              取消星标
            </Button>

            <Select
              value={batchStageValue}
              onValueChange={handleBatchStageChange}
            >
              <SelectTrigger className="w-32">
                <SelectValue placeholder="批量设阶段..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__keep__">批量设阶段...</SelectItem>
                {FAN_RELATION_STAGES.filter((s) => s.value).map((st) => (
                  <SelectItem
                    key={st.value}
                    value={st.value}
                  >
                    设为：{st.label}
                  </SelectItem>
                ))}
                <SelectItem value="__clear__">清除阶段分级</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1">
              <Input
                value={batchTagInput}
                onChange={(e) => setBatchTagInput(e.target.value)}
                className="w-36"
                placeholder="输入标签回车添加..."
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleBatchAddTag()
                  }
                }}
              />
              <Button
                size="xs"
                variant="secondary"
                disabled={!batchTagInput.trim() || batchSubmitting}
                onClick={handleBatchAddTag}
              >
                <Tag className="size-3" />
                加标签
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <SurfaceCard
        padding="none"
        className="overflow-hidden"
      >
        {items.length > 0 ? (
          <div className="flex-between border-b border-border bg-muted/20 px-4 py-2 text-[11px] text-muted-foreground">
            <label className="flex cursor-pointer items-center gap-2 select-none">
              <Checkbox
                checked={allPageSelected}
                onCheckedChange={(v) => toggleSelectPage(Boolean(v))}
              />
              <span>本页全选</span>
            </label>
            <span className="tabular-nums">共 {total} 位粉丝</span>
          </div>
        ) : null}

        {listQuery.isPending && !listData ? (
          <div className="space-y-2 p-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton
                key={i}
                className="h-14 rounded-md"
              />
            ))}
          </div>
        ) : items.length > 0 ? (
          <div className="divide-y divide-border">
            {items.map((fan) => (
              <FanListRow
                key={fan.canonicalOUId}
                fan={fan}
                selected={selectedOuids.has(fan.canonicalOUId)}
                privacyMode={privacyMode}
                birthdayRevealed={Boolean(revealedBirthdays[fan.canonicalOUId])}
                formatBirthday={formatBirthday}
                formatPrice={formatPrice}
                onOpen={() => openDetail(fan.canonicalOUId, fan.uId)}
                onToggleSelect={(c) => toggleRowSelect(fan.canonicalOUId, c)}
                onToggleStar={() => void handleToggleStar(fan)}
                onToggleBirthday={() => toggleRevealBirthday(fan.canonicalOUId)}
              />
            ))}
          </div>
        ) : (
          <div className="p-10">
            <Empty description="暂无符合条件的粉丝，直播收到互动后会自动聚合，也可点击右上角「添加粉丝」提前建档" />
          </div>
        )}
      </SurfaceCard>

      {total > PAGE_SIZE ? (
        <div className="flex-between pt-1 text-xs text-muted-foreground">
          <span className="tabular-nums">
            第 {page} / {totalPages} 页 · 共 {total} 位粉丝
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              size="xs"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              上一页
            </Button>
            <Button
              size="xs"
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              下一页
            </Button>
          </div>
        </div>
      ) : null}

      <FanProfileDetailSheet
        isDemoMode={isDemoMode}
        streamerName={account?.name || 'VTsuru 主播'}
        openPoints={() => void navigate({ to: '/manage/point' })}
        openLive={(id) => void navigate({ to: '/manage/live/$id', params: { id } })}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        ouid={selectedOuid}
        uid={selectedUid}
        hasPrev={selectedIndex > 0}
        hasNext={selectedIndex >= 0 && selectedIndex < items.length - 1}
        privacyMode={privacyMode}
        onTogglePrivacy={togglePrivacyMode}
        formatBirthday={formatBirthday}
        formatPrice={formatPrice}
        demoDetails={demoDetails}
        onUpdateDemoDetail={(nextDetail) =>
          setDemoDetails((prev) =>
            prev.map((d) => (d.canonicalOUId === nextDetail.canonicalOUId ? nextDetail : d)),
          )
        }
        onUpdated={refreshList}
        onPrev={() => stepDetail(-1)}
        onNext={() => stepDetail(1)}
      />

      <CreateManualFanDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onCreated={(created) => {
          if (isDemoMode) {
            setDemoDetails((prev) => [created, ...prev])
          } else {
            refreshList()
          }
          openDetail(created.canonicalOUId, created.uId)
        }}
      />

      <PendingFactsInboxDialog
        open={inboxDialogOpen}
        onOpenChange={setInboxDialogOpen}
        privacyMode={privacyMode}
        demoInbox={demoInbox}
        onResolveDemo={handleResolveDemoInbox}
        onChanged={refreshList}
        onOpenFan={(ouid, uid) => {
          setInboxDialogOpen(false)
          openDetail(ouid, uid)
        }}
      />

      <FanCardSettingsDialog
        open={cardSettingsOpen}
        onOpenChange={setCardSettingsOpen}
        enableSelfCard={enableSelfCard}
        selfCardPrompt={selfCardPrompt}
        onSaved={(payload) => {
          if (isDemoMode) setDemoCardSettings(payload)
          else refreshList()
        }}
      />

      <ExtractLiveFactsDialog
        open={extractDialogOpen}
        onOpenChange={setExtractDialogOpen}
        onChanged={refreshList}
      />
    </div>
  )
}
