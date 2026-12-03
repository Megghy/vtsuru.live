import type { AssistantMessageRequest, AssistantTextAttachmentDto } from '@vtsuru/api/generated'
import { Badge, Button, SimpleTooltip, Textarea, toast } from '@vtsuru/ui'
import { ImagePlus, Paperclip, Send, Square, X } from 'lucide-react'
import { useRef, useState } from 'react'

const MAX_IMAGES = 5
const MAX_ATTACHMENTS = 3
const IMAGE_BYTES = 8 * 1024 * 1024
const ATTACHMENT_BYTES = 512 * 1024
const TEXT_FILE = /\.(csv|txt|md|json|tsv)$/i

type ComposerDraft = Pick<AssistantMessageRequest, 'message' | 'images' | 'attachments'>
type Attachment = { name: string; image: string } | AssistantTextAttachmentDto

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

async function readAttachments(
  files: File[],
  images: boolean,
  slots: number,
): Promise<Attachment[]> {
  const limit = images ? IMAGE_BYTES : ATTACHMENT_BYTES
  const valid = files.filter(
    (file) =>
      file.size <= limit && (images ? file.type.startsWith('image/') : TEXT_FILE.test(file.name)),
  )
  if (valid.length !== files.length)
    toast.warning(images ? '请选择不超过 8 MB 的图片' : '请选择不超过 512 KB 的文本或表格文件')
  if (valid.length > slots)
    toast.warning(
      images
        ? `每条消息最多附带 ${MAX_IMAGES} 张图片`
        : `每条消息最多附带 ${MAX_ATTACHMENTS} 个文本文件`,
    )
  return Promise.all(
    valid
      .slice(0, slots)
      .map(async (file) =>
        images
          ? { name: file.name, image: await readImage(file) }
          : { name: file.name, content: await file.text(), mimeType: file.type || 'text/plain' },
      ),
  )
}

export function AssistantComposer({
  text,
  setText,
  disabled,
  sending,
  onSend,
  onStop,
}: {
  text: string
  setText: (text: string) => void
  disabled: boolean
  sending: boolean
  onSend: (draft: ComposerDraft) => void
  onStop: () => void
}) {
  const [files, setFiles] = useState<Attachment[]>([])
  const [reading, setReading] = useState(false)
  const imageInput = useRef<HTMLInputElement>(null)
  const textInput = useRef<HTMLInputElement>(null)
  const blocked = sending || disabled || reading
  const canSend = !blocked && (text.trim() || files.length > 0)

  async function addFiles(picked: File[], images: boolean) {
    if (blocked || picked.length === 0) return
    setReading(true)
    try {
      const next = await readAttachments(
        picked,
        images,
        (images ? MAX_IMAGES : MAX_ATTACHMENTS) -
          files.filter((file) => 'image' in file === images).length,
      )
      setFiles((current) => [...current, ...next])
    } catch {
      toast.error('读取附件失败')
    } finally {
      setReading(false)
    }
  }

  function send() {
    if (!canSend) return
    const images = files.flatMap((file) => ('image' in file ? [file.image] : []))
    const attachments = files.filter(
      (file): file is AssistantTextAttachmentDto => 'content' in file,
    )
    const message =
      text.trim() ||
      (attachments.length
        ? `请分析这些文件：${attachments.map((file) => file.name).join('、')}`
        : '请分析这张图片。')
    onSend({ message, images, attachments })
    setText('')
    setFiles([])
  }

  return (
    <form
      className="shrink-0 space-y-2 border-t border-border bg-popover p-3"
      onSubmit={(event) => {
        event.preventDefault()
        send()
      }}
    >
      <Textarea
        aria-label="消息"
        placeholder="输入消息，Enter 发送，Shift+Enter 换行"
        value={text}
        rows={3}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
          event.preventDefault()
          send()
        }}
        onPaste={(event) => {
          if (event.clipboardData.files.length === 0) return
          event.preventDefault()
          void addFiles(Array.from(event.clipboardData.files), true)
        }}
      />
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {files.map((file, index) => (
            <li
              key={index}
              className="flex min-w-0 items-center rounded-md bg-muted px-2"
            >
              <Badge
                variant="secondary"
                className="min-w-0 truncate"
              >
                {file.name}
              </Badge>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`移除 ${file.name}`}
                onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-1">
        <input
          ref={imageInput}
          className="sr-only"
          tabIndex={-1}
          type="file"
          accept="image/*"
          multiple
          onChange={(event) => {
            void addFiles(Array.from(event.target.files ?? []), true)
            event.target.value = ''
          }}
        />
        <input
          ref={textInput}
          className="sr-only"
          tabIndex={-1}
          type="file"
          accept=".csv,.txt,.md,.json,.tsv"
          multiple
          onChange={(event) => {
            void addFiles(Array.from(event.target.files ?? []), false)
            event.target.value = ''
          }}
        />
        <SimpleTooltip content="添加图片">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="添加图片"
            disabled={blocked}
            onClick={() => imageInput.current?.click()}
          >
            <ImagePlus />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="添加文本或表格">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="添加文本或表格"
            disabled={blocked}
            onClick={() => textInput.current?.click()}
          >
            <Paperclip />
          </Button>
        </SimpleTooltip>
        {sending ? (
          <Button
            type="button"
            className="ml-auto"
            variant="outline"
            onClick={onStop}
          >
            <Square />
            停止生成
          </Button>
        ) : (
          <Button
            type="submit"
            className="ml-auto"
            variant="brand"
            disabled={!canSend}
          >
            <Send />
            发送
          </Button>
        )}
      </div>
    </form>
  )
}
