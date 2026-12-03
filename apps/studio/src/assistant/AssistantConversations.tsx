import type { AssistantConversationDto } from '@vtsuru/api/generated'
import { Button, Empty, FormField, Input, Popconfirm, Spin } from '@vtsuru/ui'
import { Plus } from 'lucide-react'
import { useId, useState } from 'react'

import type { useAssistantChat } from './useAssistantChat'

function RenameConversation({
  title,
  onCancel,
  onRename,
  busy,
}: {
  title: string
  onCancel: () => void
  onRename: (title: string) => Promise<boolean>
  busy: boolean
}) {
  const inputId = useId()
  const [value, setValue] = useState(title)
  return (
    <form
      className="space-y-2 border-b border-border pb-2"
      onSubmit={async (event) => {
        event.preventDefault()
        if (value.trim() && (await onRename(value.trim()))) onCancel()
      }}
    >
      <FormField
        label="会话名称"
        htmlFor={inputId}
      >
        <Input
          id={inputId}
          value={value}
          maxLength={80}
          onChange={(event) => setValue(event.target.value)}
        />
      </FormField>
      <div className="flex gap-1">
        <Button
          type="submit"
          variant="brand"
          disabled={busy || !value.trim()}
        >
          保存名称
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onCancel}
        >
          取消
        </Button>
      </div>
    </form>
  )
}

export function AssistantConversations({
  chat,
  disabled,
  onSelect,
}: {
  chat: ReturnType<typeof useAssistantChat>
  disabled: boolean
  onSelect: (id: number | null) => void
}) {
  const [renaming, setRenaming] = useState<AssistantConversationDto>()
  const list = chat.conversations
  const busy = chat.conversationMutation.isPending
  const items = list.data?.pages.flatMap((page) => page.items) ?? []
  const active = items.find((item) => item.id === chat.id)

  async function submit(conversationId: number, title?: string) {
    try {
      await chat.conversationMutation.mutateAsync({ conversationId, title })
      return true
    } catch {
      return false
    }
  }

  return (
    <div className="space-y-2 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          disabled={disabled || busy}
          onClick={() => onSelect(null)}
        >
          <Plus />
          新会话
        </Button>
        {active && (
          <>
            <Button
              variant="ghost"
              disabled={disabled || busy}
              onClick={() => setRenaming(active)}
            >
              重命名
            </Button>
            <Popconfirm
              title="删除这个会话？"
              description={active.title}
              confirmText="删除"
              destructive
              onConfirm={() => submit(active.id).then(() => undefined)}
            >
              <Button
                variant="ghost"
                disabled={disabled || busy}
              >
                删除会话
              </Button>
            </Popconfirm>
          </>
        )}
      </div>
      {chat.conversationMutation.error && (
        <p
          role="alert"
          className="text-destructive"
        >
          {chat.conversationMutation.error.message}
        </p>
      )}
      {renaming && (
        <RenameConversation
          key={renaming.id}
          title={renaming.title}
          busy={busy || disabled}
          onCancel={() => setRenaming(undefined)}
          onRename={(title) => submit(renaming.id, title)}
        />
      )}
      {list.isLoading && <Spin label="正在读取会话" />}
      {list.isError && (
        <div
          role="alert"
          className="space-y-2"
        >
          <p>{list.error.message}</p>
          <Button onClick={() => void list.refetch()}>重试</Button>
        </div>
      )}
      {list.isSuccess && items.length === 0 && <Empty description="暂无历史会话" />}
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.id}>
            <Button
              variant={chat.id === item.id ? 'secondary' : 'ghost'}
              className="w-full justify-start"
              aria-pressed={chat.id === item.id}
              disabled={disabled || busy}
              onClick={() => onSelect(item.id)}
            >
              <span className="truncate">{item.title || '新会话'}</span>
            </Button>
          </li>
        ))}
      </ul>
      {list.hasNextPage && (
        <Button
          variant="ghost"
          disabled={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        >
          加载更多
        </Button>
      )}
    </div>
  )
}
