import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from '@tanstack/react-router'
import { getDefaultAuthSession, unwrapOk } from '@vtsuru/api'
import {
  DuplicateVideoPolicy,
  type RequestAddVideo,
  type ResponseResolveVideo,
} from '@vtsuru/api/generated'
import {
  getApiVideoCollectGet,
  getApiVideoCollectMySubmissions,
  postApiVideoCollectAdd,
  postApiVideoCollectResolveVideo,
  postApiVideoCollectWithdraw,
} from '@vtsuru/api/generated/video-collect'
import {
  getVideoCollectLifecycleLabel,
  getVideoCollectLifecycleState,
  getVideoCollectLifecycleTone,
} from '@vtsuru/shared'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  CaptchaWidget,
  Card,
  CardContent,
  FormField,
  Input,
  NumberField,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Spin,
  StatusBadge,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { AlertCircle, CheckCircle2, Clock, ExternalLink, User, Video } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'

import { withAsParam } from '../../auth/account'
import { buildBiliAuthHeaders } from '../../auth/biliAuth'
import { useStudioIsDark } from '../../auth/theme'
import { useAccount } from '../../auth/useAccount'
import { PublicSiteHeader } from '../../layout/PublicSiteHeader'
import {
  demoAddVideo,
  demoGetMySubmissions,
  demoResolveVideo,
  demoWithdrawSubmission,
  getDemoDetail,
  isDemoTableId,
} from '../manage/video-collect/demoStore'
import { MySubmissionsCard } from '../manage/video-collect/MySubmissionsCard'
import {
  buildBiliVideoUrl,
  formatDateTime,
  formatDurationLimitText,
  formatVideoDuration,
  isValidBiliVideoInput,
  normalizeBiliCoverUrl,
  normalizeTimestamp,
  replacePageInVideoInput,
} from '../manage/video-collect/utils'

