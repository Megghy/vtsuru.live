export type FanJournalMode = 'streamer' | 'viewer'
export type FanJournalThemeMode = 'paper' | 'night'
export type FanJournalStatBasis = 'period' | 'total'
export type FanJournalRangePreset = '30d' | 'thisMonth' | 'lastMonth' | 'year' | 'custom'

export type FanJournalPaletteId =
  | 'rose-quartz'
  | 'ink-cyan'
  | 'sage-tea'
  | 'amber-letter'
  | 'lavender-dusk'
  | 'berry-stamp'
  | 'cobalt-night'

export interface FanJournalPalette {
  id: FanJournalPaletteId
  name: string
  primary: string
  secondary: string
  paperTint: string
  nightTint: string
}

export const FAN_JOURNAL_PALETTES: readonly FanJournalPalette[] = [
  {
    id: 'rose-quartz',
    name: '绯樱信笺',
    primary: '#c2596f',
    secondary: '#d9986b',
    paperTint: '#fcf6f5',
    nightTint: '#1a1520',
  },
  {
    id: 'ink-cyan',
    name: '青瓷手账',
    primary: '#23768a',
    secondary: '#c98a4b',
    paperTint: '#f4f9fa',
    nightTint: '#111c24',
  },
  {
    id: 'sage-tea',
    name: '若竹茶笺',
    primary: '#3f7662',
    secondary: '#c07f54',
    paperTint: '#f5f8f4',
    nightTint: '#121d1a',
  },
  {
    id: 'amber-letter',
    name: '麦浪票根',
    primary: '#a4642a',
    secondary: '#4a7685',
    paperTint: '#fbf7ef',
    nightTint: '#1c1814',
  },
  {
    id: 'lavender-dusk',
    name: '暮紫星屑',
    primary: '#6d54a3',
    secondary: '#d17891',
    paperTint: '#f7f5fb',
    nightTint: '#171426',
  },
  {
    id: 'berry-stamp',
    name: '莓果邮票',
    primary: '#9e3e5b',
    secondary: '#4f7a68',
    paperTint: '#fbf4f6',
    nightTint: '#1e141a',
  },
  {
    id: 'cobalt-night',
    name: '深海蓝晒',
    primary: '#2c5b9e',
    secondary: '#c9934c',
    paperTint: '#f3f6fb',
    nightTint: '#101829',
  },
] as const

export interface FanJournalSectionFlags {
  photos: boolean
  firstTicket: boolean
  stats: boolean
  calendar: boolean
  gifts: boolean
  quotes: boolean
  guards: boolean
  letter: boolean
}

export interface FanJournalSettings {
  themeMode: FanJournalThemeMode
  paletteId: FanJournalPaletteId
  useCustomColors: boolean
  customPrimary: string
  customSecondary: string
  statBasis: FanJournalStatBasis
  title: string
  subtitle: string
  customFirstSeenText: string
  hideVisitDays: boolean
  overrideVisitDays: string
  minMajorGiftYuan: number
  maxMajorGifts: 3 | 4 | 5
  includeGuard: boolean
  includeSc: boolean
  showGiftAmount: boolean
  showSmallGiftWall: boolean
  portraitZoom: number
  portraitOffsetX: number
  portraitOffsetY: number
  stickerScale: number
  sections: FanJournalSectionFlags
}

export interface FanJournalCustomQuote {
  id: string
  message: string
  timeLabel: string
}

export type LetterSkinId =
  | 'cream-cotton'
  | 'starry-navy'
  | 'sakura-blossom'
  | 'obsidian-gold'
  | 'mint-bookmark'
  | 'parchment-scroll'

export type WaxSealId =
  | 'crown'
  | 'rose'
  | 'star'
  | 'ribbon'
  | 'anchor'
  | 'moon'
  | 'note'
  | 'wing-heart'

export type AvatarFrameId = 'gold-circle' | 'polaroid' | 'wreath' | 'stamp' | 'diamond'

export type LetterAspectRatio = '9:16' | '3:4' | '16:9'

export type LetterIdentityBadge = 'governor' | 'admiral' | 'captain' | 'vip' | 'none'

export interface LetterSkinMeta {
  id: LetterSkinId
  name: string
  isDark: boolean
  bgStart: string
  bgEnd: string
  envelopeOuter: string
  envelopeInner: string
  envelopeFlap: string
  paper: string
  paperEdge: string
  ink: string
  mutedInk: string
  accent: string
  accentSecondary: string
  particleColor: string
}

