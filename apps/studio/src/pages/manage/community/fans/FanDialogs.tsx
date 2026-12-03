import { unwrapOk } from '@vtsuru/api'
import type {
  ExtractLiveFactsResponse,
  FanDetailResponse,
  PendingFactInboxItem,
  ResponseLiveInfoModel,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Checkbox,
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
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  Skeleton,
  Switch,
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  Check,
  Download,
  IdCard,
  Inbox,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { useAccount, useAccountDemoMode } from '../../../../auth/useAccount'
import {
  getApiFanProfilePendingFacts,
  getApiLiveGetAll,
  postApiFanProfileAiExtractLive,
  postApiFanProfileCardSettings,
  postApiFanProfileCreate,
  postApiFanProfileFactBatchResolve,
  postApiFanProfileFactResolve,
} from './api'
import {
  createDemoExtractResult,
  createDemoRecentLives,
  downloadBlob,
  FAN_RELATION_STAGES,
  getFanDisplayName,
  normalizeFanDetail,
} from './types'

const MONTHS = Array.from({ length: 12 }, (_, idx) => idx + 1)

function daysInMonth(month: number | null): number {
  if (!month) return 31
  if (month === 2) return 29
  if ([4, 6, 9, 11].includes(month)) return 30
  return 31
}

export function MonthDayPicker({
  month,
  day,
  onChange,
}: {
  month: number | null
  day: number | null
  onChange: (nextMonth: number | null, nextDay: number | null) => void
}) {
  const maxDay = daysInMonth(month)
  const days = Array.from({ length: maxDay }, (_, idx) => idx + 1)

  return (
    <div className="flex items-center gap-2">
      <Select
        value={month ? String(month) : '__none__'}
        onValueChange={(val) => {
          if (!val || val === '__none__') {
            onChange(null, null)
            return
          }
          const m = Number(val)
          const cappedDay = day ? Math.min(day, daysInMonth(m)) : 1
          onChange(m, cappedDay)
        }}
      >
        <SelectTrigger className="flex-1">
          <SelectValue placeholder="月份" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__none__">未设置</SelectItem>
          {MONTHS.map((m) => (
            <SelectItem
              key={m}
              value={String(m)}
            >
              {m} 月
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={day ? String(day) : '__none__'}
        disabled={!month}
        onValueChange={(val) => {
          if (!val || val === '__none__') {
            onChange(month, null)
            return
          }
          onChange(month, Number(val))
        }}
      >
        <SelectTrigger className="flex-1">
          <SelectValue placeholder="日期" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__none__">日期</SelectItem>
          {days.map((d) => (
            <SelectItem
              key={d}
              value={String(d)}
            >
              {d} 日
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/* ── 1. 粉丝自填名片设置弹窗 ─────────────────────────────────────────── */

export function FanCardSettingsDialog({
  open,
  onOpenChange,
  enableSelfCard,
  selfCardPrompt,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  enableSelfCard: boolean
  selfCardPrompt: string
  onSaved: (payload: { enableSelfCard: boolean; selfCardPrompt: string }) => void
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-[500px]">
        {open ? (
          <FanCardSettingsBody
            enableSelfCard={enableSelfCard}
            selfCardPrompt={selfCardPrompt}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function FanCardSettingsBody({
  enableSelfCard,
  selfCardPrompt,
  onClose,
  onSaved,
}: {
  enableSelfCard: boolean
  selfCardPrompt: string
  onClose: () => void
  onSaved: (payload: { enableSelfCard: boolean; selfCardPrompt: string }) => void
}) {
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const [localEnabled, setLocalEnabled] = useState(enableSelfCard)
  const [localPrompt, setLocalPrompt] = useState(selfCardPrompt)
  const [saving, setSaving] = useState(false)

  const inviteUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://vtsuru.live'
    const slug = account?.name || account?.id || ''
    return slug ? `${origin}/@${slug}?fan-card=1` : ''
  }, [account?.id, account?.name])

  const handleSave = async () => {
    if (saving) return
    setSaving(true)
    try {
      const payload = {
        enableSelfCard: localEnabled,
        selfCardPrompt: localPrompt.trim(),
      }
      if (!isDemoMode) {
        const res = await postApiFanProfileCardSettings(payload)
        unwrapOk(res)
      }
      patchLocalSettings('fanProfile', payload)
      onSaved(payload)
      onClose()
      toast.success('已保存粉丝自填名片设置')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存设置失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-1.5 text-sm">
          <IdCard className="size-4 text-primary" />
          粉丝自填名片与邀请链接
        </DialogTitle>
        <DialogDescription className="text-xs">
          邀请粉丝自愿填写生日、读音与互动偏好，补充冷启动信息，随时可由粉丝自行修改或撤回。
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3.5 py-1">
        <SettingRow
          title="接收粉丝自填名片"
          description="开启后，观众可在你的个人展示页递交或更新粉丝名片"
          variant="compact"
        >
          <Switch
            checked={localEnabled}
            onCheckedChange={setLocalEnabled}
          />
        </SettingRow>

        <FormField
          label="专属邀请链接"
          description="可发在粉丝群、动态或直播间公告，粉丝打开后可直接通过弹幕认证填写"
        >
          <div className="flex items-center gap-2">
            <Input
              value={inviteUrl}
              readOnly
              className="flex-1 font-mono"
            />
            {inviteUrl ? (
              <CopyButton
                text={inviteUrl}
                label="复制链接"
                toastMessage="已复制粉丝名片填写链接，可发在粉丝群或直播公告"
              />
            ) : (
              <Button
                variant="outline"
                disabled
              >
                复制链接
              </Button>
            )}
          </div>
        </FormField>

        <FormField
          label="填写页引导语（选填）"
          description="显示在粉丝打开名片弹窗顶部，最多 200 字"
        >
          <Textarea
            value={localPrompt}
            onChange={(e) => setLocalPrompt(e.target.value)}
            rows={3}
            maxLength={200}
            placeholder="例如：欢迎留下你希望我怎么称呼你，也可以选填生日（不公开其他观众看不到），想填的自由填写就好～"
          />
        </FormField>

        <div className="space-y-1.5 rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5 font-medium text-foreground">
            <ShieldCheck className="size-3.5 shrink-0 text-emerald-500" />
            隐私与合并规则说明
          </div>
          <ul className="list-disc space-y-1 pl-4 text-[11px] leading-relaxed">
            <li>
              生日仅收集月/日且完全选填；粉丝向你递交后，你在后台和中控台始终可读（默认受防露屏打码保护）。
            </li>
            <li>粉丝勾选的「公开展示」仅决定其他观众在你的公开主页能否查看其名片或生日。</li>
            <li>自填数据独立存储，优先级低于你的手写备注，不会覆盖你已填写的称呼与笔记。</li>
          </ul>
        </div>
      </div>

      <DialogFooter>
        <Button
          variant="outline"
          onClick={onClose}
        >
          取消
        </Button>
        <Button
          disabled={saving}
          onClick={() => void handleSave()}
        >
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}
          保存设置
        </Button>
      </DialogFooter>
    </>
  )
}

/* ── 2. AI 待确认情报收件箱弹窗 ─────────────────────────────────────── */

export function PendingFactsInboxDialog({
  open,
  onOpenChange,
  privacyMode,
  demoInbox,
  onResolveDemo,
  onChanged,
  onOpenFan,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  privacyMode: boolean
  demoInbox: PendingFactInboxItem[]
  onResolveDemo: (items: Array<{ canonicalOUId: string; factId: string }>, accept: boolean) => void
  onChanged: () => void
  onOpenFan: (ouid: string, uid?: number | null) => void
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-[680px]">
        {open ? (
          <PendingFactsInboxBody
            privacyMode={privacyMode}
            demoInbox={demoInbox}
            onResolveDemo={onResolveDemo}
            onChanged={onChanged}
            onOpenFan={onOpenFan}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function itemKey(item: PendingFactInboxItem): string {
  return `${item.canonicalOUId}::${item.fact.id}`
}

function PendingFactsInboxBody({
  privacyMode,
  demoInbox,
  onResolveDemo,
  onChanged,
  onOpenFan,
}: {
  privacyMode: boolean
  demoInbox: PendingFactInboxItem[]
  onResolveDemo: (items: Array<{ canonicalOUId: string; factId: string }>, accept: boolean) => void
  onChanged: () => void
  onOpenFan: (ouid: string, uid?: number | null) => void
}) {
  const isDemoMode = useAccountDemoMode()
  const [loading, setLoading] = useState(!isDemoMode)
  const [submitting, setSubmitting] = useState(false)
  const [remoteItems, setRemoteItems] = useState<PendingFactInboxItem[]>([])
  const [kindFilter, setKindFilter] = useState<string>('all')
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    if (isDemoMode) return
    let active = true
    void getApiFanProfilePendingFacts()
      .then((res) => {
        if (!active) return
        setRemoteItems(unwrapOk(res) ?? [])
      })
      .catch((err) => {
        if (active) toast.error(err instanceof Error ? err.message : '加载待确认情报失败')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [isDemoMode])

  const items = isDemoMode ? demoInbox : remoteItems
  const filteredItems = useMemo(
    () => (kindFilter === 'all' ? items : items.filter((i) => i.fact.kind === kindFilter)),
    [items, kindFilter],
  )
  const allFilteredSelected =
    filteredItems.length > 0 && filteredItems.every((i) => selectedKeys.has(itemKey(i)))

  const toggleSelect = (item: PendingFactInboxItem, checked: boolean) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      const key = itemKey(item)
      if (checked) next.add(key)
      else next.delete(key)
      return next
    })
  }

  const toggleSelectAll = (checked: boolean) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      for (const item of filteredItems) {
        const key = itemKey(item)
        if (checked) next.add(key)
        else next.delete(key)
      }
      return next
    })
  }

  const handleSingleResolve = async (item: PendingFactInboxItem, accept: boolean) => {
    if (submitting) return
    setSubmitting(true)
    try {
      if (isDemoMode) {
        onResolveDemo([{ canonicalOUId: item.canonicalOUId, factId: item.fact.id }], accept)
      } else {
        const res = await postApiFanProfileFactResolve({
          ouId: item.canonicalOUId,
          uId: item.uId ?? undefined,
          factId: item.fact.id,
          accept,
        })
        unwrapOk(res)
        setRemoteItems((prev) => prev.filter((x) => itemKey(x) !== itemKey(item)))
      }
      setSelectedKeys((prev) => {
        const next = new Set(prev)
        next.delete(itemKey(item))
        return next
      })
      onChanged()
      toast.success(accept ? '已采纳并写入档案' : '已忽略该线索')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '处理失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleBatchResolve = async (accept: boolean) => {
    const targets = items.filter((i) => selectedKeys.has(itemKey(i)))
    if (targets.length === 0 || submitting) return
    setSubmitting(true)
    try {
      const payloadItems = targets.map((t) => ({
        canonicalOUId: t.canonicalOUId,
        factId: t.fact.id,
      }))
      let count = targets.length
      if (isDemoMode) {
        onResolveDemo(payloadItems, accept)
      } else {
        const res = await postApiFanProfileFactBatchResolve({ items: payloadItems, accept })
        count = unwrapOk(res) ?? targets.length
        const resolvedSet = new Set(targets.map((t) => itemKey(t)))
        setRemoteItems((prev) => prev.filter((i) => !resolvedSet.has(itemKey(i))))
      }
      setSelectedKeys(new Set())
      onChanged()
      toast.success(accept ? `已批量采纳 ${count} 条情报` : `已批量忽略 ${count} 条情报`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量处理失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <div className="space-y-3 border-b border-border px-5 py-4 pr-10">
        <DialogHeader className="space-y-0.5 text-left">
          <DialogTitle className="flex items-center gap-1.5 text-sm">
            <Inbox className="size-4 text-[var(--brand)]" />
            AI 待确认情报收件箱
            {items.length > 0 ? (
              <Badge
                variant="secondary"
                className="tabular-nums"
              >
                {items.length}
              </Badge>
            ) : null}
          </DialogTitle>
          <DialogDescription className="text-xs">
            集中审核从直播弹幕与 SC
            中提炼的候选线索，采纳后自动归入对应粉丝的生日、喜好、约定待办或印象片段，不会覆盖手写备注。
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <label className="flex cursor-pointer items-center gap-1.5 text-xs select-none">
              <Checkbox
                checked={allFilteredSelected}
                disabled={filteredItems.length === 0}
                onCheckedChange={(v) => toggleSelectAll(Boolean(v))}
              />
              <span>全选当前（{selectedKeys.size}）</span>
            </label>

            <Select
              value={kindFilter}
              onValueChange={(v) => {
                if (v) setKindFilter(v)
              }}
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部类型</SelectItem>
                <SelectItem value="birthday">生日</SelectItem>
                <SelectItem value="todo">约定待办</SelectItem>
                <SelectItem value="likes">喜好话题</SelectItem>
                <SelectItem value="taboo">忌讳注意</SelectItem>
                <SelectItem value="nickname">称呼</SelectItem>
                <SelectItem value="pronunciation">读音</SelectItem>
                <SelectItem value="tag">标签</SelectItem>
                <SelectItem value="memory">记忆片段</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              size="xs"
              disabled={selectedKeys.size === 0 || submitting}
              onClick={() => void handleBatchResolve(true)}
            >
              {submitting ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Check className="size-3" />
              )}
              批量采纳 ({selectedKeys.size})
            </Button>
            <Button
              size="xs"
              variant="outline"
              disabled={selectedKeys.size === 0 || submitting}
              onClick={() => void handleBatchResolve(false)}
            >
              <X className="size-3" />
              批量忽略
            </Button>
          </div>
        </div>
      </div>

      <ScrollArea className="max-h-[64vh]">
        {loading ? (
          <div className="space-y-2.5 p-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton
                key={i}
                className="h-16 rounded-md"
              />
            ))}
          </div>
        ) : filteredItems.length > 0 ? (
          <div className="divide-y divide-border">
            {filteredItems.map((item) => (
              <div
                key={itemKey(item)}
                className="flex items-start gap-3 px-5 py-3 transition-colors hover:bg-muted/30"
              >
                <Checkbox
                  className="mt-1"
                  checked={selectedKeys.has(itemKey(item))}
                  onCheckedChange={(v) => toggleSelect(item, Boolean(v))}
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <Button
                        size="xs"
                        variant="ghost"
                        className="px-1.5 font-semibold"
                        onClick={() => onOpenFan(item.canonicalOUId, item.uId)}
                      >
                        {item.avatar ? (
                          <img
                            src={item.avatar}
                            referrerPolicy="no-referrer"
                            alt=""
                            className="size-4 rounded-full border border-border object-cover"
                          />
                        ) : (
                          <UserCheck className="size-3.5 text-muted-foreground" />
                        )}
                        <span className="truncate">{privacyMode ? '•••' : item.displayName}</span>
                      </Button>
                      <Badge
                        variant="outline"
                        size="xs"
                      >
                        {item.fact.label || item.fact.kind}
                      </Badge>
                      <span className="text-xs font-medium text-foreground">
                        {privacyMode && item.fact.kind === 'birthday'
                          ? '••月••日'
                          : item.fact.value}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="xs"
                        variant="secondary"
                        disabled={submitting}
                        onClick={() => void handleSingleResolve(item, true)}
                      >
                        <Check className="size-3" />
                        采纳
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        className="text-muted-foreground"
                        disabled={submitting}
                        onClick={() => void handleSingleResolve(item, false)}
                      >
                        忽略
                      </Button>
                    </div>
                  </div>

                  {item.fact.evidence ? (
                    <p className="wrap-anywhere rounded bg-muted/40 px-2.5 py-1 text-[11px] text-muted-foreground">
                      <Sparkles className="mr-1 inline-block size-3 align-text-bottom text-[var(--brand)]" />
                      原话：「{privacyMode ? '已开启防露屏遮罩' : item.fact.evidence}」
                    </p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-10">
            <Empty description="当前没有待确认的候选情报" />
          </div>
        )}
      </ScrollArea>
    </>
  )
}

/* ── 3. 从单场直播挖掘粉丝情报弹窗 ───────────────────────────────────── */

export function ExtractLiveFactsDialog({
  open,
  onOpenChange,
  onChanged,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onChanged: () => void
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-[540px]">
        {open ? <ExtractLiveFactsBody onChanged={onChanged} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function ExtractLiveFactsBody({ onChanged }: { onChanged: () => void }) {
  const isDemoMode = useAccountDemoMode()
  const [recentLives, setRecentLives] = useState<ResponseLiveInfoModel[]>(() =>
    isDemoMode ? createDemoRecentLives() : [],
  )
  const [selectedLiveId, setSelectedLiveId] = useState(() =>
    isDemoMode ? (createDemoRecentLives()[0]?.liveId ?? '') : '',
  )
  const [extracting, setExtracting] = useState(false)
  const [extractResult, setExtractResult] = useState<ExtractLiveFactsResponse | null>(null)

  useEffect(() => {
    if (isDemoMode) return
    let active = true
    void getApiLiveGetAll()
      .then((res) => {
        if (!active) return
        const lives = (unwrapOk(res) ?? [])
          .filter((l) => l.isFinish && l.danmakusCount > 0)
          .slice(0, 30)
        setRecentLives(lives)
        const firstLive = lives[0]
        if (firstLive) {
          setSelectedLiveId((prev) => prev || firstLive.liveId)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [isDemoMode])

  const runExtract = async () => {
    if (!selectedLiveId || extracting) return
    setExtracting(true)
    try {
      const data = isDemoMode
        ? createDemoExtractResult(selectedLiveId)
        : unwrapOk(await postApiFanProfileAiExtractLive({ liveId: selectedLiveId }))
      setExtractResult(data)
      if (data.newFactsCount > 0) {
        toast.success(
          `从本场 ${data.scannedMessages} 条样本中挖掘出 ${data.newFactsCount} 条新线索`,
        )
        onChanged()
      } else {
        toast.info(`已扫描 ${data.scannedMessages} 条弹幕/SC，暂未发现新的个人情报`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '情报挖掘失败')
    } finally {
      setExtracting(false)
    }
  }

  const quickResolve = async (ouid: string, factId: string, accept: boolean) => {
    try {
      if (!isDemoMode) {
        unwrapOk(await postApiFanProfileFactResolve({ ouId: ouid, factId, accept }))
      }
      setExtractResult((prev) =>
        prev ? { ...prev, items: prev.items.filter((i) => i.fact.id !== factId) } : prev,
      )
      toast.success(accept ? '已采纳写入档案' : '已忽略')
      onChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '处理失败')
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-1.5 text-sm">
          <Sparkles className="size-4 text-[var(--brand)]" />
          从单场直播挖掘粉丝情报
        </DialogTitle>
        <DialogDescription className="text-xs">
          AI 将扫描所选场次的
          SC、上舰与高信息量弹幕，提炼生日、喜好、称呼与约定待办等待确认线索，不会覆盖已写的备注。
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3">
        <div className="flex gap-2">
          <Select
            value={selectedLiveId}
            onValueChange={(v) => {
              if (v) setSelectedLiveId(v)
            }}
          >
            <SelectTrigger className="flex-1">
              <SelectValue placeholder="选择一场已归档直播..." />
            </SelectTrigger>
            <SelectContent>
              {recentLives.map((live) => (
                <SelectItem
                  key={live.liveId}
                  value={live.liveId}
                >
                  {live.title || '未命名直播'}（弹幕 {live.danmakusCount}）
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            disabled={!selectedLiveId || extracting}
            onClick={() => void runExtract()}
          >
            {extracting ? <Loader2 className="size-3.5 animate-spin" /> : null}
            开始挖掘
          </Button>
        </div>

        {extractResult ? (
          <div className="max-h-[340px] space-y-2 overflow-y-auto scrollbar-thin">
            <div className="text-[11px] tabular-nums text-muted-foreground">
              已扫描 {extractResult.scannedMessages} 条互动，发现 {extractResult.items.length}{' '}
              条待审核线索
            </div>
            {extractResult.items.map((item) => (
              <div
                key={item.fact.id}
                className="space-y-1.5 rounded-md border border-border bg-card p-2.5"
              >
                <div className="flex-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-xs font-semibold">{item.fanName}</span>
                    <Badge
                      variant="outline"
                      size="xs"
                    >
                      {item.fact.label}
                    </Badge>
                    <span className="truncate text-xs text-foreground">{item.fact.value}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => void quickResolve(item.canonicalOUId, item.fact.id, true)}
                    >
                      <Check className="size-3" />
                      采纳
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      className="text-muted-foreground"
                      onClick={() => void quickResolve(item.canonicalOUId, item.fact.id, false)}
                    >
                      忽略
                    </Button>
                  </div>
                </div>
                {item.fact.evidence ? (
                  <p className="wrap-anywhere text-[11px] text-muted-foreground">
                    「{item.fact.evidence}」
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </>
  )
}

/* ── 4. 手动建档弹窗 ─────────────────────────────────────────────────── */

export function CreateManualFanDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (detail: FanDetailResponse) => void
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-[480px]">
        {open ? (
          <CreateManualFanBody
            onClose={() => onOpenChange(false)}
            onCreated={onCreated}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function CreateManualFanBody({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: (detail: FanDetailResponse) => void
}) {
  const isDemoMode = useAccountDemoMode()
  const [creating, setCreating] = useState(false)
  const [uid, setUid] = useState('')
  const [name, setName] = useState('')
  const [nickname, setNickname] = useState('')
  const [stage, setStage] = useState<string>('__none__')
  const [birthdayMonth, setBirthdayMonth] = useState<number | null>(null)
  const [birthdayDay, setBirthdayDay] = useState<number | null>(null)
  const [starred, setStarred] = useState(true)
  const [likes, setLikes] = useState('')
  const [taboos, setTaboos] = useState('')
  const [note, setNote] = useState('')

  const handleCreate = async () => {
    const uidNum = Number(uid.trim())
    if (!Number.isInteger(uidNum) || uidNum <= 0) {
      toast.warning('请输入有效的纯数字 B 站 UID')
      return
    }
    setCreating(true)
    try {
      const relationStage = stage === '__none__' ? '' : stage
      let created: FanDetailResponse
      if (isDemoMode) {
        created = normalizeFanDetail({
          profileId: Date.now(),
          canonicalOUId: `ouid-manual-${uidNum}`,
          uId: uidNum,
          aliasOUIds: [],
          isAuthed: false,
          isStarred: starred,
          relationStage,
          nickname: nickname.trim(),
          pronunciation: '',
          birthdayMonth,
          birthdayDay,
          birthdaySource: birthdayMonth && birthdayDay ? 'manual' : null,
          anniversaries: [],
          tags: [],
          likes: likes.trim(),
          taboos: taboos.trim(),
          note: note.trim(),
          customFields: [],
          latestKnownName: name.trim() || `UID ${uidNum}`,
          nameHistory: name.trim() ? [name.trim()] : [],
          todos: [],
          memories: [],
          exclusiveSongs: [],
          milestones: [],
          aiSummary: '',
          aiStyle: '',
          aiPersonaTags: [],
          aiSharedMemes: [],
          pendingFacts: [],
          liveCount: 0,
          danmakuCount: 0,
          giftCount: 0,
          scCount: 0,
          guardCount: 0,
          interactCount: 0,
          totalPrice: 0,
          recentLives: [],
          recentDanmakus: [],
          recentOrders: [],
          recentSongRequests: [],
          recentQAs: [],
        })
      } else {
        const res = await postApiFanProfileCreate({
          uId: uidNum,
          displayName: name.trim() || undefined,
          nickname: nickname.trim() || undefined,
          relationStage: relationStage || undefined,
          birthdayMonth,
          birthdayDay,
          isStarred: starred,
          likes: likes.trim() || undefined,
          taboos: taboos.trim() || undefined,
          note: note.trim() || undefined,
        })
        created = normalizeFanDetail(unwrapOk(res))
      }
      onClose()
      toast.success('已手动建档')
      onCreated(created)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '建档失败')
    } finally {
      setCreating(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-1.5 text-sm">
          <Plus className="size-4 text-primary" />
          手动添加粉丝档案
        </DialogTitle>
        <DialogDescription className="text-xs">
          输入 B 站 UID
          即可提前建档，尚未在直播间发过弹幕也能记录称呼、生日与注意事项，后续发言会自动合并。
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3 py-1">
        <div className="grid grid-cols-2 gap-2.5">
          <FormField
            label="B 站 UID"
            required
          >
            <Input
              value={uid}
              onChange={(e) => setUid(e.target.value)}
              placeholder="例如：12345678"
            />
          </FormField>
          <FormField label="关系阶段">
            <Select
              value={stage}
              onValueChange={(v) => {
                if (v) setStage(v)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="未分级" />
              </SelectTrigger>
              <SelectContent>
                {FAN_RELATION_STAGES.map((st) => (
                  <SelectItem
                    key={st.value || 'empty'}
                    value={st.value || '__none__'}
                  >
                    {st.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <FormField label="B 站昵称（选填）">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="原昵称"
            />
          </FormField>
          <FormField label="专属称呼（选填）">
            <Input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="中控台优先显示"
            />
          </FormField>
        </div>

        <FormField label="生日（选填，仅月/日）">
          <MonthDayPicker
            month={birthdayMonth}
            day={birthdayDay}
            onChange={(m, d) => {
              setBirthdayMonth(m)
              setBirthdayDay(d)
            }}
          />
        </FormField>

        <div className="grid grid-cols-2 gap-2.5">
          <FormField label="喜好 / 常聊话题（选填）">
            <Input
              value={likes}
              onChange={(e) => setLikes(e.target.value)}
              placeholder="例如：喜欢魂游、爱点日文歌"
            />
          </FormField>
          <FormField label="忌讳 / 注意事项（选填）">
            <Input
              value={taboos}
              onChange={(e) => setTaboos(e.target.value)}
              placeholder="例如：潜水党别单点名"
            />
          </FormField>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs">
          <Checkbox
            checked={starred}
            onCheckedChange={(v) => setStarred(Boolean(v))}
          />
          <span>设为重点粉丝（星标）</span>
        </label>

        <FormField label="手记备注（选填）">
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="记录称呼来源或认识契机（请勿填手机号或住址）"
          />
        </FormField>
      </div>

      <DialogFooter>
        <Button
          variant="outline"
          onClick={onClose}
        >
          取消
        </Button>
        <Button
          disabled={creating || !uid.trim()}
          onClick={() => void handleCreate()}
        >
          {creating ? <Loader2 className="size-3.5 animate-spin" /> : null}
          创建并打开档案
        </Button>
      </DialogFooter>
    </>
  )
}

/* ── 5. 粉丝纪念手册预览与 PNG 导出弹窗 ───────────────────────────────── */

type BookletTheme = 'cyan-letter' | 'cream-receipt'

function formatBookletDate(iso?: string | null): string {
  if (!iso) return ''
  return iso.slice(0, 10).replace(/-/g, '.')
}

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  for (const para of text.split(/\r?\n/)) {
    if (!para) {
      lines.push('')
      continue
    }
    let current = ''
    for (const ch of para) {
      if (ctx.measureText(current + ch).width > maxWidth && current) {
        lines.push(current)
        current = ch
      } else {
        current += ch
      }
    }
    if (current) lines.push(current)
  }
  return lines
}

async function renderBookletPng(params: {
  theme: BookletTheme
  fanTitle: string
  streamerName: string
  todayText: string
  detail: FanDetailResponse
  accompanyDays: number
  includeStats: boolean
  includeMilestones: boolean
  includeBirthday: boolean
  includeSpending: boolean
  includeAiSummary: boolean
  memories: FanDetailResponse['memories']
  milestones: FanDetailResponse['milestones']
  streamerMessage: string
}): Promise<Blob> {
  const width = 760
  const pad = 48
  const innerW = width - pad * 2
  const isCyan = params.theme === 'cyan-letter'

  const measureCanvas = document.createElement('canvas')
  measureCanvas.width = width
  const mctx = measureCanvas.getContext('2d')!
  mctx.font = '14px sans-serif'

  let height = 210
  if (params.includeStats) height += 110
  if (params.milestones.length > 0) {
    height += 48
    for (const ms of params.milestones) {
      height += 26 + wrapCanvasText(mctx, ms.detail, innerW - 24).length * 20
    }
  }
  if (params.memories.length > 0) {
    height += 48
    for (const m of params.memories) {
      height += 24 + wrapCanvasText(mctx, `「${m.content}」`, innerW - 28).length * 22
    }
  }
  if (params.includeAiSummary && params.detail.aiSummary) {
    height += 32 + wrapCanvasText(mctx, params.detail.aiSummary, innerW - 24).length * 20
  }
  if (params.streamerMessage.trim()) {
    height += 54 + wrapCanvasText(mctx, params.streamerMessage.trim(), innerW).length * 22
  }
  height += 80

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = isCyan ? '#f3fafb' : '#fbf7ee'
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = isCyan ? '#bfe4e8' : '#e5dac3'
  ctx.lineWidth = 2
  ctx.strokeRect(12, 12, width - 24, height - 24)

  let y = 56
  ctx.fillStyle = isCyan ? '#0e7490' : '#8c7656'
  ctx.font = '600 13px sans-serif'
  ctx.fillText(isCyan ? 'LETTER OF MEMORIES' : 'MEMORY RECEIPT', pad, y)
  ctx.textAlign = 'right'
  ctx.fillText(params.todayText, width - pad, y)
  ctx.textAlign = 'left'

  y += 28
  ctx.fillStyle = isCyan ? '#0c2c33' : '#2b2319'
  ctx.font = 'bold 30px sans-serif'
  ctx.fillText(isCyan ? `Dear ${params.fanTitle}` : `${params.streamerName} 的回忆小票`, pad, y)

  y += 26
  ctx.fillStyle = isCyan ? '#3f666f' : '#7c6b54'
  ctx.font = '14px sans-serif'
  const metaParts: string[] = [`致 ${params.fanTitle}`]
  if (params.detail.firstActiveAt) {
    metaParts.push(`初遇于 ${formatBookletDate(params.detail.firstActiveAt)}`)
  }
  if (params.accompanyDays > 0) metaParts.push(`已相伴 ${params.accompanyDays} 天`)
  if (params.includeBirthday && params.detail.birthdayMonth && params.detail.birthdayDay) {
    metaParts.push(`生日 ${params.detail.birthdayMonth}月${params.detail.birthdayDay}日`)
  }
  ctx.fillText(metaParts.join(' · '), pad, y)
  y += 24

  if (params.includeStats) {
    ctx.fillStyle = isCyan ? 'rgba(14,116,144,0.06)' : 'rgba(140,118,86,0.08)'
    ctx.fillRect(pad, y, innerW, 82)
    const statItems = [
      { k: '共同场次', v: `${params.detail.liveCount} 场` },
      { k: '互动弹幕', v: `${params.detail.danmakuCount} 条` },
      {
        k: params.includeSpending ? '累计支持' : '总互动',
        v: params.includeSpending
          ? `¥${params.detail.totalPrice.toFixed(0)}`
          : `${params.detail.interactCount} 次`,
      },
    ]
    const colW = innerW / 3
    ctx.textAlign = 'center'
    statItems.forEach((st, idx) => {
      const cx = pad + colW * idx + colW / 2
      ctx.fillStyle = isCyan ? '#4b6b73' : '#7c6b54'
      ctx.font = '13px sans-serif'
      ctx.fillText(st.k, cx, y + 28)
      ctx.fillStyle = isCyan ? '#0e7490' : '#2b2319'
      ctx.font = 'bold 20px sans-serif'
      ctx.fillText(st.v, cx, y + 58)
    })
    ctx.textAlign = 'left'
    y += 104
  }

  if (params.milestones.length > 0) {
    ctx.fillStyle = isCyan ? '#0e7490' : '#8c7656'
    ctx.font = '600 13px sans-serif'
    ctx.fillText('一起经历的事', pad, y)
    y += 22
    for (const ms of params.milestones) {
      ctx.fillStyle = isCyan ? '#0c2c33' : '#2b2319'
      ctx.font = '600 14px sans-serif'
      ctx.fillText(`• ${ms.title} (${formatBookletDate(ms.date)})`, pad + 8, y)
      y += 20
      ctx.fillStyle = isCyan ? '#4b6b73' : '#6b5c48'
      ctx.font = '13px sans-serif'
      for (const line of wrapCanvasText(ctx, ms.detail, innerW - 24)) {
        ctx.fillText(line, pad + 18, y)
        y += 19
      }
    }
    y += 12
  }

  if (params.memories.length > 0) {
    ctx.fillStyle = isCyan ? '#0e7490' : '#8c7656'
    ctx.font = '600 13px sans-serif'
    ctx.fillText('珍藏片段', pad, y)
    y += 20
    for (const m of params.memories) {
      const lines = wrapCanvasText(ctx, `「${m.content}」`, innerW - 28)
      const boxH = lines.length * 22 + 16
      ctx.fillStyle = isCyan ? '#ffffff' : 'rgba(255,255,255,0.6)'
      ctx.fillRect(pad, y, innerW, boxH)
      ctx.strokeStyle = isCyan ? '#d4ecef' : '#dfd2b8'
      ctx.lineWidth = 1
      ctx.strokeRect(pad, y, innerW, boxH)
      ctx.fillStyle = isCyan ? '#163238' : '#3a3126'
      ctx.font = '14px sans-serif'
      lines.forEach((line, idx) => {
        ctx.fillText(line, pad + 14, y + 22 + idx * 22)
      })
      y += boxH + 10
    }
    y += 8
  }

  if (params.includeAiSummary && params.detail.aiSummary) {
    ctx.fillStyle = isCyan ? '#365a62' : '#5b4d3c'
    ctx.font = '13px sans-serif'
    for (const line of wrapCanvasText(ctx, params.detail.aiSummary, innerW - 12)) {
      ctx.fillText(line, pad, y)
      y += 20
    }
    y += 12
  }

  if (params.streamerMessage.trim()) {
    ctx.fillStyle = isCyan ? '#0e7490' : '#8c7656'
    ctx.font = '600 12px sans-serif'
    ctx.fillText(`FROM ${params.streamerName}`, pad, y)
    y += 22
    ctx.fillStyle = isCyan ? '#163238' : '#3a3126'
    ctx.font = '15px sans-serif'
    for (const line of wrapCanvasText(ctx, params.streamerMessage.trim(), innerW)) {
      ctx.fillText(line, pad, y)
      y += 22
    }
    y += 10
  }

  ctx.fillStyle = isCyan ? '#70929a' : '#8c7656'
  ctx.font = '12px sans-serif'
  ctx.fillText('VTsuru 粉丝纪念手册', pad, height - 30)
  ctx.textAlign = 'right'
  ctx.fillText(params.streamerName, width - pad, height - 30)

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('生成图片失败'))), 'image/png')
  })
}

export function FanMemoryBookletDialog({
  open,
  onOpenChange,
  detail,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  detail: FanDetailResponse
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-[860px]">
        {open ? (
          <FanMemoryBookletBody
            key={detail.canonicalOUId}
            detail={detail}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function FanMemoryBookletBody({ detail }: { detail: FanDetailResponse }) {
  const { account } = useAccount()
  const [exporting, setExporting] = useState(false)
  const [theme, setTheme] = useState<BookletTheme>('cyan-letter')
  const [includeStats, setIncludeStats] = useState(true)
  const [includeMilestones, setIncludeMilestones] = useState(true)
  const [includeBirthday, setIncludeBirthday] = useState(false)
  const [includeSpending, setIncludeSpending] = useState(false)
  const [includeAiSummary, setIncludeAiSummary] = useState(false)
  const [selectedMemoryIds, setSelectedMemoryIds] = useState<string[]>(() =>
    (detail.memories ?? []).slice(0, 3).map((m) => m.id),
  )
  const [streamerMessage, setStreamerMessage] = useState(
    '谢谢一直以来的陪伴，往后的每一场直播也要一起开心呀。',
  )

  const [nowMs] = useState(() => Date.now())
  const fanTitle = getFanDisplayName(detail)
  const streamerName = account?.name || 'VTsuru 主播'

  const accompanyDays = useMemo(() => {
    if (detail.guard?.accompanyDays && detail.guard.accompanyDays > 0) {
      return detail.guard.accompanyDays
    }
    if (!detail.firstActiveAt) return 0
    const ms = nowMs - new Date(detail.firstActiveAt).getTime()
    return Math.max(1, Math.floor(ms / 86_400_000))
  }, [detail.firstActiveAt, detail.guard?.accompanyDays, nowMs])

  const visibleMilestones = useMemo(
    () => (includeMilestones ? (detail.milestones ?? []).slice(0, 4) : []),
    [detail.milestones, includeMilestones],
  )

  const visibleMemories = useMemo(() => {
    const set = new Set(selectedMemoryIds)
    return (detail.memories ?? []).filter((m) => set.has(m.id)).slice(0, 4)
  }, [detail.memories, selectedMemoryIds])

  const todayText = useMemo(() => {
    const d = new Date(nowMs)
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
  }, [nowMs])

  const toggleMemory = useCallback((id: string) => {
    setSelectedMemoryIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= 4) {
        toast.info('纪念卡最多勾选 4 条记忆片段，以保持排版舒展')
        return prev
      }
      return [...prev, id]
    })
  }, [])

  const handleExportPng = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const blob = await renderBookletPng({
        theme,
        fanTitle,
        streamerName,
        todayText,
        detail,
        accompanyDays,
        includeStats,
        includeMilestones,
        includeBirthday,
        includeSpending,
        includeAiSummary,
        memories: visibleMemories,
        milestones: visibleMilestones,
        streamerMessage,
      })
      const safeName = fanTitle.replace(/[\\/:*?"<>|]/g, '_')
      downloadBlob(blob, `纪念手册_${safeName}_${todayText}.png`)
      toast.success('已导出高清 PNG 纪念手册')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出图片失败')
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <div className="border-b border-border px-5 py-4 pr-10">
        <DialogHeader className="space-y-0.5 text-left">
          <DialogTitle className="flex items-center gap-1.5 text-base">
            <Sparkles className="size-4 text-primary" />
            生成粉丝纪念手册
          </DialogTitle>
          <DialogDescription className="text-xs">
            挑选陪伴里程碑与回忆片段导出 PNG，适合上舰周年、生日回馈发给粉丝；生日与消费默认不勾选。
          </DialogDescription>
        </DialogHeader>
      </div>

      <div className="grid max-h-[78vh] grid-cols-1 md:grid-cols-[340px_1fr]">
        <ScrollArea className="border-b border-border md:border-r md:border-b-0">
          <div className="space-y-4 p-4">
            <FormField label="视觉模板">
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={theme === 'cyan-letter' ? 'secondary' : 'outline'}
                  className="h-auto flex-col items-start py-2 text-left"
                  onClick={() => setTheme('cyan-letter')}
                >
                  <span className="text-xs font-semibold">青色信纸</span>
                  <span className="text-[10px] opacity-75">LETTER OF MEMORIES</span>
                </Button>
                <Button
                  type="button"
                  variant={theme === 'cream-receipt' ? 'secondary' : 'outline'}
                  className="h-auto flex-col items-start py-2 text-left"
                  onClick={() => setTheme('cream-receipt')}
                >
                  <span className="text-xs font-semibold">奶油票据</span>
                  <span className="text-[10px] opacity-75">MEMORY RECEIPT</span>
                </Button>
              </div>
            </FormField>

            <div className="space-y-2">
              <div className="text-xs font-medium text-foreground">展示内容</div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="flex cursor-pointer items-center gap-2">
                  <Checkbox
                    checked={includeStats}
                    onCheckedChange={(v) => setIncludeStats(Boolean(v))}
                  />
                  <span>陪伴场次统计</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <Checkbox
                    checked={includeMilestones}
                    onCheckedChange={(v) => setIncludeMilestones(Boolean(v))}
                  />
                  <span>一起经历的事</span>
                </label>
              </div>
            </div>

            <div className="space-y-2 rounded-md border border-border bg-muted/30 p-2.5">
              <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <ShieldCheck className="size-3.5 text-emerald-500" />
                隐私项（默认不导出，按需手动勾选）
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {detail.birthdayMonth && detail.birthdayDay ? (
                  <label className="flex cursor-pointer items-center gap-2">
                    <Checkbox
                      checked={includeBirthday}
                      onCheckedChange={(v) => setIncludeBirthday(Boolean(v))}
                    />
                    <span>粉丝生日</span>
                  </label>
                ) : null}
                {detail.totalPrice > 0 ? (
                  <label className="flex cursor-pointer items-center gap-2">
                    <Checkbox
                      checked={includeSpending}
                      onCheckedChange={(v) => setIncludeSpending(Boolean(v))}
                    />
                    <span>累计支持金额</span>
                  </label>
                ) : null}
                {detail.aiSummary ? (
                  <label className="col-span-2 flex cursor-pointer items-center gap-2">
                    <Checkbox
                      checked={includeAiSummary}
                      onCheckedChange={(v) => setIncludeAiSummary(Boolean(v))}
                    />
                    <span>附带 AI 印象寄语</span>
                  </label>
                ) : null}
              </div>
            </div>

            {(detail.memories ?? []).length > 0 ? (
              <div className="space-y-2">
                <div className="text-xs font-medium text-foreground">
                  勾选回忆片段（{selectedMemoryIds.length}/4）
                </div>
                <div className="max-h-[140px] space-y-1.5 overflow-y-auto pr-1 scrollbar-thin">
                  {detail.memories.map((m) => (
                    <label
                      key={m.id}
                      className="flex cursor-pointer items-start gap-2 rounded-md border border-border bg-card p-2 text-xs hover:bg-accent/30"
                    >
                      <Checkbox
                        className="mt-0.5"
                        checked={selectedMemoryIds.includes(m.id)}
                        onCheckedChange={() => toggleMemory(m.id)}
                      />
                      <span className="line-clamp-2 leading-relaxed wrap-anywhere">
                        {m.content}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            <FormField label="主播的一句话">
              <Textarea
                value={streamerMessage}
                onChange={(e) => setStreamerMessage(e.target.value)}
                rows={3}
                maxLength={180}
                placeholder="写一句想送给 TA 的话…"
              />
            </FormField>

            <Separator />

            <Button
              className="w-full"
              disabled={exporting}
              onClick={() => void handleExportPng()}
            >
              {exporting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Download className="size-3.5" />
              )}
              导出高清 PNG 纪念手册
            </Button>
          </div>
        </ScrollArea>

        <ScrollArea className="bg-muted/40">
          <div className="flex justify-center p-6">
            {theme === 'cyan-letter' ? (
              <div className="w-[380px] rounded-xl border border-cyan-200 bg-gradient-to-b from-cyan-50 via-white to-cyan-50/70 p-6 text-slate-800 shadow-sm">
                <div className="flex items-center justify-between border-b border-cyan-200 pb-3">
                  <div>
                    <div className="text-[10px] font-semibold tracking-[0.2em] text-cyan-700 uppercase">
                      LETTER OF MEMORIES
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600">致 · 珍贵的陪伴回忆</div>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">{todayText}</div>
                </div>

                <div className="mt-4">
                  <div className="text-xl font-bold tracking-tight text-slate-900">
                    Dear {fanTitle}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                    {detail.firstActiveAt ? (
                      <span>初遇于 {formatBookletDate(detail.firstActiveAt)}</span>
                    ) : null}
                    {accompanyDays > 0 ? <span>· 已相伴 {accompanyDays} 天</span> : null}
                    {includeBirthday && detail.birthdayMonth && detail.birthdayDay ? (
                      <span>
                        · 生日 {detail.birthdayMonth}月{detail.birthdayDay}日
                      </span>
                    ) : null}
                  </div>
                </div>

                {includeStats ? (
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-cyan-100 bg-cyan-500/5 p-2.5 text-center">
                    <div>
                      <div className="text-[10px] text-slate-600">共同场次</div>
                      <div className="mt-0.5 text-sm font-bold tabular-nums text-cyan-700">
                        {detail.liveCount} 场
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-600">互动弹幕</div>
                      <div className="mt-0.5 text-sm font-bold tabular-nums text-cyan-700">
                        {detail.danmakuCount} 条
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-600">
                        {includeSpending ? '累计支持' : '总互动'}
                      </div>
                      <div className="mt-0.5 text-sm font-bold tabular-nums text-cyan-700">
                        {includeSpending
                          ? `¥${detail.totalPrice.toFixed(0)}`
                          : `${detail.interactCount} 次`}
                      </div>
                    </div>
                  </div>
                ) : null}

                {visibleMilestones.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    <div className="text-[11px] font-semibold tracking-wider text-cyan-700 uppercase">
                      一起经历的事
                    </div>
                    <div className="space-y-1.5 border-l-2 border-cyan-300 pl-3">
                      {visibleMilestones.map((ms) => (
                        <div
                          key={ms.key}
                          className="text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium">{ms.title}</span>
                            <span className="shrink-0 font-mono text-[10px] text-slate-500">
                              {formatBookletDate(ms.date)}
                            </span>
                          </div>
                          <div className="text-[11px] leading-snug text-slate-600">{ms.detail}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {visibleMemories.length > 0 ? (
                  <div className="mt-4 space-y-1.5">
                    <div className="text-[11px] font-semibold tracking-wider text-cyan-700 uppercase">
                      珍藏片段
                    </div>
                    {visibleMemories.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-md border border-cyan-100 bg-white px-2.5 py-2 text-xs leading-relaxed"
                      >
                        「{m.content}」
                      </div>
                    ))}
                  </div>
                ) : null}

                {includeAiSummary && detail.aiSummary ? (
                  <div className="mt-4 rounded-md bg-cyan-500/5 px-3 py-2 text-[11px] leading-relaxed text-slate-700">
                    {detail.aiSummary}
                  </div>
                ) : null}

                {streamerMessage.trim() ? (
                  <div className="mt-4 border-t border-cyan-200 pt-3">
                    <div className="mb-1 text-[10px] tracking-wider text-cyan-700 uppercase">
                      FROM {streamerName}
                    </div>
                    <p className="text-xs leading-relaxed whitespace-pre-wrap text-slate-800">
                      {streamerMessage.trim()}
                    </p>
                  </div>
                ) : null}

                <div className="mt-4 flex items-center justify-between border-t border-cyan-100 pt-2 text-[10px] text-slate-500">
                  <span>VTsuru 粉丝纪念手册</span>
                  <span>{streamerName}</span>
                </div>
              </div>
            ) : (
              <div className="w-[360px] rounded-md border border-amber-200 bg-amber-50/70 p-6 font-mono text-stone-800 shadow-sm">
                <div className="border-b border-dashed border-amber-300 pb-3 text-center">
                  <div className="text-[10px] tracking-[0.25em] text-amber-800 uppercase">
                    MEMORY RECEIPT
                  </div>
                  <div className="mt-1 text-base font-bold text-stone-900">
                    {streamerName} 的回忆小票
                  </div>
                  <div className="mt-0.5 text-[11px] text-stone-600">
                    DATE {todayText} · NO.{detail.canonicalOUId.slice(0, 6).toUpperCase()}
                  </div>
                </div>

                <div className="space-y-1 border-b border-dashed border-amber-300 py-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-stone-600">GUEST</span>
                    <span className="font-bold">{fanTitle}</span>
                  </div>
                  {detail.firstActiveAt ? (
                    <div className="flex justify-between">
                      <span className="text-stone-600">FIRST MET</span>
                      <span>{formatBookletDate(detail.firstActiveAt)}</span>
                    </div>
                  ) : null}
                  {includeBirthday && detail.birthdayMonth && detail.birthdayDay ? (
                    <div className="flex justify-between">
                      <span className="text-stone-600">BIRTHDAY</span>
                      <span>
                        {detail.birthdayMonth}/{detail.birthdayDay}
                      </span>
                    </div>
                  ) : null}
                </div>

                {includeStats ? (
                  <div className="space-y-1 border-b border-dashed border-amber-300 py-3 text-xs">
                    <div className="flex justify-between">
                      <span>共同直播场次</span>
                      <span className="font-semibold">{detail.liveCount} 场</span>
                    </div>
                    <div className="flex justify-between">
                      <span>留下弹幕</span>
                      <span className="font-semibold">{detail.danmakuCount} 条</span>
                    </div>
                    <div className="flex justify-between">
                      <span>累计互动</span>
                      <span className="font-semibold">{detail.interactCount} 次</span>
                    </div>
                    {includeSpending ? (
                      <div className="flex justify-between">
                        <span>心意支持</span>
                        <span className="font-semibold">¥{detail.totalPrice.toFixed(0)}</span>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {visibleMilestones.length > 0 ? (
                  <div className="space-y-2 border-b border-dashed border-amber-300 py-3">
                    <div className="text-[10px] tracking-widest text-amber-800 uppercase">
                      MILESTONES
                    </div>
                    {visibleMilestones.map((ms) => (
                      <div
                        key={ms.key}
                        className="space-y-0.5 text-[11px]"
                      >
                        <div className="flex justify-between gap-2 font-semibold">
                          <span>* {ms.title}</span>
                          <span className="text-stone-600">{formatBookletDate(ms.date)}</span>
                        </div>
                        <div className="pl-3 text-stone-600">{ms.detail}</div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {visibleMemories.length > 0 ? (
                  <div className="space-y-1.5 border-b border-dashed border-amber-300 py-3">
                    <div className="text-[10px] tracking-widest text-amber-800 uppercase">
                      MEMORIES
                    </div>
                    {visibleMemories.map((m) => (
                      <div
                        key={m.id}
                        className="text-[11px] leading-relaxed"
                      >
                        &gt; {m.content}
                      </div>
                    ))}
                  </div>
                ) : null}

                {includeAiSummary && detail.aiSummary ? (
                  <div className="border-b border-dashed border-amber-300 py-3 text-[11px] leading-relaxed text-stone-700">
                    {detail.aiSummary}
                  </div>
                ) : null}

                {streamerMessage.trim() ? (
                  <div className="py-3 text-xs leading-relaxed whitespace-pre-wrap">
                    “{streamerMessage.trim()}”
                  </div>
                ) : null}

                <div className="space-y-1 border-t border-dashed border-amber-300 pt-3 text-center text-[10px] text-amber-800">
                  <div className="tracking-[0.35em]">|||| ||| || |||| || |||</div>
                  <div>THANK YOU FOR STAYING · VTSURU</div>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
      </div>
    </>
  )
}
