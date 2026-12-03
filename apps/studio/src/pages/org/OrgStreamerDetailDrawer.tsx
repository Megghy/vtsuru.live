import { useQuery } from '@tanstack/react-query'
import type { ResponseLiveInfoModel, ResponseOrgStreamerDetailModel } from '@vtsuru/api/generated'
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
  CardHeader,
  CardTitle,
  Empty,
  FormField,
  Popconfirm,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SimpleTooltip,
  Spin,
  StatusBadge,
  Textarea,
  toast,
  ZoomableImage,
} from '@vtsuru/ui'
import { Clock, Heart, MessageSquare, ShieldOff, Users, Wallet } from 'lucide-react'
import { useState } from 'react'

import { useAccountDemoMode } from '../../auth/useAccount'
import { orgGetStreamerDetail, orgRemoveStreamer, orgUpdateStreamer } from './api'
import {
  createDemoStreamerDetail,
  formatHHMM,
  formatMinutes,
  formatOrgDate,
  formatOrgDateTime,
  streamerStatusLabel,
  streamerStatusTone,
  withImageSize,
} from './types'

interface OrgStreamerDetailDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  orgId: number
  streamerUserId: number | null
  isOrgAdmin: boolean
  canViewRevenue: boolean
  onSaved: () => void
}

function getHeatmapClass(val: number, maxVal: number): string {
  if (!val || maxVal <= 0) return 'bg-muted'
  const ratio = Math.min(1, val / maxVal)
  if (ratio < 0.25) return 'bg-emerald-500/30'
  if (ratio < 0.5) return 'bg-emerald-500/55'
  if (ratio < 0.75) return 'bg-emerald-500/80'
  return 'bg-emerald-500'
}

export function OrgStreamerDetailDrawer({
  open,
  onOpenChange,
  orgId,
  streamerUserId,
  isOrgAdmin,
  canViewRevenue,
  onSaved,
}: OrgStreamerDetailDrawerProps) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
    >
      {open && streamerUserId ? (
        <OrgStreamerDetailBody
          key={`${orgId}:${streamerUserId}`}
          orgId={orgId}
          streamerUserId={streamerUserId}
          isOrgAdmin={isOrgAdmin}
          canViewRevenue={canViewRevenue}
          onSaved={onSaved}
        />
      ) : null}
    </Sheet>
  )
}

