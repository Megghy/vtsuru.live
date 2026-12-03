import type { UserPageBackgroundConfig, UserPageThemeConfig } from './theme'

export type UserPageRenderMode = 'legacy' | 'block' | 'contrib' | 'custom'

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
] as const

export type BlockType = (typeof BLOCK_TYPES)[number]

export interface BlockVisibility {
  liveState?: 'live' | 'offline'
  device?: 'desktop' | 'mobile'
  startsAt?: number
  endsAt?: number
}

export interface BlockNode {
  id: string
  type: BlockType
  name?: string
  props: Record<string, unknown>
  children?: BlockNode[]
  hidden?: boolean
  visibility?: BlockVisibility
  colSpan?: number
  rowSpan?: number
  anchorId?: string
}

export interface BlockPageTheme extends UserPageThemeConfig, UserPageBackgroundConfig {
  maxWidth?: number
  cardStyle?: 'solid' | 'glass' | 'outline' | 'plain'
}

export interface BlockPageProject {
  version: number
  theme?: BlockPageTheme
  blocks: BlockNode[]
}

export interface CustomTsxAsset {
  key: string
  file?: { path?: string; name?: string } | null
  url?: string
}

export interface CustomTsxProps {
  /** React .tsx 单文件组件源码（export default function CustomBlock()） */
  tsxSource: string
  /** 伴随 CSS（经 css-tree 安全 AST 校验后注入沙箱） */
  cssSource?: string
  /** 兼容读取旧版字段，仅在 tsxSource 为空时判定提示迁移 */
  source?: string
  heightMode: 'auto' | 'fixed' | 'viewport'
  height: number
  maxHeight: number
  assets: CustomTsxAsset[]
  framed: boolean
  backgrounded: boolean
  immersive: boolean
}

export const CUSTOM_TSX_LIMITS = {
  maxTsxBytes: 512 * 1024,
  maxCssBytes: 128 * 1024,
  maxAssets: 100,
  maxCssRules: 2000,
  maxCssDeclarations: 8000,
  assetKeyRegex: /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/,
} as const

export interface ContribPageRef {
  scope: 'global' | 'streamer'
  pageId: string
  streamerId?: number
  config?: unknown
}

export interface UserPageConfig {
  mode: UserPageRenderMode
  title?: string
  navIcon?: string
  description?: string
  ogImageFile?: { path?: string } | null
  ogImageUrl?: string
  navVisible?: boolean
  navOrder?: number
  contrib?: ContribPageRef
  custom?: CustomTsxProps
  block?: BlockPageProject
  theme?: UserPageThemeConfig
  background?: UserPageBackgroundConfig
}

export interface UserPagesSettings {
  version: 2
  siteTemplate?: string
  customCss?: string
  theme?: UserPageThemeConfig
  background?: UserPageBackgroundConfig
  home?: UserPageConfig
  pages?: Record<string, UserPageConfig>
}

export type UserFeatureKey =
  | 'song-list'
  | 'question-box'
  | 'schedule'
  | 'goods'
  | 'check-in'
  | 'queue'
  | 'video-collect'
  | 'forum'

export interface UserFeatureDefinition {
  key: UserFeatureKey
  functionId: number
  label: string
  pathSegment: string
  showInDefaultNav: boolean
}

/**
 * 与后端 FunctionTypes 枚举及旧仓 USER_FEATURE_DEFINITIONS 保持一致。
 */
export const USER_FEATURE_DEFINITIONS: readonly UserFeatureDefinition[] = [
  {
    key: 'song-list',
    functionId: 0,
    label: '歌单',
    pathSegment: 'song-list',
    showInDefaultNav: true,
  },
  {
    key: 'question-box',
    functionId: 1,
    label: '提问箱',
    pathSegment: 'question-box',
    showInDefaultNav: true,
  },
  {
    key: 'schedule',
    functionId: 2,
    label: '日程表',
    pathSegment: 'schedule',
    showInDefaultNav: true,
  },
  { key: 'goods', functionId: 3, label: '积分兑换', pathSegment: 'goods', showInDefaultNav: true },
  {
    key: 'check-in',
    functionId: 4,
    label: '签到排行',
    pathSegment: 'check-in',
    showInDefaultNav: true,
  },
  { key: 'queue', functionId: 5, label: '排队', pathSegment: 'queue', showInDefaultNav: true },
  {
    key: 'video-collect',
    functionId: 6,
    label: '视频征集',
    pathSegment: 'video-collect',
    showInDefaultNav: true,
  },
  { key: 'forum', functionId: 7, label: '讨论区', pathSegment: 'forum', showInDefaultNav: false },
] as const

