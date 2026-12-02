import {
  OrgInviteStatuses,
  type OrgInviteMemberListItem,
  type OrgInviteStreamerListItem,
} from '@vtsuru/api/generated'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CopyButton,
  Empty,
  FormField,
  Input,
  NumberField,
  Popconfirm,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Spin,
  StatusBadge,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@vtsuru/ui'
import { Link2, RefreshCw, ShieldAlert } from 'lucide-react'
import { useMemo, useState } from 'react'

import { OrgUserAutocomplete } from './OrgUserAutocomplete'
import {
  canRevokeInvite,
  formatOrgDateTime,
  formatShortDateTime,
  inviteStatusLabel,
  inviteStatusTone,
  roleLabel,
} from './types'

type OrgInviteItem = OrgInviteMemberListItem | OrgInviteStreamerListItem

export interface CreateOrgInvitePayload {
  role?: number
  targetUserId?: number
  targetStreamerUserId?: number
  expireDays: number
  maxUses?: number
  allowPointManage?: boolean
}

interface OrgInviteManagerProps {
  kind: 'member' | 'streamer'
  invites: OrgInviteItem[]
  loading: boolean
  creating: boolean
  withRole?: boolean
  canInviteAdmin?: boolean
  onCreate: (payload: CreateOrgInvitePayload) => Promise<void>
  onRefresh: () => void
  onRevoke: (token: string) => Promise<void>
}

function getInviteTargetName(inv: OrgInviteItem): string {
  if ('targetUserName' in inv) {
    return inv.targetUserName || (inv.targetUserId ? `ID: ${inv.targetUserId}` : '公开链接')
  }
  const streamerInv = inv as OrgInviteStreamerListItem
  return (
    streamerInv.targetStreamerUserName ||
    (streamerInv.targetStreamerUserId ? `ID: ${streamerInv.targetStreamerUserId}` : '公开链接')
  )
}

function getInviteCreatorName(inv: OrgInviteItem): string {
  return inv.createdByName || `UID ${inv.createdByUserId}`
}

