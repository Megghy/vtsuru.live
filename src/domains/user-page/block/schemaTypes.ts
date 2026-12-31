import type { UserPageThemeConfig } from '../themeConfig'

export const BLOCK_TYPES = [
  'profile',
  'layout',
  'heading',
  'text',
  'richText',
  'customHtml',
  'alert',
  'links',
  'button',
  'buttons',
  'image',
  'imageGallery',
  'qrcode',
  'featureNav',
  'songList',
  'cardList',
  'checkInRanking',
  'featuredGoods',
  'videoCollect',
  'sectionNav',
  'nowPlaying',
  'embed',
  'divider',
  'spacer',
  'footer',
  'liveStatus',
  'streamSchedule',
  'biliInfo',
  'videoList',
  'socialLinks',
  'musicPlayer',
  'tags',
  'milestone',
  'faq',
  'quote',
  'marquee',
  'countdown',
  'feedback',
  'supporter',
  'danmakuVote',
  'queueStatus',
  'ocProfile',
  'commission',
  'voiceBoard',
  'biliVideos',
  'biliDynamics',
  'liveStats',
  'danmakuRanking',
  'medalRanking',
  'guardList',
  'songRanking',
  'giftCatalog',
  'vstockTicker',
] as const

export type BlockType = (typeof BLOCK_TYPES)[number]

export const BLOCK_PAGE_VERSION = 1 as const
export const MAX_PAGE_IMAGES = 100

export type PageBackgroundType = 'none' | 'color' | 'image'
export type PageBackgroundBlurMode = 'none' | 'background' | 'glass'
export type PageBackgroundImageFit = 'cover' | 'contain' | 'fill' | 'none'
export type PageBackgroundScrimMode = 'auto' | 'black' | 'white'
export type PageThemeMode = 'auto' | 'light' | 'dark'
export type PageLayoutMode =
  | 'stack'
  | 'sidebar-left'
  | 'sidebar-right'
  | 'banner-sidebar-left'
  | 'banner-sidebar-right'
  | 'bento'
export type PageLayoutMobileOrder = 'default' | 'main-first' | 'aside-first'
export type BlockLayoutSlot = 'main' | 'aside' | 'banner'
export type LayoutColumnTemplate =
  | 'equal'
  | '1:2'
  | '2:1'
  | '1:3'
  | '3:1'
  | '1:2:1'
  | '2:1:1'
  | '1:1:2'
  | 'sidebar-left'
  | 'sidebar-right'

export interface PageLayoutConfig {
  mode?: PageLayoutMode
  sidebarWidth?: number
  sidebarSticky?: boolean
  columns?: number
  gap?: number
  mobileOrder?: PageLayoutMobileOrder
}

export interface BlockPageTheme extends UserPageThemeConfig {
  pageBackgroundType?: PageBackgroundType
  pageBackgroundColor?: string
  pageBackgroundImageFile?: unknown
  pageBackgroundImageFit?: PageBackgroundImageFit
  pageBackgroundCoverSidebar?: boolean
  pageBackgroundBlurMode?: PageBackgroundBlurMode
  pageBackgroundBlur?: number
  pageBackgroundScrimMode?: PageBackgroundScrimMode
  pageBackgroundScrimStrength?: number
}

export interface BlockNode {
  id: string
  type: BlockType
  name?: string
  customClass?: string
  hidden?: boolean
  visibility?: BlockVisibility
  slot?: BlockLayoutSlot
  colSpan?: number
  rowSpan?: number
  props?: unknown
}

export interface BlockVisibility {
  liveState?: 'live' | 'offline'
  device?: 'desktop' | 'mobile'
  startsAt?: number
  endsAt?: number
}

export interface BlockVisibilityContext {
  isLive: boolean
  device: 'desktop' | 'mobile'
  now: number
}

export interface BlockPageProject {
  version: typeof BLOCK_PAGE_VERSION
  theme?: BlockPageTheme
  layout?: PageLayoutConfig
  blocks: BlockNode[]
}
