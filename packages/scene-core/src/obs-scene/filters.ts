export const VTSURU_OBS_FILTER_PREFIX = '[VTsuru] '

export type ObsNativeFilterKey = 'color' | 'sharpness' | 'lut' | 'shader'

export type ObsColorPresetId =
  | 'none'
  | 'fresh'
  | 'warm-film'
  | 'cyber-neon'
  | 'cool-cinematic'
  | 'vintage-bw'
  | 'soft-pastel'
  | 'dark-night'
  | 'custom'

export interface ObsNativeFilterDescriptor {
  key: ObsNativeFilterKey
  obsFilterName: string
  obsFilterKind: string
  label: string
}

export const OBS_NATIVE_FILTER_DESCRIPTORS: Record<ObsNativeFilterKey, ObsNativeFilterDescriptor> =
  {
    color: {
      key: 'color',
      obsFilterName: `${VTSURU_OBS_FILTER_PREFIX}色彩校正`,
      obsFilterKind: 'color_filter_v2',
      label: '色彩校正',
    },
    sharpness: {
      key: 'sharpness',
      obsFilterName: `${VTSURU_OBS_FILTER_PREFIX}画面锐化`,
      obsFilterKind: 'sharpness_filter_v2',
      label: '画面锐化',
    },
    lut: {
      key: 'lut',
      obsFilterName: `${VTSURU_OBS_FILTER_PREFIX}LUT 调色`,
      obsFilterKind: 'color_grade_filter',
      label: 'LUT 调色',
    },
    shader: {
      key: 'shader',
      obsFilterName: `${VTSURU_OBS_FILTER_PREFIX}Shader 滤镜`,
      obsFilterKind: 'shader_filter',
      label: 'Shader 滤镜',
    },
  }

export interface ObsNativeColorFilterConfig {
  enabled: boolean
  gamma: number
  contrast: number
  brightness: number
  saturation: number
  hueShift: number
  opacity: number
  colorMultiply?: string
  colorAdd?: string
}

export interface ObsNativeSharpnessFilterConfig {
  enabled: boolean
  sharpness?: number
  amount?: number
}

export interface ObsNativeLutFilterConfig {
  enabled: boolean
  presetId?: string
  customPath?: string
  customUrl?: string
  inlineCubeText?: string
  customName?: string
  imagePath?: string
  amount: number
}

export interface ObsNativeShaderFilterConfig {
  enabled: boolean
  presetId?: string
  customPath?: string
  customCode?: string
  customName?: string
  shaderText?: string
  intensity?: number
  speed?: number
  param1?: number
  param2?: number
  expandSize?: number
}

export interface ObsNativeFilterConfig {
  enabled?: boolean
  colorPreset?: ObsColorPresetId
  color?: ObsNativeColorFilterConfig
  sharpness?: ObsNativeSharpnessFilterConfig
  lut?: ObsNativeLutFilterConfig
  shader?: ObsNativeShaderFilterConfig
  shaderFilter?: ObsNativeShaderFilterConfig
}

export interface BuiltObsFilterPayload {
  name: string
  kind: string
  enabled: boolean
  settings: Record<string, unknown>
}

export interface ObsColorPresetMeta {
  id: Exclude<ObsColorPresetId, 'custom'>
  label: string
  description: string
  values: {
    gamma: number
    contrast: number
    brightness: number
    saturation: number
    hueShift: number
    opacity: number
    colorMultiply: string
    colorAdd: string
  }
}

