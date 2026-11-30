import type { EventModel } from '@/api/client-types'
import { EventDataTypes, GuardLevel } from '@/api/generated/model'
import { GuidUtils } from '@/shared/utils'

import type {
  GiftEntry,
  GiftWindowSettings,
  OnlineGuardEntry,
  OnlineViewerEntry,
  RankEntry,
  ThankSummaryItem,
  UserActivityState,
} from './giftWindowTypes'

export interface UserIdentityLike {
  id: string
  uid?: number
  uname?: string
}

export interface ThankSections {
  ranked: RankEntry[]
  guards: OnlineGuardEntry[]
  viewers: OnlineViewerEntry[]
}

const PASSIVE_ONLINE_ACTION = '在线黑听'

export function getGuardLevelLabel(level: GuardLevel): string {
  switch (level) {
    case GuardLevel.Zongdu:
      return '总督'
    case GuardLevel.Tidu:
      return '提督'
    case GuardLevel.Jianzhang:
      return '舰长'
    default:
      return ''
  }
}

export function extractUid(id: string, uid?: number): number {
  if (uid && uid > 0) return uid
  if (id && GuidUtils.isGuidFromUserId(id)) return GuidUtils.guidToLong(id)
  if (/^[1-9]\d*$/.test(id)) {
    const parsed = Number(id)
    if (Number.isSafeInteger(parsed)) return parsed
  }
  return 0
}

function normalizeUname(uname?: string, id?: string, uid?: number): string {
  const trimmed = (uname || '').trim()
  if (!trimmed) return ''
  if (id && trimmed === `用户${id}`) return ''
  if (uid && uid > 0 && trimmed === `用户${uid}`) return ''
  return trimmed.toLowerCase()
}

export function isSameUser(a: UserIdentityLike, b: UserIdentityLike): boolean {
  if (a.id && b.id && a.id === b.id) return true
  const uidA = extractUid(a.id, a.uid)
  const uidB = extractUid(b.id, b.uid)
  if (uidA > 0 && uidB > 0) return uidA === uidB

  // OpenLive 仅提供 open_id（uid=0），高能榜仅提供数字 uid；单侧缺 uid 时以 B 站全局唯一的昵称归并
  const nameA = normalizeUname(a.uname, a.id, uidA)
  const nameB = normalizeUname(b.uname, b.id, uidB)
  return Boolean(nameA && nameB && nameA === nameB)
}

export function createIdentityMatcher(items?: Iterable<UserIdentityLike>) {
  const ids = new Set<string>()
  const uids = new Set<number>()
  const allUnames = new Set<string>()
  const zeroUidUnames = new Set<string>()

  function add(item: UserIdentityLike) {
    if (item.id) ids.add(item.id)
    const uid = extractUid(item.id, item.uid)
    if (uid > 0) uids.add(uid)
    const name = normalizeUname(item.uname, item.id, uid)
    if (name) {
      allUnames.add(name)
      if (uid === 0) zeroUidUnames.add(name)
    }
  }

  function has(item: UserIdentityLike): boolean {
    if (item.id && ids.has(item.id)) return true
    const uid = extractUid(item.id, item.uid)
    const name = normalizeUname(item.uname, item.id, uid)
    if (uid > 0) {
      return uids.has(uid) || Boolean(name && zeroUidUnames.has(name))
    }
    return Boolean(name && allUnames.has(name))
  }

  if (items) {
    for (const item of items) add(item)
  }

  return { add, has }
}

function pickHigherGuardLevel(a: GuardLevel, b: GuardLevel): GuardLevel {
  if (a > 0 && b > 0) return Math.min(a, b) as GuardLevel
  return a > 0 ? a : b
}

function pickPreferredUname(
  primary: string,
  primaryId: string,
  primaryUid: number,
  fallback: string,
  fallbackId: string,
  fallbackUid: number,
): string {
  const primaryReal = normalizeUname(primary, primaryId, primaryUid)
  const fallbackReal = normalizeUname(fallback, fallbackId, fallbackUid)
  if (primaryReal) return primary
  if (fallbackReal) return fallback
  return primary || fallback
}

