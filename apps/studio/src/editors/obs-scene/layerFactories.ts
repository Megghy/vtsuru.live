import type {
  ObsLayerMaskShape,
  ObsModuleId,
  ObsSceneDocument,
  ObsSceneLayer,
  ObsSceneLayerType,
  ObsSourceRole,
  VfxPresetId,
} from '@vtsuru/scene-core/obs-scene'

export interface LayerTypeMeta {
  type: ObsSceneLayerType
  label: string
  category: '直播组件' | '媒体与文字' | '特效与容器'
  description: string
}

export const LAYER_TYPE_META: readonly LayerTypeMeta[] = [
  {
    type: 'obs-source',
    label: 'OBS 原生源占位',
    category: '直播组件',
    description: '映射游戏画面、摄像头或 VTS 皮套源，自动切分浏览器槽位',
  },
  {
    type: 'obs-module',
    label: 'VTsuru 直播模块',
    category: '直播组件',
    description: '弹幕机、点歌队列、排队、抽奖、提问箱与弹幕投票',
  },
  {
    type: 'vtsuru-widget',
    label: '互动小组件',
    category: '直播组件',
    description: '手柄回显、时钟、按键展示与扩展挂件',
  },
  {
    type: 'text',
    label: '文字标签',
    category: '媒体与文字',
    description: '支持 Google Fonts、描边、背景与阴影',
  },
  {
    type: 'image',
    label: '图片图层',
    category: '媒体与文字',
    description: '立绘、边框装饰、封面图或徽章',
  },
  {
    type: 'video',
    label: '视频图层',
    category: '媒体与文字',
    description: '循环动态背景或片头视频',
  },
  {
    type: 'marquee',
    label: '跑马灯公告',
    category: '媒体与文字',
    description: '横向或纵向滚动文字与图片条',
  },
  {
    type: 'slideshow',
    label: '轮播相册',
    category: '媒体与文字',
    description: '多图自动轮播展示卡片',
  },
  {
    type: 'shape',
    label: '几何图形 / 面板',
    category: '特效与容器',
    description: '背景色块、边框装饰与毛玻璃底板',
  },
  {
    type: 'vfx',
    label: '氛围特效 (VFX)',
    category: '特效与容器',
    description: '14 种氛围预设、Shader 或透明通道媒体特效',
  },
  {
    type: 'iframe',
    label: '网页嵌入 (Iframe)',
    category: '特效与容器',
    description: '嵌入外部网页挂件或自定义页面',
  },
  {
    type: 'group',
    label: '图层分组',
    category: '特效与容器',
    description: '组合多个子图层进行统一裁切与管理',
  },
] as const

export const LAYER_TYPE_LABEL_MAP: Record<ObsSceneLayerType, string> = Object.fromEntries(
  LAYER_TYPE_META.map((item) => [item.type, item.label]),
) as Record<ObsSceneLayerType, string>

export const MASK_SHAPE_OPTIONS: readonly { value: ObsLayerMaskShape; label: string }[] = [
  { value: 'none', label: '无遮罩' },
  { value: 'circle', label: '正圆' },
  { value: 'squircle', label: '超椭圆' },
  { value: 'diamond', label: '菱形' },
  { value: 'hexagon', label: '六边形' },
  { value: 'star', label: '五角星' },
  { value: 'heart', label: '心形' },
  { value: 'arch', label: '拱门形' },
  { value: 'chamfer', label: '切角矩形' },
  { value: 'parallelogram', label: '平行四边形' },
] as const

export const OBS_SOURCE_ROLES: readonly { value: ObsSourceRole; label: string; badge: string }[] = [
  { value: 'vts', label: 'VTube Studio 皮套', badge: 'VTS' },
  { value: 'avatar', label: '虚拟形象 / 立绘源', badge: '形象' },
  { value: 'game', label: '游戏采集画面', badge: '游戏' },
  { value: 'camera', label: '摄像头采集', badge: '镜头' },
  { value: 'generic', label: '通用 OBS 源', badge: '源' },
] as const

