import type { EventModel } from '@/api/client-types'
import type { DanmakuModel } from '@/api/generated/model'
import { EventDataTypes } from '@/api/generated/model'
import { AVATAR_URL } from '@/shared/config'
import { normalizeEmojiUrl } from '@/shared/utils/danmakuEmoji'

/** 中控台内部统一事件：来源字段归一化 + 已读标记，本地库与内存列表共用 */
export interface DashboardEvent {
  /** 稳定事件 ID，重连/跨标签页重放时用于去重 */
  key: string
  /** 所属 VTsuru 账号 ID，用于本地库跨账号与 ?as= 模拟隔离 */
  accountId?: number
  type: EventDataTypes
  /** Unix 毫秒 */
  time: number
  uid: number
  ouid: string
  uname: string
  uface: string
  msg: string
  emoji?: string
  /** 人民币元；免费礼物为 0 */
  price: number
  num: number
  guardLevel: number
  medalLevel: number
  medalName: string
  medalWearing: boolean
  giftIcon?: string
  /** 盲盒名称 */
  mysteryBoxName?: string
  /** 盲盒爆出总价值（元） */
  mysteryBoxPrice?: number
  /** SC message_id，用于 SC 删除事件 */
  scId?: number
  read: boolean
  deleted: boolean
}

/** 顺序即快捷键 Alt+1..9（前 9 项支持数字键快速切换） */
export const PANEL_IDS = [
  'danmaku',
  'sc',
  'gift',
  'vote',
  'song_request',
  'queue',
  'todo',
  'question_box',
  'point_redeem',
  'video_collect',
  'lottery',
  'checklist',
  'transcript',
] as const
export type PanelId = (typeof PANEL_IDS)[number]

export type PanelCategory = 'core' | 'interact' | 'assist'

export interface PanelMeta {
  id: PanelId
  title: string
  description: string
  category: PanelCategory
  clientOnly?: boolean
}

export const PANEL_META: Record<PanelId, PanelMeta> = {
  danmaku: { id: 'danmaku', title: '弹幕', description: '实时弹幕流、互动区与热度脉冲', category: 'core' },
  sc: { id: 'sc', title: '醒目留言', description: 'SC 留言列表与已读管理', category: 'core' },
  gift: { id: 'gift', title: '礼物', description: '礼物与大航海实时流水', category: 'core' },
  todo: { id: 'todo', title: '待处理', description: '聚合未读上舰、大额 SC 与提问弹幕', category: 'core' },
  vote: { id: 'vote', title: '投票', description: '发起并控制直播间实时投票', category: 'interact' },
  song_request: { id: 'song_request', title: '点歌', description: '管理待唱队列与演唱进度', category: 'interact' },
  queue: { id: 'queue', title: '排队', description: '管理观众连麦/上车排队', category: 'interact' },
  question_box: { id: 'question_box', title: '提问箱', description: '速览未读棉花糖并投屏 OBS', category: 'interact' },
  point_redeem: { id: 'point_redeem', title: '积分核销', description: '实时处理观众积分商城兑换订单', category: 'interact' },
  video_collect: { id: 'video_collect', title: '视频征集', description: '按顺序浏览已通过投稿并标记已看', category: 'interact' },
  lottery: { id: 'lottery', title: '抽奖控台', description: '站内弹幕抽奖与天选时刻合一', category: 'interact' },
  checklist: { id: 'checklist', title: '直播提纲', description: '本场话题清单与日程表导入', category: 'assist' },
  transcript: {
    id: 'transcript',
    title: '语音转写',
    description: '实时口播字幕流，点击即打高光点',
    category: 'assist',
    clientOnly: true,
  },
}

export const PANEL_CATEGORY_LABELS: Record<PanelCategory, string> = {
  core: '核心消息流',
  interact: '互动与运营',
  assist: '直播辅助',
}

export const PANEL_TITLES: Record<PanelId, string> = Object.fromEntries(
  PANEL_IDS.map((id) => [id, PANEL_META[id].title]),
) as Record<PanelId, string>

/** 付费事件（参与已读、按价格排序） */
export const PAID_TYPES = new Set([EventDataTypes.SC, EventDataTypes.Gift, EventDataTypes.Guard])
/** 互动事件（弹幕面板下方的互动区） */
export const INTERACTION_TYPES = new Set([EventDataTypes.Enter, EventDataTypes.Follow, EventDataTypes.Like])

