import type {
  GroupLayer,
  ObsLayerMaskShape,
  ObsModuleId,
  ObsSceneDocument,
  ObsSceneLayer,
  ObsSceneLayerType,
  ObsSourceController,
  ObsSourceRole,
  VfxBlendMode,
  VfxLayerConfig,
  VfxPresetId,
} from '@vtsuru/scene-core/obs-scene'

import { OBS_WIDGET_CATALOG } from '../../pages/manage/obs-store/types'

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
    description: '目标进度、时钟、手柄、键鼠投屏、转盘与 PNGTuber 挂件',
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

export const CANVAS_PRESETS = [
  { label: '1080p 横屏 (1920×1080)', width: 1920, height: 1080 },
  { label: '2K 横屏 (2560×1440)', width: 2560, height: 1440 },
  { label: '720p 横屏 (1280×720)', width: 1280, height: 720 },
  { label: '1080p 竖屏 (1080×1920)', width: 1080, height: 1920 },
] as const

export interface ObsSourceRolePreset {
  role: ObsSourceRole
  label: string
  badge: string
  defaultName: string
  description: string
  defaultWidth: number
  defaultHeight: number
  defaultController: ObsSourceController['type']
}

export const OBS_SOURCE_ROLE_PRESETS: readonly ObsSourceRolePreset[] = [
  {
    role: 'vts',
    label: 'VTube Studio 皮套',
    badge: 'VTS',
    defaultName: 'VTube Studio 皮套',
    description: '本地 Spout2 / 透明采集源，支持切场联动 VTS 机位、表情与热键',
    defaultWidth: 960,
    defaultHeight: 1080,
    defaultController: 'vts',
  },
  {
    role: 'avatar',
    label: '其他 VTuber 模型',
    badge: '形象',
    defaultName: 'VTuber 模型',
    description: '兼容 Warudo / VSeeFace / PrprLive / Veadotube / NDI 等任意皮套源',
    defaultWidth: 960,
    defaultHeight: 1080,
    defaultController: 'none',
  },
  {
    role: 'game',
    label: '游戏 / 窗口捕获',
    badge: '游戏',
    defaultName: '游戏画面',
    description: 'OBS 游戏捕获、窗口捕获或采集卡画面，支持夹心分层排版',
    defaultWidth: 1600,
    defaultHeight: 900,
    defaultController: 'none',
  },
  {
    role: 'camera',
    label: '摄像头 / 视频采集',
    badge: '镜头',
    defaultName: '摄像头',
    description: 'OBS 视频采集设备或虚拟摄像头画面',
    defaultWidth: 480,
    defaultHeight: 270,
    defaultController: 'none',
  },
  {
    role: 'generic',
    label: '通用 OBS 本地源',
    badge: '源',
    defaultName: 'OBS 本地源',
    description: '任意本地 OBS 场景源代理占位层',
    defaultWidth: 800,
    defaultHeight: 600,
    defaultController: 'none',
  },
] as const

export const OBS_SOURCE_ROLES = OBS_SOURCE_ROLE_PRESETS.map((p) => ({
  value: p.role,
  label: p.label,
  badge: p.badge,
}))

export const VFX_BLEND_MODE_OPTIONS: readonly { value: VfxBlendMode; label: string }[] = [
  { value: 'normal', label: '正常 (Normal)' },
  { value: 'screen', label: '滤色 / 提亮 (Screen)' },
  { value: 'overlay', label: '叠加 (Overlay)' },
  { value: 'soft-light', label: '柔光 (Soft Light)' },
  { value: 'multiply', label: '正片叠底 (Multiply)' },
  { value: 'lighten', label: '变亮 (Lighten)' },
  { value: 'color-dodge', label: '颜色减淡 (Dodge)' },
] as const

export type VfxPresetControlKey =
  | 'intensity'
  | 'speed'
  | 'density'
  | 'size'
  | 'color1'
  | 'color2'
  | 'angle'
  | 'backdrop'

export interface VfxPresetMeta {
  id: VfxPresetId
  label: string
  category: 'overlay' | 'particles' | 'backdrop'
  description: string
  recommendedBlendMode: VfxBlendMode
  controls: readonly VfxPresetControlKey[]
  defaults: Partial<VfxLayerConfig['preset']>
}

