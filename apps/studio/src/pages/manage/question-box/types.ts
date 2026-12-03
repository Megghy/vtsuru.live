import {
  ViolationTypes,
  type QATagInfo,
  type ResponseQAInfo,
  type ResponseQAInfoToTarget,
  type SaftyLevels,
  type SettingQuestionBox,
  type SettingQuestionDisplay,
} from '@vtsuru/api/generated'

export type { QATagInfo, ResponseQABlockedSenders as QABlockedSenders } from '@vtsuru/api/generated'

interface APIFileItem {
  id?: number | string
  path: string
  name?: string | null
}

interface QAMessage {
  message: string
  createdAt?: number
}

interface QAReviewInfo {
  isApproved?: boolean | null
  reason?: string | null
  score?: number | null
}

interface QAUserBasic {
  id: number
  name: string
  avatarUrl?: string | null
}

export interface QAItem {
  id: number
  threadRootId?: number | null
  canFollowUp: boolean
  isPublic: boolean
  senderAllowsPublic?: boolean | null
  isSenderRegisted: boolean
  isFavorite: boolean
  isReaded?: boolean | null
  canBlacklistAnonymous: boolean
  isAnonymous: boolean
  anonymousName?: string | null
  isSenderBiliAuthed: boolean
  sender: QAUserBasic
  target: QAUserBasic
  question: QAMessage
  answer?: QAMessage | null
  isEdited: boolean
  sendAt: number
  tag?: string | null
  reviewResult?: QAReviewInfo | null
  questionImages?: APIFileItem[] | null
  answerImages?: APIFileItem[] | null
  isPinned: boolean
  likeCount: number
  isLiked: boolean
}

export interface QuestionInbox {
  questions: QAItem[]
  reviewCount: number
}

export function toQuestionItem(dto: ResponseQAInfo | ResponseQAInfoToTarget): QAItem {
  const received = 'isPublic' in dto ? dto : undefined
  return {
    ...dto,
    sender: { ...dto.sender, avatarUrl: dto.sender?.faceUrl },
    target: { ...dto.target, avatarUrl: dto.target?.faceUrl },
    isPublic: received?.isPublic ?? false,
    senderAllowsPublic: received?.senderAllowsPublic,
    isSenderRegisted: received?.isSenderRegisted ?? Boolean(dto.sender?.id),
    isFavorite: received?.isFavorite ?? false,
    isReaded: received?.isReaded,
    canBlacklistAnonymous: received?.canBlacklistAnonymous ?? false,
    questionImages: dto.questionImages?.flatMap((file) =>
      file.path ? [{ ...file, path: file.path }] : [],
    ),
    answerImages: dto.answerImages?.flatMap((file) =>
      file.path ? [{ ...file, path: file.path }] : [],
    ),
  }
}

export type SortMode =
  | 'default'
  | 'newest'
  | 'oldest'
  | 'unreadFirst'
  | 'repliedFirst'
  | 'unrepliedFirst'

export interface FullQuestionBoxSettings {
  allowUnregistedUser: boolean
  allowAnonymous: boolean
  saftyLevel: SaftyLevels
  reviewImages: boolean
  blockedTags: ViolationTypes[] | null
  allowImageUpload: boolean
  showPublicReplies: boolean
  defaultPublic: boolean
  allowFollowUp: boolean
  maxFollowUps: number
  pauseAccepting: boolean
  pauseMessage: string | null
  notice: string | null
  blockedKeywords: string[] | null
  cooldownSeconds: number
  maxMessageLength: number
}

export interface ViolationOption {
  type: ViolationTypes
  label: string
  desc: string
  defaultChecked: boolean
}

export const VIOLATION_TAG_OPTIONS: readonly ViolationOption[] = [
  { type: 0, label: '现实威胁', desc: '线下跟踪、真实堵人、开盒等严重恐吓', defaultChecked: true },
  { type: 1, label: '恶毒辱骂', desc: '脏话诅咒、下流恶语、容貌智力羞辱', defaultChecked: true },
  { type: 2, label: '色情低俗', desc: '性骚扰、涉黄引流与露骨低俗', defaultChecked: true },
  { type: 3, label: '暴力血腥', desc: '物理暴力、残害肢体等极端言论', defaultChecked: true },
  { type: 4, label: '商业广告', desc: '垃圾推销、兼职刷单、外部账号导流', defaultChecked: true },
  { type: 5, label: '政治敏感', desc: '违规涉政言论或时政攻击', defaultChecked: true },
  { type: 6, label: '攻击敌意', desc: '明显恶意与恶语相向', defaultChecked: true },
  { type: 7, label: '阴阳怪气', desc: '无脏字软刀子、恶意拉踩对比', defaultChecked: true },
  { type: 8, label: '黑称调侃', desc: '主播黑称、损友嘲弄、带刺打趣', defaultChecked: false },
]