function pickCanonicalId(existing: UserIdentityLike, incoming: UserIdentityLike): string {
  const existingIsOpenId = Boolean(existing.id) && extractUid(existing.id) === 0
  const incomingIsOpenId = Boolean(incoming.id) && extractUid(incoming.id) === 0
  if (existingIsOpenId && !incomingIsOpenId) return existing.id
  if (incomingIsOpenId && !existingIsOpenId) return incoming.id
  if (GuidUtils.isGuidFromUserId(incoming.id) && !GuidUtils.isGuidFromUserId(existing.id)) return incoming.id
  return existing.id || incoming.id
}

function pickPreferredAction(existing: UserActivityState, incoming: UserActivityState): string {
  const existingPassive = !existing.lastAction || existing.lastAction === PASSIVE_ONLINE_ACTION
  const incomingPassive = !incoming.lastAction || incoming.lastAction === PASSIVE_ONLINE_ACTION
  if (!existingPassive && incomingPassive) return existing.lastAction
  if (existingPassive && !incomingPassive) return incoming.lastAction
  return incoming.lastActiveTime >= existing.lastActiveTime ? incoming.lastAction : existing.lastAction
}

function mergeUserActivity(existing: UserActivityState, incoming: UserActivityState): UserActivityState {
  const canonicalId = pickCanonicalId(existing, incoming)
  const uid = extractUid(incoming.id, incoming.uid) || extractUid(existing.id, existing.uid)
  const guardLevel = pickHigherGuardLevel(existing.guardLevel, incoming.guardLevel)
  const isFormerGuard = guardLevel === GuardLevel.None && Boolean(existing.isFormerGuard || incoming.isFormerGuard)
  const incomingNewer = incoming.lastActiveTime >= existing.lastActiveTime

  const uname = incomingNewer
    ? pickPreferredUname(incoming.uname, incoming.id, uid, existing.uname, existing.id, uid)
    : pickPreferredUname(existing.uname, existing.id, uid, incoming.uname, incoming.id, uid)

  return {
    id: canonicalId,
    uid,
    uname: uname || `用户${uid || canonicalId}`,
    uface: incomingNewer ? incoming.uface || existing.uface : existing.uface || incoming.uface,
    guardLevel,
    isFormerGuard,
    medalName: incoming.medalName || existing.medalName,
    medalLevel: Math.max(existing.medalLevel || 0, incoming.medalLevel || 0) || undefined,
    score: Math.max(existing.score || 0, incoming.score || 0),
    lastActiveTime: Math.max(existing.lastActiveTime || 0, incoming.lastActiveTime || 0),
    lastAction: pickPreferredAction(existing, incoming),
  }
}

export function findMatchingUserEntry<T extends UserIdentityLike>(
  map: Map<string, T>,
  target: UserIdentityLike,
): [string, T] | undefined {
  const direct = map.get(target.id)
  if (direct) return [target.id, direct]
  for (const entry of map.entries()) {
    if (isSameUser(entry[1], target)) return entry
  }
  return undefined
}

export function upsertUserActivity(
  map: Map<string, UserActivityState>,
  incoming: UserActivityState,
): UserActivityState {
  const matched = findMatchingUserEntry(map, incoming)
  if (!matched) {
    const normalized: UserActivityState = {
      ...incoming,
      uid: extractUid(incoming.id, incoming.uid),
    }
    map.set(normalized.id, normalized)
    return normalized
  }

  const [existingKey, existing] = matched
  const merged = mergeUserActivity(existing, incoming)
  if (existingKey !== merged.id) map.delete(existingKey)
  map.set(merged.id, merged)
  return merged
}

function dedupeUserActivities(userActivityMap: Map<string, UserActivityState>): UserActivityState[] {
  const merged: UserActivityState[] = []
  for (const act of userActivityMap.values()) {
    const idx = merged.findIndex((item) => isSameUser(item, act))
    if (idx === -1) {
      merged.push({ ...act, uid: extractUid(act.id, act.uid) })
    } else {
      merged[idx] = mergeUserActivity(merged[idx], act)
    }
  }
  return merged
}

