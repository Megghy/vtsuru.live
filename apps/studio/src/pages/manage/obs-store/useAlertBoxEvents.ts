import { useRealtimeTopic } from '@vtsuru/api'

function fields(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null
    ? Object.fromEntries(Object.entries(value).map(([key, entry]) => [key.toLowerCase(), entry]))
    : {}
}

export function useAlertBoxEvents(
  topic: string | null,
  sendAction: (action: Record<string, unknown>) => void,
) {
  useRealtimeTopic(topic, 'PointOrderRedeemed', (value) => {
    const order = fields(value)
    const orderId = Number(order.orderid)
    if (!Number.isInteger(orderId) || orderId <= 0) return
    const items = Array.isArray(order.selectedsubitems) ? order.selectedsubitems.join(' / ') : ''
    const remark = String(order.remark ?? '').trim()
    sendAction({
      type: 'TRIGGER_ALERT',
      payload: {
        id: `point:${orderId}`,
        kind: 'point_redeem',
        user: String(order.buyername ?? '站内观众'),
        item: String(order.goodsname ?? '积分商品'),
        count: Number(order.count ?? 1),
        price: Number(order.point ?? 0),
        extra: [items, remark && `备注：${remark}`].filter(Boolean).join(' · '),
        timestamp: Number(order.timestamp ?? Date.now()),
      },
    })
  })

  useRealtimeTopic(topic, 'CheckInResult', (value) => {
    const result = fields(value)
    if (result.success !== true && result.status !== 0 && result.status !== 'Success') return
    const user = fields(result.event)
    if (!Object.keys(user).length) return
    const name = String(user.uname ?? '签到观众')
    const time = Number(result.timestamp ?? Date.now())
    const rank = Number(result.todayrank ?? 0)
    const days = Number(result.consecutivedays ?? 1)
    sendAction({
      type: 'TRIGGER_ALERT',
      payload: {
        id: `checkin:${user.open_id || user.uid || name}:${time}`,
        kind: 'checkin',
        user: name,
        avatar: String(user.uface ?? ''),
        item: '弹幕签到',
        count: 1,
        price: Number(result.points ?? 0),
        extra: `连续签到 ${days} 天${rank > 0 ? ` · 今日第 ${rank} 名` : ''}`,
        timestamp: time,
      },
    })
  })
}
