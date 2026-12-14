import type { ResponseQueueModel } from '@/api/client-types'
import { QueueFrom } from '@/api/generated/model'

export interface NormalizedQueueEvent {
  id: number
  userName: string
  uid: number
  openId: string
  content: string
  source: string
  names: string
  count: number
  waitingCount: number
  batchNo: number
  teamSize: number
  nextNames: string
  timestamp: number
}

function getQueueSourceLabel(from: QueueFrom | number | undefined): string {
  switch (from) {
    case QueueFrom.SC:
      return 'SC排队'
    case QueueFrom.Gift:
      return '礼物排队'
    case QueueFrom.Web:
      return '网页排队'
    case QueueFrom.Manual:
      return '主播添加'
    default:
      return '弹幕排队'
  }
}

export function normalizeQueueJoinEvent(
  item: ResponseQueueModel,
  waitingCount: number,
  teamSize: number,
): NormalizedQueueEvent {
  return {
    id: item.id,
    userName: item.user?.name || '观众',
    uid: item.user?.uid ?? 0,
    openId: item.user?.oid || '',
    content: item.content?.trim() || '',
    source: getQueueSourceLabel(item.from),
    names: item.user?.name || '观众',
    count: 1,
    waitingCount,
    batchNo: item.batchNo ?? 0,
    teamSize,
    nextNames: '',
    timestamp: Date.now(),
  }
}

export function normalizeQueueBatchEvent(
  started: ResponseQueueModel[],
  waiting: ResponseQueueModel[],
  teamSize: number,
): NormalizedQueueEvent {
  const first = started[0]
  const names = started.map((item) => item.user?.name || '观众').join('、')
  const nextNames = waiting
    .slice(0, teamSize)
    .map((item) => item.user?.name || '观众')
    .join('、')
  const batchNo = started.reduce((max, item) => Math.max(max, item.batchNo ?? 0), 0)
  return {
    id: first?.id ?? 0,
    userName: first?.user?.name || '观众',
    uid: first?.user?.uid ?? 0,
    openId: first?.user?.oid || '',
    content: started
      .map((item) => item.content?.trim())
      .filter(Boolean)
      .join(' / '),
    source: getQueueSourceLabel(first?.from),
    names,
    count: started.length,
    waitingCount: waiting.length,
    batchNo,
    teamSize,
    nextNames,
    timestamp: Date.now(),
  }
}

export function buildMockQueueEvent(overrides?: Partial<NormalizedQueueEvent>): NormalizedQueueEvent {
  return {
    id: 99999,
    userName: '测试观众A',
    uid: 10000,
    openId: 'test-open-id',
    content: '艾欧尼亚 #2333',
    source: '弹幕排队',
    names: '测试观众A、测试观众B、测试观众C、测试观众D',
    count: 4,
    waitingCount: 6,
    batchNo: 2,
    teamSize: 4,
    nextNames: '测试观众E、测试观众F',
    timestamp: Date.now(),
    ...overrides,
  }
}
