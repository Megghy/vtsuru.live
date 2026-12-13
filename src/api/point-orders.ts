import type { PointOrderStatus, ResponsePointOrder2OwnerModel } from '@/api/generated/model'
import {
  postApiOrgOrgIdPointsOrdersExpress,
  postApiOrgOrgIdPointsOrdersStatus,
} from '@/api/generated/org/org'
import {
  getApiPointGetOrders,
  postApiPointBatchUpdateExpress,
  postApiPointBatchUpdateOrderStatus,
  postApiPointUpdateOrderExpress,
} from '@/api/generated/point/point'
import { unwrapOk } from '@/api/query'
import { getOrgPointOrdersPaged, postOrgBatchUpdateExpress } from '@/apps/org/api'

export type PointOrderScope =
  | { kind: 'owner' }
  | { kind: 'org'; orgId: number; streamerId?: number; customer?: number; from?: number; to?: number }

export type OrgOrderItem = ResponsePointOrder2OwnerModel & {
  streamerName?: string | null
}

export async function fetchOwnerOrders(scope: PointOrderScope): Promise<OrgOrderItem[]> {
  if (scope.kind === 'owner') {
    return unwrapOk(await getApiPointGetOrders(), '获取订单失败') as OrgOrderItem[]
  }

  // 分页拉取全部匹配的组织订单（最多拉取 4 页 = 2000 笔，避免旧版默认 20 条截断）
  const pageSize = 500
  const all: OrgOrderItem[] = []
  let page = 1
  while (page <= 4) {
    const resp = await getOrgPointOrdersPaged(scope.orgId, {
      ...(scope.streamerId ? { streamerId: scope.streamerId } : {}),
      ...(scope.customer ? { customerId: scope.customer } : {}),
      ...(scope.from ? { from: scope.from } : {}),
      ...(scope.to ? { to: scope.to } : {}),
      page,
      pageSize,
    })
    const items = unwrapOk(resp, '获取订单失败') as OrgOrderItem[]
    all.push(...items)
    const total = resp.total ?? all.length
    if (all.length >= total || items.length < pageSize) break
    page += 1
  }
  return all
}

export async function updateOrdersStatus(
  scope: PointOrderScope,
  ids: number[],
  status: PointOrderStatus,
  reason?: string,
): Promise<void> {
  if (!ids.length) return

  if (scope.kind === 'owner') {
    unwrapOk(
      await postApiPointBatchUpdateOrderStatus({
        orderIds: ids,
        status,
        reason: reason?.trim() || undefined,
      }),
      '更新订单状态失败',
    )
    return
  }

  unwrapOk(await postApiOrgOrgIdPointsOrdersStatus(scope.orgId, { orderIds: ids, status }), '更新订单状态失败')
}

export async function updateOrderExpress(
  scope: PointOrderScope,
  orderId: number,
  trackingNumber: string,
  expressCompany?: string,
): Promise<void> {
  const tn = trackingNumber.trim()
  if (!tn) throw new Error('请填写快递单号')

  if (scope.kind === 'owner') {
    unwrapOk(
      await postApiPointUpdateOrderExpress({
        id: orderId,
        trackingNumber: tn,
        expressCompany: (expressCompany ?? '').trim(),
      }),
      '更新快递信息失败',
    )
    return
  }

  unwrapOk(
    await postApiOrgOrgIdPointsOrdersExpress(scope.orgId, {
      orderId,
      trackingNumber: tn,
      expressCompany: expressCompany?.trim() || undefined,
    }),
    '更新快递信息失败',
  )
}

export async function batchUpdateOrdersExpress(
  scope: PointOrderScope,
  items: { orderId: number; expressCompany: string; trackingNumber: string }[],
  markShipped: boolean,
) {
  if (scope.kind === 'owner') {
    return unwrapOk(
      await postApiPointBatchUpdateExpress({ items, markShipped }),
      '批量导入单号失败',
    )
  }

  return unwrapOk(
    await postOrgBatchUpdateExpress(scope.orgId, { items, markShipped }),
    '批量导入单号失败',
  )
}
