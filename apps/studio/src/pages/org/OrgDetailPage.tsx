import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from '@tanstack/react-router'
import {
  OrgMemberRoles,
  type OrgInfoModel,
  type ResponseOrgStreamerModel,
} from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Popconfirm,
  SimpleTooltip,
  Spin,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { ArrowLeft, Building2, LogOut, Pencil, Radio, RefreshCw, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'

import { useAccount } from '../../auth/useAccount'
import { ManageAuthGate } from '../../layout/ManageAuthGate'
import { orgDissolve, orgGetInfo, orgGetStreamers, orgLeave, orgUpdate } from './api'
import { OrgAnalyzeTab } from './OrgAnalyzeTab'
import { OrgAuditTab } from './OrgAuditTab'
import { OrgLivesTab } from './OrgLivesTab'
import { OrgMembersTab } from './OrgMembersTab'
import { OrgOrdersTab } from './OrgOrdersTab'
import { OrgPointsTab } from './OrgPointsTab'
import { OrgStreamersTab } from './OrgStreamersTab'
import {
  createDemoOrgs,
  createDemoStreamers,
  roleLabel,
  VALID_ORG_TABS,
  type OrgTab,
  type StreamerOption,
} from './types'

function resolveInitialOrgTab(): OrgTab {
  if (typeof window === 'undefined') return 'analyze'
  const raw = new URLSearchParams(window.location.search).get('tab')?.trim() ?? ''
  if (raw === 'shipping') return 'orders'
  return VALID_ORG_TABS.has(raw as OrgTab) ? (raw as OrgTab) : 'analyze'
}

export function OrgDetailPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const params = useParams({ strict: false }) as { orgId?: string }
  const orgId = Number(params.orgId || 0)
  const { account, isDemoMode, isLoading: accountLoading } = useAccount()
  const isLoggedIn = Boolean(account) || isDemoMode

  const [activeTab, setActiveTab] = useState<OrgTab>(resolveInitialOrgTab)
  const [refreshTick, setRefreshTick] = useState(0)
  const [includeAllStreamers, setIncludeAllStreamers] = useState(false)

  const [showEditModal, setShowEditModal] = useState(false)
  const [editName, setEditName] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  const [showDissolveDialog, setShowDissolveDialog] = useState(false)
  const [dissolveInput, setDissolveInput] = useState('')
  const [dissolving, setDissolving] = useState(false)

  const orgQuery = useQuery<OrgInfoModel>({
    queryKey: ['org', orgId, 'info', refreshTick, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) {
        return createDemoOrgs().find((o) => o.id === orgId) ?? createDemoOrgs()[0]!
      }
      return orgGetInfo(orgId)
    },
    enabled: isLoggedIn && orgId > 0,
    staleTime: 20_000,
  })

  const orgInfo = orgQuery.data ?? null
  const myRole = orgInfo?.role ?? OrgMemberRoles.Member
  const isOrgAdmin = myRole === OrgMemberRoles.Owner || myRole === OrgMemberRoles.Admin
  const canViewRevenue = isOrgAdmin || Boolean(orgInfo?.canViewRevenue)

  const streamersQuery = useQuery<ResponseOrgStreamerModel[]>({
    queryKey: [
      'org',
      orgId,
      'streamers',
      isOrgAdmin && includeAllStreamers,
      refreshTick,
      isDemoMode,
    ],
    queryFn: async () => {
      if (isDemoMode) {
        const list = createDemoStreamers()
        return isOrgAdmin && includeAllStreamers ? list : list.filter((s) => s.status === 1)
      }
      return orgGetStreamers(orgId, {
        includeAll: isOrgAdmin && includeAllStreamers ? true : undefined,
      })
    },
    enabled: isLoggedIn && orgId > 0 && Boolean(orgInfo),
    staleTime: 20_000,
  })

  const streamers = useMemo(() => streamersQuery.data ?? [], [streamersQuery.data])
  const activeStreamersCount = useMemo(
    () => streamers.filter((s) => s.status === 1).length,
    [streamers],
  )
  const streamerOptions = useMemo<StreamerOption[]>(
    () =>
      streamers
        .filter((s) => s.status === 1)
        .map((s) => ({ label: s.streamer.name, value: s.streamer.id })),
    [streamers],
  )
  const pointManagedOptions = useMemo<StreamerOption[]>(
    () =>
      streamers
        .filter((s) => s.status === 1 && s.allowPointManage !== false)
        .map((s) => ({ label: s.streamer.name, value: s.streamer.id })),
    [streamers],
  )

  const canManagePoints = isOrgAdmin || pointManagedOptions.length > 0

  const visibleTabs = useMemo(() => {
    const base: Array<{ value: OrgTab; label: string }> = [
      { value: 'analyze', label: '数据分析' },
      { value: 'lives', label: '直播记录' },
      { value: 'streamers', label: '主播管理' },
      { value: 'members', label: '成员管理' },
    ]
    if (canManagePoints) {
      base.push({ value: 'points', label: '积分管理' }, { value: 'orders', label: '订单管理' })
    }
    if (isOrgAdmin) {
      base.push({ value: 'audit', label: '操作审计' })
    }
    return base
  }, [canManagePoints, isOrgAdmin])

  const effectiveTab: OrgTab = visibleTabs.some((t) => t.value === activeTab)
    ? activeTab
    : 'analyze'

  const handleTabChange = (nextVal: string) => {
    const next: OrgTab = VALID_ORG_TABS.has(nextVal as OrgTab) ? (nextVal as OrgTab) : 'analyze'
    setActiveTab(next)
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      url.searchParams.set('tab', next)
      window.history.replaceState(null, '', url.pathname + url.search + url.hash)
    }
  }

  const handleSaveOrgInfo = async (e: FormEvent) => {
    e.preventDefault()
    const name = editName.trim()
    if (!name) {
      toast.warning('请输入组织名称')
      return
    }
    setSavingEdit(true)
    try {
      const desc = editDesc.trim() || null
      if (isDemoMode) {
        queryClient.setQueryData<OrgInfoModel>(
          ['org', orgId, 'info', refreshTick, isDemoMode],
          (prev) => (prev ? { ...prev, name, description: desc } : prev),
        )
      } else {
        await orgUpdate(orgId, { name, description: desc })
        await orgQuery.refetch()
      }
      toast.success('组织信息已更新')
      setShowEditModal(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新组织信息失败')
    } finally {
      setSavingEdit(false)
    }
  }

  const handleLeaveOrg = async () => {
    try {
      if (!isDemoMode) {
        await orgLeave(orgId)
      }
      toast.success('已退出组织')
      void navigate({ to: '/org' })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '退出组织失败')
    }
  }

  const handleDissolveOrg = async () => {
    if (!orgInfo || dissolveInput.trim() !== orgInfo.name) return
    setDissolving(true)
    try {
      if (!isDemoMode) {
        await orgDissolve(orgId)
      }
      toast.success('组织已解散')
      setShowDissolveDialog(false)
      void navigate({ to: '/org' })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '解散组织失败')
    } finally {
      setDissolving(false)
    }
  }

  if (!accountLoading && !isLoggedIn) {
    return <ManageAuthGate />
  }

  if (orgId <= 0) {
    return (
      <Alert variant="destructive">
        <AlertTitle>无效组织 ID</AlertTitle>
        <AlertDescription className="flex-between gap-2">
          <span>请从组织列表进入有效组织。</span>
          <Button
            variant="outline"
            onClick={() => void navigate({ to: '/org' })}
          >
            返回组织列表
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  if (orgQuery.error) {
    return (
      <Card>
        <CardContent className="p-4 space-y-3">
          <Alert variant="destructive">
            <AlertTitle>无法访问该组织</AlertTitle>
            <AlertDescription>
              {orgQuery.error instanceof Error ? orgQuery.error.message : '加载组织信息失败'}
            </AlertDescription>
          </Alert>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => void navigate({ to: '/org' })}
            >
              <ArrowLeft className="size-3.5" />
              返回组织列表
            </Button>
            <Button
              variant="outline"
              onClick={() => void orgQuery.refetch()}
            >
              <RefreshCw className="size-3.5" />
              重试
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (orgQuery.isLoading && !orgInfo) {
    return (
      <div className="py-16 flex-center">
        <Spin />
      </div>
    )
  }

  if (!orgInfo) return null

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4 space-y-3.5">
          <header className="flex-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <SimpleTooltip content="返回组织列表">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="返回组织列表"
                  className="rounded-full text-muted-foreground shrink-0"
                  onClick={() => void navigate({ to: '/org' })}
                >
                  <ArrowLeft className="size-4" />
                </Button>
              </SimpleTooltip>

              <div className="size-10 rounded-lg bg-primary/10 text-primary flex-center shrink-0">
                <Building2 className="size-5" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-base font-semibold text-foreground truncate m-0">
                    {orgInfo.name}
                  </h1>
                  {isOrgAdmin ? (
                    <SimpleTooltip content="编辑组织信息">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label="编辑组织信息"
                        className="rounded-full text-muted-foreground"
                        onClick={() => {
                          setEditName(orgInfo.name)
                          setEditDesc(orgInfo.description ?? '')
                          setShowEditModal(true)
                        }}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                    </SimpleTooltip>
                  ) : null}
                </div>
                {orgInfo.description ? (
                  <p className="text-xs text-muted-foreground truncate max-w-xl m-0 mt-0.5">
                    {orgInfo.description}
                  </p>
                ) : null}
                <span className="text-[11px] text-muted-foreground font-mono">ID: {orgId}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {myRole !== OrgMemberRoles.Owner ? (
                <Popconfirm
                  title="确定要退出该组织吗？"
                  description="退出后若你同时是签约主播，授权也将一并解除。"
                  confirmText="确认退出"
                  destructive
                  onConfirm={handleLeaveOrg}
                >
                  <Button
                    variant="outline"
                    className="text-destructive border-destructive/30 hover:bg-destructive/10"
                  >
                    <LogOut className="size-3.5" />
                    退出组织
                  </Button>
                </Popconfirm>
              ) : (
                <Button
                  variant="outline"
                  className="text-destructive border-destructive/30 hover:bg-destructive/10"
                  onClick={() => {
                    setDissolveInput('')
                    setShowDissolveDialog(true)
                  }}
                >
                  <Trash2 className="size-3.5" />
                  解散组织
                </Button>
              )}

              <Button
                variant="outline"
                disabled={orgQuery.isFetching || streamersQuery.isFetching}
                onClick={() => setRefreshTick((t) => t + 1)}
              >
                <RefreshCw
                  className={
                    orgQuery.isFetching || streamersQuery.isFetching
                      ? 'size-3.5 animate-spin'
                      : 'size-3.5'
                  }
                />
                刷新
              </Button>
            </div>
          </header>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-border/60 text-xs">
            <div className="space-y-0.5">
              <span className="text-[11px] text-muted-foreground block">我的角色</span>
              <div className="flex items-center gap-1.5 flex-wrap">
                <Badge
                  variant="brand"
                  size="xs"
                >
                  {roleLabel(orgInfo.role)}
                </Badge>
                {orgInfo.role === OrgMemberRoles.Member && orgInfo.canViewRevenue ? (
                  <Badge
                    variant="secondary"
                    size="xs"
                  >
                    营收可见
                  </Badge>
                ) : null}
              </div>
            </div>

            <div className="space-y-0.5">
              <span className="text-[11px] text-muted-foreground block">创建者</span>
              <span className="font-medium text-foreground">
                {orgInfo.ownerName || `UID ${orgInfo.ownerUserId}`}
              </span>
            </div>

            <div className="space-y-0.5">
              <span className="text-[11px] text-muted-foreground block">签约主播</span>
              <div className="flex items-center gap-2 font-mono tabular-nums">
                <span className="font-semibold text-foreground">
                  {orgInfo.streamerCount ?? activeStreamersCount}
                </span>
                {(orgInfo.liveStreamerCount ?? 0) > 0 ? (
                  <StatusBadge tone="success">
                    <Radio className="size-3" />
                    {orgInfo.liveStreamerCount} 在播
                  </StatusBadge>
                ) : null}
              </div>
            </div>

            <div className="space-y-0.5">
              <span className="text-[11px] text-muted-foreground block">组织成员</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {orgInfo.memberCount ?? '-'}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs
        value={effectiveTab}
        onValueChange={(v) => handleTabChange(String(v))}
        className="w-full space-y-3.5"
      >
        <div className="overflow-x-auto scrollbar-thin pb-0.5">
          <TabsList className="w-max">
            {visibleTabs.map((item) => (
              <TabsTrigger
                key={item.value}
                value={item.value}
              >
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="analyze">
          <OrgAnalyzeTab
            orgId={orgId}
            canViewRevenue={canViewRevenue}
            refreshTick={refreshTick}
          />
        </TabsContent>

        <TabsContent value="lives">
          <OrgLivesTab
            orgId={orgId}
            canViewRevenue={canViewRevenue}
            streamerOptions={streamerOptions}
            refreshTick={refreshTick}
          />
        </TabsContent>

        <TabsContent value="streamers">
          <OrgStreamersTab
            orgId={orgId}
            isOrgAdmin={isOrgAdmin}
            canViewRevenue={canViewRevenue}
            streamers={streamers}
            streamersLoading={streamersQuery.isLoading}
            streamersError={
              streamersQuery.error instanceof Error ? streamersQuery.error.message : null
            }
            includeAll={includeAllStreamers}
            onIncludeAllChange={setIncludeAllStreamers}
            onReloadStreamers={() => void streamersQuery.refetch()}
            refreshTick={refreshTick}
          />
        </TabsContent>

        <TabsContent value="members">
          <OrgMembersTab
            orgId={orgId}
            ownerUserId={orgInfo.ownerUserId}
            myRole={myRole}
            isOrgAdmin={isOrgAdmin}
            refreshTick={refreshTick}
            onOrgInfoChanged={() => void orgQuery.refetch()}
          />
        </TabsContent>

        {canManagePoints ? (
          <>
            <TabsContent value="points">
              <OrgPointsTab
                orgId={orgId}
                streamerOptions={pointManagedOptions}
                refreshTick={refreshTick}
              />
            </TabsContent>

            <TabsContent value="orders">
              <OrgOrdersTab
                orgId={orgId}
                streamerOptions={pointManagedOptions}
                refreshTick={refreshTick}
              />
            </TabsContent>
          </>
        ) : null}

        {isOrgAdmin ? (
          <TabsContent value="audit">
            <OrgAuditTab
              orgId={orgId}
              refreshTick={refreshTick}
            />
          </TabsContent>
        ) : null}
      </Tabs>

      <Dialog
        open={showEditModal}
        onOpenChange={setShowEditModal}
      >
        <DialogContent className="sm:max-w-md p-4 space-y-3">
          <DialogHeader className="pb-2 border-b border-border/60">
            <DialogTitle className="text-sm">编辑组织信息</DialogTitle>
          </DialogHeader>

          <form
            className="space-y-3"
            onSubmit={(e) => void handleSaveOrgInfo(e)}
          >
            <FormField
              label="组织名称"
              required
            >
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="请输入组织名称"
                maxLength={100}
              />
            </FormField>

            <FormField
              label="组织简介"
              description="选填，最多 500 字"
            >
              <Textarea
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                rows={3}
                placeholder="填写组织说明..."
                maxLength={500}
                className="resize-none"
              />
            </FormField>

            <DialogFooter className="pt-2 border-t border-border/60 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowEditModal(false)}
              >
                取消
              </Button>
              <Button
                type="submit"
                variant="brand"
                disabled={savingEdit}
              >
                {savingEdit ? '保存中...' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={showDissolveDialog}
        onOpenChange={setShowDissolveDialog}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认解散组织「{orgInfo.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              此操作不可恢复，将移除所有成员与主播绑定、撤销全部邀请链接并清空组织记录。请输入组织名称{' '}
              <strong className="text-foreground">{orgInfo.name}</strong> 以确认解散。
            </AlertDialogDescription>
          </AlertDialogHeader>

          <FormField label="输入组织名称以确认">
            <Input
              value={dissolveInput}
              onChange={(e) => setDissolveInput(e.target.value)}
              placeholder={orgInfo.name}
            />
          </FormField>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={dissolving}>取消</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={dissolving || dissolveInput.trim() !== orgInfo.name}
              onClick={() => void handleDissolveOrg()}
            >
              {dissolving ? '解散中...' : '确认解散'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