export const VFX_PRESET_LIST: readonly VfxPresetMeta[] = [
  {
    id: 'vignette',
    label: '电影暗角',
    category: 'overlay',
    description: '四周柔和压暗，突出中心人物或游戏主体',
    recommendedBlendMode: 'normal',
    controls: ['intensity', 'size', 'color1'],
    defaults: { intensity: 0.65, size: 1, color1: '#000000' },
  },
  {
    id: 'film-grain',
    label: '胶片颗粒',
    category: 'overlay',
    description: '实时动态噪点颗粒，营造胶片或复古监控质感',
    recommendedBlendMode: 'overlay',
    controls: ['intensity', 'speed', 'density', 'size'],
    defaults: { intensity: 0.35, speed: 1.2, density: 1, size: 1 },
  },
  {
    id: 'crt-scanlines',
    label: 'CRT 扫描线',
    category: 'overlay',
    description: '复古显像管水平扫描线与轻微滚屏闪烁',
    recommendedBlendMode: 'normal',
    controls: ['intensity', 'speed', 'size', 'color1'],
    defaults: { intensity: 0.45, speed: 0.8, size: 1, color1: '#000000' },
  },
  {
    id: 'vhs-glitch',
    label: 'VHS 复古干扰',
    category: 'overlay',
    description: '周期性横向信号条纹与色带闪烁效果',
    recommendedBlendMode: 'screen',
    controls: ['intensity', 'speed', 'density', 'color1', 'color2'],
    defaults: { intensity: 0.55, speed: 1.1, density: 1, color1: '#22d3ee', color2: '#f43f5e' },
  },
  {
    id: 'light-leak',
    label: '胶片漏光',
    category: 'overlay',
    description: '边缘流动的暖色或霓虹柔光光晕',
    recommendedBlendMode: 'screen',
    controls: ['intensity', 'speed', 'angle', 'color1', 'color2'],
    defaults: { intensity: 0.55, speed: 0.7, angle: 35, color1: '#fb923c', color2: '#f472b6' },
  },
  {
    id: 'letterbox',
    label: '电影黑边',
    category: 'overlay',
    description: '上下宽银幕遮幅黑边（2.39:1 / 自定义高度）',
    recommendedBlendMode: 'normal',
    controls: ['intensity', 'size', 'color1'],
    defaults: { intensity: 1, size: 1, color1: '#000000' },
  },
  {
    id: 'color-tint',
    label: '氛围渐变罩',
    category: 'overlay',
    description: '双色线性渐变氛围罩，适合快速统一画面冷暖调',
    recommendedBlendMode: 'soft-light',
    controls: ['intensity', 'angle', 'color1', 'color2'],
    defaults: { intensity: 0.35, angle: 135, color1: '#38bdf8', color2: '#f472b6' },
  },
  {
    id: 'sakura',
    label: '樱花飘落',
    category: 'particles',
    description: '轻盈旋转飘落的樱花花瓣氛围粒子',
    recommendedBlendMode: 'normal',
    controls: ['intensity', 'speed', 'density', 'size', 'color1', 'color2'],
    defaults: {
      intensity: 0.85,
      speed: 1,
      density: 1,
      size: 1,
      color1: '#fbcfe8',
      color2: '#f472b6',
    },
  },
  {
    id: 'snow',
    label: '冬日飘雪',
    category: 'particles',
    description: '多景深柔焦雪花缓缓飘落',
    recommendedBlendMode: 'screen',
    controls: ['intensity', 'speed', 'density', 'size', 'color1'],
    defaults: { intensity: 0.85, speed: 0.9, density: 1, size: 1, color1: '#ffffff' },
  },
  {
    id: 'rain',
    label: '细雨雨丝',
    category: 'particles',
    description: '斜向疾落雨丝氛围层',
    recommendedBlendMode: 'screen',
    controls: ['intensity', 'speed', 'density', 'size', 'color1', 'angle'],
    defaults: { intensity: 0.65, speed: 1.4, density: 1.1, size: 1, color1: '#bae6fd', angle: 14 },
  },
  {
    id: 'sparkles',
    label: '星尘 / 萤火虫',
    category: 'particles',
    description: '缓慢上升与呼吸闪烁的微光粒子',
    recommendedBlendMode: 'screen',
    controls: ['intensity', 'speed', 'density', 'size', 'color1', 'color2'],
    defaults: {
      intensity: 0.9,
      speed: 0.8,
      density: 1,
      size: 1,
      color1: '#fef08a',
      color2: '#38bdf8',
    },
  },
  {
    id: 'bokeh',
    label: '梦幻光斑',
    category: 'particles',
    description: '大景深柔和散景圆斑漂浮效果',
    recommendedBlendMode: 'screen',
    controls: ['intensity', 'speed', 'density', 'size', 'color1', 'color2'],
    defaults: {
      intensity: 0.55,
      speed: 0.6,
      density: 0.8,
      size: 1.2,
      color1: '#f9a8d4',
      color2: '#7dd3fc',
    },
  },
  {
    id: 'speed-lines',
    label: '动漫专注线',
    category: 'particles',
    description: '四周向中心汇聚的高燃漫画速度线',
    recommendedBlendMode: 'screen',
    controls: ['intensity', 'speed', 'density', 'size', 'color1'],
    defaults: { intensity: 0.75, speed: 1.5, density: 1.1, size: 1, color1: '#ffffff' },
  },
  {
    id: 'backdrop-filter',
    label: 'Web 局部滤镜',
    category: 'backdrop',
    description: '对同浏览器源槽位内下层 Web 组件施加模糊/调色/灰度',
    recommendedBlendMode: 'normal',
    controls: ['backdrop'],
    defaults: {
      intensity: 1,
      backdropBlur: 10,
      backdropBrightness: 100,
      backdropContrast: 105,
      backdropSaturate: 115,
      backdropHueRotate: 0,
      backdropGrayscale: 0,
      backdropSepia: 0,
    },
  },
] as const

