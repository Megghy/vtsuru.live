export type FireworksTriggerMode = 'single' | 'cumulative' | 'recurring'

export type FireworksPaletteId = 'festival' | 'aurora' | 'sakura' | 'celestial' | 'monogold'

export interface FireworksViewerNode {
  id: string
  user: string
  avatar?: string
  badge?: string
  guardLevel?: number
}

export interface FireworksLaunchPayload {
  id: string
  user: string
  avatar?: string
  badge?: string
  guardLevel?: number
  itemName: string
  count: number
  price: number
  message?: string
  burstCount?: number
  timestamp: number
}

export interface FireworksState {
  triggerMode: FireworksTriggerMode
  minSingleYuan: number
  cumulativeTargetYuan: number
  recurringStepYuan: number
  sessionTotalYuan: number
  enableGift: boolean
  enableSc: boolean
  enableGuard: boolean
  ignoreFreeGift: boolean
  // Visual & physics
  palette: FireworksPaletteId
  particleScale: number
  trailLength: number
  nameplateDurationSec: number
  showNameplate: boolean
  fontFamily: string
  playSound: boolean
  soundVolume: number
  // Milestone countdown & particle text
  targetTimeIso: string
  countdownLabel: string
  particleText: string
  // Orbiting viewer badges (capped at 12)
  recentNodes: FireworksViewerNode[]
}

export type FireworksAction =
  | { type: 'LAUNCH'; payload: FireworksLaunchPayload }
  | { type: 'SALVO'; count: number; label?: string }
  | { type: 'START_COUNTDOWN'; seconds?: number }
  | { type: 'SHOW_PARTICLE_TEXT'; text?: string }
  | { type: 'CLEAR' }

export const FIREWORKS_PALETTE_OPTIONS: {
  id: FireworksPaletteId
  label: string
  colors: string[]
}[] = [
  { id: 'festival', label: '庆典绯金', colors: ['#fb7185', '#fbbf24', '#f43f5e', '#fde68a', '#38bdf8'] },
  { id: 'aurora', label: '极光青紫', colors: ['#2dd4bf', '#38bdf8', '#818cf8', '#c084fc', '#a7f3d0'] },
  { id: 'sakura', label: '樱粉暖桃', colors: ['#f9a8d4', '#fbcfe8', '#fda4af', '#fed7aa', '#fff1f2'] },
  { id: 'celestial', label: '星河靛蓝', colors: ['#60a5fa', '#93c5fd', '#c4b5fd', '#f8fafc', '#fde047'] },
  { id: 'monogold', label: '鎏金盛典', colors: ['#fde68a', '#fbbf24', '#f59e0b', '#fef3c7', '#ffffff'] },
]

export const FIREWORKS_PARTICLE_TEXT_PRESETS = [
  'HAPPY 2027',
  'HAPPY BIRTHDAY',
  '100天纪念',
  'THANK YOU',
]

export const DEFAULT_FIREWORKS_STATE: FireworksState = {
  triggerMode: 'single',
  minSingleYuan: 10,
  cumulativeTargetYuan: 500,
  recurringStepYuan: 100,
  sessionTotalYuan: 0,
  enableGift: true,
  enableSc: true,
  enableGuard: true,
  ignoreFreeGift: true,
  palette: 'festival',
  particleScale: 1,
  trailLength: 0.72,
  nameplateDurationSec: 5,
  showNameplate: true,
  fontFamily: '',
  playSound: true,
  soundVolume: 40,
  targetTimeIso: '',
  countdownLabel: '新年倒计时',
  particleText: 'HAPPY 2027',
  recentNodes: [],
}

export function getFireworksPaletteColors(palette: FireworksPaletteId): string[] {
  return (
    FIREWORKS_PALETTE_OPTIONS.find((p) => p.id === palette)?.colors ??
    FIREWORKS_PALETTE_OPTIONS[0].colors
  )
}

export function createSampleFireworksNodes(): FireworksViewerNode[] {
  return [
    { id: 'n-1', user: '星海领航员', badge: '总督', guardLevel: 1 },
    { id: 'n-2', user: '林间慢递', badge: '提督', guardLevel: 2 },
    { id: 'n-3', user: '薄荷茶客', badge: '舰长', guardLevel: 3 },
    { id: 'n-4', user: '晴空信使', badge: '24级粉丝' },
    { id: 'n-5', user: '夜灯守候', badge: '18级粉丝' },
    { id: 'n-6', user: '晚风收集器', badge: '12级粉丝' },
  ]
}
