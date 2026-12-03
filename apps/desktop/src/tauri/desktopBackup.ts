import { join } from '@tauri-apps/api/path'
import { open } from '@tauri-apps/plugin-dialog'
import { mkdir, readDir, remove, rename, writeFile } from '@tauri-apps/plugin-fs'
import { createStore } from 'zustand/vanilla'

import { settingsStore, type DesktopBackupSettings } from '../stores/settingsStore'
import { buildDesktopBackupArchive } from './backupArchive'
import { isTauriRuntime } from './runtime'

const backupFilenamePattern = /^vtsuru-client-backup-(\d{8})-(\d{6})(?:-(\d{3}))?\.zip$/
const millisecondsPerHour = 3_600_000
const maxTimerDelay = 2_147_483_647

function formatBackupFilename(timestamp: number) {
  const date = new Date(timestamp)
  const local = new Date(timestamp - date.getTimezoneOffset() * 60_000)
  const [day, time] = local.toISOString().split('T') as [string, string]
  const clock = time.slice(0, 12).replaceAll(':', '').replace('.', '-')
  return `vtsuru-client-backup-${day.replaceAll('-', '')}-${clock}.zip`
}

export function backupIntervalHours(config: DesktopBackupSettings) {
  const hours = config.customHours ?? config.presetHours
  return Number.isFinite(hours) && hours >= 1 ? hours : null
}

export const desktopBackupState = createStore<{ busy: boolean; error: string | null }>(() => ({
  busy: false,
  error: null,
}))

export async function pickDesktopBackupDirectory() {
  const directory = await open({ title: '选择备份目录', directory: true, multiple: false })
  if (typeof directory === 'string') await settingsStore.getState().updateBackup({ directory })
}

async function pruneBackups(directory: string, keepCount: number, currentFile: string) {
  const entries = await readDir(directory)
  const backups = entries.flatMap(({ name, isFile, isSymlink }) => {
    const match = name.match(backupFilenamePattern)
    return isFile && !isSymlink && name !== currentFile && match
      ? [{ name, timestamp: `${match[1]}${match[2]}${match[3] ?? '000'}` }]
      : []
  })
  const stale = backups
    .toSorted((left, right) => right.timestamp.localeCompare(left.timestamp))
    .slice(Math.max(0, keepCount - 1))
  await Promise.all(stale.map(async ({ name }) => remove(await join(directory, name))))
}

async function writeBackup(directory: string, fileName: string, bytes: Uint8Array) {
  await mkdir(directory, { recursive: true })
  const [target, temporary] = await Promise.all([
    join(directory, fileName),
    join(directory, `.${fileName}.${crypto.randomUUID()}.tmp`),
  ])
  try {
    await writeFile(temporary, bytes, { createNew: true })
    await rename(temporary, target)
  } catch (error) {
    await remove(temporary).catch(() => {})
    throw error
  }
}

export async function createDesktopBackup() {
  if (desktopBackupState.getState().busy) throw new Error('已有备份任务在运行')
  const { settings, updateBackup } = settingsStore.getState()
  const { directory, keepCount, includeSensitiveCredentials } = settings.backup
  if (!directory.trim()) throw new Error('请先选择备份目录')

  desktopBackupState.setState({ busy: true, error: null })
  const createdAt = Date.now()
  const fileName = formatBackupFilename(createdAt)
  try {
    const archive = await buildDesktopBackupArchive(includeSensitiveCredentials, createdAt)
    const bytes = await archive.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
    await writeBackup(directory, fileName, bytes)
    if (settingsStore.getState().settings.backup.directory === directory) {
      await updateBackup({ lastBackupAt: createdAt, lastBackupFile: fileName })
    }
    await pruneBackups(directory, keepCount, fileName)
    return fileName
  } catch (error) {
    desktopBackupState.setState({ error: error instanceof Error ? error.message : String(error) })
    throw error
  } finally {
    desktopBackupState.setState({ busy: false })
  }
}

export function startDesktopBackupSchedule(): () => void {
  if (!isTauriRuntime()) return () => {}

  let timer: ReturnType<typeof setTimeout> | undefined
  let lastAttempt = 0
  const startedAt = Date.now()
  let stopped = false

  function schedule() {
    clearTimeout(timer)
    const { backup } = settingsStore.getState().settings
    const hours = backupIntervalHours(backup)
    if (stopped || !backup.scheduleEnabled || !backup.directory.trim() || hours === null) return

    const lastRun = Math.max(lastAttempt, Math.min(backup.lastBackupAt ?? startedAt, Date.now()))
    const dueIn = lastRun + hours * millisecondsPerHour - Date.now()
    timer = setTimeout(
      dueIn > maxTimerDelay ? schedule : runBackup,
      Math.min(maxTimerDelay, Math.max(0, dueIn)),
    )
  }

  function runBackup() {
    if (desktopBackupState.getState().busy) {
      timer = setTimeout(schedule, 5000)
      return
    }
    lastAttempt = Date.now()
    void createDesktopBackup().then(schedule, schedule)
  }

  const unsubscribe = settingsStore.subscribe(({ settings }, previous) => {
    if (settings.backup.directory !== previous.settings.backup.directory) lastAttempt = 0
    if (settings.backup !== previous.settings.backup) schedule()
  })
  schedule()
  return () => {
    stopped = true
    clearTimeout(timer)
    unsubscribe()
  }
}
