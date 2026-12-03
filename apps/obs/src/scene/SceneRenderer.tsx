import {
  buildMaskClipPath,
  buildMaskShapePath,
  resolveSlotRenderLayerIds,
  type GroupLayer,
  type IframeLayer,
  type ImageLayer,
  type MarqueeLayer,
  type ObsModuleLayer,
  type ObsSceneDocument,
  type ObsSceneLayer,
  type ObsSceneTransition,
  type ShapeLayer,
  type SlideshowLayer,
  type TextLayer,
  type VideoLayer,
  type VtsuruWidgetLayer,
} from '@vtsuru/scene-core/obs-scene'
import { acquireGoogleFont, getGoogleFontFamilyCss, isSafeHttpUrl } from '@vtsuru/shared'
import { cn } from '@vtsuru/ui/lite'
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'

import { useObsRunning } from '../obs-layout'
import { ObsWidgetEmbed } from '../widgets/ObsWidgetHost'
import { VfxLayerView } from './VfxLayerView'

const LiveRequestPage = lazy(() => import('../pages/LiveRequestPage'))
const MusicRequestPage = lazy(() => import('../pages/MusicRequestPage'))
const QueuePage = lazy(() => import('../pages/QueuePage'))
const LiveLotteryPage = lazy(() => import('../pages/LiveLotteryPage'))
const DanmakuVotePage = lazy(() => import('../pages/DanmakuVotePage'))
const QuestionDisplayPage = lazy(() => import('../pages/QuestionDisplayPage'))

function isSafeMediaSrc(url: string): boolean {
  const trimmed = url.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return true
  return isSafeHttpUrl(trimmed)
}

function getTransitionClass(transition?: ObsSceneTransition): string {
  switch (transition) {
    case 'fade':
      return 'obs-anim-fade'
    case 'slide-up':
      return 'obs-anim-slide-up'
    case 'scale':
      return 'obs-anim-scale'
    default:
      return ''
  }
}

function getObjectFitClass(fit: 'contain' | 'cover' | 'fill'): string {
  if (fit === 'contain') return 'object-contain'
  if (fit === 'fill') return 'object-fill'
  return 'object-cover'
}

function TextLayerView({ layer }: { layer: TextLayer }) {
  const { text } = layer

  useEffect(() => {
    if (!text.fontFamily) return
    return acquireGoogleFont(text.fontFamily)
  }, [text.fontFamily])

  const fontCss = text.fontFamily ? getGoogleFontFamilyCss(text.fontFamily) : undefined
  const alignClass =
    text.align === 'center' ? 'text-center' : text.align === 'right' ? 'text-right' : 'text-left'

  return (
    <div
      className={cn('flex size-full items-center whitespace-pre-wrap break-words', alignClass)}
      style={{
        fontFamily: fontCss,
        fontSize: text.fontSize,
        fontWeight: text.fontWeight,
        color: text.color,
        lineHeight: text.lineHeight,
        WebkitTextStroke:
          text.strokeWidth > 0 ? `${text.strokeWidth}px ${text.strokeColor}` : undefined,
        textShadow: layer.disableShadow ? 'none' : text.shadow || undefined,
        backgroundColor: text.backgroundColor || undefined,
        padding: text.padding > 0 ? text.padding : undefined,
      }}
    >
      <span className="w-full">{text.content}</span>
    </div>
  )
}

