import { checkTianxuanStatus } from '../api/biliLiveApi'
import { biliAccountStore } from '../stores/biliAccountStore'

interface StatusCheck {
  expiresAt: number
  keyword: Promise<string>
}

const checks = new Map<number, StatusCheck>()

export function invalidateTianxuanCheck(roomId: number) {
  checks.delete(roomId)
}

function currentKeyword(roomId: number, cookie: string, now: number) {
  const existing = checks.get(roomId)
  if (existing && existing.expiresAt > now) return existing.keyword
  const next: StatusCheck = {
    expiresAt: now + 10_000,
    keyword: checkTianxuanStatus(cookie, roomId)
      .then((status) => (Number(status?.status) === 1 ? (status?.danmu?.trim() ?? '') : ''))
      .catch(() => ''),
  }
  checks.clear()
  checks.set(roomId, next)
  return next.keyword
}

export async function isTianxuanDanmaku(event: Record<string, unknown>, roomId: number) {
  const message = String(event.msg ?? event.message ?? '').trim()
  if (!message || roomId <= 0) return false
  const account = biliAccountStore.getState().getMainAccount()
  if (!account?.isValid) return false
  return message === (await currentKeyword(roomId, account.cookie, Date.now()))
}