export const EVENT_TYPE_KEYWORDS: Record<string, EventDataTypes> = {
  message: EventDataTypes.Message,
  superchat: EventDataTypes.SC,
  sc: EventDataTypes.SC,
  gift: EventDataTypes.Gift,
  toast: EventDataTypes.Guard,
  guard: EventDataTypes.Guard,
  enter: EventDataTypes.Enter,
  follow: EventDataTypes.Follow,
  like: EventDataTypes.Like,
}

export const EVENT_TYPE_LABELS: Partial<Record<EventDataTypes, string>> = {
  [EventDataTypes.Message]: '弹幕',
  [EventDataTypes.SC]: '醒目留言',
  [EventDataTypes.Gift]: '礼物',
  [EventDataTypes.Guard]: '大航海',
  [EventDataTypes.Enter]: '进场',
  [EventDataTypes.Follow]: '关注',
  [EventDataTypes.Like]: '点赞',
}

export const GUARD_NAMES: Record<number, string> = { 1: '总督', 2: '提督', 3: '舰长' }

export function panelOf(type: EventDataTypes): 'danmaku' | 'sc' | 'gift' | 'interaction' {
  if (type === EventDataTypes.SC) return 'sc'
  if (type === EventDataTypes.Gift || type === EventDataTypes.Guard) return 'gift'
  if (INTERACTION_TYPES.has(type)) return 'interaction'
  return 'danmaku'
}

export const SERVER_BACKFILL_KEY_PREFIX = 'live:'

export function isServerBackfillKey(key: string) {
  return key.startsWith(SERVER_BACKFILL_KEY_PREFIX)
}

export function scopeEventKey(rawKey: string, accountId?: number): string {
  if (!accountId || accountId <= 0) return rawKey
  const stripped = rawKey.replace(/^acc:\d+:/, '')
  if (isServerBackfillKey(stripped)) {
    const rest = stripped.slice(SERVER_BACKFILL_KEY_PREFIX.length).replace(/^acc:\d+:/, '')
    return `${SERVER_BACKFILL_KEY_PREFIX}acc:${accountId}:${rest}`
  }
  return `acc:${accountId}:${stripped}`
}

export function inferGuardLevelFromMsg(msg?: string | null): number {
  const text = msg?.trim()
  if (text === '总督') return 1
  if (text === '提督') return 2
  if (text === '舰长') return 3
  return 0
}

/** 跨来源语义指纹：用于服务端本场回填与本地缓存/实时推送事件去重 */
export function eventFingerprint(
  event: Pick<DashboardEvent, 'type' | 'time' | 'uid' | 'ouid' | 'uname' | 'msg' | 'emoji' | 'price' | 'num'>,
): string {
  const sec = Math.floor(event.time / 1000)
  const actor =
    event.uid > 0 ? `u:${event.uid}` : event.ouid ? `o:${event.ouid.toLowerCase()}` : `n:${event.uname.trim()}`
  if (event.type === EventDataTypes.Enter || event.type === EventDataTypes.Follow) {
    return `${event.type}|${sec}|${actor}`
  }
  if (event.type === EventDataTypes.Like) {
    return `${event.type}|${sec}|${actor}|${event.num || 0}`
  }
  if (event.type === EventDataTypes.Message) {
    const content = event.emoji
      ? `e:${normalizeEmojiUrl(event.emoji) ?? event.emoji.trim()}`
      : `t:${event.msg.trim()}`
    return `${event.type}|${sec}|${actor}|${content}`
  }
  const cents = Math.round(Math.max(0, event.price) * 100)
  if (event.type === EventDataTypes.SC) {
    return `${event.type}|${sec}|${actor}|t:${event.msg.trim()}|${cents}`
  }
  return `${event.type}|${sec}|${actor}|t:${event.msg.trim()}|${cents}|${event.num || 0}`
}

