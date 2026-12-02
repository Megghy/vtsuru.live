import {
  buildObsFilterPayloads,
  getMaskClipPath,
  OBS_MODULE_LIST,
  type ObsNativeFilterConfig,
  type ObsSceneDocument,
  type ObsSceneLayer,
} from '@vtsuru/scene-core/obs-scene'
import { Badge } from '@vtsuru/ui'
import {
  Box,
  Film,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  Layers,
  Monitor,
  ScrollText,
  Sparkles,
  Tv,
  Video,
} from 'lucide-react'
import Moveable from 'moveable'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { LAYER_TYPE_LABEL_MAP, OBS_SOURCE_ROLES, VFX_PRESET_OPTIONS } from './layerFactories'

interface SceneCanvasProps {
  doc: ObsSceneDocument
  selectedLayerIds: string[]
  zoom: number
  showGrid: boolean
  snapEnabled: boolean
  lockAspect: boolean
  onSelectLayers: (ids: string[]) => void
  onCommitLayerTransform: (
    layerId: string,
    patch: { x?: number; y?: number; width?: number; height?: number; rotation?: number },
  ) => void
  onNudgeSelected: (dx: number, dy: number) => void
  onDeleteSelected: () => void
  onFitZoomComputed?: (fitZoom: number) => void
}

interface MarqueeRect {
  startX: number
  startY: number
  currentX: number
  currentY: number
}

