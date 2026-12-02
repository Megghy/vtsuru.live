import type { DanmakuEventModel } from '@vtsuru/danmaku'

export type DashboardEventType = 'danmaku' | 'sc' | 'gift' | 'guard' | 'enter' | 'follow' | 'like'

export type GuardLevel = 0 | 1 | 2 | 3

export interface DashboardEvent {
  id: string
  type: DashboardEventType
  timestamp: number
  roomId?: number
  uid: number
  username: string
  avatar?: string
  message?: string
  price?: number
  /** 盲盒购买成本（元），与 price 差值即为盲盒盈亏 */
  costPrice?: number
  blindBoxName?: string
  giftName?: string
  giftCount?: number
  guardLevel?: GuardLevel
  medalName?: string
  medalLevel?: number
  isAdmin?: boolean
  scDuration?: number
  read?: boolean
  highlighted?: boolean
  sourceId?: string
}

export interface CollapsedDashboardEvent extends DashboardEvent {
  repeatCount: number
  latestTimestamp: number
  collapsedIds: string[]
}

export type PanelId =
  | 'danmaku'
  | 'sc'
  | 'gift'
  | 'vote'
  | 'song_request'
  | 'queue'
  | 'todo'
  | 'question_box'
  | 'point_redeem'
  | 'video_collect'
  | 'lottery'
  | 'checklist'
  | 'transcript'

export type LayoutPresetId = 'standard' | 'revenue' | 'singing' | 'minimal'

export interface PanelDefinition {
  id: PanelId
  label: string
  description: string
  category: 'stream' | 'revenue' | 'interactive' | 'ops'
}

export interface LayoutPreset {
  id: LayoutPresetId
  name: string
  description: string
  columns: 2 | 3
  primaryPanel: PanelId
  activePanels: PanelId[]
  panelOrder: PanelId[]
}

export interface DashboardSettings {
  layoutPreset: LayoutPresetId
  activePanels: PanelId[]
  panelOrder: PanelId[]
  onlyQuestions: boolean
  hideRead: boolean
  collapseRepeats: boolean
  showInteractionStrip: boolean
  scGiftSortBy: 'time' | 'price'
  scGiftHideRead: boolean
  blockedUids: number[]
  autoScroll: boolean
  persistToDb: boolean
}

export interface DashboardNote {
  id: string
  title: string
  content: string
  pinned: boolean
  updatedAt: number
}

export interface DashboardMarker {
  id: string
  timestamp: number
  label: string
  note?: string
  eventId?: string
  username?: string
}

export const ALL_PANEL_IDS: readonly PanelId[] = [
  'danmaku',
  'sc',
  'gift',
  'vote',
  'song_request',
  'queue',
  'todo',
  'question_box',
  'point_redeem',
  'video_collect',
  'lottery',
  'checklist',
  'transcript',
] as const

export const PANEL_DEFINITIONS: Record<PanelId, PanelDefinition> = {
  danmaku: {
    id: 'danmaku',
    label: '弹幕流',
    description: '实时虚拟滚动弹幕、热词脉冲与底部交互区',
    category: 'stream',
  },
  sc: {
    id: 'sc',
    label: '醒目留言与上舰',
    description: 'SuperChat 与舰长/提督/总督高亮处理',
    category: 'revenue',
  },
  gift: {
    id: 'gift',
    label: '礼物与盲盒',
    description: '礼物明细、金额排序与盲盒盈亏统计',
    category: 'revenue',
  },
  vote: {
    id: 'vote',
    label: '弹幕投票',
    description: '实时统计观众选项票数与占比',
    category: 'interactive',
  },
  song_request: {
    id: 'song_request',
    label: '点歌队列',
    description: '歌会切歌、插队与已完成状态切换',
    category: 'interactive',
  },
  queue: {
    id: 'queue',
    label: '观众排队',
    description: '联机或互动排麦叫号管理',
    category: 'interactive',
  },
  todo: {
    id: 'todo',
    label: '本场待办',
    description: '临时记事、口播事项与快速勾选',
    category: 'ops',
  },
  question_box: {
    id: 'question_box',
    label: '提问箱',
    description: '精选提问置顶、标记已答与归档',
    category: 'interactive',
  },
  point_redeem: {
    id: 'point_redeem',
    label: '积分兑换',
    description: '观众积分兑换核销与履约状态',
    category: 'interactive',
  },
  video_collect: {
    id: 'video_collect',
    label: '投稿征集',
    description: '视频投稿初审、播放与驳回',
    category: 'interactive',
  },
  lottery: {
    id: 'lottery',
    label: '弹幕抽奖',
    description: '按口令筛选参与观众并随机抽取',
    category: 'interactive',
  },
  checklist: {
    id: 'checklist',
    label: '开播核对清单',
    description: '音频、画面、录制与场景状态检查',
    category: 'ops',
  },
  transcript: {
    id: 'transcript',
    label: '实时转写',
    description: '语音字幕流检索与一键转高光打点',
    category: 'ops',
  },
}

