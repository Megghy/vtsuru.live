import type { ResponseLiveRankingEntryModel } from '@vtsuru/api/generated'
import type { DanmakuEventModel } from '@vtsuru/danmaku'

export interface OnlineGoldUser {
  uid: number
  name: string
  score: number
  guard_level: number
  face?: string
  medal_info?: { guard_level: number; medal_level: number; medal_name: string }
}

export interface GiftViewer {
  id: string
  uid: number
  name: string
  face?: string
  guardLevel: number
  formerGuard: boolean
  medal?: string
  medalLevel: number
  timestamp: number
  action: string
  passive: boolean
}

interface RankedViewer extends GiftViewer {
  totalPaid: number
  online: boolean
}

const actions: Partial<Record<DanmakuEventModel['kind'], string>> = {
  danmaku: '发弹幕',
  enter: '进入直播间',
  like: '点赞',
  gift: '送出礼物',
  sc: '发送 SC',
  guard: '开通大航海',
}

export function eventViewer(event: DanmakuEventModel): GiftViewer | undefined {
  const action = actions[event.kind]
  const id = event.uid > 0 ? String(event.uid) : event.openId
  if (!action || !id) return
  return {
    id,
    uid: event.uid,
    name: event.uname,
    face: event.uface,
    guardLevel: event.guardLevel,
    formerGuard: false,
    medal: event.fansMedalName,
    medalLevel: event.fansMedalLevel ?? 0,
    timestamp: event.timestamp,
    action,
    passive: false,
  }
}

export function goldViewer(user: OnlineGoldUser, timestamp: number): GiftViewer {
  return {
    id: String(user.uid),
    uid: user.uid,
    name: user.name || `用户${user.uid}`,
    face: user.face,
    guardLevel: user.guard_level,
    formerGuard: user.guard_level === 0 && (user.medal_info?.guard_level ?? 0) > 0,
    medal: user.medal_info?.medal_name,
    medalLevel: user.medal_info?.medal_level ?? 0,
    timestamp,
    action: '在线黑听',
    passive: true,
  }
}

function viewerUid(id: string): number {
  if (/^\d+$/.test(id)) return Number(id)
  const match = /^00000000-0000-0000-([\da-f]{4})-([\da-f]{12})$/i.exec(id)
  if (!match) return 0
  const bytes = (match[1]! + match[2]!).match(/../g)!
  const uid = Number.parseInt(bytes.toReversed().join(''), 16)
  return Number.isSafeInteger(uid) ? uid : 0
}

function sameViewer(a: Pick<GiftViewer, 'id' | 'uid' | 'name'>, b: GiftViewer): boolean {
  if (a.id && a.id === b.id) return true
  if (a.uid > 0 && b.uid > 0) return a.uid === b.uid
  const name = a.name.trim().toLowerCase()
  return Boolean(name && !/^用户\d+$/.test(name) && name === b.name.trim().toLowerCase())
}

export function mergeGiftViewer(previous: GiftViewer, incoming: GiftViewer): GiftViewer {
  const latest = previous.timestamp > incoming.timestamp ? previous : incoming
  const other = latest === previous ? incoming : previous
  const identified = incoming.uid > 0 ? incoming : previous
  return {
    ...latest,
    id: identified.id,
    uid: identified.uid,
    face: latest.face || other.face,
    action: latest.passive && !other.passive ? other.action : latest.action,
    passive: latest.passive && other.passive,
    guardLevel: latest.passive ? latest.guardLevel : latest.guardLevel || other.guardLevel,
    formerGuard: previous.formerGuard || incoming.formerGuard || other.guardLevel > 0,
    medal: latest.medal || other.medal,
    medalLevel: latest.medalLevel || other.medalLevel,
  }
}