export const VFX_PRESET_OPTIONS: readonly { value: VfxPresetId; label: string }[] = [
  { value: 'vignette', label: '电影暗角' },
  { value: 'film-grain', label: '胶片颗粒' },
  { value: 'crt-scanlines', label: 'CRT 扫描线' },
  { value: 'vhs-glitch', label: 'VHS 故障' },
  { value: 'light-leak', label: '光学漏光' },
  { value: 'letterbox', label: '宽银幕黑边' },
  { value: 'color-tint', label: '整体色偏' },
  { value: 'backdrop-filter', label: '背景滤镜' },
  { value: 'sakura', label: '樱花飘落' },
  { value: 'snow', label: '冬日飘雪' },
  { value: 'rain', label: '雨滴下落' },
  { value: 'sparkles', label: '星光闪烁' },
  { value: 'bokeh', label: '散景光斑' },
  { value: 'speed-lines', label: '漫画速度线' },
] as const

export const WIDGET_COMPONENT_OPTIONS: readonly { id: string; label: string }[] = [
  { id: 'gamepad', label: '手柄按键回显' },
  { id: 'clock', label: '数字时钟' },
  { id: 'keyboard', label: '键盘按键回显' },
  { id: 'goal-bar', label: '舰长 / 礼物目标条' },
  { id: 'now-playing', label: '正在播放音乐卡片' },
] as const

export function generateSceneId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
}