function ShapeLayerView({ layer }: { layer: ShapeLayer }) {
  const { shape } = layer
  const blur = shape.backdropBlur > 0 ? `blur(${shape.backdropBlur}px)` : undefined
  const customMask = Boolean(layer.maskShape && layer.maskShape !== 'none')
  const maskPath = customMask
    ? buildMaskShapePath(layer.maskShape, layer.width, layer.height, layer.borderRadius ?? 0)
    : ''

  return (
    <div
      className="relative size-full"
      style={{
        backgroundColor: shape.fill || undefined,
        borderColor: !customMask && shape.borderWidth > 0 ? shape.borderColor : undefined,
        borderWidth: !customMask && shape.borderWidth > 0 ? shape.borderWidth : undefined,
        borderStyle: !customMask && shape.borderWidth > 0 ? 'solid' : undefined,
        borderRadius: !customMask && layer.borderRadius ? `${layer.borderRadius}px` : undefined,
        backdropFilter: blur,
        WebkitBackdropFilter: blur,
      }}
    >
      {customMask && maskPath && shape.borderWidth > 0 ? (
        <svg
          className="pointer-events-none absolute inset-0 size-full"
          viewBox={`0 0 ${Math.max(1, layer.width)} ${Math.max(1, layer.height)}`}
          preserveAspectRatio="none"
        >
          <path
            d={maskPath}
            fill="none"
            stroke={shape.borderColor}
            strokeWidth={shape.borderWidth * 2}
            strokeLinejoin="round"
          />
        </svg>
      ) : null}
    </div>
  )
}

function ImageLayerView({ layer }: { layer: ImageLayer }) {
  if (!isSafeMediaSrc(layer.image.url)) return null
  return (
    <img
      src={layer.image.url}
      alt={layer.name}
      className={cn('block size-full select-none', getObjectFitClass(layer.image.objectFit))}
      draggable={false}
    />
  )
}

function VideoLayerView({ layer }: { layer: VideoLayer }) {
  if (!isSafeMediaSrc(layer.video.url)) return null
  return (
    <video
      src={layer.video.url}
      autoPlay
      playsInline
      loop={layer.video.loop !== false}
      muted={layer.video.muted !== false}
      className={cn('block size-full', getObjectFitClass(layer.video.objectFit))}
    />
  )
}

