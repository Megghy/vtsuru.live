import {
  EventDataTypes,
  type DanmakuModel,
  type ResponseLiveInfoModel,
} from '@vtsuru/api/generated'

import type { AccountInfo } from '../../../auth/account'

export type EmojiSegment =
  | { kind: 'text'; text: string }
  | { kind: 'emoji'; name: string; url: string }
export type EmojiMap = Record<string, string>

export function normalizeEmojiUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim()
  if (!trimmed || trimmed.startsWith('[')) return null
  if (/^https?:\/\//i.test(trimmed)) return trimmed.replace(/^http:\/\//i, 'https://')
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  if (/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(trimmed)) return `https://${trimmed}`
  return null
}

export function withEmojiSizeSuffix(url: string, suffix = '@22h'): string {
  return /[@?]/.test(url) ? url : `${url}${suffix}`
}

export function splitEmojiSegments(text: string, emojis: EmojiMap): EmojiSegment[] {
  const out: EmojiSegment[] = []
  let last = 0
  for (const match of text.matchAll(/\[([^[\]]+)\]/g)) {
    const rawUrl = emojis[match[0]] ?? emojis[match[1] ?? '']
    const url = normalizeEmojiUrl(rawUrl)
    if (!url || match.index === undefined) continue
    if (match.index > last) out.push({ kind: 'text', text: text.slice(last, match.index) })
    out.push({ kind: 'emoji', name: match[0], url })
    last = match.index + match[0].length
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) })
  return out
}

export interface DanmakuGiftDisplayMeta {
  hasMysteryBoxGift: boolean
  hasPaidGift: boolean
  giftName: string
  giftSummaryText: string
  sourceLabelText: string
  mysteryBoxName?: string
  mysteryBoxPriceText?: string
  giftPriceText?: string
}

function formatDanmakuPrice(value: number | null | undefined): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  const rounded = Number(value.toFixed(2))
  return rounded.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

function normalizeText(...values: Array<string | null | undefined>): string | undefined {
  for (const value of values) {
    if (!value) continue
    const trimmed = value.trim()
    if (trimmed) return trimmed
  }
  return undefined
}

function normalizePositivePrice(...values: Array<number | null | undefined>): number | undefined {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value
  }
  return undefined
}

export function getDanmakuGiftDisplayMeta(item: DanmakuModel): DanmakuGiftDisplayMeta {
  const giftName = normalizeText(item.msg) ?? '礼物'
  const count =
    typeof item.num === 'number' && Number.isFinite(item.num) && item.num > 1
      ? Math.trunc(item.num)
      : 1
  const mysteryBoxName = normalizeText(item.mysteryBoxName)
  const mysteryBoxPrice = normalizePositivePrice(item.mysteryBoxPrice)
  const giftPrice = normalizePositivePrice(item.price)
  const hasMysteryBoxGift =
    item.type === EventDataTypes.Gift && (Boolean(mysteryBoxName) || mysteryBoxPrice !== undefined)

  return {
    hasMysteryBoxGift,
    hasPaidGift: giftPrice !== undefined,
    giftName,
    giftSummaryText: count > 1 ? `${count} × ${giftName}` : giftName,
    sourceLabelText: mysteryBoxName ?? (giftPrice !== undefined ? '礼物' : '免费礼物'),
    mysteryBoxName,
    mysteryBoxPriceText: formatDanmakuPrice(mysteryBoxPrice),
    giftPriceText: formatDanmakuPrice(giftPrice),
  }
}

function escapeXml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

export function objectsToCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return ''
  const headers = Object.keys(rows[0]!)
  const lines = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((key) => {
          const val = row[key]
          if (val === null || val === undefined) return ''
          return typeof val === 'string' ? JSON.stringify(val) : String(val)
        })
        .join(','),
    ),
  ]
  return lines.join('\n')
}

export function buildDanmakuExportString(
  account: AccountInfo | null,
  live: ResponseLiveInfoModel,
  danmakus: DanmakuModel[],
  type: 'json' | 'xml' | 'csv',
): string {
  const tempDanmakus = danmakus.map((d) => ({
    uId: d.uId,
    uName: d.uName,
    sendDate: d.time,
    type: d.type,
    message: d.msg,
    price: d.price,
  }))

  if (type === 'json') {
    return JSON.stringify({ live, danmakus: tempDanmakus })
  }

  if (type === 'csv') {
    return objectsToCsv(tempDanmakus)
  }

  const getRelTime = (d: DanmakuModel) => ((d.time - live.startAt) / 1000).toFixed(3)
  const dLines: string[] = []
  const giftLines: string[] = []
  const scLines: string[] = []

  for (const d of danmakus) {
    const ts = getRelTime(d)
    if (d.type === EventDataTypes.Message) {
      dLines.push(
        `  <d p="${ts},1,25,16777215,${d.time},0,-1" uid="${escapeXml(d.uId)}" user="${escapeXml(d.uName)}">${escapeXml(d.msg)}</d>`,
      )
    } else if (d.type === EventDataTypes.Gift) {
      const coinType = (d.price ?? 0) > 0 ? '金瓜子' : '银瓜子'
      giftLines.push(
        `  <gift ts="${ts}" uid="${escapeXml(d.uId)}" user="${escapeXml(d.uName)}" giftname="${escapeXml(d.msg)}" giftcount="${escapeXml(d.num)}" cointype="${coinType}" price="${(d.price ?? 0) * 1000}" />`,
      )
    } else if (d.type === EventDataTypes.Guard) {
      giftLines.push(
        `  <gift ts="${ts}" uid="${escapeXml(d.uId)}" user="${escapeXml(d.uName)}" giftname="${escapeXml(d.msg)}" giftcount="${escapeXml(d.num)}" cointype="舰长" price="${escapeXml(d.price)}" />`,
      )
    } else if (d.type === EventDataTypes.SC) {
      scLines.push(
        `  <sc ts="${ts}" uid="${escapeXml(d.uId)}" user="${escapeXml(d.uName)}" price="${escapeXml(d.price)}">${escapeXml(d.msg)}</sc>`,
      )
    }
  }

  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<i>',
    '  <chatserver>chat.bilibili.com</chatserver>',
    '  <chatid>0</chatid>',
    '  <mission>0</mission>',
    '  <maxlimit>0</maxlimit>',
    '  <state>0</state>',
    '  <real_name>0</real_name>',
    '  <source>e-r</source>',
    '  <metadata>',
    `    <user_name>${escapeXml(account?.name)}</user_name>`,
    `    <room_id>${escapeXml(account?.biliRoomId ?? account?.roomId)}</room_id>`,
    `    <room_title>${escapeXml(live.title)}</room_title>`,
    `    <area>${escapeXml(live.area)}</area>`,
    `    <parent_area>${escapeXml(live.parentArea)}</parent_area>`,
    `    <live_start_time>${new Date(live.startAt).toISOString()}</live_start_time>`,
    `    <record_start_time>${new Date(live.stopAt ?? 0).toISOString()}</record_start_time>`,
    '    <recorder>https://vtsuru.live/</recorder>',
    '  </metadata>',
    ...dLines,
    ...giftLines,
    ...scLines,
    '</i>',
  ].join('\n')
}
