import { EventDataTypes } from '@vtsuru/api/generated'
import dayjs from 'dayjs'
import { Dexie, type EntityTable } from 'dexie'
import { utils, writeFile } from 'xlsx'

import {
  EVENT_TYPE_LABELS,
  guardLevelLabel,
  type DashboardEvent,
  type DashboardEventType,
  type DashboardMarker,
  type DashboardNote,
  type GuardLevel,
  type UserNote,
} from './types'

interface StoredEventRow extends Omit<Partial<DashboardEvent>, 'type'> {
  key: string
  id?: string
  time?: number
  timestamp?: number
  type: DashboardEventType | EventDataTypes
  uid: number
  ouid?: string
  uname?: string
  uface?: string
  msg?: string
  emoji?: string
  num?: number
  mysteryBoxName?: string
  mysteryBoxPrice?: number
}

interface StoredNoteRow {
  userKey: string
  id?: string
  kind?: 'user' | 'todo'
  uname?: string
  note?: string
  title?: string
  content?: string
  pinned?: boolean
  updatedAt: number
}

interface StoredMarkerRow {
  id?: string | number
  time?: number
  timestamp?: number
  label: string
  note?: string
  source?: 'manual' | 'shortcut' | 'danmaku' | 'transcript'
  author?: string
  eventId?: string
  username?: string
  replaySaved?: boolean
}

class LiveDashboardDatabase extends Dexie {
  events!: EntityTable<StoredEventRow, 'key'>
  notes!: EntityTable<StoredNoteRow, 'userKey'>
  markers!: EntityTable<StoredMarkerRow, 'id'>

  constructor() {
    super('vtsuru.live-dashboard')
    this.version(1).stores({
      events: 'key, time, type, uid, ouid, [type+time]',
      notes: 'userKey',
    })
    this.version(2).stores({
      events: 'key, time, type, uid, ouid, [type+time]',
      notes: 'userKey',
      markers: '++id, time',
    })
    this.version(3)
      .stores({
        events: 'key, id, time, timestamp, type, uid, ouid, read, highlighted, [type+time]',
        notes: 'userKey, id, updatedAt, pinned',
        markers: '++id, time, timestamp, label',
      })
      .upgrade(async (tx) => {
        await tx
          .table('events')
          .toCollection()
          .modify((row: StoredEventRow) => {
            if (!row.id && row.key) row.id = row.key
            if (row.timestamp === undefined && row.time !== undefined) row.timestamp = row.time
            if (row.time === undefined && row.timestamp !== undefined) row.time = row.timestamp
          })
        await tx
          .table('markers')
          .toCollection()
          .modify((row: StoredMarkerRow) => {
            if (row.timestamp === undefined && row.time !== undefined) row.timestamp = row.time
            if (row.time === undefined && row.timestamp !== undefined) row.time = row.timestamp
          })
      })
  }
}

export const dashboardDb = new LiveDashboardDatabase()

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined'
}

function mapLegacyEventType(rawType: DashboardEventType | EventDataTypes): DashboardEventType {
  if (typeof rawType === 'string') return rawType
  switch (rawType) {
    case EventDataTypes.SC:
      return 'sc'
    case EventDataTypes.Gift:
      return 'gift'
    case EventDataTypes.Guard:
      return 'guard'
    case EventDataTypes.Enter:
      return 'enter'
    case EventDataTypes.Follow:
      return 'follow'
    case EventDataTypes.Like:
      return 'like'
    default:
      return 'danmaku'
  }
}

