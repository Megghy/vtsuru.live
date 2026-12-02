import type { ObsLayerMaskShape } from './mask-shapes'
import { normalizeMaskShape } from './mask-shapes'

export type ObsSceneTransition = 'none' | 'fade' | 'slide-up' | 'scale'

export type ObsSceneLayerType =
  | 'vtsuru-widget'
  | 'obs-module'
  | 'obs-source'
  | 'vfx'
  | 'marquee'
  | 'slideshow'
  | 'image'
  | 'video'
  | 'text'
  | 'shape'
  | 'iframe'
  | 'group'

export type ObsSourceRole = 'vts' | 'avatar' | 'game' | 'camera' | 'generic'
export type ObsSourcePositionMode = 'obs-transform' | 'vts-preset'
export type WidgetConfigMode = 'shared' | 'isolated'

export type ObsModuleId =
  | 'danmuji'
  | 'music-request'
  | 'live-request'
  | 'live-request-today'
  | 'queue'
  | 'live-lottery'
  | 'question-display'
  | 'danmaku-vote'

export interface ObsModuleMeta {
  id: ObsModuleId
  name: string
  description: string
  defaultWidth: number
  defaultHeight: number
  requiresToken?: boolean
  managePath?: string
}

export const OBS_MODULE_LIST: readonly ObsModuleMeta[] = [
  {
    id: 'danmuji',
    name: '弹幕机',
    description: '实时弹幕、礼物与醒目留言展示',
    defaultWidth: 420,
    defaultHeight: 680,
    requiresToken: true,
    managePath: '/manage/danmuji',
  },
  {
    id: 'music-request',
    name: '弹幕点歌列表',
    description: '实时展示等待播放的观众点歌队列',
    defaultWidth: 460,
    defaultHeight: 540,
    managePath: '/manage/music-request',
  },
  {
    id: 'live-request',
    name: '互动点播列表',
    description: '实时滚动展示当前待处理的互动点播',
    defaultWidth: 460,
    defaultHeight: 540,
    managePath: '/manage/live-request',
  },
  {
    id: 'live-request-today',
    name: '今日已处理点播',
    description: '展示今日已完成的互动点播清单',
    defaultWidth: 460,
    defaultHeight: 480,
    managePath: '/manage/live-request',
  },
  {
    id: 'queue',
    name: '排队列表',
    description: '观众排队上麦 / 互动游戏队列展示',
    defaultWidth: 460,
    defaultHeight: 520,
    managePath: '/manage/queue',
  },
  {
    id: 'live-lottery',
    name: '直播抽奖',
    description: '实时参与名单与开奖状态挂件',
    defaultWidth: 520,
    defaultHeight: 360,
    managePath: '/manage/lottery',
  },
  {
    id: 'question-display',
    name: '提问箱展示',
    description: '棉花糖 / 提问箱当前上屏问题卡片',
    defaultWidth: 680,
    defaultHeight: 420,
    managePath: '/manage/question-box',
  },
  {
    id: 'danmaku-vote',
    name: '弹幕投票',
    description: '实时弹幕投票选项进度条',
    defaultWidth: 480,
    defaultHeight: 380,
    managePath: '/manage/vote',
  },
] as const

export interface ObsSceneLayerCrop {
  top: number
  right: number
  bottom: number
  left: number
}

export interface ObsSceneLayerBase {
  id: string
  name: string
  type: ObsSceneLayerType
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  visible: boolean
  locked: boolean
  crop?: ObsSceneLayerCrop
  borderRadius?: number
  maskShape?: ObsLayerMaskShape
  disableShadow?: boolean
}

export interface VtsuruWidgetLayer extends ObsSceneLayerBase {
  type: 'vtsuru-widget'
  widget: {
    componentId: string
    configMode: WidgetConfigMode
    channelId: string
    scaleMode: 'fit' | 'native'
    gamepadParams?: {
      type: string
      bodyId: string
      pressedColor: string
      viewBox?: string
      stickSensitivity: number
    }
  }
}

export interface ImageLayer extends ObsSceneLayerBase {
  type: 'image'
  image: {
    url: string
    objectFit: 'contain' | 'cover' | 'fill'
  }
}

export interface VideoLayer extends ObsSceneLayerBase {
  type: 'video'
  video: {
    url: string
    objectFit: 'contain' | 'cover' | 'fill'
    loop: boolean
    muted: boolean
  }
}

export interface TextLayer extends ObsSceneLayerBase {
  type: 'text'
  text: {
    content: string
    fontFamily: string
    fontSize: number
    fontWeight: number
    color: string
    align: 'left' | 'center' | 'right'
    lineHeight: number
    strokeWidth: number
    strokeColor: string
    shadow: string
    backgroundColor: string
    padding: number
  }
}

