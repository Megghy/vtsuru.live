import { Button, cn, Empty, ZoomableImage } from '@vtsuru/ui'
import { QrCodeCanvas } from '@vtsuru/ui'
import { ExternalLink, Music2, Pause, Play, Volume2 } from 'lucide-react'
import { type CSSProperties, useRef, useState } from 'react'

import { BlockCard } from './BlockCard'
import { imageSize } from './image-size'
import {
  arrProp,
  asRecord,
  type BlockRendererProps,
  boolProp,
  numProp,
  resolveBlockImage,
  safeExternalHref,
  strProp,
} from './types'

export { ImageGalleryBlock } from './image-gallery-block'

export function ImageBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const src = resolveBlockImage(p.imageFile ?? p.file) || resolveBlockImage(p.src ?? p.url)
  if (!src) return null

  const caption = strProp(p, 'caption')
  const alt = strProp(p, 'alt') || caption || '图片'
  const href = safeExternalHref(strProp(p, 'link') || strProp(p, 'href'))
  const maxWidth = imageSize(p.maxWidth)
  const maxHeight = imageSize(p.maxHeight)
  const constrained = Boolean(maxWidth || maxHeight)
  const shape = strProp(p, 'shape')
  const radius =
    shape === 'square'
      ? 'rounded-none'
      : shape === 'circle'
        ? 'rounded-full'
        : 'rounded-[var(--radius)]'
  const imageClass = cn(
    'mx-auto block h-auto max-w-full max-h-[var(--vtsuru-block-image-height,none)]',
    constrained ? 'w-auto' : 'w-full',
    shape === 'circle' ? 'object-cover' : 'object-contain',
    radius,
  )

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      className={
        constrained
          ? 'mx-auto h-auto w-fit max-w-[min(100%,var(--vtsuru-block-image-width,100%))]'
          : undefined
      }
      contentClassName="p-0"
      style={
        {
          '--vtsuru-block-image-width': maxWidth,
          '--vtsuru-block-image-height': maxHeight,
        } as CSSProperties
      }
    >
      <figure className="m-0 min-w-0">
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="block"
          >
            <img
              src={src}
              alt={alt}
              loading="lazy"
              className={imageClass}
            />
          </a>
        ) : (
          <ZoomableImage
            src={src}
            alt={alt}
            caption={caption}
            imgClassName={imageClass}
            className={cn('h-auto!', radius)}
          />
        )}
        {caption && (
          <figcaption className="p-2 text-center text-xs text-muted-foreground">
            {caption}
          </figcaption>
        )}
      </figure>
    </BlockCard>
  )
}

export function QrCodeBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '扫码访问')
  const value =
    strProp(p, 'value') ||
    strProp(p, 'url') ||
    strProp(p, 'content') ||
    (typeof window !== 'undefined' ? window.location.href : '')
  const description = strProp(p, 'description')
  const size = Math.min(260, Math.max(96, numProp(p, 'size', 160)))

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
    >
      <div className="flex-col-center gap-2.5 text-center">
        {title && <div className="text-sm font-semibold text-foreground">{title}</div>}
        <QrCodeCanvas
          value={value}
          size={size}
          alt={title}
        />
        {description && <p className="m-0 max-w-xs text-xs text-muted-foreground">{description}</p>}
      </div>
    </BlockCard>
  )
}

const ALLOWED_EMBED_HOSTS = [
  'player.bilibili.com',
  'music.163.com',
  'www.youtube.com',
  'youtube.com',
  'open.spotify.com',
]

