export type DanmujiPreset = 'classic' | 'bubble' | 'minimal'
export type DanmujiAnimation = 'slide' | 'fade' | 'none'
export type DanmujiShadow = 'none' | 'soft' | 'strong'
export type PronunciationMode = '' | 'pinyin' | 'kana'

interface DanmujiStyleConfig {
  preset: DanmujiPreset
  opacity: number
  fontSize: number
  fontFamily: string
  textColor: string
  nameColor: string
  bubbleColor: string
  bubbleOpacity: number
  borderWidth: number
  borderColor: string
  borderRadius: number
  shadow: DanmujiShadow
  textOutline: boolean
  animation: DanmujiAnimation
  reverse: boolean
  autoHide: number
  pinned: boolean
  pinnedMinPrice: number
  customCss: string
}

interface DanmujiEmoticonRule {
  keyword: string
  url: string
}

export interface DanmujiFullConfig {
  style: DanmujiStyleConfig
  minGiftPrice: number
  showAvatar: boolean
  showGuard: boolean
  showMedal: boolean
  showEmoji: boolean
  showTime: boolean
  showDanmaku: boolean
  showGift: boolean
  showGiftName: boolean
  showSc: boolean
  showGuardEvent: boolean
  showEnter: boolean
  mergeSimilarDanmaku: boolean
  mergeGift: boolean
  maxNumber: number
  blockLevel: number
  blockMedalLevel: number
  blockKeywords: string
  blockUsers: string
  giftUsernamePronunciation: PronunciationMode
  emoticons: DanmujiEmoticonRule[]
}

export const DEFAULT_DANMUJI_FULL_CONFIG: DanmujiFullConfig = {
  style: {
    preset: 'classic',
    opacity: 0.96,
    fontSize: 16,
    fontFamily: '',
    textColor: '#F8FAFC',
    nameColor: '#CBD5E1',
    bubbleColor: '#0F172A',
    bubbleOpacity: 72,
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    shadow: 'soft',
    textOutline: false,
    animation: 'slide',
    reverse: false,
    autoHide: 0,
    pinned: true,
    pinnedMinPrice: 30,
    customCss: '',
  },
  minGiftPrice: 0.1,
  showAvatar: true,
  showGuard: true,
  showMedal: true,
  showEmoji: true,
  showTime: false,
  showDanmaku: true,
  showGift: true,
  showGiftName: true,
  showSc: true,
  showGuardEvent: true,
  showEnter: false,
  mergeSimilarDanmaku: true,
  mergeGift: true,
  maxNumber: 60,
  blockLevel: 0,
  blockMedalLevel: 0,
  blockKeywords: '',
  blockUsers: '',
  giftUsernamePronunciation: '',
  emoticons: [],
}

function normalizeListText(value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
      .join('\n')
  }
  return typeof value === 'string' ? value : ''
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function normalizeHex(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback
  const trimmed = val.trim()
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toUpperCase()
  if (/^[0-9a-f]{6}$/i.test(trimmed)) return `#${trimmed.toUpperCase()}`
  return fallback
}