export interface ShapeLayer extends ObsSceneLayerBase {
  type: 'shape'
  shape: {
    fill: string
    borderColor: string
    borderWidth: number
    backdropBlur: number
  }
}

export interface ObsModuleLayer extends ObsSceneLayerBase {
  type: 'obs-module'
  module: {
    moduleId: ObsModuleId
    style?: string
    lotteryMode?: 'card' | 'banner' | 'compact' | 'grid'
    speedMultiplier?: number
    maxDisplay?: number
    danmujiPreset?: 'classic' | 'bubble' | 'minimal'
    danmujiFontSize?: number
    danmujiFontFamily?: string
    danmujiOpacity?: number
    danmujiReverse?: boolean
    danmujiPinned?: boolean
    danmujiAutoHide?: number
    danmujiPinnedMinPrice?: number
    voteLayout?: 'auto' | 'card' | 'banner'
    voteFontFamily?: string
    voteShowResults?: boolean
  }
}

export interface MarqueeImageItem {
  id: string
  url: string
  label?: string
}

export interface MarqueeLayer extends ObsSceneLayerBase {
  type: 'marquee'
  marquee: {
    mode: 'text' | 'image'
    direction: 'left' | 'right' | 'up' | 'down'
    speed: number
    gap: number
    items: string[]
    separator: string
    fontFamily: string
    fontSize: number
    fontWeight: number
    color: string
    strokeWidth: number
    strokeColor: string
    shadow: string
    backgroundColor: string
    padding: number
    images: MarqueeImageItem[]
    imageHeight: number
    imageRadius: number
  }
}

export interface SlideshowLayer extends ObsSceneLayerBase {
  type: 'slideshow'
  slideshow: {
    images: MarqueeImageItem[]
    intervalSec: number
    transition: 'fade' | 'slide' | 'none'
    objectFit: 'contain' | 'cover'
    showDots: boolean
    backgroundColor: string
  }
}

export interface IframeLayer extends ObsSceneLayerBase {
  type: 'iframe'
  iframe: {
    url: string
    interactable: boolean
  }
}

export interface ObsSourceVtsController {
  type: 'vts'
  positionMode: ObsSourcePositionMode
  presetId?: string
  expressionFile?: string
  expressionActive?: boolean
  hotkeyId?: string
  macroId?: string
}

export type ObsSourceController = { type: 'none' } | ObsSourceVtsController

export interface ObsSourceLayer extends ObsSceneLayerBase {
  type: 'obs-source'
  obsSource: {
    role: ObsSourceRole
    sourceName: string
    referenceImageUrl?: string
    syncCrop?: boolean
    controller: ObsSourceController
    filters?: Record<string, unknown>
  }
}

export type VfxLayerMode = 'preset' | 'shader' | 'media'
export type VfxBlendMode =
  | 'normal'
  | 'screen'
  | 'overlay'
  | 'soft-light'
  | 'multiply'
  | 'lighten'
  | 'color-dodge'
export type VfxPresetId =
  | 'vignette'
  | 'film-grain'
  | 'crt-scanlines'
  | 'vhs-glitch'
  | 'light-leak'
  | 'letterbox'
  | 'color-tint'
  | 'backdrop-filter'
  | 'sakura'
  | 'snow'
  | 'rain'
  | 'sparkles'
  | 'bokeh'
  | 'speed-lines'

export interface VfxLayerConfig {
  mode: VfxLayerMode
  blendMode: VfxBlendMode
  preset: {
    id: VfxPresetId
    intensity: number
    speed: number
    density: number
    size: number
    color1: string
    color2: string
    angle: number
    backdropBlur: number
    backdropBrightness: number
    backdropContrast: number
    backdropSaturate: number
    backdropHueRotate: number
    backdropGrayscale: number
    backdropSepia: number
  }
  shader: {
    templateId: string
    fragmentCode: string
    speed: number
    intensity: number
    color1: string
    color2: string
    params: [number, number, number, number]
  }
  media: {
    url: string
    format: 'auto' | 'video' | 'image' | 'lottie' | 'rive' | 'svga' | 'pag'
    alphaMode: 'native' | 'luma-key' | 'chroma-key'
    keyColor: string
    keyThreshold: number
    keySmoothness: number
    objectFit: 'contain' | 'cover' | 'fill'
    loop: boolean
    muted: boolean
    playbackRate: number
    tintColor: string
    tintStrength: number
    riveStateMachine?: string
    riveArtboard?: string
  }
}

export interface VfxLayer extends ObsSceneLayerBase {
  type: 'vfx'
  vfx: VfxLayerConfig
}