function createDefaultQuestionBoxSettings(): FullQuestionBoxSettings {
  return {
    allowUnregistedUser: true,
    allowAnonymous: true,
    saftyLevel: 0,
    reviewImages: true,
    blockedTags: null,
    allowImageUpload: true,
    showPublicReplies: true,
    defaultPublic: true,
    allowFollowUp: false,
    maxFollowUps: 3,
    pauseAccepting: false,
    pauseMessage: null,
    notice: '欢迎投递提问，直播期间会挑选回答。',
    blockedKeywords: null,
    cooldownSeconds: 30,
    maxMessageLength: 1000,
  }
}

export function normalizeQuestionBoxSettings(
  raw: Partial<SettingQuestionBox> | Record<string, unknown> | null | undefined,
): FullQuestionBoxSettings {
  const base = createDefaultQuestionBoxSettings()
  if (!raw || typeof raw !== 'object') return base
  const rec = raw as Record<string, unknown>

  const legacyPause = typeof rec.enabled === 'boolean' ? !rec.enabled : undefined
  const legacyRequireLogin = typeof rec.requireLogin === 'boolean' ? !rec.requireLogin : undefined
  const legacyNotice = typeof rec.welcomeText === 'string' ? rec.welcomeText : undefined

  return {
    allowUnregistedUser:
      typeof rec.allowUnregistedUser === 'boolean'
        ? rec.allowUnregistedUser
        : (legacyRequireLogin ?? base.allowUnregistedUser),
    allowAnonymous:
      typeof rec.allowAnonymous === 'boolean' ? rec.allowAnonymous : base.allowAnonymous,
    saftyLevel:
      typeof rec.saftyLevel === 'number'
        ? (Math.max(0, Math.min(3, rec.saftyLevel)) as SaftyLevels)
        : base.saftyLevel,
    reviewImages: typeof rec.reviewImages === 'boolean' ? rec.reviewImages : base.reviewImages,
    blockedTags: Array.isArray(rec.blockedTags)
      ? rec.blockedTags.filter((x): x is ViolationTypes => typeof x === 'number')
      : null,
    allowImageUpload:
      typeof rec.allowImageUpload === 'boolean'
        ? rec.allowImageUpload
        : typeof rec.allowImage === 'boolean'
          ? rec.allowImage
          : base.allowImageUpload,
    showPublicReplies:
      typeof rec.showPublicReplies === 'boolean' ? rec.showPublicReplies : base.showPublicReplies,
    defaultPublic: typeof rec.defaultPublic === 'boolean' ? rec.defaultPublic : base.defaultPublic,
    allowFollowUp: typeof rec.allowFollowUp === 'boolean' ? rec.allowFollowUp : base.allowFollowUp,
    maxFollowUps:
      typeof rec.maxFollowUps === 'number'
        ? Math.max(1, Math.min(10, rec.maxFollowUps))
        : base.maxFollowUps,
    pauseAccepting:
      typeof rec.pauseAccepting === 'boolean'
        ? rec.pauseAccepting
        : (legacyPause ?? base.pauseAccepting),
    pauseMessage: typeof rec.pauseMessage === 'string' ? rec.pauseMessage : null,
    notice: typeof rec.notice === 'string' ? rec.notice : (legacyNotice ?? base.notice),
    blockedKeywords: Array.isArray(rec.blockedKeywords)
      ? rec.blockedKeywords.filter((x): x is string => typeof x === 'string')
      : null,
    cooldownSeconds:
      typeof rec.cooldownSeconds === 'number'
        ? Math.max(5, Math.min(3600, rec.cooldownSeconds))
        : base.cooldownSeconds,
    maxMessageLength:
      typeof rec.maxMessageLength === 'number'
        ? Math.max(50, Math.min(10000, rec.maxMessageLength))
        : typeof rec.maxLength === 'number'
          ? Math.max(50, Math.min(10000, rec.maxLength))
          : base.maxMessageLength,
  }
}