export const LAYOUT_PRESETS: Record<LayoutPresetId, LayoutPreset> = {
  standard: {
    id: 'standard',
    name: '标准双栏',
    description: '左侧主弹幕流，右侧付费与常用互动工具',
    columns: 2,
    primaryPanel: 'danmaku',
    activePanels: ['danmaku', 'sc', 'gift', 'todo', 'question_box', 'checklist'],
    panelOrder: [
      'danmaku',
      'sc',
      'gift',
      'question_box',
      'todo',
      'checklist',
      'song_request',
      'queue',
      'vote',
      'point_redeem',
      'video_collect',
      'lottery',
      'transcript',
    ],
  },
  revenue: {
    id: 'revenue',
    name: '付费优先',
    description: '醒目留言与盲盒礼物优先展示，兼顾抽奖与兑换核销',
    columns: 3,
    primaryPanel: 'sc',
    activePanels: ['sc', 'gift', 'danmaku', 'point_redeem', 'lottery', 'todo'],
    panelOrder: [
      'sc',
      'gift',
      'danmaku',
      'point_redeem',
      'lottery',
      'todo',
      'question_box',
      'vote',
      'song_request',
      'queue',
      'video_collect',
      'checklist',
      'transcript',
    ],
  },
  singing: {
    id: 'singing',
    name: '歌会模式',
    description: '围绕点歌队列、排队与付费弹幕协作调度',
    columns: 3,
    primaryPanel: 'danmaku',
    activePanels: ['danmaku', 'song_request', 'queue', 'sc', 'gift', 'todo'],
    panelOrder: [
      'danmaku',
      'song_request',
      'queue',
      'sc',
      'gift',
      'todo',
      'vote',
      'question_box',
      'point_redeem',
      'video_collect',
      'lottery',
      'checklist',
      'transcript',
    ],
  },
  minimal: {
    id: 'minimal',
    name: '极简监控',
    description: '仅保留弹幕流、醒目留言与开播核对清单',
    columns: 2,
    primaryPanel: 'danmaku',
    activePanels: ['danmaku', 'sc', 'checklist'],
    panelOrder: [
      'danmaku',
      'sc',
      'checklist',
      'gift',
      'todo',
      'question_box',
      'song_request',
      'queue',
      'vote',
      'point_redeem',
      'video_collect',
      'lottery',
      'transcript',
    ],
  },
}

export const DEFAULT_DASHBOARD_SETTINGS: DashboardSettings = {
  layoutPreset: 'standard',
  activePanels: [...LAYOUT_PRESETS.standard.activePanels],
  panelOrder: [...LAYOUT_PRESETS.standard.panelOrder],
  onlyQuestions: false,
  hideRead: false,
  collapseRepeats: false,
  showInteractionStrip: true,
  scGiftSortBy: 'time',
  scGiftHideRead: false,
  blockedUids: [],
  autoScroll: true,
  persistToDb: true,
}

export function fromDanmakuEventModel(model: DanmakuEventModel): DashboardEvent | null {
  switch (model.kind) {
    case 'danmaku':
    case 'sc':
    case 'gift':
    case 'guard':
    case 'enter':
    case 'like':
      return {
        id: model.id,
        type: model.kind,
        timestamp: model.timestamp,
        roomId: model.roomId,
        uid: model.uid,
        username: model.uname,
        avatar: model.uface,
        message: model.msg,
        price: model.price,
        giftName: model.giftName,
        giftCount: model.num,
        guardLevel: model.guardLevel,
        medalName: model.fansMedalName,
        medalLevel: model.fansMedalLevel,
        isAdmin: model.isAdmin,
        scDuration: model.scDuration,
        read: false,
        highlighted: false,
      }
    default:
      return null
  }
}

export function guardLevelLabel(level?: GuardLevel): string {
  switch (level) {
    case 1:
      return '总督'
    case 2:
      return '提督'
    case 3:
      return '舰长'
    default:
      return ''
  }
}
