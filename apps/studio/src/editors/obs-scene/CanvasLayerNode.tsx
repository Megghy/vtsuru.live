import {
  buildMaskClipPath,
  buildSceneDanmujiParams,
  buildObsFilterPayloads,
  buildObsNativeFilterPreviewCss,
  isLayerEffectivelyLocked,
  OBS_MODULE_LIST,
  type ObsNativeFilterConfig,
  type ObsModuleLayer,
  type ObsSceneLayer,
} from '@vtsuru/scene-core/obs-scene'
import { Badge } from '@vtsuru/ui'
import {
  Box,
  Film,
  Globe,
  Image as ImageIcon,
  Monitor,
  ScrollText,
  Sparkles,
  Tv,
  Video,
} from 'lucide-react'
import { memo } from 'react'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'

import { useAccount, useAccountDemoMode } from '../../auth/useAccount'
import {
  buildObsSourceUrl,
  normalizeObsChannel,
} from '../../pages/manage/obs-store/useObsStoreSync'
import { OBS_SOURCE_ROLES, VFX_PRESET_OPTIONS } from './layerFactories'
import type { ObsSceneStore } from './obsSceneStore'

interface LayerPreviewProps {
  layer: ObsSceneLayer
  store: ObsSceneStore
  ownerUserId?: number
}

function SceneWidgetPreview({
  layer,
  ownerUserId,
}: Pick<LayerPreviewProps, 'ownerUserId'> & {
  layer: Extract<ObsSceneLayer, { type: 'vtsuru-widget' }>
}) {
  const demo = useAccountDemoMode()
  const { widget } = layer
  const src = buildObsSourceUrl(
    widget.componentId,
    ownerUserId ? String(ownerUserId) : '',
    normalizeObsChannel(widget.channelId),
    {
      ...widget.gamepadParams,
      scaleMode: widget.scaleMode,
      embedded: true,
      mock: demo || undefined,
    },
  )
  return (
    <iframe
      src={src}
      aria-label={`${layer.name}预览`}
      className="size-full border-0 bg-transparent"
      sandbox="allow-scripts allow-same-origin"
      allow="microphone 'none'; autoplay"
    />
  )
}

function SceneDanmujiPreview({ layer }: { layer: ObsModuleLayer }) {
  const { account, isDemoMode } = useAccount()
  const params = buildSceneDanmujiParams(layer.module, { token: account?.token, demo: isDemoMode })
  return (
    <iframe
      src={`/obs/danmuji?${params.toString()}`}
      aria-label={`${layer.name}预览`}
      className="size-full border-0 bg-transparent"
      sandbox="allow-scripts allow-same-origin"
    />
  )
}