export function OrgInviteManager({
  kind,
  invites,
  loading,
  creating,
  withRole = false,
  canInviteAdmin = true,
  onCreate,
  onRefresh,
  onRevoke,
}: OrgInviteManagerProps) {
  const [role, setRole] = useState<number>(2)
  const [targetUserId, setTargetUserId] = useState<number | null>(null)
  const [expireDays, setExpireDays] = useState<number>(7)
  const [maxUses, setMaxUses] = useState<number | null>(null)
  const [allowPointManage, setAllowPointManage] = useState(true)
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'accepted' | 'ended'>('all')

  const filteredInvites = useMemo(() => {
    if (statusFilter === 'all') return invites
    if (statusFilter === 'active') {
      return invites.filter(
        (i) =>
          !i.isRevoked &&
          (i.status === OrgInviteStatuses.Active || i.status === OrgInviteStatuses.Used),
      )
    }
    if (statusFilter === 'accepted') {
      return invites.filter((i) => i.status === OrgInviteStatuses.Accepted)
    }
    return invites.filter(
      (i) =>
        i.isRevoked ||
        i.status === OrgInviteStatuses.Expired ||
        i.status === OrgInviteStatuses.Revoked ||
        i.status === OrgInviteStatuses.Rejected,
    )
  }, [invites, statusFilter])

  const handleSubmit = () => {
    void onCreate({
      role: withRole ? role : undefined,
      targetUserId: kind === 'member' && targetUserId ? targetUserId : undefined,
      targetStreamerUserId: kind === 'streamer' && targetUserId ? targetUserId : undefined,
      expireDays: expireDays > 0 ? expireDays : 7,
      maxUses: !targetUserId && maxUses && maxUses > 0 ? maxUses : undefined,
      allowPointManage: kind === 'streamer' ? allowPointManage : undefined,
    })
  }

  return (
    <div className="space-y-3">
      <Accordion className="border border-border/80 rounded-lg bg-card">
        <AccordionItem
          value="create-invite"
          className="border-none"
        >
          <AccordionTrigger className="px-4 py-3 text-xs font-semibold hover:no-underline">
            <span className="inline-flex items-center gap-1.5">
              <Link2 className="size-3.5 text-primary" />
              {kind === 'member' ? '创建成员邀请' : '创建主播授权邀请'}
            </span>
          </AccordionTrigger>
          <AccordionContent className="px-4 pb-4 pt-1 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {withRole ? (
                <FormField
                  label="加入角色"
                  className="min-w-0"
                >
                  <Select
                    value={String(role)}
                    onValueChange={(v) => {
                      if (v) setRole(Number(v))
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {canInviteAdmin ? <SelectItem value="1">Admin</SelectItem> : null}
                      <SelectItem value="2">Member</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              ) : null}

              <FormField
                label={`定向${kind === 'member' ? '成员' : '主播'}（选填）`}
                description="留空则生成公开邀请链接"
                className="min-w-0 sm:col-span-2"
              >
                <OrgUserAutocomplete
                  value={targetUserId}
                  onChange={(id) => setTargetUserId(id)}
                  placeholder={`输入 B 站 UID / 用户名搜索${kind === 'member' ? '成员' : '主播'}`}
                />
              </FormField>

              <FormField
                label="有效期（天）"
                className="min-w-0"
              >
                <div className="space-y-1.5">
                  <NumberField
                    value={expireDays}
                    min={1}
                    max={365}
                    onValueChange={(v) => setExpireDays(v ?? 7)}
                  />
                  <div className="flex items-center gap-1">
                    {[1, 7, 30].map((d) => (
                      <Button
                        key={d}
                        type="button"
                        size="xs"
                        variant={expireDays === d ? 'secondary' : 'ghost'}
                        onClick={() => setExpireDays(d)}
                      >
                        {d}天
                      </Button>
                    ))}
                  </div>
                </div>
              </FormField>

              {!targetUserId ? (
                <FormField
                  label="使用次数上限（选填）"
                  description="留空不限制次数"
                  className="min-w-0"
                >
                  <NumberField
                    value={maxUses}
                    min={1}
                    max={10000}
                    placeholder="不限"
                    onValueChange={(v) => setMaxUses(v)}
                  />
                </FormField>
              ) : null}
            </div>

            {kind === 'streamer' ? (
              <SettingRow
                title="同时申请积分与订单代管权限"
                description="关闭后组织仅可查看该主播的直播与分析数据，不可修改其积分规则或处理订单"
                variant="compact"
              >
                <Switch
                  checked={allowPointManage}
                  onCheckedChange={setAllowPointManage}
                />
              </SettingRow>
            ) : null}

            <div className="flex items-center justify-end pt-1">
              <Button
                variant="brand"
                disabled={creating}
                onClick={handleSubmit}
              >
                <Link2 className="size-3.5" />
                {creating
                  ? '生成中...'
                  : targetUserId
                    ? '发送定向邀请并复制链接'
                    : '生成并复制邀请链接'}
              </Button>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      <Card>
        <CardHeader className="p-3.5 border-b border-border/60 flex flex-row items-center justify-between flex-wrap gap-2 space-y-0">
          <CardTitle className="text-xs font-semibold">已发出邀请 ({invites.length})</CardTitle>

          <div className="flex items-center gap-2 flex-wrap">
            <Tabs
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as 'all' | 'active' | 'accepted' | 'ended')}
            >
              <TabsList>
                <TabsTrigger value="all">全部</TabsTrigger>
                <TabsTrigger value="active">有效</TabsTrigger>
                <TabsTrigger value="accepted">已接受</TabsTrigger>
                <TabsTrigger value="ended">已失效</TabsTrigger>
              </TabsList>
            </Tabs>

            <Button
              variant="outline"
              disabled={loading}
              onClick={onRefresh}
            >
              <RefreshCw className={loading ? 'size-3.5 animate-spin' : 'size-3.5'} />
              刷新
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-3.5">
          {loading && invites.length === 0 ? (
            <div className="py-8 flex-center">
              <Spin />
            </div>
          ) : filteredInvites.length === 0 ? (
            <Empty
              description={invites.length === 0 ? '暂无已发出的邀请' : '当前筛选下无邀请记录'}
              className="py-6"
            />
          ) : (
            <div className="divide-y divide-border/60">
              {filteredInvites.map((inv) => (
                <div
                  key={inv.token}
                  className="py-3 first:pt-0 last:pb-0 space-y-2 text-xs"
                >
                  <div className="flex-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <StatusBadge tone={inviteStatusTone(inv.status)}>
                        {inviteStatusLabel(inv.status)}
                      </StatusBadge>
                      <strong className="font-medium text-foreground text-xs">
                        {getInviteTargetName(inv)}
                      </strong>
                      {withRole && 'role' in inv ? (
                        <StatusBadge tone="info">{roleLabel(inv.role)}</StatusBadge>
                      ) : null}
                      {kind === 'streamer' &&
                      'allowPointManage' in inv &&
                      inv.allowPointManage === false ? (
                        <StatusBadge tone="neutral">仅直播数据</StatusBadge>
                      ) : null}
                    </div>

                    <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
                      过期时间: {formatOrgDateTime(inv.expiresAt)}
                    </span>
                  </div>

                  <div className="flex-between gap-2 text-[11px] text-muted-foreground flex-wrap">
                    <span>创建者: {getInviteCreatorName(inv)}</span>
                    <span className="font-mono tabular-nums">
                      使用次数: {inv.usedCount}
                      {inv.maxUses ? `/${inv.maxUses}` : ''}
                      {inv.lastUsedAt ? ` · 最近: ${formatShortDateTime(inv.lastUsedAt)}` : ''}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Input
                      value={inv.joinUrl}
                      readOnly
                      className="font-mono flex-1 bg-muted/30"
                    />
                    <CopyButton
                      text={inv.joinUrl}
                      label="复制"
                      toastMessage="邀请链接已复制"
                    />
                    {canRevokeInvite(inv.status, inv.isRevoked) ? (
                      <Popconfirm
                        title="确定撤销该邀请吗？"
                        description="撤销后链接将立即失效。"
                        confirmText="确认撤销"
                        destructive
                        onConfirm={() => onRevoke(inv.token)}
                      >
                        <Button
                          variant="ghost"
                          className="text-destructive hover:bg-destructive/10 shrink-0"
                        >
                          <ShieldAlert className="size-3.5" />
                          撤销
                        </Button>
                      </Popconfirm>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
