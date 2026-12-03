export type DanmakuEventKind =
  | 'danmaku'
  | 'gift'
  | 'sc'
  | 'guard'
  | 'enter'
  | 'follow'
  | 'like'
  | 'scDel'
  | 'liveStart'
  | 'liveEnd'

export interface DanmakuEmoteInfo {
  id: string
  url: string
  width?: number
  height?: number
}

export interface DanmakuEventModel {
  id: string
  kind: DanmakuEventKind
  roomId: number
  timestamp: number
  uid: number
  openId?: string
  uname: string
  uface?: string
  guardLevel: 0 | 1 | 2 | 3
  fansMedalLevel?: number
  fansMedalName?: string
  fansMedalWearing?: boolean
  isAdmin?: boolean
  msg?: string
  price?: number
  num?: number
  giftName?: string
  mysteryBoxName?: string
  mysteryBoxCost?: number
  giftId?: number
  scDuration?: number
  scBgColor?: string
  scHeaderColor?: string
  emojiUrl?: string
  replyUname?: string
  raw?: unknown
}

export type DanmakuConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'error'

export interface DanmakuSessionSnapshot {
  status: DanmakuConnectionStatus
  role: 'leader' | 'follower' | 'standalone'
  sourceId: string
  roomId?: number
  updatedAt: number
  error?: string
}

export interface DanmujiConfig {
  preset: 'classic' | 'bubble' | 'minimal'
  opacity: number
  fontSize: number
  fontFamily: string
  reverse: boolean
  autoHideSec: number
  showPinned: boolean
  pinnedMinPrice: number
  showAvatar: boolean
  showMedal: boolean
  showGift: boolean
  showSc: boolean
  showGuard: boolean
  showEnter: boolean
  mergeSimilarDanmaku: boolean
  mergeGift: boolean
  giftUsernamePronunciation: '' | 'pinyin' | 'kana'
  maxMessages: number
  customCss?: string
}

export const DEFAULT_DANMUJI_CONFIG: DanmujiConfig = {
  preset: 'classic',
  opacity: 0.92,
  fontSize: 16,
  fontFamily: '',
  reverse: false,
  autoHideSec: 0,
  showPinned: true,
  pinnedMinPrice: 30,
  showAvatar: true,
  showMedal: true,
  showGift: true,
  showSc: true,
  showGuard: true,
  showEnter: false,
  mergeSimilarDanmaku: true,
  mergeGift: true,
  giftUsernamePronunciation: '',
  maxMessages: 120,
}

export interface ObsNotificationPayload {
  id?: string
  title?: string
  message: string
  type?: 'info' | 'success' | 'warning' | 'error'
  durationMs?: number
  timestamp?: number
}