export interface FullQuestionDisplaySetting {
  font: string | null
  nameFont: string | null
  fontSize: number
  fontWeight: number
  nameFontSize: number
  nameFontWeight: number
  lineHeight: number
  letterSpacing: number
  nameLetterSpacing: number
  contentMaxWidth: number
  fontColor: string
  nameFontColor: string
  borderWidth: number
  borderColor: string
  backgroundColor: string
  backgroundOpacity: number
  contentPadding: number
  borderRadius: number
  imageMaxHeight: number
  transition: SettingQuestionDisplay['transition']
  imageLayout: SettingQuestionDisplay['imageLayout']
  shadow: SettingQuestionDisplay['shadow']
  textShadow: SettingQuestionDisplay['textShadow']
  showUserName: boolean
  showImage: boolean
  showBrand: boolean
  align: SettingQuestionDisplay['align']
  verticalAlign: SettingQuestionDisplay['verticalAlign']
  syncScroll: boolean
}

export interface QuestionDisplayPreset {
  name: string
  description: string
  value: Omit<FullQuestionDisplaySetting, 'syncScroll'>
}

export const QUESTION_DISPLAY_PRESETS: readonly QuestionDisplayPreset[] = [
  {
    name: '棉花糖',
    description: '粉白温和卡片，适合日常杂谈与棉花糖回信',
    value: {
      font: 'Microsoft YaHei',
      nameFont: 'Microsoft YaHei',
      fontSize: 28,
      fontWeight: 500,
      nameFontSize: 18,
      nameFontWeight: 700,
      fontColor: '2B2828',
      nameFontColor: 'C25B67',
      backgroundColor: 'FFF7F6',
      backgroundOpacity: 98,
      borderColor: 'F1B5AF',
      borderWidth: 2,
      borderRadius: 20,
      contentPadding: 28,
      lineHeight: 1.58,
      letterSpacing: 0,
      nameLetterSpacing: 0,
      contentMaxWidth: 34,
      showUserName: true,
      showBrand: true,
      showImage: true,
      imageLayout: 0,
      imageMaxHeight: 360,
      transition: 0,
      shadow: 1,
      textShadow: 0,
      align: 0,
      verticalAlign: 0,
    },
  },
  {
    name: '透明字幕',
    description: '无背景白字带阴影，适合叠加在游戏画面上',
    value: {
      font: 'sans-serif',
      nameFont: 'sans-serif',
      fontSize: 32,
      fontWeight: 600,
      nameFontSize: 18,
      nameFontWeight: 600,
      fontColor: 'FFFFFF',
      nameFontColor: 'E0E7FF',
      backgroundColor: '000000',
      backgroundOpacity: 0,
      borderColor: '000000',
      borderWidth: 0,
      borderRadius: 0,
      contentPadding: 16,
      lineHeight: 1.5,
      letterSpacing: 0.01,
      nameLetterSpacing: 0.02,
      contentMaxWidth: 0,
      showUserName: true,
      showBrand: false,
      showImage: true,
      imageLayout: 0,
      imageMaxHeight: 320,
      transition: 0,
      shadow: 0,
      textShadow: 2,
      align: 0,
      verticalAlign: 1,
    },
  },
  {
    name: '标准简约',
    description: '明亮干净现代卡片，通用性强',
    value: {
      font: 'sans-serif',
      nameFont: 'sans-serif',
      fontSize: 28,
      fontWeight: 500,
      nameFontSize: 18,
      nameFontWeight: 700,
      fontColor: '1F2937',
      nameFontColor: '2563EB',
      backgroundColor: 'FFFFFF',
      backgroundOpacity: 98,
      borderColor: 'E2E8F0',
      borderWidth: 1,
      borderRadius: 14,
      contentPadding: 24,
      lineHeight: 1.55,
      letterSpacing: 0,
      nameLetterSpacing: 0,
      contentMaxWidth: 34,
      showUserName: true,
      showBrand: true,
      showImage: true,
      imageLayout: 0,
      imageMaxHeight: 320,
      transition: 0,
      shadow: 1,
      textShadow: 0,
      align: 0,
      verticalAlign: 0,
    },
  },
  {
    name: '深色沉浸',
    description: '暗色高对比度卡片，夜间直播友好',
    value: {
      font: 'Noto Sans SC',
      nameFont: 'Noto Sans SC',
      fontSize: 32,
      fontWeight: 600,
      nameFontSize: 18,
      nameFontWeight: 700,
      fontColor: 'F8FAFC',
      nameFontColor: '38BDF8',
      backgroundColor: '0F172A',
      backgroundOpacity: 92,
      borderColor: '334155',
      borderWidth: 1,
      borderRadius: 16,
      contentPadding: 26,
      lineHeight: 1.5,
      letterSpacing: 0.01,
      nameLetterSpacing: 0.02,
      contentMaxWidth: 32,
      showUserName: true,
      showBrand: true,
      showImage: true,
      imageLayout: 1,
      imageMaxHeight: 340,
      transition: 1,
      shadow: 2,
      textShadow: 1,
      align: 0,
      verticalAlign: 0,
    },
  },
]

