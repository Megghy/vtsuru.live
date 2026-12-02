import { useNavigate, useParams } from '@tanstack/react-router'
import {
  Badge,
  Button,
  CopyButton,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatMetric,
  StatusBadge,
  SurfaceCard,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import { ArrowRight, Building2, Check, CheckCircle2, Plus, Shield, Users } from 'lucide-react'
import { useState } from 'react'

import { PublicSiteHeader } from '../../layout/PublicSiteHeader'
import { getStudioOrigin } from '../manage/_helpers'

type OrgRole = 'Owner' | 'Admin' | 'Member'

interface OrgSummary {
  id: number
  name: string
  role: OrgRole
  streamerCount: number
  memberCount: number
  inviteCode: string
  description: string
}

const INITIAL_ORGS: OrgSummary[] = [
  {
    id: 101,
    name: '星轨虚拟社团',
    role: 'Owner',
    streamerCount: 4,
    memberCount: 7,
    inviteCode: 'STAR-2026-INV',
    description: '统一管理社团主播日程、直播数据与商城核销代管。',
  },
  {
    id: 102,
    name: '深夜歌回联合会',
    role: 'Member',
    streamerCount: 6,
    memberCount: 11,
    inviteCode: 'NIGHT-2026-INV',
    description: '跨频道歌回联动与共享数据统计。',
  },
]

export function OrgIndexPage() {
  const navigate = useNavigate()
  const [orgs, setOrgs] = useState<OrgSummary[]>(INITIAL_ORGS)
  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [grants, setGrants] = useState([
    { id: 1, orgName: '星轨虚拟社团', scope: '直播数据 + 积分与商城代管', active: true },
  ])

  const handleCreateOrg = () => {
    const name = newName.trim()
    if (!name) {
      toast.warning('请填写组织名称')
      return
    }
    const created: OrgSummary = {
      id: Date.now(),
      name,
      role: 'Owner',
      streamerCount: 1,
      memberCount: 1,
      inviteCode: `ORG-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      description: newDesc.trim() || '新建主播协作组织',
    }
    setOrgs((prev) => [created, ...prev])
    setNewName('')
    setNewDesc('')
    setCreateOpen(false)
    toast.success(`已创建组织「${name}」`)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="组织协作"
        description="管理公会与多主播社团成员分工、主播代管授权以及跨频道数据分析。"
        actions={
          <Button
            variant="brand"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="size-3.5" />
            创建组织
          </Button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {orgs.map((org) => (
          <SurfaceCard
            key={org.id}
            padding="lg"
            className="flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Building2 className="size-4 text-[var(--brand)] shrink-0" />
                  <h2 className="text-sm font-semibold text-foreground truncate">{org.name}</h2>
                </div>
                <Badge variant={org.role === 'Owner' ? 'default' : 'secondary'}>{org.role}</Badge>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{org.description}</p>
              <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                <span>主播数：{org.streamerCount}</span>
                <span>成员数：{org.memberCount}</span>
              </div>
            </div>

            <div className="flex-between pt-2 border-t border-border/60">
              <CopyButton
                text={`${getStudioOrigin()}/org/join?code=${org.inviteCode}`}
                label="复制邀请链接"
                toastMessage="组织邀请链接已复制"
              />
              <Button
                variant="brand"
                onClick={() =>
                  void navigate({ to: '/org/$orgId', params: { orgId: String(org.id) } })
                }
              >
                进入组织
                <ArrowRight className="size-3.5" />
              </Button>
            </div>
          </SurfaceCard>
        ))}
      </div>

      <SurfaceCard
        padding="lg"
        className="space-y-3"
      >
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Shield className="size-4 text-[var(--brand)]" />
          <span>我的代管授权管理</span>
        </div>
        {grants.length === 0 ? (
          <Empty
            title="暂无对外授权"
            description="授权组织代管后可在此随时撤销。"
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>被授权组织</TableHead>
                <TableHead>权限范围</TableHead>
                <TableHead>状态</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {grants.map((g) => (
                <TableRow key={g.id}>
                  <TableCell className="font-medium">{g.orgName}</TableCell>
                  <TableCell className="text-muted-foreground">{g.scope}</TableCell>
                  <TableCell>
                    <StatusBadge tone={g.active ? 'success' : 'neutral'}>
                      {g.active ? '生效中' : '已撤销'}
                    </StatusBadge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setGrants((prev) =>
                          prev.map((item) =>
                            item.id === g.id ? { ...item, active: !item.active } : item,
                          ),
                        )
                        toast.success(g.active ? '已撤销该组织的代管授权' : '已重新启用授权')
                      }}
                    >
                      {g.active ? '撤销授权' : '恢复授权'}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SurfaceCard>

      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>创建协作组织</DialogTitle>
            <DialogDescription>
              创建后你将作为 Owner 获得全部成员管理与代管审批权限。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <FormField
              label="组织名称"
              required
            >
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="例如：星轨虚拟社团"
              />
            </FormField>
            <FormField label="简介说明">
              <Input
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="选填：组织定位或协作范围"
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              onClick={handleCreateOrg}
            >
              立即创建
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function OrgDetailPage() {
  const params = useParams({ strict: false }) as { orgId?: string }
  const orgId = Number(params.orgId || 101)
  const org = INITIAL_ORGS.find((o) => o.id === orgId) ?? INITIAL_ORGS[0]!

  const [roleView, setRoleView] = useState<OrgRole>(org.role)
  const [tab, setTab] = useState('analytics')
  const isManager = roleView === 'Owner' || roleView === 'Admin'

  const inviteUrl = `${getStudioOrigin()}/org/join?code=${org.inviteCode}`

  const streamers = [
    { name: '星野璃音', slug: 'demo', fans: 25040, guards: 151, status: '已授权代管' },
    { name: '白雾 Kirika', slug: 'kiri', fans: 18420, guards: 94, status: '已授权代管' },
  ]

  const members = [
    { name: '运营主理人', role: 'Owner', joinedAt: '2026-06-01' },
    { name: '场控助理 A', role: 'Admin', joinedAt: '2026-08-14' },
    { name: '数据分析师', role: 'Member', joinedAt: '2026-10-03' },
  ]

  const auditLogs = [
    { id: 1, actor: '运营主理人', action: '代管调整星野璃音频道观众积分 +200', time: '今天 18:10' },
    { id: 2, actor: '场控助理 A', action: '核销兑换订单 #502（歌回插队券）', time: '昨天 21:20' },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title={org.name}
        description={org.description}
        badge={<StatusBadge tone="info">当前视角：{roleView}</StatusBadge>}
        actions={
          <>
            <Select
              value={roleView}
              onValueChange={(v) => {
                if (v === 'Owner' || v === 'Admin' || v === 'Member') {
                  setRoleView(v)
                  if (v === 'Member' && !['analytics', 'records'].includes(tab)) {
                    setTab('analytics')
                  }
                }
              }}
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Owner">权限视角：Owner</SelectItem>
                <SelectItem value="Admin">权限视角：Admin</SelectItem>
                <SelectItem value="Member">权限视角：Member</SelectItem>
              </SelectContent>
            </Select>
            <CopyButton
              text={inviteUrl}
              label="复制邀请链接"
              toastMessage="邀请链接已复制"
            />
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="旗下主播"
          value={streamers.length}
          icon={<Users className="size-3.5" />}
        />
        <StatMetric
          label="组织成员"
          value={members.length}
        />
        <StatMetric
          label="总计粉丝"
          value="43,460"
        />
        <StatMetric
          label="总计大航海"
          value={245}
        />
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(String(v))}
      >
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="analytics">数据分析</TabsTrigger>
          <TabsTrigger value="records">直播记录</TabsTrigger>
          {isManager ? (
            <>
              <TabsTrigger value="streamers">主播管理</TabsTrigger>
              <TabsTrigger value="members">成员管理</TabsTrigger>
              <TabsTrigger value="points">积分代管</TabsTrigger>
              <TabsTrigger value="orders">订单代管</TabsTrigger>
              <TabsTrigger value="audit">审计日志</TabsTrigger>
            </>
          ) : null}
        </TabsList>

        <TabsContent
          value="analytics"
          className="pt-2"
        >
          <SurfaceCard
            padding="lg"
            className="space-y-2 text-xs text-muted-foreground"
          >
            <div className="text-sm font-semibold text-foreground">组织周期汇总</div>
            <div>近 7 天社团合计开播 11 场，净增粉丝 +1,240，新增大航海 19 位。</div>
          </SurfaceCard>
        </TabsContent>

        <TabsContent
          value="records"
          className="pt-2"
        >
          <SurfaceCard padding="md">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>主播</TableHead>
                  <TableHead>直播标题</TableHead>
                  <TableHead>时长</TableHead>
                  <TableHead>峰值人气</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="font-medium">星野璃音</TableCell>
                  <TableCell>晚间歌回点播场</TableCell>
                  <TableCell>165 分钟</TableCell>
                  <TableCell className="tabular-nums">1,840</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-medium">白雾 Kirika</TableCell>
                  <TableCell>棉花糖杂谈与新日程公布</TableCell>
                  <TableCell>120 分钟</TableCell>
                  <TableCell className="tabular-nums">1,290</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </SurfaceCard>
        </TabsContent>

        {isManager ? (
          <>
            <TabsContent
              value="streamers"
              className="pt-2"
            >
              <SurfaceCard padding="md">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>主播</TableHead>
                      <TableHead>粉丝数</TableHead>
                      <TableHead>大航海</TableHead>
                      <TableHead>授权状态</TableHead>
                      <TableHead className="text-right">代管入口</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {streamers.map((s) => (
                      <TableRow key={s.slug}>
                        <TableCell className="font-medium">{s.name}</TableCell>
                        <TableCell className="tabular-nums">{s.fans.toLocaleString()}</TableCell>
                        <TableCell className="tabular-nums">{s.guards}</TableCell>
                        <TableCell>
                          <StatusBadge tone="success">{s.status}</StatusBadge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            onClick={() =>
                              window.open(
                                `/manage?as=${encodeURIComponent(s.slug)}`,
                                '_blank',
                                'noopener,noreferrer',
                              )
                            }
                          >
                            进入代管工作台
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </SurfaceCard>
            </TabsContent>

            <TabsContent
              value="members"
              className="pt-2"
            >
              <SurfaceCard padding="md">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>成员</TableHead>
                      <TableHead>角色</TableHead>
                      <TableHead>加入日期</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {members.map((m) => (
                      <TableRow key={m.name}>
                        <TableCell className="font-medium">{m.name}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">{m.role}</Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground font-mono">
                          {m.joinedAt}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </SurfaceCard>
            </TabsContent>

            <TabsContent
              value="points"
              className="pt-2"
            >
              <SurfaceCard
                padding="lg"
                className="flex-between flex-wrap gap-3"
              >
                <div className="space-y-1">
                  <div className="text-sm font-semibold">积分代管操作</div>
                  <div className="text-xs text-muted-foreground">
                    可批量为已授权主播的频道执行活动发分或补分，所有变动自动写入审计日志。
                  </div>
                </div>
                <Button
                  variant="brand"
                  onClick={() => toast.success('已向授权主播同步活动积分任务')}
                >
                  发起代管调分
                </Button>
              </SurfaceCard>
            </TabsContent>

            <TabsContent
              value="orders"
              className="pt-2"
            >
              <SurfaceCard
                padding="lg"
                className="flex-between flex-wrap gap-3"
              >
                <div className="space-y-1">
                  <div className="text-sm font-semibold">商城订单代管队列</div>
                  <div className="text-xs text-muted-foreground">
                    当前待核销跨主播兑换订单：1 笔
                  </div>
                </div>
                <Button
                  variant="secondary"
                  onClick={() => toast.success('已完成待核销订单代管确认')}
                >
                  <Check className="size-3.5" />
                  一键确认已发货
                </Button>
              </SurfaceCard>
            </TabsContent>

            <TabsContent
              value="audit"
              className="pt-2"
            >
              <SurfaceCard padding="md">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>操作人</TableHead>
                      <TableHead>操作详情</TableHead>
                      <TableHead>时间</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {auditLogs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="font-medium">{log.actor}</TableCell>
                        <TableCell>{log.action}</TableCell>
                        <TableCell className="text-muted-foreground">{log.time}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </SurfaceCard>
            </TabsContent>
          </>
        ) : null}
      </Tabs>
    </div>
  )
}

export function OrgJoinPage() {
  const navigate = useNavigate()
  const code =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('code')?.trim() || 'STAR-2026-INV'
      : 'STAR-2026-INV'
  const [joined, setJoined] = useState(false)

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />
      <div className="max-w-lg mx-auto w-full px-4 py-14">
        <SurfaceCard
          padding="lg"
          className="space-y-4"
        >
          {joined ? (
            <>
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-sm font-semibold">
                <CheckCircle2 className="size-5" />
                <span>已成功加入组织「星轨虚拟社团」</span>
              </div>
              <p className="text-xs text-muted-foreground">
                你现在可以在组织工作台查看成员协作与数据分析内容。
              </p>
              <Button
                variant="brand"
                onClick={() => void navigate({ to: '/org' })}
              >
                进入组织协作
              </Button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Building2 className="size-5 text-[var(--brand)]" />
                <span>确认加入组织邀请</span>
              </div>
              <div className="rounded-md border border-border bg-muted/40 p-3.5 space-y-1 text-xs">
                <div className="flex-between">
                  <span className="text-muted-foreground">目标组织</span>
                  <span className="font-semibold text-foreground">星轨虚拟社团</span>
                </div>
                <div className="flex-between">
                  <span className="text-muted-foreground">邀请码</span>
                  <span className="font-mono text-foreground">{code}</span>
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                加入后默认授予普通成员身份；如需向组织开放代管权限，可在「我的代管授权管理」中单独开启。
              </p>
              <div className="flex gap-2 pt-1">
                <Button
                  variant="brand"
                  onClick={() => {
                    setJoined(true)
                    toast.success('已接受组织邀请')
                  }}
                >
                  确认加入组织
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void navigate({ to: '/org' })}
                >
                  返回组织列表
                </Button>
              </div>
            </>
          )}
        </SurfaceCard>
      </div>
    </div>
  )
}
