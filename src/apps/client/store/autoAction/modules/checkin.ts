import type { DanmakuModel, EventModel } from '@/api/client-types'
import { EventDataTypes } from '@/api/generated/model'

export interface CheckInHubEvent {
  Status?: number | string
  status?: number | string
  Success?: boolean
  success?: boolean
  IsDuplicate?: boolean
  isDuplicate?: boolean
  Message?: string
  message?: string
  Points?: number
  points?: number
  ConsecutiveDays?: number
  consecutiveDays?: number
  TodayRank?: number
  todayRank?: number
  Event?: DanmakuModel
  event?: DanmakuModel
  Timestamp?: number
  timestamp?: number
}

export interface NormalizedCheckInData {
  success: boolean
  isDuplicate: boolean
  message: string
  points: number
  consecutiveDays: number
  todayRank: number
  time: Date
  timestamp: number
  event: EventModel | null
}

const CHECK_IN_STATUS_DUPLICATE = 1

function field<T>(source: Record<string, unknown>, ...names: string[]): T | undefined {
  for (const name of names) {
    const value = source[name]
    if (value !== undefined && value !== null) {
      return value as T
    }
  }
}

export function normalizeCheckInEventModel(source: DanmakuModel | EventModel | undefined): EventModel | null {
  if (!source) return null

  const event = source as unknown as Record<string, unknown>
  return {
    type: field<EventDataTypes>(event, 'type', 'Type') ?? EventDataTypes.Message,
    uname: field<string>(event, 'uname', 'uName', 'UName') ?? '',
    uface: field<string>(event, 'uface', 'uFace', 'UFace') ?? '',
    uid: field<number>(event, 'uid', 'uId', 'UId') ?? 0,
    open_id: field<string>(event, 'open_id', 'openId', 'OpenId', 'oId', 'OId') ?? '',
    msg: field<string>(event, 'msg', 'Msg') ?? '',
    time: field<number>(event, 'time', 'Time') ?? Date.now(),
    num: field<number>(event, 'num', 'Num') ?? 1,
    price: field<number>(event, 'price', 'Price') ?? 0,
    guard_level: field(event, 'guard_level', 'guardLevel', 'GuardLevel') ?? 0,
    fans_medal_level: field(event, 'fans_medal_level', 'fansMedalLevel', 'FansMedalLevel') ?? 0,
    fans_medal_name: field(event, 'fans_medal_name', 'fansMedalName', 'FansMedalName') ?? '',
    fans_medal_wearing_status:
      field(event, 'fans_medal_wearing_status', 'fansMedalWearingStatus', 'FansMedalWearingStatus') ?? false,
    emoji: field<string>(event, 'emoji', 'Emoji'),
    ouid: field<string>(event, 'ouid', 'ouId', 'OUId') ?? '',
  }
}

export function isDuplicateCheckInStatus(payload: CheckInHubEvent): boolean {
  const duplicate = payload.IsDuplicate ?? payload.isDuplicate
  if (duplicate !== undefined) return Boolean(duplicate)
  const status = payload.Status ?? payload.status
  return status === CHECK_IN_STATUS_DUPLICATE || status === 'Duplicate'
}

export function normalizeCheckInHubEvent(payload: CheckInHubEvent): NormalizedCheckInData {
  const timestamp = Number(payload.Timestamp ?? payload.timestamp ?? Date.now())
  return {
    success: Boolean(payload.Success ?? payload.success ?? false),
    isDuplicate: isDuplicateCheckInStatus(payload),
    message: String(payload.Message ?? payload.message ?? ''),
    points: Number(payload.Points ?? payload.points ?? 0),
    consecutiveDays: Number(payload.ConsecutiveDays ?? payload.consecutiveDays ?? 0),
    todayRank: Number(payload.TodayRank ?? payload.todayRank ?? 0),
    time: new Date(timestamp),
    timestamp,
    event: normalizeCheckInEventModel(payload.Event ?? payload.event),
  }
}

export function buildMockCheckInData(overrides?: Partial<NormalizedCheckInData>): NormalizedCheckInData {
  const timestamp = Date.now()
  return {
    success: true,
    isDuplicate: false,
    message: '签到成功',
    points: 20,
    consecutiveDays: 5,
    todayRank: 3,
    time: new Date(timestamp),
    timestamp,
    event: null,
    ...overrides,
  }
}
