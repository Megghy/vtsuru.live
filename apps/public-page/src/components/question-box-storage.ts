export interface QuestionDraft {
  message: string
  tag: string
  anonymousName: string
  anonymousEmail: string
  isAnonymous: boolean
  allowPublic: boolean
}

export interface LocalQuestionRecord {
  id: string
  targetUserId: number
  targetUserName: string
  message: string
  tag?: string
  anonymousName?: string
  hasImage?: boolean
  sendAt: number
}

const HISTORY_STORAGE_KEY = 'QuestionBox.LocalHistory'
function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatDateTime(ts: number): string {
  const date = new Date(ts < 1e12 ? ts * 1000 : ts)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

export function readDraft(userId: number): QuestionDraft {
  const fallback: QuestionDraft = {
    message: '',
    tag: '',
    anonymousName: '',
    anonymousEmail: '',
    isAnonymous: true,
    allowPublic: true,
  }
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(`QuestionBox.Draft.${userId}`)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<QuestionDraft>
    return {
      message: typeof parsed.message === 'string' ? parsed.message : '',
      tag: typeof parsed.tag === 'string' ? parsed.tag : '',
      anonymousName: typeof parsed.anonymousName === 'string' ? parsed.anonymousName : '',
      anonymousEmail: typeof parsed.anonymousEmail === 'string' ? parsed.anonymousEmail : '',
      isAnonymous: parsed.isAnonymous !== false,
      allowPublic: parsed.allowPublic !== false,
    }
  } catch {
    return fallback
  }
}

export function writeDraft(userId: number, draft: QuestionDraft): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(`QuestionBox.Draft.${userId}`, JSON.stringify(draft))
  } catch {
    // ignore quota errors
  }
}

export function readCooldown(userId: number): number {
  if (typeof window === 'undefined') return 0
  try {
    const raw = window.localStorage.getItem(`QuestionBox.Cooldown.${userId}`)
    const parsed = raw ? Number(raw) : 0
    return Number.isFinite(parsed) ? parsed : 0
  } catch {
    return 0
  }
}

export function readHistory(): LocalQuestionRecord[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as LocalQuestionRecord[]) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function writeCooldown(userId: number, until: number) {
  try {
    window.localStorage.setItem(`QuestionBox.Cooldown.${userId}`, String(until))
  } catch {
    // Keep the in-memory cooldown when storage is blocked.
  }
}

export function writeHistory(records: LocalQuestionRecord[]) {
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(records))
  } catch {
    // The current form still displays the most recent submission.
  }
}
