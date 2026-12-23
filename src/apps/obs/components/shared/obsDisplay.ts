export type ObsDisplayTone = 'default' | 'muted' | 'accent' | 'success' | 'warning' | 'danger'

export interface ObsDisplayBadge {
  text: string
  tone?: ObsDisplayTone
}

export interface ObsDisplayMember {
  id: number | string
  name: string
  subtitle?: string
  badges?: ObsDisplayBadge[]
}

export interface ObsDisplayProgress {
  currentMs: number
  durationMs: number
  isPlaying: boolean
  receivedAtMs?: number
}

export interface ObsDisplayCurrent {
  active: boolean
  title?: string
  subtitle?: string
  avatarUrl?: string
  hideAvatar?: boolean
  emptyText: string
  badges?: ObsDisplayBadge[]
  members?: ObsDisplayMember[]
  progress?: ObsDisplayProgress
  lyric?: string
}

export interface ObsDisplayItem {
  id: number | string
  primary: string
  secondary?: string
  timestampText?: string
  badges?: ObsDisplayBadge[]
}

export interface ObsDisplayFooterTag {
  type: string
  label: string
  value: string
}

export interface ObsDisplayFeedback {
  id: string
  tone: 'danger' | 'success'
  userName?: string
  text: string
}
