import type { CustomHtmlAsset, CustomHtmlProps } from './block/customHtmlContract'
import type {
  BlockPageProject,
  PageBackgroundBlurMode,
  PageBackgroundImageFit,
  PageBackgroundScrimMode,
  PageBackgroundType,
} from './block/schema'
import type { UserPageNavIconId } from './pageIcons'
import type { UserPageThemeConfig } from './themeConfig'

export type UserPageRenderMode = 'legacy' | 'block' | 'contrib' | 'custom'
export type BiliProfileStatus = 'idle' | 'loading' | 'empty' | 'error' | 'ready'

export interface BiliProfile {
  name?: string
  face?: string
  sign?: string
  top_photo?: string
  top_photo_v2?: string
  fans?: number
  follower?: number
  follower_count?: number
  attention?: number
  friend?: number
  archive_count?: number
  video?: number
  likes?: number
  like_num?: number
  level?: number
  pendant?: {
    image?: string
    image_enhance?: string
    image_enhance_frame?: string
  }
  nameplate?: { image?: string; name?: string }
  level_info?: { current_level?: number }
  official?: { title?: string; desc?: string }
  Official?: { title?: string; desc?: string }
  official_verify?: { desc?: string }
  vip?: { label?: { text?: string } }
}

export interface ContribPageRef {
  scope: 'global' | 'streamer'
  pageId: string
  streamerId?: number
  config?: unknown
}

export interface UserPageConfig {
  mode: UserPageRenderMode
  title?: string
  navIcon?: UserPageNavIconId
  description?: string
  ogImageFile?: unknown
  ogImageUrl?: string
  navVisible?: boolean
  navOrder?: number
  contrib?: ContribPageRef
  custom?: CustomHtmlProps
  block?: BlockPageProject
  /** 可选：仅作用于当前页面的自定义 CSS（上限 32 KiB）。 */
  customCss?: string
  /**
   * 可选：覆盖全局主题（仅对该页面生效）。
   * 当区块页 theme 未显式设置某字段时，会回退到页面/全局主题（如有）。
   */
  theme?: UserPageThemeConfigV1
  /**
   * 可选：覆盖全局背景（仅对该页面生效）。
   * 字段命名与 BlockPageTheme.pageBackground* 保持一致，便于复用渲染逻辑。
   */
  background?: UserPageBackgroundConfigV1
}

export type UserPageThemeConfigV1 = UserPageThemeConfig

export interface UserPageBackgroundConfigV1 {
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

export interface UserPagesSettings {
  version: 2
  /**
   * 整站展示模板 ID（控制全站外壳导航、表面设计语言与经典主页舞台）。
   * 缺省时回退到旧账号设置 userInfo.extra.templateTypes.index 或 'default'。
   */
  siteTemplate?: string
  customCss?: string
  /** 全局/页面自定义 CSS 可引用的已上传素材（var(--vtsuru-asset-<key>)）。 */
  customCssAssets?: CustomHtmlAsset[]
  /**
   * 全局主题（对所有页面生效，包括内置页面）。
   * 页面可通过 UserPageConfig.theme 覆盖此设置。
   */
  theme?: UserPageThemeConfigV1
  /**
   * 全局背景（对所有页面生效，包括内置页面）。
   * 字段命名与 BlockPageTheme.pageBackground* 保持一致，便于复用渲染逻辑。
   */
  background?: UserPageBackgroundConfigV1
  home?: UserPageConfig
  pages?: Record<string, UserPageConfig>
}

export interface UserPagesMyStateResponse {
  draftJson: string | null
  publishedJson: string | null
  rollbackJson: string | null
}
