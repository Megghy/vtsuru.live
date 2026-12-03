import { Button, cn, Empty, ImageLightbox, type LightboxImageItem } from '@vtsuru/ui'
import { ChevronLeft, ChevronRight, Image as ImageIcon } from 'lucide-react'
import { type CSSProperties, useEffect, useRef, useState } from 'react'

import { BlockCard } from './BlockCard'
import { imageSize } from './image-size'
import {
  arrProp,
  asRecord,
  type BlockRendererProps,
  boolProp,
  numProp,
  resolveBlockImage,
  strProp,
} from './types'

type GalleryImage = LightboxImageItem & { key: string }

interface GalleryProps {
  images: GalleryImage[]
  fitClass: string
  settings: Record<string, unknown>
  openImage: (index: number) => void
}

function readImages(settings: Record<string, unknown>): GalleryImage[] {
  const savedItems = arrProp<unknown>(settings, 'items')
  const items = savedItems.length ? savedItems : arrProp<unknown>(settings, 'images')
  return items.flatMap((raw, index) => {
    const item = asRecord(raw)
    const src =
      typeof raw === 'string'
        ? resolveBlockImage(raw)
        : resolveBlockImage(item.imageFile ?? item.file) || resolveBlockImage(item.src ?? item.url)
    if (!src) return []
    const caption = strProp(item, 'desc') || strProp(item, 'caption') || strProp(item, 'title')
    return [
      {
        src,
        alt: strProp(item, 'alt') || caption || `图片 ${index + 1}`,
        caption,
        key: `${src}-${index}`,
      },
    ]
  })
}

function GalleryGrid({ images, fitClass, settings, openImage }: GalleryProps) {
  const masonry = settings.layout === 'masonry'
  return (
    <div
      className={cn(
        'gap-[var(--vtsuru-gallery-gap)]',
        masonry
          ? 'columns-[var(--vtsuru-gallery-cols)] @max-[480px]:columns-2'
          : 'grid grid-cols-[repeat(var(--vtsuru-gallery-cols),minmax(0,1fr))] @max-[640px]:grid-cols-[repeat(auto-fit,minmax(min(100%,140px),1fr))]',
      )}
    >
      {images.map(({ key, src, alt, caption }, index) => (
        <figure
          key={key}
          className={cn(
            'm-0 min-w-0 break-inside-avoid',
            masonry && 'mb-[var(--vtsuru-gallery-gap)]',
          )}
        >
          <Button
            variant="ghost"
            className={cn(
              'h-auto! w-full overflow-hidden rounded-[var(--radius)] border border-border bg-muted p-0 hover:bg-muted',
              !masonry && 'aspect-[4/3]',
            )}
            onClick={() => openImage(index)}
            aria-label={`查看大图：${alt}`}
          >
            <img
              src={src}
              alt={alt}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className={cn('w-full', !masonry && 'h-full', fitClass)}
            />
          </Button>
          {caption && (
            <figcaption className="mt-1.5 text-center text-xs wrap-anywhere text-muted-foreground">
              {caption}
            </figcaption>
          )}
        </figure>
      ))}
    </div>
  )
}

const DOT_POSITION: Record<string, string> = {
  top: 'top-1.5 left-1/2 -translate-x-1/2',
  left: 'top-1/2 left-1.5 -translate-y-1/2 flex-col',
  right: 'top-1/2 right-1.5 -translate-y-1/2 flex-col',
  bottom: 'bottom-1.5 left-1/2 -translate-x-1/2',
}

