import { asRecord } from './record'

const coats = {
  tuxedo: {
    name: '奶牛猫',
    fur: '#151515',
    paws: '#f8f6ef',
    inner: '#151515',
    eye: '#e2b93b',
    whisker: '#f4f4ee',
    stripe: '#151515',
    line: '#8b8f86',
    muzzle: '#f8f6ef',
  },
  orange: {
    name: '橘猫',
    fur: '#e9973f',
    paws: '#fbe8c9',
    inner: '#e9973f',
    eye: '#5c8a3a',
    whisker: '#fffaf0',
    stripe: '#c26a1f',
    line: '#7a4312',
    muzzle: '#fbe8c9',
  },
  tabby: {
    name: '狸花猫',
    fur: '#a08a6c',
    paws: '#a08a6c',
    inner: '#d9a79a',
    eye: '#8fae4a',
    whisker: '#f4f0e4',
    stripe: '#4d3d2b',
    line: '#3f3324',
    muzzle: '#a08a6c',
  },
  calico: {
    name: '三花猫',
    fur: '#f8f6ef',
    paws: '#f8f6ef',
    inner: '#f2b9b0',
    eye: '#c79a2e',
    whisker: '#b5b1a2',
    stripe: '#f8f6ef',
    line: '#8a8676',
    muzzle: '#f8f6ef',
  },
  white: {
    name: '白猫',
    fur: '#f8f6ef',
    paws: '#f8f6ef',
    inner: '#f2b9b0',
    eye: '#5aa9c9',
    whisker: '#b5b1a2',
    stripe: '#f8f6ef',
    line: '#8a8676',
    muzzle: '#f8f6ef',
  },
  blue: {
    name: '蓝灰猫',
    fur: '#8090a0',
    paws: '#8090a0',
    inner: '#c59aa0',
    eye: '#e0a63a',
    whisker: '#f4f4ee',
    stripe: '#667686',
    line: '#3c4650',
    muzzle: '#8090a0',
  },
} as const

type TypingCatCoatId = keyof typeof coats

const desks = {
  classic: {
    name: '经典复古',
    deskTop: '#22231f',
    keycap: '#fbfbf3',
    accent: '#f2b25c',
    mouseBody: '#fbfbf3',
  },
  dark: {
    name: '暗黑机械',
    deskTop: '#13151a',
    keycap: '#2a2e39',
    accent: '#6366f1',
    mouseBody: '#2a2e39',
  },
  sakura: {
    name: '樱花粉甜',
    deskTop: '#7a4b5c',
    keycap: '#fff5f8',
    accent: '#f472b6',
    mouseBody: '#fff5f8',
  },
  mint: {
    name: '薄荷奶油',
    deskTop: '#31524a',
    keycap: '#f5fbf8',
    accent: '#34d399',
    mouseBody: '#f5fbf8',
  },
  cyber: {
    name: '赛博霓虹',
    deskTop: '#171126',
    keycap: '#2b2044',
    accent: '#f43f5e',
    mouseBody: '#2b2044',
  },
} as const

type TypingCatDeskThemeId = keyof typeof desks

export const TYPING_CAT_COATS = Object.entries(coats).map(([id, { name }]) => ({ id, name }))
export const TYPING_CAT_DESK_THEMES = Object.entries(desks).map(([id, { name }]) => ({ id, name }))

export const TYPING_CAT_COLOR_FIELDS = [
  { key: 'head', label: '头部毛色' },
  { key: 'body', label: '身体毛色' },
  { key: 'limbs', label: '前腿毛色' },
  { key: 'ear', label: '外耳颜色' },
  { key: 'inner', label: '内耳颜色' },
  { key: 'tail', label: '尾巴颜色' },
  { key: 'paws', label: '爪子颜色' },
  { key: 'eye', label: '左眼虹膜' },
  { key: 'eyeRight', label: '右眼虹膜' },
  { key: 'pupil', label: '瞳孔颜色' },
  { key: 'blush', label: '摸头腮红' },
  { key: 'whisker', label: '胡须颜色' },
  { key: 'stripe', label: '额纹 / 虎斑' },
  { key: 'line', label: '轮廓线条' },
  { key: 'patchA', label: '三花斑块 A', coat: 'calico' },
  { key: 'patchB', label: '三花斑块 B', coat: 'calico' },
  { key: 'muzzle', label: '嘴套 / 胸口' },
  { key: 'nose', label: '鼻头颜色' },
  { key: 'deskTop', label: '桌面台板' },
  { key: 'keycap', label: '键帽主色' },
  { key: 'mouseBody', label: '鼠标机身' },
] as const

