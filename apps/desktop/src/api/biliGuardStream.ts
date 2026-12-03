import type { StreamItemInput } from '@vtsuru/api/generated'

import { biliGetJson, biliPostFormJson, extractCookieValue } from './biliHttp'

const GIFT_STREAM = 'https://api.live.bilibili.com/xlive/revenue'
const HEADERS = {
  Origin: 'https://link.bilibili.com',
  Referer: 'https://link.bilibili.com/p/center/index',
}
const GUARD_TYPES = [
  { id: 5, level: 1, name: '总督', price: 15998 },
  { id: 6, level: 2, name: '提督', price: 1598 },
  { id: 7, level: 3, name: '舰长', price: 138 },
] as const

interface StreamRow {
  uid?: number
  uname?: string
  time?: string
  goods_id?: number
  gift_id?: number
  name?: string
  num?: number
  hamster?: number
  uinfo?: { uid?: number; base?: { name?: string; face?: string } }
}

interface StreamPage {
  ready?: number
  total_page?: number
  list?: StreamRow[]
}

type RequestOptions = { signal: AbortSignal; headers: Record<string, string>; timeoutMs: number }

function monthSlices(startDate: string, endDate: string) {
  const slices: { begin: string; end: string; month: string }[] = []
  const end = Date.parse(`${endDate}T00:00:00Z`)
  let cursor = new Date(`${startDate}T00:00:00Z`)
  while (cursor.getTime() <= end) {
    const next = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1))
    const last = new Date(Math.min(next.getTime() - 86_400_000, end))
    const begin = cursor.toISOString().slice(0, 10)
    slices.push({
      begin: begin.replaceAll('-', ''),
      end: last.toISOString().slice(0, 10).replaceAll('-', ''),
      month: begin.slice(0, 7),
    })
    cursor = next
  }
  return slices
}

function wait(ms: number, signal: AbortSignal) {
  signal.throwIfAborted()
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, ms)
    function abort() {
      clearTimeout(timer)
      reject(signal.reason)
    }
    signal.addEventListener('abort', abort, { once: true })
  })
}

async function getGuardGoodsIds(cookie: string, options: RequestOptions) {
  const data = await biliGetJson<{
    list?: Array<{
      category_type?: number
      category_name?: string
      items?: Array<{ goods_id?: number; name?: string }>
    }>
  }>(`${GIFT_STREAM}/v2/giftStream/getGiftTypes`, cookie, undefined, options)
  const category = data?.list?.find(
    (entry) =>
      entry.category_type === 0 &&
      (entry.category_name?.includes('大航海') ||
        entry.items?.some((item) => item.name === '舰长')),
  )
  const ids =
    category?.items
      ?.map(({ goods_id }) => Number(goods_id))
      .filter((id) => Number.isSafeInteger(id) && id > 0) ?? []
  return (ids.length ? [...new Set(ids)] : GUARD_TYPES.map((type) => type.id)).join(',')
}

async function readPage({
  cookie,
  form,
  options,
  onWaiting,
}: {
  cookie: string
  form: Record<string, string | number>
  options: RequestOptions
  onWaiting: () => void
}): Promise<StreamPage> {
  const deadline = Date.now() + 90_000
  let delay = 1000
  while (Date.now() < deadline) {
    options.signal.throwIfAborted()
    const data = await biliPostFormJson<StreamPage>(
      `${GIFT_STREAM}/v1/giftStream/getReceivedGiftStream`,
      cookie,
      form,
      undefined,
      options,
    )
    if (data?.ready === 1) return data
    onWaiting()
    await wait(Math.min(delay, Math.max(0, deadline - Date.now())), options.signal)
    delay = Math.min(delay * 2, 10_000)
  }
  throw new Error('B 站后台仍在生成流水，请稍后重试')
}

function guardStreamItem(row: StreamRow, duplicates: Map<string, number>): StreamItemInput | null {
  const goodsId = Number(row.goods_id ?? row.gift_id ?? 0)
  const type =
    GUARD_TYPES.find((item) => item.name === row.name?.trim()) ??
    GUARD_TYPES.find((item) => item.id === goodsId)
  const uid = Number(row.uid ?? row.uinfo?.uid ?? 0)
  const time = Date.parse(`${row.time?.trim().replace(' ', 'T') ?? ''}+08:00`)
  if (!type || !Number.isSafeInteger(uid) || uid <= 0 || !Number.isFinite(time)) return null
  const num = Math.max(1, Number(row.num ?? 1))
  const hamster = Number(row.hamster ?? 0)
  const key = `${time}_${uid}_${goodsId}_${num}_${hamster}`
  const index = duplicates.get(key) ?? 0
  duplicates.set(key, index + 1)
  return {
    streamKey: `${key}_${index}`,
    uid,
    uname: row.uname?.trim() || row.uinfo?.base?.name?.trim() || `UID ${uid}`,
    face: row.uinfo?.base?.face?.replace(/^http:\/\//i, 'https://'),
    guardLevel: type.level,
    msg: type.name,
    time,
    num,
    hamster,
    price: Number.isFinite(hamster) && hamster > 0 ? Math.round(hamster / 5) / 100 : type.price,
  }
}

export async function fetchDesktopGuardStream({
  cookie,
  startDate,
  endDate,
  signal,
  onProgress,
}: {
  cookie: string
  startDate: string
  endDate: string
  signal: AbortSignal
  onProgress: (text: string) => void
}): Promise<StreamItemInput[]> {
  const months = monthSlices(startDate, endDate)
  if (!months.length) throw new Error('请选择有效的对账日期范围')
  if (!extractCookieValue(cookie, 'bili_jct')) throw new Error('请先登录 B 站主播账号')
  const options = { signal, headers: HEADERS, timeoutMs: 20_000 }
  const goodsId = await getGuardGoodsIds(cookie, options)
  const items: StreamItemInput[] = []
  const duplicates = new Map<string, number>()
  for (const month of months) {
    let total = 1
    for (let page = 0; page < total; page++) {
      if (page > 0) await wait(250, signal)
      const prefix = `${month.month} · 第 ${page + 1} 页 · 已获取 ${items.length} 笔`
      onProgress(prefix)
      const data = await readPage({
        cookie,
        options,
        onWaiting: () => onProgress(`${prefix} · 等待 B 站生成流水`),
        form: {
          page,
          gift_id: 0,
          begin_date: month.begin,
          end_date: month.end,
          uname: '',
          goods_id: goodsId,
        },
      })
      if (page === 0) total = Math.max(0, Number(data.total_page ?? 0))
      for (const row of data.list ?? []) {
        const item = guardStreamItem(row, duplicates)
        if (item) items.push(item)
      }
    }
  }
  return items.toSorted((a, b) => b.time - a.time)
}