function normalizeStoredEvent(row: StoredEventRow): DashboardEvent {
  const timestamp = row.timestamp ?? row.time ?? 0
  const type = mapLegacyEventType(row.type)
  const id = row.id ?? row.key
  const guardLevel =
    row.guardLevel === 1 || row.guardLevel === 2 || row.guardLevel === 3
      ? (row.guardLevel as GuardLevel)
      : undefined

  return {
    id,
    key: row.key || id,
    type,
    timestamp,
    time: timestamp,
    roomId: row.roomId,
    uid: row.uid ?? 0,
    ouid: row.ouid ?? '',
    username: row.username ?? row.uname ?? '匿名用户',
    avatar: row.avatar ?? row.uface,
    message: row.message ?? row.msg,
    emojiUrl: row.emojiUrl ?? row.emoji,
    price: row.price,
    costPrice: row.costPrice ?? (row.mysteryBoxPrice !== undefined ? row.price : undefined),
    blindBoxName: row.blindBoxName ?? row.mysteryBoxName,
    giftName: row.giftName ?? (type === 'gift' ? row.msg : undefined),
    giftCount: row.giftCount ?? row.num,
    giftIcon: row.giftIcon,
    guardLevel,
    medalName: row.medalName,
    medalLevel: row.medalLevel,
    medalWearing: row.medalWearing,
    isAdmin: row.isAdmin,
    scDuration: row.scDuration,
    replyUname: row.replyUname,
    read: Boolean(row.read),
    highlighted: Boolean(row.highlighted),
    deleted: Boolean(row.deleted),
    sourceId: row.sourceId,
  }
}

function toStoredEventRow(ev: DashboardEvent): StoredEventRow {
  const key = ev.key || ev.id
  const time = ev.time ?? ev.timestamp
  return {
    ...ev,
    id: ev.id || key,
    key,
    time,
    timestamp: ev.timestamp ?? time,
    ouid: ev.ouid ?? '',
  }
}

function normalizeStoredMarker(row: StoredMarkerRow): DashboardMarker {
  const timestamp = row.timestamp ?? row.time ?? 0
  return {
    id: String(row.id ?? `mark-${timestamp}`),
    timestamp,
    time: timestamp,
    label: row.label,
    note: row.note,
    source: row.source,
    eventId: row.eventId,
    username: row.username ?? row.author,
    replaySaved: row.replaySaved,
  }
}

export async function loadPersistedEvents(limit = 500): Promise<DashboardEvent[]> {
  if (!hasIndexedDb()) return []
  const items = await dashboardDb.events.orderBy('time').toArray()
  return items.slice(-limit).map(normalizeStoredEvent)
}

export async function queryPersistedEventsInRange(
  start: number,
  end: number,
  limit = 3000,
): Promise<DashboardEvent[]> {
  if (!hasIndexedDb()) return []
  const rows = await dashboardDb.events.where('time').between(start, end, true, true).sortBy('time')
  return rows.slice(-limit).map(normalizeStoredEvent)
}

export async function queryUserHistoryInDb(
  uid: number,
  ouid?: string,
  limit = 300,
): Promise<DashboardEvent[]> {
  if (!hasIndexedDb()) return []
  const rows =
    uid > 0
      ? await dashboardDb.events.where('uid').equals(uid).toArray()
      : ouid
        ? await dashboardDb.events.where('ouid').equals(ouid).toArray()
        : []
  return rows
    .map(normalizeStoredEvent)
    .toSorted((a, b) => b.timestamp - a.timestamp)
    .slice(0, limit)
}

export async function savePersistedEvents(events: readonly DashboardEvent[]): Promise<void> {
  if (!hasIndexedDb() || events.length === 0) return
  await dashboardDb.events.bulkPut(events.map(toStoredEventRow))
}

export async function markEventReadInDb(ids: readonly string[], read: boolean): Promise<void> {
  if (!hasIndexedDb() || ids.length === 0) return
  await dashboardDb.events
    .where('key')
    .anyOf([...ids])
    .modify({ read })
}

export async function markEventHighlightedInDb(id: string, highlighted: boolean): Promise<void> {
  if (!hasIndexedDb()) return
  await dashboardDb.events.update(id, { highlighted })
}

export async function clearPersistedEvents(): Promise<void> {
  if (!hasIndexedDb()) return
  await dashboardDb.events.clear()
}

export async function prunePersistedEvents(retentionHours: number): Promise<number> {
  if (!hasIndexedDb()) return 0
  const cutoff = Date.now() - Math.max(24, retentionHours) * 3_600_000
  return dashboardDb.events.where('time').below(cutoff).delete()
}

export async function countPersistedEventsByType(): Promise<
  Array<{ type: DashboardEventType; label: string; count: number }>
> {
  if (!hasIndexedDb()) return []
  const counts = new Map<DashboardEventType, number>()
  await dashboardDb.events.each((row) => {
    const type = mapLegacyEventType(row.type)
    counts.set(type, (counts.get(type) ?? 0) + 1)
  })
  return Array.from(counts.entries()).map(([type, count]) => ({
    type,
    label: EVENT_TYPE_LABELS[type] ?? type,
    count,
  }))
}