function GalleryDots({
  images,
  active,
  settings,
  select,
}: Pick<GalleryProps, 'images' | 'settings'> & {
  active: number
  select: (index: number) => void
}) {
  const placement = strProp(settings, 'dotPlacement', 'bottom')
  return (
    <div
      className={cn(
        'absolute z-20 flex max-w-[90%] flex-wrap justify-center',
        DOT_POSITION[placement] ?? DOT_POSITION.bottom,
      )}
    >
      {images.map(({ key }, index) => (
        <Button
          key={key}
          variant="ghost"
          size="icon-xs"
          className="rounded-full hover:bg-black/25"
          aria-label={`切换到第 ${index + 1} 张图片`}
          aria-pressed={index === active}
          onClick={() => select(index)}
          onPointerEnter={settings.trigger === 'hover' ? () => select(index) : undefined}
        >
          <span
            className={cn(
              'rounded-full bg-white outline outline-black/35',
              settings.dotType === 'dot' ? 'size-2' : 'h-1 w-3',
              index !== active && 'opacity-60',
            )}
          />
        </Button>
      ))}
    </div>
  )
}

function slideOffset(index: number, active: number, count: number, loop: boolean): number {
  const offset = index - active
  if (!loop || count < 3 || Math.abs(offset) <= count / 2) return offset
  return offset - Math.sign(offset) * count
}