export const OBS_COLOR_PRESETS: readonly ObsColorPresetMeta[] = [
  {
    id: 'none',
    label: '原始画面',
    description: '不做色彩调整',
    values: {
      gamma: 0,
      contrast: 0,
      brightness: 0,
      saturation: 0,
      hueShift: 0,
      opacity: 1,
      colorMultiply: '#ffffff',
      colorAdd: '#000000',
    },
  },
  {
    id: 'fresh',
    label: '日系通透',
    description: '略微提亮、清新柔和，适合杂谈与室内摄像头',
    values: {
      gamma: 0.14,
      contrast: -0.05,
      brightness: 0.04,
      saturation: 0.12,
      hueShift: -2,
      opacity: 1,
      colorMultiply: '#f8fcff',
      colorAdd: '#000000',
    },
  },
  {
    id: 'warm-film',
    label: '胶片暖调',
    description: '温暖柔和的胶片色彩，提升温馨氛围',
    values: {
      gamma: 0.06,
      contrast: 0.08,
      brightness: 0.02,
      saturation: 0.16,
      hueShift: 6,
      opacity: 1,
      colorMultiply: '#fff4e6',
      colorAdd: '#080400',
    },
  },
  {
    id: 'cyber-neon',
    label: '赛博霓虹',
    description: '高对比高饱和微偏青紫，突出电竞赛博感',
    values: {
      gamma: -0.08,
      contrast: 0.22,
      brightness: -0.02,
      saturation: 0.42,
      hueShift: -12,
      opacity: 1,
      colorMultiply: '#eef2ff',
      colorAdd: '#000000',
    },
  },
  {
    id: 'cool-cinematic',
    label: '冷调电影',
    description: '微冷低饱和高质感，适合剧情游戏与歌回',
    values: {
      gamma: -0.06,
      contrast: 0.16,
      brightness: -0.03,
      saturation: -0.18,
      hueShift: -8,
      opacity: 1,
      colorMultiply: '#e8f4ff',
      colorAdd: '#000000',
    },
  },
  {
    id: 'vintage-bw',
    label: '复古黑白',
    description: '高对比经典单色电影画面',
    values: {
      gamma: -0.05,
      contrast: 0.25,
      brightness: 0,
      saturation: -1,
      hueShift: 0,
      opacity: 1,
      colorMultiply: '#ffffff',
      colorAdd: '#000000',
    },
  },
  {
    id: 'soft-pastel',
    label: '柔雾粉彩',
    description: '轻微低对比粉嫩柔和风格，适合可爱系皮套',
    values: {
      gamma: 0.18,
      contrast: -0.1,
      brightness: 0.05,
      saturation: 0.08,
      hueShift: 4,
      opacity: 1,
      colorMultiply: '#fff0f6',
      colorAdd: '#050004',
    },
  },
  {
    id: 'dark-night',
    label: '暗夜护眼',
    description: '适度降亮防刺眼，适合深夜杂谈/恐怖游戏',
    values: {
      gamma: -0.22,
      contrast: 0.1,
      brightness: -0.08,
      saturation: -0.1,
      hueShift: 0,
      opacity: 1,
      colorMultiply: '#e2e8f0',
      colorAdd: '#000000',
    },
  },
] as const

export interface ObsBuiltinLutPreset {
  id: string
  label: string
  description: string
}

export const OBS_BUILTIN_LUT_PRESETS: readonly ObsBuiltinLutPreset[] = [
  {
    id: 'teal-orange',
    label: '青橙电影 (Teal & Orange)',
    description: '暗部偏青蓝、高光偏暖橙的经典院线调色',
  },
  {
    id: 'fuji-fresh',
    label: '富士清新 (Fuji Fresh)',
    description: '高光清透、暗部微绿蓝的日系人像质感',
  },
  {
    id: 'kodak-gold',
    label: '柯达暖金 (Kodak Gold)',
    description: '柔和怀旧暖金色调，适合歌回与谈心',
  },
  {
    id: 'cyberpunk-blue',
    label: '赛博蓝紫 (Cyberpunk)',
    description: '冷青暗部与品红高光碰撞的赛博调色',
  },
  { id: 'mono-noir', label: '黑白胶片 (Mono Noir)', description: '高反差胶片感黑白 LUT' },
] as const

export interface ObsShaderFilterPreset {
  id: string
  label: string
  description: string
  param1Label: string
  param2Label: string
  hlslCode: string
}

