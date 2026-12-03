import { DEFAULT_API_ORIGINS, getDefaultApiEndpoints } from '@vtsuru/api'
import { pngtuberAccessoryTransform } from '@vtsuru/shared'
import { cn } from '@vtsuru/ui/lite'
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'

import type { PngtuberExpressionSpec } from './pngtuber-widget'

const HOSTED_PATH = /^\/api\/obs-store\/pngtuber\/assets\/\d+\/[\w-]+$/
const SLOTS = [
  'idleImage',
  'speakingImage',
  'idleBlinkImage',
  'speakingBlinkImage',
  'shoutImage',
] as const

type Accessory = PngtuberExpressionSpec['accessories'][number]
interface Layer {
  key: string
  src: string
  name: string
  accessory?: Accessory
}

function hostedAsset(raw: string): URL | undefined {
  const origin = getDefaultApiEndpoints().origin
  const url = URL.parse(raw, window.location.href)
  if (!url) return
  if (!HOSTED_PATH.test(url.pathname)) return
  if (raw.startsWith('/api/')) return new URL(raw, origin)
  const isApiOrigin = [origin, ...Object.values(DEFAULT_API_ORIGINS)].some(
    (candidate) => new URL(candidate).origin === url.origin,
  )
  if (isApiOrigin) return url
}

function assetSource(raw: string, mode: PngtuberExpressionSpec['playback'], activation?: string) {
  const hosted = hostedAsset(raw)
  if (mode === 'continue') return hosted?.href ?? raw
  if (!hosted || !activation) return ''
  if (mode === 'once') hosted.searchParams.set('once', 'true')
  else hosted.searchParams.delete('once')
  hosted.searchParams.set('_play', activation)
  return hosted.href
}

function usePlaybackSources(expression: PngtuberExpressionSpec, active: string[]) {
  const [session] = useState(() => crypto.randomUUID())
  const [playback, setPlayback] = useState({
    scope: '',
    signature: '',
    sequence: 0,
    urls: new Map<string, string>(),
  })
  const scope =
    expression.playback === 'continue' ? '' : JSON.stringify([expression.id, expression.playback])
  const signature = scope ? JSON.stringify(active) : ''
  if (scope === playback.scope && signature === playback.signature) return playback.urls

  const sequence = playback.sequence + 1
  const previous = scope === playback.scope ? playback.urls : undefined
  const urls = new Map(
    scope ? active.map((src) => [src, previous?.get(src) ?? `${session}-${sequence}`]) : [],
  )
  setPlayback({ scope, signature, sequence, urls })
  return urls
}

function getLayers(expression: PngtuberExpressionSpec, activations?: Map<string, string>): Layer[] {
  function layer(raw: string, name: string, accessory?: Accessory): Layer[] {
    const src = assetSource(raw, expression.playback, activations?.get(raw))
    if (!src) return []
    return [
      { key: JSON.stringify([expression.id, accessory?.id ?? null, src]), src, name, accessory },
    ]
  }
  return [
    ...Array.from(new Set(SLOTS.map((slot) => expression[slot]).filter(Boolean))).flatMap((raw) =>
      layer(raw, expression.name),
    ),
    ...expression.accessories.flatMap((item) => layer(item.image, item.name, item)),
  ]
}

function useDecodedFrame(desired: Layer[], duration: number, pending: boolean) {
  const images = useRef(new Map<string, HTMLImageElement>())
  const [shown, setShown] = useState<Layer[]>([])
  const [outgoing, setOutgoing] = useState<Layer[]>([])
  const [error, setError] = useState('')
  const signature = JSON.stringify(desired.map((layer) => layer.key))
  const prepare = useEffectEvent(async (signal: AbortSignal) => {
    const ready = await Promise.all(
      desired.map(async (layer) => {
        try {
          await images.current.get(layer.key)!.decode()
          return layer
        } catch {
          return undefined
        }
      }),
    )
    if (signal.aborted) return
    if (desired.length > 0 && !ready[0]) {
      setError('立绘素材加载失败')
      return
    }
    setError(ready.includes(undefined) ? '部分配饰加载失败' : '')
    setOutgoing(duration > 0 ? shown : [])
    setShown(ready.filter((layer): layer is Layer => Boolean(layer)))
  })

  useEffect(() => {
    if (pending) return
    const request = new AbortController()
    void prepare(request.signal)
    return () => request.abort()
  }, [signature, pending])

  useEffect(() => {
    if (!outgoing.length) return
    const timer = window.setTimeout(() => setOutgoing([]), duration)
    return () => window.clearTimeout(timer)
  }, [duration, outgoing])

  return { images, shown, outgoing, error }
}

interface LayerProps {
  expressions: PngtuberExpressionSpec[]
  expression: PngtuberExpressionSpec
  selected: string
  base: string
  speaking: boolean
  duration: number
  pixelated: boolean
  fallback: ReactNode
  onError?: (error: string) => void
}

export function PngtuberLayers({
  expressions,
  expression,
  selected,
  base,
  speaking,
  duration,
  pixelated,
  fallback,
  onError,
}: LayerProps) {
  const accessories = expression.accessories.filter(
    (item) => item.visible === 'always' || item.visible === (speaking ? 'speaking' : 'idle'),
  )
  // Keep the open-eye frame activated while the blink image is visible.
  const active = Array.from(
    new Set([selected, base, ...accessories.map((item) => item.image)].filter(Boolean)),
  )
  const activations = usePlaybackSources(expression, active)
  const selectedSource =
    selected && assetSource(selected, expression.playback, activations?.get(selected))
  const desired = selectedSource
    ? getLayers(expression, activations).filter((layer) =>
        layer.accessory ? accessories.includes(layer.accessory) : layer.src === selectedSource,
      )
    : []
  const unsupported = Boolean(
    selected && expression.playback !== 'continue' && !hostedAsset(selected),
  )
  const { images, shown, outgoing, error } = useDecodedFrame(
    desired,
    duration,
    Boolean(selected && !desired.length),
  )
  const assetError = unsupported ? '外链素材仅支持继续播放，重播或播放一次需要先上传素材' : error
  useEffect(() => onError?.(assetError), [assetError, onError])
  const painted = new Set(shown.map((layer) => layer.key))
  const layers = new Map<string, Layer>()
  for (const layer of [
    ...outgoing,
    ...shown,
    ...expressions.flatMap((item) =>
      getLayers(item, item.id === expression.id ? activations : undefined),
    ),
  ]) {
    layers.set(layer.key, layer)
  }

  return (
    <>
      {!shown.length && fallback}
      {Array.from(layers.values(), (layer) => {
        const visible = painted.has(layer.key)
        const item = layer.accessory
        const style: CSSProperties = { transitionDuration: `${duration}ms` }
        if (item) {
          style.zIndex = item.front ? 3 : 1
          style.transform = pngtuberAccessoryTransform(item)
        }
        return (
          <img
            key={layer.key}
            ref={(node) => {
              if (node) images.current.set(layer.key, node)
              else images.current.delete(layer.key)
            }}
            src={layer.src}
            alt={layer.name}
            draggable={false}
            aria-hidden={!visible}
            className={cn(
              'pointer-events-none absolute inset-0 z-[2] size-full origin-bottom object-contain object-bottom transition-opacity ease-linear motion-reduce:transition-none',
              visible ? 'opacity-100' : 'opacity-0',
              pixelated && '[image-rendering:pixelated]',
            )}
            style={style}
          />
        )
      })}
    </>
  )
}
