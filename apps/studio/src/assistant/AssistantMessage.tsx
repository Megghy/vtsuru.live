import { getDefaultApiEndpoints } from '@vtsuru/api'
import type { AssistantHistoryMessageDto, AssistantProposalDto } from '@vtsuru/api/generated'
import { Button, CopyButton, FormField, Textarea, cn } from '@vtsuru/ui'
import DOMPurify from 'dompurify'
import { marked } from 'marked'
import { useId, useMemo, useState } from 'react'

import type { ProposalAction } from './api'
import { ProposalCard } from './ProposalCard'

function Markdown({ text }: { text: string }) {
  const html = useMemo(
    () =>
      DOMPurify.sanitize(marked.parse(text, { async: false }), {
        ALLOWED_TAGS: [
          'a',
          'p',
          'br',
          'h1',
          'h2',
          'h3',
          'h4',
          'strong',
          'em',
          's',
          'blockquote',
          'ul',
          'ol',
          'li',
          'pre',
          'code',
          'hr',
          'table',
          'thead',
          'tbody',
          'tr',
          'th',
          'td',
        ],
        ALLOWED_ATTR: ['href'],
      }),
    [text],
  )
  return (
    <div
      className="max-w-none break-words [&_a]:text-brand [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_p]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-2 [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:p-1 [&_th]:border [&_th]:p-1 [&_ul]:list-disc"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

function messageImageUrl(raw: string) {
  if (/^data:image\/(?:png|jpeg|gif|webp|bmp|avif);base64,/i.test(raw)) return raw
  const url = URL.parse(raw, getDefaultApiEndpoints().origin)
  return url && /^https?:$/.test(url.protocol) ? url.href : undefined
}

function MessageEdit({
  text,
  onEdit,
  onCancel,
}: {
  text: string
  onEdit: (value: string) => void
  onCancel: () => void
}) {
  const id = useId()
  const [value, setValue] = useState(text)
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault()
        onEdit(value)
      }}
    >
      <FormField
        label="编辑消息"
        htmlFor={id}
      >
        <Textarea
          id={id}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </FormField>
      <p className="text-muted-foreground">重新生成会替换此条消息之后的对话。</p>
      <div className="flex gap-2">
        <Button
          type="submit"
          variant="brand"
        >
          保存并重新生成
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

export function AssistantMessage({
  message,
  busy,
  actionPending,
  onEdit,
  onRerun,
  onProposal,
}: {
  message: AssistantHistoryMessageDto
  busy: boolean
  actionPending: boolean
  onEdit: (message: AssistantHistoryMessageDto, text: string) => void
  onRerun?: () => void
  onProposal: (proposal: AssistantProposalDto, action: ProposalAction) => Promise<boolean>
}) {
  const [editing, setEditing] = useState(false)
  const user = message.role === 'user'
  return (
    <li
      className={cn(
        'min-w-0 space-y-2 rounded-lg border border-border p-3',
        user ? 'ml-auto w-fit max-w-full bg-muted/60' : 'bg-card',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium text-muted-foreground">{user ? '你' : 'AI 助手'}</p>
        {message.usage && (
          <p className="text-muted-foreground">{message.usage.totalTokens} tokens</p>
        )}
      </div>
      {!!message.process?.length && (
        <details className="rounded-md border border-border px-2 py-1 text-muted-foreground">
          <summary className="cursor-pointer">工作过程</summary>
          <ul className="space-y-2 py-2">
            {message.process.map((step, index) => (
              <li
                key={index}
                className="whitespace-pre-wrap break-words"
              >
                {step.tool ? (
                  <>
                    {step.tool.title}
                    {' · '}
                    {step.tool.status === 'completed'
                      ? '已完成'
                      : step.tool.status === 'failed'
                        ? '失败'
                        : '执行中'}
                    {(step.tool.summary || step.tool.error) && (
                      <p>{step.tool.error || step.tool.summary}</p>
                    )}
                  </>
                ) : (
                  step.text
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {editing && !busy ? (
        <MessageEdit
          text={message.text}
          onCancel={() => setEditing(false)}
          onEdit={(text) => {
            if (!text.trim() && !message.images?.length) return
            onEdit(message, text.trim())
            setEditing(false)
          }}
        />
      ) : user ? (
        <p className="whitespace-pre-wrap break-words">{message.text}</p>
      ) : (
        <Markdown text={message.text} />
      )}
      {!!message.images?.length && (
        <div className="flex flex-wrap gap-2">
          {message.images.flatMap((raw, index) => {
            const src = messageImageUrl(raw)
            return src
              ? [
                  <img
                    key={index}
                    src={src}
                    alt={`附件图片 ${index + 1}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="max-h-36 max-w-full rounded-md object-contain"
                  />,
                ]
              : []
          })}
        </div>
      )}
      {message.proposals?.map((proposal) => (
        <ProposalCard
          key={proposal.id}
          proposal={proposal}
          disabled={busy || message.id < 0}
          busy={actionPending}
          onAction={onProposal}
        />
      ))}
      {message.id > 0 && (
        <div className="flex flex-wrap gap-1">
          {message.text && <CopyButton text={message.text} />}
          {user && (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => setEditing(true)}
            >
              编辑
            </Button>
          )}
          {!user && onRerun && (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={onRerun}
            >
              重新生成
            </Button>
          )}
        </div>
      )}
    </li>
  )
}