function LayerPreviewBody({ layer, store, ownerUserId }: LayerPreviewProps) {
  switch (layer.type) {
    case 'obs-source': {
      const roleMeta = OBS_SOURCE_ROLES.find((r) => r.value === layer.obsSource.role)
      const filterCfg = layer.obsSource.filters as ObsNativeFilterConfig | undefined
      const filters = buildObsFilterPayloads(filterCfg).filter((f) => f.enabled)
      const previewCss = buildObsNativeFilterPreviewCss(filterCfg)
      return (
        <div
          className="size-full flex flex-col justify-between p-4 border-2 border-dashed border-amber-400/80 bg-slate-950/65 text-slate-100 relative"
          style={previewCss ? { filter: previewCss } : undefined}
        >
          {layer.obsSource.referenceImageUrl ? (
            <img
              src={layer.obsSource.referenceImageUrl}
              alt={layer.name}
              draggable={false}
              className="absolute inset-0 size-full object-contain opacity-65 pointer-events-none select-none"
            />
          ) : null}
          <div className="relative flex-between gap-2">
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
          <div className="relative flex-center flex-col gap-1 text-center opacity-85">
            <span className="text-xs font-medium">OBS 原生源占位（自动切分槽位）</span>
            <span className="text-[11px] text-slate-300">
              {layer.width} × {layer.height}
              {layer.obsSource.syncCrop ? ' · 同步裁切' : ''}
            </span>
          </div>
          <div className="relative flex flex-wrap gap-1.5">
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
      if (layer.module.moduleId === 'danmuji') return <SceneDanmujiPreview layer={layer} />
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
        <SceneWidgetPreview
          layer={layer}
          ownerUserId={ownerUserId}
        />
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
            className="w-full break-words whitespace-pre-wrap"
            style={{
              fontFamily: layer.text.fontFamily || undefined,
              fontSize: `${layer.text.fontSize}px`,
              fontWeight: layer.text.fontWeight,
              color: layer.text.color,
              textAlign: layer.text.align,
              lineHeight: layer.text.lineHeight,
              textShadow: layer.disableShadow ? 'none' : layer.text.shadow || undefined,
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
          <span className="text-xs">图片图层（请在右侧上传或填写 URL）</span>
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
            {layer.marquee.mode === 'image'
              ? `图片走马灯 · ${layer.marquee.images.length} 张`
              : layer.marquee.items.join(layer.marquee.separator || ' · ') || '跑马灯公告内容'}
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
        <GroupPreview
          store={store}
          layer={layer}
          ownerUserId={ownerUserId}
        />
      )
  }
}

function GroupPreview({
  store,
  layer,
  ownerUserId,
}: Omit<LayerPreviewProps, 'layer'> & {
  layer: Extract<ObsSceneLayer, { type: 'group' }>
}) {
  const childIds = useStore(
    store,
    useShallow((state) => layer.group.childIds.filter((id) => state.doc.layers[id]?.visible)),
  )
  return (
    <div className="relative size-full">
      {childIds.length === 0 ? (
        <div className="size-full border-2 border-dashed border-sky-400/50 bg-sky-500/5 p-3 text-sky-200">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium">
            <Box className="size-3.5" />
            <span>{layer.name}（空分组，可拖入图层）</span>
          </div>
        </div>
      ) : null}
      {childIds.map((layerId, idx) => (
        <CanvasLayerNode
          key={layerId}
          store={store}
          layerId={layerId}
          zIndex={idx + 2}
          ownerUserId={ownerUserId}
        />
      ))}
    </div>
  )
}

export const CanvasLayerNode = memo(function CanvasLayerNode({
  store,
  layerId,
  zIndex,
  ownerUserId,
}: {
  store: ObsSceneStore
  layerId: string
  zIndex: number
  ownerUserId?: number
}) {
  const { layer, isLocked, isSelected, isEditingGroup, interactionMode } = useStore(
    store,
    useShallow((state) => ({
      layer: state.doc.layers[layerId],
      isLocked: isLayerEffectivelyLocked(state.doc, layerId),
      isSelected: state.selectedLayerIds.includes(layerId),
      isEditingGroup: state.editingGroupId === layerId,
      interactionMode: state.interactionMode,
    })),
  )
  if (!layer?.visible) return null

  const maskClipPath = buildMaskClipPath(
    layer.maskShape,
    layer.width,
    layer.height,
    layer.borderRadius ?? 0,
  )
  const crop = layer.crop
  const cropClipPath =
    crop && (crop.top || crop.right || crop.bottom || crop.left)
      ? `inset(${crop.top}px ${crop.right}px ${crop.bottom}px ${crop.left}px)`
      : undefined
  const shouldClip =
    layer.type !== 'group' ||
    Boolean(
      layer.group.clipContent || maskClipPath || cropClipPath || (layer.borderRadius ?? 0) > 0,
    )

  const outlineClass = isSelected
    ? isLocked
      ? 'ring-2 ring-amber-500 ring-inset'
      : 'ring-2 ring-[var(--brand)] ring-inset'
    : isEditingGroup
      ? 'ring-1 ring-dashed ring-[var(--brand)]/75'
      : ''

  return (
    <div
      data-layer-id={layer.id}
      data-layer-type={layer.type}
      className={`obs-scene-layer absolute left-0 top-0 ${
        shouldClip ? 'overflow-hidden' : 'overflow-visible'
      } ${
        interactionMode === 'select' && isLocked
          ? 'pointer-events-none'
          : interactionMode === 'select'
            ? 'cursor-move'
            : ''
      } ${outlineClass}`}
      style={{
        width: `${layer.width}px`,
        height: `${layer.height}px`,
        transform: `translate3d(${layer.x}px, ${layer.y}px, 0) rotate(${layer.rotation}deg)`,
        transformOrigin: 'center center',
        opacity: layer.opacity,
        zIndex,
        borderRadius: !maskClipPath && layer.borderRadius ? `${layer.borderRadius}px` : undefined,
        clipPath: maskClipPath ?? cropClipPath,
      }}
    >
      <div
        className={`size-full ${interactionMode === 'select' && layer.type !== 'group' ? 'pointer-events-none' : ''}`}
      >
        <LayerPreviewBody
          layer={layer}
          store={store}
          ownerUserId={ownerUserId}
        />
      </div>
    </div>
  )
})
