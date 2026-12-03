import type {
  GetApiHistoryGuardsListParams,
  GuardMemberModel,
  ManualGrantRequest,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  NumberField,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { Gift, RefreshCw, Search, Send, Users } from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioGet, studioPost } from '../../../auth/account'
import { createDemoActiveGuards } from './demoData'
import {
  getGoodsTypeText,
  GoodsStatus,
  RewardGrantSource,
  RewardGrantStatus,
  type ActiveGuardMemberItem,
  type OwnerGrantRecordModel,
  type ResponsePointGoodsModel,
} from './types'

interface PointManualGrantDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  goodsList: ResponsePointGoodsModel[]
  isDemoMode: boolean
  onGranted: (created: OwnerGrantRecordModel[]) => void
}

export function PointManualGrantDialog({
  open,
  onOpenChange,
  goodsList,
  isDemoMode,
  onGranted,
}: PointManualGrantDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      {open ? (
        <PointManualGrantDialogBody
          onOpenChange={onOpenChange}
          goodsList={goodsList}
          isDemoMode={isDemoMode}
          onGranted={onGranted}
        />
      ) : null}
    </Dialog>
  )
}

function PointManualGrantDialogBody({
  onOpenChange,
  goodsList,
  isDemoMode,
  onGranted,
}: Omit<PointManualGrantDialogProps, 'open'>) {
  const availableGoods = useMemo(
    () => goodsList.filter((g) => g.status === GoodsStatus.Normal),
    [goodsList],
  )

  const [selectedGoodsId, setSelectedGoodsId] = useState(() =>
    availableGoods[0] ? String(availableGoods[0].id) : '',
  )
  const [selectedSubItemId, setSelectedSubItemId] = useState(() =>
    availableGoods[0]?.subItems?.[0] ? String(availableGoods[0].subItems[0].id) : '',
  )
  const [quantity, setQuantity] = useState(1)
  const [expireDays, setExpireDays] = useState(30)
  const [remark, setRemark] = useState('')
  const [recipientMode, setRecipientMode] = useState<'uid' | 'guard'>('uid')
  const [rawUidText, setRawUidText] = useState('')

  const [guards, setGuards] = useState<ActiveGuardMemberItem[]>([])
  const [loadingGuards, setLoadingGuards] = useState(false)
  const [guardLoaded, setGuardLoaded] = useState(false)
  const [guardSearch, setGuardSearch] = useState('')
  const [guardLevelFilter, setGuardLevelFilter] = useState<'all' | '舰长' | '提督' | '总督'>('all')
  const [selectedGuardIds, setSelectedGuardIds] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)

  const currentGoods = useMemo(
    () => availableGoods.find((g) => String(g.id) === selectedGoodsId),
    [availableGoods, selectedGoodsId],
  )
  const subItems = currentGoods?.subItems ?? []
  const hasSubItems = subItems.length > 0

  const handleSelectGoods = (goodsId: string) => {
    setSelectedGoodsId(goodsId)
    const nextGoods = availableGoods.find((g) => String(g.id) === goodsId)
    const firstSub = nextGoods?.subItems?.[0]
    setSelectedSubItemId(firstSub ? String(firstSub.id) : '')
  }

  const loadGuards = async () => {
    setLoadingGuards(true)
    try {
      const list = isDemoMode
        ? createDemoActiveGuards()
        : await studioGet<GuardMemberModel[]>('/api/history/guards-list', {
            params: { activeOnly: true } satisfies GetApiHistoryGuardsListParams,
          })
      setGuards(Array.isArray(list) ? list : [])
      setGuardLoaded(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载在舰成员失败')
    } finally {
      setLoadingGuards(false)
    }
  }

  const handleRecipientModeChange = (mode: 'uid' | 'guard') => {
    setRecipientMode(mode)
    if (mode === 'guard' && !guardLoaded) {
      void loadGuards()
    }
  }

  const parsedUids = useMemo(() => {
    const parts = rawUidText
      .split(/[\s,，;；]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    const valid: number[] = []
    const seen = new Set<number>()
    let invalidCount = 0
    for (const part of parts) {
      if (/^\d{1,16}$/.test(part)) {
        const num = Number(part)
        if (num > 0 && !seen.has(num)) {
          seen.add(num)
          valid.push(num)
        }
      } else {
        invalidCount += 1
      }
    }
    return { valid, invalidCount }
  }, [rawUidText])

  const filteredGuards = useMemo(() => {
    const kw = guardSearch.trim().toLowerCase()
    return guards.filter((g) => {
      if (guardLevelFilter !== 'all' && g.guardLevel !== guardLevelFilter) return false
      if (!kw) return true
      return g.username.toLowerCase().includes(kw)
    })
  }, [guards, guardSearch, guardLevelFilter])

  const totalRecipientCount =
    recipientMode === 'uid' ? parsedUids.valid.length : selectedGuardIds.length

  const toggleGuard = (ouid: string, checked: boolean) => {
    setSelectedGuardIds((prev) =>
      checked ? (prev.includes(ouid) ? prev : [...prev, ouid]) : prev.filter((id) => id !== ouid),
    )
  }

  const handleSubmit = async () => {
    if (!currentGoods) {
      toast.error('请选择要发放的礼物')
      return
    }
    if (hasSubItems && !selectedSubItemId) {
      toast.error('请选择具体发放款式')
      return
    }
    const recipients: Array<{ uId?: number; ouId?: string; name?: string }> =
      recipientMode === 'uid'
        ? parsedUids.valid.map((uId) => ({ uId }))
        : selectedGuardIds.map((ouId) => ({
            ouId,
            name: guards.find((g) => g.guardOUId === ouId)?.username,
          }))

    if (recipients.length === 0) {
      toast.error(
        recipientMode === 'uid' ? '请输入至少一个有效的 B 站 UID' : '请至少勾选一位在舰成员',
      )
      return
    }
    if (recipients.length > 200) {
      toast.error('单次最多发放 200 位观众')
      return
    }

    setSubmitting(true)
    try {
      let created: OwnerGrantRecordModel[]
      if (isDemoMode) {
        const now = Date.now()
        const subItem = subItems.find((s) => String(s.id) === selectedSubItemId)
        created = recipients.map((rec, idx) => ({
          id: now + idx,
          ruleId: null,
          source: RewardGrantSource.Manual,
          ouId: rec.ouId ?? `ou-uid-${rec.uId ?? idx}`,
          uId: rec.uId ?? null,
          authId: null,
          isAuthed: true,
          receiverName: rec.name ?? `UID ${rec.uId ?? ''}`,
          goodsId: currentGoods.id,
          subItemId: subItem?.id ?? null,
          goodsName: currentGoods.name,
          subItemName: subItem?.name ?? null,
          goodsType: currentGoods.type,
          quantity: quantity || 1,
          status: RewardGrantStatus.Unclaimed,
          remark: remark.trim() || null,
          createAt: now,
          expireAt: expireDays > 0 ? now + expireDays * 86_400_000 : null,
        }))
      } else {
        created = await studioPost<OwnerGrantRecordModel[]>('/api/point/grants/manual', {
          goodsId: currentGoods.id,
          subItemId: hasSubItems ? Number(selectedSubItemId) : null,
          quantity: quantity || 1,
          expireDays: expireDays > 0 ? expireDays : null,
          remark: remark.trim() || undefined,
          recipients,
        } satisfies ManualGrantRequest)
      }

      const okCount = created.filter((r) => r.status === RewardGrantStatus.Unclaimed).length
      const failCount = created.filter((r) => r.status === RewardGrantStatus.Failed).length
      if (failCount === 0) {
        toast.success(`已成功向 ${okCount} 位观众发放待领取礼物`)
      } else if (okCount > 0) {
        toast.warning(`发放完成：成功 ${okCount} 人，失败 ${failCount} 人`)
      } else {
        toast.error(`发放失败（${failCount} 人），请检查库存或商品状态`)
      }

      setRawUidText('')
      setSelectedGuardIds([])
      setRemark('')
      onOpenChange(false)
      onGranted(created)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '手动发放失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-xl max-h-[88vh] flex flex-col">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-sm font-semibold">
          <Gift className="size-4 text-primary" />
          手动定向发放礼物
        </DialogTitle>
        <DialogDescription className="text-xs text-muted-foreground">
          直接将礼物发放到指定观众的待领取信箱，未认证观众完成 B 站认证后将自动认领，无需积分兑换。
        </DialogDescription>
      </DialogHeader>

      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin pr-1 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField
            label="发放礼物"
            required
          >
            <Select
              value={selectedGoodsId}
              onValueChange={(v) => v && handleSelectGoods(String(v))}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="选择积分礼物" />
              </SelectTrigger>
              <SelectContent>
                {availableGoods.map((item) => (
                  <SelectItem
                    key={item.id}
                    value={String(item.id)}
                  >
                    [{getGoodsTypeText(item.type)}] {item.name} (
                    {item.count == null ? '不限' : `余 ${item.count}`})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          {hasSubItems && (
            <FormField
              label="发放款式"
              required
            >
              <Select
                value={selectedSubItemId}
                onValueChange={(v) => v && setSelectedSubItemId(String(v))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="选择具体款式" />
                </SelectTrigger>
                <SelectContent>
                  {subItems.map((sub) => (
                    <SelectItem
                      key={sub.id}
                      value={String(sub.id)}
                    >
                      {sub.name} ({sub.count == null ? '不限' : `余 ${sub.count}`})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          )}

          <FormField
            label="每人发放份数"
            required
          >
            <NumberField
              min={1}
              max={99}
              value={quantity}
              onValueChange={(v) => setQuantity(v ?? 1)}
            />
          </FormField>

          <FormField
            label="领取有效期 (天)"
            description="填 0 表示永不过期，超时未领将自动归还库存"
          >
            <NumberField
              min={0}
              max={3650}
              value={expireDays}
              onValueChange={(v) => setExpireDays(v ?? 0)}
            />
          </FormField>
        </div>

        <FormField label="发放留言（观众可见）">
          <Input
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            maxLength={300}
            placeholder="例如：感谢本月上舰支持，请查收舰长礼"
          />
        </FormField>

        <div className="space-y-2">
          <div className="flex-between">
            <span className="text-xs font-medium text-foreground">接收观众</span>
            {totalRecipientCount > 0 && (
              <Badge
                variant="secondary"
                size="xs"
                className="tabular-nums"
              >
                已选 {totalRecipientCount} 人
              </Badge>
            )}
          </div>

          <Tabs
            value={recipientMode}
            onValueChange={(v) => handleRecipientModeChange(v as 'uid' | 'guard')}
          >
            <TabsList className="w-full grid grid-cols-2">
              <TabsTrigger value="uid">按 B 站 UID 输入</TabsTrigger>
              <TabsTrigger value="guard">从当前在舰成员勾选</TabsTrigger>
            </TabsList>

            <TabsContent
              value="uid"
              className="pt-2.5 space-y-2"
            >
              <Textarea
                value={rawUidText}
                onChange={(e) => setRawUidText(e.target.value)}
                rows={4}
                placeholder="输入 B 站 UID，支持换行、逗号或空格分隔批量发放（单次最多 200 人）"
                className="font-mono resize-none"
              />
              <div className="flex-between text-[11px] text-muted-foreground">
                <span>
                  已识别有效 UID：
                  <strong className="text-foreground tabular-nums">
                    {parsedUids.valid.length}
                  </strong>{' '}
                  个
                </span>
                {parsedUids.invalidCount > 0 && (
                  <span className="text-amber-600">
                    已忽略 {parsedUids.invalidCount} 项无效格式
                  </span>
                )}
              </div>
            </TabsContent>

            <TabsContent
              value="guard"
              className="pt-2.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-36">
                  <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={guardSearch}
                    onChange={(e) => setGuardSearch(e.target.value)}
                    placeholder="搜索在舰昵称"
                    className="pl-8"
                  />
                </div>
                <Select
                  value={guardLevelFilter}
                  onValueChange={(v) =>
                    v && setGuardLevelFilter(v as 'all' | '舰长' | '提督' | '总督')
                  }
                >
                  <SelectTrigger className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部等级</SelectItem>
                    <SelectItem value="舰长">舰长</SelectItem>
                    <SelectItem value="提督">提督</SelectItem>
                    <SelectItem value="总督">总督</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() =>
                    setSelectedGuardIds((prev) =>
                      Array.from(new Set([...prev, ...filteredGuards.map((g) => g.guardOUId)])),
                    )
                  }
                >
                  全选当前
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={selectedGuardIds.length === 0}
                  onClick={() => setSelectedGuardIds([])}
                >
                  清空
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={loadingGuards}
                  aria-label="刷新在舰列表"
                  onClick={() => void loadGuards()}
                >
                  <RefreshCw className={loadingGuards ? 'size-3.5 animate-spin' : 'size-3.5'} />
                </Button>
              </div>

              <div className="rounded-lg border border-border/80 bg-muted/15">
                {loadingGuards ? (
                  <div className="py-10 flex-center">
                    <Spin />
                  </div>
                ) : (
                  <ScrollArea className="h-48">
                    {filteredGuards.length === 0 ? (
                      <div className="py-10">
                        <Empty description="暂无匹配的在舰成员" />
                      </div>
                    ) : (
                      <div className="divide-y divide-border/50">
                        {filteredGuards.map((guard) => (
                          <label
                            key={guard.guardOUId}
                            className="flex-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-accent/30 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Checkbox
                                checked={selectedGuardIds.includes(guard.guardOUId)}
                                onCheckedChange={(v) => toggleGuard(guard.guardOUId, Boolean(v))}
                              />
                              <span className="font-medium text-foreground truncate">
                                {guard.username}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <Badge
                                variant="outline"
                                size="xs"
                              >
                                <Users className="size-2.5" />
                                {guard.guardLevel}
                              </Badge>
                              {guard.accompanyDays > 0 && (
                                <span className="text-[11px] text-muted-foreground tabular-nums">
                                  陪伴 {guard.accompanyDays} 天
                                </span>
                              )}
                            </div>
                          </label>
                        ))}
                      </div>
                    )}
                  </ScrollArea>
                )}
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </div>

      <DialogFooter className="pt-2 border-t border-border/60">
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
        >
          取消
        </Button>
        <Button
          type="button"
          variant="brand"
          disabled={submitting || totalRecipientCount === 0 || !currentGoods}
          onClick={() => void handleSubmit()}
        >
          <Send className="size-3.5" />
          {submitting ? '发放中...' : `确认发放 (${totalRecipientCount} 人)`}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
