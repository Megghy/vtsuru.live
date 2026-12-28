export type TypewriterSkin = 'cream-journal' | 'retro-duotone' | 'midnight-gold' | 'mint-grid'

export interface TypewriterCommentTier {
  id: string
  label: string
  minYuan: number
  keyword: string
  stampText: string
  stampColor: string
  stickerUrl: string
  comments: string[]
}

export interface TypewriterTsunderePhrase {
  id: string
  slip: string
  correction: string
}

export interface TypewriterEntry {
  id: string
  user: string
  avatar?: string
  itemName: string
  count: number
  price: number
  guardLevel?: number
  comment: string
  stampText: string
  stampColor: string
  stickerUrl?: string
  tsundereSlip?: string
  tsundereCorrection?: string
  isSsr: boolean
  psLines: string[]
  timestamp: number
}

export interface GiftTypewriterState {
  skin: TypewriterSkin
  lightBackdrop: boolean
  fontFamily: string
  typeSpeedMs: number
  playSound: boolean
  soundVolume: number
  enableGift: boolean
  enableSc: boolean
  enableGuard: boolean
  minYuan: number
  ignoreFreeGift: boolean
  // Gamified mechanics
  enableTsundere: boolean
  tsundereChance: number
  tsunderePhrases: TypewriterTsunderePhrase[]
  enableComboPs: boolean
  comboWindowSec: number
  comboTemplate: string
  enableSsr: boolean
  ssrChance: number
  ssrGuaranteeYuan: number
  ssrStampText: string
  // Tiers
  tiers: TypewriterCommentTier[]
  // Lightweight cloud tail (capped at 16)
  recentEntries: TypewriterEntry[]
}

export type GiftTypewriterAction =
  | { type: 'TYPE_ENTRY'; entry: TypewriterEntry }
  | { type: 'CLEAR_PAPER' }

export const MAX_CLOUD_TYPEWRITER_ENTRIES = 16

export const TYPEWRITER_SKIN_OPTIONS: { value: TypewriterSkin; label: string; desc: string }[] = [
  { value: 'cream-journal', label: '奶油棉纸', desc: '奶油手账机身 · 温润棉纸' },
  { value: 'retro-duotone', label: '复古双色', desc: '松青与象牙 · 经典机械键' },
  { value: 'midnight-gold', label: '深夜黑金', desc: '哑光黑金剧场 · 金属滚筒' },
  { value: 'mint-grid', label: '薄荷方格', desc: '清爽薄荷机身 · 细线方格纸' },
]

export const DEFAULT_GIFT_TYPEWRITER_STATE: GiftTypewriterState = {
  skin: 'cream-journal',
  lightBackdrop: false,
  fontFamily: '',
  typeSpeedMs: 52,
  playSound: true,
  soundVolume: 40,
  enableGift: true,
  enableSc: true,
  enableGuard: true,
  minYuan: 1,
  ignoreFreeGift: true,
  enableTsundere: true,
  tsundereChance: 28,
  tsunderePhrases: [
    { id: 'ts-1', slip: '才、才不是特别开心呢', correction: '其实超级开心，谢谢你的心意！' },
    { id: 'ts-2', slip: '勉为其难收下吧', correction: '真的非常喜欢，好好珍藏了！' },
    { id: 'ts-3', slip: '你可别太宠我了', correction: '有你一直陪着真是太好了。' },
  ],
  enableComboPs: true,
  comboWindowSec: 60,
  comboTemplate: 'PS. 又收到 {item} ×{count}！谢谢你的连击投喂',
  enableSsr: true,
  ssrChance: 8,
  ssrGuaranteeYuan: 520,
  ssrStampText: 'SSR 典藏',
  tiers: [
    {
      id: 'tw-tier-1',
      label: '暖心投喂',
      minYuan: 1,
      keyword: '',
      stampText: '心意已签收',
      stampColor: '#dc2626',
      stickerUrl: '',
      comments: [
        '纸条收好啦，今天的快乐又多了一格。',
        '敲下这一行字的时候，嘴角忍不住扬起来了。',
        '谢谢你的小礼物，温暖准时送达。',
      ],
    },
    {
      id: 'tw-tier-2',
      label: '优等投喂',
      minYuan: 50,
      keyword: '',
      stampText: '优等投喂',
      stampColor: '#be123c',
      stickerUrl: '',
      comments: [
        '收到一份很有分量的投喂！已经郑重记入今日手账。',
        '这一份心意值得单独翻开新的一页认真致谢。',
        '超级心动！打字机都敲得格外有劲。',
      ],
    },
    {
      id: 'tw-tier-3',
      label: '尊贵大航海',
      minYuan: 138,
      keyword: '舰长',
      stampText: '尊贵大航海',
      stampColor: '#b45309',
      stickerUrl: '',
      comments: [
        '鸣笛起航！感谢登船成为我们的同行伙伴。',
        '航海日志已更新，愿接下来每一程都顺利愉快。',
      ],
    },
  ],
  recentEntries: [],
}

