import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react'
import { useState } from 'react'

import { cn } from './lib/utils'
import { Button } from './primitives/button'
import { Dialog, DialogContent, DialogTitle } from './primitives/dialog'
import { SimpleTooltip } from './simple-tooltip'

export interface LightboxImageItem {
  src: string
  alt?: string
  caption?: string
}

export interface ImageLightboxProps {
  images: readonly LightboxImageItem[]
  index: number | null
  onOpenChange: (nextIndex: number | null) => void
}

export function ImageLightbox({ images, index, onOpenChange }: ImageLightboxProps) {
  const isOpen = index !== null && index >= 0 && index < images.length
  const active = isOpen ? images[index] : null
  const canNavigate = images.length > 1

  const goPrev = () => {
    if (index === null || images.length < 2) return
    onOpenChange((index - 1 + images.length) % images.length)
  }

  const goNext = () => {
    if (index === null || images.length < 2) return
    onOpenChange((index + 1) % images.length)
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && onOpenChange(null)}
    >
      <DialogContent
        showCloseButton={false}
        className="max-w-[92vw] border-border/60 bg-background/95 p-3 backdrop-blur-md sm:max-w-4xl"
      >
        <DialogTitle className="sr-only">{active?.alt || '图片预览'}</DialogTitle>
        {active ? (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate">
                {active.caption || active.alt || `图片 ${(index ?? 0) + 1} / ${images.length}`}
              </span>
              <div className="flex items-center gap-1">
                <SimpleTooltip content="新窗口打开原图">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => window.open(active.src, '_blank', 'noopener,noreferrer')}
                    aria-label="新窗口打开原图"
                  >
                    <ExternalLink className="size-3.5" />
                  </Button>
                </SimpleTooltip>
                <SimpleTooltip content="关闭预览">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onOpenChange(null)}
                    aria-label="关闭预览"
                  >
                    <X className="size-3.5" />
                  </Button>
                </SimpleTooltip>
              </div>
            </div>

            <div className="relative flex max-h-[75vh] min-h-48 items-center justify-center overflow-hidden rounded-[var(--radius)] bg-muted/40">
              <img
                src={active.src}
                alt={active.alt ?? ''}
                className="max-h-[75vh] max-w-full object-contain select-none"
              />
              {canNavigate ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-sm"
                    className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full opacity-85 hover:opacity-100"
                    onClick={goPrev}
                    aria-label="上一张"
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-sm"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full opacity-85 hover:opacity-100"
                    onClick={goNext}
                    aria-label="下一张"
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </>
              ) : null}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

export interface ZoomableImageProps {
  src: string
  alt?: string
  caption?: string
  className?: string
  imgClassName?: string
}

export function ZoomableImage({ src, alt, caption, className, imgClassName }: ZoomableImageProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className={cn(
          'h-auto w-full overflow-hidden rounded-[var(--radius)] p-0 hover:opacity-95',
          className,
        )}
        onClick={() => setOpenIndex(0)}
        aria-label={alt ? `查看大图：${alt}` : '查看大图'}
      >
        <img
          src={src}
          alt={alt ?? ''}
          className={cn('block h-full w-full object-cover', imgClassName)}
          loading="lazy"
        />
      </Button>
      <ImageLightbox
        images={[{ src, alt, caption }]}
        index={openIndex}
        onOpenChange={setOpenIndex}
      />
    </>
  )
}