function LayerPreviewBody({ layer }: { layer: ObsSceneLayer }) {
  switch (layer.type) {
    case 'obs-source': {
      const roleMeta = OBS_SOURCE_ROLES.find((r) => r.value === layer.obsSource.role)
      const filters = buildObsFilterPayloads(
        layer.obsSource.filters as ObsNativeFilterConfig | undefined,
      ).filter((f) => f.enabled)
      return (
        <div className="size-full flex flex-col justify-between p-4 border-2 border-dashed border-amber-400/80 bg-slate-950/65 text-slate-100">
          <div className="flex-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Monitor className="size-5 shrink-0 text-amber-400" />
              <span className="text-sm font-semibold truncate">
                {layer.obsSource.sourceName || '未指定 OBS 源'}
              </span>
            </div>
            <Badge
              variant="secondary"
              className="shrink-0"
            >
              {roleMeta?.badge ?? 'OBS'}
            </Badge>
          </div>
          <div className="flex-center flex-col gap-1 text-center opacity-80">
            <span className="text-xs font-medium">OBS 原生源占位（自动切分槽位）</span>
            <span className="text-[11px] text-slate-300">
              {layer.width} × {layer.height}
              {layer.obsSource.syncCrop ? ' · 同步裁切' : ''}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {filters.length > 0 ? (
              filters.map((f) => (
                <Badge
                  key={f.name}
                  variant="outline"
                  className="border-amber-400/60 text-amber-200"
                >
                  {f.name}
                </Badge>
              ))
            ) : (
              <span className="text-[11px] text-slate-400">未启用 [VTsuru] 原生滤镜</span>
            )}
          </div>
        </div>
      )
    }

    case 'obs-module': {
      const meta = OBS_MODULE_LIST.find((m) => m.id === layer.module.moduleId)
      return (
        <div className="size-full flex flex-col justify-between p-4 border border-sky-400/45 bg-slate-900/80 text-slate-100 backdrop-blur-sm">
          <div className="flex-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Tv className="size-4 shrink-0 text-sky-400" />
              <span className="text-sm font-semibold truncate">
                {meta?.name ?? layer.module.moduleId}
              </span>
            </div>
            <Badge variant="secondary">{layer.module.style ?? 'glass'}</Badge>
          </div>
          <div className="space-y-2 my-auto py-3">
            <div className="rounded-md bg-white/8 px-3 py-2 text-xs text-slate-200">
              观众示例：主播好！今天唱什么歌？
            </div>
            <div className="rounded-md bg-sky-500/20 border border-sky-400/30 px-3 py-2 text-xs text-sky-100">
              实时模块渲染区（{meta?.description ?? 'OBS 模块'}）
            </div>
          </div>
          <div className="text-[11px] text-slate-400 flex-between">
            <span>模块 ID: {layer.module.moduleId}</span>
            <span>上限 {layer.module.maxDisplay ?? 20} 条</span>
          </div>
        </div>
      )
    }

    case 'vtsuru-widget':
      return (
        <div className="size-full flex flex-col justify-between p-4 border border-cyan-400/45 bg-slate-900/75 text-slate-100">
          <div className="flex-between gap-2">
            <div className="flex items-center gap-2">
              <Gamepad2 className="size-4 text-cyan-400" />
              <span className="text-sm font-semibold">{layer.name}</span>
            </div>
            <Badge
              variant="outline"
              className="border-cyan-400/50 text-cyan-200"
            >
              {layer.widget.componentId}
            </Badge>
          </div>
          <div className="flex-center gap-3 my-auto">
            <span className="size-10 rounded-full border-2 border-cyan-400/60 flex-center text-xs font-mono">
              L
            </span>
            <span className="px-3 py-1 rounded-md bg-cyan-500/25 border border-cyan-400/40 text-xs font-mono">
              {layer.widget.scaleMode}
            </span>
            <span className="size-10 rounded-full border-2 border-cyan-400/60 flex-center text-xs font-mono">
              R
            </span>
          </div>
          <div className="text-[11px] text-slate-400">
            频道: {layer.widget.channelId || 'default'} · {layer.widget.configMode}
          </div>
        </div>
      )

    case 'text':
      return (
        <div
          className="size-full flex items-center overflow-hidden"
          style={{
            backgroundColor: layer.text.backgroundColor,
            padding: `${layer.text.padding}px`,
            justifyContent:
              layer.text.align === 'center'
                ? 'center'
                : layer.text.align === 'right'
                  ? 'flex-end'
                  : 'flex-start',
          }}
        >
          <span
            className="w-full break-words"
            style={{
              fontFamily: layer.text.fontFamily || undefined,
              fontSize: `${layer.text.fontSize}px`,
              fontWeight: layer.text.fontWeight,
              color: layer.text.color,
              textAlign: layer.text.align,
              lineHeight: layer.text.lineHeight,
              textShadow: layer.text.shadow || undefined,
              WebkitTextStroke:
                layer.text.strokeWidth > 0
                  ? `${layer.text.strokeWidth}px ${layer.text.strokeColor}`
                  : undefined,
            }}
          >
            {layer.text.content || '双击右侧输入文字'}
          </span>
        </div>
      )

    case 'shape':
      return (
        <div
          className="size-full"
          style={{
            backgroundColor: layer.shape.fill,
            borderColor: layer.shape.borderColor,
            borderWidth: `${layer.shape.borderWidth}px`,
            borderStyle: layer.shape.borderWidth > 0 ? 'solid' : 'none',
            backdropFilter:
              layer.shape.backdropBlur > 0 ? `blur(${layer.shape.backdropBlur}px)` : undefined,
          }}
        />
      )

    case 'image':
      return layer.image.url ? (
        <img
          src={layer.image.url}
          alt={layer.name}
          draggable={false}
          className="size-full select-none pointer-events-none"
          style={{ objectFit: layer.image.objectFit }}
        />
      ) : (
        <div className="size-full flex-center flex-col gap-2 bg-slate-900/70 border border-dashed border-slate-500/60 text-slate-300">
          <ImageIcon className="size-7 opacity-70" />
          <span className="text-xs">图片图层（请在右侧填写图片 URL）</span>
        </div>
      )

    case 'video':
      return (
        <div className="size-full flex-center flex-col gap-2 bg-slate-950/80 border border-slate-600/60 text-slate-200">
          <Video className="size-7 text-sky-400" />
          <span className="text-xs font-medium">{layer.name}</span>
          <span className="text-[11px] text-slate-400 max-w-[80%] truncate">
            {layer.video.url || '未设置视频地址'}
          </span>
        </div>
      )

    case 'marquee':
      return (
        <div
          className="size-full flex items-center overflow-hidden"
          style={{
            backgroundColor: layer.marquee.backgroundColor,
            padding: `${layer.marquee.padding}px`,
          }}
        >
          <ScrollText className="size-4 shrink-0 mr-2 text-sky-400" />
          <span
            className="whitespace-nowrap truncate"
            style={{
              fontFamily: layer.marquee.fontFamily || undefined,
              fontSize: `${layer.marquee.fontSize}px`,
              fontWeight: layer.marquee.fontWeight,
              color: layer.marquee.color,
            }}
          >
            {layer.marquee.items.join(layer.marquee.separator || ' · ') || '跑马灯公告内容'}
          </span>
        </div>
      )

    case 'slideshow':
      return (
        <div
          className="size-full flex-center flex-col gap-2 border border-slate-500/50 text-slate-200"
          style={{ backgroundColor: layer.slideshow.backgroundColor }}
        >
          <Film className="size-6 text-indigo-400" />
          <span className="text-xs font-medium">
            轮播相册 · {layer.slideshow.images.length} 张 · {layer.slideshow.intervalSec}s
          </span>
        </div>
      )

    case 'vfx': {
      const presetLabel =
        VFX_PRESET_OPTIONS.find((p) => p.value === layer.vfx.preset.id)?.label ??
        layer.vfx.preset.id
      const isVignette = layer.vfx.mode === 'preset' && layer.vfx.preset.id === 'vignette'
      return (
        <div
          className="size-full relative flex items-start justify-end p-3 pointer-events-none"
          style={{
            mixBlendMode: layer.vfx.blendMode,
            background: isVignette
              ? `radial-gradient(circle at center, transparent 48%, ${layer.vfx.preset.color1} 100%)`
              : `linear-gradient(${layer.vfx.preset.angle}deg, ${layer.vfx.preset.color1}22, ${layer.vfx.preset.color2}22)`,
          }}
        >
          <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/75 border border-white/15 px-2.5 py-1 text-[11px] text-slate-100">
            <Sparkles className="size-3 text-amber-300" />
            <span>
              VFX · {layer.vfx.mode === 'preset' ? presetLabel : layer.vfx.mode.toUpperCase()}
            </span>
          </div>
        </div>
      )
    }

    case 'iframe':
      return (
        <div className="size-full flex-center flex-col gap-2 bg-slate-950/80 border border-slate-600/60 text-slate-200">
          <Globe className="size-6 text-emerald-400" />
          <span className="text-xs font-medium">{layer.name}</span>
          <span className="text-[11px] text-slate-400 max-w-[80%] truncate">
            {layer.iframe.url || '未填写嵌入网页地址'}
          </span>
        </div>
      )

    case 'group':
      return (
        <div className="size-full border-2 border-dashed border-sky-400/50 bg-sky-500/5 p-3 text-sky-200">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium">
            <Box className="size-3.5" />
            <span>
              {layer.name} ({layer.group.childIds.length} 个子图层)
            </span>
          </div>
        </div>
      )
  }
}

