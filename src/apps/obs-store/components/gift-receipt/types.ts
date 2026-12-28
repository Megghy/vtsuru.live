export type ReceiptSkin = 'warm-paper' | 'concert-ticket' | 'prism-strip'

export type ReceiptPalette = 'amber' | 'rose' | 'azure' | 'sage'

export type ReceiptItemKind = 'gift' | 'sc' | 'guard'

export type ReceiptSpecialTier = 'none' | 'special' | 'supreme'

export interface ReceiptStickerTier {
  id: string
  label: string
  minYuan: number
  imageUrl: string
}

export interface ReceiptItem {
  id: string
  serial: string
  kind: ReceiptItemKind
  user: string
  avatar?: string
  itemName: string
  count: number
  price: number
  guardLevel?: number
  message?: string
  stickerUrl?: string
  specialTier: ReceiptSpecialTier
  timestamp: number
}

export interface GiftReceiptState {
  skin: ReceiptSkin
  palette: ReceiptPalette
  lightBackdrop: boolean
  fontFamily: string
  autoHideIdleSec: number
  printSpeedMs: number
  maxVisible: number
  showAvatar: boolean
  showBarcode: boolean
  showTimestamp: boolean
  playSound: boolean
  soundVolume: number
  // Trigger rules
  enableGift: boolean
  enableSc: boolean
  enableGuard: boolean
  minYuan: number
  ignoreFreeGift: boolean
  specialMinYuan: number
  // Custom copy
  storeName: string
  welcomeText: string
  totalLabel: string
  thankMessage: string
  footerNote: string
  serialPrefix: string
  // Tiered stickers
  stickerTiers: ReceiptStickerTier[]
  // Cloud-synced lightweight tail (capped at 30 items to stay well under 64 KB)
  recentItems: ReceiptItem[]
}

export type GiftReceiptAction =
  | { type: 'PRINT_RECEIPT'; item: ReceiptItem }
  | { type: 'CLEAR_RECEIPTS' }
  | { type: 'REPLACE_RECEIPTS'; items: ReceiptItem[] }
  | { type: 'SHOW_RECEIPT' }

export const MAX_CLOUD_RECEIPT_ITEMS = 30
export const MAX_CLOUD_RECEIPT_BYTES = 48_000

const VALID_RECEIPT_KINDS = new Set<ReceiptItemKind>(['gift', 'sc', 'guard'])
const VALID_RECEIPT_TIERS = new Set<ReceiptSpecialTier>(['none', 'special', 'supreme'])
const textEncoder = new TextEncoder()

function isSafeMediaUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 2048) return undefined
  return /^https?:\/\/|^\//i.test(trimmed) ? trimmed : undefined
}

export function sanitizeReceiptItem(raw: unknown): ReceiptItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const src = raw as Record<string, unknown>
  if (typeof src.id !== 'string' || typeof src.user !== 'string') return null
  const id = src.id.trim().slice(0, 128)
  const user = src.user.trim().slice(0, 64)
  if (!id || !user) return null

  const kindRaw = typeof src.kind === 'string' ? (src.kind as ReceiptItemKind) : 'gift'
  const kind: ReceiptItemKind = VALID_RECEIPT_KINDS.has(kindRaw) ? kindRaw : 'gift'

  const tierRaw = typeof src.specialTier === 'string' ? (src.specialTier as ReceiptSpecialTier) : 'none'
  const specialTier: ReceiptSpecialTier = VALID_RECEIPT_TIERS.has(tierRaw) ? tierRaw : 'none'

  const count = Number.isFinite(Number(src.count)) ? Math.max(1, Math.min(99_999, Math.trunc(Number(src.count)))) : 1
  const price = Number.isFinite(Number(src.price)) ? Math.max(0, Number(src.price)) : 0
  const timestamp =
    Number.isFinite(Number(src.timestamp)) && Number(src.timestamp) > 0 ? Math.trunc(Number(src.timestamp)) : Date.now()

  const item: ReceiptItem = {
    id,
    serial: typeof src.serial === 'string' && src.serial.trim() ? src.serial.trim().slice(0, 48) : 'VT-0000',
    kind,
    user,
    itemName: typeof src.itemName === 'string' && src.itemName.trim() ? src.itemName.trim().slice(0, 80) : '礼物',
    count,
    price,
    specialTier,
    timestamp,
  }

  const avatar = isSafeMediaUrl(src.avatar)
  if (avatar) item.avatar = avatar

  const stickerUrl = isSafeMediaUrl(src.stickerUrl)
  if (stickerUrl) item.stickerUrl = stickerUrl

  if (typeof src.message === 'string' && src.message.trim()) {
    item.message = src.message.trim().slice(0, 140)
  }

  const gl = Number(src.guardLevel)
  if (gl === 1 || gl === 2 || gl === 3) {
    item.guardLevel = gl
  }

  return item
}