export function getVfxPresetMeta(id: VfxPresetId): VfxPresetMeta {
  return VFX_PRESET_LIST.find((p) => p.id === id) ?? VFX_PRESET_LIST[0]!
}

export const VFX_PRESET_OPTIONS: readonly { value: VfxPresetId; label: string }[] =
  VFX_PRESET_LIST.map((p) => ({ value: p.id, label: p.label }))

const DEFAULT_SHADER_FRAGMENT_CODE = `// Shadertoy 兼容片元着色器
// 内置变量: iTime (秒), iResolution (vec2), uIntensity, uSpeed, uColor1, uColor2, uParam1..uParam4
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec2 p = uv * 2.0 - 1.0;
  p.x *= iResolution.x / max(1.0, iResolution.y);

  float t = iTime * (0.4 + uSpeed * 0.6);
  float wave = sin(p.x * 2.4 + t) * cos(p.y * 2.0 - t * 0.7);
  float band = smoothstep(0.15, 0.95, 0.5 + 0.5 * sin(p.y * 3.5 + wave * (1.2 + uParam1 * 2.0) - t));
  float edgeFade = smoothstep(1.35, 0.25, length(p * vec2(0.75, 1.0)));

  vec3 col = mix(uColor1, uColor2, band);
  float alpha = band * edgeFade * 0.42 * uIntensity;
  fragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}`

export interface VfxShaderTemplate {
  id: string
  label: string
  description: string
  color1: string
  color2: string
  paramLabels: [string, string, string, string]
  code: string
}

