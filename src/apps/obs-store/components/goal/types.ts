import type { ObsWidgetTheme } from '@/apps/obs-store/components/shared/theme'

export type GoalMode = 'goal' | 'subathon' | 'combo'
export type GoalMetric = 'guard' | 'amount' | 'gift_count' | 'fans' | 'likes' | 'manual'
export type GoalTheme = ObsWidgetTheme
export type GoalTimeRuleTrigger = 'gift' | 'sc' | 'guard'

export interface GoalMilestone {
  id: string
  target: number
  label: string
}

export interface GoalTimeRule {
  id: string
  enabled: boolean
  label: string
  trigger: GoalTimeRuleTrigger
  /** 礼物名称关键词（仅 gift 生效，留空匹配任意达标礼物） */
  keyword?: string
  /** 最低触发金额（元） */
  minYuan?: number
  /** 大航海等级过滤（仅 guard 生效；0 或省略表示全部等级） */
  guardLevel?: 0 | 1 | 2 | 3
  /** 变动秒数（正数为加时，负数为减时） */
  deltaSeconds: number
  /** 是否按赠送数量翻倍 */
  multiplyByCount?: boolean
}

export interface GoalState {
  title: string
  subtitle: string
  mode: GoalMode
  metric: GoalMetric
  current: number
  target: number
  unit: string
  /** 单品礼物计数模式下的礼物名称关键词（留空则统计全部礼物个数） */
  targetGiftName: string
  /** 阶段里程碑节点 */
  milestones: GoalMilestone[]
  showMilestones: boolean
  /** OBS 侧已登录时是否直接订阅本地弹幕流作为保活补充 */
  directTrackOnObs: boolean
  /** 耐久加钟结束时间戳 (ms) */
  countdownEndAt: number
  /** 暂停时的剩余毫秒数 */
  pausedRemainingMs: number
  countdownPaused: boolean
  /** 每次 1 元礼物/SC 增加的耐久秒数（未命中自定义规则时的默认回退） */
  secondsPerYuan: number
  /** 上舰（舰长/提督/总督）增加秒数（未命中自定义规则时的默认回退） */
  secondsPerJianzhang: number
  secondsPerTidu: number
  secondsPerZongdu: number
  /** 规则化加减时表（命中时优先于基础换算，支持负数减时） */
  timeRules?: GoalTimeRule[]
  /** 暴击概率（0~100%） */
  critChance?: number
  /** 暴击倍率（如 2 表示翻倍） */
  critMultiplier?: number
  /** 倒计时归零后转为超时正计时 (+HH:MM:SS) */
  overtimeMode?: boolean
  /** 倒计时归零提示文案 */
  zeroBannerText?: string
  /** 倒计时归零提示音 */
  zeroSoundEnabled?: boolean
  /** 最后一次加钟提示（用于画面飘字） */
  lastDeltaTick: number
  lastDeltaText: string
  /** 目标是否允许超出 100% 展示 */
  allowOverflow: boolean
  /** 视觉样式 */
  theme: GoalTheme
  lightBackdrop?: boolean
  accentColor: string
  fontFamily?: string
  showPercent: boolean
}

export type GoalAction =
  | { type: 'DELTA_TIME'; seconds: number; label: string; isCrit?: boolean }
  | { type: 'DELTA_PROGRESS'; amount: number; label: string }
  | { type: 'RESET' }

export const SAMPLE_GOAL_TIME_RULES: GoalTimeRule[] = [
  {
    id: 'rule-flower-add',
    enabled: true,
    label: '小花花加 30 秒',
    trigger: 'gift',
    keyword: '小花花',
    minYuan: 0.1,
    deltaSeconds: 30,
    multiplyByCount: true,
  },
  {
    id: 'rule-coffee-sub',
    enabled: true,
    label: '续命咖啡减 3 分钟',
    trigger: 'gift',
    keyword: '奶茶',
    minYuan: 1,
    deltaSeconds: -180,
    multiplyByCount: true,
  },
  {
    id: 'rule-sc-add',
    enabled: true,
    label: '醒目留言加 10 分钟',
    trigger: 'sc',
    minYuan: 30,
    deltaSeconds: 600,
    multiplyByCount: false,
  },
  {
    id: 'rule-guard-add',
    enabled: true,
    label: '上舰加 20 分钟',
    trigger: 'guard',
    guardLevel: 0,
    deltaSeconds: 1200,
    multiplyByCount: true,
  },
]

export const DEFAULT_GOAL_STATE: GoalState = {
  title: '本月舰长目标',
  subtitle: '感谢每一位支持的小伙伴',
  mode: 'combo',
  metric: 'guard',
  current: 0,
  target: 30,
  unit: '舰',
  targetGiftName: '小花花',
  milestones: [
    { id: 'ms-1', target: 10, label: '解锁歌回加场' },
    { id: 'ms-2', target: 20, label: '解锁新服装展示' },
    { id: 'ms-3', target: 30, label: '解锁限定舰长礼' },
  ],
  showMilestones: true,
  directTrackOnObs: false,
  countdownEndAt: 0,
  pausedRemainingMs: 3600 * 1000,
  countdownPaused: true,
  secondsPerYuan: 15,
  secondsPerJianzhang: 300,
  secondsPerTidu: 900,
  secondsPerZongdu: 1800,
  timeRules: [],
  critChance: 0,
  critMultiplier: 2,
  overtimeMode: false,
  zeroBannerText: '倒计时已结束',
  zeroSoundEnabled: true,
  lastDeltaTick: 0,
  lastDeltaText: '',
  allowOverflow: true,
  theme: 'card',
  lightBackdrop: false,
  accentColor: '#f43f5e',
  fontFamily: '',
  showPercent: true,
}