export function toPlainReceiptItem(item: ReceiptItem): ReceiptItem {
  return (
    sanitizeReceiptItem(item) ?? {
      id: String(item.id).slice(0, 128),
      serial: String(item.serial || 'VT-0000').slice(0, 48),
      kind: VALID_RECEIPT_KINDS.has(item.kind) ? item.kind : 'gift',
      user: String(item.user || '神秘观众').slice(0, 64),
      itemName: String(item.itemName || '礼物').slice(0, 80),
      count: Math.max(1, Math.trunc(Number(item.count) || 1)),
      price: Math.max(0, Number(item.price) || 0),
      specialTier: VALID_RECEIPT_TIERS.has(item.specialTier) ? item.specialTier : 'none',
      timestamp: Number.isFinite(item.timestamp) && item.timestamp > 0 ? Math.trunc(item.timestamp) : Date.now(),
    }
  )
}

export const RECEIPT_SKIN_OPTIONS: { value: ReceiptSkin; label: string; desc: string }[] = [
  { value: 'warm-paper', label: '经典暖纸', desc: '热敏收银小票 · 锯齿纸口与条形码' },
  { value: 'concert-ticket', label: '晴昼诗帧', desc: '演唱会票根 · 半圆切口与诗意页脚' },
  { value: 'prism-strip', label: '深岚虹彩', desc: '虹彩棱镜长笺 · 纤细明朝分镜边框' },
]

export const RECEIPT_PALETTE_OPTIONS: { value: ReceiptPalette; label: string; accent: string; secondary: string }[] = [
  { value: 'amber', label: '琥珀暖金', accent: '#b45309', secondary: '#f59e0b' },
  { value: 'rose', label: '绯樱茶玫', accent: '#be123c', secondary: '#fb7185' },
  { value: 'azure', label: '岚海青雾', accent: '#0369a1', secondary: '#38bdf8' },
  { value: 'sage', label: '青苔墨竹', accent: '#15803d', secondary: '#34d399' },
]

export const DEFAULT_GIFT_RECEIPT_STATE: GiftReceiptState = {
  skin: 'warm-paper',
  palette: 'amber',
  lightBackdrop: false,
  fontFamily: '',
  autoHideIdleSec: 0,
  printSpeedMs: 900,
  maxVisible: 5,
  showAvatar: true,
  showBarcode: true,
  showTimestamp: true,
  playSound: true,
  soundVolume: 35,
  enableGift: true,
  enableSc: true,
  enableGuard: true,
  minYuan: 1,
  ignoreFreeGift: true,
  specialMinYuan: 100,
  storeName: 'VTsuru 心意便利店',
  welcomeText: '感谢光临直播间 · 每一份心意已妥善打印留存',
  totalLabel: '本单合计',
  thankMessage: '谢谢你的陪伴与支持，祝今日顺心。',
  footerNote: '凭此小票可在记忆里兑换一场愉快的直播',
  serialPrefix: 'VT',
  stickerTiers: [
    { id: 'tier-1', label: '小份心意', minYuan: 10, imageUrl: '' },
    { id: 'tier-2', label: '豪华投喂', minYuan: 100, imageUrl: '' },
  ],
  recentItems: [],
}

export function getReceiptPaletteTokens(palette: ReceiptPalette) {
  return RECEIPT_PALETTE_OPTIONS.find((p) => p.value === palette) ?? RECEIPT_PALETTE_OPTIONS[0]
}

export function resolveReceiptSpecialTier(
  state: Pick<GiftReceiptState, 'specialMinYuan'>,
  kind: ReceiptItemKind,
  price: number,
  guardLevel?: number,
): ReceiptSpecialTier {
  if (guardLevel === 1) return 'supreme'
  if (guardLevel === 2) return 'special'
  if (kind === 'guard' && price >= (state.specialMinYuan ?? 100)) return 'special'
  if (price >= Math.max(1, state.specialMinYuan ?? 100)) return 'special'
  return 'none'
}

