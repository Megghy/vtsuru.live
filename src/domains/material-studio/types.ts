export type AssetCategory = 'portrait' | 'chibi' | 'sticker' | 'backdrop'

export type StudioTab = 'schedule' | 'song-list' | 'guard-perks' | 'intro-card'

export type PosterAspect = '16:9' | '3:4' | '1:1'

export interface ExtractedPalette {
  /** 主色（高辨识度品牌色） */
  primary: string
  /** 辅色（互补/邻近强调色） */
  secondary: string
  /** 浅底纸色 */
  paper: string
  /** 卡片表面色 */
  surface: string
  /** 深色正文字色（保证 WCAG 对比度） */
  ink: string
  /** 次要说明字色 */
  muted: string
  /** 柔和描边色 */
  border: string
  /** 原始采样代表色盘（展示用） */
  swatches: string[]
}

export interface BrandAsset {
  id: string
  name: string
  category: AssetCategory
  dataUrl: string
  width: number
  height: number
  createdAt: number
  palette?: ExtractedPalette
}

export interface OverlayTransform {
  assetId: string | null
  side: 'right' | 'left'
  scale: number
  offsetX: number
  offsetY: number
  opacity: number
}

export interface StudioThemePreset {
  id: string
  name: string
  tag: string
  isDark: boolean
  primary: string
  secondary: string
  paper: string
  surface: string
  ink: string
  muted: string
  border: string
  accentBg: string
  /** 背景装饰样式类型 */
  pattern: 'paper-dots' | 'grid' | 'diagonal' | 'glow' | 'clean' | 'waves'
  /** 卡片圆角 px */
  cardRadius: number
  /** 标题字体族 */
  headingFont: string
  /** 正文字体族 */
  bodyFont: string
  /** 渐变背景（可选，用于预览及导出） */
  bgGradient?: string
}

export interface ScheduleSlotDraft {
  id: string
  time: string
  title: string
  tag: string
  tagColor: string
}

export interface ScheduleDayDraft {
  dayIndex: number
  label: string
  english: string
  dateText: string
  isRest: boolean
  restText: string
  slots: ScheduleSlotDraft[]
}

export interface ScheduleStudioDraft {
  aspect: '16:9' | '3:4'
  exportScale: '1x' | '2x'
  themeId: string
  useAssetPalette: boolean
  paletteSourceAssetId: string | null
  title: string
  subtitle: string
  streamerName: string
  roomBadge: string
  noticeText: string
  footerText: string
  showTags: boolean
  showDates: boolean
  showRestDays: boolean
  overlay: OverlayTransform
  backdropAssetId: string | null
  backdropOpacity: number
  weekAnchorYmd: string
  days: ScheduleDayDraft[]
}

export interface StudioSongItem {
  key: string
  name: string
  author: string
  language: string
  tags: string[]
  isGuardOnly: boolean
  isPaid: boolean
  paidLabel: string
  isPinned: boolean
  isDisabled: boolean
  requestCount: number
}

export interface SongListStudioDraft {
  themeId: string
  useAssetPalette: boolean
  paletteSourceAssetId: string | null
  title: string
  subtitle: string
  streamerName: string
  footerText: string
  noticeText: string
  columns: '1' | '2' | '3'
  exportMode: 'paged' | 'long'
  itemsPerPage: number
  showAuthor: boolean
  showLanguage: boolean
  showBadges: boolean
  showIndex: boolean
  excludeDisabled: boolean
  filterLanguage: string
  filterTag: string
  sortBy: 'default' | 'name' | 'author' | 'hot'
  headerPortraitAssetId: string | null
  headerPortraitScale: number
  headerPortraitOffsetY: number
  backdropAssetId: string | null
  backdropOpacity: number
  customSongs: StudioSongItem[] | null
}

export type PerkTier = 'zongdu' | 'tidu' | 'jianzhang' | 'point'

export interface GuardPerkItem {
  id: string
  tier: PerkTier
  title: string
  subtitle: string
  priceLabel: string
  badge: string
  imageUrl: string | null
  imageFit: 'cover' | 'contain'
  fromStation: boolean
}

export interface GuardPerksStudioDraft {
  aspect: '16:9' | '3:4'
  themeId: string
  useAssetPalette: boolean
  paletteSourceAssetId: string | null
  transparentBg: boolean
  title: string
  subtitle: string
  streamerName: string
  footerText: string
  noticeText: string
  showImages: boolean
  showPointSection: boolean
  overlay: OverlayTransform
  backdropAssetId: string | null
  backdropOpacity: number
  items: GuardPerkItem[]
}

export interface IntroStickerPlacement {
  assetId: string
  x: number
  y: number
  scale: number
  rotate: number
}

export interface IntroCardStudioDraft {
  aspect: PosterAspect
  themeId: string
  useAssetPalette: boolean
  paletteSourceAssetId: string | null
  name: string
  englishName: string
  tagline: string
  roomId: string
  fanGroup: string
  debutDate: string
  mbti: string
  streamTime: string
  regularContent: string
  bio: string
  publicUrl: string
  showQrCode: boolean
  personaTags: string[]
  hobbies: string[]
  dislikes: string[]
  portrait: OverlayTransform
  stickers: IntroStickerPlacement[]
  backdropAssetId: string | null
  backdropOpacity: number
}

export const ASSET_CATEGORY_META: Record<AssetCategory, { label: string; hint: string; accept: string }> = {
  portrait: {
    label: '透明底立绘',
    hint: '适合叠加于周表、航海海报与自我介绍卡主视觉',
    accept: 'image/png,image/webp,image/jpeg',
  },
  chibi: {
    label: 'Q 版小人',
    hint: '适合作为扩列卡角标、歌单页眉装饰与点缀',
    accept: 'image/png,image/webp,image/jpeg',
  },
  sticker: {
    label: '贴纸 / 徽章',
    hint: '适合自由装饰在自我介绍卡周围（最多 3 枚）',
    accept: 'image/png,image/webp,image/jpeg,image/svg+xml',
  },
  backdrop: {
    label: '常用底图',
    hint: '适合作为低透明背景铺底纹理',
    accept: 'image/png,image/webp,image/jpeg',
  },
}