export async function loadPersistedMarkers(): Promise<DashboardMarker[]> {
  if (!hasIndexedDb()) return []
  const items = await dashboardDb.markers.orderBy('time').toArray()
  return items.map(normalizeStoredMarker).toReversed()
}

export async function loadPersistedMarkersBetween(
  start: number,
  end: number,
): Promise<DashboardMarker[]> {
  if (!hasIndexedDb()) return []
  const rows = await dashboardDb.markers
    .where('time')
    .between(start, end, true, true)
    .sortBy('time')
  return rows.map(normalizeStoredMarker)
}

export async function savePersistedMarker(marker: DashboardMarker): Promise<void> {
  if (!hasIndexedDb()) return
  const time = marker.time ?? marker.timestamp
  await dashboardDb.markers.put({
    id: marker.id,
    time,
    timestamp: marker.timestamp ?? time,
    label: marker.label,
    note: marker.note,
    source: marker.source,
    eventId: marker.eventId,
    username: marker.username,
    author: marker.username,
    replaySaved: marker.replaySaved,
  })
}

export async function deletePersistedMarker(id: string): Promise<void> {
  if (!hasIndexedDb()) return
  await dashboardDb.markers.delete(id)
  const numericId = Number(id)
  if (Number.isInteger(numericId) && numericId > 0) {
    await dashboardDb.markers.delete(numericId)
  }
}

export async function loadPersistedNotes(): Promise<DashboardNote[]> {
  if (!hasIndexedDb()) return []
  const items = await dashboardDb.notes.toArray()
  return items
    .filter((row) => row.kind === 'todo' || row.userKey.startsWith('todo:'))
    .map((row) => ({
      id: row.id ?? row.userKey.replace(/^todo:/, ''),
      title: row.title ?? '',
      content: row.content ?? row.note ?? '',
      pinned: Boolean(row.pinned),
      updatedAt: row.updatedAt ?? 0,
    }))
    .toSorted((a, b) => b.updatedAt - a.updatedAt)
}

export async function savePersistedNote(note: DashboardNote): Promise<void> {
  if (!hasIndexedDb()) return
  await dashboardDb.notes.put({
    userKey: `todo:${note.id}`,
    id: note.id,
    kind: 'todo',
    title: note.title,
    content: note.content,
    pinned: note.pinned,
    updatedAt: note.updatedAt,
  })
}

export async function deletePersistedNote(id: string): Promise<void> {
  if (!hasIndexedDb()) return
  await dashboardDb.notes.delete(`todo:${id}`)
}

export async function loadUserNotes(): Promise<UserNote[]> {
  if (!hasIndexedDb()) return []
  const rows = await dashboardDb.notes.toArray()
  return rows
    .filter((row) => row.kind !== 'todo' && !row.userKey.startsWith('todo:') && Boolean(row.note))
    .map((row) => ({
      userKey: row.userKey,
      uname: row.uname ?? '',
      note: row.note ?? '',
      updatedAt: row.updatedAt ?? 0,
    }))
}

export async function saveUserNote(userKey: string, uname: string, note: string): Promise<void> {
  if (!hasIndexedDb()) return
  const trimmed = note.trim()
  if (!trimmed) {
    await dashboardDb.notes.delete(userKey)
    return
  }
  await dashboardDb.notes.put({
    userKey,
    kind: 'user',
    uname,
    note: trimmed,
    updatedAt: Date.now(),
  })
}

export function exportUserNotesToJson(notes: readonly UserNote[]): string {
  return JSON.stringify(
    {
      version: 1,
      timestamp: Date.now(),
      userNotes: notes,
    },
    null,
    2,
  )
}

export async function importUserNotesFromJson(jsonText: string): Promise<UserNote[]> {
  const parsed = JSON.parse(jsonText) as { version?: number; userNotes?: UserNote[] }
  if (!Array.isArray(parsed.userNotes)) {
    throw new Error('不是有效的用户备注文件')
  }
  const valid = parsed.userNotes.filter(
    (item) => typeof item.userKey === 'string' && typeof item.note === 'string' && item.note.trim(),
  )
  if (hasIndexedDb() && valid.length > 0) {
    await dashboardDb.notes.bulkPut(
      valid.map((item) => ({
        userKey: item.userKey,
        kind: 'user' as const,
        uname: item.uname ?? '',
        note: item.note.trim(),
        updatedAt: item.updatedAt || Date.now(),
      })),
    )
  }
  return valid
}

