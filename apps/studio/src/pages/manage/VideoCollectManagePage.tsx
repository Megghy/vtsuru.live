import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type {
  PostApiVideoCollectDeleteParams,
  PostApiVideoCollectFinishParams,
  RequestVideoTable,
  ResponseVideoCollectModel,
} from '@vtsuru/api/generated'
import {
  getVideoCollectLifecycleLabel,
  getVideoCollectLifecycleState,
  getVideoCollectLifecycleTone,
} from '@vtsuru/shared'
import {
  Button,
  confirm,
  CopyButton,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Empty,
  Input,
  PageHeader,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  Skeleton,
  StatMetric,
  StatusBadge,
  SurfaceCard,
  Switch,
  toast,
} from '@vtsuru/ui'
import {
  ChevronRight,
  Clock,
  Edit3,
  ExternalLink,
  FolderOpen,
  MoreVertical,
  Plus,
  Power,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  Video,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioGet, studioPost, updateEnableFunctions } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { getStudioOrigin } from './_helpers'
import {
  demoCreateTable,
  demoDeleteTable,
  demoFinishTable,
  demoUpdateTable,
  getDemoTables,
} from './video-collect/demoStore'
import { formatDateTime } from './video-collect/utils'
import { VideoCollectFormDialog } from './video-collect/VideoCollectFormDialog'
import { VideoCollectShareDialog } from './video-collect/VideoCollectShareDialog'

type StatusFilter = 'all' | 'active' | 'finished'

function isTableActive(table: ResponseVideoCollectModel): boolean {
  return getVideoCollectLifecycleState(table) !== 'finished'
}