export function normalizeCustomTsxProps(raw: unknown): CustomTsxProps {
  const obj =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const heightMode =
    obj.heightMode === 'fixed' || obj.heightMode === 'viewport' || obj.heightMode === 'auto'
      ? obj.heightMode
      : 'auto'
  const rawHeight = Number(obj.height)
  const rawMax = Number(obj.maxHeight)
  const tsxSource = typeof obj.tsxSource === 'string' ? obj.tsxSource : ''
  const legacySource = typeof obj.source === 'string' ? obj.source : undefined

  return {
    tsxSource,
    cssSource: typeof obj.cssSource === 'string' ? obj.cssSource : '',
    source: legacySource,
    heightMode,
    height: Number.isFinite(rawHeight) ? Math.min(10_000, Math.max(80, rawHeight)) : 420,
    maxHeight: Number.isFinite(rawMax) ? Math.min(10_000, Math.max(160, rawMax)) : 2400,
    assets: Array.isArray(obj.assets)
      ? (obj.assets as CustomTsxAsset[]).slice(0, CUSTOM_TSX_LIMITS.maxAssets)
      : [],
    framed: obj.framed !== false,
    backgrounded: obj.backgrounded !== false,
    immersive: obj.immersive === true,
  }
}

function normalizeContribPageRef(raw: unknown): ContribPageRef | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const ref = raw as Partial<Record<keyof ContribPageRef, unknown>>
  if ((ref.scope !== 'global' && ref.scope !== 'streamer') || typeof ref.pageId !== 'string') {
    return undefined
  }
  return {
    scope: ref.scope,
    pageId: ref.pageId,
    streamerId: typeof ref.streamerId === 'number' ? ref.streamerId : undefined,
    config: ref.config,
  }
}

export function migrateUserPagesSettings(raw: unknown): UserPagesSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { version: 2, home: { mode: 'legacy' }, pages: {} }
  }
  const obj = raw as Record<string, unknown>
  const normalizePage = (pageRaw: unknown): UserPageConfig => {
    if (!pageRaw || typeof pageRaw !== 'object' || Array.isArray(pageRaw)) {
      return { mode: 'legacy' }
    }
    const p = pageRaw as Record<string, unknown>
    const mode =
      p.mode === 'block' || p.mode === 'custom' || p.mode === 'contrib' || p.mode === 'legacy'
        ? p.mode
        : 'legacy'
    return {
      mode,
      title: typeof p.title === 'string' ? p.title : undefined,
      navIcon: typeof p.navIcon === 'string' ? p.navIcon : undefined,
      description: typeof p.description === 'string' ? p.description : undefined,
      ogImageFile:
        p.ogImageFile && typeof p.ogImageFile === 'object'
          ? (p.ogImageFile as { path?: string })
          : null,
      ogImageUrl: typeof p.ogImageUrl === 'string' ? p.ogImageUrl : undefined,
      navVisible: p.navVisible !== false,
      navOrder: typeof p.navOrder === 'number' && Number.isFinite(p.navOrder) ? p.navOrder : 0,
      contrib: normalizeContribPageRef(p.contrib),
      custom: mode === 'custom' || p.custom ? normalizeCustomTsxProps(p.custom) : undefined,
      block: p.block && typeof p.block === 'object' ? (p.block as BlockPageProject) : undefined,
      theme: p.theme && typeof p.theme === 'object' ? (p.theme as UserPageThemeConfig) : undefined,
      background:
        p.background && typeof p.background === 'object'
          ? (p.background as UserPageBackgroundConfig)
          : undefined,
    }
  }

  const rawPages =
    obj.pages && typeof obj.pages === 'object' && !Array.isArray(obj.pages)
      ? (obj.pages as Record<string, unknown>)
      : {}
  const pages: Record<string, UserPageConfig> = {}
  for (const [slug, pageVal] of Object.entries(rawPages)) {
    const cleanedSlug = slug.trim()
    if (!cleanedSlug) continue
    pages[cleanedSlug] = normalizePage(pageVal)
  }

  return {
    version: 2,
    siteTemplate: typeof obj.siteTemplate === 'string' ? obj.siteTemplate : undefined,
    customCss: typeof obj.customCss === 'string' ? obj.customCss : undefined,
    theme:
      obj.theme && typeof obj.theme === 'object' ? (obj.theme as UserPageThemeConfig) : undefined,
    background:
      obj.background && typeof obj.background === 'object'
        ? (obj.background as UserPageBackgroundConfig)
        : undefined,
    home: obj.home ? normalizePage(obj.home) : { mode: 'legacy' },
    pages,
  }
}