export function isUserOnlineByThreshold(lastActiveTime: number, onlineThresholdMinutes: number): boolean {
  if (!lastActiveTime) return false
  const thresholdMs = (onlineThresholdMinutes || 20) * 60 * 1000
  return Date.now() - lastActiveTime <= thresholdMs
}

export function sortGiftEntries(list: GiftEntry[], settings: GiftWindowSettings): GiftEntry[] {
  const copy = [...list]
  switch (settings.sortBy) {
    case 'price':
      copy.sort((a, b) => b.totalPrice - a.totalPrice)
      break
    case 'num':
      copy.sort((a, b) => b.totalNum - a.totalNum)
      break
    default:
      copy.sort((a, b) => b.lastUpdateTime - a.lastUpdateTime)
      break
  }
  if (settings.reverseOrder) copy.reverse()
  return copy
}

export function buildRankedList(
  rankMap: Map<string, RankEntry>,
  userActivityMap: Map<string, UserActivityState>,
  settings: GiftWindowSettings,
): RankEntry[] {
  const activities = dedupeUserActivities(userActivityMap)
  const dedupedRank: RankEntry[] = []

  for (const item of rankMap.values()) {
    const uid = extractUid(item.id, item.uid)
    const act = activities.find((a) => isSameUser(a, { ...item, uid }))
    const lastActive = Math.max(item.lastActiveTime || 0, act?.lastActiveTime || 0)
    const guardLevel = pickHigherGuardLevel(item.guardLevel, act?.guardLevel ?? GuardLevel.None)
    const enriched: RankEntry = {
      ...item,
      uid: uid || act?.uid || 0,
      uface: item.uface || act?.uface || '',
      guardLevel,
      lastActiveTime: lastActive,
      isOnline: isUserOnlineByThreshold(lastActive, settings.onlineThresholdMinutes),
    }

    const existingIdx = dedupedRank.findIndex((r) => isSameUser(r, enriched))
    if (existingIdx === -1) {
      dedupedRank.push(enriched)
    } else {
      const prev = dedupedRank[existingIdx]
      const totalPaid = Math.max(prev.totalPaid, enriched.totalPaid)
      const score = Math.max(prev.score, enriched.score)
      const mergedActive = Math.max(prev.lastActiveTime, enriched.lastActiveTime)
      dedupedRank[existingIdx] = {
        ...prev,
        id: pickCanonicalId(prev, enriched),
        uid: prev.uid || enriched.uid,
        uname: prev.uname || enriched.uname,
        uface: prev.uface || enriched.uface,
        totalPaid,
        score,
        guardLevel: pickHigherGuardLevel(prev.guardLevel, enriched.guardLevel),
        lastActiveTime: mergedActive,
        isOnline: isUserOnlineByThreshold(mergedActive, settings.onlineThresholdMinutes),
      }
    }
  }

  return dedupedRank.toSorted((a, b) => b.score - a.score).slice(0, settings.rankDisplayCount || 50)
}

export function buildOnlineGuardList(
  rankMap: Map<string, RankEntry>,
  userActivityMap: Map<string, UserActivityState>,
  rankedList: RankEntry[],
  onlineThresholdMinutes: number,
): OnlineGuardEntry[] {
  const activities = dedupeUserActivities(userActivityMap)
  const list: OnlineGuardEntry[] = []

  for (const act of activities) {
    if (act.guardLevel > 0 && isUserOnlineByThreshold(act.lastActiveTime, onlineThresholdMinutes)) {
      const rankEntry = findMatchingUserEntry(rankMap, act)?.[1]
      const rankIdx = rankedList.findIndex((r) => isSameUser(r, act))
      list.push({
        id: act.id,
        uid: act.uid,
        uname: act.uname,
        uface: act.uface || rankEntry?.uface || '',
        guardLevel: pickHigherGuardLevel(act.guardLevel, rankEntry?.guardLevel ?? GuardLevel.None),
        lastActiveTime: act.lastActiveTime,
        lastAction: act.lastAction,
        totalPaid: rankEntry?.totalPaid || 0,
        rankIndex: rankIdx >= 0 ? rankIdx + 1 : undefined,
      })
    }
  }

  list.sort((a, b) => (a.guardLevel !== b.guardLevel ? a.guardLevel - b.guardLevel : b.lastActiveTime - a.lastActiveTime))
  return list
}