export default function VideoCollectManagePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { account, isDemoMode, patchLocalSettings } = useAccount()

  const [demoTables, setDemoTables] = useState<ResponseVideoCollectModel[]>(() => getDemoTables())
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')

  const [createOpen, setCreateOpen] = useState(false)
  const [editTable, setEditTable] = useState<ResponseVideoCollectModel | null>(null)
  const [shareTable, setShareTable] = useState<ResponseVideoCollectModel | null>(null)
  const [isMutating, setIsMutating] = useState(false)

  const moduleEnabled = (account?.settings.enableFunctions ?? []).includes('VideoCollect')
  const origin = getStudioOrigin()
  const publicIndexUrl = account?.name
    ? `${origin}/@${encodeURIComponent(account.name)}/video-collect`
    : ''

  const tablesQuery = useQuery({
    queryKey: ['video-collect', 'all', account?.id ?? 0],
    queryFn: async () => {
      const data = await studioGet<ResponseVideoCollectModel[]>('/api/video-collect/get-all')
      return Array.isArray(data) ? data : []
    },
    enabled: !isDemoMode && Boolean(account?.id),
    staleTime: 20_000,
  })

  const videoTables = useMemo(
    () => (isDemoMode ? demoTables : (tablesQuery.data ?? [])),
    [isDemoMode, demoTables, tablesQuery.data],
  )
  const isLoading = !isDemoMode && tablesQuery.isPending

  const activeTables = useMemo(() => videoTables.filter(isTableActive), [videoTables])
  const totalVideoCount = useMemo(
    () => videoTables.reduce((sum, t) => sum + t.videoCount, 0),
    [videoTables],
  )

  const filteredTables = useMemo(() => {
    const search = keyword.trim().toLowerCase()
    return videoTables
      .filter((table) => {
        if (statusFilter === 'active' && !isTableActive(table)) return false
        if (statusFilter === 'finished' && isTableActive(table)) return false
        if (!search) return true
        return `${table.name} ${table.description} ${table.shortId}`.toLowerCase().includes(search)
      })
      .toSorted(
        (a, b) => Number(isTableActive(b)) - Number(isTableActive(a)) || b.createAt - a.createAt,
      )
  }, [videoTables, statusFilter, keyword])

  const editInitialValue = useMemo<RequestVideoTable | undefined>(() => {
    if (!editTable) return undefined
    return {
      id: editTable.id,
      name: editTable.name,
      description: editTable.description,
      startAt: editTable.startAt,
      endAt: editTable.endAt,
      maxVideoCount: editTable.maxVideoCount,
      minVideoDuration: editTable.minVideoDuration,
      maxVideoDuration: editTable.maxVideoDuration,
      allowedPartitions: [...(editTable.allowedPartitions ?? [])],
      allowUnregisteredUser: editTable.allowUnregisteredUser,
      maxVideoPerUser: editTable.maxVideoPerUser,
      requireDescription: editTable.requireDescription,
      duplicatePolicy: editTable.duplicatePolicy,
    }
  }, [editTable])

  const handleToggleModule = async (enabled: boolean) => {
    const current = account?.settings.enableFunctions ?? []
    const next = enabled
      ? Array.from(new Set([...current, 'VideoCollect']))
      : current.filter((item) => item !== 'VideoCollect')
    try {
      await updateEnableFunctions(next, isDemoMode)
      patchLocalSettings('enableFunctions', next)
      toast.success(enabled ? '已开启视频征集公开展示入口' : '已隐藏视频征集公开入口')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '切换功能状态失败')
    }
  }

  const handleCreate = async (model: RequestVideoTable) => {
    setIsMutating(true)
    try {
      if (isDemoMode) {
        demoCreateTable(model)
        setDemoTables(getDemoTables())
      } else {
        const created = await studioPost<ResponseVideoCollectModel>(
          '/api/video-collect/create',
          model satisfies RequestVideoTable,
        )
        queryClient.setQueryData<ResponseVideoCollectModel[]>(
          ['video-collect', 'all', account?.id ?? 0],
          (prev) => [created, ...(prev ?? [])],
        )
      }
      setCreateOpen(false)
      toast.success('征集已创建')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '创建失败')
    } finally {
      setIsMutating(false)
    }
  }

  const handleUpdate = async (model: RequestVideoTable) => {
    if (!editTable) return
    setIsMutating(true)
    try {
      const payload = { ...model, id: editTable.id }
      if (isDemoMode) {
        demoUpdateTable(payload)
        setDemoTables(getDemoTables())
      } else {
        const updated = await studioPost<ResponseVideoCollectModel>(
          '/api/video-collect/update',
          payload satisfies RequestVideoTable,
        )
        queryClient.setQueryData<ResponseVideoCollectModel[]>(
          ['video-collect', 'all', account?.id ?? 0],
          (prev) => (prev ?? []).map((t) => (t.id === editTable.id ? updated : t)),
        )
      }
      setEditTable(null)
      toast.success('征集规则已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新失败')
    } finally {
      setIsMutating(false)
    }
  }

  const handleToggleFinish = async (table: ResponseVideoCollectModel) => {
    const finish = !table.isFinish
    try {
      if (isDemoMode) {
        demoFinishTable(table.id, finish)
        setDemoTables(getDemoTables())
      } else {
        await studioPost('/api/video-collect/finish', undefined, {
          params: { id: table.id, finish } satisfies PostApiVideoCollectFinishParams,
        })
        queryClient.setQueryData<ResponseVideoCollectModel[]>(
          ['video-collect', 'all', account?.id ?? 0],
          (prev) => (prev ?? []).map((t) => (t.id === table.id ? { ...t, isFinish: finish } : t)),
        )
      }
      toast.success(finish ? '征集已结束' : '征集已重新开启')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败')
    }
  }

  const handleDelete = async (table: ResponseVideoCollectModel) => {
    const ok = await confirm({
      title: '删除视频征集',
      description: `确定删除“${table.name}”吗？此操作无法撤销。`,
      confirmText: '确定删除',
      destructive: true,
    })
    if (!ok) return
    try {
      if (isDemoMode) {
        demoDeleteTable(table.id)
        setDemoTables(getDemoTables())
      } else {
        await studioPost('/api/video-collect/delete', undefined, {
          params: { id: table.id } satisfies PostApiVideoCollectDeleteParams,
        })
        queryClient.setQueryData<ResponseVideoCollectModel[]>(
          ['video-collect', 'all', account?.id ?? 0],
          (prev) => (prev ?? []).filter((t) => t.id !== table.id),
        )
      }
      toast.success('征集已删除')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="视频征集"
        description="征集活动管理与投稿审核，支持规则过滤、收藏夹导入及多模式直播鉴赏。"
        badge={
          <StatusBadge tone={moduleEnabled ? 'success' : 'neutral'}>
            {moduleEnabled ? '公开页已开启' : '公开页已隐藏'}
          </StatusBadge>
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 h-control-sm">
              <span className="text-xs text-muted-foreground">公开入口</span>
              <Switch
                size="sm"
                checked={moduleEnabled}
                onCheckedChange={(checked) => void handleToggleModule(checked)}
              />
            </div>

            {publicIndexUrl ? (
              <CopyButton
                text={publicIndexUrl}
                label="复制公开展示页"
                toastMessage="公开展示页链接已复制"
              />
            ) : null}

            <Button
              type="button"
              variant="outline"
              disabled={tablesQuery.isFetching}
              onClick={() => {
                if (isDemoMode) {
                  setDemoTables(getDemoTables())
                  toast.success('演示数据已刷新')
                } else {
                  void tablesQuery.refetch()
                }
              }}
            >
              <RefreshCw className="size-3.5" />
              刷新
            </Button>

            <Button
              type="button"
              variant="brand"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-3.5" />
              新建征集
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div
          role="button"
          tabIndex={0}
          onClick={() => setStatusFilter('all')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              setStatusFilter('all')
            }
          }}
          className="cursor-pointer text-left"
        >
          <StatMetric
            label="全部征集"
            value={videoTables.length}
            icon={<FolderOpen className="size-4" />}
            className={
              statusFilter === 'all' ? 'border-brand bg-brand-soft/20' : 'hover:border-brand/40'
            }
          />
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => setStatusFilter('active')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              setStatusFilter('active')
            }
          }}
          className="cursor-pointer text-left"
        >
          <StatMetric
            label="进行中 / 开放中"
            value={activeTables.length}
            icon={<Clock className="size-4 text-emerald-500" />}
            className={
              statusFilter === 'active' ? 'border-brand bg-brand-soft/20' : 'hover:border-brand/40'
            }
          />
        </div>

        <StatMetric
          label="累计征集视频"
          value={totalVideoCount}
          icon={<Video className="size-4 text-brand" />}
        />
      </div>

      <SurfaceCard
        padding="sm"
        className="flex-between flex-wrap gap-2.5"
      >
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索征集名称、说明或短码..."
            className="pl-8"
          />
        </div>

        <div className="w-full sm:w-44">
          <Select
            value={statusFilter}
            onValueChange={(val) => {
              if (val) setStatusFilter(val as StatusFilter)
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value="active">仅进行中 / 开放中</SelectItem>
              <SelectItem value="finished">仅已结束</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </SurfaceCard>

      {isLoading && videoTables.length === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-24 rounded-lg" />
          <Skeleton className="h-24 rounded-lg" />
          <Skeleton className="h-24 rounded-lg" />
        </div>
      ) : filteredTables.length === 0 ? (
        <SurfaceCard
          padding="lg"
          className="py-10"
        >
          <Empty
            icon={<Video className="size-7" />}
            title={videoTables.length === 0 ? '暂无视频征集活动' : '没有符合条件的征集'}
            description={
              videoTables.length === 0
                ? '创建征集活动后，观众即可通过专属链接投稿 B 站视频。'
                : '可尝试清空搜索词或切换状态筛选。'
            }
            action={
              videoTables.length === 0 ? (
                <Button
                  type="button"
                  variant="brand"
                  onClick={() => setCreateOpen(true)}
                >
                  立即创建第一个征集
                </Button>
              ) : undefined
            }
          />
        </SurfaceCard>
      ) : (
        <div className="space-y-2.5">
          {filteredTables.map((table) => {
            const lifecycle = getVideoCollectLifecycleState(table)
            const label = getVideoCollectLifecycleLabel(lifecycle)
            const tone = getVideoCollectLifecycleTone(lifecycle)
            const pct = table.maxVideoCount
              ? Math.min(100, Math.round((table.videoCount / table.maxVideoCount) * 100))
              : 0
            const shareUrl = `${origin}/video-collect/${table.shortId}`

            return (
              <div
                key={table.id}
                role="button"
                tabIndex={0}
                onClick={() =>
                  void navigate({
                    to: '/manage/video-collect/$id',
                    params: { id: table.id },
                  })
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    void navigate({
                      to: '/manage/video-collect/$id',
                      params: { id: table.id },
                    })
                  }
                }}
                className="p-3 rounded-lg border border-border bg-card/60 hover:bg-muted/40 cursor-pointer transition-colors flex-between flex-wrap gap-3 text-left"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <StatusBadge tone={tone}>{label}</StatusBadge>
                    <SimpleTooltip content={table.name}>
                      <strong className="text-sm font-semibold truncate text-foreground hover:text-brand transition-colors">
                        {table.name}
                      </strong>
                    </SimpleTooltip>
                  </div>
                  <SimpleTooltip content={table.description || ''}>
                    <p className="text-xs text-muted-foreground line-clamp-1">
                      {table.description || '未填写征集说明'}
                    </p>
                  </SimpleTooltip>
                </div>

                <div className="flex items-center justify-between sm:justify-end flex-wrap gap-3 sm:gap-6 text-xs text-muted-foreground min-w-0 w-full sm:w-auto sm:shrink-0">
                  <div className="min-w-0">
                    <div className="text-[11px]">
                      {lifecycle === 'upcoming' ? '开放时间' : '截止时间'}
                    </div>
                    <div className="font-mono tabular-nums text-xs text-foreground mt-0.5">
                      {formatDateTime(lifecycle === 'upcoming' ? table.startAt : table.endAt)}
                    </div>
                  </div>

                  <div className="w-24 sm:w-28 space-y-1 shrink-0">
                    <div className="flex-between text-[11px]">
                      <span>名额占用</span>
                      <strong className="font-mono tabular-nums text-foreground">
                        {table.videoCount} / {table.maxVideoCount}
                      </strong>
                    </div>
                    <Progress
                      value={pct}
                      className="h-1.5"
                    />
                  </div>

                  <div
                    className="flex items-center gap-1 ml-auto sm:ml-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <CopyButton
                      text={shareUrl}
                      size="xs"
                      label="链接"
                      toastMessage="已复制投稿页面链接"
                    />

                    <SimpleTooltip content="分享二维码">
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="outline"
                        aria-label="分享二维码"
                        onClick={() => setShareTable(table)}
                      >
                        <QrCode className="size-3.5" />
                      </Button>
                    </SimpleTooltip>

                    <SimpleTooltip content="打开结果展示与鉴赏工作台">
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        aria-label="查看展示结果页"
                        onClick={() =>
                          void navigate({
                            to: '/video-collect/list/$id',
                            params: { id: table.id },
                          })
                        }
                      >
                        <ExternalLink className="size-3.5" />
                        结果
                      </Button>
                    </SimpleTooltip>

                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            aria-label="更多操作"
                          >
                            <MoreVertical className="size-3.5" />
                          </Button>
                        }
                      />
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setEditTable(table)}>
                          <Edit3 className="size-3.5" />
                          编辑规则
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => void handleToggleFinish(table)}>
                          <Power className="size-3.5" />
                          {isTableActive(table) ? '结束征集' : '重新开启'}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => void handleDelete(table)}
                        >
                          <Trash2 className="size-3.5" />
                          删除征集
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>

                    <ChevronRight className="size-4 text-muted-foreground ml-0.5 hidden sm:inline" />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <VideoCollectFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="新建视频征集"
        loading={isMutating}
        isDemoMode={isDemoMode}
        onSubmit={handleCreate}
      />

      <VideoCollectFormDialog
        open={Boolean(editTable)}
        onOpenChange={(open) => {
          if (!open) setEditTable(null)
        }}
        title="编辑视频征集规则"
        initialValue={editInitialValue}
        loading={isMutating}
        isDemoMode={isDemoMode}
        onSubmit={handleUpdate}
      />

      <VideoCollectShareDialog
        open={Boolean(shareTable)}
        onOpenChange={(open) => {
          if (!open) setShareTable(null)
        }}
        shareUrl={shareTable ? `${origin}/video-collect/${shareTable.shortId}` : ''}
        tableName={shareTable?.name ?? ''}
      />
    </div>
  )
}