export const LETTER_SKINS: readonly LetterSkinMeta[] = [
  {
    id: 'cream-cotton',
    name: '奶油棉纸',
    isDark: false,
    bgStart: '#f5ede2',
    bgEnd: '#e6d7c4',
    envelopeOuter: '#efe4d4',
    envelopeInner: '#dfd0bc',
    envelopeFlap: '#f7efe3',
    paper: '#fffdf8',
    paperEdge: '#d8c3a5',
    ink: '#352a20',
    mutedInk: '#7c6958',
    accent: '#b47b4a',
    accentSecondary: '#c45b68',
    particleColor: '#d9a76a',
  },
  {
    id: 'starry-navy',
    name: '深蓝星夜',
    isDark: true,
    bgStart: '#0d1528',
    bgEnd: '#1a2748',
    envelopeOuter: '#182442',
    envelopeInner: '#101a32',
    envelopeFlap: '#213157',
    paper: '#131d36',
    paperEdge: '#d8b46d',
    ink: '#f6efe0',
    mutedInk: '#a5b2cc',
    accent: '#e2bf77',
    accentSecondary: '#86b6e8',
    particleColor: '#f6dc9c',
  },
  {
    id: 'sakura-blossom',
    name: '绯樱花笺',
    isDark: false,
    bgStart: '#fbecef',
    bgEnd: '#f1d3dc',
    envelopeOuter: '#f5d9e0',
    envelopeInner: '#e7bcc7',
    envelopeFlap: '#fdecef',
    paper: '#fffafb',
    paperEdge: '#e0a9b7',
    ink: '#40242c',
    mutedInk: '#8d6470',
    accent: '#c75a78',
    accentSecondary: '#dfb07c',
    particleColor: '#f09cb3',
  },
  {
    id: 'obsidian-gold',
    name: '暗金黑卡',
    isDark: true,
    bgStart: '#121110',
    bgEnd: '#25211c',
    envelopeOuter: '#1e1b17',
    envelopeInner: '#14120f',
    envelopeFlap: '#28241e',
    paper: '#191714',
    paperEdge: '#c8a45c',
    ink: '#f5ead3',
    mutedInk: '#a89a81',
    accent: '#d6b164',
    accentSecondary: '#9f7b3b',
    particleColor: '#ebd08a',
  },
  {
    id: 'mint-bookmark',
    name: '薄荷书签',
    isDark: false,
    bgStart: '#eaf4f0',
    bgEnd: '#cfe3da',
    envelopeOuter: '#d5e8df',
    envelopeInner: '#b9d4c7',
    envelopeFlap: '#e7f4ee',
    paper: '#fbfffd',
    paperEdge: '#97bfb0',
    ink: '#1f362e',
    mutedInk: '#567a6e',
    accent: '#2f7f6a',
    accentSecondary: '#c79759',
    particleColor: '#7bc4ad',
  },
  {
    id: 'parchment-scroll',
    name: '羊皮古笺',
    isDark: false,
    bgStart: '#e8d7b9',
    bgEnd: '#cfb68d',
    envelopeOuter: '#d7be95',
    envelopeInner: '#bfa174',
    envelopeFlap: '#e4cea7',
    paper: '#f5e8cf',
    paperEdge: '#b08f5c',
    ink: '#382718',
    mutedInk: '#6f553b',
    accent: '#8d3a34',
    accentSecondary: '#a67d3d',
    particleColor: '#d4ab66',
  },
] as const

export interface WaxSealMeta {
  id: WaxSealId
  name: string
  defaultColor: string
}

export const WAX_SEALS: readonly WaxSealMeta[] = [
  { id: 'crown', name: '王冠', defaultColor: '#a6323c' },
  { id: 'rose', name: '玫瑰', defaultColor: '#9e2f4b' },
  { id: 'star', name: '星芒', defaultColor: '#b57b2a' },
  { id: 'ribbon', name: '蝴蝶结', defaultColor: '#b34663' },
  { id: 'anchor', name: '船锚', defaultColor: '#2d537a' },
  { id: 'moon', name: '月牙', defaultColor: '#56437d' },
  { id: 'note', name: '音符', defaultColor: '#316a5e' },
  { id: 'wing-heart', name: '心羽', defaultColor: '#ad3e4e' },
] as const

export interface AvatarFrameMeta {
  id: AvatarFrameId
  name: string
}

export const AVATAR_FRAMES: readonly AvatarFrameMeta[] = [
  { id: 'gold-circle', name: '圆形金边' },
  { id: 'polaroid', name: '拍立得' },
  { id: 'wreath', name: '花环' },
  { id: 'stamp', name: '邮票齿孔' },
  { id: 'diamond', name: '菱形徽章' },
] as const

export interface LetterAspectSpec {
  id: LetterAspectRatio
  label: string
  desc: string
  width: number
  height: number
}

export const LETTER_ASPECT_SPECS: readonly LetterAspectSpec[] = [
  { id: '9:16', label: '9:16', desc: '私信直发', width: 1080, height: 1920 },
  { id: '3:4', label: '3:4', desc: '动态发布', width: 1080, height: 1440 },
  { id: '16:9', label: '16:9', desc: 'OBS 读信', width: 1920, height: 1080 },
] as const

export const LETTER_IDENTITY_OPTIONS: ReadonlyArray<{
  value: LetterIdentityBadge
  label: string
  tagText: string
  color: string
}> = [
  { value: 'governor', label: '总督', tagText: 'GOVERNOR · 总督', color: '#c43e4f' },
  { value: 'admiral', label: '提督', tagText: 'ADMIRAL · 提督', color: '#7a4fb0' },
  { value: 'captain', label: '舰长', tagText: 'CAPTAIN · 舰长', color: '#2b6cb0' },
  { value: 'vip', label: '专属 VIP', tagText: 'SPECIAL VIP', color: '#b57b2a' },
  { value: 'none', label: '无徽章', tagText: '', color: '#6b7280' },
] as const

export interface ExclusiveLetterConfig {
  recipientName: string
  identity: LetterIdentityBadge
  serialNumber: number
  senderName: string
  title: string
  message: string
  dateText: string
  skinId: LetterSkinId
  sealId: WaxSealId
  frameId: AvatarFrameId
  aspectRatio: LetterAspectRatio
  useCustomAccent: boolean
  customAccent: string
  sealColor: string
}

export function getJournalPalette(id: FanJournalPaletteId): FanJournalPalette {
  return FAN_JOURNAL_PALETTES.find((p) => p.id === id) ?? FAN_JOURNAL_PALETTES[0]
}

export function getLetterSkin(id: LetterSkinId): LetterSkinMeta {
  return LETTER_SKINS.find((s) => s.id === id) ?? LETTER_SKINS[0]
}

export function getLetterAspectSpec(id: LetterAspectRatio): LetterAspectSpec {
  return LETTER_ASPECT_SPECS.find((a) => a.id === id) ?? LETTER_ASPECT_SPECS[0]
}