export function buildThankSummaryList(
  ranked: RankEntry[],
  onlineGuards: OnlineGuardEntry[],
): ThankSummaryItem[] {
  const rankedMatcher = createIdentityMatcher(ranked)
  const items: ThankSummaryItem[] = ranked.map((r, idx) => ({
    id: r.id,
    uid: r.uid,
    uname: r.uname,
    uface: r.uface,
    totalPaid: r.totalPaid,
    guardLevel: r.guardLevel,
    isOnline: r.isOnline,
    lastActiveTime: r.lastActiveTime,
    isTopRank: true,
    rankIndex: idx + 1,
    isGuardOnly: false,
  }))

  for (const g of onlineGuards) {
    if (rankedMatcher.has(g)) continue
    items.push({
      id: g.id,
      uid: g.uid,
      uname: g.uname,
      uface: g.uface,
      totalPaid: g.totalPaid,
      guardLevel: g.guardLevel,
      isOnline: true,
      lastActiveTime: g.lastActiveTime,
      isTopRank: false,
      isGuardOnly: true,
    })
  }

  return items
}

export function buildOnlineViewerList(
  userActivityMap: Map<string, UserActivityState>,
  onlineThresholdMinutes: number,
): OnlineViewerEntry[] {
  const activities = dedupeUserActivities(userActivityMap)
  const list: OnlineViewerEntry[] = []
  const now = Date.now()
  const thresholdMs = (onlineThresholdMinutes || 20) * 60 * 1000

  for (const act of activities) {
    const isOnline = now - act.lastActiveTime < thresholdMs
    if (!isOnline && act.lastAction === PASSIVE_ONLINE_ACTION) continue
    list.push({
      id: act.id,
      uid: act.uid,
      uname: act.uname,
      uface: act.uface,
      guardLevel: act.guardLevel,
      isFormerGuard: Boolean(act.isFormerGuard),
      medalName: act.medalName,
      medalLevel: act.medalLevel,
      score: act.score,
      isOnline,
      lastActiveTime: act.lastActiveTime,
      lastAction: act.lastAction,
    })
  }

  list.sort((a, b) => {
    if (a.guardLevel > 0 && b.guardLevel > 0) {
      if (a.guardLevel !== b.guardLevel) return a.guardLevel - b.guardLevel
    } else if (a.guardLevel > 0) {
      return -1
    } else if (b.guardLevel > 0) {
      return 1
    }

    if (a.isFormerGuard !== b.isFormerGuard) return a.isFormerGuard ? -1 : 1
    const medalDiff = (b.medalLevel || 0) - (a.medalLevel || 0)
    if (medalDiff !== 0) return medalDiff
    return b.lastActiveTime - a.lastActiveTime
  })

  return list
}

export function buildThankSections(
  ranked: RankEntry[],
  onlineGuards: OnlineGuardEntry[],
  onlineViewers: OnlineViewerEntry[],
  dedupe = true,
): ThankSections {
  if (!dedupe) {
    return {
      ranked: [...ranked],
      guards: [...onlineGuards],
      viewers: [...onlineViewers],
    }
  }

  const seen = createIdentityMatcher(ranked)
  const guards: OnlineGuardEntry[] = []
  for (const g of onlineGuards) {
    if (seen.has(g)) continue
    seen.add(g)
    guards.push(g)
  }

  const viewers: OnlineViewerEntry[] = []
  for (const v of onlineViewers) {
    if (seen.has(v)) continue
    seen.add(v)
    viewers.push(v)
  }

  return {
    ranked: [...ranked],
    guards,
    viewers,
  }
}