export const VFX_SHADER_TEMPLATES: readonly VfxShaderTemplate[] = [
  {
    id: 'aurora-veil',
    label: '极光薄雾',
    description: '流动的半透明极光色带叠加',
    color1: '#38bdf8',
    color2: '#c084fc',
    paramLabels: ['波纹扭曲', '保留', '保留', '保留'],
    code: DEFAULT_SHADER_FRAGMENT_CODE,
  },
  {
    id: 'cyber-grid-border',
    label: '霓虹边框扫描',
    description: '画面四周流动的赛博能量边框与光扫描',
    color1: '#22d3ee',
    color2: '#f43f5e',
    paramLabels: ['边框厚度', '扫描宽度', '角标高亮', '脉冲幅度'],
    code: `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  float thickness = 0.008 + uParam1 * 0.04;
  float border = 1.0 - smoothstep(0.0, thickness, edge);
  float glow = exp(-edge * (18.0 - uParam1 * 10.0));

  float t = iTime * (0.6 + uSpeed * 1.1);
  float sweep = 0.5 + 0.5 * sin((uv.x + uv.y) * (4.0 + uParam2 * 8.0) - t * 2.5);
  float pulse = 0.75 + 0.25 * uParam4 * sin(t * 3.0);

  vec3 col = mix(uColor1, uColor2, sweep);
  float alpha = clamp((border * 0.9 + glow * 0.45) * pulse * uIntensity, 0.0, 1.0);
  fragColor = vec4(col, alpha);
}`,
  },
  {
    id: 'holo-ring',
    label: '全息光环',
    description: '旋转扩散的科幻全息能量环，适合做角色光环或背景',
    color1: '#38bdf8',
    color2: '#a855f7',
    paramLabels: ['环半径', '环宽', '纹理频率', '闪烁'],
    code: `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = (fragCoord - 0.5 * iResolution.xy) / max(1.0, iResolution.y);
  float r = length(uv);
  float a = atan(uv.y, uv.x);
  float t = iTime * (0.5 + uSpeed);

  float targetR = 0.18 + uParam1 * 0.26;
  float width = 0.008 + uParam2 * 0.035;
  float wobble = sin(a * (6.0 + floor(uParam3 * 10.0)) + t * 2.0) * 0.012;
  float ring = exp(-pow((r - targetR - wobble) / width, 2.0));
  float outer = exp(-abs(r - targetR) * 14.0) * 0.35;

  float shimmer = 0.7 + 0.3 * uParam4 * sin(a * 3.0 - t * 3.2);
  vec3 col = mix(uColor1, uColor2, 0.5 + 0.5 * cos(a * 2.0 + t));
  float alpha = clamp((ring + outer) * shimmer * uIntensity, 0.0, 1.0);
  fragColor = vec4(col, alpha);
}`,
  },
  {
    id: 'pulse-vignette',
    label: '心跳警报暗角',
    description: '四周脉动发光暗角（可做低血量/高燃/警报氛围）',
    color1: '#ef4444',
    color2: '#f97316',
    paramLabels: ['覆盖范围', '脉动频率', '柔和度', '噪点微扰'],
    code: `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  vec2 d = (uv - 0.5) * 2.0;
  float dist = length(d * vec2(1.0, 1.0));
  float t = iTime * (1.5 + uSpeed * 2.5) * (0.5 + uParam2);
  float beat = pow(0.5 + 0.5 * sin(t), 2.0);
  float start = 0.55 - uParam1 * 0.35;
  float mask = smoothstep(start, start + 0.45 + uParam3 * 0.5, dist);
  float grain = fract(sin(dot(fragCoord.xy, vec2(12.9898, 78.233)) + iTime) * 43758.5453);
  mask *= 1.0 - uParam4 * 0.12 * grain;
  vec3 col = mix(uColor1, uColor2, beat * 0.6);
  fragColor = vec4(col, clamp(mask * (0.45 + 0.55 * beat) * uIntensity, 0.0, 1.0));
}`,
  },
  {
    id: 'caustic-shimmer',
    label: '水波焦散光影',
    description: '柔和晃动的水下波光焦散层，适合海洋/治愈主题',
    color1: '#38bdf8',
    color2: '#e0f2fe',
    paramLabels: ['波纹缩放', '对比锐度', '层次', '柔边'],
    code: `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float scale = 3.0 + uParam1 * 8.0;
  vec2 p = uv * scale;
  float t = iTime * (0.4 + uSpeed * 0.7);

  float v = 0.0;
  v += sin(p.x + t + sin(p.y * 1.2 - t * 0.8));
  v += sin(p.y * 1.4 - t * 1.1 + cos(p.x * 1.1 + t * 0.6));
  v += sin((p.x + p.y) * (0.9 + uParam3 * 0.6) + t * 0.7);
  v = abs(v / 3.0);

  float caustic = pow(1.0 - clamp(v, 0.0, 1.0), 2.0 + uParam2 * 5.0);
  float fade = smoothstep(0.0, 0.2 + uParam4 * 0.3, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
  vec3 col = mix(uColor1, uColor2, caustic);
  fragColor = vec4(col, clamp(caustic * fade * 0.55 * uIntensity, 0.0, 1.0));
}`,
  },
  {
    id: 'glitch-bars',
    label: '故障扫描光带',
    description: '随机跳动的 RGB 故障细条纹叠加',
    color1: '#06b6d4',
    color2: '#ec4899',
    paramLabels: ['条纹密度', '触发频率', '条纹细度', '闪烁强度'],
    code: `float hash(float n) { return fract(sin(n) * 43758.5453123); }

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float stepTime = floor(iTime * (6.0 + uSpeed * 12.0));
  float row = floor(uv.y * (18.0 + uParam1 * 64.0));
  float n = hash(row * 17.3 + stepTime * 3.1);
  float gate = step(0.86 - uParam2 * 0.35, n);
  float xShift = hash(row * 31.7 + stepTime);
  float seg = step(xShift * 0.6, uv.x) * step(uv.x, xShift * 0.6 + 0.2 + uParam3 * 0.5);
  float flick = 0.6 + 0.4 * uParam4 * hash(stepTime + row);
  vec3 col = mix(uColor1, uColor2, step(0.5, hash(row + stepTime * 7.0)));
  fragColor = vec4(col, clamp(gate * seg * flick * 0.65 * uIntensity, 0.0, 1.0));
}`,
  },
] as const