function MarqueeLayerView({ layer }: { layer: MarqueeLayer }) {
  const { marquee } = layer
  const running = useObsRunning()
  const trackRef = useRef<HTMLDivElement | null>(null)
  const primaryRef = useRef<HTMLDivElement | null>(null)

  const isVertical = marquee.direction === 'up' || marquee.direction === 'down'
  const isReverse = marquee.direction === 'right' || marquee.direction === 'down'

  useEffect(() => {
    if (!marquee.fontFamily) return
    return acquireGoogleFont(marquee.fontFamily)
  }, [marquee.fontFamily])

  useEffect(() => {
    const track = trackRef.current
    const primary = primaryRef.current
    if (!track || !primary) return

    let offset = 0
    let rafId = 0
    let lastTs = 0
    const pxPerSec = Math.max(0, marquee.speed || 48)

    const tick = (ts: number) => {
      if (!lastTs) lastTs = ts
      const dt = Math.min(0.1, (ts - lastTs) / 1000)
      lastTs = ts

      if (running && pxPerSec > 0) {
        const size = isVertical ? primary.scrollHeight : primary.scrollWidth
        const cycle = Math.max(1, size + (marquee.gap || 0))
        offset = (offset + pxPerSec * dt) % cycle
        const signed = isReverse ? offset - cycle : -offset
        track.style.transform = isVertical
          ? `translate3d(0, ${signed.toFixed(2)}px, 0)`
          : `translate3d(${signed.toFixed(2)}px, 0, 0)`
      }
      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [isReverse, isVertical, marquee.gap, marquee.speed, running])

  const fontCss = marquee.fontFamily ? getGoogleFontFamilyCss(marquee.fontFamily) : undefined
  const textItems = marquee.items
    .filter((item) => item.trim() !== '')
    .map((text, n) => ({ key: `${text}-${n}`, text }))
  const imageItems = marquee.images.filter((img) => isSafeMediaSrc(img.url))

  const renderGroup = (keyPrefix: string) => (
    <div
      className={cn(
        'flex shrink-0 items-center',
        isVertical ? 'flex-col' : 'flex-row whitespace-nowrap',
      )}
      style={{ gap: marquee.gap }}
    >
      {marquee.mode === 'image'
        ? imageItems.map((img) => (
            <img
              key={`${keyPrefix}-${img.id}`}
              src={img.url}
              alt={img.label ?? ''}
              className="shrink-0 object-contain"
              style={{
                height: marquee.imageHeight || 48,
                borderRadius: marquee.imageRadius || 0,
              }}
            />
          ))
        : textItems.map((entry) => (
            <span
              key={`${keyPrefix}-${entry.key}`}
              className="inline-flex items-center"
            >
              <span>{entry.text}</span>
              {marquee.separator ? (
                <span
                  className="opacity-65"
                  style={{ marginLeft: marquee.gap }}
                >
                  {marquee.separator}
                </span>
              ) : null}
            </span>
          ))}
    </div>
  )

  return (
    <div
      className="flex size-full items-center overflow-hidden"
      style={{
        backgroundColor: marquee.backgroundColor || undefined,
        padding: marquee.padding > 0 ? marquee.padding : undefined,
        fontFamily: fontCss,
        fontSize: marquee.fontSize,
        fontWeight: marquee.fontWeight,
        color: marquee.color,
        WebkitTextStroke:
          marquee.strokeWidth > 0 ? `${marquee.strokeWidth}px ${marquee.strokeColor}` : undefined,
        textShadow: marquee.shadow || undefined,
      }}
    >
      <div
        ref={trackRef}
        className={cn(
          'flex shrink-0 will-change-transform',
          isVertical ? 'w-full flex-col' : 'flex-row items-center',
        )}
        style={{ gap: marquee.gap }}
      >
        <div
          ref={primaryRef}
          className="contents"
        >
          {renderGroup('a')}
        </div>
        {renderGroup('b')}
      </div>
    </div>
  )
}

function SlideshowLayerView({ layer }: { layer: SlideshowLayer }) {
  const { slideshow } = layer
  const running = useObsRunning()
  const images = slideshow.images.filter((img) => isSafeMediaSrc(img.url))
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (images.length <= 1) return
    const intervalMs = Math.max(1000, Math.round((slideshow.intervalSec || 5) * 1000))
    const timer = window.setInterval(() => {
      if (!running) return
      setIndex((prev) => (prev + 1) % images.length)
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [images.length, running, slideshow.intervalSec])

  if (images.length === 0) return null
  const currentIdx = index % images.length
  const fitClass = getObjectFitClass(slideshow.objectFit)

  return (
    <div
      className="relative size-full overflow-hidden"
      style={{ backgroundColor: slideshow.backgroundColor || undefined }}
    >
      {images.map((img, idx) => {
        const isCurrent = idx === currentIdx
        const slideOffset =
          slideshow.transition === 'slide' ? (isCurrent ? 0 : idx < currentIdx ? -100 : 100) : 0
        return (
          <img
            key={img.id || img.url}
            src={img.url}
            alt={img.label ?? ''}
            className={cn(
              'absolute inset-0 size-full',
              fitClass,
              slideshow.transition === 'fade' && 'transition-opacity duration-300 ease-out',
              slideshow.transition === 'slide' &&
                'transition-[transform,opacity] duration-300 ease-out',
            )}
            style={{
              opacity: isCurrent ? 1 : 0,
              transform:
                slideshow.transition === 'slide' ? `translate3d(${slideOffset}%, 0, 0)` : undefined,
            }}
          />
        )
      })}
      {slideshow.showDots && images.length > 1 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center gap-1.5">
          {images.map((img, idx) => (
            <span
              key={`dot-${img.id || img.url}`}
              className={cn(
                'h-1.5 rounded-full transition-all duration-200',
                idx === currentIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/45',
              )}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function IframeLayerView({ layer }: { layer: IframeLayer }) {
  if (!isSafeHttpUrl(layer.iframe.url)) return null
  return (
    // 外部网页嵌入层需允许同源存储/脚本交互
    // oxlint-disable-next-line react/iframe-missing-sandbox
    <iframe
      src={layer.iframe.url}
      sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
      referrerPolicy="no-referrer"
      className={cn(
        'size-full border-0 bg-transparent',
        layer.iframe.interactable ? 'pointer-events-auto' : 'pointer-events-none',
      )}
      allow="autoplay; fullscreen"
    />
  )
}

function ObsModuleLayerView({
  layer,
  ownerUserId,
  authToken,
  demoMode,
}: {
  layer: ObsModuleLayer
  ownerUserId?: number
  authToken?: string
  demoMode?: boolean
}) {
  const mod = layer.module
  const params = new URLSearchParams()

  if (ownerUserId && ownerUserId > 0) params.set('id', String(ownerUserId))
  if (authToken) params.set('token', authToken)
  if (mod.style) params.set('style', mod.style)
  if (mod.speedMultiplier !== undefined) params.set('speed', String(mod.speedMultiplier))
  if (mod.maxDisplay !== undefined) params.set('max', String(mod.maxDisplay))
  if (mod.lotteryMode) params.set('mode', mod.lotteryMode)
  if (mod.voteLayout) params.set('layout', mod.voteLayout)
  if (mod.voteFontFamily) params.set('fontFamily', mod.voteFontFamily)
  if (mod.voteShowResults !== undefined) params.set('showResults', mod.voteShowResults ? '1' : '0')

  if (mod.moduleId === 'danmuji') {
    const dmParams = new URLSearchParams()
    if (authToken) dmParams.set('token', authToken)
    else if (demoMode) dmParams.set('demo', '1')
    if (mod.danmujiPreset) dmParams.set('preset', mod.danmujiPreset)
    if (mod.danmujiFontSize) dmParams.set('fontSize', String(mod.danmujiFontSize))
    if (mod.danmujiFontFamily) dmParams.set('fontFamily', mod.danmujiFontFamily)
    if (mod.danmujiOpacity !== undefined) dmParams.set('opacity', String(mod.danmujiOpacity))
    if (mod.danmujiReverse) dmParams.set('reverse', '1')
    if (mod.danmujiPinned !== undefined) dmParams.set('pinned', mod.danmujiPinned ? '1' : '0')
    if (mod.danmujiAutoHide) dmParams.set('autoHide', String(mod.danmujiAutoHide))
    if (mod.danmujiPinnedMinPrice !== undefined) {
      dmParams.set('pinnedMinPrice', String(mod.danmujiPinnedMinPrice))
    }
    return (
      // 同源 /obs/danmuji 需要 BroadcastChannel 与 Web Locks 选举，无法以 opaque origin 隔离
      // oxlint-disable-next-line react/iframe-missing-sandbox
      <iframe
        src={`/obs/danmuji?${dmParams.toString()}`}
        className="pointer-events-none size-full border-0 bg-transparent"
      />
    )
  }

  return (
    <Suspense fallback={null}>
      {mod.moduleId === 'music-request' ? (
        <MusicRequestPage
          params={params}
          embedded
        />
      ) : mod.moduleId === 'live-request' ? (
        <LiveRequestPage
          params={params}
          mode="active"
          embedded
        />
      ) : mod.moduleId === 'live-request-today' ? (
        <LiveRequestPage
          params={params}
          mode="today"
          embedded
        />
      ) : mod.moduleId === 'queue' ? (
        <QueuePage
          params={params}
          embedded
        />
      ) : mod.moduleId === 'live-lottery' ? (
        <LiveLotteryPage
          params={params}
          embedded
        />
      ) : mod.moduleId === 'question-display' ? (
        <QuestionDisplayPage
          params={params}
          embedded
        />
      ) : (
        <DanmakuVotePage
          params={params}
          embedded
        />
      )}
    </Suspense>
  )
}

function VtsuruWidgetLayerView({
  layer,
  ownerUserId,
  demoMode,
}: {
  layer: VtsuruWidgetLayer
  ownerUserId?: number
  demoMode?: boolean
}) {
  const { widget } = layer
  return (
    <ObsWidgetEmbed
      widgetId={widget.componentId}
      userId={ownerUserId ? String(ownerUserId) : ''}
      channel={widget.channelId || 'default'}
      scaleMode={widget.scaleMode}
      gamepadParams={widget.gamepadParams}
      mock={demoMode}
      embedded
    />
  )
}

interface LayerNodeProps {
  layer: ObsSceneLayer
  doc: ObsSceneDocument
  zIndex: number
  layerVisibilityOverride?: Readonly<Record<string, boolean>>
  ownerUserId?: number
  authToken?: string
  demoMode?: boolean
  mode: 'edit' | 'preview' | 'live'
  visitedIds: ReadonlySet<string>
}

function SceneLayerNode({
  layer,
  doc,
  zIndex,
  layerVisibilityOverride,
  ownerUserId,
  authToken,
  demoMode,
  mode,
  visitedIds,
}: LayerNodeProps) {
  const effectiveVisible = layerVisibilityOverride?.[layer.id] ?? layer.visible
  if (!effectiveVisible) return null

  // OBS 原生源在 live 模式下由 OBS 客户端原生合成，Web 叠层透明跳过
  if (layer.type === 'obs-source') {
    if (mode === 'live') return null
    return (
      <div
        className="pointer-events-none absolute left-0 top-0 flex items-center justify-center rounded-lg border-2 border-dashed border-sky-400/60 bg-sky-500/10 text-xs font-semibold text-sky-200"
        style={{
          width: layer.width,
          height: layer.height,
          opacity: layer.opacity,
          zIndex,
          transform: `translate3d(${layer.x}px, ${layer.y}px, 0) rotate(${layer.rotation}deg)`,
        }}
      >
        <span>OBS 源 · {layer.obsSource.sourceName || layer.obsSource.role}</span>
      </div>
    )
  }

  const crop = layer.crop
  const cropClipPath =
    crop && (crop.top > 0 || crop.right > 0 || crop.bottom > 0 || crop.left > 0)
      ? `inset(${crop.top}px ${crop.right}px ${crop.bottom}px ${crop.left}px)`
      : undefined
  const maskClipPath = buildMaskClipPath(
    layer.maskShape,
    layer.width,
    layer.height,
    layer.borderRadius ?? 0,
  )

  const renderContent = () => {
    switch (layer.type) {
      case 'vtsuru-widget':
        return (
          <VtsuruWidgetLayerView
            layer={layer}
            ownerUserId={ownerUserId}
            demoMode={demoMode}
          />
        )
      case 'obs-module':
        return (
          <ObsModuleLayerView
            layer={layer}
            ownerUserId={ownerUserId}
            authToken={authToken}
            demoMode={demoMode}
          />
        )
      case 'vfx':
        return (
          <VfxLayerView
            layer={layer}
            mode={mode}
          />
        )
      case 'marquee':
        return <MarqueeLayerView layer={layer} />
      case 'slideshow':
        return <SlideshowLayerView layer={layer} />
      case 'image':
        return <ImageLayerView layer={layer} />
      case 'video':
        return <VideoLayerView layer={layer} />
      case 'text':
        return <TextLayerView layer={layer} />
      case 'shape':
        return <ShapeLayerView layer={layer} />
      case 'iframe':
        return <IframeLayerView layer={layer} />
      case 'group':
        return (
          <GroupLayerView
            layer={layer}
            doc={doc}
            layerVisibilityOverride={layerVisibilityOverride}
            ownerUserId={ownerUserId}
            authToken={authToken}
            demoMode={demoMode}
            mode={mode}
            visitedIds={visitedIds}
          />
        )
    }
  }

  const frameStyle: CSSProperties = {
    width: layer.width,
    height: layer.height,
    opacity: layer.opacity,
    zIndex,
    transform: `translate3d(${layer.x}px, ${layer.y}px, 0) rotate(${layer.rotation}deg)`,
    borderRadius: !maskClipPath && layer.borderRadius ? `${layer.borderRadius}px` : undefined,
    clipPath: maskClipPath ?? cropClipPath,
  }

  const innerMaskStyle: CSSProperties | undefined =
    maskClipPath && cropClipPath ? { clipPath: cropClipPath } : undefined

  return (
    <div
      data-layer-id={layer.id}
      data-layer-type={layer.type}
      className={cn(
        'absolute left-0 top-0 origin-center will-change-transform',
        layer.type === 'group' && !layer.group.clipContent ? 'overflow-visible' : 'overflow-hidden',
      )}
      style={frameStyle}
    >
      {innerMaskStyle ? (
        <div
          className="size-full"
          style={innerMaskStyle}
        >
          {renderContent()}
        </div>
      ) : (
        renderContent()
      )}
    </div>
  )
}

function GroupLayerView({
  layer,
  doc,
  layerVisibilityOverride,
  ownerUserId,
  authToken,
  demoMode,
  mode,
  visitedIds,
}: {
  layer: GroupLayer
  doc: ObsSceneDocument
  layerVisibilityOverride?: Readonly<Record<string, boolean>>
  ownerUserId?: number
  authToken?: string
  demoMode?: boolean
  mode: 'edit' | 'preview' | 'live'
  visitedIds: ReadonlySet<string>
}) {
  if (visitedIds.has(layer.id)) return null
  const nextVisited = new Set(visitedIds)
  nextVisited.add(layer.id)

  return (
    <div
      className={cn(
        'relative size-full',
        layer.group.clipContent ? 'overflow-hidden' : 'overflow-visible',
      )}
    >
      {layer.group.childIds.map((childId, idx) => {
        const child = doc.layers[childId]
        if (!child) return null
        return (
          <SceneLayerNode
            key={child.id}
            layer={child}
            doc={doc}
            zIndex={idx + 1}
            layerVisibilityOverride={layerVisibilityOverride}
            ownerUserId={ownerUserId}
            authToken={authToken}
            demoMode={demoMode}
            mode={mode}
            visitedIds={nextVisited}
          />
        )
      })}
    </div>
  )
}

export interface SceneRendererProps {
  doc: ObsSceneDocument
  activeSceneId: string
  slot?: string
  layerVisibilityOverride?: Readonly<Record<string, boolean>>
  ownerUserId?: number
  authToken?: string
  demoMode?: boolean
  mode?: 'edit' | 'preview' | 'live'
}

export function SceneRenderer({
  doc,
  activeSceneId,
  slot,
  layerVisibilityOverride,
  ownerUserId,
  authToken,
  demoMode = false,
  mode = 'live',
}: SceneRendererProps) {
  const effectiveSceneId = doc.scenes[activeSceneId] ? activeSceneId : doc.activeSceneId
  const activeScene = doc.scenes[effectiveSceneId]
  const { sceneLayerIds, globalLayerIds } = resolveSlotRenderLayerIds(doc, effectiveSceneId, slot)
  const transitionClass = getTransitionClass(activeScene?.transition)
  const emptyVisited = new Set<string>()

  const hasCustomBg = mode !== 'live' && !slot && Boolean(doc.canvas.background)

  return (
    <div
      className="relative size-full overflow-hidden"
      style={hasCustomBg ? { background: doc.canvas.background } : undefined}
    >
      <div
        key={effectiveSceneId}
        className={cn('absolute inset-0', transitionClass)}
      >
        {sceneLayerIds.map((layerId, idx) => {
          const layer = doc.layers[layerId]
          if (!layer) return null
          return (
            <SceneLayerNode
              key={layer.id}
              layer={layer}
              doc={doc}
              zIndex={idx + 1}
              layerVisibilityOverride={layerVisibilityOverride}
              ownerUserId={ownerUserId}
              authToken={authToken}
              demoMode={demoMode}
              mode={mode}
              visitedIds={emptyVisited}
            />
          )
        })}
      </div>

      {globalLayerIds.map((layerId, idx) => {
        const layer = doc.layers[layerId]
        if (!layer) return null
        return (
          <SceneLayerNode
            key={`global-${layer.id}`}
            layer={layer}
            doc={doc}
            zIndex={1000 + idx}
            layerVisibilityOverride={layerVisibilityOverride}
            ownerUserId={ownerUserId}
            authToken={authToken}
            demoMode={demoMode}
            mode={mode}
            visitedIds={emptyVisited}
          />
        )
      })}
    </div>
  )
}
