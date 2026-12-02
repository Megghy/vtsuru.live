import type { DanmakuEventModel } from '@vtsuru/danmaku'

export type DashboardEventType = 'danmaku' | 'sc' | 'gift' | 'guard' | 'enter' | 'follow' | 'like'

export type GuardLevel = 0 | 1 | 2 | 3

export interface DashboardEvent {
  id: string
  /** 与旧版 vtsuru.live IndexedDB 兼容的主键镜像 */
  key?: string
  type: DashboardEventType
  timestamp: number
  /** 与旧版 vtsuru.live IndexedDB 兼容的时间镜像 */
  time?: number
  roomId?: number
  uid: number
  ouid?: string
  username: string
  avatar?: string
  message?: string
  emojiUrl?: string
  price?: number
  /** 盲盒购买成本（元），与 price 差值即为盲盒盈亏 */
  costPrice?: number
  blindBoxName?: string
  giftName?: string
  giftCount?: number
  giftIcon?: string
  guardLevel?: GuardLevel
  medalName?: string
  medalLevel?: number
  medalWearing?: boolean
  isAdmin?: boolean
  scDuration?: number
  replyUname?: string
  read?: boolean
  highlighted?: boolean
  deleted?: boolean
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

export type LayoutColumnCount = 1 | 2 | 3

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
  columns: LayoutColumnCount
  primaryPanel: PanelId
  activePanels: PanelId[]
  panelOrder: PanelId[]
}

export interface DashboardSettings {
  layoutPreset: LayoutPresetId
  columnsOverride?: LayoutColumnCount
  activePanels: PanelId[]
  panelOrder: PanelId[]
  panelSizesByPreset: Record<string, Record<string, number>>
  onlyQuestions: boolean
  hideRead: boolean
  collapseRepeats: boolean
  cardMode: boolean
  cardSize: number
  cardAutoHide: boolean
  cardAutoHideThreshold: number
  cardAutoHideSeconds: number
  showDanmakuPulse: boolean
  showInteractionStrip: boolean
  showAvatar: boolean
  showMedal: boolean
  absoluteTime: boolean
  fontSize: number
  historyHours: number
  scGiftSortBy: 'time' | 'price'
  scGiftReadFilter: 'all' | 'unread' | 'read'
  scGiftHideRead: boolean
  giftMinPrice: number
  showFreeGift: boolean
  blockedUids: number[]
  autoScroll: boolean
  persistToDb: boolean
  danmakuMarkPrefix: string
  danmakuMarkRole: 'owner' | 'guard' | 'all'
  autoSaveReplayOnMark: boolean
}

export interface DashboardNote {
  id: string
  title: string
  content: string
  pinned: boolean
  updatedAt: number
}

export interface UserNote {
  userKey: string
  uname: string
  note: string
  updatedAt: number
}

export interface DashboardMarker {
  id: string
  timestamp: number
  time?: number
  label: string
  note?: string
  source?: 'manual' | 'shortcut' | 'danmaku' | 'transcript'
  eventId?: string
  username?: string
  replaySaved?: boolean
}

export interface SpeechControlState {
  canSpeech: boolean
  isSpeaking: boolean
  isPaused: boolean
  speakingText: string
  queueCount: number
}

export interface SpeechControlActions {
  start: () => void | Promise<void>
  togglePause: () => void
  skipCurrent: () => void
  stop: () => void
  speakEvent?: (event: DashboardEvent) => void | Promise<void>
}

export interface DanmakuConnectionInfo {
  status: 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'error'
  error?: string
  isServerFetcherOnline?: boolean
  onReconnect?: () => void
}

export interface TranscriptEntry {
  id: string
  timestamp: number
  text: string
  speaker?: string
  isFinal?: boolean
  marked?: boolean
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
    description: '聚合未读大航海、高额 SC 与提问弹幕并支持快捷备忘',
    category: 'ops',
  },
  question_box: {
    id: 'question_box',
    label: '提问箱',
    description: '精选提问置顶、OBS 投屏、标记已答与归档',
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
    description: '视频投稿筛选、已看标记与 OBS 同步',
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
    description: '直播提纲、日程表导入与状态检查',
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
  columnsOverride: undefined,
  activePanels: [...LAYOUT_PRESETS.standard.activePanels],
  panelOrder: [...LAYOUT_PRESETS.standard.panelOrder],
  panelSizesByPreset: {},
  onlyQuestions: false,
  hideRead: false,
  collapseRepeats: false,
  cardMode: false,
  cardSize: 24,
  cardAutoHide: false,
  cardAutoHideThreshold: 10,
  cardAutoHideSeconds: 60,
  showDanmakuPulse: true,
  showInteractionStrip: true,
  showAvatar: true,
  showMedal: true,
  absoluteTime: false,
  fontSize: 13,
  historyHours: 12,
  scGiftSortBy: 'time',
  scGiftReadFilter: 'all',
  scGiftHideRead: false,
  giftMinPrice: 0,
  showFreeGift: false,
  blockedUids: [],
  autoScroll: true,
  persistToDb: true,
  danmakuMarkPrefix: '!mark',
  danmakuMarkRole: 'guard',
  autoSaveReplayOnMark: false,
}

export const EVENT_TYPE_LABELS: Record<DashboardEventType, string> = {
  danmaku: '弹幕',
  sc: '醒目留言',
  gift: '礼物',
  guard: '大航海',
  enter: '进场',
  follow: '关注',
  like: '点赞',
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
        key: model.id,
        type: model.kind,
        timestamp: model.timestamp,
        time: model.timestamp,
        roomId: model.roomId,
        uid: model.uid,
        ouid: model.openId ?? '',
        username: model.uname,
        avatar: model.uface,
        message: model.msg,
        emojiUrl: model.emojiUrl,
        price: model.price,
        giftName: model.giftName,
        giftCount: model.num,
        guardLevel: model.guardLevel,
        medalName: model.fansMedalName,
        medalLevel: model.fansMedalLevel,
        medalWearing: model.fansMedalWearing,
        isAdmin: model.isAdmin,
        scDuration: model.scDuration,
        replyUname: model.replyUname,
        read: false,
        highlighted: false,
      }
    default:
      return null
  }
}

export function userKeyOf(event: Pick<DashboardEvent, 'uid' | 'ouid'>): string {
  if (event.uid > 0) return `u:${event.uid}`
  if (event.ouid) return `o:${event.ouid}`
  return `u:${event.uid}`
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
