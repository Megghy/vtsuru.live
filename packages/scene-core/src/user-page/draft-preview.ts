import { migrateUserPagesSettings, type UserPagesSettings } from './schema'

const DRAFT_PREVIEW_KEY_PREFIX = 'vtsuru:user-page-draft-preview:'
const DRAFT_PREVIEW_TTL_MS = 60_000

interface StoredDraftPreview {
  userId: number
  expiresAt: number
  settings: UserPagesSettings
}

function generatePreviewToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function createDraftPreview(userId: number, settings: UserPagesSettings): string | null {
  if (typeof localStorage === 'undefined') return null
  const token = generatePreviewToken()
  const payload: StoredDraftPreview = {
    userId,
    expiresAt: Date.now() + DRAFT_PREVIEW_TTL_MS,
    settings: migrateUserPagesSettings(settings),
  }
  localStorage.setItem(`${DRAFT_PREVIEW_KEY_PREFIX}${token}`, JSON.stringify(payload))
  return token
}

export function consumeDraftPreview(
  token: string,
  expectedUserId?: number,
): UserPagesSettings | null {
  if (!token || typeof localStorage === 'undefined') return null
  const key = `${DRAFT_PREVIEW_KEY_PREFIX}${token}`
  const raw = localStorage.getItem(key)
  if (!raw) return null
  localStorage.removeItem(key)

  try {
    const parsed = JSON.parse(raw) as Partial<StoredDraftPreview>
    if (typeof parsed.expiresAt !== 'number' || parsed.expiresAt < Date.now()) {
      return null
    }
    if (
      typeof expectedUserId === 'number' &&
      expectedUserId > 0 &&
      parsed.userId !== expectedUserId
    ) {
      return null
    }
    if (!parsed.settings) return null
    return migrateUserPagesSettings(parsed.settings)
  } catch {
    return null
  }
}
export interface ClassicHomePreview {
  settings: UserPagesSettings
  dark: boolean
  index: {
    notification: string
    links: Record<string, string>
    linkOrder: string[]
    videos: { bvid: string; title: string; cover?: string; description?: string }[]
  }
}

export const CLASSIC_HOME_PREVIEW_MESSAGE = 'vtsuru:user-page:classic-preview'
export const CLASSIC_HOME_PREVIEW_READY = 'vtsuru:user-page:classic-preview-ready'
