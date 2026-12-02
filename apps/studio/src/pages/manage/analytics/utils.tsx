import { dayjs } from '@vtsuru/shared'
import { StatusBadge, toast } from '@vtsuru/ui'
import { useSyncExternalStore } from 'react'

import type { AccountInfo } from '../../../auth/account'

export const AVATAR_URL = 'https://workers.vrp.moe/api/bilibili/avatar/'

/** 2024-03-24T10:00:00Z 之前的场次收益需按 totalIncomeWithGuard 显示 */
export const GUARD_PRICE_START_MS = Date.UTC(2024, 2, 24, 10, 0, 0)

export function formatNumber(num: number): string {
  return (Number.isFinite(num) ? num : 0).toLocaleString('zh-CN')
}

export function formatCurrency(value: number): string {
  return `¥${(Number.isFinite(value) ? value : 0).toFixed(2)}`
}

export function formatDate(timestamp: number): string {
  const ms = timestamp > 1e10 ? timestamp : timestamp * 1000
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`
}

export function formatDateYmd(timestamp: number | Date): string {
  const date =
    timestamp instanceof Date
      ? timestamp
      : new Date(timestamp > 1e10 ? timestamp : timestamp * 1000)
  if (Number.isNaN(date.getTime())) return ''
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function formatDateTime(timestamp: number): string {
  const ms = timestamp > 1e10 ? timestamp : timestamp * 1000
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return '-'
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  const ss = String(date.getSeconds()).padStart(2, '0')
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`
}

export function formatDateTimeShort(timestamp: number): string {
  const ms = timestamp > 1e10 ? timestamp : timestamp * 1000
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return '-'
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${d} ${hh}:${mm}`
}

export function formatTimeHHmm(val: number | string | undefined | null): string {
  if (!val) return ''
  const d = new Date(Number(val))
  if (Number.isNaN(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function formatTimeHHmmss(val: number | string | undefined | null): string {
  if (!val) return ''
  const d = new Date(Number(val))
  if (Number.isNaN(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`
}

export function formatRelativeTime(ts: number): string {
  if (!ts) return ''
  try {
    return dayjs(ts).fromNow()
  } catch {
    return ''
  }
}

export function formatBiliOffset(offsetMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(offsetMs / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const mm = String(minutes).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}

export function formatClock(milliseconds: number, srt = false): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const ms = Math.max(0, Math.floor(milliseconds % 1000))
  const sep = srt ? ',' : '.'
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}${sep}${String(ms).padStart(3, '0')}`
}

export function formatDurationText(
  startAt: number,
  stopAt: number | null | undefined,
  isFinish: boolean,
): string {
  const start = Number(startAt) || 0
  if (!start) return '-'
  const end = isFinish ? Number(stopAt) || start : Date.now()
  const diffMinutes = Math.max(0, Math.floor((end - start) / 60000))
  if (diffMinutes < 1) return '不足 1 分钟'
  const hours = Math.floor(diffMinutes / 60)
  const mins = diffMinutes % 60
  if (hours > 0) {
    return mins > 0 ? `${hours} 小时 ${mins} 分` : `${hours} 小时`
  }
  return `${mins} 分钟`
}

export function downloadTextFile(content: string, filename: string, withBom = false): void {
  const payload = withBom ? `\uFEFF${content}` : content
  const blob = new Blob([payload], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function copyTextWithToast(text: string, successMessage: string): Promise<void> {
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    toast.success(successMessage)
  } catch {
    toast.error('复制失败，请手动复制')
  }
}

function isGuidFromUserId(guid: string): boolean {
  try {
    const hex = guid.replace(/-/g, '')
    if (hex.length !== 32) return false
    for (let i = 0; i < 8; i++) {
      const byteVal = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
      if (Number.isNaN(byteVal) || byteVal !== 0) return false
    }
    return true
  } catch {
    return false
  }
}

function guidToLong(guid: string): number {
  const hex = guid.replace(/-/g, '')
  if (hex.length !== 32) throw new Error('无效的GUID格式')
  const buffer = new ArrayBuffer(16)
  const view = new Uint8Array(buffer)
  for (let i = 0; i < 16; i++) {
    const byteValue = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
    if (Number.isNaN(byteValue)) throw new Error('GUID包含非法字符')
    view[i] = byteValue
  }
  return Number(new DataView(buffer).getBigUint64(8, true))
}

export function formatOuidOrUid(ouid?: string | null, uid?: number | null): string {
  if (ouid && isGuidFromUserId(ouid)) {
    try {
      return String(guidToLong(ouid))
    } catch {
      return ouid
    }
  }
  return ouid || (uid ? String(uid) : '-')
}

export function getScTierBgClass(price: number): string {
  if (price >= 2000) return 'bg-[#ab1a32]'
  if (price >= 1000) return 'bg-[#e54d4d]'
  if (price >= 500) return 'bg-[#e09443]'
  if (price >= 100) return 'bg-[#c99801]'
  if (price >= 50) return 'bg-[#427d9e]'
  return 'bg-[#2a60b2]'
}

export function getGuardTierBgClass(price: number | null | undefined): string {
  if (price && price >= 15998) return 'bg-[#7a0423]'
  if (price && price >= 1598) return 'bg-[#9d9bff]'
  if (price && price >= 138) return 'bg-[#6888f1]'
  return 'bg-[#3b82f6]'
}

export function getGuardTierTextClass(price: number | null | undefined): string {
  if (price && price >= 15998) return 'text-[#7a0423] dark:text-[#ff6b9d]'
  if (price && price >= 1598) return 'text-[#7b78e8] dark:text-[#c59aff]'
  if (price && price >= 138) return 'text-[#4d6fd8] dark:text-[#6888f1]'
  return 'text-blue-500'
}

export function useIsDarkTheme(): boolean {
  return useSyncExternalStore(
    (callback) => {
      if (typeof document === 'undefined') return () => {}
      const observer = new MutationObserver(callback)
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class'],
      })
      return () => observer.disconnect()
    },
    () =>
      typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false,
    () => false,
  )
}

export function EventFetcherStatusBadge({
  account,
  isDemoMode,
}: {
  account: AccountInfo | null
  isDemoMode: boolean
}) {
  if (isDemoMode) {
    return (
      <StatusBadge
        tone="success"
        pulse
      >
        EventFetcher 在线（演示）
      </StatusBadge>
    )
  }
  if (!account?.isBiliVerified) {
    return <StatusBadge tone="warning">未绑定 B 站身份码</StatusBadge>
  }
  const online = Boolean(account.isServerFetcherOnline || account.eventFetcherState?.online)
  return (
    <StatusBadge
      tone={online ? 'success' : 'neutral'}
      pulse={online}
    >
      {online
        ? account.isServerFetcherOnline
          ? '托管监听在线'
          : 'EventFetcher 在线'
        : 'EventFetcher 离线'}
    </StatusBadge>
  )
}