export function formatThankCopyText(sections: ThankSections, dedupe = true): string {
  const { ranked, guards, viewers } = sections
  const lines: string[] = []

  lines.push(`【本场打赏贡献榜 Top ${ranked.length}】`)
  if (ranked.length === 0) {
    lines.push('(暂无打赏记录)')
  } else {
    ranked.forEach((r, idx) => {
      const guardStr = r.guardLevel > 0 ? ` [${getGuardLevelLabel(r.guardLevel)}]` : ''
      const onlineStr = r.isOnline ? ' (在场)' : ''
      lines.push(`${idx + 1}. ${r.uname} - ¥${r.score}${guardStr}${onlineStr}`)
    })
  }

  if (!dedupe || guards.length > 0) {
    lines.push('')
    lines.push(
      dedupe
        ? `【其他在场大航海 (共 ${guards.length} 人)】`
        : `【在场大航海名单 (共 ${guards.length} 人)】`,
    )
    if (guards.length === 0) {
      lines.push('(暂无在场大航海记录)')
    } else {
      guards.forEach((g) => {
        lines.push(`- ${g.uname} [${getGuardLevelLabel(g.guardLevel)}] (${g.lastAction})`)
      })
    }
  }

  if (!dedupe || viewers.length > 0) {
    lines.push('')
    lines.push(
      dedupe
        ? `【其他在场陪伴与在线观众 (共 ${viewers.length} 人)】`
        : `【在场陪伴与在线观众 (共 ${viewers.length} 人)】`,
    )
    if (viewers.length === 0) {
      lines.push('(暂无在线观众数据)')
    } else {
      viewers.forEach((v) => {
        const formerStr = v.isFormerGuard ? ' [老舰长]' : ''
        const medalStr = v.medalLevel ? ` [${v.medalName || '粉丝'} Lv.${v.medalLevel}]` : ''
        lines.push(`- ${v.uname}${formerStr}${medalStr} (${v.lastAction})`)
      })
    }
  }

  return lines.join('\n')
}

export function createMockGiftEvent(): EventModel {
  const types = [EventDataTypes.Gift, EventDataTypes.SC, EventDataTypes.Guard]
  const t = types[Math.floor(Math.random() * types.length)]
  const gifts = ['小花花', '辣条', '能量饮料', '小星星', '告白气球']
  const mockUid = Math.floor(Math.random() * 100000) + 1
  const guardLevel =
    t === EventDataTypes.Guard
      ? [GuardLevel.Zongdu, GuardLevel.Tidu, GuardLevel.Jianzhang][Math.floor(Math.random() * 3)]
      : GuardLevel.None

  const priceYuan =
    t === EventDataTypes.SC
      ? [30, 50, 100, 500][Math.floor(Math.random() * 4)]
      : t === EventDataTypes.Guard
        ? guardLevel === GuardLevel.Zongdu
          ? 19998
          : guardLevel === GuardLevel.Tidu
            ? 1998
            : 198
        : [0.1, 1, 5, 19.9][Math.floor(Math.random() * 4)]

  return {
    type: t,
    uid: mockUid,
    uname: `测试用户${Math.floor(Math.random() * 100)}`,
    uface: 'https://i0.hdslb.com/bfs/face/member/noface.jpg',
    msg:
      t === EventDataTypes.Guard
        ? `开通了${getGuardLevelLabel(guardLevel)}`
        : t === EventDataTypes.SC
          ? '感谢主播！'
          : gifts[Math.floor(Math.random() * gifts.length)],
    num: t === EventDataTypes.Gift ? Math.floor(Math.random() * 20) + 1 : 1,
    price: priceYuan,
    guard_level: guardLevel,
    open_id: '',
    time: Date.now(),
    fans_medal_level: 0,
    fans_medal_name: '',
    fans_medal_wearing_status: false,
    ouid: GuidUtils.numToGuid(mockUid),
  }
}
