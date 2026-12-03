import { numVal, strVal } from '@vtsuru/obs-controls/panel-utils'
import { isSafeHttpUrl } from '@vtsuru/shared'

const splitList = (value: string) =>
  value
    .split(/[,，\n]/)
    .map((item) => item.trim())
    .filter(Boolean)

interface HypeEvent {
  kind: string
  message?: string
  item?: string
  emojiUrl?: string
  priceYuan?: number
}

export function hypeEventAction(state: Record<string, unknown>, event: HypeEvent) {
  const danmakuGain = numVal(state, 'danmakuGain', 4)
  const giftGain = numVal(state, 'giftGain', 18)
  const price = event.priceYuan ?? 0
  switch (event.kind) {
    case 'danmaku': {
      const text = event.message?.toLowerCase() ?? ''
      const hotWord = splitList(strVal(state, 'hotWords', '草,666,哈哈哈,打call,牛')).find((word) =>
        text.includes(word.toLowerCase()),
      )
      const particle =
        event.emojiUrl && isSafeHttpUrl(event.emojiUrl)
          ? { kind: 'image', content: event.emojiUrl }
          : hotWord
            ? { kind: 'text', content: hotWord }
            : undefined
      return {
        type: 'HYPE_ADD',
        delta: hotWord ? danmakuGain * 2 : danmakuGain,
        isHot: Boolean(hotWord),
        particles: particle ? [particle] : [],
      }
    }
    case 'gift':
    case 'guard':
    case 'sc': {
      const isSc = event.kind === 'sc'
      return {
        type: 'HYPE_ADD',
        delta: Math.min(
          isSc ? 60 : 48,
          Math.max(isSc ? giftGain * 1.5 : giftGain, Math.round(price * (isSc ? 1.2 : 1.4))),
        ),
        isHot: true,
        particles: [
          {
            kind: 'text',
            content: isSc ? `SC ¥${price}` : event.item || '大航海',
            color: '#fbbf24',
          },
        ],
      }
    }
    case 'like':
      return { type: 'HYPE_ADD', delta: Math.max(1, danmakuGain * 0.6) }
    default:
      return null
  }
}

export function hypeSampleParticles(state: Record<string, unknown>, count: number) {
  const urls = splitList(strVal(state, 'customEmoteUrls')).filter(isSafeHttpUrl)
  const words = splitList(strVal(state, 'hotWords', '666,打call'))
  const kind = urls.length ? 'image' : 'text'
  const contents = urls.length ? urls : words.length ? words : ['666']
  return Array.from({ length: count }, (_, index) => ({
    kind,
    content: contents[index % contents.length],
  }))
}