export const OBS_SHADER_FILTER_PRESETS: readonly ObsShaderFilterPreset[] = [
  {
    id: 'rgb-split',
    label: 'RGB 色差分离',
    description: '对真实画面施加色散/故障 RGB 通道偏移',
    param1Label: '水平偏移',
    param2Label: '纵向抖动',
    hlslCode: `uniform float intensity = 0.5;
uniform float speed = 1.0;
uniform float param1 = 0.5;
uniform float param2 = 0.5;
float4 mainImage(VertData v_in) : TARGET {
  float t = elapsed_time * (1.0 + speed * 3.0);
  float offset = (0.002 + param1 * 0.018) * intensity * (0.65 + 0.35 * sin(t * 2.7));
  float yOff = sin(v_in.uv.y * 40.0 + t * 5.0) * 0.004 * param2 * intensity;
  float4 baseCol = image.Sample(textureSampler, v_in.uv);
  float r = image.Sample(textureSampler, v_in.uv + float2(offset, yOff)).r;
  float b = image.Sample(textureSampler, v_in.uv - float2(offset, yOff)).b;
  return float4(r, baseCol.g, b, baseCol.a);
}`,
  },
  {
    id: 'crt-curve',
    label: 'CRT 曲面扫描线',
    description: '经典街机/电视机桶形曲面畸变 + 扫描线 + 暗角',
    param1Label: '曲面弯度',
    param2Label: '扫描线密度',
    hlslCode: `uniform float intensity = 0.6;
uniform float speed = 1.0;
uniform float param1 = 0.5;
uniform float param2 = 0.5;
float4 mainImage(VertData v_in) : TARGET {
  float2 centered = v_in.uv * 2.0 - 1.0;
  float2 curved = centered * (1.0 + (0.05 + param1 * 0.25) * intensity * dot(centered, centered));
  float2 uv = curved * 0.5 + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return float4(0.0, 0.0, 0.0, 1.0);
  float4 col = image.Sample(textureSampler, uv);
  float scan = 1.0 - (0.12 + 0.25 * intensity) * (0.5 + 0.5 * sin(uv.y * (180.0 + param2 * 420.0) * 3.14159 + elapsed_time * speed * 6.0));
  col.rgb *= scan * clamp(1.0 - 0.35 * intensity * dot(centered * 0.75, centered * 0.75), 0.0, 1.0);
  return col;
}`,
  },
  {
    id: 'pixelate',
    label: '复古像素化',
    description: '将直播画面实时转为像素游戏马赛克风',
    param1Label: '像素块大小',
    param2Label: '色彩量化',
    hlslCode: `uniform float intensity = 0.5;
uniform float param1 = 0.4;
uniform float param2 = 0.2;
float4 mainImage(VertData v_in) : TARGET {
  float block = max(1.0, (2.0 + param1 * 28.0) * intensity);
  float2 grid = uv_size / block;
  float2 uv = (floor(v_in.uv * grid) + 0.5) / grid;
  float4 col = image.Sample(textureSampler, uv);
  if (param2 > 0.05) { float levels = max(4.0, 32.0 - param2 * 26.0); col.rgb = floor(col.rgb * levels + 0.5) / levels; }
  return col;
}`,
  },
  {
    id: 'wave-ripple',
    label: '水波梦幻扭曲',
    description: '对画面施加柔和正弦波纹畸变，适合转场或回忆氛围',
    param1Label: '波纹频率',
    param2Label: '扭曲幅度',
    hlslCode: `uniform float intensity = 0.45;
uniform float speed = 1.0;
uniform float param1 = 0.5;
uniform float param2 = 0.5;
float4 mainImage(VertData v_in) : TARGET {
  float freq = 8.0 + param1 * 32.0;
  float amp = (0.002 + param2 * 0.025) * intensity;
  float t = elapsed_time * (1.2 + speed * 2.5);
  float2 uv = v_in.uv;
  uv.x += sin(uv.y * freq + t) * amp;
  uv.y += cos(uv.x * freq - t * 0.8) * amp * 0.7;
  return image.Sample(textureSampler, clamp(uv, 0.0, 1.0));
}`,
  },
  {
    id: 'fisheye',
    label: '鱼眼广角畸变',
    description: '夸张广角鱼眼特效，适合搞笑/整活瞬间',
    param1Label: '畸变强度',
    param2Label: '边缘缩放',
    hlslCode: `uniform float intensity = 0.55;
uniform float param1 = 0.6;
uniform float param2 = 0.5;
float4 mainImage(VertData v_in) : TARGET {
  float2 p = v_in.uv * 2.0 - 1.0;
  float r = length(p);
  float2 uv = (r > 0.0001) ? (normalize(p) * pow(r, 1.0 + (param1 * 1.4) * intensity) / (0.8 + param2 * 0.4)) * 0.5 + 0.5 : v_in.uv;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return float4(0.0, 0.0, 0.0, 0.0);
  return image.Sample(textureSampler, uv);
}`,
  },
  {
    id: 'dreamy-bloom',
    label: '梦幻柔光辉光',
    description: '高光溢出柔焦（Bloom），打造唯美梦幻氛围',
    param1Label: '发光半径',
    param2Label: '高光阈值',
    hlslCode: `uniform float intensity = 0.5;
uniform float param1 = 0.5;
uniform float param2 = 0.5;
float4 mainImage(VertData v_in) : TARGET {
  float4 baseCol = image.Sample(textureSampler, v_in.uv);
  float2 stepUv = uv_pixel_interval * (2.0 + param1 * 10.0);
  float3 acc = float3(0.0, 0.0, 0.0);
  float thresh = 0.35 + param2 * 0.45;
  for (int x = -1; x <= 1; x++) { for (int y = -1; y <= 1; y++) {
    float3 s = image.Sample(textureSampler, v_in.uv + float2(x, y) * stepUv).rgb;
    acc += s * smoothstep(thresh, thresh + 0.25, dot(s, float3(0.2126, 0.7152, 0.0722)));
  }}
  return float4(saturate(baseCol.rgb + (acc / 9.0) * intensity * 1.1), baseCol.a);
}`,
  },
] as const

