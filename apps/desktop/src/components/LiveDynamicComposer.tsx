import { Button, Input, SettingRow, Switch, Textarea, toast } from '@vtsuru/ui'
import { ImagePlus, X } from 'lucide-react'
import { type ChangeEvent, useEffect, useRef, useState } from 'react'

import { BILI_DYNAMIC_IMAGE_LIMIT } from '../api/biliLiveApi'
import { SectionCard } from './SectionCard'

interface ComposerProps {
  disabled?: boolean
  onPublish: (
    draft: { text: string; files: File[]; pin: boolean },
    onProgress: (uploaded: number, total: number) => void,
  ) => void | Promise<void>
}

type Attachment = { id: number; file: File }

function DynamicAttachment({
  file,
  disabled,
  onRemove,
}: {
  file: File
  disabled: boolean
  onRemove: () => void
}) {
  const preview = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const src = URL.createObjectURL(file)
    preview.current!.src = src
    return () => URL.revokeObjectURL(src)
  }, [file])
  return (
    <li className="relative size-16 overflow-hidden rounded-md border border-border">
      <img
        ref={preview}
        alt={file.name}
        className="size-full object-cover"
      />
      <Button
        size="icon-xs"
        variant="secondary"
        aria-label={`移除 ${file.name}`}
        className="absolute right-0 top-0"
        disabled={disabled}
        onClick={onRemove}
      >
        <X />
      </Button>
    </li>
  )
}

export function LiveDynamicComposer({ disabled = false, onPublish }: ComposerProps) {
  const [text, setText] = useState('')
  const [pin, setPin] = useState(false)
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [progress, setProgress] = useState('')
  const [publishing, setPublishing] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const nextAttachment = useRef(0)
  const locked = disabled || publishing

  function selectImages(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''
    const remainingSlots = BILI_DYNAMIC_IMAGE_LIMIT - attachments.length
    const images = files.filter(({ type }) => type.startsWith('image/'))
    if (images.length < files.length) toast.error('请选择图片文件')
    if (images.length > remainingSlots)
      toast.error(`每条动态最多支持 ${BILI_DYNAMIC_IMAGE_LIMIT} 张图片`)
    const selected = images
      .slice(0, remainingSlots)
      .map((file) => ({ id: nextAttachment.current++, file }))
    setAttachments((current) => [...current, ...selected])
  }

  async function publish() {
    setPublishing(true)
    try {
      await onPublish(
        { text: text.trim(), files: attachments.map(({ file }) => file), pin },
        (uploaded, total) => {
          setProgress(uploaded < total ? `正在上传图片（${uploaded}/${total}）` : '')
        },
      )
      setText('')
      setAttachments([])
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setProgress('')
      setPublishing(false)
    }
  }

  return (
    <SectionCard title="发布直播间动态">
      <div className="flex flex-col gap-3">
        <Textarea
          aria-label="动态正文"
          rows={4}
          value={text}
          disabled={locked}
          onChange={(event) => setText(event.target.value)}
        />
        {attachments.length > 0 ? (
          <ul
            aria-label="待发布图片"
            className="flex flex-wrap gap-2"
          >
            {attachments.map(({ id, file }) => (
              <DynamicAttachment
                key={id}
                file={file}
                disabled={locked}
                onRemove={() =>
                  setAttachments((current) => current.filter((item) => item.id !== id))
                }
              />
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <Input
            ref={fileInput}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={selectImages}
          />
          <Button
            variant="outline"
            disabled={locked || attachments.length >= BILI_DYNAMIC_IMAGE_LIMIT}
            onClick={() => fileInput.current?.click()}
          >
            <ImagePlus />
            添加图片（{attachments.length}/{BILI_DYNAMIC_IMAGE_LIMIT}）
          </Button>
          <SettingRow
            title="发布后置顶"
            variant="compact"
          >
            <Switch
              aria-label="发布后置顶"
              checked={pin}
              disabled={locked}
              onCheckedChange={setPin}
            />
          </SettingRow>
          <Button
            className="ml-auto"
            disabled={locked || (!text.trim() && attachments.length === 0)}
            onClick={() => void publish()}
          >
            {publishing ? '发布中…' : '发布动态'}
          </Button>
        </div>
        {progress ? (
          <p
            role="status"
            className="text-muted-foreground"
          >
            {progress}
          </p>
        ) : null}
      </div>
    </SectionCard>
  )
}
