import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { OrgInviteStreamerListItem, ResponseOrgStreamerModel } from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Card,
  CardContent,
  Empty,
  Input,
  Popconfirm,
  SettingRow,
  Spin,
  StatusBadge,
  Switch,
  toast,
} from '@vtsuru/ui'
import { Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useAccountDemoMode } from '../../auth/useAccount'
import {
  orgCreateStreamerInvite,
  orgGetStreamerInvites,
  orgRemoveStreamer,
  orgRevokeInvite,
} from './api'
import { OrgInviteManager, type CreateOrgInvitePayload } from './OrgInviteManager'
import { OrgStreamerDetailDrawer } from './OrgStreamerDetailDrawer'
import {
  createDemoStreamerInvites,
  formatOrgDate,
  streamerStatusLabel,
  streamerStatusTone,
  withImageSize,
} from './types'

interface OrgStreamersTabProps {
  orgId: number
  isOrgAdmin: boolean
  canViewRevenue: boolean
  streamers: ResponseOrgStreamerModel[]
  streamersLoading: boolean
  streamersError: string | null
  includeAll: boolean
  onIncludeAllChange: (val: boolean) => void
  onReloadStreamers: () => void
  refreshTick: number
}

export function OrgStreamersTab({
  orgId,
  isOrgAdmin,
  canViewRevenue,
  streamers,
  streamersLoading,
  streamersError,
  includeAll,
  onIncludeAllChange,
  onReloadStreamers,
  refreshTick,
}: OrgStreamersTabProps) {
  const isDemoMode = useAccountDemoMode()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [creatingInvite, setCreatingInvite] = useState(false)
  const [selectedStreamerId, setSelectedStreamerId] = useState<number | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const invitesQuery = useQuery<OrgInviteStreamerListItem[]>({
    queryKey: ['org', orgId, 'invites', 'streamer', refreshTick, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return createDemoStreamerInvites()
      return orgGetStreamerInvites(orgId)
    },
    enabled: isOrgAdmin,
    staleTime: 20_000,
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return streamers
    return streamers.filter(
      (s) => s.streamer.name.toLowerCase().includes(q) || String(s.streamer.id).includes(q),
    )
  }, [search, streamers])

  const handleCreateInvite = async (payload: CreateOrgInvitePayload) => {
    setCreatingInvite(true)
    try {
      if (isDemoMode) {
        const token = `DEMO-STR-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
        const joinUrl = `${window.location.origin}/join?type=streamer&token=${token}`
        const nextItem: OrgInviteStreamerListItem = {
          token,
          joinUrl,
          expiresAt: Date.now() + payload.expireDays * 86_400_000,
          status: 0,
          createdByUserId: 10001,
          createdByName: '星野璃音',
          targetStreamerUserId: payload.targetStreamerUserId ?? null,
          targetStreamerUserName: null,
          usedCount: 0,
          maxUses: payload.maxUses ?? null,
          allowPointManage: payload.allowPointManage ?? true,
          lastUsedAt: null,
          isRevoked: false,
        }
        queryClient.setQueryData<OrgInviteStreamerListItem[]>(
          ['org', orgId, 'invites', 'streamer', refreshTick, isDemoMode],
          (prev) => [nextItem, ...(prev ?? [])],
        )
        await navigator.clipboard?.writeText(joinUrl).catch(() => {})
        toast.success('主播邀请链接已生成并复制到剪贴板')
        return
      }
      const data = await orgCreateStreamerInvite(orgId, {
        targetStreamerUserId: payload.targetStreamerUserId ?? null,
        expireDays: payload.expireDays,
        maxUses: payload.maxUses ?? null,
        allowPointManage: payload.allowPointManage ?? true,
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
        queryClient.setQueryData<OrgInviteStreamerListItem[]>(
          ['org', orgId, 'invites', 'streamer', refreshTick, isDemoMode],
          (prev) =>
            (prev ?? []).map((item) =>
              item.token === token ? { ...item, isRevoked: true, status: 5 } : item,
            ),
        )
        toast.success('已撤销邀请')
        return
      }
      await orgRevokeInvite(orgId, { type: 'streamer', token })
      toast.success('已撤销邀请')
      await invitesQuery.refetch()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '撤销失败')
    }
  }

  const handleRemoveStreamer = async (streamerUserId: number) => {
    try {
      if (!isDemoMode) {
        await orgRemoveStreamer(orgId, { targetStreamerUserId: streamerUserId })
      }
      toast.success('已移除该主播')
      onReloadStreamers()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '移除失败')
    }
  }

  return (
    <div className="space-y-4 text-xs">
      {isOrgAdmin ? (
        <OrgInviteManager
          kind="streamer"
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
            placeholder="搜索主播名称或 ID"
            className="pl-8"
          />
        </div>

        {isOrgAdmin ? (
          <SettingRow
            title="包含非授权状态"
            variant="none"
            className="gap-2"
          >
            <Switch
              checked={includeAll}
              onCheckedChange={onIncludeAllChange}
            />
          </SettingRow>
        ) : null}
      </div>

      {streamersError ? (
        <Alert variant="destructive">
          <AlertDescription className="flex-between gap-2">
            <span>{streamersError}</span>
            <Button
              variant="outline"
              onClick={onReloadStreamers}
            >
              重试
            </Button>
          </AlertDescription>
        </Alert>
      ) : streamersLoading && filtered.length === 0 ? (
        <div className="py-12 flex-center">
          <Spin />
        </div>
      ) : filtered.length === 0 ? (
        <Empty
          description="暂无匹配主播"
          className="py-10"
        />
      ) : (
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <div className="divide-y divide-border/60">
              {filtered.map((s) => (
                <div
                  key={s.streamer.id}
                  onClick={() => {
                    setSelectedStreamerId(s.streamer.id)
                    setDrawerOpen(true)
                  }}
                  className="p-3.5 flex-between gap-3 flex-wrap hover:bg-muted/30 transition-colors cursor-pointer select-none"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="size-10 shrink-0">
                      <AvatarImage src={withImageSize(s.streamer.faceUrl, '@80w')} />
                      <AvatarFallback>{s.streamer.name.slice(0, 1)}</AvatarFallback>
                    </Avatar>

                    <div className="min-w-0 flex flex-col gap-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <strong className="font-medium text-foreground text-sm truncate">
                          {s.streamer.name}
                        </strong>
                        <StatusBadge tone={streamerStatusTone(s.status)}>
                          {streamerStatusLabel(s.status)}
                        </StatusBadge>
                        <Badge
                          variant={s.streamer.isBiliAuthed ? 'success' : 'secondary'}
                          size="xs"
                        >
                          {s.streamer.isBiliAuthed ? '已绑定 B 站' : '未绑定'}
                        </Badge>
                        {s.status === 1 && s.allowPointManage === false ? (
                          <Badge
                            variant="outline"
                            size="xs"
                            className="text-muted-foreground"
                          >
                            仅直播数据
                          </Badge>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground flex-wrap">
                        <span className="font-mono tabular-nums">ID: {s.streamer.id}</span>
                        {s.note ? <span className="truncate max-w-xs">· {s.note}</span> : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-[11px] text-muted-foreground font-mono tabular-nums text-right space-y-0.5">
                      <div>加入: {formatOrgDate(s.addedAt)}</div>
                      {s.respondedAt ? <div>响应: {formatOrgDate(s.respondedAt)}</div> : null}
                    </div>

                    {isOrgAdmin && s.status === 1 ? (
                      <div onClick={(e) => e.stopPropagation()}>
                        <Popconfirm
                          title={`确定解除主播「${s.streamer.name}」的绑定吗？`}
                          description="解除后如需恢复须重新发起邀请。"
                          confirmText="确认移除"
                          destructive
                          onConfirm={() => handleRemoveStreamer(s.streamer.id)}
                        >
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label="移除主播"
                            className="rounded-full text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </Popconfirm>
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <OrgStreamerDetailDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        orgId={orgId}
        streamerUserId={selectedStreamerId}
        isOrgAdmin={isOrgAdmin}
        canViewRevenue={canViewRevenue}
        onSaved={onReloadStreamers}
      />
    </div>
  )
}