export function getVfxShaderTemplate(id: string): VfxShaderTemplate {
  return VFX_SHADER_TEMPLATES.find((t) => t.id === id) ?? VFX_SHADER_TEMPLATES[0]!
}

export function detectVfxMediaFormat(
  url: string,
  explicit: VfxLayerConfig['media']['format'],
): Exclude<VfxLayerConfig['media']['format'], 'auto'> {
  if (explicit !== 'auto') return explicit
  const clean = (url.split(/[?#]/)[0] ?? '').toLowerCase()
  if (clean.endsWith('.lottie') || clean.endsWith('.json')) return 'lottie'
  if (clean.endsWith('.riv')) return 'rive'
  if (clean.endsWith('.svga')) return 'svga'
  if (clean.endsWith('.pag')) return 'pag'
  if (
    clean.endsWith('.webm') ||
    clean.endsWith('.mp4') ||
    clean.endsWith('.mov') ||
    clean.endsWith('.m4v') ||
    clean.endsWith('.ogv')
  ) {
    return 'video'
  }
  if (
    clean.endsWith('.png') ||
    clean.endsWith('.apng') ||
    clean.endsWith('.webp') ||
    clean.endsWith('.gif') ||
    clean.endsWith('.jpg') ||
    clean.endsWith('.jpeg')
  ) {
    return 'image'
  }
  return 'video'
}

export const WIDGET_COMPONENT_OPTIONS: readonly {
  id: string
  label: string
  urlOnly?: boolean
}[] = OBS_WIDGET_CATALOG.map((item) => ({
  id: item.id,
  label: item.name,
  urlOnly: item.urlOnly,
}))

const BRIDGE_WIDGET_IDS = new Set(
  OBS_WIDGET_CATALOG.filter((item) => !item.urlOnly).map((item) => item.id),
)

export function isBridgeWidget(componentId: string): boolean {
  return BRIDGE_WIDGET_IDS.has(componentId)
}

export function buildIsolatedChannelId(layerId: string): string {
  const cleaned = layerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)
  return `sc_${cleaned || generateSceneId('ch')}`
}

export function generateSceneId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
}

export function createGroupLayer(
  name: string,
  bounds: { x: number; y: number; width: number; height: number },
  childIds: string[] = [],
): GroupLayer {
  return {
    id: generateSceneId('grp'),
    name,
    type: 'group',
    x: bounds.x,
    y: bounds.y,
    width: Math.max(24, bounds.width),
    height: Math.max(24, bounds.height),
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    borderRadius: 0,
    maskShape: 'none',
    group: {
      childIds,
      clipContent: false,
      scaleChildren: true,
      collapsed: false,
    },
  }
}

export function createDefaultLayer(
  type: ObsSceneLayerType,
  seq: number,
  options?: {
    widgetComponentId?: string
    moduleId?: ObsModuleId
    canvas?: { width: number; height: number }
  },
): ObsSceneLayer {
  const id = generateSceneId('layer')
  const offset = (seq % 8) * 24
  const canvasW = options?.canvas?.width ?? 1920
  const canvasH = options?.canvas?.height ?? 1080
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
          moduleId: options?.moduleId ?? ('danmuji' as ObsModuleId),
          style: 'glass',
          danmujiPreset: 'classic',
          danmujiFontSize: 18,
          danmujiOpacity: 0.9,
          maxDisplay: 20,
        },
      }
    case 'vtsuru-widget': {
      const componentId = options?.widgetComponentId ?? 'goal'
      const widgetMeta = OBS_WIDGET_CATALOG.find((w) => w.id === componentId)
      return {
        ...base,
        name: widgetMeta?.name ?? `${LAYER_TYPE_LABEL_MAP[type]} ${seq}`,
        type: 'vtsuru-widget',
        width: 440,
        height: 220,
        widget: {
          componentId,
          configMode: 'shared',
          channelId: 'default',
          scaleMode: 'fit',
          ...(componentId === 'gamepad'
            ? {
                gamepadParams: {
                  type: 'xbox',
                  bodyId: 'xsx-black',
                  pressedColor: '#23ade5',
                  stickSensitivity: 15,
                },
              }
            : {}),
        },
      }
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
        width: canvasW,
        height: canvasH,
        vfx: {
          mode: 'preset',
          blendMode: 'normal',
          preset: {
            id: 'vignette',
            intensity: 0.65,
            speed: 1,
            density: 1,
            size: 1,
            color1: '#000000',
            color2: '#38bdf8',
            angle: 135,
            backdropBlur: 8,
            backdropBrightness: 100,
            backdropContrast: 100,
            backdropSaturate: 100,
            backdropHueRotate: 0,
            backdropGrayscale: 0,
            backdropSepia: 0,
          },
          shader: {
            templateId: 'aurora-veil',
            fragmentCode: DEFAULT_SHADER_FRAGMENT_CODE,
            speed: 1,
            intensity: 0.8,
            color1: '#38bdf8',
            color2: '#c084fc',
            params: [0.5, 0.5, 0.5, 0.5],
          },
          media: {
            url: '',
            format: 'auto',
            alphaMode: 'native',
            keyColor: '#00ff00',
            keyThreshold: 0.14,
            keySmoothness: 0.12,
            objectFit: 'contain',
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
        width: Math.min(600, Math.round(canvasW * 0.35)),
        height: Math.min(400, Math.round(canvasH * 0.35)),
        group: {
          childIds: [],
          clipContent: false,
          scaleChildren: true,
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
          enabled: true,
          colorPreset: 'custom',
          color: {
            enabled: true,
            gamma: 0,
            contrast: 0.08,
            brightness: 0,
            saturation: 0.12,
            hueShift: 0,
            opacity: 1,
            colorMultiply: '#ffffff',
            colorAdd: '#000000',
          },
          sharpness: {
            enabled: true,
            sharpness: 0.15,
            amount: 0.15,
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
          bodyId: 'xsx-black',
          pressedColor: '#23ade5',
          stickSensitivity: 15,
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
          backdropBrightness: 100,
          backdropContrast: 100,
          backdropSaturate: 100,
          backdropHueRotate: 0,
          backdropGrayscale: 0,
          backdropSepia: 0,
        },
        shader: {
          templateId: 'aurora-veil',
          fragmentCode: DEFAULT_SHADER_FRAGMENT_CODE,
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
          keyThreshold: 0.14,
          keySmoothness: 0.12,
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
