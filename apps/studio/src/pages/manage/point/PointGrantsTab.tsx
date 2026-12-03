import type {
  GetApiPointGrantsParams,
  GrantIdRequest,
  GrantRuleResponseModel,
  RuleIdRequest,
  SaveGrantRuleRequest,
  ToggleGrantRuleRequest,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Empty,
  Input,
  Popconfirm,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  Spin,
  StatMetric,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toast,
} from '@vtsuru/ui'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Edit3,
  Gift,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { studioGet, studioPost } from '../../../auth/account'
import { createDemoGrantRules, createDemoGrantsData } from './demoData'
import { PointGrantRuleDialog, type RuleFormState } from './PointGrantRuleDialog'
import { PointManualGrantDialog } from './PointManualGrantDialog'
import {
  formatDateTime,
  getGoodsTypeText,
  GoodsStatus,
  GrantLimitMode,
  guardLevelName,
  GuardLevel,
  GuardLevelMatchMode,
  GuardQuantityMode,
  RewardGrantSource,
  RewardGrantStatus,
  type GrantRuleModel,
  type GrantStatsBadge,
  type OwnerGrantListResponse,
  type OwnerGrantRecordModel,
  type ResponsePointGoodsModel,
} from './types'

interface PointGrantsTabProps {
  goodsList: ResponsePointGoodsModel[]
  isDemoMode: boolean
  onStatsChange: (stats: GrantStatsBadge) => void
  onGoodsStockChanged: () => void
}

function limitModeText(mode: GrantLimitMode) {
  if (mode === GrantLimitMode.OncePerMonth) return '每自然月限 1 次'
  if (mode === GrantLimitMode.OnceForever) return '终生限 1 次'
  return '每次上舰都发'
}

function statusMeta(status: RewardGrantStatus) {
  switch (status) {
    case RewardGrantStatus.Unclaimed:
      return { label: '待领取', variant: 'warning' as const }
    case RewardGrantStatus.Claimed:
      return { label: '已领取', variant: 'success' as const }
    case RewardGrantStatus.Expired:
      return { label: '已过期', variant: 'secondary' as const }
    case RewardGrantStatus.Revoked:
      return { label: '已撤回', variant: 'outline' as const }
    case RewardGrantStatus.Failed:
      return { label: '发放失败', variant: 'destructive' as const }
  }
}

function computeDemoGrantResponse(
  list: OwnerGrantRecordModel[],
  page: number,
  pageSize: number,
  statusFilter: string,
  sourceFilter: string,
  keyword: string,
): OwnerGrantListResponse {
  const k = keyword.trim().toLowerCase()
  const filtered = list.filter((r) => {
    if (statusFilter !== 'all' && r.status !== Number(statusFilter)) return false
    if (sourceFilter !== 'all' && r.source !== Number(sourceFilter)) return false
    if (k) {
      const hit =
        r.receiverName.toLowerCase().includes(k) ||
        String(r.uId ?? '').includes(k) ||
        (r.remark ?? '').toLowerCase().includes(k)
      if (!hit) return false
    }
    return true
  })
  const start = (page - 1) * pageSize
  return {
    items: filtered.slice(start, start + pageSize),
    total: filtered.length,
    unclaimedCount: list.filter((r) => r.status === RewardGrantStatus.Unclaimed).length,
    claimedCount: list.filter((r) => r.status === RewardGrantStatus.Claimed).length,
    failedCount: list.filter((r) => r.status === RewardGrantStatus.Failed).length,
  }
}