export function createDefaultQuestionDisplaySetting(): FullQuestionDisplaySetting {
  return {
    ...QUESTION_DISPLAY_PRESETS[0]!.value,
    syncScroll: true,
  }
}

function cleanHex6(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback
  const hex = val.replace('#', '').trim()
  if (/^[0-9a-f]{6}$/i.test(hex)) return hex.toUpperCase()
  return fallback
}

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val)
  if (!Number.isFinite(n)) return fallback
  return Math.max(min, Math.min(max, n))
}

export function normalizeQuestionDisplaySetting(
  raw: Partial<SettingQuestionDisplay> | Record<string, unknown> | null | undefined,
): FullQuestionDisplaySetting {
  const base = createDefaultQuestionDisplaySetting()
  if (!raw || typeof raw !== 'object') return base
  const rec = raw as Record<string, unknown>

  if (!rec.fontColor || !rec.backgroundColor) {
    return {
      ...base,
      fontSize: clamp(rec.fontSize, 12, 160, base.fontSize),
      syncScroll: typeof rec.syncScroll === 'boolean' ? rec.syncScroll : base.syncScroll,
    }
  }

  return {
    font: typeof rec.font === 'string' && rec.font.trim() ? rec.font.trim() : base.font,
    nameFont:
      typeof rec.nameFont === 'string' && rec.nameFont.trim() ? rec.nameFont.trim() : base.nameFont,
    fontSize: clamp(rec.fontSize, 12, 160, base.fontSize),
    fontWeight: clamp(rec.fontWeight, 100, 900, base.fontWeight),
    nameFontSize: clamp(rec.nameFontSize, 12, 120, base.nameFontSize),
    nameFontWeight: clamp(rec.nameFontWeight, 100, 900, base.nameFontWeight),
    lineHeight: clamp(rec.lineHeight, 1, 3, base.lineHeight),
    letterSpacing: clamp(rec.letterSpacing, -0.1, 1, base.letterSpacing),
    nameLetterSpacing: clamp(rec.nameLetterSpacing, -0.1, 1, base.nameLetterSpacing),
    contentMaxWidth: clamp(rec.contentMaxWidth, 0, 80, base.contentMaxWidth),
    fontColor: cleanHex6(rec.fontColor, base.fontColor),
    nameFontColor: cleanHex6(rec.nameFontColor, base.nameFontColor),
    borderWidth: clamp(rec.borderWidth, 0, 32, base.borderWidth),
    borderColor: cleanHex6(rec.borderColor, base.borderColor),
    backgroundColor: cleanHex6(rec.backgroundColor, base.backgroundColor),
    backgroundOpacity: clamp(rec.backgroundOpacity, 0, 100, base.backgroundOpacity),
    contentPadding: clamp(rec.contentPadding, 0, 96, base.contentPadding),
    borderRadius: clamp(rec.borderRadius, 0, 64, base.borderRadius),
    imageMaxHeight: clamp(rec.imageMaxHeight, 80, 1080, base.imageMaxHeight),
    transition: clamp(
      rec.transition,
      0,
      3,
      base.transition,
    ) as SettingQuestionDisplay['transition'],
    imageLayout: clamp(
      rec.imageLayout,
      0,
      1,
      base.imageLayout,
    ) as SettingQuestionDisplay['imageLayout'],
    shadow: clamp(rec.shadow, 0, 2, base.shadow) as SettingQuestionDisplay['shadow'],
    textShadow: clamp(
      rec.textShadow,
      0,
      2,
      base.textShadow,
    ) as SettingQuestionDisplay['textShadow'],
    showUserName: typeof rec.showUserName === 'boolean' ? rec.showUserName : base.showUserName,
    showImage: typeof rec.showImage === 'boolean' ? rec.showImage : base.showImage,
    showBrand: typeof rec.showBrand === 'boolean' ? rec.showBrand : base.showBrand,
    align: clamp(rec.align, 0, 2, base.align) as SettingQuestionDisplay['align'],
    verticalAlign: clamp(
      rec.verticalAlign,
      0,
      2,
      base.verticalAlign,
    ) as SettingQuestionDisplay['verticalAlign'],
    syncScroll: typeof rec.syncScroll === 'boolean' ? rec.syncScroll : base.syncScroll,
  }
}