export default function VideoCollectPublicPage() {
  const params = useParams({ strict: false }) as { id?: string }
  const id = params.id ?? ''
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { biliAuth, isDemoMode } = useAccount()
  const isDark = useStudioIsDark()

  const useDemoData = isDemoMode || isDemoTableId(id)
  const hasStationToken = !useDemoData && Boolean(getDefaultAuthSession().token)
  const isBiliAuthed = Boolean(biliAuth?.isAuthed && biliAuth.uid)

  const [nowMs, setNowMs] = useState(() => Date.now())
  const [demoRevision, setDemoRevision] = useState(0)

  const [videoInput, setVideoInput] = useState('')
  const [selectedPage, setSelectedPage] = useState(1)
  const [guestName, setGuestName] = useState('')
  const [guestUid, setGuestUid] = useState<number | null>(null)
  const [description, setDescription] = useState('')

  const senderName = isBiliAuthed ? (biliAuth?.name ?? '') : guestName
  const senderUid = isBiliAuthed ? (biliAuth?.uid ?? null) : guestUid

  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const [previewLoading, setPreviewLoading] = useState(false)
  const [videoPreview, setVideoPreview] = useState<ResponseResolveVideo | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [withdrawingBvid, setWithdrawingBvid] = useState<string | null>(null)
  const previewAbortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const detailQuery = useQuery({
    queryKey: ['video-collect', 'public', id],
    queryFn: async ({ signal }) =>
      unwrapOk(await getApiVideoCollectGet({ id }, withAsParam({ signal }))),
    enabled: !useDemoData && Boolean(id),
    staleTime: 15_000,
    retry: false,
  })

  const table = useMemo(
    () =>
      useDemoData
        ? (void demoRevision, getDemoDetail(id)?.table ?? null)
        : (detailQuery.data?.table ?? null),
    [useDemoData, demoRevision, id, detailQuery.data],
  )
  const isPageLoading = !useDemoData && detailQuery.isPending

  const mySubmissionsQuery = useQuery({
    queryKey: ['video-collect', 'my-submissions', table?.id ?? '', biliAuth?.uid ?? 0],
    queryFn: async ({ signal }) =>
      unwrapOk(
        await getApiVideoCollectMySubmissions(
          { id: table?.id ?? '' },
          { headers: buildBiliAuthHeaders(hasStationToken), signal },
        ),
      ) ?? [],
    enabled: !useDemoData && Boolean(table?.id) && isBiliAuthed,
    staleTime: 10_000,
    retry: false,
  })

  const mySubmissions = useMemo(
    () =>
      useDemoData
        ? (void demoRevision, demoGetMySubmissions(id, biliAuth?.uid))
        : (mySubmissionsQuery.data ?? []),
    [useDemoData, demoRevision, id, biliAuth?.uid, mySubmissionsQuery.data],
  )

  const lifecycle = table ? getVideoCollectLifecycleState(table, nowMs) : 'finished'
  const isClosed = !table || lifecycle === 'finished'
  const isNotStarted = lifecycle === 'upcoming'
  const isFull = lifecycle === 'full'
  const statusLabel = getVideoCollectLifecycleLabel(lifecycle)
  const statusTone = getVideoCollectLifecycleTone(lifecycle)
  const requiresIdentityForGuest = Boolean(table && table.maxVideoPerUser > 0)

  const countdownLabel = useMemo(() => {
    if (!table || isClosed || isFull) return ''
    const target = normalizeTimestamp(isNotStarted ? table.startAt : table.endAt)
    const totalSeconds = Math.max(0, Math.ceil((target - nowMs) / 1000))
    const days = Math.floor(totalSeconds / 86400)
    const hours = Math.floor((totalSeconds % 86400) / 3600)
    const prefix = isNotStarted ? '距开始' : '距截止'
    if (days > 0) {
      return `${prefix}还有 ${days} 天${hours ? ` ${hours} 小时` : ''}`
    }
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60
    return `${prefix}还有 ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }, [table, isClosed, isFull, isNotStarted, nowMs])

  const capacityPercentage = table?.maxVideoCount
    ? Math.min(100, Math.round((table.videoCount / table.maxVideoCount) * 100))
    : 0

  const submissionRequirements = useMemo(() => {
    if (!table) return []
    const reqs: string[] = []
    const minSec = table.minVideoDuration || 0
    const maxSec = table.maxVideoDuration || 0
    if (minSec > 0 && maxSec > 0) {
      reqs.push(`视频时长 ${formatDurationLimitText(minSec)} – ${formatDurationLimitText(maxSec)}`)
    } else if (minSec > 0) {
      reqs.push(`视频时长不少于 ${formatDurationLimitText(minSec)}`)
    } else if (maxSec > 0) {
      reqs.push(`视频时长不超过 ${formatDurationLimitText(maxSec)}`)
    }
    if (table.maxVideoPerUser) reqs.push(`每人最多投稿 ${table.maxVideoPerUser} 个视频`)
    if (table.requireDescription) reqs.push('需要填写推荐理由')
    reqs.push(
      table.duplicatePolicy === DuplicateVideoPolicy.Reject
        ? '同一视频请勿重复投稿'
        : '重复推荐将合并记录',
    )
    if (table.allowedPartitions?.length) {
      reqs.push(`仅接受 ${table.allowedPartitions.join('、')} 分区`)
    }
    return reqs
  }, [table])

  const resolvePreview = useCallback(
    async (raw: string, tableId?: string) => {
      previewAbortRef.current?.abort()
      previewAbortRef.current = null
      const trimmed = raw.trim()
      if (!trimmed || !isValidBiliVideoInput(trimmed)) {
        setVideoPreview(null)
        setPreviewError(null)
        setPreviewLoading(false)
        return
      }
      const controller = new AbortController()
      previewAbortRef.current = controller
      setPreviewLoading(true)
      setPreviewError(null)
      try {
        const result = useDemoData
          ? demoResolveVideo(trimmed, tableId)
          : unwrapOk(
              await postApiVideoCollectResolveVideo(
                { video: trimmed, tableId },
                { headers: buildBiliAuthHeaders(hasStationToken), signal: controller.signal },
              ),
            )
        if (controller.signal.aborted) return
        setVideoPreview(result)
        setSelectedPage(Math.max(1, result.page || 1))
      } catch (err) {
        if (controller.signal.aborted) return
        setVideoPreview(null)
        setPreviewError(err instanceof Error ? err.message : '无法解析视频信息')
      } finally {
        if (!controller.signal.aborted) setPreviewLoading(false)
      }
    },
    [hasStationToken, useDemoData],
  )

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void resolvePreview(videoInput, table?.id)
    }, 450)
    return () => window.clearTimeout(timer)
  }, [videoInput, table?.id, resolvePreview])

  useEffect(() => {
    return () => previewAbortRef.current?.abort()
  }, [])

  const handlePageSelect = (nextPage: number) => {
    setSelectedPage(nextPage)
    setVideoInput((prev) => replacePageInVideoInput(prev, nextPage))
  }

  const refreshData = async () => {
    if (useDemoData) {
      setDemoRevision((v) => v + 1)
      return
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['video-collect', 'public', id] }),
      queryClient.invalidateQueries({ queryKey: ['video-collect', 'my-submissions'] }),
    ])
  }

  const handleWithdraw = async (bvid?: string) => {
    if (!bvid || !table) return
    setWithdrawingBvid(bvid)
    try {
      if (useDemoData) {
        demoWithdrawSubmission(table.id, bvid, biliAuth?.uid)
      } else {
        unwrapOk(
          await postApiVideoCollectWithdraw(
            { id: table.id, bvid },
            { headers: buildBiliAuthHeaders(hasStationToken) },
          ),
        )
      }
      toast.success('已撤回该推荐')
      await refreshData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '撤回失败')
    } finally {
      setWithdrawingBvid(null)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!table) return
    const rawVideo = videoInput.trim()
    if (!isValidBiliVideoInput(rawVideo)) {
      toast.error('请输入有效的哔哩哔哩视频链接、BV 号、AV 号或 b23.tv 短链')
      return
    }
    if (videoPreview && !videoPreview.eligible && videoPreview.ruleError) {
      toast.error(videoPreview.ruleError)
      return
    }
    if (
      !isBiliAuthed &&
      requiresIdentityForGuest &&
      !senderName.trim() &&
      !(senderUid && senderUid > 0)
    ) {
      toast.error('此征集限制每人投稿数量，请至少填写推荐人昵称或 B 站 UID')
      return
    }
    if (!isBiliAuthed && senderUid != null && senderUid <= 0) {
      toast.error('B 站 UID 必须为正整数')
      return
    }
    if (table.requireDescription && !description.trim()) {
      toast.error('请填写推荐理由')
      return
    }
    if (!captchaToken) {
      toast.warning('请完成人机验证')
      return
    }

    const finalVideoStr =
      selectedPage > 1 ? replacePageInVideoInput(rawVideo, selectedPage) : rawVideo

    const payload: RequestAddVideo = {
      id: table.id,
      video: finalVideoStr,
      name: senderName.trim() || undefined,
      uId: senderUid ?? undefined,
      description: description.trim() || undefined,
    }

    setIsSubmitting(true)
    try {
      if (useDemoData) {
        demoAddVideo(payload)
      } else {
        unwrapOk(
          await postApiVideoCollectAdd(payload, {
            headers: { ...buildBiliAuthHeaders(hasStationToken), Turnstile: captchaToken },
          }),
        )
      }
      setSubmitted(true)
      setVideoInput('')
      setDescription('')
      setVideoPreview(null)
      setPreviewError(null)
      setSelectedPage(1)
      toast.success('推荐已提交')
      await refreshData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '推荐失败')
    } finally {
      setIsSubmitting(false)
      setCaptchaToken('')
      setCaptchaResetSignal((v) => v + 1)
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />

      <main className="flex-1 grid py-8 px-4 place-items-center">
        {isPageLoading && !table ? (
          <div className="w-[min(100%,1040px)] grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-10 w-3/4" />
              <Skeleton className="h-28 w-full rounded-xl" />
            </div>
            <Skeleton className="h-96 w-full rounded-xl" />
          </div>
        ) : !table ? (
          <div className="text-center py-20 space-y-3">
            <h2 className="text-2xl font-bold">视频征集不存在</h2>
            <p className="text-sm text-muted-foreground">链接可能有误，或该征集已被删除。</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => void navigate({ to: '/' })}
            >
              返回首页
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] gap-6 md:gap-12 items-start w-[min(100%,1040px)] min-w-0">
            <section className="min-w-0 space-y-5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <User className="size-3.5" />
                  <span>{table.owner.name} 的视频征集</span>
                </div>
                <div className="flex items-center flex-wrap gap-2.5 mt-2">
                  <h1 className="text-2xl font-bold tracking-tight min-w-0 break-words">
                    {table.name}
                  </h1>
                  <StatusBadge tone={statusTone}>{statusLabel}</StatusBadge>
                </div>
                <p className="text-sm text-muted-foreground mt-2.5 leading-relaxed break-words">
                  {table.description || '未填写征集说明'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl border border-border bg-card text-xs">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Clock className="size-3.5 shrink-0" />
                    <span>开放时间</span>
                  </div>
                  <div className="font-medium font-mono tabular-nums text-foreground">
                    {formatDateTime(table.startAt)}
                  </div>
                  {isNotStarted && countdownLabel ? (
                    <div className="text-[11px] text-primary">{countdownLabel}</div>
                  ) : null}
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Clock className="size-3.5 shrink-0" />
                    <span>截止时间</span>
                  </div>
                  <div className="font-medium font-mono tabular-nums text-foreground">
                    {formatDateTime(table.endAt)}
                  </div>
                  {!isNotStarted && countdownLabel ? (
                    <div className="text-[11px] text-primary">{countdownLabel}</div>
                  ) : null}
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Video className="size-3.5 shrink-0" />
                    <span>已收集</span>
                  </div>
                  <div className="font-medium font-mono tabular-nums text-foreground">
                    {table.videoCount} / {table.maxVideoCount}
                  </div>
                </div>
              </div>

              <Progress value={capacityPercentage} />

              {isBiliAuthed ? (
                <MySubmissionsCard
                  submissions={mySubmissions}
                  isLoading={!useDemoData && mySubmissionsQuery.isPending}
                  withdrawingBvid={withdrawingBvid}
                  onWithdraw={handleWithdraw}
                  onOpenAllSubmissions={() => void navigate({ to: '/manage/user/video-collect' })}
                  onOpenStage={() =>
                    void navigate({
                      to: '/video-collect/list/$id',
                      params: { id: table.shortId },
                    })
                  }
                />
              ) : null}
            </section>

            <Card className="min-w-0 w-full">
              <CardContent className="p-4 sm:p-6">
                {submitted ? (
                  <div className="py-8 flex flex-col items-center text-center gap-3">
                    <div className="size-12 rounded-full bg-emerald-500/10 text-emerald-500 flex-center">
                      <CheckCircle2 className="size-7" />
                    </div>
                    <h3 className="text-lg font-semibold">推荐成功</h3>
                    <p className="text-xs text-muted-foreground">
                      你的视频推荐已提交，等待主播审核后展示。
                    </p>
                    <div className="flex items-center gap-2 mt-2">
                      <Button
                        type="button"
                        onClick={() => setSubmitted(false)}
                      >
                        再推荐一个
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          void navigate({
                            to: '/video-collect/list/$id',
                            params: { id: table.shortId },
                          })
                        }
                      >
                        查看展示页
                      </Button>
                    </div>
                  </div>
                ) : isClosed ? (
                  <div className="py-8 flex flex-col items-center text-center gap-3">
                    <h3 className="text-base font-semibold">征集已结束</h3>
                    <p className="text-xs text-muted-foreground">当前不再接收新的视频推荐。</p>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        void navigate({
                          to: '/video-collect/list/$id',
                          params: { id: table.shortId },
                        })
                      }
                    >
                      查看征集结果
                    </Button>
                  </div>
                ) : isNotStarted ? (
                  <div className="py-8 flex flex-col items-center text-center gap-2">
                    <h3 className="text-base font-semibold">征集尚未开始</h3>
                    <p className="text-xs text-muted-foreground">
                      开放时间：{formatDateTime(table.startAt)}
                    </p>
                  </div>
                ) : isFull ? (
                  <div className="py-8 flex flex-col items-center text-center gap-3">
                    <h3 className="text-base font-semibold">投稿名额已满</h3>
                    <p className="text-xs text-muted-foreground">当前暂时无法提交新的视频。</p>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        void navigate({
                          to: '/video-collect/list/$id',
                          params: { id: table.shortId },
                        })
                      }
                    >
                      查看征集结果
                    </Button>
                  </div>
                ) : !table.allowUnregisteredUser && !isBiliAuthed ? (
                  <div className="py-8 flex flex-col items-center text-center gap-3">
                    <h3 className="text-base font-semibold">需要绑定 B 站账号</h3>
                    <p className="text-xs text-muted-foreground">
                      完成身份绑定后即可参与本次视频征集，认证完将自动返回此页。
                    </p>
                    <Button
                      type="button"
                      variant="brand"
                      onClick={() => {
                        const currentPath =
                          typeof window !== 'undefined'
                            ? `${window.location.pathname}${window.location.search}`
                            : `/video-collect/${id}`
                        void navigate({
                          to: '/bili-auth',
                          search: { redirect: currentPath },
                        })
                      }}
                    >
                      前往绑定
                    </Button>
                  </div>
                ) : (
                  <form
                    className="space-y-4"
                    onSubmit={(e) => void handleSubmit(e)}
                  >
                    <div className="flex items-start gap-2.5 pb-2 border-b border-border/60">
                      <CheckCircle2 className="size-5 text-primary shrink-0 mt-0.5" />
                      <div>
                        <h2 className="text-sm font-semibold">推荐视频</h2>
                        <p className="text-xs text-muted-foreground">
                          {!isBiliAuthed && table.allowUnregisteredUser
                            ? '无需登录也可投稿，支持完整链接、BV/AV 号与 b23.tv 短链'
                            : '支持 B 站完整链接、BV/AV 号与 b23.tv 短链'}
                        </p>
                      </div>
                    </div>

                    <ul
                      className="text-xs space-y-1 text-muted-foreground list-disc list-inside p-2.5 rounded bg-muted/40"
                      aria-label="投稿要求"
                    >
                      {submissionRequirements.map((req) => (
                        <li key={req}>{req}</li>
                      ))}
                    </ul>

                    <FormField
                      label="视频链接 / BV 号 / 短链"
                      description="支持粘贴分 P 链接（?p=N）或 b23.tv 短链"
                      required
                    >
                      <Input
                        value={videoInput}
                        onChange={(e) => setVideoInput(e.target.value)}
                        placeholder="https://www.bilibili.com/video/BV... 或 b23.tv/..."
                      />
                    </FormField>

                    {previewLoading ? (
                      <div className="flex items-center gap-2 p-2.5 rounded-lg border border-border bg-muted/30 text-xs text-muted-foreground">
                        <Spin />
                        <span>正在解析视频信息并校验规则...</span>
                      </div>
                    ) : previewError ? (
                      <Alert variant="destructive">
                        <AlertCircle className="size-4" />
                        <AlertTitle>解析失败</AlertTitle>
                        <AlertDescription>{previewError}</AlertDescription>
                      </Alert>
                    ) : videoPreview ? (
                      <div
                        className={`p-2.5 rounded-lg border bg-muted/20 space-y-2 ${
                          videoPreview.eligible ? 'border-emerald-500/40' : 'border-destructive/50'
                        }`}
                      >
                        <div className="flex gap-2.5 items-start">
                          {videoPreview.video.cover ? (
                            <img
                              src={normalizeBiliCoverUrl(videoPreview.video.cover)}
                              alt={videoPreview.video.title}
                              referrerPolicy="no-referrer"
                              className="w-24 aspect-video rounded object-cover shrink-0 bg-muted"
                            />
                          ) : (
                            <div className="w-24 aspect-video rounded bg-muted flex-center shrink-0 text-muted-foreground">
                              <Video className="size-5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1 space-y-1 text-xs">
                            <a
                              href={buildBiliVideoUrl(videoPreview.video.id, selectedPage)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-foreground hover:text-primary line-clamp-2 inline-flex items-start gap-1"
                            >
                              <span className="min-w-0">{videoPreview.video.title}</span>
                              <ExternalLink className="size-3 shrink-0 mt-0.5 opacity-60" />
                            </a>
                            <div className="flex items-center flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                              <span>UP: {videoPreview.video.ownerName}</span>
                              <span className="font-mono tabular-nums">
                                {formatVideoDuration(videoPreview.video.length)}
                              </span>
                              {videoPreview.video.partitionName ? (
                                <Badge
                                  variant="outline"
                                  size="xs"
                                >
                                  {videoPreview.video.partitionName}
                                </Badge>
                              ) : null}
                              {videoPreview.pageCount > 1 ? (
                                <Badge
                                  variant="secondary"
                                  size="xs"
                                >
                                  P{selectedPage} / {videoPreview.pageCount}
                                </Badge>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        {videoPreview.pageCount > 1 ? (
                          <FormField label="推荐分 P">
                            <Select
                              value={String(selectedPage)}
                              onValueChange={(val) => {
                                if (val) handlePageSelect(Number(val))
                              }}
                            >
                              <SelectTrigger className="w-full">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {Array.from(
                                  { length: Math.min(videoPreview.pageCount, 100) },
                                  (_, i) => i + 1,
                                ).map((p) => (
                                  <SelectItem
                                    key={p}
                                    value={String(p)}
                                  >
                                    第 {p} P
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </FormField>
                        ) : null}

                        {!videoPreview.eligible && videoPreview.ruleError ? (
                          <Alert variant="destructive">
                            <AlertCircle className="size-4" />
                            <AlertDescription>{videoPreview.ruleError}</AlertDescription>
                          </Alert>
                        ) : videoPreview.alreadyExists ? (
                          <div className="text-[11px] text-muted-foreground bg-muted/60 px-2 py-1 rounded">
                            已有其他观众推荐过该视频，提交后将合并记录你的推荐理由。
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {isBiliAuthed ? (
                      <div className="flex items-center gap-1.5 text-xs text-primary font-medium p-2 rounded bg-primary/5 border border-primary/20">
                        <CheckCircle2 className="size-4 shrink-0" />
                        <span className="truncate">
                          以 {senderName}（UID {senderUid}）推荐
                        </span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <FormField
                          label={
                            requiresIdentityForGuest ? '推荐人（与 UID 至少填一项）' : '推荐人'
                          }
                          className="min-w-0"
                        >
                          <Input
                            value={guestName}
                            onChange={(e) => setGuestName(e.target.value)}
                            placeholder={requiresIdentityForGuest ? '请填写昵称' : '选填'}
                            maxLength={50}
                          />
                        </FormField>
                        <FormField
                          label="哔哩哔哩 UID"
                          className="min-w-0"
                        >
                          <NumberField
                            value={guestUid}
                            onValueChange={setGuestUid}
                            placeholder={requiresIdentityForGuest ? '或填写 UID' : '选填'}
                            min={1}
                            showButtons={false}
                          />
                        </FormField>
                      </div>
                    )}

                    <FormField
                      label={table.requireDescription ? '推荐理由' : '推荐理由（选填）'}
                      required={table.requireDescription}
                      extra={`${description.length}/200`}
                    >
                      <Textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder={
                          table.requireDescription
                            ? '请说明推荐这个视频的原因'
                            : '可补充推荐原因或看点'
                        }
                        maxLength={200}
                        rows={3}
                      />
                    </FormField>

                    <div className="flex justify-center py-1 overflow-x-auto max-w-full">
                      <CaptchaWidget
                        token={captchaToken}
                        onTokenChange={setCaptchaToken}
                        isDemoFallback={useDemoData}
                        isDark={isDark}
                        action="video_collect_add"
                        resetSignal={captchaResetSignal}
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="brand"
                      className="w-full"
                      disabled={
                        isSubmitting ||
                        !captchaToken ||
                        Boolean(videoPreview && !videoPreview.eligible)
                      }
                    >
                      {isSubmitting ? <Spin /> : null}
                      {isSubmitting ? '提交中...' : '提交推荐'}
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  )
}
