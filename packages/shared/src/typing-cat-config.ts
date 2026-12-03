import { asRecord } from './record'

export const TYPING_CAT_COATS = [
  { id: 'tuxedo', name: '奶牛猫' },
  { id: 'orange', name: '橘猫' },
  { id: 'tabby', name: '狸花猫' },
  { id: 'calico', name: '三花猫' },
  { id: 'white', name: '白猫' },
  { id: 'blue', name: '蓝灰猫' },
] as const

export const TYPING_CAT_DESK_THEMES = [
  { id: 'classic', name: '经典复古' },
  { id: 'dark', name: '暗黑机械' },
  { id: 'sakura', name: '樱花粉甜' },
  { id: 'mint', name: '薄荷奶油' },
  { id: 'cyber', name: '赛博霓虹' },
] as const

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
const colorKeys = [
  'head',
  'body',
  'limbs',
  'ear',
  'inner',
  'tail',
  'paws',
  'eye',
  'eyeRight',
  'pupil',
  'blush',
  'whisker',
  'stripe',
  'line',
  'patchA',
  'patchB',
  'spot',
  'muzzle',
  'paw',
  'earInner',
  'nose',
  'deskTop',
  'keycap',
  'mouseBody',
]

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
  const rawColors = asRecord(source.colors)
  const colors: Record<string, string> = {}
  for (const key of colorKeys) {
    const value = rawColors[key]
    if (typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value.trim()))
      colors[key] = value.trim().toLowerCase()
  }
  return {
    ...config,
    accessories: normalizeSwitches(source.accessories, DEFAULT_TYPING_CAT_STATE.accessories),
    liveReactions: normalizeSwitches(source.liveReactions, DEFAULT_TYPING_CAT_STATE.liveReactions),
    colors,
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