export function resolveReceiptStickerUrl(
  tiers: ReceiptStickerTier[] | undefined,
  price: number,
): string {
  if (!tiers?.length) return ''
  let matched: ReceiptStickerTier | null = null
  for (const tier of tiers) {
    const url = tier.imageUrl?.trim()
    if (!url || !/^https?:\/\/|^\//i.test(url)) continue
    if (price >= (tier.minYuan ?? 0)) {
      if (!matched || tier.minYuan >= matched.minYuan) {
        matched = tier
      }
    }
  }
  return matched?.imageUrl?.trim() || ''
}

export function formatReceiptSerial(prefix: string, seq: number): string {
  const cleanPrefix = (prefix || 'VT').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 8) || 'VT'
  const datePart = new Date()
  const mm = String(datePart.getMonth() + 1).padStart(2, '0')
  const dd = String(datePart.getDate()).padStart(2, '0')
  return `${cleanPrefix}-${mm}${dd}-${String(Math.max(1, seq)).padStart(4, '0')}`
}

export function formatReceiptTime(ts: number): string {
  const d = new Date(ts)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

export function formatReceiptPrice(price: number): string {
  if (!Number.isFinite(price) || price <= 0) return '0.00'
  return price.toFixed(price % 1 === 0 ? 0 : 2)
}

/** Deterministic vector barcode bars derived from receipt serial number */
export function buildBarcodePattern(seed: string): { x: number; w: number }[] {
  let hash = 2166136261
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  const bars: { x: number; w: number }[] = []
  let x = 0
  for (let i = 0; i < 42; i++) {
    hash ^= (hash << 13) | 0
    hash ^= hash >>> 17
    hash ^= (hash << 5) | 0
    const bits = Math.abs(hash) % 7
    const w = bits === 0 || bits === 3 ? 2.5 : bits === 1 ? 1.5 : 1
    if (i === 0 || i === 1 || i === 40 || i === 41) {
      bars.push({ x, w: 2 })
      x += 3.5
    } else if (bits < 5) {
      bars.push({ x, w })
      x += w + (bits % 2 === 0 ? 2 : 1.2)
    } else {
      x += 2.2
    }
  }
  return bars
}

export function createSampleReceiptItem(
  state: GiftReceiptState,
  preset: 'normal' | 'sc' | 'zongdu',
  seq: number,
): ReceiptItem {
  const now = Date.now()
  if (preset === 'zongdu') {
    const price = 19998
    return {
      id: `sim-receipt-${now}-${seq}`,
      serial: formatReceiptSerial(state.serialPrefix, seq),
      kind: 'guard',
      user: '星海领航员',
      itemName: '总督（30天）',
      count: 1,
      price,
      guardLevel: 1,
      message: '愿你一直唱喜欢听的歌，航行平安！',
      stickerUrl: resolveReceiptStickerUrl(state.stickerTiers, price),
      specialTier: 'supreme',
      timestamp: now,
    }
  }
  if (preset === 'sc') {
    const price = Math.max(100, state.specialMinYuan || 100)
    return {
      id: `sim-receipt-${now}-${seq}`,
      serial: formatReceiptSerial(state.serialPrefix, seq),
      kind: 'sc',
      user: '林间慢递',
      itemName: '醒目留言 SC',
      count: 1,
      price,
      message: '今天的状态特别好，辛苦啦！记得多喝温水。',
      stickerUrl: resolveReceiptStickerUrl(state.stickerTiers, price),
      specialTier: resolveReceiptSpecialTier(state, 'sc', price),
      timestamp: now,
    }
  }
  const price = Math.max(10, state.minYuan || 10)
  return {
    id: `sim-receipt-${now}-${seq}`,
    serial: formatReceiptSerial(state.serialPrefix, seq),
    kind: 'gift',
    user: '薄荷茶客',
    itemName: '星光花束',
    count: 3,
    price,
    stickerUrl: resolveReceiptStickerUrl(state.stickerTiers, price),
    specialTier: resolveReceiptSpecialTier(state, 'gift', price),
    timestamp: now,
  }
}

export function trimCloudReceiptItems(items: ReceiptItem[], maxBytes = MAX_CLOUD_RECEIPT_BYTES): ReceiptItem[] {
  const sanitized = items
    .slice(-MAX_CLOUD_RECEIPT_ITEMS)
    .map((item) => sanitizeReceiptItem(item))
    .filter((item): item is ReceiptItem => item !== null)

  while (sanitized.length > 0 && textEncoder.encode(JSON.stringify(sanitized)).length > maxBytes) {
    sanitized.shift()
  }
  return sanitized
}
