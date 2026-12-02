import type { DanmakuEmoteInfo, DanmakuEventModel } from './types'

export interface RichContentSegment {
  type: 'text' | 'emote'
  text: string
  url?: string
  width?: number
  height?: number
}

/**
 * 将弹幕文本按已知表情表切分为文本与图片分段（无 RegExp 注入风险）。
 */
export function tokenizeRichContent(
  text: string,
  emoticons?: ReadonlyMap<string, DanmakuEmoteInfo>,
): RichContentSegment[] {
  if (!text) return []
  if (!emoticons || emoticons.size === 0) {
    return [{ type: 'text', text }]
  }

  const keys = [...emoticons.keys()].filter(Boolean).sort((a, b) => b.length - a.length)
  if (keys.length === 0) return [{ type: 'text', text }]

  const segments: RichContentSegment[] = []
  let cursor = 0
  let plainStart = 0

  while (cursor < text.length) {
    let matchedKey: string | undefined
    for (const key of keys) {
      if (text.startsWith(key, cursor)) {
        matchedKey = key
        break
      }
    }
    if (matchedKey) {
      if (cursor > plainStart) {
        segments.push({ type: 'text', text: text.slice(plainStart, cursor) })
      }
      const info = emoticons.get(matchedKey)
      if (info) {
        segments.push({
          type: 'emote',
          text: matchedKey,
          url: info.url,
          width: info.width,
          height: info.height,
        })
      }
      cursor += matchedKey.length
      plainStart = cursor
    } else {
      cursor += 1
    }
  }

  if (plainStart < text.length) {
    segments.push({ type: 'text', text: text.slice(plainStart) })
  }
  return segments
}

export interface RenderedDanmakuMessage {
  id: string
  event: DanmakuEventModel
  repeatCount: number
  mergedPrice: number
  mergedNum: number
  authorPronunciation?: string
  receivedAt: number
}

/**
 * 相似弹幕 / 连续礼物合并规则（保持不可变数组引用供 React 渲染）。
 */
export function appendOrMergeMessage(
  list: readonly RenderedDanmakuMessage[],
  event: DanmakuEventModel,
  options: {
    mergeSimilarDanmaku: boolean
    mergeGift: boolean
    maxMessages: number
    authorPronunciation?: string
  },
): RenderedDanmakuMessage[] {
  const now = Date.now()

  if (options.mergeSimilarDanmaku && event.kind === 'danmaku' && event.msg) {
    const scanStart = Math.max(0, list.length - 8)
    for (let i = list.length - 1; i >= scanStart; i -= 1) {
      const item = list[i]
      if (
        item &&
        item.event.kind === 'danmaku' &&
        item.event.msg === event.msg &&
        now - item.receivedAt < 10_000
      ) {
        const next = list.slice()
        next[i] = { ...item, repeatCount: item.repeatCount + 1, receivedAt: now }
        return next
      }
    }
  }

  if (options.mergeGift && event.kind === 'gift' && event.giftName) {
    const scanStart = Math.max(0, list.length - 12)
    for (let i = list.length - 1; i >= scanStart; i -= 1) {
      const item = list[i]
      if (
        item &&
        item.event.kind === 'gift' &&
        item.event.uid === event.uid &&
        item.event.giftName === event.giftName &&
        now - item.receivedAt < 8_000
      ) {
        const next = list.slice()
        next[i] = {
          ...item,
          repeatCount: item.repeatCount + 1,
          mergedNum: item.mergedNum + (event.num ?? 1),
          mergedPrice: item.mergedPrice + (event.price ?? 0),
          receivedAt: now,
        }
        return next
      }
    }
  }

  const nextItem: RenderedDanmakuMessage = {
    id: event.id,
    event,
    repeatCount: 1,
    mergedNum: event.num ?? 1,
    mergedPrice: event.price ?? 0,
    authorPronunciation: options.authorPronunciation,
    receivedAt: now,
  }

  const combined = [...list, nextItem]
  return combined.length > options.maxMessages ? combined.slice(combined.length - options.maxMessages) : combined
}

/**
 * rAF 节流平滑入队缓冲：高频弹幕涌入时按帧合并刷新，避免每条消息触发一次 React 提交。
 */
export class SmoothMessageQueue<T> {
  private buffer: T[] = []
  private rafId: number | null = null
  private readonly onFlush: (batch: T[]) => void
  private readonly maxPerFrame: number

  constructor(onFlush: (batch: T[]) => void, maxPerFrame = 24) {
    this.onFlush = onFlush
    this.maxPerFrame = maxPerFrame
  }

  push(item: T): void {
    this.buffer.push(item)
    if (this.rafId === null) {
      this.schedule()
    }
  }

  flushNow(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    if (this.buffer.length === 0) return
    const batch = this.buffer
    this.buffer = []
    this.onFlush(batch)
  }

  dispose(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    this.buffer = []
  }

  private schedule(): void {
    if (typeof requestAnimationFrame !== 'function') {
      this.flushNow()
      return
    }
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null
      if (this.buffer.length === 0) return
      const batch = this.buffer.splice(0, this.maxPerFrame)
      this.onFlush(batch)
      if (this.buffer.length > 0) {
        this.schedule()
      }
    })
  }
}

export type PronunciationDictName = 'pinyin' | 'kana'

const dictCache = new Map<PronunciationDictName, Promise<Map<string, string>>>()

function parsePronunciationText(raw: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const line of raw.split(/\r?\n/)) {
    if (line.length < 2) continue
    const ch = line[0]
    if (!ch) continue
    const reading = line.slice(1).replace(/\d+$/, '').trim()
    if (reading && !map.has(ch)) {
      map.set(ch, reading)
    }
  }
  return map
}

/**
 * 懒加载静态外置注音词典（`/data/pronunciation/{kana,pinyin}.txt`），避免将 2 万行词表打入 JS bundle。
 */
export async function loadPronunciationDict(
  name: PronunciationDictName,
  basePath = '/data/pronunciation',
): Promise<Map<string, string>> {
  let pending = dictCache.get(name)
  if (!pending) {
    pending = fetch(`${basePath}/${name}.txt`)
      .then((res) => {
        if (!res.ok) throw new Error(`Pronunciation dict HTTP ${res.status}`)
        return res.text()
      })
      .then(parsePronunciationText)
      .catch((error) => {
        dictCache.delete(name)
        throw error
      })
    dictCache.set(name, pending)
  }
  return pending
}

export function convertToPronunciation(text: string, dict: ReadonlyMap<string, string>): string {
  const parts: string[] = []
  for (const ch of text) {
    const reading = dict.get(ch)
    if (reading) parts.push(reading)
  }
  return parts.join(' ')
}
