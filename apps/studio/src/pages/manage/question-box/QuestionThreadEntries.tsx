import type { APIFileModel, ResponseQAInfo } from '@vtsuru/api/generated'
import { Button, ImageLightbox, type LightboxImageItem } from '@vtsuru/ui'
import { MessageCircle } from 'lucide-react'
import { useState } from 'react'

import { formatRelativeTime } from './types'

function ImageGalleryThumbnails({
  images,
  altPrefix,
  onOpen,
}: {
  images: APIFileModel[]
  altPrefix: string
  onOpen: (items: LightboxImageItem[], idx: number) => void
}) {
  if (!images.length) return null
  const lightboxItems: LightboxImageItem[] = images.map((img, i) => ({
    src: img.path ?? '',
    alt: img.name || `${altPrefix} ${i + 1}`,
  }))

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {images.map((img, idx) => (
        <Button
          key={img.id || idx}
          type="button"
          variant="ghost"
          className="h-16 w-20 p-0 overflow-hidden rounded-md border border-border/70"
          onClick={() => onOpen(lightboxItems, idx)}
          aria-label={img.name || `查看${altPrefix}`}
        >
          <img
            src={img.path ?? ''}
            alt={img.name || altPrefix}
            className="size-full object-cover"
          />
        </Button>
      ))}
    </div>
  )
}

export function QuestionThreadEntries({ entries }: { entries: ResponseQAInfo[] }) {
  const [lightbox, setLightbox] = useState<{ images: LightboxImageItem[]; index: number | null }>({
    images: [],
    index: null,
  })
  const onOpen = (images: LightboxImageItem[], index: number) => setLightbox({ images, index })
  return (
    <>
      {entries.map((entry, idx) => (
        <div
          key={entry.id}
          className={`space-y-2 ${idx > 0 ? 'pt-3 border-t border-border/60' : ''}`}
        >
          {idx > 0 ? (
            <div className="flex-between text-xs text-muted-foreground">
              <span className="font-medium">追问 {idx}</span>
              <span className="font-mono tabular-nums">{formatRelativeTime(entry.sendAt)}</span>
            </div>
          ) : null}

          <p className="text-xs text-foreground leading-relaxed whitespace-pre-wrap break-words bg-muted/30 rounded-md p-2.5">
            {entry.question.message}
          </p>

          {entry.questionImages?.length ? (
            <ImageGalleryThumbnails
              images={entry.questionImages}
              altPrefix="提问附图"
              onOpen={onOpen}
            />
          ) : null}

          {entry.answer ? (
            <div className="p-3 rounded-md bg-muted/40 border border-border/60 space-y-1.5">
              <div className="flex-between text-xs text-muted-foreground">
                <span className="font-medium flex items-center gap-1">
                  <MessageCircle className="size-3.5 text-brand" />
                  主播回复
                  {entry.isEdited ? <span className="font-normal">(已编辑)</span> : null}
                </span>
                {entry.answer.createdAt ? (
                  <span className="font-mono tabular-nums">
                    {formatRelativeTime(entry.answer.createdAt)}
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-foreground leading-relaxed whitespace-pre-wrap break-words">
                {entry.answer.message}
              </p>
              {entry.answerImages?.length ? (
                <ImageGalleryThumbnails
                  images={entry.answerImages}
                  altPrefix="回复附图"
                  onOpen={onOpen}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      ))}

      <ImageLightbox
        images={lightbox.images}
        index={lightbox.index}
        onOpenChange={(index) => setLightbox((previous) => ({ ...previous, index }))}
      />
    </>
  )
}
