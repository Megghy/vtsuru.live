import { decodeInteractWordPacket } from './interactWord'
import type { DanmakuEventKind, DanmakuEventModel } from './types'

export type DanmakuEventHandler = (event: DanmakuEventModel) => void

export class DanmakuEventEmitter {
  private readonly listeners = new Map<DanmakuEventKind | '*', Set<DanmakuEventHandler>>()
  private readonly seenIds: string[] = []
  private readonly seenSet = new Set<string>()
  private readonly maxSeen: number

  constructor(maxSeen = 4096) {
    this.maxSeen = maxSeen
  }

  on(kind: DanmakuEventKind | '*', handler: DanmakuEventHandler): () => void {
    let bucket = this.listeners.get(kind)
    if (!bucket) {
      bucket = new Set()
      this.listeners.set(kind, bucket)
    }
    bucket.add(handler)
    return () => {
      bucket.delete(handler)
      if (bucket.size === 0) {
        this.listeners.delete(kind)
      }
    }
  }

  emit(event: DanmakuEventModel): boolean {
    if (event.id) {
      if (this.seenSet.has(event.id)) return false
      this.seenSet.add(event.id)
      this.seenIds.push(event.id)
      if (this.seenIds.length > this.maxSeen) {
        const evicted = this.seenIds.shift()
        if (evicted !== undefined) this.seenSet.delete(evicted)
      }
    }

    const kindBucket = this.listeners.get(event.kind)
    if (kindBucket) {
      for (const handler of kindBucket) handler(event)
    }
    const allBucket = this.listeners.get('*')
    if (allBucket) {
      for (const handler of allBucket) handler(event)
    }
    return true
  }