type ColorKey = (typeof TYPING_CAT_COLOR_FIELDS)[number]['key']

export const TYPING_CAT_SHAPE_SPECS = [
  { key: 'headSize', label: '头的大小', min: 0.75, max: 1.5, defaultValue: 0.86 },
  { key: 'headW', label: '头的宽度', min: 0.8, max: 1.35, defaultValue: 0.94 },
  { key: 'headH', label: '头的高度', min: 0.75, max: 1.25, defaultValue: 1.01 },
  { key: 'neck', label: '头的高低', min: -0.3, max: 0.3, defaultValue: 0.02 },
  { key: 'neckW', label: '脖子宽度', min: 0.8, max: 2.2, defaultValue: 1.31 },
  { key: 'earSize', label: '耳朵大小', min: 0.5, max: 1.6, defaultValue: 1.05 },
  { key: 'earSpread', label: '耳朵间距', min: 0.6, max: 1.4, defaultValue: 0.95 },
  { key: 'eyeSize', label: '眼睛大小', min: 0.6, max: 1.8, defaultValue: 1.2 },
  { key: 'eyeSpread', label: '眼睛间距', min: 0.6, max: 1.5, defaultValue: 0.9 },
  { key: 'eyeY', label: '眼睛高低', min: -0.25, max: 0.4, defaultValue: 0.31 },
  { key: 'eyeTilt', label: '眼睛角度', min: -0.7, max: 0.7, defaultValue: -0.08 },
  { key: 'bodyW', label: '身体宽度', min: 0.7, max: 1.5, defaultValue: 0.86 },
  { key: 'bodyH', label: '身体高度', min: 0.8, max: 1.3, defaultValue: 0.98 },
  { key: 'legThick', label: '腿的粗细', min: 0.5, max: 1.7, defaultValue: 0.97 },
  { key: 'legGap', label: '两腿间距', min: 0.5, max: 1.8, defaultValue: 1 },
  { key: 'footSize', label: '脚的大小', min: 0.6, max: 1.7, defaultValue: 0.89 },
  { key: 'tailThick', label: '尾巴粗细', min: 0.4, max: 1.7, defaultValue: 0.73 },
  { key: 'shoulderW', label: '肩颈宽度', min: 0.8, max: 1.6, defaultValue: 1.15 },
  { key: 'whiskY', label: '胡子高低', min: -0.15, max: 0.25, defaultValue: 0.08 },
] as const

export const DEFAULT_TYPING_CAT_STATE = {
  coat: 'tuxedo',
  deskTheme: 'classic',
  showKeyboard: true,
  showMouse: true,
  leftMouse: false,
  followKeys: true,
  showKeyChips: true,
  showSpeedBadge: false,
  showOutline: true,
  mirror: false,
  scale: 100,
  opacity: 100,
  cameraYaw: 0,
  sleepMinutes: 5,
  autoTyping: 'off',
  idleActivity: 'normal',
  loafOnIdle: true,
  allowPetting: true,
  turboTailTyping: true,
  turboSensitivity: 'normal',
  accessories: { headphones: false, collar: false, glasses: false, crown: false },
  liveReactions: { enabled: false, onDanmaku: true, onGift: true, onGuardOrSc: true },
  colors: {},
  shape: {},
}

const configType = 'vtsuru-typing-cat-config'
const allowedOptions = {
  coat: TYPING_CAT_COATS.map(({ id }) => id),
  deskTheme: TYPING_CAT_DESK_THEMES.map(({ id }) => id),
  autoTyping: ['off', 'chill', 'normal', 'fast'],
  idleActivity: ['off', 'quiet', 'normal', 'lively'],
  turboSensitivity: ['easy', 'normal', 'hard'],
}
const numericLimits = {
  scale: [60, 140],
  opacity: [35, 100],
  cameraYaw: [-30, 30],
  sleepMinutes: [0, 60],
} as const
function normalizeColor(value: unknown) {
  return typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value.trim())
    ? value.trim().toLowerCase()
    : undefined
}

function normalizeColors(input: Record<string, unknown>) {
  const colors: Partial<Record<ColorKey, string>> = {}
  const source: Record<string, unknown> = {
    ...input,
    paws: normalizeColor(input.paws) ?? input.paw,
    inner: normalizeColor(input.inner) ?? input.earInner,
    stripe: normalizeColor(input.stripe) ?? input.spot,
  }
  for (const { key } of TYPING_CAT_COLOR_FIELDS) {
    const color = normalizeColor(source[key])
    if (color) colors[key] = color
  }
  return colors
}

