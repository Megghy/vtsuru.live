export const VTSURU_OBS_FILTER_PREFIX = '[VTsuru] '

export type ObsNativeFilterKey = 'color' | 'sharpness' | 'lut' | 'shader'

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

export interface ObsNativeFilterConfig {
  color?: {
    enabled: boolean
    gamma: number
    contrast: number
    brightness: number
    saturation: number
    hueShift: number
    opacity: number
  }
  sharpness?: {
    enabled: boolean
    sharpness: number
  }
  lut?: {
    enabled: boolean
    imagePath: string
    amount: number
  }
  shader?: {
    enabled: boolean
    shaderText: string
    expandSize?: number
  }
}

export interface BuiltObsFilterPayload {
  name: string
  kind: string
  enabled: boolean
  settings: Record<string, unknown>
}

export function buildObsFilterPayloads(
  config: ObsNativeFilterConfig | undefined,
): BuiltObsFilterPayload[] {
  if (!config) return []
  const items: BuiltObsFilterPayload[] = []

  if (config.color) {
    const desc = OBS_NATIVE_FILTER_DESCRIPTORS.color
    items.push({
      name: desc.obsFilterName,
      kind: desc.obsFilterKind,
      enabled: config.color.enabled,
      settings: {
        gamma: config.color.gamma,
        contrast: config.color.contrast,
        brightness: config.color.brightness,
        saturation: config.color.saturation,
        hue_shift: config.color.hueShift,
        opacity: config.color.opacity,
      },
    })
  }

  if (config.sharpness) {
    const desc = OBS_NATIVE_FILTER_DESCRIPTORS.sharpness
    items.push({
      name: desc.obsFilterName,
      kind: desc.obsFilterKind,
      enabled: config.sharpness.enabled,
      settings: {
        sharpness: config.sharpness.sharpness,
      },
    })
  }

  if (config.lut) {
    const desc = OBS_NATIVE_FILTER_DESCRIPTORS.lut
    items.push({
      name: desc.obsFilterName,
      kind: desc.obsFilterKind,
      enabled: config.lut.enabled,
      settings: {
        image_path: config.lut.imagePath,
        clut_amount: config.lut.amount,
      },
    })
  }

  if (config.shader) {
    const desc = OBS_NATIVE_FILTER_DESCRIPTORS.shader
    items.push({
      name: desc.obsFilterName,
      kind: desc.obsFilterKind,
      enabled: config.shader.enabled,
      settings: {
        from_effect_file: false,
        shader_text: config.shader.shaderText,
        expand_left: config.shader.expandSize ?? 0,
        expand_right: config.shader.expandSize ?? 0,
        expand_top: config.shader.expandSize ?? 0,
        expand_bottom: config.shader.expandSize ?? 0,
      },
    })
  }

  return items
}