export function getQuestionSenderLabel(
  item: Pick<QAItem, 'isAnonymous' | 'anonymousName' | 'sender'> | null | undefined,
): string {
  if (!item) return '匿名用户'
  if (item.isAnonymous) return item.anonymousName || '匿名用户'
  return item.sender?.name || item.anonymousName || '匿名用户'
}

export function formatRelativeTime(ts?: number | null): string {
  if (!ts) return '-'
  const ms = ts < 1e12 ? ts * 1000 : ts
  const diffSec = Math.floor((Date.now() - ms) / 1000)
  if (diffSec < 60) return '刚刚'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分钟前`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}小时前`
  return `${Math.floor(diffSec / 86400)}天前`
}

export function formatColorWithOpacity(hex6: string, opacityPct: number): string {
  const clean = hex6.replace('#', '').trim()
  if (!/^[\da-f]{6}$/i.test(clean)) return 'transparent'
  const r = Number.parseInt(clean.slice(0, 2), 16)
  const g = Number.parseInt(clean.slice(2, 4), 16)
  const b = Number.parseInt(clean.slice(4, 6), 16)
  const pct = Math.max(0, Math.min(100, opacityPct))
  return `rgb(${r} ${g} ${b} / ${pct}%)`
}

export const DEMO_QA_TAGS: QATagInfo[] = [
  { name: '歌回', visiable: true, createAt: Date.now() - 86400_000 * 5 },
  { name: '杂谈', visiable: true, createAt: Date.now() - 86400_000 * 3 },
  { name: '设备', visiable: true, createAt: Date.now() - 86400_000 },
]

export function createDemoReceiveQuestions(): QAItem[] {
  const nowSec = Math.floor(Date.now() / 1000)
  return [
    {
      id: 1,
      threadRootId: null,
      canFollowUp: false,
      isPublic: true,
      senderAllowsPublic: true,
      isSenderRegisted: true,
      isFavorite: true,
      isReaded: true,
      canBlacklistAnonymous: true,
      isAnonymous: true,
      anonymousName: '匿名观众',
      isSenderBiliAuthed: false,
      sender: { id: 0, name: '匿名观众' },
      target: { id: 10001, name: 'demo' },
      question: { message: '请问本周六的歌回会开放日语动漫曲目点歌吗？很想听群青！' },
      answer: { message: '会的，周末歌回不限制语种，欢迎准时来点歌。', createdAt: nowSec - 1800 },
      isEdited: false,
      sendAt: nowSec - 3600,
      tag: '歌回',
      reviewResult: { isApproved: true },
      questionImages: [],
      answerImages: [],
      isPinned: true,
      likeCount: 12,
      isLiked: false,
    },
    {
      id: 2,
      threadRootId: null,
      canFollowUp: true,
      isPublic: false,
      senderAllowsPublic: true,
      isSenderRegisted: true,
      isFavorite: false,
      isReaded: false,
      canBlacklistAnonymous: false,
      isAnonymous: false,
      anonymousName: null,
      isSenderBiliAuthed: true,
      sender: { id: 20001, name: '星尘旅人' },
      target: { id: 10001, name: 'demo' },
      question: { message: '最近练习的新曲大概什么时候会在直播间首唱呢？' },
      answer: null,
      isEdited: false,
      sendAt: nowSec - 1200,
      tag: '杂谈',
      reviewResult: { isApproved: true },
      questionImages: [],
      answerImages: [],
      isPinned: false,
      likeCount: 3,
      isLiked: false,
    },
    {
      id: 3,
      threadRootId: null,
      canFollowUp: false,
      isPublic: false,
      senderAllowsPublic: false,
      isSenderRegisted: false,
      isFavorite: true,
      isReaded: false,
      canBlacklistAnonymous: true,
      isAnonymous: true,
      anonymousName: '匿名棉花糖',
      isSenderBiliAuthed: false,
      sender: { id: 0, name: '匿名观众' },
      target: { id: 10001, name: 'demo' },
      question: { message: '麦克风最近换了新的吗，感觉人声更清亮了！' },
      answer: null,
      isEdited: false,
      sendAt: nowSec - 420,
      tag: '设备',
      reviewResult: { isApproved: true },
      questionImages: [],
      answerImages: [],
      isPinned: false,
      likeCount: 1,
      isLiked: false,
    },
  ]
}