/** 来源边界归一化：开放平台 timestamp 为秒，直连为毫秒 */
export function normalizeEvent(event: EventModel, accountId?: number): DashboardEvent {
  const time = event.time < 1e12 ? event.time * 1000 : event.time
  const rawKey = event.eventId ?? `${event.type}:${event.ouid || event.uid}:${time}:${event.msg}:${event.num}`
  return {
    key: scopeEventKey(rawKey, accountId),
    ...(accountId && accountId > 0 ? { accountId } : {}),
    type: event.type,
    time,
    uid: event.uid,
    ouid: event.ouid,
    uname: event.uname,
    uface: event.uface,
    msg: event.msg ?? '',
    emoji: event.emoji || undefined,
    price: Math.max(0, event.price ?? 0),
    num: event.num ?? 1,
    guardLevel: event.guard_level ?? 0,
    medalLevel: event.fans_medal_level ?? 0,
    medalName: event.fans_medal_name ?? '',
    medalWearing: !!event.fans_medal_wearing_status,
    giftIcon: event.gift_icon,
    mysteryBoxName: event.mystery_box_name ?? undefined,
    mysteryBoxPrice: event.mystery_box_price ?? undefined,
    scId: event.type === EventDataTypes.SC ? event.id : undefined,
    read: false,
    deleted: false,
  }
}

/** 服务端场次详情 DanmakuModel 归一化：与实时事件共享渲染与去重结构 */
export function normalizeServerDanmaku(
  danmaku: DanmakuModel,
  liveId: string,
  occurrence = 0,
  accountId?: number,
): DashboardEvent {
  const time = danmaku.time < 1e12 ? danmaku.time * 1000 : danmaku.time
  const uid = danmaku.uId && danmaku.uId > 0 ? danmaku.uId : 0
  const ouid = danmaku.ouId?.trim() ?? ''
  const rawMsg = danmaku.msg ?? ''
  const emoji =
    danmaku.type === EventDataTypes.Message && danmaku.isEmoji
      ? (normalizeEmojiUrl(rawMsg) ?? undefined)
      : undefined
  const msg = emoji ? '' : rawMsg
  const base: Omit<DashboardEvent, 'key'> = {
    ...(accountId && accountId > 0 ? { accountId } : {}),
    type: danmaku.type,
    time,
    uid,
    ouid,
    uname: danmaku.uName,
    uface: uid > 0 ? `${AVATAR_URL}${uid}` : '',
    msg,
    emoji,
    price: Math.max(0, danmaku.price ?? 0),
    num: danmaku.num ?? 1,
    guardLevel: danmaku.type === EventDataTypes.Guard ? inferGuardLevelFromMsg(rawMsg) : 0,
    medalLevel: 0,
    medalName: '',
    medalWearing: false,
    mysteryBoxName: danmaku.mysteryBoxName ?? undefined,
    mysteryBoxPrice: danmaku.mysteryBoxPrice ?? undefined,
    read: false,
    deleted: false,
  }
  const fp = eventFingerprint(base)
  return {
    ...base,
    key: scopeEventKey(`${SERVER_BACKFILL_KEY_PREFIX}${liveId}:${fp}:${occurrence}`, accountId),
  }
}

export function normalizeServerDanmakuList(
  danmakus: readonly DanmakuModel[],
  liveId: string,
  accountId?: number,
): DashboardEvent[] {
  const seen = new Map<string, number>()
  return danmakus.map((danmaku) => {
    const draft = normalizeServerDanmaku(danmaku, liveId, 0, accountId)
    const fp = eventFingerprint(draft)
    const count = seen.get(fp) ?? 0
    seen.set(fp, count + 1)
    return count === 0
      ? draft
      : { ...draft, key: scopeEventKey(`${SERVER_BACKFILL_KEY_PREFIX}${liveId}:${fp}:${count}`, accountId) }
  })
}

/** 用户身份：直连有 uid，开放平台只有 ouid */
export function userKeyOf(event: Pick<DashboardEvent, 'uid' | 'ouid'>) {
  return event.uid > 0 ? `u:${event.uid}` : `o:${event.ouid}`
}

/** 回到站内通用事件模型，供读弹幕等复用服务消费 */
export function toEventModel(event: DashboardEvent): EventModel {
  return {
    eventId: event.key,
    type: event.type,
    uname: event.uname,
    uface: event.uface,
    uid: event.uid,
    open_id: '',
    ouid: event.ouid,
    msg: event.msg,
    time: event.time,
    num: event.num,
    price: event.price,
    guard_level: event.guardLevel,
    fans_medal_level: event.medalLevel,
    fans_medal_name: event.medalName,
    fans_medal_wearing_status: event.medalWearing,
    emoji: event.emoji,
    gift_icon: event.giftIcon,
    mystery_box_name: event.mysteryBoxName,
    mystery_box_price: event.mysteryBoxPrice,
  }
}
