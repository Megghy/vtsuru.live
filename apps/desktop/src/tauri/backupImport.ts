import JSZip from 'jszip'
import superjson from 'superjson'

import { AUTO_ACTION_USER_DATA_PREFIX } from '../auto-action/expressionEvaluator'
import { ruleToFlow } from '../auto-action/flowMapper'
import type { AutoActionItem, ActionHistoryRecord } from '../auto-action/types'
import { migrateDanmakuSettings, migrateGiftSettings } from '../stores/legacyOverlaySettings'
import { migrateSpeechSettings, SPEECH_KEY } from '../stores/speechSettings'

const modules = [
  ['tauriStore', '客户端设置'],
  ['persistKv', '通用本地设置'],
  ['autoActionConfig', '自动操作配置'],
  ['autoActionUserData', '自动操作脚本持久化数据'],
  ['autoActionHistory', '自动操作历史记录'],
] as const

type Entry = [string, unknown]
type BackupModule = { id: string; label: string; entries: Entry[] }

export interface DesktopBackupPreview {
  legacy: boolean
  includesSensitiveCredentials: boolean
  modules: BackupModule[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isEntry(value: unknown): value is Entry {
  return (
    Array.isArray(value) && value.length === 2 && typeof value[0] === 'string' && value[0] !== ''
  )
}

async function readPayload(zip: JSZip, filename: string): Promise<unknown> {
  const file = zip.file(filename)
  if (!file) throw new Error(`备份压缩包缺少 ${filename}`)
  return superjson.parse(await file.async('string'))
}

async function readLegacyModule(
  zip: JSZip,
  metadata: Record<string, unknown>,
  [id, label]: (typeof modules)[number],
): Promise<BackupModule> {
  const info = metadata[id]
  if (!isRecord(info) || typeof info.file !== 'string') throw new Error(`备份缺少「${label}」清单`)
  const entries = await readPayload(zip, info.file)
  if (!Array.isArray(entries) || !entries.every(isEntry) || entries.length !== info.count) {
    throw new Error(`「${label}」记录与备份清单不一致`)
  }
  return { id, label, entries }
}

export async function inspectDesktopBackup(file: File): Promise<DesktopBackupPreview> {
  const zip = await JSZip.loadAsync(file)
  const manifestFile = zip.file('manifest.json')
  const manifest: unknown = manifestFile ? JSON.parse(await manifestFile.async('string')) : null
  if (
    manifestFile &&
    (!isRecord(manifest) ||
      manifest.app !== 'vtsuru-client' ||
      manifest.schemaVersion !== 1 ||
      manifest.encoding !== 'superjson')
  )
    throw new Error('不支持的客户端备份格式')

  const legacyModules = isRecord(manifest) ? manifest.modules : undefined
  const includesSensitiveCredentials =
    isRecord(manifest) && manifest.includesSensitiveCredentials === true
  if (legacyModules !== undefined) {
    if (!isRecord(legacyModules)) throw new Error('备份模块清单格式无效')
    return {
      legacy: true,
      includesSensitiveCredentials,
      modules: await Promise.all(
        modules.map((module) => readLegacyModule(zip, legacyModules, module)),
      ),
    }
  }

  const payload = await readPayload(zip, 'tauri-store.json')
  if (!isRecord(payload)) throw new Error('客户端配置格式无效')
  return {
    legacy: false,
    includesSensitiveCredentials,
    modules: [{ id: 'desktop', label: '客户端配置', entries: Object.entries(payload) }],
  }
}

type LegacyHistoryRecord = Omit<
  ActionHistoryRecord,
  'category' | 'workflowId' | 'workflowName' | 'triggerType' | 'renderedContent' | 'targetUser'
> & {
  actionId: string
  actionName: string
  content: string
  target?: string
}

function upgradeHistory(
  entries: Map<string, unknown>,
  key: string,
  category: ActionHistoryRecord['category'],
) {
  const history = entries.get(key) as LegacyHistoryRecord[] | undefined
  if (!history) return
  entries.set(
    key,
    history.map(({ actionId, actionName, content, target, ...item }) => ({
      ...item,
      category,
      workflowId: actionId,
      workflowName: actionName,
      renderedContent: content,
      targetUser: target,
    })),
  )
}

function upgradeActionConfig(entries: Map<string, unknown>) {
  const items = entries.get('autoAction.items') as AutoActionItem[] | undefined
  if (items) entries.set('autoAction.workflows.v2', items.map(ruleToFlow))
  const interval = entries.get('autoAction.globalInterval')
  const mode = entries.get('autoAction.globalMode')
  if (interval !== undefined || mode !== undefined) {
    entries.set('autoAction.globalSchedule', { interval: interval ?? 300, mode: mode ?? 'random' })
  }
  for (const key of [
    'autoAction.items',
    'autoAction.globalInterval',
    'autoAction.globalMode',
    'autoAction.lastGlobalIndex',
  ]) {
    entries.delete(key)
  }
}

const localSettings = [
  [
    'vtsuru:setting:danmaku-window',
    'Setting.DanmakuWindow',
    (value: unknown) =>
      migrateDanmakuSettings(value as Parameters<typeof migrateDanmakuSettings>[0]),
  ],
  [
    'vtsuru:setting:gift-window',
    'Setting.GiftWindow',
    (value: unknown) => migrateGiftSettings(value as Parameters<typeof migrateGiftSettings>[0]),
  ],
  [
    'vtsuru:setting:speech',
    SPEECH_KEY,
    (value: unknown) =>
      migrateSpeechSettings(value as Parameters<typeof migrateSpeechSettings>[0], true),
  ],
] as const

function upgradeLocalSettings(entries: Map<string, unknown>) {
  for (const [oldKey, newKey, migrate] of localSettings) {
    if (!entries.has(oldKey)) continue
    entries.set(newKey, migrate(entries.get(oldKey)))
    entries.delete(oldKey)
  }
}

function upgradeLegacyModule({ id, entries }: BackupModule): Map<string, unknown> {
  if (id === 'autoActionUserData') {
    return new Map(
      entries.map(([key, value]) => [
        key.startsWith(AUTO_ACTION_USER_DATA_PREFIX)
          ? key
          : `${AUTO_ACTION_USER_DATA_PREFIX}${key}`,
        value,
      ]),
    )
  }
  const upgraded = new Map(entries)
  if (id === 'persistKv') upgradeLocalSettings(upgraded)
  if (id === 'autoActionConfig') upgradeActionConfig(upgraded)
  if (id === 'autoActionHistory') {
    upgradeHistory(upgraded, 'autoAction_history_danmaku', 'danmaku')
    upgradeHistory(upgraded, 'autoAction_history_privateMsg', 'privateMsg')
    upgradeHistory(upgraded, 'autoAction_history_command', 'command')
  }
  return upgraded
}

export function selectBackupEntries(preview: DesktopBackupPreview, selected: ReadonlySet<string>) {
  const entries = new Map<string, unknown>()
  for (const module of preview.modules) {
    if (!selected.has(module.id)) continue
    for (const [key, value] of preview.legacy ? upgradeLegacyModule(module) : module.entries) {
      entries.set(key, value)
    }
  }
  return entries
}