export function getObsColorPreset(id: ObsColorPresetId): ObsColorPresetMeta | undefined {
  return OBS_COLOR_PRESETS.find((p) => p.id === id)
}

export function getObsShaderFilterPreset(id: string): ObsShaderFilterPreset {
  return OBS_SHADER_FILTER_PRESETS.find((p) => p.id === id) ?? OBS_SHADER_FILTER_PRESETS[0]!
}

export function createDefaultObsNativeFilterConfig(): ObsNativeFilterConfig {
  return {
    enabled: false,
    colorPreset: 'none',
    color: {
      enabled: false,
      gamma: 0,
      contrast: 0,
      brightness: 0,
      saturation: 0,
      hueShift: 0,
      opacity: 1,
      colorMultiply: '#ffffff',
      colorAdd: '#000000',
    },
    sharpness: {
      enabled: false,
      sharpness: 0.2,
      amount: 0.2,
    },
    lut: {
      enabled: false,
      presetId: 'teal-orange',
      imagePath: '',
      amount: 0.75,
    },
    shaderFilter: {
      enabled: false,
      presetId: 'rgb-split',
      intensity: 0.5,
      speed: 1,
      param1: 0.5,
      param2: 0.5,
      expandSize: 0,
    },
  }
}

export function buildObsNativeFilterPreviewCss(
  config?: ObsNativeFilterConfig | null,
): string | undefined {
  if (!config || config.enabled === false) return undefined
  const parts: string[] = []
  if (config.color?.enabled) {
    const c = config.color
    const brightness = Math.max(0.1, 1 + c.brightness * 0.8 + c.gamma * 0.22)
    const contrast = Math.max(0.1, 1 + c.contrast * 0.65)
    const saturate = Math.max(0, 1 + c.saturation)
    if (Math.abs(brightness - 1) > 0.005) parts.push(`brightness(${brightness.toFixed(3)})`)
    if (Math.abs(contrast - 1) > 0.005) parts.push(`contrast(${contrast.toFixed(3)})`)
    if (Math.abs(saturate - 1) > 0.005) parts.push(`saturate(${saturate.toFixed(3)})`)
    if (Math.abs(c.hueShift) > 0.5) parts.push(`hue-rotate(${Math.round(c.hueShift)}deg)`)
  }
  if (config.lut?.enabled && config.lut.amount > 0.02) {
    const amt = config.lut.amount
    if (config.lut.presetId === 'mono-noir') {
      parts.push(`grayscale(${Math.min(1, amt).toFixed(2)})`)
      parts.push(`contrast(${(1 + 0.22 * amt).toFixed(2)})`)
    } else if (config.lut.presetId === 'kodak-gold') {
      parts.push(`sepia(${(0.28 * amt).toFixed(2)})`)
      parts.push(`saturate(${(1 + 0.18 * amt).toFixed(2)})`)
    } else if (config.lut.presetId === 'teal-orange') {
      parts.push(`contrast(${(1 + 0.14 * amt).toFixed(2)})`)
      parts.push(`saturate(${(1 + 0.2 * amt).toFixed(2)})`)
    } else if (config.lut.presetId === 'cyberpunk-blue') {
      parts.push(`hue-rotate(${Math.round(-16 * amt)}deg)`)
      parts.push(`saturate(${(1 + 0.35 * amt).toFixed(2)})`)
    } else if (config.lut.presetId === 'fuji-fresh') {
      parts.push(`brightness(${(1 + 0.06 * amt).toFixed(2)})`)
      parts.push(`saturate(${(1 + 0.14 * amt).toFixed(2)})`)
    }
  }
  return parts.length > 0 ? parts.join(' ') : undefined
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v))
}

