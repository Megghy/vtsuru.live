import { unwrapOk } from '@vtsuru/api'
import { getApiPointGetUserHistories, postApiPointGivePoint } from '@vtsuru/api/generated/point'
import { transformImageUrl } from '@vtsuru/shared'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Input,
  NumberField,
  SimpleTooltip,
  Spin,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  cn,
  toast,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import {
  AlertTriangle,
  Ban,
  BookmarkPlus,
  Cake,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Filter,
  Heart,
  Image as ImageIcon,
  ListTodo,
  Minus,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Star,
  UserRoundSearch,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { hasAuthToken } from './api'
import { EventBadges } from './DanmakuMessageContent'
import { queryUserHistoryInDb } from './db'
import { EVENT_TYPE_LABELS, userKeyOf, type DashboardEvent } from './types'
import type { FanInlineMeta } from './useFanProfiles'

type HistoryTab = 'all' | 'danmaku' | 'sc' | 'gift' | 'interaction'

function UserHistorySection({ event }: { event: DashboardEvent }) {
  const [tab, setTab] = useState<HistoryTab>('all')
  const [history, setHistory] = useState<DashboardEvent[] | null>(null)

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const rows = await queryUserHistoryInDb(event.uid, event.ouid, 250)
        if (active) setHistory(rows)
      } catch {
        if (active) setHistory([])
      }
    })()
    return () => {
      active = false
    }
  }, [event.ouid, event.uid])

  const summary = useMemo(() => {
    const items = history ?? []
    let spent = 0
    const names = new Set<string>()
    for (const item of items) {
      if (item.username) names.add(item.username)
      if (item.type === 'sc' || item.type === 'gift' || item.type === 'guard') {
        spent += item.price ?? 0
      }
    }
    return { spent, names: Array.from(names) }
  }, [history])

  const filtered = useMemo(() => {
    const items = history ?? []
    return items
      .filter((item) => {
        if (tab === 'all') return true
        if (tab === 'danmaku') return item.type === 'danmaku'
        if (tab === 'sc') return item.type === 'sc'
        if (tab === 'gift') return item.type === 'gift' || item.type === 'guard'
        return item.type === 'enter' || item.type === 'follow' || item.type === 'like'
      })
      .slice(0, 100)
  }, [history, tab])

  return (
    <div className="space-y-1.5 border-t border-border pt-2 text-xs">
      <div className="flex-between text-muted-foreground">
        <span>本地历史记录 {history ? `${history.length} 条` : '读取中...'}</span>
        {summary.spent > 0 && (
          <span className="font-medium tabular-nums text-foreground">
            累计付费 ¥{summary.spent.toFixed(1)}
          </span>
        )}
      </div>

      {summary.names.length > 1 && (
        <div className="break-words text-[11px] text-muted-foreground">
          曾用名：{summary.names.join('、')}
        </div>
      )}

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as HistoryTab)}
      >
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="all">全部</TabsTrigger>
          <TabsTrigger value="danmaku">弹幕</TabsTrigger>
          <TabsTrigger value="sc">SC</TabsTrigger>
          <TabsTrigger value="gift">礼物</TabsTrigger>
          <TabsTrigger value="interaction">互动</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="scrollbar-thin max-h-48 space-y-1 overflow-y-auto pr-1">
        {history && filtered.length === 0 ? (
          <div className="py-3 text-center text-[11px] text-muted-foreground">暂无该类记录</div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className="flex items-baseline gap-1.5 text-[11px]"
            >
              <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                {dayjs(item.timestamp).format('MM-DD HH:mm')}
              </span>
              <span className="shrink-0 text-muted-foreground">{EVENT_TYPE_LABELS[item.type]}</span>
              <span className="min-w-0 flex-1 truncate text-foreground">
                {item.message || item.giftName || EVENT_TYPE_LABELS[item.type]}
              </span>
              {item.price && item.price > 0 ? (
                <span className="shrink-0 font-semibold tabular-nums text-foreground">
                  ¥{item.price.toFixed(1)}
                </span>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  )
}

function UserPointsSection({ event, isDemoMode }: { event: DashboardEvent; isDemoMode: boolean }) {
  const [total, setTotal] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [delta, setDelta] = useState(10)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!event.ouid && event.uid <= 0) return
    let active = true
    void (async () => {
      if (isDemoMode || !hasAuthToken()) {
        if (active) setTotal(320)
        return
      }
      if (!event.ouid) return
      setLoading(true)
      setError(null)
      try {
        const list = unwrapOk(
          await getApiPointGetUserHistories({
            id: event.ouid,
          }),
        )
        if (active) {
          const sum = Array.isArray(list) ? list.reduce((acc, row) => acc + row.point, 0) : 0
          setTotal(sum)
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : '加载积分失败')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [event.ouid, event.uid, isDemoMode])

  const handleAdjust = async (sign: 1 | -1) => {
    if (!delta || submitting) return
    if (isDemoMode || !hasAuthToken()) {
      setTotal((prev) => Number(((prev ?? 0) + sign * delta).toFixed(1)))
      toast.success(`${sign > 0 ? '已增加' : '已扣除'} ${delta} 积分`)
      setReason('')
      return
    }
    if (!event.ouid) {
      toast.info('当前事件缺少 OpenID，无法调整站内积分')
      return
    }
    setSubmitting(true)
    try {
      const res = unwrapOk(
        await postApiPointGivePoint({
          oId: event.ouid,
          count: sign * delta,
          reason: reason.trim() || '中控台手动调整',
        }),
      )
      setTotal(res.totalPoint)
      toast.success(`${sign > 0 ? '已增加' : '已扣除'} ${delta} 积分`)
      setReason('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '积分操作失败')
    } finally {
      setSubmitting(false)
    }
  }

  if (!event.ouid && !isDemoMode) return null

  return (
    <div className="space-y-1.5 border-t border-border pt-2 text-xs">
      <div className="flex-between">
        <span className="text-muted-foreground">观众积分</span>
        {loading ? (
          <Spin className="size-3.5" />
        ) : error ? (
          <span className="max-w-[200px] truncate text-destructive">{error}</span>
        ) : (
          <span className="font-semibold tabular-nums text-foreground">
            {total !== null ? Number(total.toFixed(1)) : '-'}
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <NumberField
          value={delta}
          min={0.1}
          step={10}
          showButtons={false}
          onValueChange={(v) => setDelta(v ?? 0)}
          className="w-20"
        />
        <Input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="原因（可选）"
          maxLength={100}
          className="flex-1"
        />
        <SimpleTooltip content="增加积分">
          <Button
            size="icon-xs"
            variant="secondary"
            disabled={!delta || Boolean(error) || submitting}
            onClick={() => void handleAdjust(1)}
            aria-label="增加积分"
          >
            <Plus />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="扣除积分">
          <Button
            size="icon-xs"
            variant="secondary"
            disabled={!delta || Boolean(error) || !total || submitting}
            onClick={() => void handleAdjust(-1)}
            aria-label="扣除积分"
          >
            <Minus />
          </Button>
        </SimpleTooltip>
      </div>
    </div>
  )
}

async function copyTextWithToast(val: string, msg: string) {
  try {
    await navigator.clipboard.writeText(val)
    toast.success(msg)
  } catch {
    toast.error('复制失败')
  }
}

export function UserMenu({
  event,
  fanMeta,
  localNote,
  isDemoMode,
  isBlocked,
  canBanUser,
  privacyMode,
  onClose,
  onSaveNote,
  onQuickSaveFan,
  onToggleStar,
  onRememberEvent,
  onSummarizeAi,
  onFilterByUser,
  onToggleRead,
  onSaveImage,
  onBlockUser,
  onBanUser,
  onNavigateManage,
}: {
  event: DashboardEvent | null
  fanMeta: FanInlineMeta | null
  localNote: string
  isDemoMode: boolean
  isBlocked: boolean
  canBanUser: boolean
  privacyMode: boolean
  onClose: () => void
  onSaveNote: (userKey: string, uname: string, note: string) => Promise<void>
  onQuickSaveFan: (
    event: DashboardEvent,
    patch: { nickname?: string; note?: string; quickEntry?: string; asTodo?: boolean },
  ) => Promise<unknown>
  onToggleStar: (event: DashboardEvent) => Promise<boolean>
  onRememberEvent: (event: DashboardEvent) => Promise<boolean>
  onSummarizeAi: (event: DashboardEvent) => Promise<string | null>
  onFilterByUser: (uid: number, username: string) => void
  onToggleRead: (ids: readonly string[], read: boolean) => void
  onSaveImage: (event: DashboardEvent) => void
  onBlockUser: (uid: number, username: string) => void
  onBanUser?: (uid: number, username: string) => void
  onNavigateManage?: (path: string) => void
}) {
  const [nicknameDraft, setNicknameDraft] = useState('')
  const [noteDraft, setNoteDraft] = useState('')
  const [quickEntry, setQuickEntry] = useState('')
  const [quickAsTodo, setQuickAsTodo] = useState(false)
  const [birthdayRevealed, setBirthdayRevealed] = useState(false)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [syncedKey, setSyncedKey] = useState<string>('')

  const currentUserKey = event ? userKeyOf(event) : ''
  const profile = fanMeta?.profile

  if (event && currentUserKey !== syncedKey) {
    setSyncedKey(currentUserKey)
    setNicknameDraft(profile?.nickname ?? '')
    setNoteDraft(profile?.note || localNote)
    setQuickEntry('')
    setBirthdayRevealed(false)
  }

  if (!event) return null

  const avatarSrc = event.avatar ? transformImageUrl(event.avatar, '96w') : ''
  const fullProfilePath = profile?.canonicalOUId
    ? `/manage/fans?ouid=${encodeURIComponent(profile.canonicalOUId)}`
    : event.ouid
      ? `/manage/fans?ouid=${encodeURIComponent(event.ouid)}`
      : event.uid > 0
        ? `/manage/fans?uid=${event.uid}`
        : '/manage/fans'

  const handleSaveCloudFields = async () => {
    const nextNick = nicknameDraft.trim()
    const nextNote = noteDraft.trim()
    await onSaveNote(currentUserKey, event.username, nextNote)
    await onQuickSaveFan(event, { nickname: nextNick, note: nextNote })
    toast.success('称呼与备注已保存')
  }

  const handleSubmitQuickEntry = async () => {
    const text = quickEntry.trim()
    if (!text || busyAction) return
    setBusyAction('quick')
    try {
      await onQuickSaveFan(event, { quickEntry: text, asTodo: quickAsTodo })
      setQuickEntry('')
      toast.success(quickAsTodo ? '已记为约定待办' : '已写入随手记片段')
    } finally {
      setBusyAction(null)
    }
  }

  const handleCopyText = copyTextWithToast

  return (
    <Dialog
      open={Boolean(event)}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="max-h-[88vh] overflow-y-auto scrollbar-thin sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="sr-only">观众档案：{event.username}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={event.username}
                referrerPolicy="no-referrer"
                className="size-11 shrink-0 rounded-full object-cover"
              />
            ) : (
              <div className="flex-center size-11 shrink-0 rounded-full bg-muted text-sm font-semibold text-muted-foreground">
                {event.username.slice(0, 1)}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                <SimpleTooltip content={profile?.isStarred ? '取消重点粉丝' : '设为重点粉丝'}>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => void onToggleStar(event)}
                    aria-label={profile?.isStarred ? '取消重点粉丝' : '设为重点粉丝'}
                  >
                    <Star
                      className={cn(
                        profile?.isStarred
                          ? 'fill-amber-400 text-amber-500'
                          : 'text-muted-foreground',
                      )}
                    />
                  </Button>
                </SimpleTooltip>

                {profile?.nickname && <span className="text-brand">{profile.nickname}</span>}
                <span
                  className={profile?.nickname ? 'text-xs font-normal text-muted-foreground' : ''}
                >
                  {event.username}
                </span>
                {profile?.relationStage && (
                  <Badge
                    variant="secondary"
                    size="xs"
                  >
                    {profile.relationStage}
                  </Badge>
                )}
                <EventBadges
                  event={event}
                  showMedal
                />
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] tabular-nums text-muted-foreground">
                {event.uid > 0 && <span>UID {event.uid}</span>}
                {profile?.pronunciation && <span>读音：{profile.pronunciation}</span>}
                {profile?.birthdayMonth && profile?.birthdayDay && (
                  <Button
                    variant="link"
                    size="xs"
                    className="px-0 text-amber-600 dark:text-amber-400"
                    onClick={() => setBirthdayRevealed((v) => !v)}
                  >
                    <Cake className="size-3" />
                    {privacyMode
                      ? '••月••日'
                      : birthdayRevealed
                        ? `${profile.birthdayMonth}月${profile.birthdayDay}日`
                        : '查看生日'}
                    {birthdayRevealed && !privacyMode ? (
                      <EyeOff className="size-2.5" />
                    ) : (
                      <Eye className="size-2.5" />
                    )}
                  </Button>
                )}
              </div>

              {profile?.tags && profile.tags.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {profile.tags.map((tag) => (
                    <Badge
                      key={tag}
                      variant="secondary"
                      size="xs"
                    >
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </div>

          {profile && (
            <div className="flex-between rounded-md bg-muted/60 px-2.5 py-1.5 text-[11px] tabular-nums text-muted-foreground">
              <span>云端累计 {profile.liveCount} 场</span>
              <span>消费 {privacyMode ? '¥••••' : `¥${profile.totalPrice.toFixed(1)}`}</span>
              {profile.openTodoCount > 0 ? (
                <span className="inline-flex items-center gap-0.5 font-medium text-amber-600 dark:text-amber-400">
                  <ListTodo className="size-3" />
                  待办 {profile.openTodoCount}
                </span>
              ) : (
                <span>记忆 {profile.memoryCount} 条</span>
              )}
            </div>
          )}

          {(profile?.taboos || profile?.likes) && (
            <div className="space-y-1">
              {profile.taboos && (
                <div className="flex items-start gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  <span className="break-words">
                    {privacyMode ? '已开启防露屏遮罩（注意事项已隐藏）' : profile.taboos}
                  </span>
                </div>
              )}
              {profile.likes && (
                <div className="flex items-start gap-1.5 rounded-md border border-primary/25 bg-primary/5 px-2.5 py-1.5 text-foreground">
                  <Heart className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  <span className="break-words">
                    {privacyMode ? '已开启防露屏遮罩（喜好提醒已隐藏）' : profile.likes}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5 rounded-md border border-border bg-card/70 p-2">
            <div className="flex-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-foreground">
                <Sparkles className="size-3.5 text-brand" />
                AI 粉丝印象
                {profile?.aiStyle && (
                  <span className="font-normal text-muted-foreground">· {profile.aiStyle}</span>
                )}
              </span>
              <Button
                variant="ghost"
                size="xs"
                disabled={busyAction === 'ai'}
                onClick={() => {
                  setBusyAction('ai')
                  void onSummarizeAi(event).finally(() => setBusyAction(null))
                }}
              >
                {busyAction === 'ai' ? <Spin className="size-3" /> : <Sparkles />}
                {profile?.aiSummary ? '刷新' : '生成画像'}
              </Button>
            </div>
            <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">
              {profile?.aiSummary || '尚未生成 AI 画像，点击右侧即可自动总结该粉丝历史弹幕特征。'}
            </p>
          </div>

          <div className="flex flex-wrap gap-1">
            <Button
              variant="secondary"
              size="xs"
              onClick={() => {
                if (onNavigateManage) onNavigateManage(fullProfilePath)
                else window.open(fullProfilePath, '_blank', 'noopener,noreferrer')
              }}
            >
              <UserRoundSearch />
              完整档案
            </Button>
            <Button
              variant="secondary"
              size="xs"
              disabled={busyAction === 'mem'}
              onClick={() => {
                setBusyAction('mem')
                void onRememberEvent(event).finally(() => setBusyAction(null))
              }}
            >
              <BookmarkPlus />
              记住这一条
            </Button>
            <Button
              variant="secondary"
              size="xs"
              onClick={() => {
                onFilterByUser(event.uid, event.username)
                onClose()
              }}
            >
              <Filter />
              筛选该用户
            </Button>
            <Button
              variant="secondary"
              size="xs"
              onClick={() => {
                onToggleRead([event.id], !event.read)
                onClose()
              }}
            >
              <Check />
              {event.read ? '标为未读' : '标为已读'}
            </Button>
            <Button
              variant="secondary"
              size="xs"
              onClick={() => {
                onSaveImage(event)
                onClose()
              }}
            >
              <ImageIcon />
              保存图片
            </Button>
            <Button
              variant="secondary"
              size="xs"
              onClick={() =>
                void handleCopyText(
                  String(event.uid || event.ouid || event.username),
                  '已复制用户标识',
                )
              }
            >
              <Copy />
              复制 UID
            </Button>
            {event.uid > 0 && (
              <Button
                variant="secondary"
                size="xs"
                onClick={() =>
                  window.open(
                    `https://space.bilibili.com/${event.uid}`,
                    '_blank',
                    'noopener,noreferrer',
                  )
                }
              >
                <ExternalLink />
                B 站主页
              </Button>
            )}
            <Button
              variant={isBlocked ? 'secondary' : 'destructive'}
              size="xs"
              onClick={() => {
                onBlockUser(event.uid, event.username)
                onClose()
              }}
            >
              <Ban />
              {isBlocked ? '已屏蔽' : '本地屏蔽'}
            </Button>
            {canBanUser && onBanUser && event.uid > 0 && (
              <Button
                variant="destructive"
                size="xs"
                onClick={() => {
                  onBanUser(event.uid, event.username)
                  onClose()
                }}
              >
                <ShieldAlert />
                禁言 1h
              </Button>
            )}
          </div>

          <UserPointsSection
            event={event}
            isDemoMode={isDemoMode}
          />

          <div className="grid gap-1.5 border-t border-border pt-2">
            <div className="flex items-center gap-1.5">
              <Input
                value={quickEntry}
                onChange={(e) => setQuickEntry(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSubmitQuickEntry()
                }}
                placeholder={
                  quickAsTodo ? '记一条约定待办，回车保存...' : '随手记一句印象，回车保存...'
                }
                className="flex-1"
              />
              <div className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
                <Checkbox
                  checked={quickAsTodo}
                  onCheckedChange={(v) => setQuickAsTodo(Boolean(v))}
                />
                <span>待办</span>
              </div>
              <Button
                size="icon-xs"
                variant="secondary"
                disabled={!quickEntry.trim() || busyAction === 'quick'}
                onClick={() => void handleSubmitQuickEntry()}
                aria-label="保存随手记"
              >
                <Send />
              </Button>
            </div>

            <Input
              value={nicknameDraft}
              onChange={(e) => setNicknameDraft(e.target.value)}
              onBlur={() => void handleSaveCloudFields()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSaveCloudFields()
              }}
              placeholder="专属称呼（失焦保存，弹幕流优先显示）"
            />

            {privacyMode ? (
              <div className="rounded-md border border-dashed border-border bg-muted/40 px-2.5 py-2 text-[11px] text-muted-foreground">
                防露屏模式已隐藏私密备注
              </div>
            ) : (
              <Textarea
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                onBlur={() => void handleSaveCloudFields()}
                placeholder="用户备注（支持 note:关键词 搜索，失焦同步本地与云端）"
                className="min-h-12"
              />
            )}
          </div>

          <UserHistorySection event={event} />
        </div>
      </DialogContent>
    </Dialog>
  )
}
