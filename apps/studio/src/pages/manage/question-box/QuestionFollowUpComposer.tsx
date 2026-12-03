import { unwrapOk } from '@vtsuru/api'
import type { RequestSendQuestion, ResponseQAInfo } from '@vtsuru/api/generated'
import { postApiQaSend } from '@vtsuru/api/generated/qa'
import { Button, CaptchaWidget, FormField, Input, Textarea, toast } from '@vtsuru/ui'
import { ImagePlus, Send, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

import { buildBiliAuthHeaders } from '../../../auth/biliAuth'
import { extractErrorMessage } from '../user-center/userCenterApi'

const MAX_IMAGES = 9
const MAX_IMAGE_SIZE = 10 * 1024 * 1024

interface PendingImage {
  file: File
  url: string
}

function usePendingImages() {
  const [images, setImages] = useState<PendingImage[]>([])
  const current = useRef<PendingImage[]>([])
  useEffect(
    () => () => {
      current.current.forEach(({ url }) => URL.revokeObjectURL(url))
    },
    [],
  )

  function append(files: Iterable<File>) {
    const next = [...current.current]
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue
      if (file.size > MAX_IMAGE_SIZE) {
        toast.warning(`图片「${file.name}」不能超过 10MB`)
        continue
      }
      if (next.length >= MAX_IMAGES) {
        toast.warning(`最多只能上传 ${MAX_IMAGES} 张图片`)
        break
      }
      next.push({ file, url: URL.createObjectURL(file) })
    }
    current.current = next
    setImages(next)
  }

  function remove(url: string) {
    URL.revokeObjectURL(url)
    current.current = current.current.filter((image) => image.url !== url)
    setImages(current.current)
  }

  return { images, append, remove }
}

function AttachmentPreviews({
  images,
  remove,
  disabled,
}: {
  images: PendingImage[]
  remove: (url: string) => void
  disabled: boolean
}) {
  if (!images.length) return null
  return (
    <div className="flex flex-wrap gap-2">
      {images.map(({ file, url }) => (
        <div
          key={url}
          className="relative size-16 overflow-hidden rounded-md border border-border bg-muted"
        >
          <img
            src={url}
            alt={file.name}
            className="size-full object-cover"
          />
          <Button
            type="button"
            variant="secondary"
            size="icon-xs"
            aria-label={`移除 ${file.name}`}
            className="absolute right-0.5 top-0.5"
            disabled={disabled}
            onClick={() => remove(url)}
          >
            <X />
          </Button>
        </div>
      ))}
    </div>
  )
}

interface ComposerProps {
  root: ResponseQAInfo
  isDemoMode: boolean
  hasStationSession: boolean
  onSent: (created: ResponseQAInfo) => void
  onCancel: () => void
}

async function submitFollowUp(
  root: ResponseQAInfo,
  message: string,
  files: File[],
  headers: Record<string, string>,
  isDemoMode: boolean,
) {
  if (isDemoMode) {
    const now = Date.now()
    return {
      id: now,
      threadRootId: root.id,
      canFollowUp: false,
      sender: root.sender,
      target: root.target,
      question: { message, createdAt: now },
      sendAt: now,
      isAnonymous: root.isAnonymous,
      isEdited: false,
      isSenderBiliAuthed: root.isSenderBiliAuthed,
      isPinned: false,
      likeCount: 0,
      isLiked: false,
    }
  }
  const data: RequestSendQuestion = {
    target: root.target.id,
    isAnonymous: root.isAnonymous,
    message,
    threadRootId: root.id,
  }
  return unwrapOk(
    await postApiQaSend({ data: JSON.stringify(data), files }, { headers }),
    '提交失败',
  )
}

function FollowUpActions({
  count,
  fileInput,
  sending,
  enabled,
  onCancel,
}: {
  count: number
  fileInput: React.RefObject<HTMLInputElement | null>
  sending: boolean
  enabled: boolean
  onCancel: () => void
}) {
  return (
    <div className="flex-between flex-wrap gap-2">
      <Button
        type="button"
        variant="outline"
        disabled={sending || count >= MAX_IMAGES}
        onClick={() => fileInput.current?.click()}
      >
        <ImagePlus /> 附图 ({count}/{MAX_IMAGES})
      </Button>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="ghost"
          disabled={sending}
          onClick={onCancel}
        >
          收起
        </Button>
        <Button
          type="submit"
          variant="brand"
          disabled={!enabled || sending}
        >
          <Send /> {sending ? '发送中…' : '发送追问'}
        </Button>
      </div>
    </div>
  )
}

export function QuestionFollowUpComposer({
  root,
  isDemoMode,
  hasStationSession,
  onSent,
  onCancel,
}: ComposerProps) {
  const messageId = useId()
  const [message, setMessage] = useState('')
  const [captcha, setCaptcha] = useState('')
  const [resetSignal, setResetSignal] = useState(0)
  const [sending, setSending] = useState(false)
  const { images, append, remove } = usePendingImages()
  const fileInput = useRef<HTMLInputElement>(null)
  const enabled = Boolean(message.trim() && captcha)

  async function send() {
    if (!enabled || sending) return
    setSending(true)
    try {
      const headers = { ...buildBiliAuthHeaders(hasStationSession), Turnstile: captcha }
      const created = await submitFollowUp(
        root,
        message.trim(),
        images.map(({ file }) => file),
        headers,
        isDemoMode,
      )
      onSent(created)
      toast.success('追问已发送')
    } catch (error) {
      setCaptcha('')
      setResetSignal((signal) => signal + 1)
      toast.error(`追问失败：${extractErrorMessage(error)}`)
    } finally {
      setSending(false)
    }
  }

  return (
    <form
      className="space-y-3 border-t border-border pt-3"
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      <FormField
        label="追问内容"
        htmlFor={messageId}
      >
        <Textarea
          id={messageId}
          rows={3}
          maxLength={10000}
          value={message}
          disabled={sending}
          placeholder="继续追问（支持粘贴图片）"
          onChange={(event) => setMessage(event.target.value)}
          onPaste={(event) => append(event.clipboardData.files)}
        />
      </FormField>
      <Input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="选择追问附图"
        onChange={(event) => {
          append(event.currentTarget.files ?? [])
          event.currentTarget.value = ''
        }}
      />
      <AttachmentPreviews
        images={images}
        remove={remove}
        disabled={sending}
      />
      <CaptchaWidget
        token={captcha}
        onTokenChange={setCaptcha}
        isDemoFallback={isDemoMode}
        action="qa_followup"
        resetSignal={resetSignal}
      />
      <FollowUpActions
        count={images.length}
        fileInput={fileInput}
        sending={sending}
        enabled={enabled}
        onCancel={onCancel}
      />
    </form>
  )
}
