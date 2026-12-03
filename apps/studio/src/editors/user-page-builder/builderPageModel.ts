import type { UserPageConfig, UserPagesSettings } from '@vtsuru/scene-core/user-page'

export const HOME_PAGE_KEY = '__home__'
export const MAX_SUB_PAGES = 16

const RESERVED_SLUGS = new Set([
  'song-list',
  'question-box',
  'schedule',
  'goods',
  'check-in',
  'queue',
  'video-collect',
  'forum',
  'live',
  'manage',
  'api',
  'obs',
])

const SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/

export function validatePageSlug(
  slug: string,
  existingPages: Record<string, UserPageConfig>,
  ignoreSlug?: string,
): string | null {
  const cleaned = slug.trim().toLowerCase()
  if (!cleaned) return '请输入子页路径标识 (slug)'
  if (!SLUG_REGEX.test(cleaned)) {
    return '仅支持小写字母、数字和连字符，长度 1–32 位，不可连字符开头或结尾'
  }
  if (RESERVED_SLUGS.has(cleaned)) {
    return `「${cleaned}」为系统保留路由，请更换其他路径`
  }
  if (cleaned !== ignoreSlug && existingPages[cleaned]) {
    return `子页「${cleaned}」已存在`
  }
  return null
}

export function getPageRef(draft: UserPagesSettings, pageKey: string): UserPageConfig {
  if (pageKey === HOME_PAGE_KEY) {
    if (!draft.home) draft.home = { mode: 'block', block: { version: 1, blocks: [] } }
    return draft.home
  }
  if (!draft.pages) draft.pages = {}
  if (!draft.pages[pageKey]) {
    draft.pages[pageKey] = { mode: 'block', title: pageKey, block: { version: 1, blocks: [] } }
  }
  return draft.pages[pageKey]!
}
