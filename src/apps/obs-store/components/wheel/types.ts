export type WheelDisplayMode = 'wheel' | 'grid'
export type WheelTheme = 'classic' | 'neon' | 'pastel'
export type WheelPrizeRarity = 'normal' | 'surprise' | 'priority'
export type WheelMatchMode = 'single' | 'cumulative'
export type WheelTriggerEvent = 'gift' | 'sc' | 'guard'

export interface WheelSegment {
  id: string
  label: string
  color: string
  weight: number
  /** 限量库存（null/undefined 表示无限，0 表示已抽完） */
  stock?: number | null
  /** 奖项稀有度标记 */
  rarity?: WheelPrizeRarity
  /** 绑定积分商城商品 ID（用于中奖后一键发放至待领奖励） */
  linkedGoodsId?: number | null
  linkedGoodsName?: string
}

export interface WheelTierConfig {
  id: string
  name: string
  enabled: boolean
  /** 触发门槛（元） */
  minYuan: number
  matchMode: WheelMatchMode
  events: WheelTriggerEvent[]
  /** 最低粉丝牌等级要求（0 表示不限） */
  minMedalLevel?: number
  /** 礼物名关键词（可选，仅匹配礼物） */
  giftKeyword?: string
  /** 是否按剩余库存直接作为抽取概率权重 */
  useStockProb?: boolean
  segments: WheelSegment[]
}

export interface WheelSpinRecord {
  spinId: string
  targetIndex: number
  winnerLabel: string
  targetAngleDeg: number
  durationMs: number
  startedAt: number
  tierId?: string
  tierName?: string
  winnerUser?: string
  winnerRarity?: WheelPrizeRarity
  displayMode?: WheelDisplayMode
}

export interface WheelQueueItem {
  id: string
  tierId: string
  tierName: string
  userKey: string
  uid?: number
  ouid?: string
  uname: string
  triggerSummary: string
  /** 同一 (userKey, tierId) 合并的剩余待抽次数 */
  remainingCount?: number
  createdAt: number
}

export interface WheelRedemptionRecord {
  id: string
  spinId: string
  createdAt: number
  tierName: string
  winnerUser: string
  uid?: number
  ouid?: string
  prizeLabel: string
  rarity: WheelPrizeRarity
  linkedGoodsId?: number | null
  linkedGoodsName?: string
  /** 独立标记是否已发放积分商城待领奖励，与人工核销完成状态分离 */
  granted?: boolean
  status: 'pending' | 'granted' | 'done'
}

export interface WheelState {
  title: string
  segments: WheelSegment[]
  durationMs: number
  soundEnabled: boolean
  proportionalAngles: boolean
  theme: WheelTheme
  displayMode?: WheelDisplayMode
  lightBackdrop?: boolean
  pointerColor: string
  fontFamily?: string
  sizePx: number
  activeTierId?: string
  tiers?: WheelTierConfig[]
  pendingQueueCount?: number
  /** 仅用于跨端同步同一次开奖动画与落点 */
  lastSpin: WheelSpinRecord | null
}

export type WheelAction = { type: 'SPIN'; spin: WheelSpinRecord } | { type: 'RESET_ROTATION' }

export const DEFAULT_WHEEL_SEGMENTS: WheelSegment[] = [
  { id: '1', label: '再来一次', color: '#f43f5e', weight: 2, rarity: 'normal' },
  { id: '2', label: '唱一首歌', color: '#3b82f6', weight: 3, rarity: 'normal' },
  { id: '3', label: '猫耳佩戴 5 分钟', color: '#8b5cf6', weight: 2, rarity: 'surprise' },
  { id: '4', label: '表情包三连拍', color: '#10b981', weight: 2, rarity: 'normal' },
  { id: '5', label: '真心话一题', color: '#f59e0b', weight: 2, rarity: 'priority' },
  { id: '6', label: '水杯干杯', color: '#06b6d4', weight: 3, rarity: 'normal' },
]