export function PointGrantsTab({
  goodsList,
  isDemoMode,
  onStatsChange,
  onGoodsStockChanged,
}: PointGrantsTabProps) {
  const [rules, setRules] = useState<GrantRuleModel[]>(() =>
    isDemoMode ? createDemoGrantRules() : [],
  )
  const [loadingRules, setLoadingRules] = useState(false)

  const [demoAllGrants, setDemoAllGrants] = useState<OwnerGrantRecordModel[]>(
    () => createDemoGrantsData().items,
  )
  const [serverGrantsData, setServerGrantsData] = useState<OwnerGrantListResponse>({
    items: [],
    total: 0,
    unclaimedCount: 0,
    claimedCount: 0,
    failedCount: 0,
  })
  const [loadingGrants, setLoadingGrants] = useState(false)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [sourceFilter, setSourceFilter] = useState<string>('all')
  const [keyword, setKeyword] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 30

  const [showManualDialog, setShowManualDialog] = useState(false)
  const [showRuleDialog, setShowRuleDialog] = useState(false)
  const [savingRule, setSavingRule] = useState(false)
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null)

  const selectableGoods = useMemo(
    () => goodsList.filter((g) => g.status !== GoodsStatus.Removed),
    [goodsList],
  )

  const createEmptyRuleForm = (): RuleFormState => {
    const firstGoods = selectableGoods[0]
    const firstSub = firstGoods?.subItems?.[0]
    return {
      name: '',
      enabled: true,
      guardLevel: GuardLevel.Jianzhang,
      guardMatchMode: GuardLevelMatchMode.Exact,
      goodsId: firstGoods ? String(firstGoods.id) : '',
      subItemId: firstSub ? String(firstSub.id) : '',
      quantityMode: GuardQuantityMode.Fixed,
      quantity: 1,
      limitMode: GrantLimitMode.Unlimited,
      expireDays: 30,
      remark: '',
    }
  }

  const [ruleForm, setRuleForm] = useState<RuleFormState>(createEmptyRuleForm)

  const formSelectedGoods = useMemo(
    () => selectableGoods.find((g) => String(g.id) === ruleForm.goodsId),
    [selectableGoods, ruleForm.goodsId],
  )
  const formSubItems = useMemo(() => formSelectedGoods?.subItems ?? [], [formSelectedGoods])

  const loadRules = useCallback(async () => {
    setLoadingRules(true)
    try {
      if (isDemoMode) {
        setRules((prev) => (prev.length > 0 ? prev : createDemoGrantRules()))
      } else {
        const list = await studioGet<GrantRuleResponseModel[]>('/api/point/grant-rules')
        setRules(Array.isArray(list) ? list : [])
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '获取自动发放规则失败')
    } finally {
      setLoadingRules(false)
    }
  }, [isDemoMode])

  const loadGrants = useCallback(
    async (page = currentPage) => {
      if (isDemoMode) {
        const next = computeDemoGrantResponse(
          demoAllGrants,
          page,
          pageSize,
          statusFilter,
          sourceFilter,
          keyword,
        )
        onStatsChange({ unclaimed: next.unclaimedCount, failed: next.failedCount })
        return
      }
      setLoadingGrants(true)
      try {
        const data = await studioGet<OwnerGrantListResponse>('/api/point/grants', {
          params: {
            status:
              statusFilter === 'all' ? undefined : (Number(statusFilter) as RewardGrantStatus),
            source:
              sourceFilter === 'all' ? undefined : (Number(sourceFilter) as RewardGrantSource),
            keyword: keyword.trim() || undefined,
            page,
            pageSize,
          } satisfies GetApiPointGrantsParams,
        })
        setServerGrantsData(data)
        onStatsChange({ unclaimed: data.unclaimedCount, failed: data.failedCount })
      } catch (err) {
        toast.error(err instanceof Error ? err.message : '获取发放记录失败')
      } finally {
        setLoadingGrants(false)
      }
    },
    [
      isDemoMode,
      demoAllGrants,
      currentPage,
      pageSize,
      statusFilter,
      sourceFilter,
      keyword,
      onStatsChange,
    ],
  )

  useEffect(() => {
    if (isDemoMode) return
    let cancelled = false
    const fetchRules = async () => {
      try {
        const list = await studioGet<GrantRuleResponseModel[]>('/api/point/grant-rules')
        if (!cancelled) {
          setRules(Array.isArray(list) ? list : [])
        }
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : '获取自动发放规则失败')
        }
      }
    }
    void fetchRules()
    return () => {
      cancelled = true
    }
  }, [isDemoMode])

  useEffect(() => {
    if (isDemoMode) return
    let cancelled = false
    const fetchGrants = async () => {
      try {
        const data = await studioGet<OwnerGrantListResponse>('/api/point/grants', {
          params: {
            status:
              statusFilter === 'all' ? undefined : (Number(statusFilter) as RewardGrantStatus),
            source:
              sourceFilter === 'all' ? undefined : (Number(sourceFilter) as RewardGrantSource),
            keyword: keyword.trim() || undefined,
            page: currentPage,
            pageSize,
          } satisfies GetApiPointGrantsParams,
        })
        if (cancelled) return
        setServerGrantsData(data)
        onStatsChange({ unclaimed: data.unclaimedCount, failed: data.failedCount })
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : '获取发放记录失败')
        }
      }
    }
    void fetchGrants()
    return () => {
      cancelled = true
    }
  }, [isDemoMode, statusFilter, sourceFilter, currentPage, pageSize, keyword, onStatsChange])

  const grantsData = useMemo(
    () =>
      isDemoMode
        ? computeDemoGrantResponse(
            demoAllGrants,
            currentPage,
            pageSize,
            statusFilter,
            sourceFilter,
            keyword,
          )
        : serverGrantsData,
    [
      isDemoMode,
      demoAllGrants,
      currentPage,
      pageSize,
      statusFilter,
      sourceFilter,
      keyword,
      serverGrantsData,
    ],
  )

  const openCreateRule = () => {
    setRuleForm(createEmptyRuleForm())
    setShowRuleDialog(true)
  }

  const openEditRule = (rule: GrantRuleModel) => {
    setRuleForm({
      id: rule.id,
      name: rule.name,
      enabled: rule.enabled,
      guardLevel: rule.guardLevel,
      guardMatchMode: rule.guardMatchMode,
      goodsId: String(rule.goodsId),
      subItemId: rule.subItemId ? String(rule.subItemId) : '',
      quantityMode: rule.quantityMode,
      quantity: rule.quantity,
      limitMode: rule.limitMode,
      expireDays: rule.expireDays ?? 0,
      remark: rule.remark ?? '',
    })
    setShowRuleDialog(true)
  }

  const handleSaveRule = async () => {
    if (!ruleForm.goodsId) {
      toast.error('请选择关联的积分礼物')
      return
    }
    if (formSubItems.length > 0 && !ruleForm.subItemId) {
      toast.error('该礼物包含多个款式，请选择具体发放款式')
      return
    }

    setSavingRule(true)
    try {
      if (isDemoMode) {
        const goods = formSelectedGoods!
        const sub = formSubItems.find((s) => String(s.id) === ruleForm.subItemId)
        const generatedName =
          ruleForm.name.trim() || `${guardLevelName(ruleForm.guardLevel)} · ${goods.name}`
        const nextRule: GrantRuleModel = {
          id: ruleForm.id ?? Date.now(),
          name: generatedName,
          enabled: ruleForm.enabled,
          triggerType: 0,
          guardLevel: ruleForm.guardLevel,
          guardMatchMode: ruleForm.guardMatchMode,
          goodsId: goods.id,
          subItemId: sub?.id ?? null,
          goodsName: goods.name,
          subItemName: sub?.name ?? null,
          goodsType: goods.type,
          goodsStatus: goods.status,
          remainingStock: sub ? sub.count : goods.count,
          quantityMode: ruleForm.quantityMode,
          quantity: ruleForm.quantity || 1,
          limitMode: ruleForm.limitMode,
          expireDays: ruleForm.expireDays > 0 ? ruleForm.expireDays : null,
          remark: ruleForm.remark.trim() || null,
          createAt: Date.now(),
        }
        setRules((prev) =>
          ruleForm.id
            ? prev.map((r) => (r.id === ruleForm.id ? nextRule : r))
            : [nextRule, ...prev],
        )
      } else {
        await studioPost<GrantRuleResponseModel>('/api/point/grant-rules', {
          id: ruleForm.id,
          name: ruleForm.name.trim() || undefined,
          enabled: ruleForm.enabled,
          guardLevel: ruleForm.guardLevel,
          guardMatchMode: ruleForm.guardMatchMode,
          goodsId: Number(ruleForm.goodsId),
          subItemId: formSubItems.length > 0 ? Number(ruleForm.subItemId) : null,
          quantityMode: ruleForm.quantityMode,
          quantity: ruleForm.quantity || 1,
          limitMode: ruleForm.limitMode,
          expireDays: ruleForm.expireDays > 0 ? ruleForm.expireDays : null,
          remark: ruleForm.remark.trim() || undefined,
        } satisfies SaveGrantRuleRequest)
        await loadRules()
      }
      toast.success(ruleForm.id ? '已更新自动发放规则' : '已创建自动发放规则')
      setShowRuleDialog(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存规则失败')
    } finally {
      setSavingRule(false)
    }
  }

  const handleToggleRule = async (rule: GrantRuleModel, enabled: boolean) => {
    try {
      if (!isDemoMode) {
        await studioPost<boolean>('/api/point/grant-rules/toggle', {
          id: rule.id,
          enabled,
        } satisfies ToggleGrantRuleRequest)
      }
      setRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, enabled } : r)))
      toast.success(enabled ? '已启用该发放规则' : '已停用该发放规则')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '切换规则状态失败')
    }
  }

  const handleDeleteRule = async (rule: GrantRuleModel) => {
    try {
      if (!isDemoMode) {
        await studioPost<boolean>('/api/point/grant-rules/delete', {
          id: rule.id,
        } satisfies RuleIdRequest)
      }
      setRules((prev) => prev.filter((r) => r.id !== rule.id))
      toast.success('已删除发放规则')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除规则失败')
    }
  }

  const handleRevokeGrant = async (record: OwnerGrantRecordModel) => {
    setActionLoadingId(record.id)
    try {
      if (isDemoMode) {
        setDemoAllGrants((prev) =>
          prev.map((r) => (r.id === record.id ? { ...r, status: RewardGrantStatus.Revoked } : r)),
        )
      } else {
        await studioPost('/api/point/grants/revoke', { id: record.id } satisfies GrantIdRequest)
        await loadGrants()
      }
      toast.success('已撤回该发放记录并归还库存')
      onGoodsStockChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '撤回失败')
    } finally {
      setActionLoadingId(null)
    }
  }

  const handleRetryGrant = async (record: OwnerGrantRecordModel) => {
    setActionLoadingId(record.id)
    try {
      if (isDemoMode) {
        setDemoAllGrants((prev) =>
          prev.map((r) =>
            r.id === record.id
              ? { ...r, status: RewardGrantStatus.Unclaimed, failReason: null }
              : r,
          ),
        )
      } else {
        await studioPost('/api/point/grants/retry', { id: record.id } satisfies GrantIdRequest)
        await loadGrants()
      }
      toast.success('已重新发放至观众待领取列表')
      onGoodsStockChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '重试发放失败')
    } finally {
      setActionLoadingId(null)
    }
  }

  const totalPages = Math.max(1, Math.ceil(grantsData.total / pageSize))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatMetric
          label="待观众领取"
          value={grantsData.unclaimedCount}
          icon={<Clock className="size-3.5 text-amber-500" />}
        />
        <StatMetric
          label="已领取转订单"
          value={grantsData.claimedCount}
          icon={<CheckCircle2 className="size-3.5 text-emerald-500" />}
        />
        <StatMetric
          label="发放失败（待补发）"
          value={grantsData.failedCount}
          icon={<AlertCircle className="size-3.5 text-destructive" />}
        />
      </div>

      <Card>
        <CardHeader className="py-3 px-4 flex-between flex-row flex-wrap gap-2 space-y-0 border-b border-border/60">
          <div className="space-y-0.5">
            <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
              <Gift className="size-3.5 text-primary" />
              上舰自动发放规则
            </CardTitle>
            <p className="text-[11px] text-muted-foreground m-0">
              观众上舰时自动按规则锁定库存并下发至其待领取列表；未认证观众认证 B 站账号后自动认领。
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              onClick={() => setShowManualDialog(true)}
            >
              <Send className="size-3.5" />
              手动定向发放
            </Button>
            <Button
              variant="brand"
              onClick={openCreateRule}
            >
              <Plus className="size-3.5" />
              新建规则
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-4">
          {loadingRules ? (
            <div className="py-10 flex-center">
              <Spin />
            </div>
          ) : rules.length === 0 ? (
            <Empty description="暂未配置上舰自动发放规则，可点击右上角新建规则或使用手动定向发放" />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className={`p-3 rounded-lg border border-border/80 bg-muted/15 flex flex-col gap-2.5 ${
                    !rule.enabled ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Badge
                        variant="secondary"
                        size="xs"
                      >
                        {guardLevelName(rule.guardLevel)}
                        {rule.guardMatchMode === GuardLevelMatchMode.AtLeast ? '及以上' : ''}
                      </Badge>
                      <span className="text-xs font-semibold text-foreground truncate">
                        {rule.name}
                      </span>
                    </div>
                    <Switch
                      checked={rule.enabled}
                      onCheckedChange={(v) => void handleToggleRule(rule, Boolean(v))}
                    />
                  </div>

                  <div className="text-xs text-muted-foreground space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-foreground font-medium">
                        {rule.goodsName}
                        {rule.subItemName ? ` · ${rule.subItemName}` : ''}
                      </span>
                      <Badge
                        variant="outline"
                        size="xs"
                      >
                        {getGoodsTypeText(rule.goodsType)}
                      </Badge>
                      {rule.goodsStatus !== GoodsStatus.Normal && (
                        <Badge
                          variant="destructive"
                          size="xs"
                        >
                          已下架/不可用
                        </Badge>
                      )}
                      <span className="text-[11px] tabular-nums">
                        库存：{rule.remainingStock == null ? '不限' : rule.remainingStock}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap text-[11px]">
                      <span>
                        {rule.quantityMode === GuardQuantityMode.PerMonth
                          ? `按月发放（每月 ×${rule.quantity}）`
                          : `固定发放 ×${rule.quantity}`}
                      </span>
                      <span>·</span>
                      <span>{limitModeText(rule.limitMode)}</span>
                      <span>·</span>
                      <span>{rule.expireDays ? `${rule.expireDays} 天内有效` : '永不过期'}</span>
                    </div>
                    {rule.remark && <p className="text-[11px] truncate m-0">留言：{rule.remark}</p>}
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-border/50">
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => openEditRule(rule)}
                    >
                      <Edit3 className="size-3" />
                      编辑
                    </Button>
                    <Popconfirm
                      title="确认删除该自动发放规则？"
                      description="不影响已发出的历史记录。"
                      confirmText="确认删除"
                      destructive
                      onConfirm={() => handleDeleteRule(rule)}
                    >
                      <Button
                        variant="ghost"
                        size="xs"
                        className="text-destructive"
                      >
                        <Trash2 className="size-3" />
                        删除
                      </Button>
                    </Popconfirm>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="py-3 px-4 flex-between flex-row flex-wrap gap-2 space-y-0 border-b border-border/60">
          <CardTitle className="text-xs font-semibold">发放记录</CardTitle>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative w-44">
              <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="搜索昵称 / UID / 备注"
                className="pl-8"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setCurrentPage(1)
                    void loadGrants(1)
                  }
                }}
              />
            </div>

            <Select
              value={statusFilter}
              onValueChange={(v) => {
                if (!v) return
                setStatusFilter(v)
                setCurrentPage(1)
              }}
            >
              <SelectTrigger className="w-28">
                <SelectValue placeholder="状态" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部状态</SelectItem>
                <SelectItem value={String(RewardGrantStatus.Unclaimed)}>待领取</SelectItem>
                <SelectItem value={String(RewardGrantStatus.Claimed)}>已领取</SelectItem>
                <SelectItem value={String(RewardGrantStatus.Failed)}>发放失败</SelectItem>
                <SelectItem value={String(RewardGrantStatus.Expired)}>已过期</SelectItem>
                <SelectItem value={String(RewardGrantStatus.Revoked)}>已撤回</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={sourceFilter}
              onValueChange={(v) => {
                if (!v) return
                setSourceFilter(v)
                setCurrentPage(1)
              }}
            >
              <SelectTrigger className="w-28">
                <SelectValue placeholder="来源" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部来源</SelectItem>
                <SelectItem value={String(RewardGrantSource.GuardAuto)}>上舰自动</SelectItem>
                <SelectItem value={String(RewardGrantSource.Manual)}>手动发放</SelectItem>
              </SelectContent>
            </Select>

            <Button
              variant="outline"
              size="icon-sm"
              disabled={loadingGrants}
              aria-label="刷新发放记录"
              onClick={() => void loadGrants()}
            >
              <RefreshCw className={loadingGrants ? 'size-3.5 animate-spin' : 'size-3.5'} />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loadingGrants ? (
            <div className="py-12 flex-center">
              <Spin />
            </div>
          ) : grantsData.items.length === 0 ? (
            <div className="py-12">
              <Empty description="暂无符合条件的发放记录" />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>接收观众</TableHead>
                      <TableHead>发放礼物</TableHead>
                      <TableHead>来源</TableHead>
                      <TableHead>状态</TableHead>
                      <TableHead>发放 / 过期时间</TableHead>
                      <TableHead className="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {grantsData.items.map((row) => {
                      const meta = statusMeta(row.status)
                      return (
                        <TableRow key={row.id}>
                          <TableCell>
                            <div className="flex flex-col gap-0.5 min-w-32">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-medium text-foreground">
                                  {row.receiverName}
                                </span>
                                {row.isAuthed && (
                                  <SimpleTooltip content="已完成 B 站认证，可直接在其账号内领取">
                                    <ShieldCheck className="size-3.5 text-emerald-600 shrink-0" />
                                  </SimpleTooltip>
                                )}
                              </div>
                              <span className="text-[11px] text-muted-foreground font-mono">
                                {row.uId ? `UID ${row.uId}` : '等待认证绑定'}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-0.5 min-w-40">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-medium text-foreground">
                                  {row.goodsName}
                                  {row.subItemName ? ` · ${row.subItemName}` : ''}
                                </span>
                                <Badge
                                  variant="secondary"
                                  size="xs"
                                  className="tabular-nums"
                                >
                                  ×{row.quantity}
                                </Badge>
                              </div>
                              {row.remark && (
                                <p className="text-[11px] text-muted-foreground line-clamp-1 m-0">
                                  {row.remark}
                                </p>
                              )}
                              {row.failReason && (
                                <p className="text-[11px] text-destructive m-0">{row.failReason}</p>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              size="xs"
                            >
                              {row.source === RewardGrantSource.GuardAuto ? '上舰自动' : '手动发放'}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-0.5 items-start">
                              <Badge
                                variant={meta.variant}
                                size="xs"
                              >
                                {meta.label}
                              </Badge>
                              {row.orderId && (
                                <span className="text-[11px] text-muted-foreground font-mono">
                                  订单 #{row.orderId}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
                            <div>发：{formatDateTime(row.createAt)}</div>
                            {row.claimedAt ? (
                              <div>领：{formatDateTime(row.claimedAt)}</div>
                            ) : row.expireAt ? (
                              <div>止：{formatDateTime(row.expireAt)}</div>
                            ) : (
                              <div>止：永不过期</div>
                            )}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            {row.status === RewardGrantStatus.Unclaimed ? (
                              <Popconfirm
                                title="确认撤回该发放记录？"
                                description="撤回后观众将无法领取，已占用库存会自动归还。"
                                confirmText="确认撤回"
                                destructive
                                onConfirm={() => handleRevokeGrant(row)}
                              >
                                <Button
                                  variant="ghost"
                                  size="xs"
                                  disabled={actionLoadingId === row.id}
                                >
                                  <Undo2 className="size-3" />
                                  撤回
                                </Button>
                              </Popconfirm>
                            ) : row.status === RewardGrantStatus.Failed ? (
                              <Button
                                variant="outline"
                                size="xs"
                                disabled={actionLoadingId === row.id}
                                onClick={() => void handleRetryGrant(row)}
                              >
                                <RotateCcw className="size-3" />
                                重试发放
                              </Button>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>

              {grantsData.total > pageSize && (
                <div className="flex-between px-4 py-2.5 border-t border-border/60 text-xs text-muted-foreground">
                  <span className="tabular-nums">共 {grantsData.total} 条记录</span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage((p) => p - 1)}
                    >
                      上一页
                    </Button>
                    <span className="tabular-nums">
                      {currentPage} / {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => p + 1)}
                    >
                      下一页
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <PointGrantRuleDialog
        open={showRuleDialog}
        onOpenChange={setShowRuleDialog}
        ruleForm={ruleForm}
        onRuleFormChange={setRuleForm}
        selectableGoods={selectableGoods}
        formSubItems={formSubItems}
        savingRule={savingRule}
        onSave={() => void handleSaveRule()}
      />

      <PointManualGrantDialog
        open={showManualDialog}
        onOpenChange={setShowManualDialog}
        goodsList={goodsList}
        isDemoMode={isDemoMode}
        onGranted={(created) => {
          if (isDemoMode) {
            setDemoAllGrants((prev) => [...created, ...prev])
          } else {
            setCurrentPage(1)
            void loadGrants(1)
          }
          onGoodsStockChanged()
        }}
      />
    </div>
  )
}