function sCurve(v: number, strength: number): number {
  const s = v * v * (3 - 2 * v)
  return clamp01(v + (s - v) * strength)
}

export function generateBuiltinCubeLut(presetId: string): string {
  const size = 17
  const lines: string[] = [
    `TITLE "VTsuru ${presetId}"`,
    `LUT_3D_SIZE ${size}`,
    'DOMAIN_MIN 0.0 0.0 0.0',
    'DOMAIN_MAX 1.0 1.0 1.0',
  ]

  for (let b = 0; b < size; b++) {
    const fb = b / (size - 1)
    for (let g = 0; g < size; g++) {
      const fg = g / (size - 1)
      for (let r = 0; r < size; r++) {
        const fr = r / (size - 1)
        const luma = 0.2126 * fr + 0.7152 * fg + 0.0722 * fb
        let outR = fr
        let outG = fg
        let outB = fb

        if (presetId === 'teal-orange') {
          const shadow = 1 - luma
          outR = sCurve(fr + luma * 0.09 - shadow * 0.04, 0.35)
          outG = sCurve(fg + luma * 0.02 + shadow * 0.02, 0.28)
          outB = sCurve(fb + shadow * 0.11 - luma * 0.06, 0.35)
        } else if (presetId === 'fuji-fresh') {
          const shadow = 1 - luma
          outR = sCurve(clamp01(fr * 0.99 + 0.015), 0.15)
          outG = sCurve(clamp01(fg * 1.03 + shadow * 0.03), 0.15)
          outB = sCurve(clamp01(fb * 1.04 + shadow * 0.05), 0.15)
        } else if (presetId === 'kodak-gold') {
          const mid = 1 - Math.abs(luma - 0.5) * 2
          outR = sCurve(fr * 1.06 + mid * 0.05 + 0.015, 0.25)
          outG = sCurve(fg * 1.01 + mid * 0.02 + 0.008, 0.22)
          outB = sCurve(fb * 0.9 + 0.02, 0.2)
        } else if (presetId === 'cyberpunk-blue') {
          const shadow = 1 - luma
          outR = sCurve(fr + luma * 0.14 - shadow * 0.05, 0.45)
          outG = sCurve(fg - 0.03 + shadow * 0.05, 0.38)
          outB = sCurve(fb + 0.12 + shadow * 0.08, 0.42)
        } else if (presetId === 'mono-noir') {
          const m = sCurve(luma, 0.55)
          outR = m
          outG = m
          outB = clamp01(m * 1.02)
        }

        lines.push(
          `${clamp01(outR).toFixed(5)} ${clamp01(outG).toFixed(5)} ${clamp01(outB).toFixed(5)}`,
        )
      }
    }
  }

  return `${lines.join('\n')}\n`
}