export function createDefaultLayer(type: ObsSceneLayerType, seq: number): ObsSceneLayer {
  const id = generateSceneId('layer')
  const offset = (seq % 8) * 24
  const base = {
    id,
    name: `${LAYER_TYPE_LABEL_MAP[type]} ${seq}`,
    x: 160 + offset,
    y: 120 + offset,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    borderRadius: 0,
    maskShape: 'none' as ObsLayerMaskShape,
  }

  switch (type) {
    case 'obs-source':
      return {
        ...base,
        type: 'obs-source',
        width: 960,
        height: 540,
        obsSource: {
          role: 'game',
          sourceName: '游戏采集',
          syncCrop: false,
          controller: { type: 'none' },
          filters: {},
        },
      }
    case 'obs-module':
      return {
        ...base,
        type: 'obs-module',
        width: 420,
        height: 620,
        module: {
          moduleId: 'danmuji' as ObsModuleId,
          style: 'glass',
          danmujiPreset: 'classic',
          danmujiFontSize: 18,
          danmujiOpacity: 0.9,
          maxDisplay: 20,
        },
      }
    case 'vtsuru-widget':
      return {
        ...base,
        type: 'vtsuru-widget',
        width: 420,
        height: 220,
        widget: {
          componentId: 'gamepad',
          configMode: 'shared',
          channelId: 'default',
          scaleMode: 'fit',
          gamepadParams: {
            type: 'xbox',
            bodyId: 'dark',
            pressedColor: '#23ade5',
            stickSensitivity: 1,
          },
        },
      }
    case 'text':
      return {
        ...base,
        type: 'text',
        width: 480,
        height: 96,
        text: {
          content: 'LIVE ON AIR',
          fontFamily: 'Noto Sans SC',
          fontSize: 42,
          fontWeight: 700,
          color: '#ffffff',
          align: 'left',
          lineHeight: 1.25,
          strokeWidth: 0,
          strokeColor: '#000000',
          shadow: '0 2px 10px rgba(0, 0, 0, 0.35)',
          backgroundColor: 'transparent',
          padding: 12,
        },
      }
    case 'shape':
      return {
        ...base,
        type: 'shape',
        width: 420,
        height: 240,
        borderRadius: 16,
        shape: {
          fill: 'rgba(15, 23, 42, 0.65)',
          borderColor: 'rgba(35, 173, 229, 0.5)',
          borderWidth: 2,
          backdropBlur: 12,
        },
      }
    case 'image':
      return {
        ...base,
        type: 'image',
        width: 480,
        height: 320,
        borderRadius: 12,
        image: {
          url: '',
          objectFit: 'contain',
        },
      }
    case 'video':
      return {
        ...base,
        type: 'video',
        width: 640,
        height: 360,
        video: {
          url: '',
          objectFit: 'cover',
          loop: true,
          muted: true,
        },
      }
    case 'marquee':
      return {
        ...base,
        type: 'marquee',
        width: 1120,
        height: 54,
        borderRadius: 8,
        marquee: {
          mode: 'text',
          direction: 'left',
          speed: 48,
          gap: 32,
          items: [
            '欢迎来到直播间，发送「点歌 歌名」即可参与互动',
            '记得点个关注，每周五晚八点固定歌回',
          ],
          separator: ' · ',
          fontFamily: 'Noto Sans SC',
          fontSize: 22,
          fontWeight: 600,
          color: '#f8fafc',
          strokeWidth: 0,
          strokeColor: '#000000',
          shadow: 'none',
          backgroundColor: 'rgba(15, 23, 42, 0.72)',
          padding: 12,
          images: [],
          imageHeight: 36,
          imageRadius: 6,
        },
      }
    case 'slideshow':
      return {
        ...base,
        type: 'slideshow',
        width: 480,
        height: 320,
        borderRadius: 12,
        slideshow: {
          images: [],
          intervalSec: 6,
          transition: 'fade',
          objectFit: 'cover',
          showDots: true,
          backgroundColor: 'rgba(15, 23, 42, 0.5)',
        },
      }
    case 'vfx':
      return {
        ...base,
        type: 'vfx',
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
        vfx: {
          mode: 'preset',
          blendMode: 'screen',
          preset: {
            id: 'vignette',
            intensity: 0.45,
            speed: 1,
            density: 0.5,
            size: 1,
            color1: '#23ade5',
            color2: '#f472b6',
            angle: 135,
            backdropBlur: 0,
            backdropBrightness: 1,
            backdropContrast: 1,
            backdropSaturate: 1,
            backdropHueRotate: 0,
            backdropGrayscale: 0,
            backdropSepia: 0,
          },
          shader: {
            templateId: 'gradient-wave',
            fragmentCode: '',
            speed: 1,
            intensity: 0.7,
            color1: '#23ade5',
            color2: '#818cf8',
            params: [0.5, 0.5, 0.5, 0.5],
          },
          media: {
            url: '',
            format: 'auto',
            alphaMode: 'native',
            keyColor: '#00ff00',
            keyThreshold: 0.35,
            keySmoothness: 0.1,
            objectFit: 'cover',
            loop: true,
            muted: true,
            playbackRate: 1,
            tintColor: '#ffffff',
            tintStrength: 0,
          },
        },
      }
    case 'iframe':
      return {
        ...base,
        type: 'iframe',
        width: 560,
        height: 380,
        iframe: {
          url: '',
          interactable: false,
        },
      }
    case 'group':
      return {
        ...base,
        type: 'group',
        width: 600,
        height: 400,
        group: {
          childIds: [],
          clipContent: false,
          scaleChildren: false,
          collapsed: false,
        },
      }
  }
}

