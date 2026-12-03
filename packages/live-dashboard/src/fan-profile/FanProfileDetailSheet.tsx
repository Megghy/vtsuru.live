import { unwrapOk } from '@vtsuru/api'
import type { FanDetailResponse } from '@vtsuru/api/generated'
import {
  getApiFanProfileDetail,
  postApiFanProfileQuickNote,
  postApiFanProfileStar,
} from '@vtsuru/api/generated/fan-profile'
import {
  Badge,
  Button,
  Checkbox,
  confirm,
  Empty,
  Input,
  ScrollArea,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SimpleTooltip,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import {
  AlertTriangle,
  BookHeart,
  Cake,
  ChevronLeft,
  ChevronRight,
  Crown,
  Eye,
  EyeOff,
  Heart,
  Loader2,
  Send,
  Star,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import { FanBasicTab } from './FanBasicTab'
import { FanMemoryBookletDialog } from './FanMemoryBookletDialog'
import { FanRecordsTab } from './FanRecordsTab'
import { FanSongsAndAiTab } from './FanSongsAndAiTab'
import { FanTodosAndNotesTab } from './FanTodosAndNotesTab'
import {
  getFanDisplayName,
  getGuardLevelLabel,
  getRelationStageLabel,
  normalizeFanDetail,
} from './types'

export function FanProfileDetailSheet({
  open,
  onOpenChange,
  ouid,
  uid,
  hasPrev = false,
  hasNext = false,
  privacyMode,
  onTogglePrivacy,
  formatBirthday,
  formatPrice,
  isDemoMode,
  streamerName,
  openPoints,
  openLive,
  demoDetails,
  onUpdateDemoDetail,
  onUpdated,
  onPrev,
  onNext,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  ouid?: string
  uid?: number
  hasPrev?: boolean
  hasNext?: boolean
  privacyMode: boolean
  onTogglePrivacy: () => void
  formatBirthday: (month?: number | null, day?: number | null, revealed?: boolean) => string
  formatPrice: (price: number) => string
  isDemoMode: boolean
  streamerName: string
  openPoints: () => void
  openLive: (id: string) => void
  demoDetails: FanDetailResponse[]
  onUpdateDemoDetail: (nextDetail: FanDetailResponse) => void
  onUpdated: () => void
  onPrev: () => void
  onNext: () => void
}) {
  const [basicFormDirty, setBasicFormDirty] = useState(false)

  const confirmDiscardIfNeeded = async (): Promise<boolean> => {
    if (!basicFormDirty) return true
    return await confirm({
      title: '放弃未保存的修改？',
      description: '基础档案有尚未保存的修改，确定放弃修改吗？',
      confirmText: '放弃修改',
      cancelText: '继续编辑',
      destructive: true,
    })
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && basicFormDirty) {
      void confirmDiscardIfNeeded().then((ok) => {
        if (ok) {
          setBasicFormDirty(false)
          onOpenChange(false)
        }
      })
      return
    }
    if (!nextOpen) setBasicFormDirty(false)
    onOpenChange(nextOpen)
  }

  const handleNavigate = (dir: 'prev' | 'next') => {
    if (basicFormDirty) {
      void confirmDiscardIfNeeded().then((ok) => {
        if (!ok) return
        setBasicFormDirty(false)
        if (dir === 'prev') onPrev()
        else onNext()
      })
      return
    }
    if (dir === 'prev') onPrev()
    else onNext()
  }

  const bodyKey = `${ouid ?? ''}:${uid ?? ''}`

  return (
    <Sheet
      open={open}
      onOpenChange={handleOpenChange}
    >
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-[760px]"
      >
        {open && (ouid || uid) ? (
          <FanProfileDetailBody
            key={bodyKey}
            ouid={ouid}
            uid={uid}
            hasPrev={hasPrev}
            hasNext={hasNext}
            privacyMode={privacyMode}
            onTogglePrivacy={onTogglePrivacy}
            formatBirthday={formatBirthday}
            formatPrice={formatPrice}
            isDemoMode={isDemoMode}
            streamerName={streamerName}
            openPoints={openPoints}
            openLive={openLive}
            demoDetails={demoDetails}
            onUpdateDemoDetail={onUpdateDemoDetail}
            onUpdated={onUpdated}
            onDirtyChange={setBasicFormDirty}
            onNavigate={handleNavigate}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

function FanProfileDetailBody({
  ouid,
  uid,
  hasPrev,
  hasNext,
  privacyMode,
  onTogglePrivacy,
  formatBirthday,
  formatPrice,
  isDemoMode,
  streamerName,
  openPoints,
  openLive,
  demoDetails,
  onUpdateDemoDetail,
  onUpdated,
  onDirtyChange,
  onNavigate,
}: {
  ouid?: string
  uid?: number
  hasPrev: boolean
  hasNext: boolean
  privacyMode: boolean
  onTogglePrivacy: () => void
  formatBirthday: (month?: number | null, day?: number | null, revealed?: boolean) => string
  formatPrice: (price: number) => string
  isDemoMode: boolean
  streamerName: string
  openPoints: () => void
  openLive: (id: string) => void
  demoDetails: FanDetailResponse[]
  onUpdateDemoDetail: (nextDetail: FanDetailResponse) => void
  onUpdated: () => void
  onDirtyChange: (dirty: boolean) => void
  onNavigate: (dir: 'prev' | 'next') => void
}) {
  const [loading, setLoading] = useState(!isDemoMode)
  const [togglingStar, setTogglingStar] = useState(false)
  const [bookletOpen, setBookletOpen] = useState(false)
  const [birthdayRevealed, setBirthdayRevealed] = useState(false)
  const [activeTab, setActiveTab] = useState<string>('profile')
  const [quickInput, setQuickInput] = useState('')
  const [quickAsTodo, setQuickAsTodo] = useState(false)
  const [submittingQuick, setSubmittingQuick] = useState(false)

  const initialDemoDetail = isDemoMode
    ? (demoDetails.find((d) => (ouid && d.canonicalOUId === ouid) || (uid && d.uId === uid)) ??
      null)
    : null

  const [detail, setDetail] = useState<FanDetailResponse | null>(initialDemoDetail)

  useEffect(() => {
    if (isDemoMode || (!ouid && !uid)) return
    let active = true
    void getApiFanProfileDetail({ ouid: ouid || undefined, uid: uid || undefined })
      .then((res) => {
        if (!active) return
        setDetail(normalizeFanDetail(unwrapOk(res)))
      })
      .catch((err) => {
        if (active) toast.error(err instanceof Error ? err.message : '加载粉丝档案失败')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [isDemoMode, ouid, uid])

  const applyDetailUpdate = (nextDetail: FanDetailResponse) => {
    setDetail(nextDetail)
    if (isDemoMode) {
      onUpdateDemoDetail(nextDetail)
    }
    onUpdated()
  }

  const handleToggleStar = async () => {
    if (!detail || togglingStar) return
    setTogglingStar(true)
    try {
      const next = !detail.isStarred
      if (!isDemoMode) {
        unwrapOk(
          await postApiFanProfileStar({
            ouId: detail.canonicalOUId,
            uId: detail.uId ?? undefined,
            latestKnownName: detail.latestKnownName || undefined,
            isStarred: next,
          }),
        )
      }
      applyDetailUpdate({ ...detail, isStarred: next })
      toast.success(next ? '已设为重点粉丝' : '已取消重点粉丝')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败')
    } finally {
      setTogglingStar(false)
    }
  }

  const handleQuickSubmit = async () => {
    const text = quickInput.trim()
    if (!detail || !text || submittingQuick) return
    setSubmittingQuick(true)
    try {
      if (isDemoMode) {
        const nextDetail: FanDetailResponse = quickAsTodo
          ? {
              ...detail,
              todos: [
                {
                  id: `todo-${Date.now()}`,
                  content: text,
                  done: false,
                  createdAt: new Date().toISOString(),
                },
                ...detail.todos,
              ],
            }
          : {
              ...detail,
              memories: [
                {
                  id: `mem-${Date.now()}`,
                  content: text,
                  createdAt: new Date().toISOString(),
                },
                ...detail.memories,
              ],
            }
        applyDetailUpdate(nextDetail)
      } else {
        unwrapOk(
          await postApiFanProfileQuickNote({
            ouId: detail.canonicalOUId,
            uId: detail.uId ?? undefined,
            latestKnownName: detail.latestKnownName || undefined,
            quickEntry: text,
            asTodo: quickAsTodo,
          }),
        )
        const refreshed = normalizeFanDetail(
          unwrapOk(
            await getApiFanProfileDetail({
              ouid: detail.canonicalOUId,
              uid: detail.uId ?? undefined,
            }),
          ),
        )
        applyDetailUpdate(refreshed)
      }
      setQuickInput('')
      toast.success(quickAsTodo ? '已记入待办事项' : '已记入关系手记')
      if (quickAsTodo) setActiveTab('todos')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '记录失败')
    } finally {
      setSubmittingQuick(false)
    }
  }

  const effectiveNickname = detail
    ? detail.nickname || detail.selfProfile?.preferredNickname || ''
    : ''
  const effectivePronunciation = detail
    ? detail.pronunciation || detail.selfProfile?.pronunciation || ''
    : ''
  const displayName = detail ? getFanDisplayName(detail) : ''
  const effectiveLikes = detail ? detail.likes || detail.selfProfile?.likes || '' : ''
  const effectiveTaboos = detail
    ? detail.taboos || detail.selfProfile?.interactionPreference || ''
    : ''
  const openTodoCount = detail ? detail.todos.filter((t) => !t.done).length : 0
  const stageLabel = detail ? getRelationStageLabel(detail.relationStage) : ''

  return (
    <>
      <SheetHeader className="shrink-0 space-y-2.5 border-b border-border p-4">
        {loading && !detail ? (
          <div className="flex items-center gap-3">
            <Skeleton className="size-11 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-48" />
            </div>
          </div>
        ) : detail ? (
          <>
            <div className="flex items-start gap-3 pr-7">
              {detail.avatar ? (
                <img
                  src={detail.avatar}
                  referrerPolicy="no-referrer"
                  alt={displayName}
                  className="size-11 shrink-0 rounded-full border border-border object-cover"
                />
              ) : (
                <div className="flex-center size-11 shrink-0 rounded-full bg-muted text-sm font-semibold text-muted-foreground">
                  {displayName.slice(0, 1)}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <SheetTitle className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                  <SimpleTooltip content={detail.isStarred ? '取消重点粉丝' : '设为重点粉丝'}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={togglingStar}
                      aria-label={detail.isStarred ? '取消重点粉丝' : '设为重点粉丝'}
                      onClick={() => void handleToggleStar()}
                    >
                      <Star
                        className={`size-4 ${
                          detail.isStarred
                            ? 'fill-amber-400 text-amber-500'
                            : 'text-muted-foreground'
                        }`}
                      />
                    </Button>
                  </SimpleTooltip>

                  <span>{displayName}</span>
                  {effectivePronunciation ? (
                    <span className="text-xs font-normal text-muted-foreground">
                      [{effectivePronunciation}]
                    </span>
                  ) : null}
                  {effectiveNickname &&
                  detail.latestKnownName &&
                  effectiveNickname !== detail.latestKnownName ? (
                    <span className="text-xs font-normal text-muted-foreground">
                      ({detail.latestKnownName})
                    </span>
                  ) : null}

                  {stageLabel ? <Badge variant="secondary">{stageLabel}</Badge> : null}
                  {detail.guard?.isActive ? (
                    <Badge
                      variant="secondary"
                      className="gap-0.5"
                    >
                      <Crown className="size-3 text-amber-500" />
                      {getGuardLevelLabel(detail.guard.guardLevel)} · {detail.guard.accompanyDays}天
                    </Badge>
                  ) : null}
                  {detail.selfProfile ? (
                    <Badge
                      variant="outline"
                      className="border-brand/40 text-[var(--brand)]"
                    >
                      已填名片
                    </Badge>
                  ) : null}
                </SheetTitle>

                <SheetDescription className="mt-0.5 flex flex-wrap items-center gap-2.5 text-[11px] tabular-nums">
                  {detail.uId ? <span>UID {detail.uId}</span> : null}
                  <SimpleTooltip content={detail.canonicalOUId}>
                    <span className="max-w-[160px] cursor-default truncate">
                      OUID {detail.canonicalOUId.slice(0, 10)}…
                    </span>
                  </SimpleTooltip>
                  {detail.birthdayMonth && detail.birthdayDay ? (
                    <SimpleTooltip
                      content={
                        privacyMode
                          ? '已开启防露屏模式'
                          : birthdayRevealed
                            ? '点击隐藏生日'
                            : '点击查看生日'
                      }
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="px-1.5 text-amber-600 dark:text-amber-400"
                        onClick={() => setBirthdayRevealed((v) => !v)}
                      >
                        <Cake className="size-3" />
                        <span>
                          {formatBirthday(
                            detail.birthdayMonth,
                            detail.birthdayDay,
                            birthdayRevealed,
                          )}
                        </span>
                        {detail.birthdaySource === 'self' ? (
                          <span className="text-[10px] opacity-80">(自填)</span>
                        ) : null}
                      </Button>
                    </SimpleTooltip>
                  ) : null}
                </SheetDescription>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {hasPrev || hasNext ? (
                  <>
                    <SimpleTooltip content="上一位粉丝">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label="上一位粉丝"
                        disabled={!hasPrev}
                        onClick={() => onNavigate('prev')}
                      >
                        <ChevronLeft className="size-3.5" />
                      </Button>
                    </SimpleTooltip>
                    <SimpleTooltip content="下一位粉丝">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label="下一位粉丝"
                        disabled={!hasNext}
                        onClick={() => onNavigate('next')}
                      >
                        <ChevronRight className="size-3.5" />
                      </Button>
                    </SimpleTooltip>
                  </>
                ) : null}

                <SimpleTooltip
                  content={privacyMode ? '关闭防露屏模式' : '开启防露屏模式（隐藏敏感信息与消费）'}
                >
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={privacyMode ? '关闭防露屏模式' : '开启防露屏模式'}
                    onClick={onTogglePrivacy}
                  >
                    {privacyMode ? (
                      <EyeOff className="size-3.5 text-amber-500" />
                    ) : (
                      <Eye className="size-3.5 text-muted-foreground" />
                    )}
                  </Button>
                </SimpleTooltip>

                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => setBookletOpen(true)}
                >
                  <BookHeart className="size-3.5 text-primary" />
                  纪念手册
                </Button>
              </div>
            </div>

            {effectiveTaboos || effectiveLikes ? (
              <div className="flex flex-col gap-1.5 sm:flex-row">
                {effectiveTaboos ? (
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-xs">
                    <AlertTriangle className="size-3.5 shrink-0 text-amber-500" />
                    <span className="shrink-0 font-medium text-amber-700 dark:text-amber-300">
                      注意：
                    </span>
                    <span className="truncate text-foreground">
                      {privacyMode ? '已开启防露屏遮罩' : effectiveTaboos}
                    </span>
                  </div>
                ) : null}
                {effectiveLikes ? (
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md border border-brand/30 bg-brand-soft/35 px-2.5 py-1 text-xs">
                    <Heart className="size-3.5 shrink-0 text-[var(--brand)]" />
                    <span className="shrink-0 font-medium text-[var(--brand)]">喜好：</span>
                    <span className="truncate text-foreground">
                      {privacyMode ? '已开启防露屏遮罩' : effectiveLikes}
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="grid grid-cols-4 gap-2">
              <div className="min-w-0 rounded-md bg-muted/50 px-2.5 py-1.5">
                <div className="text-[11px] text-muted-foreground">参与场次</div>
                <div className="text-sm font-semibold tabular-nums">{detail.liveCount}</div>
              </div>
              <div className="min-w-0 rounded-md bg-muted/50 px-2.5 py-1.5">
                <div className="text-[11px] text-muted-foreground">累计弹幕</div>
                <div className="text-sm font-semibold tabular-nums">{detail.danmakuCount}</div>
              </div>
              <div className="min-w-0 rounded-md bg-muted/50 px-2.5 py-1.5">
                <div className="text-[11px] text-muted-foreground">累计消费</div>
                <div className="text-sm font-semibold tabular-nums">
                  {formatPrice(detail.totalPrice)}
                </div>
              </div>
              <div className="min-w-0 rounded-md bg-muted/50 px-2.5 py-1.5">
                <div className="text-[11px] text-muted-foreground">积分 / 签到</div>
                <div className="truncate text-sm font-semibold tabular-nums">
                  {detail.point
                    ? `${Math.round(detail.point.point)} / ${detail.point.totalCheckInDays}天`
                    : '-'}
                </div>
              </div>
            </div>
          </>
        ) : (
          <Empty description="未找到该粉丝档案" />
        )}
      </SheetHeader>

      {detail ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="shrink-0 px-4 pt-2.5">
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="profile">基础档案</TabsTrigger>
                <TabsTrigger value="todos">
                  待办与手记
                  {openTodoCount > 0 ? (
                    <Badge
                      variant="secondary"
                      size="xs"
                      className="ml-1 tabular-nums"
                    >
                      {openTodoCount}
                    </Badge>
                  ) : null}
                </TabsTrigger>
                <TabsTrigger value="songs">
                  曲目与 AI
                  {detail.pendingFacts.length > 0 ? (
                    <Badge
                      variant="secondary"
                      size="xs"
                      className="ml-1 tabular-nums"
                    >
                      {detail.pendingFacts.length}
                    </Badge>
                  ) : null}
                </TabsTrigger>
                <TabsTrigger value="records">互动记录</TabsTrigger>
              </TabsList>
            </div>

            <ScrollArea className="min-h-0 min-w-0 flex-1">
              <TabsContent
                value="profile"
                className="mt-0"
              >
                <FanBasicTab
                  isDemoMode={isDemoMode}
                  key={detail.canonicalOUId}
                  detail={detail}
                  privacyMode={privacyMode}
                  onTogglePrivacy={onTogglePrivacy}
                  onRefreshed={applyDetailUpdate}
                  onDirtyChange={onDirtyChange}
                />
              </TabsContent>

              <TabsContent
                value="todos"
                className="mt-0"
              >
                <FanTodosAndNotesTab
                  isDemoMode={isDemoMode}
                  detail={detail}
                  onRefreshed={applyDetailUpdate}
                  onChanged={onUpdated}
                  onOpenBooklet={() => setBookletOpen(true)}
                />
              </TabsContent>

              <TabsContent
                value="songs"
                className="mt-0"
              >
                <FanSongsAndAiTab
                  isDemoMode={isDemoMode}
                  detail={detail}
                  onRefreshed={applyDetailUpdate}
                  onChanged={onUpdated}
                />
              </TabsContent>

              <TabsContent
                value="records"
                className="mt-0"
              >
                <FanRecordsTab
                  isDemoMode={isDemoMode}
                  key={detail.canonicalOUId}
                  detail={detail}
                  formatPrice={formatPrice}
                  openPoints={openPoints}
                  openLive={openLive}
                />
              </TabsContent>
            </ScrollArea>
          </Tabs>

          <div className="flex shrink-0 items-center gap-2 border-t border-border bg-card px-4 py-2.5">
            <Input
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              className="min-w-0 flex-1"
              placeholder={
                quickAsTodo ? '输入约定或待办，回车立即添加…' : '随手记一句关键信息，回车立即保存…'
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void handleQuickSubmit()
                }
              }}
            />
            <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 px-1 text-xs text-muted-foreground select-none">
              <Checkbox
                checked={quickAsTodo}
                onCheckedChange={(v) => setQuickAsTodo(Boolean(v))}
              />
              <span>记待办</span>
            </label>
            <Button
              disabled={submittingQuick || !quickInput.trim()}
              onClick={() => void handleQuickSubmit()}
            >
              {submittingQuick ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Send className="size-3.5" />
              )}
              记录
            </Button>
          </div>
        </div>
      ) : null}

      {detail ? (
        <FanMemoryBookletDialog
          open={bookletOpen}
          onOpenChange={setBookletOpen}
          streamerName={streamerName}
          detail={detail}
        />
      ) : null}
    </>
  )
}
