import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Separator,
  Spin,
  SurfaceCard,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { CaptchaWidget } from '@vtsuru/ui'
import { ArrowLeft, Eye, Lock, MessageSquare, Reply, Send, ThumbsUp } from 'lucide-react'
import { useState } from 'react'

import {
  likeForumComment,
  likeForumTopic,
  postForumComment,
  postForumReply,
} from '../api/public-mutations'
import {
  fetchForumComments,
  fetchPublicForumTopic,
  FORUM_COMMENT_PAGE_SIZE,
} from '../api/public-queries'
import type { PublicForumComment, PublicForumPage, PublicForumTopic } from '../api/types'
import { SafeHtml } from '../components/SafeHtml'
import { usePublicPage } from '../context/public-page-context'
import { ForumAccessNotice, useForumAccess } from './forum/ForumAccess'
import { ForumCommentAction, useForumCommentModeration } from './forum/ForumCommentActions'
import { ForumRichTextEditor } from './forum/ForumRichTextEditor'
import { ForumTopicActions } from './forum/ForumTopicActions'

const COMMENT_CONTENT_LIMIT = 2000

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatDateTime(ts: number): string {
  const date = new Date(ts < 1e12 ? ts * 1000 : ts)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

interface ForumTopicPageProps {
  topicId: string
}

interface ReplyTarget {
  commentId: number
  replyTo?: number | null
  targetName: string
}

function ForumTopicPage({ topicId }: ForumTopicPageProps) {
  const access = useForumAccess()
  return (
    <ForumTopicView
      key={`${access.credentialRevision}:${topicId}`}
      topicId={topicId}
      access={access}
    />
  )
}

function ForumTopicView({
  topicId,
  access,
}: ForumTopicPageProps & { access: ReturnType<typeof useForumAccess> }) {
  const queryClient = useQueryClient()
  const { isDemoFallback, navigateTo } = usePublicPage()
  const numericId = Number(topicId)

  const [commentPage, setCommentPage] = useState(1)
  const [commentHtml, setCommentHtml] = useState('')
  const [commentUploading, setCommentUploading] = useState(false)
  const commentTooLong = commentHtml.length > COMMENT_CONTENT_LIMIT
  const [commentCaptcha, setCommentCaptcha] = useState('')
  const [commentSeed, setCommentSeed] = useState(0)

  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null)
  const [replyText, setReplyText] = useState('')
  const [replyCaptcha, setReplyCaptcha] = useState('')
  const [replySeed, setReplySeed] = useState(0)

  const topicKey = [
    'public-page',
    'forum-topic',
    numericId,
    isDemoFallback,
    access.credentialRevision,
  ] as const
  const topicQuery = useQuery({
    queryKey: topicKey,
    queryFn: ({ signal }) => fetchPublicForumTopic(numericId, isDemoFallback, signal),
    enabled: access.canView && Number.isSafeInteger(numericId) && numericId > 0,
  })

  const commentsKey = [
    'public-page',
    'forum-comments',
    numericId,
    commentPage,
    isDemoFallback,
    access.credentialRevision,
  ] as const
  const topic = topicQuery.data
  const commentsQuery = useQuery({
    queryKey: commentsKey,
    queryFn: ({ signal }) => fetchForumComments(numericId, isDemoFallback, commentPage, signal),
    enabled: access.canView && Boolean(topic) && !topicQuery.isError,
  })

  const moderation = useForumCommentModeration({
    topicId: numericId,
    credentialRevision: access.credentialRevision,
    enabled: access.canView && access.canInteract && !isDemoFallback && Boolean(topic),
    isAdmin: Boolean(topic?.isAdmin),
  })
  const comments = commentsQuery.data?.items ?? []
  const totalCommentPages = Math.max(
    1,
    Math.ceil((commentsQuery.data?.total ?? 0) / FORUM_COMMENT_PAGE_SIZE),
  )

  function updateDemoComments(update: (items: PublicForumComment[]) => PublicForumComment[]) {
    queryClient.setQueryData<PublicForumPage<PublicForumComment>>(commentsKey, (prev) => {
      const items = update(prev?.items ?? comments)
      return { items, total: items.length, hasMore: false }
    })
  }

  const likeTopicMutation = useMutation({
    mutationFn: (like: boolean) => likeForumTopic(numericId, like, isDemoFallback),
    onSuccess: (_, like) => {
      if (isDemoFallback) {
        queryClient.setQueryData<PublicForumTopic | null>(topicKey, (prev) =>
          prev
            ? {
                ...prev,
                liked: like,
                likeCount: prev.likeCount + (like ? 1 : -1),
              }
            : prev,
        )
      } else {
        void queryClient.invalidateQueries({
          queryKey: ['public-page', 'forum-topic', numericId],
        })
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '操作失败')
    },
  })

  const likeCommentMutation = useMutation({
    mutationFn: ({ id, like }: { id: number; like: boolean }) =>
      likeForumComment(id, like, isDemoFallback),
    onSuccess: (_, { id, like }) => {
      if (isDemoFallback) {
        updateDemoComments((items) =>
          items.map((comment) =>
            comment.id === id
              ? { ...comment, liked: like, likeCount: comment.likeCount + (like ? 1 : -1) }
              : comment,
          ),
        )
      } else {
        void queryClient.invalidateQueries({
          queryKey: ['public-page', 'forum-comments', numericId],
        })
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '操作失败')
    },
  })

  const postCommentMutation = useMutation({
    mutationFn: (content: string) =>
      postForumComment({
        topicId: numericId,
        content,
        captchaToken: commentCaptcha || undefined,
        isDemo: isDemoFallback,
      }),
    onSuccess: (_, content) => {
      toast.success('评论已发布')
      if (isDemoFallback) {
        const added: PublicForumComment = {
          id: Date.now(),
          authorName: '演示访客',
          contentHtml: content,
          createAt: Date.now(),
          likeCount: 0,
          replies: [],
        }
        updateDemoComments((items) => [...items, added])
        queryClient.setQueryData<PublicForumTopic | null>(topicKey, (prev) =>
          prev ? { ...prev, replyCount: prev.replyCount + 1 } : prev,
        )
      } else {
        void queryClient.invalidateQueries({
          queryKey: ['public-page', 'forum-comments', numericId],
        })
        void queryClient.invalidateQueries({
          queryKey: ['public-page', 'forum-topic', numericId],
        })
      }
      setCommentHtml('')
      setCommentCaptcha('')
      setCommentSeed((s) => s + 1)
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '发表评论失败')
      setCommentCaptcha('')
      setCommentSeed((s) => s + 1)
    },
  })

  const postReplyMutation = useMutation({
    mutationFn: () => {
      if (!replyTarget) return Promise.resolve()
      return postForumReply({
        commentId: replyTarget.commentId,
        content: replyText.trim(),
        replyTo: replyTarget.replyTo ?? null,
        captchaToken: replyCaptcha || undefined,
        isDemo: isDemoFallback,
      })
    },
    onSuccess: () => {
      toast.success('回复已发送')
      if (isDemoFallback && replyTarget) {
        const content = replyText.trim()
        updateDemoComments((items) =>
          items.map((c) =>
            c.id === replyTarget.commentId
              ? {
                  ...c,
                  replies: [
                    ...c.replies,
                    {
                      id: Date.now(),
                      authorName: '演示访客',
                      contentHtml: `<p>${content.replace(/\n/g, '<br />')}</p>`,
                      createAt: Date.now(),
                      replyToName: replyTarget.targetName,
                    },
                  ],
                }
              : c,
          ),
        )
      } else {
        void queryClient.invalidateQueries({
          queryKey: ['public-page', 'forum-comments', numericId],
        })
      }
      setReplyTarget(null)
      setReplyText('')
      setReplyCaptcha('')
      setReplySeed((s) => s + 1)
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '发送回复失败')
      setReplyCaptcha('')
      setReplySeed((s) => s + 1)
    },
  })

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigateTo('forum')}
        >
          <ArrowLeft className="size-3.5" />
          <span>返回讨论区</span>
        </Button>
      </div>

      {!access.canView ? (
        <ForumAccessNotice access={access} />
      ) : topicQuery.isError ? (
        <Empty
          title={topicQuery.error.message}
          action={
            <Button
              variant="outline"
              onClick={() => void topicQuery.refetch()}
            >
              重试
            </Button>
          }
        />
      ) : topicQuery.isLoading ? (
        <div className="flex-center py-12">
          <Spin label="加载话题详情..." />
        </div>
      ) : !topic ? (
        <Empty
          title="话题不存在或已被移除"
          action={
            <Button
              variant="outline"
              onClick={() => navigateTo('forum')}
            >
              返回话题列表
            </Button>
          }
        />
      ) : (
        <>
          <SurfaceCard
            padding="lg"
            className="space-y-4"
          >
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {topic.pinned && <Badge variant="default">置顶</Badge>}
                {topic.isDeleted && <Badge variant="secondary">已删除</Badge>}
                {topic.isLocked && (
                  <Badge
                    variant="secondary"
                    className="gap-1"
                  >
                    <Lock className="size-2.5" />
                    <span>已锁定</span>
                  </Badge>
                )}
                {(topic.tags ?? []).map((tag) => (
                  <Badge
                    key={tag}
                    variant="secondary"
                  >
                    {tag}
                  </Badge>
                ))}
              </div>
              <h1 className="m-0 text-lg font-bold text-foreground sm:text-xl">{topic.title}</h1>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <Avatar className="size-6 border border-border">
                    {topic.authorAvatar && (
                      <AvatarImage
                        src={topic.authorAvatar}
                        alt={topic.authorName}
                      />
                    )}
                    <AvatarFallback>{topic.authorName.slice(0, 1).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <span className="font-medium text-foreground">{topic.authorName}</span>
                  <span className="tabular-nums">{formatDateTime(topic.createAt)}</span>
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Eye className="size-3.5" />
                    {topic.viewCount}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare className="size-3.5" />
                    {topic.replyCount}
                  </span>
                  <Button
                    variant={topic.liked ? 'default' : 'outline'}
                    size="xs"
                    disabled={!access.canInteract || topic.isDeleted || likeTopicMutation.isPending}
                    onClick={() => likeTopicMutation.mutate(!topic.liked)}
                  >
                    <ThumbsUp className="size-3" />
                    <span>{topic.likeCount}</span>
                  </Button>
                </div>
              </div>
            </div>

            <Separator />

            <SafeHtml
              html={topic.contentHtml || `<p>${topic.summary || ''}</p>`}
              className="prose prose-sm max-w-none break-words text-sm leading-relaxed text-foreground [&_a]:text-primary [&_a]:underline [&_img]:max-w-full [&_img]:rounded-md"
            />
            <ForumTopicActions
              topic={topic}
              topicKey={topicKey}
              credentialRevision={access.credentialRevision}
              canInteract={access.canInteract}
            />
          </SurfaceCard>

          <SurfaceCard className="space-y-4">
            <div className="flex-between gap-2">
              <h2 className="m-0 text-sm font-semibold text-foreground">
                全部评论 ({Math.max(topic.replyCount, comments.length)})
              </h2>
            </div>

            {access.canInteract && !topic.isDeleted && !topic.isLocked ? (
              <div className="space-y-2.5 rounded-[var(--radius)] border border-border/70 bg-muted/20 p-3">
                <FormField
                  label="评论内容"
                  extra={`${commentHtml.length} / ${COMMENT_CONTENT_LIMIT}`}
                  error={
                    commentTooLong
                      ? `评论正文（含格式）不能超过 ${COMMENT_CONTENT_LIMIT} 字符`
                      : undefined
                  }
                >
                  <div inert={postCommentMutation.isPending}>
                    <ForumRichTextEditor
                      isDemo={isDemoFallback}
                      label="评论内容"
                      value={commentHtml}
                      onChange={setCommentHtml}
                      onUploadingChange={setCommentUploading}
                    />
                  </div>
                </FormField>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CaptchaWidget
                    token={commentCaptcha}
                    isDemoFallback={isDemoFallback}
                    resetSignal={commentSeed}
                    onTokenChange={setCommentCaptcha}
                  />
                  <Button
                    size="sm"
                    disabled={
                      !commentHtml ||
                      commentTooLong ||
                      commentUploading ||
                      !commentCaptcha ||
                      postCommentMutation.isPending
                    }
                    onClick={() => postCommentMutation.mutate(commentHtml)}
                  >
                    <Send className="size-3.5" />
                    <span>{postCommentMutation.isPending ? '发送中...' : '发表评论'}</span>
                  </Button>
                </div>
              </div>
            ) : topic.isLocked ? (
              <div className="rounded-[var(--radius)] border border-border/70 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                当前话题已锁定，暂停发表新评论。
              </div>
            ) : null}

            {commentsQuery.isLoading && comments.length === 0 ? (
              <div className="flex-center py-8">
                <Spin />
              </div>
            ) : commentsQuery.isError ? (
              <Empty
                title="无法获取评论"
                action={
                  <Button
                    variant="outline"
                    onClick={() => void commentsQuery.refetch()}
                  >
                    重试
                  </Button>
                }
              />
            ) : comments.length === 0 ? (
              <Empty title="暂无评论" />
            ) : (
              <div className="flex flex-col gap-3">
                {comments.map((comment, idx) => (
                  <div
                    key={comment.id}
                    className="space-y-2.5 rounded-[var(--radius)] border border-border/70 bg-muted/35 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <div className="flex items-center gap-2">
                        <Avatar className="size-5 border border-border">
                          {comment.authorAvatar && (
                            <AvatarImage
                              src={comment.authorAvatar}
                              alt={comment.authorName}
                            />
                          )}
                          <AvatarFallback>
                            {comment.authorName.slice(0, 1).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="font-medium text-foreground">{comment.authorName}</span>
                        <span className="tabular-nums">{formatDateTime(comment.createAt)}</span>
                        {comment.isDeleted && <Badge variant="secondary">评论已删除</Badge>}
                      </div>
                      <span className="text-[11px] tabular-nums">
                        #{(commentPage - 1) * FORUM_COMMENT_PAGE_SIZE + idx + 1}
                      </span>
                    </div>

                    <SafeHtml
                      html={comment.contentHtml}
                      className="prose prose-sm max-w-none break-words text-xs leading-relaxed text-foreground [&_a]:text-primary [&_a]:underline"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant={comment.liked ? 'default' : 'ghost'}
                        size="xs"
                        disabled={
                          !access.canInteract ||
                          topic.isDeleted ||
                          comment.isDeleted ||
                          likeCommentMutation.isPending
                        }
                        onClick={() =>
                          likeCommentMutation.mutate({ id: comment.id, like: !comment.liked })
                        }
                      >
                        <ThumbsUp className="size-3" />
                        <span>{comment.likeCount}</span>
                      </Button>
                      {access.canInteract &&
                        !topic.isDeleted &&
                        !comment.isDeleted &&
                        !topic.isLocked && (
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() =>
                              setReplyTarget({
                                commentId: comment.id,
                                replyTo: null,
                                targetName: comment.authorName,
                              })
                            }
                          >
                            <Reply className="size-3" />
                            <span>回复</span>
                          </Button>
                        )}
                      {moderation.isAdmin && comment.isDeleted && (
                        <ForumCommentAction
                          moderation={moderation}
                          operation="restoreComment"
                          id={comment.id}
                        />
                      )}
                      {moderation.canManage(comment.authorId) && (
                        <ForumCommentAction
                          moderation={moderation}
                          operation="deleteComment"
                          id={comment.id}
                        />
                      )}
                    </div>

                    {comment.replies.length > 0 && (
                      <div className="space-y-2 border-l-2 border-border/80 pl-3">
                        {comment.replies.map((rep) => (
                          <div
                            key={rep.id}
                            className="space-y-1 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium text-foreground">
                                  {rep.authorName}
                                </span>
                                {rep.replyToName && <span>回复 {rep.replyToName}</span>}
                                <span className="tabular-nums">{formatDateTime(rep.createAt)}</span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1">
                                {moderation.canManage(rep.authorId) && (
                                  <ForumCommentAction
                                    moderation={moderation}
                                    operation="deleteReply"
                                    id={rep.id}
                                  />
                                )}
                                {access.canInteract &&
                                  !topic.isDeleted &&
                                  !comment.isDeleted &&
                                  !topic.isLocked && (
                                    <Button
                                      variant="ghost"
                                      size="xs"
                                      onClick={() =>
                                        setReplyTarget({
                                          commentId: comment.id,
                                          replyTo: rep.id,
                                          targetName: rep.authorName,
                                        })
                                      }
                                    >
                                      回复
                                    </Button>
                                  )}
                              </div>
                            </div>
                            <SafeHtml
                              html={rep.contentHtml}
                              className="prose prose-sm max-w-none break-words text-xs text-foreground [&_a]:text-primary [&_a]:underline"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {(commentPage > 1 || commentsQuery.data?.hasMore) && (
              <div className="flex items-center justify-center gap-2 pt-2">
                <Button
                  variant="outline"
                  size="xs"
                  disabled={commentPage <= 1}
                  onClick={() => setCommentPage((p) => Math.max(1, p - 1))}
                >
                  上一页
                </Button>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {commentPage} / {totalCommentPages}
                </span>
                <Button
                  variant="outline"
                  size="xs"
                  disabled={!commentsQuery.data?.hasMore}
                  onClick={() => setCommentPage((p) => p + 1)}
                >
                  下一页
                </Button>
              </div>
            )}
          </SurfaceCard>
        </>
      )}

      <Dialog
        open={
          access.canView &&
          access.canInteract &&
          Boolean(topic && !topic.isDeleted && !topic.isLocked && replyTarget)
        }
        onOpenChange={(open) => {
          if (!open) setReplyTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>回复 {replyTarget?.targetName}</DialogTitle>
            <DialogDescription>输入要发送的回复内容。</DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <FormField
              label="回复内容"
              required
            >
              <Textarea
                rows={4}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="输入回复内容..."
                maxLength={233}
              />
            </FormField>

            <CaptchaWidget
              token={replyCaptcha}
              isDemoFallback={isDemoFallback}
              resetSignal={replySeed}
              onTokenChange={setReplyCaptcha}
            />
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setReplyTarget(null)}
            >
              取消
            </Button>
            <Button
              disabled={!replyText.trim() || !replyCaptcha || postReplyMutation.isPending}
              onClick={() => postReplyMutation.mutate()}
            >
              <Send className="size-3.5" />
              <span>{postReplyMutation.isPending ? '发送中...' : '发送回复'}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default ForumTopicPage
