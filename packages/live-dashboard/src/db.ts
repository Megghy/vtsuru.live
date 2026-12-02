import dayjs from 'dayjs'
import { Dexie, type EntityTable } from 'dexie'

import type { DashboardEvent, DashboardMarker, DashboardNote } from './types'

class LiveDashboardDatabase extends Dexie {
  events!: EntityTable<DashboardEvent, 'id'>
  notes!: EntityTable<DashboardNote, 'id'>
  markers!: EntityTable<DashboardMarker, 'id'>

  constructor() {
    super('vtsuru.live-dashboard')
    this.version(1).stores({
      events: 'id, type, timestamp, uid, read, highlighted',
      notes: 'id, updatedAt, pinned',
      markers: 'id, timestamp, label',
    })
  }
}

export const dashboardDb = new LiveDashboardDatabase()

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined'
}

export async function loadPersistedEvents(limit = 500): Promise<DashboardEvent[]> {
  if (!hasIndexedDb()) return []
  const items = await dashboardDb.events.orderBy('timestamp').toArray()
  return items.slice(-limit)
}

export async function savePersistedEvents(events: readonly DashboardEvent[]): Promise<void> {
  if (!hasIndexedDb() || events.length === 0) return
  await dashboardDb.events.bulkPut([...events])
}

export async function markEventReadInDb(ids: readonly string[], read: boolean): Promise<void> {
  if (!hasIndexedDb() || ids.length === 0) return
  await dashboardDb.events
    .where('id')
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

export async function loadPersistedMarkers(): Promise<DashboardMarker[]> {
  if (!hasIndexedDb()) return []
  const items = await dashboardDb.markers.orderBy('timestamp').toArray()
  return items.toReversed()
}

export async function savePersistedMarker(marker: DashboardMarker): Promise<void> {
  if (!hasIndexedDb()) return
  await dashboardDb.markers.put(marker)
}

export async function deletePersistedMarker(id: string): Promise<void> {
  if (!hasIndexedDb()) return
  await dashboardDb.markers.delete(id)
}

export async function loadPersistedNotes(): Promise<DashboardNote[]> {
  if (!hasIndexedDb()) return []
  const items = await dashboardDb.notes.orderBy('updatedAt').toArray()
  return items.toReversed()
}

export async function savePersistedNote(note: DashboardNote): Promise<void> {
  if (!hasIndexedDb()) return
  await dashboardDb.notes.put(note)
}

export async function deletePersistedNote(id: string): Promise<void> {
  if (!hasIndexedDb()) return
  await dashboardDb.notes.delete(id)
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

export function exportEventsToCsv(events: readonly DashboardEvent[]): string {
  const headers = [
    'id',
    'time',
    'timestamp',
    'type',
    'uid',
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
