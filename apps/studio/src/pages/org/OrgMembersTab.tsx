import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  OrgMemberRoles,
  type OrgInviteMemberListItem,
  type ResponseOrgMemberModel,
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
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Card,
  CardContent,
  Empty,
  FormField,
  Input,
  Popconfirm,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  Spin,
  Switch,
  toast,
} from '@vtsuru/ui'
import { ArrowRightLeft, Eye, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useAccountDemoMode } from '../../auth/useAccount'
import {
  orgCreateMemberInvite,
  orgGetMemberInvites,
  orgGetMembers,
  orgRemoveMember,
  orgRevokeInvite,
  orgTransferOwner,
  orgUpdateMemberPermission,
  orgUpdateMemberRole,
} from './api'
import { OrgInviteManager, type CreateOrgInvitePayload } from './OrgInviteManager'
import {
  createDemoMemberInvites,
  createDemoMembers,
  formatOrgDate,
  roleLabel,
  withImageSize,
} from './types'

interface OrgMembersTabProps {
  orgId: number
  ownerUserId: number
  myRole: number
  isOrgAdmin: boolean
  refreshTick: number
  onOrgInfoChanged: () => void
}

export function OrgMembersTab({
  orgId,
  ownerUserId,
  myRole,
  isOrgAdmin,
  refreshTick,
  onOrgInfoChanged,
}: OrgMembersTabProps) {
  const isDemoMode = useAccountDemoMode()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [creatingInvite, setCreatingInvite] = useState(false)

  const [transferTarget, setTransferTarget] = useState<ResponseOrgMemberModel | null>(null)
  const [transferConfirmInput, setTransferConfirmInput] = useState('')
  const [transferring, setTransferring] = useState(false)

  const membersQuery = useQuery<ResponseOrgMemberModel[]>({
    queryKey: ['org', orgId, 'members', refreshTick, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return createDemoMembers()
      return orgGetMembers(orgId)
    },
    staleTime: 20_000,
  })

  const invitesQuery = useQuery<OrgInviteMemberListItem[]>({
    queryKey: ['org', orgId, 'invites', 'member', refreshTick, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return createDemoMemberInvites()
      return orgGetMemberInvites(orgId)
    },
    enabled: isOrgAdmin,
    staleTime: 20_000,
  })

  const filtered = useMemo(() => {
    const list = membersQuery.data ?? []
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (m) => m.user.name.toLowerCase().includes(q) || String(m.user.id).includes(q),
    )
  }, [membersQuery.data, search])

  const handleCreateInvite = async (payload: CreateOrgInvitePayload) => {
    setCreatingInvite(true)
    try {
      if (isDemoMode) {
        const token = `DEMO-MEM-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
        const joinUrl = `${window.location.origin}/join?type=member&token=${token}`
        const nextItem: OrgInviteMemberListItem = {
          token,
          joinUrl,
          expiresAt: Date.now() + payload.expireDays * 86_400_000,
          status: 0,
          role: (payload.role ?? OrgMemberRoles.Member) as OrgMemberRoles,
          createdByUserId: 10001,
          createdByName: '星野璃音',
          targetUserId: payload.targetUserId ?? null,
          targetUserName: null,
          usedCount: 0,
          maxUses: payload.maxUses ?? null,
          lastUsedAt: null,
          isRevoked: false,
        }
        queryClient.setQueryData<OrgInviteMemberListItem[]>(
          ['org', orgId, 'invites', 'member', refreshTick, isDemoMode],
          (prev) => [nextItem, ...(prev ?? [])],
        )
        await navigator.clipboard?.writeText(joinUrl).catch(() => {})
        toast.success('成员邀请链接已生成并复制到剪贴板')
        return
      }
      const data = await orgCreateMemberInvite(orgId, {
        role: (payload.role ?? OrgMemberRoles.Member) as OrgMemberRoles,
        targetUserId: payload.targetUserId ?? null,
        expireDays: payload.expireDays,
        maxUses: payload.maxUses ?? null,
      })
      if (data.joinUrl) {
        await navigator.clipboard?.writeText(data.joinUrl).catch(() => {})
        toast.success('邀请链接已生成并复制到剪贴板')
      } else {
        toast.success('邀请已发送')
      }
      await invitesQuery.refetch()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '生成邀请失败')
    } finally {
      setCreatingInvite(false)
    }
  }

  const handleRevokeInvite = async (token: string) => {
    try {
      if (isDemoMode) {
        queryClient.setQueryData<OrgInviteMemberListItem[]>(
          ['org', orgId, 'invites', 'member', refreshTick, isDemoMode],
          (prev) =>
            (prev ?? []).map((item) =>
              item.token === token ? { ...item, isRevoked: true, status: 5 } : item,
            ),
        )
        toast.success('已撤销邀请')
        return
      }
      await orgRevokeInvite(orgId, { type: 'member', token })
      toast.success('已撤销邀请')
      await invitesQuery.refetch()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '撤销失败')
    }
  }

  const handleUpdateRole = async (userId: number, role: OrgMemberRoles) => {
    try {
      if (isDemoMode) {
        queryClient.setQueryData<ResponseOrgMemberModel[]>(
          ['org', orgId, 'members', refreshTick, isDemoMode],
          (prev) => (prev ?? []).map((m) => (m.user.id === userId ? { ...m, role } : m)),
        )
        toast.success('角色已更新')
        return
      }
      await orgUpdateMemberRole(orgId, { targetUserId: userId, role })
      toast.success('角色已更新')
      await membersQuery.refetch()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新角色失败')
    }
  }

  const handleUpdateRevenuePerm = async (userId: number, canViewRevenue: boolean) => {
    try {
      if (isDemoMode) {
        queryClient.setQueryData<ResponseOrgMemberModel[]>(
          ['org', orgId, 'members', refreshTick, isDemoMode],
          (prev) => (prev ?? []).map((m) => (m.user.id === userId ? { ...m, canViewRevenue } : m)),
        )
        toast.success(canViewRevenue ? '已开启营收查看权限' : '已关闭营收查看权限')
        return
      }
      await orgUpdateMemberPermission(orgId, { targetUserId: userId, canViewRevenue })
      toast.success(canViewRevenue ? '已开启营收查看权限' : '已关闭营收查看权限')
      await membersQuery.refetch()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新权限失败')
    }
  }

  const handleRemoveMember = async (userId: number) => {
    try {
      if (isDemoMode) {
        queryClient.setQueryData<ResponseOrgMemberModel[]>(
          ['org', orgId, 'members', refreshTick, isDemoMode],
          (prev) => (prev ?? []).filter((m) => m.user.id !== userId),
        )
        toast.success('已移出成员')
        return
      }
      await orgRemoveMember(orgId, { targetUserId: userId })
      toast.success('已移出成员')
      await membersQuery.refetch()
      onOrgInfoChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '移除失败')
    }
  }

  const handleConfirmTransferOwner = async () => {
    if (!transferTarget || transferConfirmInput.trim() !== transferTarget.user.name) return
    setTransferring(true)
    try {
      if (isDemoMode) {
        queryClient.setQueryData<ResponseOrgMemberModel[]>(
          ['org', orgId, 'members', refreshTick, isDemoMode],
          (prev) =>
            (prev ?? []).map((m) => {
              if (m.user.id === transferTarget.user.id) {
                return { ...m, role: OrgMemberRoles.Owner }
              }
              if (m.role === OrgMemberRoles.Owner) {
                return { ...m, role: OrgMemberRoles.Admin }
              }
              return m
            }),
        )
        toast.success('已移交所有权')
        setTransferTarget(null)
        return
      }
      await orgTransferOwner(orgId, { targetUserId: transferTarget.user.id })
      toast.success('已移交所有权')
      setTransferTarget(null)
      await membersQuery.refetch()
      onOrgInfoChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '移交失败')
    } finally {
      setTransferring(false)
    }
  }

  return (
    <div className="space-y-4 text-xs">
      {isOrgAdmin ? (
        <OrgInviteManager
          kind="member"
          withRole
          canInviteAdmin={myRole === OrgMemberRoles.Owner}
          invites={invitesQuery.data ?? []}
          loading={invitesQuery.isFetching}
          creating={creatingInvite}
          onCreate={handleCreateInvite}
          onRefresh={() => void invitesQuery.refetch()}
          onRevoke={handleRevokeInvite}
        />
      ) : null}

      <div className="flex-between gap-3 flex-wrap">
        <div className="relative w-60 max-w-full">
          <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索成员名称或 ID"
            className="pl-8"
          />
        </div>
        <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
          共 {filtered.length} 位成员
        </span>
      </div>

      {membersQuery.error ? (
        <Alert variant="destructive">
          <AlertDescription className="flex-between gap-2">
            <span>
              {membersQuery.error instanceof Error ? membersQuery.error.message : '加载成员失败'}
            </span>
            <Button
              variant="outline"
              onClick={() => void membersQuery.refetch()}
            >
              重试
            </Button>
          </AlertDescription>
        </Alert>
      ) : membersQuery.isLoading && filtered.length === 0 ? (
        <div className="py-12 flex-center">
          <Spin />
        </div>
      ) : filtered.length === 0 ? (
        <Empty
          description="暂无匹配成员"
          className="py-10"
        />
      ) : (
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <div className="divide-y divide-border/60">
              {filtered.map((m) => (
                <div
                  key={m.user.id}
                  className="p-3.5 flex-between gap-3 flex-wrap hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="size-9 shrink-0">
                      <AvatarImage src={withImageSize(m.user.faceUrl, '@72w')} />
                      <AvatarFallback>{m.user.name.slice(0, 1)}</AvatarFallback>
                    </Avatar>

                    <div className="min-w-0 flex flex-col gap-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <strong className="font-medium text-foreground text-sm truncate">
                          {m.user.name}
                        </strong>
                        <Badge
                          variant={
                            m.role === OrgMemberRoles.Owner
                              ? 'brand'
                              : m.role === OrgMemberRoles.Admin
                                ? 'secondary'
                                : 'outline'
                          }
                          size="xs"
                        >
                          {roleLabel(m.role)}
                        </Badge>
                        {m.role === OrgMemberRoles.Member && m.canViewRevenue ? (
                          <Badge
                            variant="secondary"
                            size="xs"
                          >
                            <Eye className="size-3" />
                            营收可见
                          </Badge>
                        ) : null}
                      </div>
                      <div className="text-[11px] text-muted-foreground font-mono tabular-nums">
                        ID: {m.user.id} · 加入于 {formatOrgDate(m.joinedAt)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {isOrgAdmin && m.role === OrgMemberRoles.Member ? (
                      <SimpleTooltip content="允许该普通成员查看组织内主播的收入与付费数据">
                        <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-border/60 bg-muted/20">
                          <span className="text-[11px] text-muted-foreground">营收可见</span>
                          <Switch
                            checked={m.canViewRevenue === true}
                            onCheckedChange={(val) =>
                              void handleUpdateRevenuePerm(m.user.id, Boolean(val))
                            }
                          />
                        </div>
                      </SimpleTooltip>
                    ) : null}

                    {myRole === OrgMemberRoles.Owner &&
                    m.role !== OrgMemberRoles.Owner &&
                    m.user.id !== ownerUserId ? (
                      <>
                        <Select
                          value={String(m.role)}
                          onValueChange={(val) => {
                            if (val) void handleUpdateRole(m.user.id, Number(val) as OrgMemberRoles)
                          }}
                        >
                          <SelectTrigger className="w-26">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">Admin</SelectItem>
                            <SelectItem value="2">Member</SelectItem>
                          </SelectContent>
                        </Select>

                        <Button
                          variant="outline"
                          className="text-amber-600 border-amber-500/30 hover:bg-amber-500/10"
                          onClick={() => {
                            setTransferTarget(m)
                            setTransferConfirmInput('')
                          }}
                        >
                          <ArrowRightLeft className="size-3.5" />
                          移交所有权
                        </Button>
                      </>
                    ) : null}

                    {isOrgAdmin && m.role > myRole ? (
                      <Popconfirm
                        title={`确定要将「${m.user.name}」移出组织吗？`}
                        description="若其为签约主播，授权也将同步解除。"
                        confirmText="确认移出"
                        destructive
                        onConfirm={() => handleRemoveMember(m.user.id)}
                      >
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label="移出成员"
                          className="rounded-full text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </Popconfirm>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <AlertDialog
        open={Boolean(transferTarget)}
        onOpenChange={(v) => {
          if (!v) setTransferTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认移交组织所有权？</AlertDialogTitle>
            <AlertDialogDescription>
              你将把组织所有权移交给{' '}
              <strong className="text-foreground">{transferTarget?.user.name}</strong>
              ，移交后你的角色将变更为 Admin。请输入对方用户名以确认。
            </AlertDialogDescription>
          </AlertDialogHeader>

          <FormField label="输入目标成员用户名确认">
            <Input
              value={transferConfirmInput}
              onChange={(e) => setTransferConfirmInput(e.target.value)}
              placeholder={transferTarget?.user.name || ''}
            />
          </FormField>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={transferring}>取消</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={transferring || transferConfirmInput.trim() !== transferTarget?.user.name}
              onClick={() => void handleConfirmTransferOwner()}
            >
              {transferring ? '移交中...' : '确认移交'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
