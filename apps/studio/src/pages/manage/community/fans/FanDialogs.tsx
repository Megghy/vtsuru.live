import { unwrapOk } from '@vtsuru/api'
import type {
  ExtractLiveFactsResponse,
  FanDetailResponse,
  PendingFactInboxItem,
  ResponseLiveInfoModel,
} from '@vtsuru/api/generated'
import { MonthDayPicker, FAN_RELATION_STAGES, normalizeFanDetail } from '@vtsuru/live-dashboard'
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
  SettingRow,
  Skeleton,
  Switch,
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  Check,
  IdCard,
  Inbox,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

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
import { createDemoExtractResult, createDemoRecentLives } from './types'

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
