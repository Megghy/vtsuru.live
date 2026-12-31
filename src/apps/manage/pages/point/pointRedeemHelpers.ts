import { format } from 'date-fns'
import { saveAs } from 'file-saver'

import { GuardLevel } from '@/api/generated/model'
import {
  PointRedeemCodeMode,
  PointRedeemCodeStatus,
  type RedeemCodeExportItem,
} from '@/api/point-redeem-codes'
import { objectsToCSV } from '@/shared/utils'

export function formatPointAmount(value: number): string {
  return Number.isInteger(value) ? String(value) : Number(value.toFixed(2)).toString()
}

export function getGuardLevelLabel(level: GuardLevel): string {
  switch (level) {
    case GuardLevel.Jianzhang:
      return '舰长及以上'
    case GuardLevel.Tidu:
      return '提督及以上'
    case GuardLevel.Zongdu:
      return '总督'
    default:
      return '不限'
  }
}

export function getCodeModeLabel(mode: PointRedeemCodeMode): string {
  return mode === PointRedeemCodeMode.Shared ? '通用口令码' : '一次性码'
}

export function getCodeStatusMeta(status: PointRedeemCodeStatus): {
  label: string
  variant: 'default' | 'secondary' | 'destructive' | 'outline'
} {
  switch (status) {
    case PointRedeemCodeStatus.Active:
      return { label: '可用', variant: 'default' }
    case PointRedeemCodeStatus.Exhausted:
      return { label: '已兑完', variant: 'secondary' }
    case PointRedeemCodeStatus.Revoked:
      return { label: '已作废', variant: 'destructive' }
    default:
      return { label: '未知', variant: 'outline' }
  }
}

export function formatRedeemTime(ts?: number | null): string {
  if (!ts) return '--'
  const ms = ts < 1e12 ? ts * 1000 : ts
  try {
    return format(ms, 'yyyy-MM-dd HH:mm')
  } catch {
    return '--'
  }
}

export function buildRedeemDirectUrl(goodsPageUrl: string, code: string): string {
  if (!goodsPageUrl || !code) return ''
  try {
    const url = new URL(goodsPageUrl, window.location.origin)
    url.searchParams.set('redeem', code)
    return url.toString()
  } catch {
    const sep = goodsPageUrl.includes('?') ? '&' : '?'
    return `${goodsPageUrl}${sep}redeem=${encodeURIComponent(code)}`
  }
}

function sanitizeFilename(name: string): string {
  return name.replaceAll(/[\\/:*?"<>|]/g, '_').trim() || 'redeem_codes'
}

export function downloadCodesTxt(batchName: string, codes: string[]): void {
  const content = codes.join('\r\n')
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' })
  saveAs(blob, `兑换码_${sanitizeFilename(batchName)}_${format(Date.now(), 'yyyy-MM-dd_HHmm')}.txt`)
}

export function downloadCodesCsv(batchName: string, points: number, items: RedeemCodeExportItem[]): void {
  const csv = objectsToCSV(
    items.map((item) => ({
      兑换码: item.code,
      积分额: formatPointAmount(points),
      状态: getCodeStatusMeta(item.status).label,
      已兑次数: item.usedCount,
      总次数: item.maxUses,
      最近领取人: item.lastRedeemerName ?? '',
      最近领取时间: item.lastRedeemedAt ? formatRedeemTime(item.lastRedeemedAt) : '',
    })),
  )
  const bom = new Uint8Array([0xef, 0xbb, 0xbf])
  saveAs(
    new Blob([bom, new TextEncoder().encode(csv)], { type: 'text/csv;charset=utf-8;' }),
    `兑换码_${sanitizeFilename(batchName)}_${format(Date.now(), 'yyyy-MM-dd_HHmm')}.csv`,
  )
}
