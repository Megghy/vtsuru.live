import { getDefaultRealtimeBus } from '@vtsuru/api'

import type { EmitAutoActionEvent } from './autoActionQueueEvents'
import { TriggerType, type CheckInConfig, type AutoActionItem } from './types'

function fields(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null
    ? Object.fromEntries(Object.entries(value).map(([key, entry]) => [key.toLowerCase(), entry]))
    : {}
}

function remember<T>(seen: Set<T>, key: T) {
  if (seen.has(key)) return false
  seen.add(key)
  if (seen.size > 256) seen.delete(seen.values().next().value!)
  return true
}

export function watchPointOrders(ownerId: number, emit: EmitAutoActionEvent) {
  const seen = new Set<number>()
  return getDefaultRealtimeBus().subscribe(
    `user:events:${ownerId}`,
    'PointOrderRedeemed',
    (payload) => {
      const order = fields(payload)
      const orderId = Number(order.orderid)
      if (!Number.isInteger(orderId) || orderId <= 0 || !remember(seen, orderId)) return
      const buyerName = String(order.buyername ?? '观众')
      const buyerUid = Number(order.buyeruid ?? 0)
      const buyerOpenId = String(order.buyeropenid ?? '')
      const point = Number(order.point ?? 0)
      const selectedSubItems = Array.isArray(order.selectedsubitems) ? order.selectedsubitems : []
      emit(TriggerType.POINT_REDEEM, {
        uid: buyerUid,
        uname: buyerName,
        openId: buyerOpenId,
        pointOrder: {
          orderId,
          goodsId: Number(order.goodsid ?? 0),
          goodsName: String(order.goodsname ?? ''),
          goodsType: Number(order.goodstype ?? 0),
          count: Number(order.count ?? 1),
          point,
          isFree: Boolean(order.isfree ?? point <= 0),
          buyerName,
          buyerUid,
          buyerOpenId,
          remark: String(order.remark ?? ''),
          selectedSubItems,
          subItems: selectedSubItems.join('、'),
          timestamp: Number(order.timestamp ?? Date.now()),
        },
      })
    },
  )
}

export function watchCheckInResults(
  ownerId: number,
  getSettings: () => { config: CheckInConfig; liveStartedAt: number | null },
  reply: (action: AutoActionItem, source: Record<string, unknown>) => void,
) {
  const seen = new Set<string>()
  return getDefaultRealtimeBus().subscribe(`user:events:${ownerId}`, 'CheckInResult', (payload) => {
    const result = fields(payload)
    const event = fields(result.event)
    const { config, liveStartedAt } = getSettings()
    if (!config.enabled || !config.sendReply || !Object.keys(event).length) return

    const success = result.success === true || result.status === 0 || result.status === 'Success'
    const duplicate =
      result.isduplicate === true || result.status === 1 || result.status === 'Duplicate'
    const uid = Number(event.uid ?? 0)
    const uname = String(event.uname ?? '')
    const openId = String(event.openid ?? event.open_id ?? event.ouid ?? '')
    const timestamp = Number(result.timestamp ?? Date.now())
    const elapsed = liveStartedAt === null ? Infinity : timestamp - liveStartedAt
    const earlyBird = config.earlyBird.enabled && elapsed >= 0 && elapsed < 30 * 60_000
    const action = success
      ? earlyBird
        ? config.earlyBird.successAction
        : config.successAction
      : duplicate
        ? config.cooldownAction
        : undefined
    if (!action?.enabled || !remember(seen, `${timestamp}/${uid}/${openId}/${uname}/${success}`))
      return

    reply(action, {
      uid,
      uname,
      openId,
      msg: String(event.msg ?? ''),
      checkin: {
        points: Number(result.points ?? 0),
        consecutiveDays: Number(result.consecutivedays ?? 0),
        todayRank: Number(result.todayrank ?? 0),
        time: new Date(timestamp).toLocaleString('zh-CN'),
      },
    })
  })
}