function hexToObsAbgr(hex: string, alpha = 255): number {
  const clean = hex.trim().replace(/^#/, '')
  let r = 255
  let g = 255
  let b = 255
  if (clean.length === 3) {
    r = Number.parseInt((clean[0] ?? 'f') + (clean[0] ?? 'f'), 16)
    g = Number.parseInt((clean[1] ?? 'f') + (clean[1] ?? 'f'), 16)
    b = Number.parseInt((clean[2] ?? 'f') + (clean[2] ?? 'f'), 16)
  } else if (clean.length >= 6) {
    r = Number.parseInt(clean.slice(0, 2), 16)
    g = Number.parseInt(clean.slice(2, 4), 16)
    b = Number.parseInt(clean.slice(4, 6), 16)
  }
  const a = Math.max(0, Math.min(255, Math.round(alpha)))
  return (((a & 0xff) << 24) | ((b & 0xff) << 16) | ((g & 0xff) << 8) | (r & 0xff)) >>> 0
}

export function buildObsFilterPayloads(
  config: ObsNativeFilterConfig | undefined,
): BuiltObsFilterPayload[] {
  if (!config) return []
  const masterEnabled = config.enabled !== false
  const items: BuiltObsFilterPayload[] = []

  if (config.color) {
    const desc = OBS_NATIVE_FILTER_DESCRIPTORS.color
    const settings: Record<string, unknown> = {
      gamma: config.color.gamma,
      contrast: config.color.contrast,
      brightness: config.color.brightness,
      saturation: config.color.saturation,
      hue_shift: config.color.hueShift,
      opacity: config.color.opacity,
    }
    if (config.color.colorMultiply) {
      settings.color_multiply = hexToObsAbgr(
        config.color.colorMultiply,
        Math.round(config.color.opacity * 255),
      )
    }
    if (config.color.colorAdd && config.color.colorAdd !== '#000000') {
      settings.color_add = hexToObsAbgr(config.color.colorAdd, 255)
    }
    items.push({
      name: desc.obsFilterName,
      kind: desc.obsFilterKind,
      enabled: masterEnabled && config.color.enabled,
      settings,
    })
  }

  if (config.sharpness) {
    const desc = OBS_NATIVE_FILTER_DESCRIPTORS.sharpness
    items.push({
      name: desc.obsFilterName,
      kind: desc.obsFilterKind,
      enabled: masterEnabled && config.sharpness.enabled,
      settings: {
        sharpness: config.sharpness.amount ?? config.sharpness.sharpness ?? 0.2,
      },
    })
  }

  if (config.lut) {
    const desc = OBS_NATIVE_FILTER_DESCRIPTORS.lut
    const imagePath = config.lut.customPath || config.lut.imagePath || ''
    items.push({
      name: desc.obsFilterName,
      kind: desc.obsFilterKind,
      enabled: masterEnabled && config.lut.enabled,
      settings: {
        image_path: imagePath,
        clut_amount: config.lut.amount,
      },
    })
  }

  const shaderCfg = config.shaderFilter ?? config.shader
  if (shaderCfg) {
    const desc = OBS_NATIVE_FILTER_DESCRIPTORS.shader
    const preset = shaderCfg.presetId ? getObsShaderFilterPreset(shaderCfg.presetId) : undefined
    const shaderText =
      shaderCfg.presetId === 'custom'
        ? (shaderCfg.customCode ?? shaderCfg.shaderText ?? '')
        : (shaderCfg.shaderText ?? preset?.hlslCode ?? shaderCfg.customCode ?? '')

    items.push({
      name: desc.obsFilterName,
      kind: desc.obsFilterKind,
      enabled: masterEnabled && shaderCfg.enabled,
      settings: {
        from_effect_file: Boolean(shaderCfg.customPath),
        shader_file_name: shaderCfg.customPath ?? '',
        shader_text: shaderText,
        intensity: shaderCfg.intensity ?? 0.5,
        speed: shaderCfg.speed ?? 1,
        param1: shaderCfg.param1 ?? 0.5,
        param2: shaderCfg.param2 ?? 0.5,
        expand_left: shaderCfg.expandSize ?? 0,
        expand_right: shaderCfg.expandSize ?? 0,
        expand_top: shaderCfg.expandSize ?? 0,
        expand_bottom: shaderCfg.expandSize ?? 0,
      },
    })
  }

  return items
}
