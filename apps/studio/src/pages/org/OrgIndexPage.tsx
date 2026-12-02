import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import {
  OrgMemberRoles,
  type OrgInfoModel,
  type ResponseMyAuthorizedOrgModel,
} from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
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
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  PageHeader,
  SettingRow,
  Skeleton,
  StatusBadge,
  SurfaceCard,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  ArrowRight,
  Building2,
  Plus,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  Users,
  Video,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'

import { useAccount } from '../../auth/useAccount'
import { ManageAuthGate } from '../../layout/ManageAuthGate'
import {
  orgCreate,
  orgGetMy,
  orgGetMyAuthorized,
  orgStreamerRevokeSelf,
  orgStreamerSelfPermission,
} from './api'
import { createDemoAuthorizedOrgs, createDemoOrgs, formatOrgDate, roleLabel } from './types'

export function OrgIndexPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { account, isDemoMode, isLoading: accountLoading } = useAccount()
  const isLoggedIn = Boolean(account) || isDemoMode

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | '0' | '1' | '2'>('all')

  const [showCreateModal, setShowCreateModal] = useState(false)
  const [creating, setCreating] = useState(false)
  const [orgName, setOrgName] = useState('')
  const [orgDescription, setOrgDescription] = useState('')

  const [revokingOrg, setRevokingOrg] = useState<ResponseMyAuthorizedOrgModel | null>(null)
  const [revokingBusy, setRevokingBusy] = useState(false)
  const [updatingPermOrgId, setUpdatingPermOrgId] = useState<number | null>(null)

  const orgsQuery = useQuery<OrgInfoModel[]>({
    queryKey: ['org', 'my', account?.id ?? 0, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return createDemoOrgs()
      return orgGetMy()
    },
    enabled: isLoggedIn,
    staleTime: 20_000,
  })

  const authorizedQuery = useQuery<ResponseMyAuthorizedOrgModel[]>({
    queryKey: ['org', 'my-authorized', account?.id ?? 0, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return createDemoAuthorizedOrgs()
      try {
        return await orgGetMyAuthorized()
      } catch {
        return []
      }
    },
    enabled: isLoggedIn,
    retry: false,
    staleTime: 20_000,
  })

  const orgs = useMemo(() => orgsQuery.data ?? [], [orgsQuery.data])
  const authorizedOrgs = useMemo(() => authorizedQuery.data ?? [], [authorizedQuery.data])

  const filteredOrgs = useMemo(() => {
    let list = orgs
    if (roleFilter !== 'all') {
      const targetRole = Number(roleFilter)
      list = list.filter((o) => o.role === targetRole)
    }
    const q = search.trim().toLowerCase()
    if (q) {
      list = list.filter(
        (o) =>
          o.name.toLowerCase().includes(q) ||
          String(o.id).includes(q) ||
          (o.description ?? '').toLowerCase().includes(q),
      )
    }
    return list
  }, [orgs, roleFilter, search])

  const handleRefreshAll = () => {
    void orgsQuery.refetch()
    void authorizedQuery.refetch()
  }

  const handleCreateOrg = async (e?: FormEvent) => {
    e?.preventDefault()
    if (creating) return
    const name = orgName.trim()
    if (!name) {
      toast.warning('请输入组织名称')
      return
    }
    setCreating(true)
    try {
      const desc = orgDescription.trim() || null
      if (isDemoMode) {
        const created: OrgInfoModel = {
          id: Math.floor(Date.now() % 100000),
          name,
          description: desc,
          ownerUserId: account?.id ?? 10001,
          ownerName: account?.name ?? '星野璃音',
          role: OrgMemberRoles.Owner,
          canViewRevenue: true,
          memberCount: 1,
          streamerCount: 0,
          liveStreamerCount: 0,
        }
        queryClient.setQueryData<OrgInfoModel[]>(
          ['org', 'my', account?.id ?? 0, isDemoMode],
          (prev) => [created, ...(prev ?? [])],
        )
      } else {
        await orgCreate({ name, description: desc })
        await orgsQuery.refetch()
      }
      toast.success('组织创建成功')
      setOrgName('')
      setOrgDescription('')
      setShowCreateModal(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '创建失败')
    } finally {
      setCreating(false)
    }
  }

  const handleTogglePointManage = async (item: ResponseMyAuthorizedOrgModel, nextVal: boolean) => {
    if (updatingPermOrgId === item.orgId) return
    setUpdatingPermOrgId(item.orgId)
    try {
      if (!isDemoMode) {
        await orgStreamerSelfPermission(item.orgId, { allowPointManage: nextVal })
      }
      queryClient.setQueryData<ResponseMyAuthorizedOrgModel[]>(
        ['org', 'my-authorized', account?.id ?? 0, isDemoMode],
        (prev) =>
          (prev ?? []).map((entry) =>
            entry.orgId === item.orgId ? { ...entry, allowPointManage: nextVal } : entry,
          ),
      )
      toast.success(nextVal ? '已允许该组织代管积分与订单' : '已关闭该组织的积分与订单代管权限')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新权限失败')
    } finally {
      setUpdatingPermOrgId(null)
    }
  }

  const handleConfirmRevokeAuth = async () => {
    if (!revokingOrg || revokingBusy) return
    setRevokingBusy(true)
    try {
      if (!isDemoMode) {
        await orgStreamerRevokeSelf(revokingOrg.orgId)
      }
      queryClient.setQueryData<ResponseMyAuthorizedOrgModel[]>(
        ['org', 'my-authorized', account?.id ?? 0, isDemoMode],
        (prev) => (prev ?? []).filter((entry) => entry.orgId !== revokingOrg.orgId),
      )
      toast.success(`已撤销对「${revokingOrg.orgName}」的授权`)
      setRevokingOrg(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '撤销授权失败')
    } finally {
      setRevokingBusy(false)
    }
  }

  if (!accountLoading && !isLoggedIn) {
    return <ManageAuthGate />
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="组织管理"
        description="管理你参与或创建的社团、公会成员分工、主播代管授权与跨频道数据分析。"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              disabled={orgsQuery.isFetching}
              onClick={handleRefreshAll}
            >
              <RefreshCw className={orgsQuery.isFetching ? 'size-3.5 animate-spin' : 'size-3.5'} />
              刷新
            </Button>
            <Button
              variant="brand"
              onClick={() => setShowCreateModal(true)}
            >
              <Plus className="size-3.5" />
              创建组织
            </Button>
          </div>
        }
      />

      {orgs.length > 0 ? (
        <div className="flex-between gap-3 flex-wrap">
          <div className="relative w-64 max-w-full">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索组织名称、简介或 ID"
              className="pl-8"
            />
          </div>

          <Tabs
            value={roleFilter}
            onValueChange={(v) => setRoleFilter(v as 'all' | '0' | '1' | '2')}
          >
            <TabsList>
              <TabsTrigger value="all">全部 ({orgs.length})</TabsTrigger>
              <TabsTrigger value="0">Owner</TabsTrigger>
              <TabsTrigger value="1">Admin</TabsTrigger>
              <TabsTrigger value="2">Member</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      ) : null}

      {orgsQuery.error ? (
        <Alert variant="destructive">
          <AlertDescription className="flex-between gap-3 flex-wrap">
            <span>
              {orgsQuery.error instanceof Error ? orgsQuery.error.message : '加载组织列表失败'}
            </span>
            <Button
              variant="outline"
              onClick={() => void orgsQuery.refetch()}
            >
              重试
            </Button>
          </AlertDescription>
        </Alert>
      ) : orgsQuery.isLoading && orgs.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map((i) => (
            <Card
              key={i}
              className="p-4 space-y-3"
            >
              <div className="flex-between">
                <Skeleton className="size-9 rounded-lg" />
                <Skeleton className="w-14 h-5 rounded" />
              </div>
              <div className="space-y-1.5">
                <Skeleton className="w-3/5 h-4 rounded" />
                <Skeleton className="w-2/5 h-3 rounded" />
              </div>
              <Skeleton className="w-full h-8 rounded" />
            </Card>
          ))}
        </div>
      ) : orgs.length === 0 ? (
        <SurfaceCard padding="lg">
          <Empty
            title="暂无参与或创建的组织"
            description="创建一个协作组织，或通过邀请链接加入现有社团。"
            action={
              <Button
                variant="brand"
                onClick={() => setShowCreateModal(true)}
              >
                <Plus className="size-3.5" />
                创建第一个组织
              </Button>
            }
          />
        </SurfaceCard>
      ) : filteredOrgs.length === 0 ? (
        <Empty
          description="没有匹配的组织"
          className="py-10"
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {filteredOrgs.map((org) => (
            <SurfaceCard
              key={org.id}
              padding="md"
              className="flex flex-col justify-between gap-4 hover:border-primary/60 transition-colors cursor-pointer"
              onClick={() =>
                void navigate({ to: '/org/$orgId', params: { orgId: String(org.id) } })
              }
            >
              <div className="space-y-3">
                <div className="flex-between items-start gap-2">
                  <div className="size-9 rounded-lg bg-primary/10 text-primary flex-center shrink-0">
                    <Building2 className="size-4" />
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {(org.liveStreamerCount ?? 0) > 0 ? (
                      <StatusBadge tone="success">
                        <Radio className="size-3" />
                        {org.liveStreamerCount} 在播
                      </StatusBadge>
                    ) : null}
                    <Badge
                      variant={org.role === OrgMemberRoles.Owner ? 'brand' : 'secondary'}
                      size="xs"
                    >
                      {roleLabel(org.role)}
                    </Badge>
                  </div>
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="font-semibold text-sm text-foreground truncate">{org.name}</div>
                  {org.description ? (
                    <p className="text-xs text-muted-foreground line-clamp-2 m-0">
                      {org.description}
                    </p>
                  ) : null}
                  <div className="flex items-center gap-3 text-[11px] text-muted-foreground font-mono tabular-nums pt-0.5">
                    <span>ID: {org.id}</span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3" />
                      {org.memberCount}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Video className="size-3" />
                      {org.streamerCount}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-border/60">
                <Button
                  variant="secondary"
                  className="w-full"
                >
                  进入管理
                  <ArrowRight className="size-3.5" />
                </Button>
              </div>
            </SurfaceCard>
          ))}
        </div>
      )}

      {authorizedQuery.isLoading || authorizedOrgs.length > 0 ? (
        <Card>
          <CardHeader className="p-4 border-b border-border/60">
            <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
              <ShieldCheck className="size-3.5 text-primary" />
              我已授权的组织（主播视角）
            </CardTitle>
            <CardDescription className="text-[11px] mt-0.5">
              可随时调整各组织的积分/订单代管权限，或主动撤销授权。
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4">
            {authorizedQuery.isLoading && authorizedOrgs.length === 0 ? (
              <Skeleton className="h-14 w-full rounded-lg" />
            ) : (
              <div className="divide-y divide-border/60">
                {authorizedOrgs.map((item) => (
                  <div
                    key={item.orgId}
                    className="py-3 first:pt-0 last:pb-0 flex-between gap-3 flex-wrap text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <strong className="font-medium text-foreground text-sm">
                          {item.orgName}
                        </strong>
                        <span className="text-[11px] text-muted-foreground font-mono">
                          ID: {item.orgId}
                        </span>
                        {item.ownerName ? (
                          <span className="text-[11px] text-muted-foreground">
                            创建者: {item.ownerName}
                          </span>
                        ) : null}
                      </div>
                      {item.orgDescription ? (
                        <p className="text-[11px] text-muted-foreground m-0 truncate max-w-md">
                          {item.orgDescription}
                        </p>
                      ) : null}
                      <div className="text-[11px] text-muted-foreground">
                        授权于 {formatOrgDate(item.respondedAt || item.addedAt)}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap">
                      <SettingRow
                        title="积分与订单代管"
                        variant="none"
                        className="gap-2"
                      >
                        <Switch
                          checked={item.allowPointManage}
                          disabled={updatingPermOrgId === item.orgId}
                          onCheckedChange={(val) =>
                            void handleTogglePointManage(item, Boolean(val))
                          }
                        />
                      </SettingRow>

                      <Button
                        variant="outline"
                        className="text-destructive border-destructive/30 hover:bg-destructive/10"
                        onClick={() => setRevokingOrg(item)}
                      >
                        <ShieldOff className="size-3.5" />
                        撤销授权
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Dialog
        open={showCreateModal}
        onOpenChange={setShowCreateModal}
      >
        <DialogContent className="sm:max-w-md p-4 space-y-3">
          <DialogHeader className="pb-2 border-b border-border/60">
            <DialogTitle className="text-sm">创建新组织</DialogTitle>
            <DialogDescription className="text-xs">
              创建后你将作为 Owner 获得全部成员管理与代管审批权限。
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-3"
            onSubmit={(e) => void handleCreateOrg(e)}
          >
            <FormField
              label="组织名称"
              required
            >
              <Input
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="请输入组织名称（最多 100 字）"
                maxLength={100}
              />
            </FormField>

            <FormField
              label="组织简介"
              description="选填，将在组织主页与邀请预览页展示"
            >
              <Textarea
                value={orgDescription}
                onChange={(e) => setOrgDescription(e.target.value)}
                rows={3}
                placeholder="简单介绍你的社团或团队..."
                maxLength={500}
                className="resize-none"
              />
            </FormField>

            <DialogFooter className="pt-2 border-t border-border/60 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowCreateModal(false)}
              >
                取消
              </Button>
              <Button
                type="submit"
                variant="brand"
                disabled={creating}
              >
                {creating ? '创建中...' : '立即创建'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(revokingOrg)}
        onOpenChange={(v) => {
          if (!v) setRevokingOrg(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认撤销组织授权？</AlertDialogTitle>
            <AlertDialogDescription>
              撤销后，组织「{revokingOrg?.orgName}
              」将立即无法读取你的实时直播数据、修改积分规则或管理你的积分订单。如需恢复，必须由组织重新发送授权邀请并经你同意。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revokingBusy}>取消</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={revokingBusy}
              onClick={() => void handleConfirmRevokeAuth()}
            >
              {revokingBusy ? '处理中...' : '确认撤销'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