function OrgStreamerDetailBody({
  orgId,
  streamerUserId,
  isOrgAdmin,
  canViewRevenue,
  onSaved,
}: {
  orgId: number
  streamerUserId: number
  isOrgAdmin: boolean
  canViewRevenue: boolean
  onSaved: () => void
}) {
  const isDemoMode = useAccountDemoMode()
  const [days, setDays] = useState<number>(180)
  const [extraLives, setExtraLives] = useState<ResponseLiveInfoModel[]>([])
  const [page, setPage] = useState(1)
  const [loadingMore, setLoadingMore] = useState(false)
  const [noteOverride, setNoteOverride] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const pageSize = 20

  const detailQuery = useQuery<ResponseOrgStreamerDetailModel>({
    queryKey: ['org', orgId, 'streamer-detail', streamerUserId, days, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) {
        return createDemoStreamerDetail(streamerUserId, days)
      }
      return orgGetStreamerDetail(orgId, streamerUserId, {
        days,
        page: 1,
        pageSize,
      })
    },
    staleTime: 15_000,
  })

  const detail = detailQuery.data ?? null
  const allLives = detail ? [...detail.lives, ...extraLives] : []
  const hasMore = detail ? allLives.length < (detail.totalLives ?? 0) : false
  const editNote = noteOverride ?? detail?.note ?? ''

  const maxHeatmapValue = Math.max(1, ...(detail?.heatmap ?? []).map((h) => h.value || 0))

  const handleDaysChange = (nextDays: number) => {
    setDays(nextDays)
    setExtraLives([])
    setPage(1)
    setNoteOverride(null)
  }

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore || isDemoMode) return
    const nextPage = page + 1
    setLoadingMore(true)
    try {
      const nextData = await orgGetStreamerDetail(orgId, streamerUserId, {
        days,
        page: nextPage,
        pageSize,
      })
      setExtraLives((prev) => [...prev, ...(nextData.lives ?? [])])
      setPage(nextPage)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载更多失败')
    } finally {
      setLoadingMore(false)
    }
  }

  const handleSaveNote = async () => {
    if (!isOrgAdmin) return
    setSaving(true)
    try {
      if (!isDemoMode) {
        await orgUpdateStreamer(orgId, {
          targetStreamerUserId: streamerUserId,
          note: editNote,
        })
      }
      toast.success('备注已保存')
      await detailQuery.refetch()
      onSaved()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存备注失败')
    } finally {
      setSaving(false)
    }
  }

  const handleRemoveFromOrg = async () => {
    if (!isOrgAdmin) return
    setSaving(true)
    try {
      if (!isDemoMode) {
        await orgRemoveStreamer(orgId, {
          targetStreamerUserId: streamerUserId,
        })
      }
      toast.success('已解除该主播绑定')
      await detailQuery.refetch()
      onSaved()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '解除绑定失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SheetContent
      side="right"
      className="sm:max-w-lg w-full p-4 flex flex-col gap-3 overflow-hidden"
    >
      <SheetHeader className="pb-3 pr-8 border-b border-border/60 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar className="size-10 shrink-0">
            <AvatarImage src={withImageSize(detail?.streamer.faceUrl, '@80w')} />
            <AvatarFallback>{(detail?.streamer.name ?? '主').slice(0, 1)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 flex flex-col">
            <SheetTitle className="text-sm truncate text-foreground">
              {detail?.streamer.name || `ID: ${streamerUserId}`}
            </SheetTitle>
            <span className="text-xs text-muted-foreground font-mono">
              ID: {detail?.streamer.id || streamerUserId}
            </span>
          </div>

          {detail ? (
            <div className="flex items-center gap-1.5 shrink-0">
              <StatusBadge tone={streamerStatusTone(detail.status)}>
                {streamerStatusLabel(detail.status)}
              </StatusBadge>
              {detail.status === 1 && detail.allowPointManage === false ? (
                <Badge
                  variant="secondary"
                  size="xs"
                >
                  仅直播数据
                </Badge>
              ) : null}
            </div>
          ) : null}
        </div>
      </SheetHeader>

      <ScrollArea className="flex-1 min-h-0 pr-2">
        {detailQuery.isLoading && !detail ? (
          <div className="py-12 flex-center">
            <Spin />
          </div>
        ) : !detail ? (
          <div className="py-10">
            <Empty description="暂无主播数据" />
          </div>
        ) : (
          <div className="space-y-3.5 text-xs pb-2">
            <div className="flex-between gap-2">
              <span className="text-muted-foreground">统计周期</span>
              <Select
                value={String(days)}
                onValueChange={(v) => {
                  if (v) handleDaysChange(Number(v))
                }}
              >
                <SelectTrigger className="w-28">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">近 30 天</SelectItem>
                  <SelectItem value="90">近 90 天</SelectItem>
                  <SelectItem value="180">近 180 天</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {canViewRevenue ? (
                <Card>
                  <CardContent className="p-3 space-y-0.5">
                    <span className="text-[11px] text-muted-foreground block">
                      总收入（含航海）
                    </span>
                    <span className="text-base font-semibold font-mono tabular-nums text-primary">
                      ¥{detail.summary.totalIncomeWithGuard.toFixed(2)}
                    </span>
                    <span className="text-[11px] text-muted-foreground block font-mono tabular-nums">
                      付费人数: {detail.summary.uniquePayingUsers ?? 0}
                    </span>
                  </CardContent>
                </Card>
              ) : null}

              <Card>
                <CardContent className="p-3 space-y-0.5">
                  <span className="text-[11px] text-muted-foreground block">直播时长 / 场次</span>
                  <span className="text-base font-semibold font-mono tabular-nums text-foreground">
                    {formatMinutes(detail.summary.liveDurationMinutes)}
                  </span>
                  <span className="text-[11px] text-muted-foreground block font-mono tabular-nums">
                    共 {detail.summary.liveCount ?? 0} 场
                  </span>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-3 space-y-0.5">
                  <span className="text-[11px] text-muted-foreground block">互动人次 / 去重</span>
                  <span className="text-base font-semibold font-mono tabular-nums text-foreground">
                    {detail.summary.interactionCount}
                  </span>
                  <span className="text-[11px] text-muted-foreground block font-mono tabular-nums">
                    去重用户: {detail.summary.uniqueInteractionUsers ?? 0}
                  </span>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-3 space-y-0.5">
                  <span className="text-[11px] text-muted-foreground block">弹幕 / 点赞</span>
                  <span className="text-base font-semibold font-mono tabular-nums text-foreground">
                    {detail.summary.danmakuCount}
                  </span>
                  <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1 font-mono tabular-nums">
                    <Heart className="size-3" />
                    {detail.summary.likeCount ?? 0}
                  </span>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader className="p-3 border-b border-border/60 flex flex-row items-center justify-between gap-2 space-y-0">
                <CardTitle className="text-xs font-semibold">
                  直播时间热力图（近 {days} 天）
                </CardTitle>
                <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                  <span>少</span>
                  {[0, 0.2, 0.45, 0.7, 1].map((r) => (
                    <span
                      key={r}
                      className={`size-2.5 rounded-xs inline-block ${getHeatmapClass(r * maxHeatmapValue, maxHeatmapValue)}`}
                    />
                  ))}
                  <span>多</span>
                </div>
              </CardHeader>
              <CardContent className="p-3">
                {!detail.heatmap?.length ? (
                  <Empty
                    description="暂无热力图数据"
                    className="py-4"
                  />
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {detail.heatmap.map((item) => (
                      <SimpleTooltip
                        key={item.date}
                        content={`${formatOrgDate(item.date)}: ${formatMinutes(item.value)}`}
                      >
                        <span
                          className={`size-3 rounded-xs transition-colors inline-block ${getHeatmapClass(item.value, maxHeatmapValue)}`}
                        />
                      </SimpleTooltip>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {isOrgAdmin ? (
              <Card>
                <CardHeader className="p-3 border-b border-border/60">
                  <CardTitle className="text-xs font-semibold">主播管理</CardTitle>
                </CardHeader>
                <CardContent className="p-3 space-y-3">
                  {detail.status !== 1 ? (
                    <Alert>
                      <AlertDescription>
                        当前主播状态为「{streamerStatusLabel(detail.status)}
                        」。为保障主播隐私与自主权，如需重新建立授权，请在主播管理页重新发送邀请并由主播本人同意。
                      </AlertDescription>
                    </Alert>
                  ) : null}

                  <FormField
                    label="内部备注"
                    description="仅组织管理员可见，最多 200 字"
                  >
                    <Textarea
                      value={editNote}
                      onChange={(e) => setNoteOverride(e.target.value)}
                      rows={2}
                      maxLength={200}
                      placeholder="记录分组、档期或沟通备注..."
                      className="resize-none"
                    />
                  </FormField>

                  <div className="flex-between gap-2 flex-wrap">
                    <Button
                      variant="brand"
                      disabled={saving}
                      onClick={() => void handleSaveNote()}
                    >
                      {saving ? '保存中...' : '保存备注'}
                    </Button>

                    {detail.status === 1 ? (
                      <Popconfirm
                        title="确认解除该主播绑定吗？"
                        description="解除后将立即停止读取其直播与积分数据。"
                        confirmText="确认解除"
                        destructive
                        onConfirm={handleRemoveFromOrg}
                      >
                        <Button
                          variant="outline"
                          disabled={saving}
                          className="text-destructive border-destructive/30 hover:bg-destructive/10"
                        >
                          <ShieldOff className="size-3.5" />
                          解除绑定
                        </Button>
                      </Popconfirm>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            ) : null}

            <Card>
              <CardHeader className="p-3 border-b border-border/60 flex flex-row items-center justify-between gap-2 space-y-0">
                <CardTitle className="text-xs font-semibold">直播记录</CardTitle>
                <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
                  {allLives.length}
                  {typeof detail.totalLives === 'number' ? ` / ${detail.totalLives}` : ''} 场
                </span>
              </CardHeader>
              <CardContent className="p-3">
                {allLives.length === 0 ? (
                  <Empty
                    description="暂无直播记录"
                    className="py-6"
                  />
                ) : (
                  <div className="divide-y divide-border/60">
                    {allLives.map((live) => (
                      <div
                        key={live.liveId}
                        className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-2.5"
                      >
                        {live.coverUrl ? (
                          <ZoomableImage
                            src={withImageSize(live.coverUrl, '@160w')}
                            alt={live.title}
                            className="w-24 h-14 rounded border border-border/60 shrink-0"
                          />
                        ) : (
                          <div className="w-24 h-14 rounded border border-border/60 bg-muted/40 flex-center shrink-0 text-muted-foreground">
                            <Clock className="size-4 opacity-50" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <strong className="font-medium text-foreground text-xs block truncate">
                            {live.title}
                          </strong>
                          <div className="flex items-center gap-1 text-[11px] text-muted-foreground font-mono tabular-nums">
                            <Clock className="size-3 shrink-0" />
                            <span>{formatOrgDateTime(live.startAt)}</span>
                            {live.stopAt ? (
                              <span>- {formatHHMM(live.stopAt)}</span>
                            ) : !live.isFinish ? (
                              <span className="text-emerald-500">· 直播中</span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-muted-foreground font-mono tabular-nums flex-wrap">
                            {canViewRevenue ? (
                              <span className="inline-flex items-center gap-1">
                                <Wallet className="size-3" />¥{live.totalIncomeWithGuard.toFixed(0)}
                              </span>
                            ) : null}
                            <span className="inline-flex items-center gap-1">
                              <Users className="size-3" />
                              {live.interactionCount}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MessageSquare className="size-3" />
                              {live.danmakusCount}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}

                    {hasMore ? (
                      <div className="pt-3 flex-center">
                        <Button
                          variant="outline"
                          disabled={loadingMore}
                          onClick={() => void handleLoadMore()}
                        >
                          {loadingMore ? '加载中...' : '加载更多'}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </ScrollArea>
    </SheetContent>
  )
}