function GallerySlides({
  images,
  fitClass,
  settings,
  openImage,
  active,
}: GalleryProps & { active: number }) {
  const effect = settings.effect
  const loop = boolProp(settings, 'loop', true)
  return images.map(({ key, src, alt }, index) => {
    const selected = index === active
    const offset = slideOffset(index, active, images.length, loop)
    return (
      <div
        key={key}
        aria-hidden={!selected}
        className={cn(
          'absolute inset-0 motion-safe:transition-[transform,opacity] motion-safe:duration-200',
          !selected && 'pointer-events-none',
          selected && 'z-10',
          effect === 'card' && 'px-6 py-2',
        )}
        style={{
          opacity:
            selected || (effect !== 'fade' && effect !== 'card')
              ? 1
              : effect === 'card' && Math.abs(offset) === 1
                ? 0.55
                : 0,
          transform:
            effect === 'fade'
              ? undefined
              : `translateX(${offset * (effect === 'card' ? 68 : 100)}%) scale(${effect === 'card' && !selected ? 0.86 : 1})`,
        }}
      >
        <Button
          variant="ghost"
          tabIndex={selected ? 0 : -1}
          className="h-full! w-full overflow-hidden rounded-[var(--radius)] border-0 bg-transparent p-0 hover:bg-transparent"
          onClick={() => openImage(index)}
          aria-label={`查看大图：${alt}`}
        >
          <img
            src={src}
            alt={alt}
            loading={index === 0 ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            draggable={false}
            className={cn('size-full', fitClass)}
          />
        </Button>
      </div>
    )
  })
}

function GalleryArrows({
  active,
  count,
  loop,
  move,
}: {
  active: number
  count: number
  loop: boolean
  move: (delta: number) => void
}) {
  return (
    <>
      <Button
        variant="outline"
        size="icon-xs"
        className="absolute top-1/2 left-2 z-20 -translate-y-1/2 rounded-full bg-background/90"
        aria-label="上一张"
        onClick={() => move(-1)}
        disabled={!loop && active === 0}
      >
        <ChevronLeft className="size-4" />
      </Button>
      <Button
        variant="outline"
        size="icon-xs"
        className="absolute top-1/2 right-2 z-20 -translate-y-1/2 rounded-full bg-background/90"
        aria-label="下一张"
        onClick={() => move(1)}
        disabled={!loop && active === count - 1}
      >
        <ChevronRight className="size-4" />
      </Button>
    </>
  )
}

function GalleryCarousel(props: GalleryProps) {
  const { images, settings, openImage } = props
  const container = useRef<HTMLDivElement>(null)
  const origin = useRef<number | undefined>(undefined)
  const swiped = useRef(false)
  const [index, setIndex] = useState(0)
  const count = images.length
  const active = Math.min(index, count - 1)
  const loop = boolProp(settings, 'loop', true)
  const interval = Math.min(60_000, Math.max(1000, numProp(settings, 'interval', 5000)))
  const autoplay = count > 1 && boolProp(settings, 'autoplay', false)
  useEffect(() => {
    if (!autoplay) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const timer = window.setInterval(() => {
      if (reduced.matches || container.current?.matches(':hover, :focus-within')) return
      setIndex((previous) => (loop ? (previous + 1) % count : Math.min(previous + 1, count - 1)))
    }, interval)
    return () => window.clearInterval(timer)
  }, [autoplay, count, interval, loop])
  function move(delta: number) {
    const next = active + delta
    setIndex(loop ? (next + count) % count : Math.max(0, Math.min(next, count - 1)))
  }

  return (
    <>
      <div
        ref={container}
        className="relative isolate aspect-video w-full touch-pan-y overflow-hidden rounded-[var(--radius)] bg-muted h-[var(--vtsuru-gallery-height,auto)]"
        onPointerDown={(event) => {
          swiped.current = false
          const enabled =
            event.pointerType === 'touch'
              ? boolProp(settings, 'touchable', true)
              : boolProp(settings, 'draggable', true)
          origin.current = enabled && count > 1 ? event.clientX : undefined
        }}
        onPointerUp={(event) => {
          const distance = origin.current === undefined ? 0 : event.clientX - origin.current
          origin.current = undefined
          swiped.current = Math.abs(distance) > 42
          if (swiped.current) move(distance < 0 ? 1 : -1)
        }}
        onPointerCancel={() => {
          origin.current = undefined
        }}
      >
        <GallerySlides
          {...props}
          active={active}
          openImage={(selected) => {
            if (!swiped.current) openImage(selected)
            swiped.current = false
          }}
        />
        {count > 1 && boolProp(settings, 'showArrow', true) && (
          <GalleryArrows
            active={active}
            count={count}
            loop={loop}
            move={move}
          />
        )}
        {count > 1 && boolProp(settings, 'showDots', true) && (
          <GalleryDots
            images={images}
            settings={settings}
            active={active}
            select={setIndex}
          />
        )}
      </div>
      {images[active]?.caption && (
        <p className="mt-2 mb-0 text-center text-xs wrap-anywhere text-muted-foreground">
          {images[active].caption}
        </p>
      )}
    </>
  )
}

export function ImageGalleryBlock({ node }: BlockRendererProps) {
  const settings = asRecord(node.props)
  const images = readImages(settings)
  const [preview, setPreview] = useState<number | null>(null)
  const title = strProp(settings, 'title')
  const framed = boolProp(settings, 'framed', false)
  const backgrounded = boolProp(settings, 'backgrounded', false)
  const carousel = settings.layout === 'carousel'
  const Gallery = carousel ? GalleryCarousel : GalleryGrid
  const galleryStyle = {
    '--vtsuru-gallery-cols': Math.min(12, Math.max(1, Math.trunc(numProp(settings, 'columns', 1)))),
    '--vtsuru-gallery-gap': `${Math.min(80, Math.max(0, numProp(settings, 'gap', 0)))}px`,
    '--vtsuru-gallery-width': imageSize(settings.maxWidth),
    '--vtsuru-gallery-height': carousel ? imageSize(settings.maxHeight) : undefined,
  } as CSSProperties
  return (
    <BlockCard
      framed={framed}
      backgrounded={backgrounded}
      contentClassName={!framed && !backgrounded ? 'p-0' : undefined}
      header={title ? <h2 className="m-0 text-sm font-semibold">{title}</h2> : undefined}
    >
      <div
        className="@container mx-auto w-full max-w-[min(100%,var(--vtsuru-gallery-width,100%))]"
        style={galleryStyle}
      >
        {images.length ? (
          <Gallery
            images={images}
            settings={settings}
            fitClass={settings.fit === 'contain' ? 'object-contain' : 'object-cover'}
            openImage={setPreview}
          />
        ) : (
          <Empty
            icon={<ImageIcon className="size-5" />}
            title="画廊暂无图片"
          />
        )}
      </div>
      <ImageLightbox
        images={images}
        index={preview}
        onOpenChange={setPreview}
      />
    </BlockCard>
  )
}
