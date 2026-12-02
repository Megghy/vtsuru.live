import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  AlertDescription,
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
  Popconfirm,
  Progress,
  Spin,
  StatMetric,
  SurfaceCard,
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  Search,
  Send,
  Trash2,
  Video,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import {
  resolveVideoCollectPreview,
  submitVideoCollectEntry,
  withdrawVideoSubmission,
} from '../api/public-mutations'
import { fetchMyVideoSubmissions, fetchPublicVideoCollects } from '../api/public-queries'
import type {
  PublicVideoCollectItem,
  PublicVideoPreview,
  PublicVideoSubmission,
} from '../api/types'
import { CaptchaWidget } from '../components/CaptchaWidget'
import { usePublicPage } from '../context/public-page-context'
import { useViewerAuth } from '../context/viewer-auth'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatDate(ts: number): string {
  const date = new Date(ts < 1e12 ? ts * 1000 : ts)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec} 秒`
  const min = Math.floor(sec / 60)
  const rem = sec % 60
  return rem > 0 ? `${min} 分 ${rem} 秒` : `${min} 分钟`
}

function getSubmissionStatusMeta(status: number): {
  label: string
  variant: 'default' | 'secondary' | 'destructive'
} {
  if (status === 1) return { label: '已收录', variant: 'default' }
  if (status === 2) return { label: '未通过', variant: 'destructive' }
  return { label: '待审核', variant: 'secondary' }
}

function VideoCollectPage() {
  const queryClient = useQueryClient()
  const { userInfo, isDemoFallback } = usePublicPage()
  const { isAuthed, viewer, openAuthDialog } = useViewerAuth()

  const query = useQuery({
    queryKey: ['public-page', 'video-collects', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicVideoCollects(userInfo.id, isDemoFallback, signal),
  })

  const items = query.data ?? []
  const primaryTableId = items[0]?.id ?? ''

  const submissionsQuery = useQuery({
    queryKey: ['public-page', 'video-submissions', primaryTableId, isAuthed, isDemoFallback],
    queryFn: ({ signal }) => fetchMyVideoSubmissions(primaryTableId, isDemoFallback, signal),
    enabled: Boolean(primaryTableId) && (isAuthed || isDemoFallback),
  })

  const [submitTarget, setSubmitTarget] = useState<PublicVideoCollectItem | null>(null)
  const [videoInput, setVideoInput] = useState('')
  const [preview, setPreview] = useState<PublicVideoPreview | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [recommenderName, setRecommenderName] = useState('')
  const [recommenderUid, setRecommenderUid] = useState('')
  const [description, setDescription] = useState('')
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaRefreshSeed, setCaptchaRefreshSeed] = useState(0)

  const trimmedVideo = videoInput.trim()

  useEffect(() => {
    if (!submitTarget || !trimmedVideo) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setPreviewLoading(true)
      setPreviewError(null)
      void resolveVideoCollectPreview({
        video: trimmedVideo,
        tableId: submitTarget.id,
        isDemo: isDemoFallback,
        signal: controller.signal,
      })
        .then((res) => {
          if (!controller.signal.aborted) {
            setPreview(res)
            setPreviewLoading(false)
          }
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setPreview(null)
            setPreviewError(err instanceof Error ? err.message : '解析视频信息失败')
            setPreviewLoading(false)
          }
        })
    }, 450)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [submitTarget, trimmedVideo, isDemoFallback])

  const openSubmitDialog = (campaign: PublicVideoCollectItem) => {
    if (!campaign.allowUnregisteredUser && !isAuthed && !isDemoFallback) {
      toast.info('该征集活动需要登录后投稿')
      openAuthDialog()
      return
    }
    setSubmitTarget(campaign)
    setVideoInput('')
    setPreview(null)
    setPreviewLoading(false)
    setPreviewError(null)
    setRecommenderName(viewer?.name ?? '')
    setRecommenderUid(viewer?.userId ? String(viewer.userId) : '')
    setDescription('')
    setCaptchaToken('')
  }

  const handleManualResolve = async () => {
    if (!submitTarget || !trimmedVideo) {
      toast.warning('请先输入 B站视频链接或 BV 号')
      return
    }
    setPreviewLoading(true)
    setPreviewError(null)
    try {
      const res = await resolveVideoCollectPreview({
        video: trimmedVideo,
        tableId: submitTarget.id,
        isDemo: isDemoFallback,
      })
      setPreview(res)
    } catch (err) {
      setPreview(null)
      setPreviewError(err instanceof Error ? err.message : '解析视频信息失败')
    } finally {
      setPreviewLoading(false)
    }
  }

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!submitTarget) return
      const parsedUid = recommenderUid.trim() ? Number(recommenderUid.trim()) : undefined
      await submitVideoCollectEntry({
        tableId: submitTarget.id,
        video: preview?.bvid || trimmedVideo,
        name: recommenderName.trim() || undefined,
        uId: Number.isFinite(parsedUid) ? parsedUid : undefined,
        description: description.trim() || undefined,
        captchaToken: captchaToken || undefined,
        isDemo: isDemoFallback,
      })
    },
    onSuccess: () => {
      toast.success('投稿已提交')
      if (isDemoFallback && submitTarget) {
        const entry: PublicVideoSubmission = {
          bvid: preview?.bvid || trimmedVideo,
          title: preview?.title || `投稿作品 (${trimmedVideo})`,
          cover: preview?.cover,
          status: 0,
          createAt: Date.now(),
          description: description.trim() || null,
        }
        queryClient.setQueryData<PublicVideoSubmission[]>(
          ['public-page', 'video-submissions', primaryTableId, isAuthed, isDemoFallback],
          (prev) => [entry, ...(prev ?? [])],
        )
        queryClient.setQueryData<PublicVideoCollectItem[]>(
          ['public-page', 'video-collects', userInfo.id, isDemoFallback],
          (prev) =>
            (prev ?? []).map((item) =>
              item.id === submitTarget.id ? { ...item, videoCount: item.videoCount + 1 } : item,
            ),
        )
      } else {
        void queryClient.invalidateQueries({
          queryKey: ['public-page', 'video-collects', userInfo.id],
        })
        void queryClient.invalidateQueries({
          queryKey: ['public-page', 'video-submissions'],
        })
      }
      setSubmitTarget(null)
      setCaptchaRefreshSeed((s) => s + 1)
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '视频投稿失败')
      setCaptchaToken('')
      setCaptchaRefreshSeed((s) => s + 1)
    },
  })

  const withdrawMutation = useMutation({
    mutationFn: (bvid: string) =>
      withdrawVideoSubmission({
        tableId: primaryTableId,
        bvid,
        isDemo: isDemoFallback,
      }),
    onSuccess: (_, bvid) => {
      toast.success('已撤回投稿')
      if (isDemoFallback) {
        queryClient.setQueryData<PublicVideoSubmission[]>(
          ['public-page', 'video-submissions', primaryTableId, isAuthed, isDemoFallback],
          (prev) => (prev ?? []).filter((s) => s.bvid !== bvid),
        )
      } else {
        void queryClient.invalidateQueries({
          queryKey: ['public-page', 'video-submissions'],
        })
        void queryClient.invalidateQueries({
          queryKey: ['public-page', 'video-collects', userInfo.id],
        })
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '撤回投稿失败')
    },
  })

  const submissions = submissionsQuery.data ?? []
  const canSubmit =
    Boolean(submitTarget) &&
    Boolean(trimmedVideo) &&
    (!submitTarget?.requireDescription || Boolean(description.trim())) &&
    Boolean(captchaToken) &&
    (preview ? preview.eligible && !preview.alreadyExists : true) &&
    !submitMutation.isPending

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
            <Video className="size-5 text-primary" />
            <span>视频征集</span>
          </h1>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            查看当前正在进行的二创、切片或活动投稿征集及作品要求，可直接在线提交 BV 号投稿。
          </p>
        </div>
        {!isAuthed && !isDemoFallback && (
          <Button
            variant="outline"
            size="sm"
            onClick={openAuthDialog}
          >
            登录查看我的投稿
          </Button>
        )}
      </div>

      {query.isLoading ? (
        <div className="flex-center py-12">
          <Spin label="加载视频征集活动..." />
        </div>
      ) : items.length === 0 ? (
        <Empty
          icon={<Video className="size-5" />}
          title="暂无进行中的视频征集"
          description="主播目前没有开启公开视频征集活动。"
        />
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((item) => {
            const pct =
              item.maxVideoCount > 0
                ? Math.min(100, Math.round((item.videoCount / item.maxVideoCount) * 100))
                : 0
            return (
              <SurfaceCard
                key={item.id}
                padding="lg"
                className="space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="m-0 text-base font-bold text-foreground">{item.name}</h2>
                      <Badge variant={item.isFinish ? 'secondary' : 'default'}>
                        {item.isFinish ? '已截止' : '征集中'}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="size-3" />
                        {formatDate(item.startAt)} 至 {formatDate(item.endAt)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" />
                        时长 {formatDuration(item.minVideoDuration)} -{' '}
                        {formatDuration(item.maxVideoDuration)}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {item.shortId && (
                      <CopyButton
                        text={item.shortId}
                        size="xs"
                        label={`活动码 ${item.shortId}`}
                        copiedLabel="已复制活动码"
                        toastMessage={`已复制活动码：${item.shortId}`}
                      />
                    )}
                    {!item.isFinish && (
                      <Button
                        size="sm"
                        onClick={() => openSubmitDialog(item)}
                      >
                        <Send className="size-3.5" />
                        <span>投稿参与</span>
                      </Button>
                    )}
                  </div>
                </div>

                {item.description && (
                  <p className="m-0 whitespace-pre-wrap text-xs leading-relaxed text-foreground/90">
                    {item.description}
                  </p>
                )}

                <div className="space-y-1.5">
                  <div className="flex-between text-xs">
                    <span className="text-muted-foreground">投稿进度</span>
                    <span className="font-medium text-foreground tabular-nums">
                      {item.videoCount} / {item.maxVideoCount} 个作品 ({pct}%)
                    </span>
                  </div>
                  <Progress value={pct} />
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <StatMetric
                    label="每人最多投稿"
                    value={`${item.maxVideoPerUser} 个`}
                    icon={<Film className="size-3.5" />}
                  />
                  <StatMetric
                    label="游客投稿"
                    value={item.allowUnregisteredUser ? '允许免登录' : '需登录账号'}
                  />
                  <StatMetric
                    label="作品说明"
                    value={item.requireDescription ? '必填说明' : '选填说明'}
                  />
                </div>

                {item.allowedPartitions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-3">
                    <span className="text-[11px] text-muted-foreground">允许分区：</span>
                    {item.allowedPartitions.map((part) => (
                      <Badge
                        key={part}
                        variant="secondary"
                      >
                        {part}
                      </Badge>
                    ))}
                  </div>
                )}
              </SurfaceCard>
            )
          })}
        </div>
      )}

      {(isAuthed || isDemoFallback) && items.length > 0 && (
        <SurfaceCard className="space-y-3">
          <div className="flex-between gap-2">
            <h2 className="m-0 text-sm font-semibold text-foreground">
              我的投稿记录 ({submissions.length})
            </h2>
          </div>

          {submissionsQuery.isLoading ? (
            <div className="flex-center py-6">
              <Spin />
            </div>
          ) : submissions.length === 0 ? (
            <Empty
              icon={<Film className="size-4" />}
              title="暂无投稿记录"
              description="提交作品后可在此查看审核进度或撤回。"
            />
          ) : (
            <div className="space-y-2">
              {submissions.map((sub) => {
                const statusMeta = getSubmissionStatusMeta(sub.status)
                return (
                  <div
                    key={sub.bvid}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-border/70 bg-muted/25 p-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                        <a
                          href={`https://www.bilibili.com/video/${sub.bvid}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          <span className="truncate">{sub.title || sub.bvid}</span>
                          <ExternalLink className="size-3 shrink-0" />
                        </a>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
                        <span>{sub.bvid}</span>
                        <span>{formatDate(sub.createAt)}</span>
                      </div>
                      {sub.description && (
                        <p className="m-0 text-xs text-muted-foreground">{sub.description}</p>
                      )}
                      {sub.rejectReason && (
                        <p className="m-0 text-xs text-destructive">
                          未通过原因：{sub.rejectReason}
                        </p>
                      )}
                    </div>
                    {sub.status === 0 && (
                      <Popconfirm
                        title="确定撤回这条投稿吗？"
                        onConfirm={() => withdrawMutation.mutate(sub.bvid)}
                      >
                        <Button
                          variant="outline"
                          size="xs"
                          disabled={withdrawMutation.isPending}
                        >
                          <Trash2 className="size-3" />
                          <span>撤回</span>
                        </Button>
                      </Popconfirm>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </SurfaceCard>
      )}

      <Dialog
        open={Boolean(submitTarget)}
        onOpenChange={(open) => {
          if (!open) setSubmitTarget(null)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Video className="size-4 text-primary" />
              <span>投稿到「{submitTarget?.name}」</span>
            </DialogTitle>
            <DialogDescription>
              粘贴 B站视频链接或 BV 号，系统会自动校验时长、分区与重复投稿规则。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <FormField
              label="视频链接或 BV 号"
              required
            >
              <div className="flex gap-2">
                <Input
                  value={videoInput}
                  onChange={(e) => setVideoInput(e.target.value)}
                  placeholder="例如：BV1xx411c7mD 或 bilibili.com/video/BV..."
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleManualResolve()}
                  disabled={!trimmedVideo || previewLoading}
                >
                  <Search className="size-3.5" />
                  <span>解析</span>
                </Button>
              </div>
            </FormField>

            {previewLoading && (
              <div className="flex items-center gap-2 rounded-[var(--radius)] border border-border/70 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                <Spin />
                <span>正在解析 B站视频信息...</span>
              </div>
            )}

            {previewError && (
              <Alert variant="destructive">
                <AlertDescription className="text-xs">{previewError}</AlertDescription>
              </Alert>
            )}

            {preview && (
              <div className="space-y-2 rounded-[var(--radius)] border border-border/80 bg-muted/25 p-3">
                <div className="flex gap-3">
                  {preview.cover && (
                    <img
                      src={preview.cover}
                      alt={preview.title}
                      className="h-16 w-28 shrink-0 rounded object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="line-clamp-2 text-xs font-semibold text-foreground">
                      {preview.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
                      <span>UP：{preview.ownerName}</span>
                      <span>· {formatDuration(preview.duration)}</span>
                      {preview.tname && <Badge variant="secondary">{preview.tname}</Badge>}
                    </div>
                  </div>
                </div>
                {preview.alreadyExists ? (
                  <p className="m-0 text-xs font-medium text-destructive">
                    该视频已在此征集列表中，无法重复投稿。
                  </p>
                ) : !preview.eligible ? (
                  <p className="m-0 text-xs font-medium text-destructive">
                    {preview.ruleError || '该视频不符合当前活动规则。'}
                  </p>
                ) : (
                  <p className="m-0 flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="size-3.5" />
                    <span>校验通过，可以投稿</span>
                  </p>
                )}
              </div>
            )}

            {(!isAuthed || submitTarget?.allowUnregisteredUser) && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="推荐人昵称（选填）">
                  <Input
                    value={recommenderName}
                    onChange={(e) => setRecommenderName(e.target.value)}
                    placeholder="用于展示投稿署名"
                    maxLength={24}
                  />
                </FormField>
                <FormField label="推荐人 UID（选填）">
                  <Input
                    value={recommenderUid}
                    onChange={(e) => setRecommenderUid(e.target.value.replace(/\D/g, ''))}
                    placeholder="纯数字 B站 UID"
                    maxLength={16}
                  />
                </FormField>
              </div>
            )}

            <FormField
              label="作品说明 / 推荐理由"
              required={Boolean(submitTarget?.requireDescription)}
            >
              <Textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  submitTarget?.requireDescription
                    ? '请简要介绍作品内容或看点（必填）'
                    : '补充说明或想对主播说的话（选填）'
                }
                maxLength={300}
              />
            </FormField>

            <CaptchaWidget
              token={captchaToken}
              isDemoFallback={isDemoFallback}
              resetSignal={captchaRefreshSeed}
              onTokenChange={setCaptchaToken}
            />
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setSubmitTarget(null)}
            >
              取消
            </Button>
            <Button
              disabled={!canSubmit}
              onClick={() => submitMutation.mutate()}
            >
              <Send className="size-3.5" />
              <span>{submitMutation.isPending ? '提交中...' : '确认投稿'}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default VideoCollectPage