function escapeCsvCell(value: string | number | boolean | undefined | null): string {
  if (value === undefined || value === null) return ''
  const str = String(value)
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`
  }
  return str
}

export function exportEventsToJson(
  events: readonly DashboardEvent[],
  markers: readonly DashboardMarker[] = [],
): string {
  return JSON.stringify(
    {
      format: 'vtsuru-live-dashboard',
      version: 1,
      exportedAt: new Date().toISOString(),
      eventCount: events.length,
      markerCount: markers.length,
      events,
      markers,
    },
    null,
    2,
  )
}

export async function importEventsFromJson(jsonText: string): Promise<DashboardEvent[]> {
  const parsed = JSON.parse(jsonText) as {
    events?: StoredEventRow[]
    markers?: StoredMarkerRow[]
  }
  if (!Array.isArray(parsed.events)) {
    throw new Error('不是有效的中控台归档文件')
  }
  const normalized = parsed.events.map(normalizeStoredEvent)
  await savePersistedEvents(normalized)
  if (Array.isArray(parsed.markers) && parsed.markers.length > 0 && hasIndexedDb()) {
    await Promise.all(
      parsed.markers.map((marker) => savePersistedMarker(normalizeStoredMarker(marker))),
    )
  }
  return normalized
}

export function exportEventsToCsv(events: readonly DashboardEvent[]): string {
  const headers = [
    'id',
    'time',
    'timestamp',
    'type',
    'uid',
    'ouid',
    'username',
    'medalName',
    'medalLevel',
    'guardLevel',
    'message',
    'giftName',
    'giftCount',
    'price',
    'costPrice',
    'read',
    'highlighted',
  ]

  const rows = events.map((ev) =>
    [
      ev.id,
      dayjs(ev.timestamp).format('YYYY-MM-DD HH:mm:ss'),
      ev.timestamp,
      ev.type,
      ev.uid,
      ev.ouid ?? '',
      ev.username,
      ev.medalName ?? '',
      ev.medalLevel ?? '',
      ev.guardLevel ?? 0,
      ev.message ?? '',
      ev.giftName ?? '',
      ev.giftCount ?? '',
      ev.price ?? '',
      ev.costPrice ?? '',
      ev.read ? 'true' : 'false',
      ev.highlighted ? 'true' : 'false',
    ]
      .map(escapeCsvCell)
      .join(','),
  )

  return `\uFEFF${headers.join(',')}\n${rows.join('\n')}`
}

export function exportEventsToXlsx(
  events: readonly DashboardEvent[],
  filename = `vtsuru-dashboard-${dayjs().format('YYYYMMDD-HHmmss')}.xlsx`,
): void {
  const book = utils.book_new()
  const grouped = new Map<string, Array<Record<string, string | number>>>()

  for (const ev of events) {
    const label = EVENT_TYPE_LABELS[ev.type] ?? ev.type
    const bucket = grouped.get(label) ?? []
    bucket.push({
      时间: dayjs(ev.timestamp).format('YYYY-MM-DD HH:mm:ss'),
      类型: label,
      UID: ev.uid || '',
      OpenID: ev.ouid ?? '',
      用户名: ev.username,
      内容: ev.message ?? '',
      礼物: ev.giftName ?? '',
      数量: ev.giftCount ?? 1,
      金额: ev.price ?? 0,
      大航海: guardLevelLabel(ev.guardLevel),
      粉丝勋章: ev.medalName ? `${ev.medalName} ${ev.medalLevel ?? ''}`.trim() : '',
      已读: ev.read ? '是' : '',
    })
    grouped.set(label, bucket)
  }

  if (grouped.size === 0) {
    utils.book_append_sheet(book, utils.json_to_sheet([]), '空')
  } else {
    for (const [label, rows] of grouped.entries()) {
      utils.book_append_sheet(book, utils.json_to_sheet(rows), label.slice(0, 31))
    }
  }

  writeFile(book, filename)
}

export function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