export function normalizeDanmujiFullConfig(raw: unknown): DanmujiFullConfig {
  const base = DEFAULT_DANMUJI_FULL_CONFIG
  if (!raw || typeof raw !== 'object') {
    return { ...base, style: { ...base.style }, emoticons: [] }
  }
  const rec = raw as Record<string, unknown>
  const rawStyle =
    rec.style && typeof rec.style === 'object' ? (rec.style as Record<string, unknown>) : rec

  const presetRaw = rawStyle.preset ?? rec.preset ?? rec.style
  const preset: DanmujiPreset =
    presetRaw === 'bubble' || presetRaw === 'minimal' || presetRaw === 'classic'
      ? presetRaw
      : base.style.preset

  const animRaw = rawStyle.animation
  const animation: DanmujiAnimation =
    animRaw === 'fade' || animRaw === 'none' || animRaw === 'slide' ? animRaw : base.style.animation

  const shadowRaw = rawStyle.shadow
  const shadow: DanmujiShadow =
    shadowRaw === 'none' || shadowRaw === 'strong' || shadowRaw === 'soft'
      ? shadowRaw
      : base.style.shadow

  const pronRaw = rec.giftUsernamePronunciation
  const pron: PronunciationMode = pronRaw === 'pinyin' || pronRaw === 'kana' ? pronRaw : ''

  const emoticons = Array.isArray(rec.emoticons)
    ? rec.emoticons
        .filter(
          (item): item is DanmujiEmoticonRule =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as DanmujiEmoticonRule).keyword === 'string' &&
            (item as DanmujiEmoticonRule).keyword.trim() !== '' &&
            typeof (item as DanmujiEmoticonRule).url === 'string' &&
            (item as DanmujiEmoticonRule).url.trim() !== '',
        )
        .map((item) => ({ keyword: item.keyword.trim(), url: item.url.trim() }))
    : []

  return {
    style: {
      preset,
      opacity: clampNum(rawStyle.opacity ?? rec.opacity, 0.1, 1, base.style.opacity),
      fontSize: clampNum(rawStyle.fontSize ?? rec.fontSize, 10, 72, base.style.fontSize),
      fontFamily:
        typeof (rawStyle.fontFamily ?? rec.fontFamily) === 'string'
          ? String(rawStyle.fontFamily ?? rec.fontFamily)
              .trim()
              .slice(0, 120)
          : base.style.fontFamily,
      textColor: normalizeHex(rawStyle.textColor, base.style.textColor),
      nameColor: normalizeHex(rawStyle.nameColor, base.style.nameColor),
      bubbleColor: normalizeHex(rawStyle.bubbleColor, base.style.bubbleColor),
      bubbleOpacity: clampNum(rawStyle.bubbleOpacity, 0, 100, base.style.bubbleOpacity),
      borderWidth: clampNum(rawStyle.borderWidth, 0, 8, base.style.borderWidth),
      borderColor: normalizeHex(rawStyle.borderColor, base.style.borderColor),
      borderRadius: clampNum(rawStyle.borderRadius, 0, 32, base.style.borderRadius),
      shadow,
      textOutline:
        typeof rawStyle.textOutline === 'boolean' ? rawStyle.textOutline : base.style.textOutline,
      animation,
      reverse: typeof rawStyle.reverse === 'boolean' ? rawStyle.reverse : base.style.reverse,
      autoHide: clampNum(rawStyle.autoHide, 0, 3600, base.style.autoHide),
      pinned: typeof rawStyle.pinned === 'boolean' ? rawStyle.pinned : base.style.pinned,
      pinnedMinPrice: clampNum(rawStyle.pinnedMinPrice, 0, 100000, base.style.pinnedMinPrice),
      customCss: typeof rawStyle.customCss === 'string' ? rawStyle.customCss : base.style.customCss,
    },
    minGiftPrice: clampNum(rec.minGiftPrice, 0, 100000, base.minGiftPrice),
    showAvatar: typeof rec.showAvatar === 'boolean' ? rec.showAvatar : base.showAvatar,
    showGuard: typeof rec.showGuard === 'boolean' ? rec.showGuard : base.showGuard,
    showMedal: typeof rec.showMedal === 'boolean' ? rec.showMedal : base.showMedal,
    showEmoji: typeof rec.showEmoji === 'boolean' ? rec.showEmoji : base.showEmoji,
    showTime: typeof rec.showTime === 'boolean' ? rec.showTime : base.showTime,
    showDanmaku: typeof rec.showDanmaku === 'boolean' ? rec.showDanmaku : base.showDanmaku,
    showGift: typeof rec.showGift === 'boolean' ? rec.showGift : base.showGift,
    showGiftName: typeof rec.showGiftName === 'boolean' ? rec.showGiftName : base.showGiftName,
    showSc: typeof rec.showSc === 'boolean' ? rec.showSc : base.showSc,
    showGuardEvent:
      typeof rec.showGuardEvent === 'boolean' ? rec.showGuardEvent : base.showGuardEvent,
    showEnter: typeof rec.showEnter === 'boolean' ? rec.showEnter : base.showEnter,
    mergeSimilarDanmaku:
      typeof rec.mergeSimilarDanmaku === 'boolean'
        ? rec.mergeSimilarDanmaku
        : base.mergeSimilarDanmaku,
    mergeGift: typeof rec.mergeGift === 'boolean' ? rec.mergeGift : base.mergeGift,
    maxNumber: clampNum(rec.maxNumber ?? rec.maxMessages, 10, 300, base.maxNumber),
    blockLevel: clampNum(rec.blockLevel, 0, 60, base.blockLevel),
    blockMedalLevel: clampNum(rec.blockMedalLevel, 0, 40, base.blockMedalLevel),
    blockKeywords: normalizeListText(rec.blockKeywords),
    blockUsers: normalizeListText(rec.blockUsers),
    giftUsernamePronunciation: pron,
    emoticons,
  }
}

export type PreviewDanmakuKind = 'danmaku' | 'gift' | 'sc' | 'guard' | 'enter'

export interface PreviewDanmakuEvent {
  id: string
  kind: PreviewDanmakuKind
  uname: string
  guardLevel: 0 | 1 | 2 | 3
  medalName?: string
  medalLevel?: number
  isAdmin?: boolean
  msg: string
  giftName?: string
  price?: number
  num: number
  repeatCount: number
  time: string
}

export function hexToRgba(hex: string, opacityPct: number): string {
  const clean = hex.replace('#', '').trim()
  if (!/^[\da-f]{6}$/i.test(clean)) return 'rgb(15 23 42 / 72%)'
  const r = Number.parseInt(clean.slice(0, 2), 16)
  const g = Number.parseInt(clean.slice(2, 4), 16)
  const b = Number.parseInt(clean.slice(4, 6), 16)
  const a = Math.max(0, Math.min(100, opacityPct))
  return `rgb(${r} ${g} ${b} / ${a}%)`
}