export interface GroupLayer extends ObsSceneLayerBase {
  type: 'group'
  group: {
    childIds: string[]
    clipContent?: boolean
    scaleChildren?: boolean
    collapsed?: boolean
  }
}

export type ObsSceneLayer =
  | VtsuruWidgetLayer
  | ObsModuleLayer
  | ObsSourceLayer
  | VfxLayer
  | MarqueeLayer
  | SlideshowLayer
  | ImageLayer
  | VideoLayer
  | TextLayer
  | ShapeLayer
  | IframeLayer
  | GroupLayer

export interface ObsSceneItem {
  id: string
  name: string
  layerIds: string[]
  transition: ObsSceneTransition
  obsSceneBinding?: string
  obsFilters?: Record<string, unknown>
}

export interface ObsSceneDocument {
  version: 1
  canvas: {
    width: number
    height: number
    background?: string
  }
  activeSceneId: string
  globalLayerIds: string[]
  sceneOrder: string[]
  scenes: Record<string, ObsSceneItem>
  layers: Record<string, ObsSceneLayer>
}

export function buildObsScenePlayerUrl(
  shareKey: string,
  origin?: string,
  authToken?: string,
  slot?: string,
): string {
  const base =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : 'https://vtsuru.suki.club')
  const url = new URL('/obs/scene', base)
  url.searchParams.set('key', shareKey.trim().toLowerCase())
  if (authToken?.trim()) url.searchParams.set('token', authToken.trim())
  if (slot?.trim()) url.searchParams.set('slot', slot.trim())
  return url.toString()
}

const AUTH_REQUIRED_OBS_MODULES = new Set<ObsModuleId>(['danmuji'])

export function documentRequiresAuthToken(doc: ObsSceneDocument): boolean {
  for (const layer of Object.values(doc.layers)) {
    if (layer.type === 'obs-module' && AUTH_REQUIRED_OBS_MODULES.has(layer.module.moduleId)) {
      return true
    }
  }
  return false
}

export function normalizeSceneDocument(raw: unknown): ObsSceneDocument | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const doc = raw as Partial<ObsSceneDocument>
  const scenes = doc.scenes && typeof doc.scenes === 'object' ? doc.scenes : {}
  const sceneOrder = Array.isArray(doc.sceneOrder)
    ? doc.sceneOrder.filter((id) => typeof id === 'string' && Boolean(scenes[id]))
    : Object.keys(scenes)
  const activeSceneId =
    typeof doc.activeSceneId === 'string' && scenes[doc.activeSceneId]
      ? doc.activeSceneId
      : (sceneOrder[0] ?? '')

  const rawLayers = doc.layers && typeof doc.layers === 'object' ? doc.layers : {}
  const layers: Record<string, ObsSceneLayer> = {}
  for (const [id, layer] of Object.entries(rawLayers)) {
    if (!layer || typeof layer !== 'object') continue
    const normalizedLayer: ObsSceneLayer = {
      ...layer,
      maskShape: normalizeMaskShape(layer.maskShape),
      opacity:
        typeof layer.opacity === 'number' && Number.isFinite(layer.opacity)
          ? Math.min(1, Math.max(0, layer.opacity))
          : 1,
      visible: layer.visible !== false,
      locked: Boolean(layer.locked),
      disableShadow: Boolean(layer.disableShadow),
    }
    if (normalizedLayer.type === 'vfx' && normalizedLayer.vfx?.preset) {
      const p = normalizedLayer.vfx.preset
      normalizedLayer.vfx = {
        ...normalizedLayer.vfx,
        preset: {
          ...p,
          backdropBrightness:
            typeof p.backdropBrightness === 'number' &&
            p.backdropBrightness <= 3 &&
            p.backdropBrightness >= 0
              ? Math.round(p.backdropBrightness * 100)
              : typeof p.backdropBrightness === 'number' && Number.isFinite(p.backdropBrightness)
                ? p.backdropBrightness
                : 100,
        },
      }
    }
    layers[id] = normalizedLayer
  }

  return {
    version: 1,
    canvas: {
      width:
        typeof doc.canvas?.width === 'number' && doc.canvas.width > 0 ? doc.canvas.width : 1920,
      height:
        typeof doc.canvas?.height === 'number' && doc.canvas.height > 0 ? doc.canvas.height : 1080,
      background: typeof doc.canvas?.background === 'string' ? doc.canvas.background : undefined,
    },
    activeSceneId,
    globalLayerIds: Array.isArray(doc.globalLayerIds)
      ? doc.globalLayerIds.filter((id) => typeof id === 'string' && Boolean(layers[id]))
      : [],
    sceneOrder,
    scenes,
    layers,
  }
}