export function buildGiftThanks(
  entries: ResponseLiveRankingEntryModel[],
  activity: Iterable<GiftViewer>,
  {
    since,
    cutoff,
    dedupe,
    limit,
  }: { since: number; cutoff: number; dedupe: boolean; limit: number },
) {
  const viewers: GiftViewer[] = []
  for (const viewer of activity) {
    if (viewer.timestamp < since || (viewer.passive && viewer.timestamp < cutoff)) continue
    const at = viewers.findIndex((seen) => sameViewer(seen, viewer))
    if (at < 0) viewers.push(viewer)
    else viewers[at] = mergeGiftViewer(viewers[at]!, viewer)
  }

  const ranking: RankedViewer[] = entries
    .toSorted((a, b) => b.totalPaid - a.totalPaid)
    .slice(0, limit)
    .map((entry) => {
      const id = entry.ouId || entry.uName
      const uid = viewerUid(id)
      const onlineViewer = viewers.find((viewer) =>
        sameViewer({ id, uid, name: entry.uName }, viewer),
      )
      return {
        ...onlineViewer,
        id,
        uid: uid || onlineViewer?.uid || 0,
        name: entry.uName,
        face: entry.uFace || onlineViewer?.face,
        guardLevel: onlineViewer?.guardLevel ?? 0,
        formerGuard: onlineViewer?.formerGuard ?? false,
        medalLevel: onlineViewer?.medalLevel ?? 0,
        timestamp: onlineViewer?.timestamp ?? 0,
        action: onlineViewer?.action ?? '',
        passive: onlineViewer?.passive ?? false,
        totalPaid: entry.totalPaid,
        online: (onlineViewer?.timestamp ?? 0) >= cutoff,
      }
    })

  viewers.sort(
    (a, b) =>
      (a.guardLevel || 4) - (b.guardLevel || 4) ||
      Number(b.formerGuard) - Number(a.formerGuard) ||
      b.medalLevel - a.medalLevel ||
      b.timestamp - a.timestamp,
  )
  const guards = viewers.filter((viewer) => viewer.guardLevel > 0 && viewer.timestamp >= cutoff)
  const sections = { ranking, guards, audience: viewers }
  return dedupe ? dedupeGiftThanks(sections) : sections
}

export function dedupeGiftThanks(sections: {
  ranking: RankedViewer[]
  guards: GiftViewer[]
  audience: GiftViewer[]
}) {
  const { ranking } = sections
  const guards = sections.guards.filter(
    (viewer) => !ranking.some((entry) => sameViewer(entry, viewer)),
  )
  const audience = sections.audience.filter(
    (viewer) => !ranking.some((entry) => sameViewer(entry, viewer)) && !guards.includes(viewer),
  )
  return { ranking, guards, audience }
}

export function giftThankSummary({ ranking, guards }: ReturnType<typeof buildGiftThanks>) {
  return [
    ...ranking,
    ...guards.filter((viewer) => !ranking.some((entry) => sameViewer(entry, viewer))),
  ]
}

export function giftGuardLabel(level: number): string | undefined {
  return [undefined, '总督', '提督', '舰长'][level]
}

export function formatGiftThanks(
  { ranking, guards, audience }: ReturnType<typeof buildGiftThanks>,
  hideIncome: boolean,
  dedupe: boolean,
): string {
  const sections = [
    [
      `【本场打赏贡献榜 Top ${ranking.length}】`,
      ...ranking.map((viewer, index) => {
        const amount = hideIncome ? '' : ` - ¥${viewer.totalPaid}`
        const guard = viewer.guardLevel ? ` [${giftGuardLabel(viewer.guardLevel)}]` : ''
        return `${index + 1}. ${viewer.name}${amount}${guard}${viewer.online ? ' (在场)' : ''}`
      }),
    ],
  ]
  if (guards.length || !dedupe) {
    sections.push([
      `【${dedupe ? '其他' : ''}在场大航海 (${guards.length} 人)】`,
      ...guards.map(
        (viewer) => `- ${viewer.name} [${giftGuardLabel(viewer.guardLevel)}] (${viewer.action})`,
      ),
    ])
  }
  if (audience.length || !dedupe) {
    sections.push([
      `【${dedupe ? '其他' : ''}在场陪伴与在线观众 (${audience.length} 人)】`,
      ...audience.map((viewer) => {
        const former = viewer.formerGuard && !viewer.guardLevel ? ' [老舰长]' : ''
        const medal = viewer.medalLevel
          ? ` [${viewer.medal || '粉丝'} Lv.${viewer.medalLevel}]`
          : ''
        return `- ${viewer.name}${former}${medal} (${viewer.action})`
      }),
    ])
  }
  return sections.map((section) => section.join('\n')).join('\n\n')
}