export function resolveTypingCatColors(
  coatId: string,
  deskId: string,
  input: Record<string, unknown>,
) {
  const coat = Object.hasOwn(coats, coatId) ? coats[coatId as TypingCatCoatId] : coats.tuxedo
  const desk = Object.hasOwn(desks, deskId) ? desks[deskId as TypingCatDeskThemeId] : desks.classic
  const colors = normalizeColors(input)
  const head = colors.head ?? coat.fur
  const eye = colors.eye ?? coat.eye
  const palette: Record<ColorKey | 'accent', string> = {
    head,
    body: coat.fur,
    limbs: coat.fur,
    ear: coat.fur,
    tail: coatId === 'calico' ? '#1d1c1a' : coat.fur,
    inner: coat.inner,
    paws: coat.paws,
    eye,
    eyeRight: eye,
    pupil: '#0b0b0b',
    blush: '#f08f9c',
    whisker: coat.whisker,
    stripe: coat.stripe === coat.fur ? head : coat.stripe,
    line: coat.line,
    patchA: '#e9973f',
    patchB: '#1d1c1a',
    muzzle: coat.muzzle === coat.fur ? head : coat.muzzle,
    nose: '#fb7185',
    deskTop: desk.deskTop,
    keycap: desk.keycap,
    mouseBody: desk.mouseBody,
    accent: desk.accent,
    ...colors,
  }
  return palette
}

function clampSetting(value: unknown, min: number, max: number, fallback: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.max(min, Math.min(max, value))
}

type TypingCatShape = Record<(typeof TYPING_CAT_SHAPE_SPECS)[number]['key'], number>

export function resolveTypingCatShape(shape: Record<string, unknown>): TypingCatShape {
  return Object.fromEntries(
    TYPING_CAT_SHAPE_SPECS.map(({ key, min, max, defaultValue }) => [
      key,
      Number(clampSetting(shape[key], min, max, defaultValue).toFixed(2)),
    ]),
  ) as TypingCatShape
}

function normalizeSwitches(value: unknown, defaults: Record<string, boolean>) {
  const input = asRecord(value)
  return Object.fromEntries(
    Object.entries(defaults).map(([key, fallback]) => [
      key,
      typeof input[key] === 'boolean' ? input[key] : fallback,
    ]),
  )
}

function normalizeTypingCatConfig(source: Record<string, unknown>) {
  const config: Record<string, unknown> = { ...DEFAULT_TYPING_CAT_STATE }
  for (const [key, fallback] of Object.entries(DEFAULT_TYPING_CAT_STATE)) {
    if (typeof fallback === 'boolean' && typeof source[key] === 'boolean') config[key] = source[key]
  }
  for (const [key, options] of Object.entries(allowedOptions)) {
    const value = source[key]
    if (typeof value === 'string' && (options as readonly string[]).includes(value))
      config[key] = value
  }
  for (const key of Object.keys(numericLimits) as Array<keyof typeof numericLimits>) {
    const [min, max] = numericLimits[key]
    config[key] = Math.round(clampSetting(source[key], min, max, DEFAULT_TYPING_CAT_STATE[key]))
  }
  const resolvedShape = resolveTypingCatShape(asRecord(source.shape))
  const shape = Object.fromEntries(
    TYPING_CAT_SHAPE_SPECS.filter(
      ({ key, defaultValue }) => resolvedShape[key] !== defaultValue,
    ).map(({ key }) => [key, resolvedShape[key]]),
  )
  return {
    ...config,
    accessories: normalizeSwitches(source.accessories, DEFAULT_TYPING_CAT_STATE.accessories),
    liveReactions: normalizeSwitches(source.liveReactions, DEFAULT_TYPING_CAT_STATE.liveReactions),
    colors: normalizeColors(asRecord(source.colors)),
    shape,
  }
}

export function serializeTypingCatConfig(state: Record<string, unknown>) {
  return JSON.stringify(
    {
      type: configType,
      version: 1,
      exportedAt: new Date().toISOString(),
      config: normalizeTypingCatConfig(state),
    },
    null,
    2,
  )
}

export function parseTypingCatConfig(text: string) {
  let root: Record<string, unknown>
  try {
    root = asRecord(JSON.parse(text))
  } catch {
    throw new Error('配置文件不是有效的 JSON')
  }
  if (('type' in root && root.type !== configType) || ('version' in root && root.version !== 1)) {
    throw new Error('打字猫配置文件类型或版本不受支持')
  }
  const source = 'config' in root ? asRecord(root.config) : root
  if (!Object.keys(DEFAULT_TYPING_CAT_STATE).some((key) => Object.hasOwn(source, key))) {
    throw new Error('配置文件没有有效的打字猫配置项')
  }
  return normalizeTypingCatConfig(source)
}
