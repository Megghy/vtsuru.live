import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { getDefaultAuthSession, unwrapOk } from '@vtsuru/api'
import {
  postApiForumManageDeleteTopic,
  postApiForumManageRestoreTopic,
  postApiForumManageSetTopicTop,
} from '@vtsuru/api/generated/forum'
import { Button, confirm, toast } from '@vtsuru/ui'
import { Pin, PinOff, RotateCcw, Trash2 } from 'lucide-react'

import type { PublicForumTopic } from '../../api/types'
import { usePublicPage } from '../../context/public-page-context'
import { useForumAccount } from './useForumAccount'

type TopicAction = 'delete' | 'restore' | 'pin' | 'unpin'
const actions = {
  delete: { label: '删除话题', run: (topic: number) => postApiForumManageDeleteTopic({ topic }) },
  restore: { label: '恢复话题', run: (topic: number) => postApiForumManageRestoreTopic({ topic }) },
  pin: {
    label: '置顶话题',
    run: (topic: number) => postApiForumManageSetTopicTop({ topic, top: true }),
  },
  unpin: {
    label: '取消置顶',
    run: (topic: number) => postApiForumManageSetTopicTop({ topic, top: false }),
  },
} as const

interface Props {
  topic: PublicForumTopic
  topicKey: QueryKey
  credentialRevision: number
  canInteract: boolean
}

export function ForumTopicActions({ topic, topicKey, credentialRevision, canInteract }: Props) {
  const { userInfo, navigateTo, isDemoFallback } = usePublicPage()
  const queryClient = useQueryClient()
  const account = useForumAccount(
    credentialRevision,
    canInteract && !isDemoFallback && !topic.isAdmin && topic.authorId !== undefined,
  )
  const isAdmin = canInteract && topic.isAdmin
  const isAuthor = canInteract && account.data !== undefined && account.data === topic.authorId
  const change = useMutation({
    mutationFn: async (action: TopicAction) => {
      unwrapOk(await actions[action].run(topic.id), `${actions[action].label}失败`)
    },
    onSuccess: (_, action) => {
      void queryClient.invalidateQueries({ queryKey: ['public-page', 'forum-topics', userInfo.id] })
      void queryClient.invalidateQueries({ queryKey: ['public-page', 'forum-info', userInfo.id] })
      if (action === 'delete') queryClient.setQueryData(topicKey, null)
      else void queryClient.invalidateQueries({ queryKey: topicKey, exact: true })
      if (getDefaultAuthSession().credentialRevision !== credentialRevision) return
      if (action === 'delete') navigateTo('forum')
      toast.success(`${actions[action].label}成功`)
    },
    onError: (error) => toast.error(error.message),
  })

  async function requestRemoval(action: 'delete' | 'restore') {
    const permanent = action === 'delete' && isAdmin
    const accepted = await confirm({
      title: permanent ? '永久删除话题？' : `${actions[action].label}？`,
      description: permanent ? '此操作不可撤销。' : undefined,
      confirmText: action === 'delete' ? '确认删除' : '确认恢复',
      destructive: action === 'delete',
    })
    if (accepted && getDefaultAuthSession().credentialRevision === credentialRevision)
      change.mutate(action)
  }

  if (isDemoFallback || (!isAdmin && !isAuthor)) return null
  return (
    <div
      className="flex flex-wrap gap-2"
      role="group"
      aria-label="话题管理"
    >
      {isAdmin && !topic.isDeleted && (
        <Button
          variant="outline"
          disabled={change.isPending}
          onClick={() => change.mutate(topic.pinned ? 'unpin' : 'pin')}
        >
          {topic.pinned ? <PinOff /> : <Pin />}
          {topic.pinned ? '取消置顶' : '置顶话题'}
        </Button>
      )}
      {isAdmin && topic.isDeleted && (
        <Button
          variant="outline"
          disabled={change.isPending}
          onClick={() => void requestRemoval('restore')}
        >
          <RotateCcw />
          恢复话题
        </Button>
      )}
      <Button
        variant="outline"
        disabled={change.isPending}
        onClick={() => void requestRemoval('delete')}
      >
        <Trash2 />
        {isAdmin ? '永久删除话题' : '删除话题'}
      </Button>
    </div>
  )
}