export function matchTypewriterTier(
  state: GiftTypewriterState,
  itemName: string,
  price: number,
): TypewriterCommentTier {
  const tiers = state.tiers ?? []
  const normalizedName = (itemName || '').toLowerCase()
  const keywordMatch = tiers.find(
    (t) => t.keyword.trim() && normalizedName.includes(t.keyword.trim().toLowerCase()),
  )
  if (keywordMatch) return keywordMatch

  let best: TypewriterCommentTier | null = null
  for (const tier of tiers) {
    if (price >= (tier.minYuan ?? 0)) {
      if (!best || tier.minYuan >= best.minYuan) best = tier
    }
  }
  return (
    best ??
    tiers[0] ?? {
      id: 'fallback',
      label: '默认',
      minYuan: 0,
      keyword: '',
      stampText: '已签收',
      stampColor: '#dc2626',
      stickerUrl: '',
      comments: ['感谢你的陪伴与投喂！'],
    }
  )
}

export function pickRandomItem<T>(list: T[] | undefined, fallback: T): T {
  if (!list?.length) return fallback
  return list[Math.floor(Math.random() * list.length)] ?? fallback
}

export function buildTypewriterEntry(
  state: GiftTypewriterState,
  params: {
    id: string
    user: string
    avatar?: string
    itemName: string
    count: number
    price: number
    guardLevel?: number
    message?: string
    forceTsundere?: boolean
    forceSsr?: boolean
  },
): TypewriterEntry {
  const tier = matchTypewriterTier(state, params.itemName, params.price)
  const isSsr =
    Boolean(params.forceSsr) ||
    (state.enableSsr &&
      (params.guardLevel === 1 ||
        params.price >= (state.ssrGuaranteeYuan || 520) ||
        Math.random() * 100 < (state.ssrChance ?? 0)))

  const shouldTsundere =
    Boolean(params.forceTsundere) ||
    (state.enableTsundere &&
      (state.tsunderePhrases?.length ?? 0) > 0 &&
      Math.random() * 100 < (state.tsundereChance ?? 0))

  const phrase = shouldTsundere ? pickRandomItem(state.tsunderePhrases, state.tsunderePhrases[0]) : undefined
  const comment =
    params.message?.trim() ||
    pickRandomItem(tier.comments, '感谢你的支持与心意！')

  return {
    id: params.id,
    user: params.user || '神秘观众',
    avatar: params.avatar && /^https?:\/\/|^\//i.test(params.avatar) ? params.avatar : undefined,
    itemName: params.itemName || '礼物',
    count: Math.max(1, params.count || 1),
    price: Number(params.price || 0),
    guardLevel: params.guardLevel,
    comment,
    stampText: isSsr ? state.ssrStampText || 'SSR 典藏' : tier.stampText || '已签收',
    stampColor: isSsr ? '#b45309' : tier.stampColor || '#dc2626',
    stickerUrl: tier.stickerUrl && /^https?:\/\/|^\//i.test(tier.stickerUrl) ? tier.stickerUrl : undefined,
    tsundereSlip: phrase?.slip,
    tsundereCorrection: phrase?.correction,
    isSsr,
    psLines: [],
    timestamp: Date.now(),
  }
}

export function renderComboPsLine(template: string, itemName: string, count: number): string {
  return (template || 'PS. 又收到 {item} ×{count}！')
    .replaceAll('{item}', itemName || '礼物')
    .replaceAll('{count}', String(Math.max(1, count || 1)))
}

export function trimCloudTypewriterEntries(items: TypewriterEntry[]): TypewriterEntry[] {
  return items.slice(-MAX_CLOUD_TYPEWRITER_ENTRIES).map((item) => ({
    ...item,
    psLines: (item.psLines ?? []).slice(-6),
    comment: item.comment.slice(0, 140),
  }))
}
