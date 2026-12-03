import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { unwrapOk, useAuthCredentialRevision } from '@vtsuru/api'
import type {
  AssistantContextDto,
  AssistantHistoryMessageDto,
  AssistantMessageRequest,
} from '@vtsuru/api/generated'
import {
  getApiAssistantConversations,
  getApiAssistantConversationsIdMessages,
  getApiAssistantQuota,
  postApiAssistantConversationsIdDelete,
  postApiAssistantConversationsIdRename,
} from '@vtsuru/api/generated/assistant'
import { useEffect, useRef, useState } from 'react'

import { streamAssistantMessage, type StreamDone } from './api'
import { accumulateReply } from './model'

type Draft = Pick<AssistantMessageRequest, 'message' | 'images' | 'attachments' | 'editMessageId'>
type Turn = { draft: Draft; reply: AssistantHistoryMessageDto; failure?: string }
export const assistantKey = (scope: number) => ['studio', 'assistant', scope] as const
export const historyKey = (scope: number, id: number | null) =>
  [...assistantKey(scope), 'history', id] as const

function appendTurn(history: AssistantHistoryMessageDto[], turn: Turn, ids?: StreamDone) {
  const index = history.findIndex((message) => message.id === turn.draft.editMessageId)
  const before = index < 0 ? history : history.slice(0, index)
  const original = index < 0 ? undefined : history[index]
  const user: AssistantHistoryMessageDto = {
    id: ids?.userMessageId ?? original?.id ?? -1,
    role: 'user',
    text: turn.draft.message,
    images: original ? original.images : turn.draft.images,
    createTime: original?.createTime ?? turn.reply.createTime,
  }
  const reply = { ...turn.reply, id: ids?.messageId ?? -2, usage: ids?.usage }
  return [...before, user, reply]
}

export function useAssistantChat(open: boolean, context: AssistantContextDto) {
  const scope = useAuthCredentialRevision()
  const root = assistantKey(scope)
  const queryClient = useQueryClient()
  const [id, setId] = useState<number | null>(null)
  const [turn, setTurn] = useState<Turn | null>(null)
  const [sending, setSending] = useState(false)
  const stream = useRef<AbortController>(null)
  useEffect(() => () => stream.current?.abort(), [])

  const conversations = useInfiniteQuery({
    queryKey: [...root, 'conversations'],
    enabled: open,
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const response = await getApiAssistantConversations({ pn: pageParam, ps: 20 }, { signal })
      const items = unwrapOk(response) ?? []
      return { items, next: response.more ? pageParam + 1 : undefined }
    },
    getNextPageParam: (last) => last.next,
  })
  const history = useQuery({
    queryKey: historyKey(scope, id),
    enabled: open && id !== null,
    queryFn: async ({ signal }) =>
      unwrapOk(await getApiAssistantConversationsIdMessages(id!, { signal })) ?? [],
  })
  const quota = useQuery({
    queryKey: [...root, 'quota'],
    enabled: open,
    queryFn: async ({ signal }) => unwrapOk(await getApiAssistantQuota({ signal })),
  })
  const conversationMutation = useMutation({
    mutationFn: async ({ conversationId, title }: { conversationId: number; title?: string }) => {
      unwrapOk(
        title === undefined
          ? await postApiAssistantConversationsIdDelete(conversationId)
          : await postApiAssistantConversationsIdRename(conversationId, { title }),
      )
    },
    onSuccess: (_, { conversationId, title }) => {
      if (title === undefined) {
        if (conversationId === id) select(null)
        queryClient.removeQueries({ queryKey: historyKey(scope, conversationId), exact: true })
      }
      return queryClient.invalidateQueries({ queryKey: [...root, 'conversations'] })
    },
  })
  const messages = history.data ?? []

  function select(nextId: number | null) {
    if (stream.current) return
    setTurn(null)
    setId(nextId)
  }

  async function send(draft: Draft) {
    if (stream.current || history.isLoading) return
    const abort = new AbortController()
    stream.current = abort
    let reply: AssistantHistoryMessageDto = {
      id: -2,
      role: 'assistant',
      text: '',
      createTime: Date.now(),
    }
    setTurn({ draft, reply })
    setSending(true)
    try {
      for await (const event of streamAssistantMessage(
        { ...draft, context, conversationId: id },
        abort.signal,
      )) {
        if (event.type === 'done') {
          queryClient.setQueryData(
            historyKey(scope, event.conversationId),
            appendTurn(messages, { draft, reply }, event),
          )
          setId(event.conversationId)
          setTurn(null)
        } else {
          reply = accumulateReply(reply, event)
          setTurn({ draft, reply })
        }
      }
    } catch (error) {
      const failure = abort.signal.aborted
        ? '已停止生成'
        : error instanceof Error
          ? error.message
          : '发送失败'
      setTurn({ draft, reply, failure })
    } finally {
      stream.current = null
      setSending(false)
      void queryClient.invalidateQueries({ queryKey: [...root, 'conversations'] })
      void queryClient.invalidateQueries({ queryKey: [...root, 'quota'] })
    }
  }

  return {
    id,
    scope,
    conversations,
    history,
    quota,
    conversationMutation,
    sending,
    select,
    send,
    messages: turn ? appendTurn(messages, turn) : messages,
    cancel: () => stream.current?.abort(),
    failure: turn?.failure,
    retry: () => turn && !sending && send(turn.draft),
  }
}
