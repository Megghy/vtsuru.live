import { saveAs } from 'file-saver'
import { utils, writeFile } from 'xlsx'

import { dashboardDB } from './db'
import type { DashboardEvent } from './types'
import { EVENT_TYPE_LABELS, GUARD_NAMES, scopeEventKey } from './types'

interface ArchiveFile {
  format: 'vtsuru-live-dashboard'
  version: 1
  exportedAt: number
  events: DashboardEvent[]
}

export type ExportFormat = 'json' | 'csv' | 'xlsx'

function toRow(event: DashboardEvent) {
  return {
    时间: new Date(event.time).toLocaleString(),
    类型: EVENT_TYPE_LABELS[event.type] ?? String(event.type),
    UID: event.uid || '',
    OpenID: event.ouid,
    用户名: event.uname,
    内容: event.msg,
    数量: event.num,
    金额: event.price,
    大航海: GUARD_NAMES[event.guardLevel] ?? '',
    粉丝勋章: event.medalName ? `${event.medalName} ${event.medalLevel}` : '',
    已读: event.read ? '是' : '',
  }
}

function accountEventsInRange(accountId: number, range?: [number, number]) {
  const [start, end] = range ?? [0, Number.MAX_SAFE_INTEGER]
  return dashboardDB.events.where('[accountId+time]').between([accountId, start], [accountId, end], true, true)
}

export async function exportArchive(format: ExportFormat, accountId: number, range?: [number, number]) {
  if (accountId <= 0) return exportEventList(format, [])
  const events = await accountEventsInRange(accountId, range).toArray()
  return exportEventList(format, events)
}

export async function exportEventList(format: ExportFormat, events: readonly DashboardEvent[]) {
  const stamp = new Date().toISOString().slice(0, 19).replaceAll(':', '-')
  const name = `vtsuru-dashboard-${stamp}`

  if (format === 'json') {
    const file: ArchiveFile = { format: 'vtsuru-live-dashboard', version: 1, exportedAt: Date.now(), events: [...events] }
    saveAs(new Blob([JSON.stringify(file)], { type: 'application/json' }), `${name}.json`)
  } else if (format === 'csv') {
    const csv = utils.sheet_to_csv(utils.json_to_sheet(events.map(toRow)))
    saveAs(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }), `${name}.csv`)
  } else {
    const book = utils.book_new()
    const groups = new Map<string, DashboardEvent[]>()
    for (const event of events) {
      const label = EVENT_TYPE_LABELS[event.type] ?? '其他'
      const bucket = groups.get(label)
      if (bucket) bucket.push(event)
      else groups.set(label, [event])
    }
    for (const [label, list] of groups) utils.book_append_sheet(book, utils.json_to_sheet(list.map(toRow)), label)
    writeFile(book, `${name}.xlsx`)
  }
  return events.length
}

export async function countArchiveInRange(accountId: number, range?: [number, number]) {
  if (accountId <= 0) return 0
  if (!range) return dashboardDB.events.where('accountId').equals(accountId).count()
  return accountEventsInRange(accountId, range).count()
}

export async function importArchive(file: File, accountId: number) {
  if (accountId <= 0) throw new Error('当前账号无效，无法导入归档')
  const data = JSON.parse(await file.text()) as ArchiveFile
  if (data.format !== 'vtsuru-live-dashboard' || !Array.isArray(data.events))
    throw new Error('不是有效的中控台归档文件')
  const scoped = data.events.map((event) => ({
    ...event,
    key: scopeEventKey(event.key, accountId),
    accountId,
  }))
  await dashboardDB.events.bulkPut(scoped)
  return scoped.length
}

export async function countByType(accountId: number) {
  if (accountId <= 0) return []
  const counts = new Map<number, number>()
  await dashboardDB.events
    .where('accountId')
    .equals(accountId)
    .each((e) => counts.set(e.type, (counts.get(e.type) ?? 0) + 1))
  return [...counts].map(([type, count]) => ({ label: EVENT_TYPE_LABELS[type] ?? String(type), count }))
}

export async function clearArchive(accountId: number) {
  if (accountId <= 0) return
  await dashboardDB.events.where('accountId').equals(accountId).delete()
}

export async function pruneArchive(retentionHours: number) {
  const cutoff = Date.now() - Math.max(24, retentionHours) * 3600_000
  return dashboardDB.events.where('time').below(cutoff).delete()
}

export async function queryUserHistory(
  event: Pick<DashboardEvent, 'uid' | 'ouid'>,
  accountId: number,
  limit = 500,
) {
  if (accountId <= 0) return []
  if (event.uid <= 0 && !event.ouid) return []
  const collection =
    event.uid > 0
      ? dashboardDB.events.where('[accountId+uid]').equals([accountId, event.uid])
      : dashboardDB.events.where('[accountId+ouid]').equals([accountId, event.ouid])
  const list = await collection.toArray()
  return list.toSorted((a, b) => b.time - a.time).slice(0, limit)
}
