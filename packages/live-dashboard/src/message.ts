export type EmojiMap = Record<string, string>

export type MessageSegment =
  | { kind: 'text'; text: string }
  | { kind: 'emoji'; name: string; url: string }
  | { kind: 'spoiler'; text: string }

/**
 * 规范化 B 站表情图片 URL。
 */
function normalizeEmojiUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim()
  if (!trimmed || trimmed.startsWith('[')) return null

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^http:\/\//i, 'https://')
  }
  if (trimmed.startsWith('//')) {
    return `https:${trimmed}`
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(trimmed)) {
    return `https://${trimmed}`
  }
  return null
}

function splitEmojiSegments(text: string, emojis: EmojiMap): MessageSegment[] {
  const out: MessageSegment[] = []
  let last = 0
  for (const match of text.matchAll(/\[([^[\]]+)\]/g)) {
    const rawUrl = emojis[match[0]] ?? (match[1] ? emojis[match[1]] : undefined)
    const url = normalizeEmojiUrl(rawUrl)
    if (!url || match.index === undefined) continue
    if (match.index > last) {
      out.push({ kind: 'text', text: text.slice(last, match.index) })
    }
    out.push({ kind: 'emoji', name: match[0], url })
    last = match.index + match[0].length
  }
  if (last < text.length) {
    out.push({ kind: 'text', text: text.slice(last) })
  }
  return out
}

/**
 * 解析 `||剧透||` 与 `[表情]` 片段；以 `||` 开头但未闭合时，后续全部视为剧透遮罩。
 */
export function parseMessageSegments(msg: string, emojis: EmojiMap): MessageSegment[] {
  const parts = msg.split('||')
  if (parts.length === 1) return splitEmojiSegments(msg, emojis)

  const out: MessageSegment[] = []
  const closed = parts.length % 2 === 1
  parts.forEach((part, index) => {
    const isSpoiler =
      index % 2 === 1 && (closed || index < parts.length - 1 || msg.startsWith('||'))
    if (!part) return
    if (isSpoiler) {
      out.push({ kind: 'spoiler', text: part })
    } else {
      out.push(...splitEmojiSegments(index % 2 === 1 ? `||${part}` : part, emojis))
    }
  })
  return out
}

const MEDAL_LEVEL_COLORS = [
  '#5c968e',
  '#5c968e',
  '#5d7b9e',
  '#8d7ca6',
  '#be6688',
  '#c76348',
] as const

export function getMedalColor(level = 0): string {
  if (level >= 31) return '#c76348'
  if (level >= 21) return '#be6688'
  if (level >= 15) return '#8d7ca6'
  if (level >= 9) return '#5d7b9e'
  return MEDAL_LEVEL_COLORS[0]
}

export function getGuardBadgeColor(level?: number): string | null {
  switch (level) {
    case 1:
      return '#b91c1c'
    case 2:
      return '#7c3aed'
    case 3:
      return '#0284c7'
    default:
      return null
  }
}

export function getSuperChatTierColors(price = 0): { header: string; body: string } {
  if (price >= 2000) return { header: '#ab1a32', body: '#e54d4d' }
  if (price >= 1000) return { header: '#c35a1d', body: '#e09443' }
  if (price >= 500) return { header: '#c9811a', body: '#e2b52b' }
  if (price >= 100) return { header: '#3f7d9c', body: '#427d9e' }
  if (price >= 50) return { header: '#5c93bb', body: '#6ea3cf' }
  return { header: '#2a60b2', body: '#4671b6' }
}
