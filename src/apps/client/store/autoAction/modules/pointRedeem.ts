export interface PointOrderRedeemedHubEvent {
  OrderId?: number
  orderId?: number
  GoodsId?: number
  goodsId?: number
  GoodsName?: string
  goodsName?: string
  GoodsType?: number
  goodsType?: number
  Count?: number
  count?: number
  Point?: number
  point?: number
  IsFree?: boolean
  isFree?: boolean
  BuyerName?: string
  buyerName?: string
  BuyerUid?: number
  buyerUid?: number
  BuyerOpenId?: string
  buyerOpenId?: string
  Remark?: string | null
  remark?: string | null
  SelectedSubItems?: string[]
  selectedSubItems?: string[]
  Timestamp?: number
  timestamp?: number
}

export interface NormalizedPointOrder {
  orderId: number
  goodsId: number
  goodsName: string
  goodsType: number
  count: number
  point: number
  isFree: boolean
  buyerName: string
  buyerUid: number
  buyerOpenId: string
  remark: string
  selectedSubItems: string[]
  subItems: string
  timestamp: number
}

function pick<T>(source: Record<string, unknown>, ...keys: string[]): T | undefined {
  for (const key of keys) {
    const val = source[key]
    if (val !== undefined && val !== null) return val as T
  }
  return undefined
}

export function normalizePointRedeemEvent(payload: PointOrderRedeemedHubEvent): NormalizedPointOrder {
  const raw = payload as unknown as Record<string, unknown>
  const point = Number(pick<number>(raw, 'Point', 'point') ?? 0)
  const selectedSubItems = pick<string[]>(raw, 'SelectedSubItems', 'selectedSubItems') ?? []
  return {
    orderId: Number(pick<number>(raw, 'OrderId', 'orderId') ?? 0),
    goodsId: Number(pick<number>(raw, 'GoodsId', 'goodsId') ?? 0),
    goodsName: String(pick<string>(raw, 'GoodsName', 'goodsName') ?? ''),
    goodsType: Number(pick<number>(raw, 'GoodsType', 'goodsType') ?? 0),
    count: Number(pick<number>(raw, 'Count', 'count') ?? 1),
    point,
    isFree: Boolean(pick<boolean>(raw, 'IsFree', 'isFree') ?? point <= 0),
    buyerName: String(pick<string>(raw, 'BuyerName', 'buyerName') ?? ''),
    buyerUid: Number(pick<number>(raw, 'BuyerUid', 'buyerUid') ?? 0),
    buyerOpenId: String(pick<string>(raw, 'BuyerOpenId', 'buyerOpenId') ?? ''),
    remark: String(pick<string>(raw, 'Remark', 'remark') ?? ''),
    selectedSubItems,
    subItems: selectedSubItems.join('、'),
    timestamp: Number(pick<number>(raw, 'Timestamp', 'timestamp') ?? Date.now()),
  }
}