export const DEFAULT_WHEEL_TIERS: WheelTierConfig[] = [
  {
    id: 'tier-1',
    name: 'T1 常规互动池',
    enabled: true,
    minYuan: 10,
    matchMode: 'single',
    events: ['gift', 'sc'],
    minMedalLevel: 0,
    useStockProb: false,
    segments: structuredClone(DEFAULT_WHEEL_SEGMENTS),
  },
  {
    id: 'tier-2',
    name: 'T2 舰长豪华池',
    enabled: true,
    minYuan: 198,
    matchMode: 'single',
    events: ['guard', 'gift', 'sc'],
    minMedalLevel: 0,
    useStockProb: true,
    segments: [
      { id: 't2-1', label: '定制语音条', color: '#ec4899', weight: 3, stock: 5, rarity: 'priority' },
      { id: 't2-2', label: '手写签名卡', color: '#f59e0b', weight: 2, stock: 3, rarity: 'surprise' },
      { id: 't2-3', label: '专属点歌特权', color: '#3b82f6', weight: 4, stock: 10, rarity: 'normal' },
      { id: 't2-4', label: '限定周边立牌', color: '#8b5cf6', weight: 1, stock: 2, rarity: 'surprise' },
      { id: 't2-5', label: '粉丝牌昵称手写', color: '#10b981', weight: 3, stock: 8, rarity: 'normal' },
      { id: 't2-6', label: '下播专属晚安', color: '#06b6d4', weight: 3, stock: 10, rarity: 'normal' },
    ],
  },
]

export const WHEEL_PRESETS: Record<string, { name: string; title: string; segments: WheelSegment[] }> = {
  punish: {
    name: '整活惩罚转盘',
    title: '惩罚大转盘',
    segments: DEFAULT_WHEEL_SEGMENTS,
  },
  song: {
    name: '歌回随机盲抽',
    title: '今天唱哪首',
    segments: [
      { id: 's1', label: '拿手曲目', color: '#ec4899', weight: 3, rarity: 'normal' },
      { id: 's2', label: '二次元燃曲', color: '#6366f1', weight: 3, rarity: 'normal' },
      { id: 's3', label: '抒情慢歌', color: '#14b8a6', weight: 2, rarity: 'normal' },
      { id: 's4', label: '挑战高难度', color: '#f97316', weight: 1, rarity: 'surprise' },
      { id: 's5', label: '清唱一段', color: '#8b5cf6', weight: 2, rarity: 'priority' },
    ],
  },
  gift: {
    name: '福利抽奖转盘',
    title: '舰长福利池',
    segments: [
      { id: 'g1', label: '感谢参与', color: '#64748b', weight: 5, rarity: 'normal' },
      { id: 'g2', label: '手写签名卡', color: '#f43f5e', weight: 2, stock: 3, rarity: 'surprise' },
      { id: 'g3', label: '点歌特权一次', color: '#3b82f6', weight: 3, stock: 8, rarity: 'priority' },
      { id: 'g4', label: '定制语音条', color: '#10b981', weight: 2, stock: 5, rarity: 'priority' },
      { id: 'g5', label: '神秘周边一份', color: '#eab308', weight: 1, stock: 2, rarity: 'surprise' },
      { id: 'g6', label: '限定表情包', color: '#8b5cf6', weight: 3, rarity: 'normal' },
    ],
  },
}

export const DEFAULT_WHEEL_STATE: WheelState = {
  title: '整活大转盘',
  segments: DEFAULT_WHEEL_SEGMENTS,
  durationMs: 4500,
  soundEnabled: true,
  proportionalAngles: true,
  theme: 'classic',
  displayMode: 'wheel',
  lightBackdrop: false,
  pointerColor: '#f43f5e',
  fontFamily: '',
  sizePx: 420,
  activeTierId: 'tier-1',
  tiers: DEFAULT_WHEEL_TIERS,
  pendingQueueCount: 0,
  lastSpin: null,
}