  clear(): void {
    this.listeners.clear()
    this.seenIds.length = 0
    this.seenSet.clear()
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function toNumber(value: unknown, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function toString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function toGuardLevel(value: unknown): 0 | 1 | 2 | 3 {
  const n = toNumber(value, 0)
  if (n === 1 || n === 2 || n === 3) return n
  return 0
}

function giftAmounts(data: Record<string, unknown>, count: number, defaultValue: number) {
  const blind = asRecord(data.blind_gift)
  const mystery = asRecord(data.mystery_box)
  const name = toString(blind?.original_gift_name || mystery?.box_name).trim()
  const unitCost = toNumber(blind?.original_gift_price ?? mystery?.box_price)
  const openedUnitValue = toNumber(blind?.gift_tip_price ?? (mystery ? asRecord(data.gift_info)?.price : undefined), -1)
  return {
    price: openedUnitValue >= 0 ? openedUnitValue * count / 1000 : defaultValue,
    mysteryBoxName: name || undefined,
    mysteryBoxCost: unitCost > 0 ? unitCost * count / 1000 : undefined,
  }
}

function normalizeInteraction(data: Record<string, unknown>, raw: unknown, fallbackRoomId: number) {
  const type = toNumber(data.msg_type)
  const kind = type === 1 ? 'enter' : [2, 4, 5].includes(type) ? 'follow' : null
  if (!kind) return null
  const user = asRecord(asRecord(data.uinfo)?.base)
  const medal = asRecord(data.fans_medal)
  const timestamp = toNumber(data.timestamp) * 1000 || Date.now()
  const uid = toNumber(data.uid)
  const roomId = toNumber(data.room_id, fallbackRoomId)
  return {
    id: `${kind}-${roomId}-${uid}-${timestamp}`,
    kind, roomId, uid, timestamp,
    uname: toString(data.uname || user?.name, '观众'),
    uface: toString(data.uface || user?.face) || undefined,
    guardLevel: toGuardLevel(data.privilege_type),
    fansMedalLevel: toNumber(medal?.medal_level),
    fansMedalName: toString(medal?.medal_name) || undefined,
    fansMedalWearing: toNumber(medal?.is_lighted) === 1,
    msg: kind === 'follow' ? '关注了主播' : undefined,
    raw,
  } satisfies DanmakuEventModel
}

/**
 * 将 B 站开放平台（LIVE_OPEN_PLATFORM_*）或直连 WSS 原始命令包归一化为统一 DanmakuEventModel。
 */
export function normalizeRawDanmakuPacket(packet: unknown, fallbackRoomId = 0): DanmakuEventModel | null {
  const root = asRecord(packet)
  if (!root) return null
  const cmd = toString(root.cmd)
  if (!cmd) return null
  const data = asRecord(root.data)
  const now = Date.now()

  if (data && (cmd === 'INTERACT_WORD' || cmd === 'INTERACT_WORD_V2')) {
    const interaction = cmd === 'INTERACT_WORD_V2' ? decodeInteractWordPacket(toString(data.pb)) : data
    return interaction && normalizeInteraction(interaction, packet, fallbackRoomId)
  }

  if (cmd === 'LIVE_OPEN_PLATFORM_DM' && data) {
    return {
      id: toString(data.msg_id) || `open-dm-${now}-${Math.random().toString(36).slice(2, 8)}`,
      kind: 'danmaku',
      roomId: toNumber(data.room_id, fallbackRoomId),
      timestamp: toNumber(data.timestamp, Math.floor(now / 1000)) * 1000,
      uid: toNumber(data.uid),
      openId: toString(data.open_id) || undefined,
      uname: toString(data.uname, '观众'),
      uface: toString(data.uface) || undefined,
      guardLevel: toGuardLevel(data.guard_level),
      fansMedalLevel: toNumber(data.fans_medal_level) || undefined,
      fansMedalName: toString(data.fans_medal_name) || undefined,
      fansMedalWearing: Boolean(data.fans_medal_wearing_status),
      isAdmin: Boolean(data.is_admin),
      msg: toString(data.msg),
      emojiUrl: toString(data.emoji_img_url) || undefined,
      replyUname: toString(data.reply_uname) || undefined,
      raw: packet,
    }
  }

  if (cmd === 'LIVE_OPEN_PLATFORM_SEND_GIFT' && data) {
    return {
      id: toString(data.msg_id) || `open-gift-${now}-${Math.random().toString(36).slice(2, 8)}`,
      kind: 'gift',
      roomId: toNumber(data.room_id, fallbackRoomId),
      timestamp: toNumber(data.timestamp, Math.floor(now / 1000)) * 1000,
      uid: toNumber(data.uid),
      openId: toString(data.open_id) || undefined,
      uname: toString(data.uname, '观众'),
      uface: toString(data.uface) || undefined,
      guardLevel: toGuardLevel(data.guard_level),
      fansMedalLevel: toNumber(data.fans_medal_level) || undefined,
      fansMedalName: toString(data.fans_medal_name) || undefined,
      fansMedalWearing: Boolean(data.fans_medal_wearing_status),
      giftId: toNumber(data.gift_id),
      giftName: toString(data.gift_name, '礼物'),
      num: toNumber(data.gift_num, 1),
      ...giftAmounts(data, toNumber(data.gift_num, 1), data.paid ? (toNumber(data.price) * toNumber(data.gift_num, 1)) / 1000 : 0),
      raw: packet,
    }
  }

  if (cmd === 'LIVE_OPEN_PLATFORM_SUPER_CHAT' && data) {
    return {
      id: toString(data.msg_id) || `open-sc-${toNumber(data.message_id, now)}`,
      kind: 'sc',
      roomId: toNumber(data.room_id, fallbackRoomId),
      timestamp: toNumber(data.start_time, Math.floor(now / 1000)) * 1000,
      uid: toNumber(data.uid),
      openId: toString(data.open_id) || undefined,
      uname: toString(data.uname, '观众'),
      uface: toString(data.uface) || undefined,
      guardLevel: toGuardLevel(data.guard_level),
      fansMedalLevel: toNumber(data.fans_medal_level) || undefined,
      fansMedalName: toString(data.fans_medal_name) || undefined,
      fansMedalWearing: Boolean(data.fans_medal_wearing_status),
      msg: toString(data.message),
      price: toNumber(data.rmb),
      scDuration: Math.max(30, toNumber(data.end_time) - toNumber(data.start_time)),
      raw: packet,
    }
  }

  if (cmd === 'LIVE_OPEN_PLATFORM_SUPER_CHAT_DEL' && data) {
    const ids = Array.isArray(data.message_ids) ? data.message_ids : []
    return {
      id: `open-sc-del-${ids.join(',')}-${now}`,
      kind: 'scDel',
      roomId: toNumber(data.room_id, fallbackRoomId),
      timestamp: now,
      uid: 0,
      uname: '',
      guardLevel: 0,
      msg: ids.map(String).join(','),
      raw: packet,
    }
  }

  if (cmd === 'LIVE_OPEN_PLATFORM_GUARD' && data) {
    const userInfo = asRecord(data.user_info)
    return {
      id: toString(data.msg_id) || `open-guard-${now}-${Math.random().toString(36).slice(2, 8)}`,
      kind: 'guard',
      roomId: toNumber(data.room_id, fallbackRoomId),
      timestamp: toNumber(data.timestamp, Math.floor(now / 1000)) * 1000,
      uid: toNumber(userInfo?.uid),
      openId: toString(userInfo?.open_id) || undefined,
      uname: toString(userInfo?.uname, '舰长'),
      uface: toString(userInfo?.uface) || undefined,
      guardLevel: toGuardLevel(data.guard_level),
      num: toNumber(data.guard_num, 1),
      price: toNumber(data.price) / 1000,
      raw: packet,
    }
  }

  if (cmd === 'LIVE_OPEN_PLATFORM_LIKE' && data) {
    return {
      id: toString(data.msg_id) || `open-like-${now}-${Math.random().toString(36).slice(2, 8)}`,
      kind: 'like',
      roomId: toNumber(data.room_id, fallbackRoomId),
      timestamp: toNumber(data.timestamp, Math.floor(now / 1000)) * 1000,
      uid: toNumber(data.uid),
      openId: toString(data.open_id) || undefined,
      uname: toString(data.uname, '观众'),
      uface: toString(data.uface) || undefined,
      guardLevel: 0,
      num: toNumber(data.like_count, 1),
      msg: toString(data.like_text),
      raw: packet,
    }
  }

  if (cmd.startsWith('DANMU_MSG') && Array.isArray(root.info)) {
    const info = root.info
    const meta = Array.isArray(info[0]) ? info[0] : []
    const user = Array.isArray(info[2]) ? info[2] : []
    const medal = Array.isArray(info[3]) ? info[3] : []
    const msg = toString(info[1])
    const uid = toNumber(user[0])
    const uname = toString(user[1], '观众')
    const ts = toNumber(meta[4], now)
    const extraObj = asRecord(meta[13])
    return {
      id: `dm-${uid}-${ts}-${msg.slice(0, 12)}`,
      kind: 'danmaku',
      roomId: fallbackRoomId,
      timestamp: ts,
      uid,
      uname,
      guardLevel: toGuardLevel(info[7]),
      fansMedalLevel: toNumber(medal[0]) || undefined,
      fansMedalName: toString(medal[1]) || undefined,
      fansMedalWearing: Boolean(medal[11]),
      isAdmin: Boolean(user[2]),
      msg,
      emojiUrl: toString(extraObj?.url) || undefined,
      raw: packet,
    }
  }

  if (cmd === 'SEND_GIFT' && data) {
    return {
      id: toString(data.tid) || `gift-${toNumber(data.uid)}-${now}`,
      kind: 'gift',
      roomId: fallbackRoomId,
      timestamp: toNumber(data.timestamp, Math.floor(now / 1000)) * 1000,
      uid: toNumber(data.uid),
      uname: toString(data.uname, '观众'),
      uface: toString(data.face) || undefined,
      guardLevel: toGuardLevel(data.guard_level),
      giftId: toNumber(data.giftId),
      giftName: toString(data.giftName, '礼物'),
      num: toNumber(data.num, 1),
      ...giftAmounts(data, toNumber(data.num, 1), data.coin_type === 'gold' ? toNumber(data.total_coin) / 1000 : 0),
      raw: packet,
    }
  }

  if (cmd === 'SUPER_CHAT_MESSAGE' && data) {
    const userInfo = asRecord(data.user_info)
    return {
      id: `sc-${toNumber(data.id, now)}`,
      kind: 'sc',
      roomId: fallbackRoomId,
      timestamp: toNumber(data.start_time, Math.floor(now / 1000)) * 1000,
      uid: toNumber(data.uid),
      uname: toString(userInfo?.uname, '观众'),
      uface: toString(userInfo?.face) || undefined,
      guardLevel: toGuardLevel(userInfo?.guard_level),
      msg: toString(data.message),
      price: toNumber(data.price),
      scDuration: toNumber(data.time, 60),
      scBgColor: toString(data.background_bottom_color) || undefined,
      scHeaderColor: toString(data.background_color) || undefined,
      raw: packet,
    }
  }

  if (cmd === 'GUARD_BUY' && data) {
    return {
      id: `guard-${toNumber(data.uid)}-${toNumber(data.start_time, now)}`,
      kind: 'guard',
      roomId: fallbackRoomId,
      timestamp: toNumber(data.start_time, Math.floor(now / 1000)) * 1000,
      uid: toNumber(data.uid),
      uname: toString(data.username, '舰长'),
      guardLevel: toGuardLevel(data.guard_level),
      num: toNumber(data.num, 1),
      price: toNumber(data.price) / 1000,
      raw: packet,
    }
  }

  return null
}
