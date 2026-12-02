import { useSettingDraft } from '@vtsuru/api'
import {
  Badge,
  Button,
  confirm,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DraftSaveBar,
  Empty,
  FormField,
  Input,
  NumberField,
  PageHeader,
  SettingRow,
  SimpleTooltip,
  StatMetric,
  StatusBadge,
  SurfaceCard,
  Switch,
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
import { Check, Coins, Edit3, Gift, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useState } from 'react'

import {
  createDefaultAccountSettings,
  saveAccountSetting,
  type AccountSettings,
} from '../../auth/account'
import { useAccount } from '../../auth/useAccount'

type PointSettings = AccountSettings['point']

interface PointGood {
  id: number
  name: string
  cost: number
  stock: number
  enabled: boolean
  description: string
}

interface PointOrder {
  id: number
  viewer: string
  goodName: string
  cost: number
  status: 'pending' | 'fulfilled' | 'rejected'
  createdAt: string
}

interface PointLog {
  id: number
  viewer: string
  delta: number
  reason: string
  createdAt: string
}

interface CheckInRank {
  rank: number
  viewer: string
  streak: number
  totalDays: number
  points: number
}

const INITIAL_GOODS: PointGood[] = [
  {
    id: 1,
    name: '专属语音晚安祝福',
    cost: 500,
    stock: 20,
    enabled: true,
    description: '可指定称呼，录制 15 秒语音',
  },
  {
    id: 2,
    name: '歌回插队券',
    cost: 300,
    stock: 50,
    enabled: true,
    description: '下次歌回免排队点一首歌',
  },
  {
    id: 3,
    name: '亲签明信片',
    cost: 2000,
    stock: 5,
    enabled: true,
    description: '实体邮寄，兑换后请填写收件信息',
  },
]

const INITIAL_ORDERS: PointOrder[] = [
  {
    id: 501,
    viewer: '星尘旅人',
    goodName: '专属语音晚安祝福',
    cost: 500,
    status: 'pending',
    createdAt: '今天 19:40',
  },
  {
    id: 502,
    viewer: '白雾',
    goodName: '歌回插队券',
    cost: 300,
    status: 'fulfilled',
    createdAt: '昨天 21:15',
  },
]

const INITIAL_LOGS: PointLog[] = [
  {
    id: 1,
    viewer: '星尘旅人',
    delta: -500,
    reason: '兑换商品：专属语音晚安祝福',
    createdAt: '今天 19:40',
  },
  { id: 2, viewer: '白雾', delta: 1380, reason: '开通大航海舰长', createdAt: '今天 18:10' },
  {
    id: 3,
    viewer: '林间雪',
    delta: 14,
    reason: '每日直播间签到（连签 3 天）',
    createdAt: '今天 17:02',
  },
]

const INITIAL_RANKING: CheckInRank[] = [
  { rank: 1, viewer: '星尘旅人', streak: 28, totalDays: 142, points: 4820 },
  { rank: 2, viewer: '白雾', streak: 19, totalDays: 98, points: 3610 },
  { rank: 3, viewer: '林间雪', streak: 12, totalDays: 76, points: 2290 },
]

function normalizePointSettings(raw: PointSettings | null | undefined): PointSettings {
  const defaults = createDefaultAccountSettings().point
  return {
    enabled: raw?.enabled ?? defaults.enabled,
    pointName: (raw?.pointName ?? defaults.pointName).trim() || '积分',
    signInEnabled: raw?.signInEnabled ?? defaults.signInEnabled,
    signInBasePoint: Math.max(0, raw?.signInBasePoint ?? defaults.signInBasePoint),
    signInStreakBonus: Math.max(0, raw?.signInStreakBonus ?? defaults.signInStreakBonus),
    giftPointRatio: Math.max(0, raw?.giftPointRatio ?? defaults.giftPointRatio),
    scPointRatio: Math.max(0, raw?.scPointRatio ?? defaults.scPointRatio),
    guardCaptainPoint: Math.max(0, raw?.guardCaptainPoint ?? defaults.guardCaptainPoint),
    guardAdmiralPoint: Math.max(0, raw?.guardAdmiralPoint ?? defaults.guardAdmiralPoint),
    guardGovernorPoint: Math.max(0, raw?.guardGovernorPoint ?? defaults.guardGovernorPoint),
    enableCheckInRanking: raw?.enableCheckInRanking ?? defaults.enableCheckInRanking,
  }
}

export default function PointManagePage() {
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const [tab, setTab] = useState('goods')
  const [goods, setGoods] = useState<PointGood[]>(INITIAL_GOODS)
  const [orders, setOrders] = useState<PointOrder[]>(INITIAL_ORDERS)
  const [logs, setLogs] = useState<PointLog[]>(INITIAL_LOGS)
  const [ranking, setRanking] = useState<CheckInRank[]>(INITIAL_RANKING)

  const [goodOpen, setGoodOpen] = useState(false)
  const [editingGoodId, setEditingGoodId] = useState<number | null>(null)
  const [goodForm, setGoodForm] = useState({
    name: '',
    cost: 100,
    stock: 10,
    description: '',
    enabled: true,
  })

  const [adjustViewer, setAdjustViewer] = useState('')
  const [adjustDelta, setAdjustDelta] = useState(100)
  const [adjustReason, setAdjustReason] = useState('')

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } = useSettingDraft({
    source: account?.settings.point,
    normalize: normalizePointSettings,
    onSave: async (normalized) => {
      await saveAccountSetting('Point', normalized, isDemoMode)
      patchLocalSettings('point', normalized)
      toast.success('积分规则已保存')
      return true
    },
  })

  const openCreateGood = () => {
    setEditingGoodId(null)
    setGoodForm({ name: '', cost: 100, stock: 10, description: '', enabled: true })
    setGoodOpen(true)
  }

  const openEditGood = (good: PointGood) => {
    setEditingGoodId(good.id)
    setGoodForm({
      name: good.name,
      cost: good.cost,
      stock: good.stock,
      description: good.description,
      enabled: good.enabled,
    })
    setGoodOpen(true)
  }

  const handleSaveGood = () => {
    if (!goodForm.name.trim()) {
      toast.warning('请填写商品名称')
      return
    }
    const payload: PointGood = {
      id: editingGoodId ?? Date.now(),
      name: goodForm.name.trim(),
      cost: Math.max(0, goodForm.cost),
      stock: Math.max(0, goodForm.stock),
      description: goodForm.description.trim(),
      enabled: goodForm.enabled,
    }
    setGoods((prev) =>
      editingGoodId !== null
        ? prev.map((g) => (g.id === editingGoodId ? payload : g))
        : [payload, ...prev],
    )
    setGoodOpen(false)
    toast.success(editingGoodId !== null ? '商品已更新' : '已上架新商品')
  }

  const handleDeleteGood = async (good: PointGood) => {
    const ok = await confirm({
      title: `下架并删除「${good.name}」？`,
      description: '已有历史兑换订单不受影响。',
      confirmText: '确认删除',
      destructive: true,
    })
    if (!ok) return
    setGoods((prev) => prev.filter((g) => g.id !== good.id))
    toast.success('商品已删除')
  }

  const handleOrderStatus = (id: number, status: 'fulfilled' | 'rejected') => {
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)))
    toast.success(status === 'fulfilled' ? '订单已标记核销完成' : '已拒绝并退回积分')
  }

  const handleManualAdjust = () => {
    if (!adjustViewer.trim() || adjustDelta === 0) {
      toast.warning('请填写观众名称与非零变动分值')
      return
    }
    setLogs((prev) => [
      {
        id: Date.now(),
        viewer: adjustViewer.trim(),
        delta: adjustDelta,
        reason: adjustReason.trim() || '管理员手动调整',
        createdAt: '刚刚',
      },
      ...prev,
    ])
    setAdjustViewer('')
    setAdjustReason('')
    toast.success('已完成手动积分调整')
  }

  const handleResetRanking = async () => {
    const ok = await confirm({
      title: '重置本期签到排行榜？',
      description: '将清空本周期的连签统计（不影响观众已获得的积分余额）。',
      confirmText: '确认重置',
      destructive: true,
    })
    if (!ok) return
    setRanking([])
    toast.success('签到排行已重置')
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="积分、礼物商城与签到"
        description="配置礼物与签到积分换算规则，上架兑换商品并处理观众兑换订单。"
        badge={
          <StatusBadge tone={draft.enabled ? 'success' : 'neutral'}>
            {draft.enabled ? `单位：${draft.pointName}` : '积分系统已关闭'}
          </StatusBadge>
        }
        actions={
          <Button
            variant="brand"
            onClick={openCreateGood}
          >
            <Plus className="size-3.5" />
            新增商城商品
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="上架商品"
          value={goods.filter((g) => g.enabled).length}
          icon={<Gift className="size-3.5" />}
        />
        <StatMetric
          label="待处理订单"
          value={orders.filter((o) => o.status === 'pending').length}
        />
        <StatMetric
          label="今日签到基础分"
          value={`${draft.signInBasePoint} ${draft.pointName}`}
          icon={<Coins className="size-3.5" />}
        />
        <StatMetric
          label="上榜观众数"
          value={ranking.length}
        />
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(String(v))}
      >
        <TabsList>
          <TabsTrigger value="goods">商品管理 ({goods.length})</TabsTrigger>
          <TabsTrigger value="orders">兑换订单 ({orders.length})</TabsTrigger>
          <TabsTrigger value="logs">积分流水与调分</TabsTrigger>
          <TabsTrigger value="checkin">签到排行</TabsTrigger>
          <TabsTrigger value="rules">规则配置</TabsTrigger>
        </TabsList>

        <TabsContent
          value="goods"
          className="pt-2"
        >
          <SurfaceCard padding="md">
            {goods.length === 0 ? (
              <Empty
                title="暂无商品"
                action={
                  <Button
                    variant="brand"
                    onClick={openCreateGood}
                  >
                    新增商品
                  </Button>
                }
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>商品名称</TableHead>
                    <TableHead>所需{draft.pointName}</TableHead>
                    <TableHead>库存</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead>说明</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {goods.map((good) => (
                    <TableRow key={good.id}>
                      <TableCell className="font-medium">{good.name}</TableCell>
                      <TableCell className="tabular-nums">{good.cost}</TableCell>
                      <TableCell className="tabular-nums">{good.stock}</TableCell>
                      <TableCell>
                        <StatusBadge tone={good.enabled ? 'success' : 'neutral'}>
                          {good.enabled ? '上架中' : '已下架'}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-56 truncate">
                        {good.description || '-'}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <SimpleTooltip content="编辑商品">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label="编辑商品"
                              onClick={() => openEditGood(good)}
                            >
                              <Edit3 className="size-3.5" />
                            </Button>
                          </SimpleTooltip>
                          <SimpleTooltip content="删除商品">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label="删除商品"
                              onClick={() => void handleDeleteGood(good)}
                            >
                              <Trash2 className="size-3.5 text-destructive" />
                            </Button>
                          </SimpleTooltip>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </SurfaceCard>
        </TabsContent>

        <TabsContent
          value="orders"
          className="pt-2"
        >
          <SurfaceCard padding="md">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>订单号</TableHead>
                  <TableHead>兑换观众</TableHead>
                  <TableHead>商品</TableHead>
                  <TableHead>消耗</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>时间</TableHead>
                  <TableHead className="text-right">处理</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="font-mono">#{order.id}</TableCell>
                    <TableCell className="font-medium">{order.viewer}</TableCell>
                    <TableCell>{order.goodName}</TableCell>
                    <TableCell className="tabular-nums">{order.cost}</TableCell>
                    <TableCell>
                      <StatusBadge
                        tone={
                          order.status === 'fulfilled'
                            ? 'success'
                            : order.status === 'rejected'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {order.status === 'fulfilled'
                          ? '已完成'
                          : order.status === 'rejected'
                            ? '已退回'
                            : '待处理'}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{order.createdAt}</TableCell>
                    <TableCell className="text-right">
                      {order.status === 'pending' ? (
                        <div className="inline-flex gap-1">
                          <Button
                            variant="secondary"
                            onClick={() => handleOrderStatus(order.id, 'fulfilled')}
                          >
                            <Check className="size-3.5" />
                            核销
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => handleOrderStatus(order.id, 'rejected')}
                          >
                            <X className="size-3.5" />
                            退回
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">已完结</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </SurfaceCard>
        </TabsContent>

        <TabsContent
          value="logs"
          className="space-y-4 pt-2"
        >
          <SurfaceCard
            padding="md"
            className="flex flex-wrap items-end gap-3"
          >
            <FormField
              label="观众昵称 / UID"
              className="w-44"
            >
              <Input
                value={adjustViewer}
                onChange={(e) => setAdjustViewer(e.target.value)}
                placeholder="输入观众名称"
              />
            </FormField>
            <FormField
              label="增减数值（负数为扣分）"
              className="w-40"
            >
              <NumberField
                min={-100000}
                max={100000}
                step={10}
                value={adjustDelta}
                onValueChange={(v) => {
                  if (v !== null) setAdjustDelta(v)
                }}
              />
            </FormField>
            <FormField
              label="变动说明"
              className="flex-1 min-w-44"
            >
              <Input
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="例如：活动奖励补发"
              />
            </FormField>
            <Button
              variant="brand"
              onClick={handleManualAdjust}
            >
              执行调分
            </Button>
          </SurfaceCard>

          <SurfaceCard padding="md">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>观众</TableHead>
                  <TableHead>变动</TableHead>
                  <TableHead>原因</TableHead>
                  <TableHead>时间</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="font-medium">{log.viewer}</TableCell>
                    <TableCell
                      className={`tabular-nums font-medium ${log.delta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'}`}
                    >
                      {log.delta >= 0 ? `+${log.delta}` : log.delta}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{log.reason}</TableCell>
                    <TableCell className="text-muted-foreground">{log.createdAt}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </SurfaceCard>
        </TabsContent>

        <TabsContent
          value="checkin"
          className="space-y-3 pt-2"
        >
          <div className="flex justify-end">
            <Button
              variant="outline"
              onClick={() => void handleResetRanking()}
            >
              <RotateCcw className="size-3.5" />
              重置本期榜单
            </Button>
          </div>
          <SurfaceCard padding="md">
            {ranking.length === 0 ? (
              <Empty title="本期签到榜暂无记录" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>排名</TableHead>
                    <TableHead>观众</TableHead>
                    <TableHead>连续签到</TableHead>
                    <TableHead>累计天数</TableHead>
                    <TableHead>当前余额</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ranking.map((row) => (
                    <TableRow key={row.viewer}>
                      <TableCell>
                        <Badge variant={row.rank <= 3 ? 'secondary' : 'outline'}>#{row.rank}</Badge>
                      </TableCell>
                      <TableCell className="font-medium">{row.viewer}</TableCell>
                      <TableCell className="tabular-nums">{row.streak} 天</TableCell>
                      <TableCell className="tabular-nums">{row.totalDays} 天</TableCell>
                      <TableCell className="tabular-nums font-medium">{row.points}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </SurfaceCard>
        </TabsContent>

        <TabsContent
          value="rules"
          className="space-y-4 pt-2"
        >
          <SurfaceCard
            padding="lg"
            className="space-y-4"
          >
            <SettingRow
              title="启用积分系统"
              description="开启后自动记录直播间礼物与签到积分"
              variant="line"
            >
              <Switch
                checked={draft.enabled}
                onCheckedChange={(v) =>
                  updateDraft((d) => {
                    d.enabled = v
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="启用每日签到"
              description="允许观众在直播间或公开页每日签到"
              variant="line"
            >
              <Switch
                checked={draft.signInEnabled}
                onCheckedChange={(v) =>
                  updateDraft((d) => {
                    d.signInEnabled = v
                  })
                }
              />
            </SettingRow>
            <SettingRow
              title="公开签到排行榜"
              description="在公开主页展示连续签到榜单"
              variant="line"
            >
              <Switch
                checked={draft.enableCheckInRanking}
                onCheckedChange={(v) =>
                  updateDraft((d) => {
                    d.enableCheckInRanking = v
                  })
                }
              />
            </SettingRow>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              <FormField label="积分自定义名称">
                <Input
                  value={draft.pointName}
                  onChange={(e) =>
                    updateDraft((d) => {
                      d.pointName = e.target.value
                    })
                  }
                />
              </FormField>
              <FormField label="签到基础分">
                <NumberField
                  min={0}
                  max={10000}
                  value={draft.signInBasePoint}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.signInBasePoint = v
                      })
                  }}
                />
              </FormField>
              <FormField label="连签每日递增分">
                <NumberField
                  min={0}
                  max={1000}
                  value={draft.signInStreakBonus}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.signInStreakBonus = v
                      })
                  }}
                />
              </FormField>
              <FormField label="礼物换算倍率（每元）">
                <NumberField
                  min={0}
                  max={1000}
                  value={draft.giftPointRatio}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.giftPointRatio = v
                      })
                  }}
                />
              </FormField>
              <FormField label="SC 换算倍率（每元）">
                <NumberField
                  min={0}
                  max={1000}
                  value={draft.scPointRatio}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.scPointRatio = v
                      })
                  }}
                />
              </FormField>
              <FormField label="舰长入账积分">
                <NumberField
                  min={0}
                  max={500000}
                  step={100}
                  value={draft.guardCaptainPoint}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.guardCaptainPoint = v
                      })
                  }}
                />
              </FormField>
              <FormField label="提督入账积分">
                <NumberField
                  min={0}
                  max={500000}
                  step={500}
                  value={draft.guardAdmiralPoint}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.guardAdmiralPoint = v
                      })
                  }}
                />
              </FormField>
              <FormField label="总督入账积分">
                <NumberField
                  min={0}
                  max={2000000}
                  step={1000}
                  value={draft.guardGovernorPoint}
                  onValueChange={(v) => {
                    if (v !== null)
                      updateDraft((d) => {
                        d.guardGovernorPoint = v
                      })
                  }}
                />
              </FormField>
            </div>
          </SurfaceCard>

          <DraftSaveBar
            isDirty={isDirty}
            isSaving={isSaving}
            onSave={saveDraft}
            onReset={resetDraft}
          />
        </TabsContent>
      </Tabs>

      <Dialog
        open={goodOpen}
        onOpenChange={setGoodOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingGoodId !== null ? '编辑商品' : '新增商品'}</DialogTitle>
            <DialogDescription>设置商品消耗分值、剩余库存与兑换说明。</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <FormField
              label="商品名称"
              required
            >
              <Input
                value={goodForm.name}
                onChange={(e) => setGoodForm((f) => ({ ...f, name: e.target.value }))}
              />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label={`所需${draft.pointName}`}>
                <NumberField
                  min={0}
                  max={1000000}
                  step={10}
                  value={goodForm.cost}
                  onValueChange={(v) => {
                    if (v !== null) setGoodForm((f) => ({ ...f, cost: v }))
                  }}
                />
              </FormField>
              <FormField label="库存数量">
                <NumberField
                  min={0}
                  max={99999}
                  value={goodForm.stock}
                  onValueChange={(v) => {
                    if (v !== null) setGoodForm((f) => ({ ...f, stock: v }))
                  }}
                />
              </FormField>
            </div>
            <FormField label="兑换说明">
              <Input
                value={goodForm.description}
                onChange={(e) => setGoodForm((f) => ({ ...f, description: e.target.value }))}
              />
            </FormField>
            <SettingRow
              title="允许兑换"
              variant="compact"
            >
              <Switch
                checked={goodForm.enabled}
                onCheckedChange={(v) => setGoodForm((f) => ({ ...f, enabled: v }))}
              />
            </SettingRow>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setGoodOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              onClick={handleSaveGood}
            >
              保存商品
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