export function createDemoSceneDocument(): ObsSceneDocument {
  const layers: Record<string, ObsSceneLayer> = {
    layer_bg_panel: {
      id: 'layer_bg_panel',
      name: '舞台底板装饰',
      type: 'shape',
      x: 40,
      y: 40,
      width: 1840,
      height: 1000,
      rotation: 0,
      opacity: 0.92,
      visible: true,
      locked: false,
      borderRadius: 24,
      maskShape: 'none',
      shape: {
        fill: 'rgba(15, 23, 42, 0.55)',
        borderColor: 'rgba(56, 189, 248, 0.45)',
        borderWidth: 2,
        backdropBlur: 12,
      },
    },
    layer_game_src: {
      id: 'layer_game_src',
      name: '游戏采集源',
      type: 'obs-source',
      x: 72,
      y: 88,
      width: 1280,
      height: 720,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      borderRadius: 16,
      maskShape: 'none',
      obsSource: {
        role: 'game',
        sourceName: '游戏捕获 - 主画面',
        syncCrop: true,
        controller: { type: 'none' },
        filters: {
          color: {
            enabled: true,
            gamma: 0,
            contrast: 0.08,
            brightness: 0,
            saturation: 0.12,
            hueShift: 0,
            opacity: 1,
          },
          sharpness: {
            enabled: true,
            sharpness: 0.15,
          },
        },
      },
    },
    layer_vts_src: {
      id: 'layer_vts_src',
      name: 'VTS 皮套源',
      type: 'obs-source',
      x: 1380,
      y: 460,
      width: 480,
      height: 560,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      borderRadius: 16,
      maskShape: 'none',
      obsSource: {
        role: 'vts',
        sourceName: 'VTube Studio',
        syncCrop: false,
        controller: {
          type: 'vts',
          positionMode: 'obs-transform',
          presetId: 'default-corner',
        },
        filters: {},
      },
    },
    layer_danmuji: {
      id: 'layer_danmuji',
      name: '侧栏弹幕机',
      type: 'obs-module',
      x: 1396,
      y: 88,
      width: 452,
      height: 356,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      borderRadius: 14,
      maskShape: 'none',
      module: {
        moduleId: 'danmuji',
        style: 'glass',
        danmujiPreset: 'classic',
        danmujiFontSize: 18,
        danmujiOpacity: 0.9,
        maxDisplay: 18,
      },
    },
    layer_gamepad: {
      id: 'layer_gamepad',
      name: '手柄按键回显',
      type: 'vtsuru-widget',
      x: 72,
      y: 832,
      width: 390,
      height: 176,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      borderRadius: 14,
      maskShape: 'none',
      widget: {
        componentId: 'gamepad',
        configMode: 'shared',
        channelId: 'main-pad',
        scaleMode: 'fit',
        gamepadParams: {
          type: 'xbox',
          bodyId: 'midnight',
          pressedColor: '#23ade5',
          stickSensitivity: 1,
        },
      },
    },
    layer_title_text: {
      id: 'layer_title_text',
      name: '直播标题条',
      type: 'text',
      x: 492,
      y: 840,
      width: 860,
      height: 76,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      borderRadius: 12,
      maskShape: 'none',
      text: {
        content: '今夜实况 · 主线剧情推进中',
        fontFamily: 'Noto Sans SC',
        fontSize: 34,
        fontWeight: 700,
        color: '#f8fafc',
        align: 'left',
        lineHeight: 1.3,
        strokeWidth: 0,
        strokeColor: '#000000',
        shadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        padding: 16,
      },
    },
    layer_vfx_vignette: {
      id: 'layer_vfx_vignette',
      name: '电影暗角氛围',
      type: 'vfx',
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
      rotation: 0,
      opacity: 0.45,
      visible: true,
      locked: true,
      borderRadius: 0,
      maskShape: 'none',
      vfx: {
        mode: 'preset',
        blendMode: 'normal',
        preset: {
          id: 'vignette',
          intensity: 0.48,
          speed: 1,
          density: 0.4,
          size: 1,
          color1: '#020617',
          color2: '#23ade5',
          angle: 135,
          backdropBlur: 0,
          backdropBrightness: 1,
          backdropContrast: 1,
          backdropSaturate: 1,
          backdropHueRotate: 0,
          backdropGrayscale: 0,
          backdropSepia: 0,
        },
        shader: {
          templateId: 'gradient-wave',
          fragmentCode: '',
          speed: 1,
          intensity: 0.5,
          color1: '#23ade5',
          color2: '#818cf8',
          params: [0.5, 0.5, 0.5, 0.5],
        },
        media: {
          url: '',
          format: 'auto',
          alphaMode: 'native',
          keyColor: '#00ff00',
          keyThreshold: 0.35,
          keySmoothness: 0.1,
          objectFit: 'cover',
          loop: true,
          muted: true,
          playbackRate: 1,
          tintColor: '#ffffff',
          tintStrength: 0,
        },
      },
    },
    layer_chat_music: {
      id: 'layer_chat_music',
      name: '歌回点歌列表',
      type: 'obs-module',
      x: 92,
      y: 120,
      width: 480,
      height: 760,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      borderRadius: 16,
      maskShape: 'none',
      module: {
        moduleId: 'music-request',
        style: 'glass',
        maxDisplay: 12,
      },
    },
    layer_chat_avatar: {
      id: 'layer_chat_avatar',
      name: '歌回居中皮套',
      type: 'obs-source',
      x: 640,
      y: 120,
      width: 640,
      height: 840,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      borderRadius: 20,
      maskShape: 'arch',
      obsSource: {
        role: 'vts',
        sourceName: 'VTube Studio',
        syncCrop: false,
        controller: {
          type: 'vts',
          positionMode: 'vts-preset',
          presetId: 'singing-center',
        },
        filters: {},
      },
    },
    layer_chat_question: {
      id: 'layer_chat_question',
      name: '上屏提问箱卡片',
      type: 'obs-module',
      x: 1340,
      y: 160,
      width: 500,
      height: 400,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      borderRadius: 16,
      maskShape: 'none',
      module: {
        moduleId: 'question-display',
        style: 'glass',
      },
    },
    layer_global_marquee: {
      id: 'layer_global_marquee',
      name: '全局顶部公告条',
      type: 'marquee',
      x: 492,
      y: 932,
      width: 860,
      height: 56,
      rotation: 0,
      opacity: 0.95,
      visible: true,
      locked: false,
      borderRadius: 10,
      maskShape: 'none',
      marquee: {
        mode: 'text',
        direction: 'left',
        speed: 45,
        gap: 36,
        items: ['弹幕发送「点歌 + 歌名」即可点歌', '本周五 20:00 杂谈与歌回专场'],
        separator: '  ·  ',
        fontFamily: 'Noto Sans SC',
        fontSize: 20,
        fontWeight: 500,
        color: '#e2e8f0',
        strokeWidth: 0,
        strokeColor: '#000000',
        shadow: 'none',
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        padding: 12,
        images: [],
        imageHeight: 34,
        imageRadius: 6,
      },
    },
  }

  return {
    version: 1,
    canvas: {
      width: 1920,
      height: 1080,
      background: '#0b1120',
    },
    activeSceneId: 'scene_gaming',
    globalLayerIds: ['layer_global_marquee'],
    sceneOrder: ['scene_gaming', 'scene_chat'],
    scenes: {
      scene_gaming: {
        id: 'scene_gaming',
        name: '游戏实况主舞台',
        layerIds: [
          'layer_bg_panel',
          'layer_game_src',
          'layer_danmuji',
          'layer_gamepad',
          'layer_title_text',
          'layer_vts_src',
          'layer_vfx_vignette',
        ],
        transition: 'fade',
        obsSceneBinding: '直播-游戏场景',
      },
      scene_chat: {
        id: 'scene_chat',
        name: '歌回 / 杂谈舞台',
        layerIds: [
          'layer_bg_panel',
          'layer_chat_music',
          'layer_chat_avatar',
          'layer_chat_question',
          'layer_vfx_vignette',
        ],
        transition: 'slide-up',
        obsSceneBinding: '直播-杂谈场景',
      },
    },
    layers,
  }
}