export function SceneCanvas({
  doc,
  selectedLayerIds,
  zoom,
  showGrid,
  snapEnabled,
  lockAspect,
  onSelectLayers,
  onCommitLayerTransform,
  onNudgeSelected,
  onDeleteSelected,
  onFitZoomComputed,
}: SceneCanvasProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const layerNodeMapRef = useRef<Map<string, HTMLDivElement>>(new Map())
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null)

  const orderedLayerIds = useMemo(() => {
    const activeScene = doc.scenes[doc.activeSceneId]
    return [...(activeScene?.layerIds ?? []), ...doc.globalLayerIds]
  }, [doc.activeSceneId, doc.globalLayerIds, doc.scenes])

  const visibleLayers = useMemo(
    () =>
      orderedLayerIds
        .map((id) => doc.layers[id])
        .filter((layer): layer is ObsSceneLayer => Boolean(layer && layer.visible)),
    [orderedLayerIds, doc.layers],
  )

  const recomputeFitZoom = useCallback(() => {
    const vp = viewportRef.current
    if (!vp || !onFitZoomComputed) return
    const pad = 64
    const availW = Math.max(240, vp.clientWidth - pad)
    const availH = Math.max(180, vp.clientHeight - pad)
    const fit = Math.min(availW / doc.canvas.width, availH / doc.canvas.height)
    onFitZoomComputed(Math.min(2, Math.max(0.25, Number(fit.toFixed(2)))))
  }, [doc.canvas.height, doc.canvas.width, onFitZoomComputed])

  useEffect(() => {
    recomputeFitZoom()
    const vp = viewportRef.current
    if (!vp || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => recomputeFitZoom())
    observer.observe(vp)
    return () => observer.disconnect()
  }, [recomputeFitZoom])

  // Moveable 原生实例：单选/多选拖拽、缩放、旋转、吸附辅助线
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return

    const targets: HTMLElement[] = []
    for (const id of selectedLayerIds) {
      const layer = doc.layers[id]
      if (!layer || !layer.visible || layer.locked) continue
      const node = layerNodeMapRef.current.get(id)
      if (node) targets.push(node)
    }

    if (targets.length === 0) return

    const selectedSet = new Set(selectedLayerIds)
    const elementGuidelines: HTMLElement[] = []
    for (const [id, node] of layerNodeMapRef.current.entries()) {
      if (!selectedSet.has(id) && doc.layers[id]?.visible) {
        elementGuidelines.push(node)
      }
    }

    const pendingTransforms = new Map<
      string,
      { x: number; y: number; width: number; height: number; rotation: number }
    >()

    const getLayerState = (el: HTMLElement) => {
      const id = el.dataset.layerId ?? ''
      const existing = pendingTransforms.get(id)
      if (existing) return { id, state: existing }
      const layer = doc.layers[id]
      const initial = {
        x: layer?.x ?? 0,
        y: layer?.y ?? 0,
        width: layer?.width ?? 100,
        height: layer?.height ?? 100,
        rotation: layer?.rotation ?? 0,
      }
      pendingTransforms.set(id, initial)
      return { id, state: initial }
    }

    const applyDomStyle = (
      el: HTMLElement,
      s: { x: number; y: number; width: number; height: number; rotation: number },
    ) => {
      el.style.width = `${s.width}px`
      el.style.height = `${s.height}px`
      el.style.transform = `translate3d(${s.x}px, ${s.y}px, 0) rotate(${s.rotation}deg)`
    }

    const moveable = new Moveable(stage, {
      target: targets.length === 1 ? targets[0] : targets,
      draggable: true,
      resizable: targets.length === 1,
      rotatable: targets.length === 1,
      keepRatio: lockAspect,
      snappable: snapEnabled,
      snapThreshold: 6,
      snapDirections: {
        top: true,
        left: true,
        bottom: true,
        right: true,
        center: true,
        middle: true,
      },
      elementSnapDirections: {
        top: true,
        left: true,
        bottom: true,
        right: true,
        center: true,
        middle: true,
      },
      verticalGuidelines: [0, Math.round(doc.canvas.width / 2), doc.canvas.width],
      horizontalGuidelines: [0, Math.round(doc.canvas.height / 2), doc.canvas.height],
      elementGuidelines,
      zoom: 1 / Math.max(0.25, zoom),
      origin: false,
      throttleDrag: 0,
      throttleResize: 0,
      throttleRotate: 1,
    })

    moveable
      .on('drag', (e) => {
        const el = e.target as HTMLElement
        const { state } = getLayerState(el)
        state.x = Math.round(state.x + (e.delta[0] ?? 0))
        state.y = Math.round(state.y + (e.delta[1] ?? 0))
        applyDomStyle(el, state)
      })
      .on('dragEnd', (e) => {
        const el = e.target as HTMLElement
        const id = el.dataset.layerId
        if (!id) return
        const state = pendingTransforms.get(id)
        if (state) {
          onCommitLayerTransform(id, { x: state.x, y: state.y })
        }
      })
      .on('dragGroup', (e) => {
        for (const ev of e.events) {
          const el = ev.target as HTMLElement
          const { state } = getLayerState(el)
          state.x = Math.round(state.x + (ev.delta[0] ?? 0))
          state.y = Math.round(state.y + (ev.delta[1] ?? 0))
          applyDomStyle(el, state)
        }
      })
      .on('dragGroupEnd', (e) => {
        for (const ev of e.events) {
          const el = ev.target as HTMLElement
          const id = el.dataset.layerId
          if (!id) continue
          const state = pendingTransforms.get(id)
          if (state) {
            onCommitLayerTransform(id, { x: state.x, y: state.y })
          }
        }
      })
      .on('resize', (e) => {
        const el = e.target as HTMLElement
        const { state } = getLayerState(el)
        state.width = Math.max(24, Math.round(e.width))
        state.height = Math.max(24, Math.round(e.height))
        state.x = Math.round(state.x + (e.drag.delta[0] ?? 0))
        state.y = Math.round(state.y + (e.drag.delta[1] ?? 0))
        applyDomStyle(el, state)
      })
      .on('resizeEnd', (e) => {
        const el = e.target as HTMLElement
        const id = el.dataset.layerId
        if (!id) return
        const state = pendingTransforms.get(id)
        if (state) {
          onCommitLayerTransform(id, {
            x: state.x,
            y: state.y,
            width: state.width,
            height: state.height,
          })
        }
      })
      .on('rotate', (e) => {
        const el = e.target as HTMLElement
        const { state } = getLayerState(el)
        state.rotation = Math.round(state.rotation + e.delta)
        applyDomStyle(el, state)
      })
      .on('rotateEnd', (e) => {
        const el = e.target as HTMLElement
        const id = el.dataset.layerId
        if (!id) return
        const state = pendingTransforms.get(id)
        if (state) {
          onCommitLayerTransform(id, { rotation: state.rotation })
        }
      })

    return () => {
      moveable.destroy()
    }
  }, [
    doc.canvas.height,
    doc.canvas.width,
    doc.layers,
    lockAspect,
    onCommitLayerTransform,
    selectedLayerIds,
    snapEnabled,
    zoom,
  ])

  // 键盘微调（方向键 1px / Shift+方向键 10px）与删除
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 1
    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault()
        onNudgeSelected(-step, 0)
        break
      case 'ArrowRight':
        event.preventDefault()
        onNudgeSelected(step, 0)
        break
      case 'ArrowUp':
        event.preventDefault()
        onNudgeSelected(0, -step)
        break
      case 'ArrowDown':
        event.preventDefault()
        onNudgeSelected(0, step)
        break
      case 'Delete':
      case 'Backspace':
        if (selectedLayerIds.length > 0) {
          event.preventDefault()
          onDeleteSelected()
        }
        break
    }
  }

  // 空白处框选多选
  const toStageCoords = (clientX: number, clientY: number) => {
    const stage = stageRef.current
    if (!stage) return { x: 0, y: 0 }
    const rect = stage.getBoundingClientRect()
    return {
      x: (clientX - rect.left) / zoom,
      y: (clientY - rect.top) / zoom,
    }
  }

  const handleStageMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    const target = event.target as HTMLElement
    if (target.closest('[data-layer-id]') || target.closest('.moveable-control-box')) {
      return
    }
    const pt = toStageCoords(event.clientX, event.clientY)
    setMarquee({ startX: pt.x, startY: pt.y, currentX: pt.x, currentY: pt.y })
    onSelectLayers([])
  }

  const handleStageMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!marquee) return
    const pt = toStageCoords(event.clientX, event.clientY)
    setMarquee((prev) => (prev ? { ...prev, currentX: pt.x, currentY: pt.y } : null))
  }

  const handleStageMouseUp = () => {
    if (!marquee) return
    const minX = Math.min(marquee.startX, marquee.currentX)
    const maxX = Math.max(marquee.startX, marquee.currentX)
    const minY = Math.min(marquee.startY, marquee.currentY)
    const maxY = Math.max(marquee.startY, marquee.currentY)
    setMarquee(null)
    if (maxX - minX < 8 && maxY - minY < 8) return
    const hitIds: string[] = []
    for (const layer of visibleLayers) {
      if (layer.locked) continue
      const overlaps =
        layer.x < maxX &&
        layer.x + layer.width > minX &&
        layer.y < maxY &&
        layer.y + layer.height > minY
      if (overlaps) hitIds.push(layer.id)
    }
    if (hitIds.length > 0) {
      onSelectLayers(hitIds)
    }
  }

  const scaledW = Math.round(doc.canvas.width * zoom)
  const scaledH = Math.round(doc.canvas.height * zoom)

  return (
    <div
      ref={viewportRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseMove={handleStageMouseMove}
      onMouseUp={handleStageMouseUp}
      className="flex-1 min-w-0 min-h-0 overflow-auto scrollbar-thin bg-muted/40 flex-center p-8 outline-none relative select-none"
    >
      <div
        className="relative shrink-0 shadow-2xl rounded-sm ring-1 ring-border"
        style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
      >
        <div
          ref={stageRef}
          onMouseDown={handleStageMouseDown}
          className="relative origin-top-left overflow-hidden"
          style={{
            width: `${doc.canvas.width}px`,
            height: `${doc.canvas.height}px`,
            transform: `scale(${zoom})`,
            backgroundColor: doc.canvas.background || '#0b1120',
          }}
        >
          {/* 可选对齐网格（无像素标尺） */}
          {showGrid ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(148,163,184,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.35) 1px, transparent 1px)',
                backgroundSize: '40px 40px',
              }}
            />
          ) : null}

          {/* 图层渲染 */}
          {visibleLayers.map((layer) => {
            const isSelected = selectedLayerIds.includes(layer.id)
            const clipPath = getMaskClipPath(layer.maskShape)
            return (
              <div
                key={layer.id}
                data-layer-id={layer.id}
                ref={(node) => {
                  if (node) {
                    layerNodeMapRef.current.set(layer.id, node)
                  } else {
                    layerNodeMapRef.current.delete(layer.id)
                  }
                }}
                onMouseDown={(event) => {
                  event.stopPropagation()
                  if (event.ctrlKey || event.metaKey || event.shiftKey) {
                    if (selectedLayerIds.includes(layer.id)) {
                      onSelectLayers(selectedLayerIds.filter((id) => id !== layer.id))
                    } else {
                      onSelectLayers([...selectedLayerIds, layer.id])
                    }
                  } else {
                    onSelectLayers([layer.id])
                  }
                }}
                className={`absolute left-0 top-0 overflow-hidden transition-shadow ${
                  layer.locked ? 'cursor-default' : 'cursor-move'
                } ${
                  isSelected
                    ? 'ring-2 ring-[var(--brand)]'
                    : 'hover:ring-1 hover:ring-[var(--brand)]/60'
                }`}
                style={{
                  width: `${layer.width}px`,
                  height: `${layer.height}px`,
                  transform: `translate3d(${layer.x}px, ${layer.y}px, 0) rotate(${layer.rotation}deg)`,
                  opacity: layer.opacity,
                  borderRadius: layer.borderRadius ? `${layer.borderRadius}px` : undefined,
                  clipPath,
                }}
              >
                <LayerPreviewBody layer={layer} />
              </div>
            )
          })}

          {/* 框选多选区域 */}
          {marquee ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute border border-[var(--brand)] bg-[var(--brand)]/15"
              style={{
                left: `${Math.min(marquee.startX, marquee.currentX)}px`,
                top: `${Math.min(marquee.startY, marquee.currentY)}px`,
                width: `${Math.abs(marquee.currentX - marquee.startX)}px`,
                height: `${Math.abs(marquee.currentY - marquee.startY)}px`,
              }}
            />
          ) : null}
        </div>
      </div>

      {/* 底部画布状态条 */}
      <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 z-10 hidden lg:flex items-center gap-2 rounded-full border border-border bg-card/90 backdrop-blur-sm px-3 py-1 text-[11px] text-muted-foreground shadow-sm">
        <Layers className="size-3.5 text-[var(--brand)]" />
        <span>
          画布 {doc.canvas.width} × {doc.canvas.height}
        </span>
        <span>·</span>
        <span>
          {selectedLayerIds.length === 0
            ? '空白处拖拽可框选多选'
            : selectedLayerIds.length === 1
              ? `已选：${doc.layers[selectedLayerIds[0]!]?.name ?? ''}（${
                  LAYER_TYPE_LABEL_MAP[doc.layers[selectedLayerIds[0]!]?.type ?? 'shape']
                }）`
              : `已选中 ${selectedLayerIds.length} 个图层`}
        </span>
      </div>
    </div>
  )
}
