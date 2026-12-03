import type { FanDetailResponse } from '@vtsuru/api/generated'
import { useCallback, useState } from 'react'

export type FanRelationStage = '' | 'new' | 'familiar' | 'core' | 'vip'

export const FAN_RELATION_STAGES: ReadonlyArray<{ value: FanRelationStage; label: string }> = [
  { value: '', label: '未分级' },
  { value: 'new', label: '新认识' },
  { value: 'familiar', label: '常驻熟人' },
  { value: 'core', label: '核心老粉' },
  { value: 'vip', label: '重点守护' },
]

export function getRelationStageLabel(stage?: string | null): string {
  const found = FAN_RELATION_STAGES.find((s) => s.value === (stage || ''))
  return found && found.value ? found.label : ''
}

export function getGuardLevelLabel(level: number): string {
  if (level === 1) return '总督'
  if (level === 2) return '提督'
  if (level === 3) return '舰长'
  return ''
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const PRIVACY_STORAGE_KEY = 'vtsuru:fan:privacy'

export function useFanPrivacy() {
  const [privacyMode, setPrivacyMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PRIVACY_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  const togglePrivacyMode = useCallback(() => {
    setPrivacyMode((prev) => {
      const next = !prev
      try {
        localStorage.setItem(PRIVACY_STORAGE_KEY, next ? '1' : '0')
      } catch {
        // ignore storage restrictions
      }
      return next
    })
  }, [])

  const formatBirthday = useCallback(
    (month?: number | null, day?: number | null, revealed = false) => {
      if (!month || !day) return ''
      if (privacyMode || !revealed) return '••月••日'
      return `${month}月${day}日`
    },
    [privacyMode],
  )

  const formatPrice = useCallback(
    (price: number) => {
      if (privacyMode) return '¥•••'
      return `¥${price.toFixed(price % 1 === 0 ? 0 : 1)}`
    },
    [privacyMode],
  )

  return {
    privacyMode,
    togglePrivacyMode,
    formatBirthday,
    formatPrice,
  }
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '-'
  return iso.slice(0, 10)
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '-'
  return iso.replace('T', ' ').slice(0, 16)
}

export function normalizeFanDetail(d: FanDetailResponse): FanDetailResponse {
  return {
    ...d,
    aliasOUIds: d.aliasOUIds ?? [],
    relationStage: d.relationStage ?? '',
    nickname: d.nickname ?? '',
    pronunciation: d.pronunciation ?? '',
    anniversaries: d.anniversaries ?? [],
    tags: d.tags ?? [],
    likes: d.likes ?? '',
    taboos: d.taboos ?? '',
    note: d.note ?? '',
    customFields: d.customFields ?? [],
    latestKnownName: d.latestKnownName ?? '',
    nameHistory: d.nameHistory ?? [],
    todos: d.todos ?? [],
    memories: d.memories ?? [],
    exclusiveSongs: d.exclusiveSongs ?? [],
    milestones: d.milestones ?? [],
    aiSummary: d.aiSummary ?? '',
    aiStyle: d.aiStyle ?? '',
    aiPersonaTags: d.aiPersonaTags ?? [],
    aiSharedMemes: d.aiSharedMemes ?? [],
    pendingFacts: d.pendingFacts ?? [],
    recentLives: d.recentLives ?? [],
    recentDanmakus: d.recentDanmakus ?? [],
    recentOrders: d.recentOrders ?? [],
    recentSongRequests: d.recentSongRequests ?? [],
    recentQAs: d.recentQAs ?? [],
  }
}

export function getFanDisplayName(detail: FanDetailResponse): string {
  const nick = detail.nickname || detail.selfProfile?.preferredNickname || ''
  return (
    nick ||
    detail.latestKnownName ||
    (detail.uId ? `UID ${detail.uId}` : detail.canonicalOUId.slice(0, 8))
  )
}