function resolveEmbedUrl(raw: string): string | null {
  const safe = safeExternalHref(raw)
  if (!safe) return null
  try {
    const parsed = new URL(safe)
    if (
      ALLOWED_EMBED_HOSTS.some(
        (host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`),
      )
    ) {
      return parsed.toString()
    }
  } catch {
    return null
  }
  return null
}

export function EmbedBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '嵌入内容')
  const rawUrl = strProp(p, 'url') || strProp(p, 'src')
  const height = Math.min(720, Math.max(160, numProp(p, 'height', 360)))
  const safeEmbed = resolveEmbedUrl(rawUrl)
  const safeLink = safeExternalHref(rawUrl)

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={title ? <div className="text-sm font-semibold">{title}</div> : undefined}
    >
      {safeEmbed ? (
        <iframe
          src={safeEmbed}
          sandbox="allow-scripts allow-same-origin allow-popups"
          referrerPolicy="no-referrer"
          className="block w-full rounded-md border-0 bg-muted"
          style={{ height: `${height}px` }}
          aria-label={title}
        />
      ) : safeLink ? (
        <div className="flex-between gap-2 rounded-md border border-border bg-muted/40 p-3 text-xs">
          <span className="truncate text-muted-foreground">{safeLink}</span>
          <a
            href={safeLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline"
          >
            <span>打开链接</span>
            <ExternalLink className="size-3" />
          </a>
        </div>
      ) : (
        <Empty title="未提供有效的嵌入地址" />
      )}
    </BlockCard>
  )
}

export function MusicPlayerBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '精选音频')
  const artist = strProp(p, 'artist') || strProp(p, 'subtitle')
  const audioUrl = resolveBlockImage(p.audioFile ?? p.src ?? p.url)
  const coverUrl = resolveBlockImage(p.coverFile ?? p.cover)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)

  const togglePlay = () => {
    const audio = audioRef.current
    if (!audio) return
    if (playing) {
      audio.pause()
      setPlaying(false)
    } else {
      void audio
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false))
    }
  }

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
    >
      <div className="flex items-center gap-3">
        <div className="flex-center size-12 shrink-0 overflow-hidden rounded-md border border-border bg-muted">
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={title}
              className="h-full w-full object-cover"
            />
          ) : (
            <Music2 className="size-5 text-primary" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-foreground">{title}</div>
          {artist && <div className="truncate text-xs text-muted-foreground">{artist}</div>}
        </div>
        {audioUrl ? (
          <>
            <audio
              ref={audioRef}
              src={audioUrl}
              onEnded={() => setPlaying(false)}
              preload="none"
            />
            <Button
              variant="default"
              size="icon-sm"
              aria-label={playing ? '暂停' : '播放'}
              onClick={togglePlay}
            >
              {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
            </Button>
          </>
        ) : (
          <span className="text-xs text-muted-foreground">未配置音频</span>
        )}
      </div>
    </BlockCard>
  )
}

export function VoiceBoardBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '语音按钮板')
  const items =
    arrProp<Record<string, unknown>>(p, 'items').length > 0
      ? arrProp<Record<string, unknown>>(p, 'items')
      : arrProp<Record<string, unknown>>(p, 'voices')
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [activeIdx, setActiveIdx] = useState<number | null>(null)

  const playVoice = (idx: number, src: string) => {
    if (!src) return
    if (audioRef.current) {
      audioRef.current.pause()
    }
    const audio = new Audio(src)
    audioRef.current = audio
    setActiveIdx(idx)
    audio.onended = () => setActiveIdx((cur) => (cur === idx ? null : cur))
    void audio.play().catch(() => setActiveIdx(null))
  }

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Volume2 className="size-4 text-primary" />
          <span>{title}</span>
        </div>
      }
    >
      {items.length === 0 ? (
        <Empty title="暂未配置语音条目" />
      ) : (
        <div className="flex flex-wrap gap-2">
          {items.map((item, idx) => {
            const label = strProp(item, 'label') || strProp(item, 'name') || `语音 ${idx + 1}`
            const src = resolveBlockImage(item.audioFile ?? item.file ?? item.src ?? item.url)
            const isPlaying = activeIdx === idx
            return (
              <Button
                key={idx}
                variant={isPlaying ? 'default' : 'outline'}
                disabled={!src}
                onClick={() => playVoice(idx, src)}
              >
                <Volume2 className="size-3.5" />
                <span>{label}</span>
              </Button>
            )
          })}
        </div>
      )}
    </BlockCard>
  )
}
