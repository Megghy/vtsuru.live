import type { AssistantDigestItem } from '@vtsuru/api/generated'
import { Button, Empty, Spin } from '@vtsuru/ui'
import { useEffect, useRef } from 'react'

import { AssistantComposer } from './AssistantComposer'
import { AssistantMessage } from './AssistantMessage'
import type { useAssistantChat } from './useAssistantChat'
import type { useProposalAction } from './useProposalAction'

export function AssistantConversationBody({
  chat,
  proposalAction,
  suggestions,
  draft,
  setDraft,
}: {
  chat: ReturnType<typeof useAssistantChat>
  proposalAction: ReturnType<typeof useProposalAction>
  suggestions: AssistantDigestItem[]
  draft: string
  setDraft: (text: string) => void
}) {
  const log = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  useEffect(() => {
    follow.current = true
  }, [chat.id])
  useEffect(() => {
    if (log.current && follow.current) log.current.scrollTop = log.current.scrollHeight
  }, [chat.messages])
  const busy = chat.sending || proposalAction.busy
  const disabled = chat.history.isLoading || (chat.id !== null && chat.history.isError)
  return (
    <>
      <div
        ref={log}
        className="scrollbar-thin min-h-0 flex-1 space-y-3 overflow-y-auto p-3"
        role="region"
        aria-label="聊天记录"
        onScroll={(event) => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget
          follow.current = scrollHeight - scrollTop - clientHeight < 80
        }}
      >
        {chat.history.isLoading && <Spin label="正在读取消息" />}
        {chat.history.isError && (
          <div
            role="alert"
            className="space-y-2"
          >
            <p>{chat.history.error.message}</p>
            <Button onClick={() => void chat.history.refetch()}>重试</Button>
          </div>
        )}
        {chat.messages.length === 0 && !disabled && (
          <div className="space-y-3 py-5">
            <Empty
              title="开始新会话"
              description="可以询问后台设置、直播数据或待办事项。"
            />
            <div className="flex flex-wrap justify-center gap-2">
              {suggestions.map((item) => (
                <Button
                  variant="outline"
                  key={item.kind}
                  onClick={() => setDraft(item.prompt)}
                >
                  {item.text}
                </Button>
              ))}
            </div>
          </div>
        )}
        <ol className="space-y-3">
          {chat.messages.map((message, index) => {
            const previous = chat.messages[index - 1]
            const rerun =
              message.role === 'assistant' && previous?.role === 'user' && previous.id > 0
            return (
              <AssistantMessage
                key={message.id}
                message={message}
                busy={busy}
                actionPending={proposalAction.busy}
                onProposal={proposalAction.run}
                onEdit={(original, text) =>
                  void chat.send({ message: text, editMessageId: original.id })
                }
                onRerun={
                  rerun
                    ? () => void chat.send({ message: previous.text, editMessageId: previous.id })
                    : undefined
                }
              />
            )
          })}
        </ol>
        {chat.sending && (
          <p
            role="status"
            className="text-muted-foreground"
          >
            正在生成回复…
          </p>
        )}
        {chat.failure && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-2 text-destructive"
          >
            <span>{chat.failure}</span>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void chat.retry()}
            >
              重试消息
            </Button>
          </div>
        )}
      </div>
      <AssistantComposer
        text={draft}
        setText={setDraft}
        sending={chat.sending}
        disabled={disabled || proposalAction.busy}
        onSend={(message) => {
          follow.current = true
          void chat.send(message)
        }}
        onStop={chat.cancel}
      />
    </>
  )
}
