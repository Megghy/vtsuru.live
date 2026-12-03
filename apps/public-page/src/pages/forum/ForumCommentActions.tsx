import { useMutation, useQueryClient } from '@tanstack/react-query'
import { getDefaultAuthSession, unwrapOk } from '@vtsuru/api'
import {
  postApiForumManageDeleteComment,
  postApiForumManageDeleteReply,
  postApiForumManageRestoreComment,
} from '@vtsuru/api/generated/forum'
import { Button, confirm, toast } from '@vtsuru/ui'
import { RotateCcw, Trash2 } from 'lucide-react'

import { useForumAccount } from './useForumAccount'

const operations = {
  deleteComment: {
    label: '删除评论',
    run: (id: number) => postApiForumManageDeleteComment({ comment: id }),
  },
  restoreComment: {
    label: '恢复评论',
    run: (id: number) => postApiForumManageRestoreComment({ comment: id }),
  },
  deleteReply: {
    label: '删除回复',
    run: (id: number) => postApiForumManageDeleteReply({ reply: id }),
  },
} as const

type Operation = keyof typeof operations

export function useForumCommentModeration({
  topicId,
  credentialRevision,
  enabled,
  isAdmin,
}: {
  topicId: number
  credentialRevision: number
  enabled: boolean
  isAdmin: boolean
}) {
  const { data: accountId } = useForumAccount(credentialRevision, enabled && !isAdmin)
  const client = useQueryClient()
  const mutation = useMutation({
    mutationFn: async ({ operation, id }: { operation: Operation; id: number }) => {
      const { run, label } = operations[operation]
      unwrapOk(await run(id), `${label}失败`)
    },
    onSuccess: async (_, { operation }) => {
      await Promise.all(
        ['forum-topic', 'forum-comments'].map((key) =>
          client.invalidateQueries({ queryKey: ['public-page', key, topicId] }),
        ),
      )
      if (getDefaultAuthSession().credentialRevision === credentialRevision)
        toast.success(`${operations[operation].label}成功`)
    },
    onError: (error) => toast.error(error.message),
  })

  async function request(operation: Operation, id: number) {
    const restoring = operation === 'restoreComment'
    const permanent = operation === 'deleteReply' || (operation === 'deleteComment' && isAdmin)
    const accepted = await confirm({
      title: `${permanent ? '永久' : ''}${operations[operation].label}？`,
      description: permanent ? '此操作不可撤销。' : undefined,
      confirmText: restoring ? '确认恢复' : '确认删除',
      destructive: !restoring,
    })
    if (accepted && getDefaultAuthSession().credentialRevision === credentialRevision)
      mutation.mutate({ operation, id })
  }

  return {
    isAdmin: enabled && isAdmin,
    canManage: (authorId?: number) =>
      enabled && (isAdmin || (accountId !== undefined && accountId === authorId)),
    pending: mutation.isPending,
    request,
  }
}

export function ForumCommentAction({
  moderation,
  operation,
  id,
}: {
  moderation: ReturnType<typeof useForumCommentModeration>
  operation: Operation
  id: number
}) {
  const restoring = operation === 'restoreComment'
  const Icon = restoring ? RotateCcw : Trash2
  const label =
    operation === 'deleteComment' && moderation.isAdmin
      ? '永久删除评论'
      : operations[operation].label
  return (
    <Button
      variant="ghost"
      size="xs"
      disabled={moderation.pending}
      onClick={() => void moderation.request(operation, id)}
    >
      <Icon />
      {label}
    </Button>
  )
}
