import { expect, test } from '@playwright/test'
import JSZip from 'jszip'

import { serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)
const backupDir = 'F:\\Temp\\vtsuru-test-backups'
const oldBackup = 'vtsuru-client-backup-20260101-120000.zip'
const unrelatedFile = 'vtsuru-client-backup-project.zip'

interface BackupFixture {
  entries: [string, unknown][]
  files: [string, number[]][]
  removed: string[]
}

test('native backup writes a redacted archive, retains recent backups and runs across tabs', async ({
  page,
}, info) => {
  await page.clock.install({ time: new Date('2026-12-03T09:00:00Z') })
  await page.addInitScript(
    ({ backupDir, oldBackup, unrelatedFile }) => {
      sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1')
      const entries = new Map<string, unknown>([
        [
          'settings',
          {
            autoStartFetcher: false,
            dev_disableDanmakuClient: true,
            backup: { keepCount: 1, presetHours: 24, customHours: 1 },
          },
        ],
        [
          'webfetcher.obsConfig',
          { address: 'ws://127.0.0.1:4455', password: 'fixture-obs-secret' },
        ],
        ['user.bilibili.cookie', 'fixture-cookie'],
        ['Setting.Speech', { mimo: { mimoApiKey: 'fixture-mimo-key', model: 'mimo-test' } }],
      ])
      const files = new Map<string, number[]>([
        [`${backupDir}\\${oldBackup}`, []],
        [`${backupDir}\\${unrelatedFile}`, []],
      ])
      const removed: string[] = []

      Object.assign(window, {
        isTauri: true,
        readBackupFixture: (): BackupFixture => ({
          entries: [...entries],
          files: [...files],
          removed,
        }),
        __TAURI_INTERNALS__: {
          metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
          transformCallback: () => 1,
          invoke: async (
            command: string,
            args: Record<string, unknown> = {},
            options?: { headers: { path: string } },
          ) => {
            switch (command) {
              case 'plugin:store|load':
              case 'plugin:event|listen':
                return 1
              case 'plugin:store|get':
                return [entries.get(String(args.key)), entries.has(String(args.key))]
              case 'plugin:store|keys':
                return [...entries.keys()]
              case 'plugin:store|entries':
                return [...entries]
              case 'plugin:store|set':
                entries.set(String(args.key), args.value)
                return null
              case 'plugin:path|join':
                return (args.paths as string[]).join('\\')
              case 'plugin:dialog|open':
                return (args.options as { directory: boolean }).directory ? backupDir : null
              case 'plugin:fs|write_file':
                if (!options) throw new Error('缺少备份路径')
                files.set(
                  decodeURIComponent(options.headers.path),
                  Array.from(args as unknown as Uint8Array),
                )
                return null
              case 'plugin:fs|rename': {
                const bytes = files.get(String(args.oldPath))
                if (!bytes) throw new Error('缺少备份临时文件')
                files.set(String(args.newPath), bytes)
                files.delete(String(args.oldPath))
                return null
              }
              case 'plugin:fs|read_dir':
                return [...files.keys()]
                  .filter((path) => path.startsWith(`${args.path}\\`))
                  .map((path) => ({
                    name: path.split('\\').at(-1),
                    isFile: true,
                    isSymlink: false,
                  }))
              case 'plugin:fs|remove':
                removed.push(String(args.path))
                files.delete(String(args.path))
                return null
              default:
                return null
            }
          },
        },
        __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
      })
    },
    { backupDir, oldBackup, unrelatedFile },
  )

  const readFixture = () =>
    page.evaluate(() =>
      (window as unknown as { readBackupFixture(): BackupFixture }).readBackupFixture(),
    )
  await page.goto(`${baseUrl()}/client/settings?demo=1`)
  await page.getByRole('tab', { name: '备份与恢复' }).click()
  const panel = page.getByRole('tabpanel', { name: '备份与恢复' })
  const save = panel.getByRole('button', { name: '立即备份' })
  await expect(save).toBeDisabled()
  await panel.getByRole('button', { name: '选择目录' }).click()
  await expect(panel.getByText(backupDir)).toBeVisible()
  await expect(panel.getByText('每 1 小时备份一次')).toBeVisible()
  await save.click()
  await expect(panel.getByRole('status')).toContainText('上次备份')
  await expect
    .poll(async () => (await readFixture()).removed)
    .toEqual([`${backupDir}\\${oldBackup}`])
  await page.screenshot({ path: info.outputPath('desktop-backup.png') })
  const first = await readFixture()
  const [firstPath, bytes] = first.files.find(([path]) => !path.endsWith(unrelatedFile))!
  const zip = await JSZip.loadAsync(Uint8Array.from(bytes))
  const { json: payload } = JSON.parse(await zip.file('tauri-store.json')!.async('string')) as {
    json: Record<string, unknown>
  }
  expect(payload['user.bilibili.cookie']).toBeUndefined()
  expect(payload['webfetcher.obsConfig']).toEqual({ address: 'ws://127.0.0.1:4455' })
  expect(payload['Setting.Speech']).toEqual({ mimo: { model: 'mimo-test' } })

  await panel.getByRole('switch', { name: '启用定时备份' }).click()
  await expect(panel.getByRole('switch', { name: '启用定时备份' })).toBeChecked()
  await page.getByRole('tab', { name: '常规与采集' }).click()
  await page.clock.fastForward(3_600_000)
  await expect
    .poll(async () => (await readFixture()).removed)
    .toEqual([`${backupDir}\\${oldBackup}`, firstPath])
  const scheduled = await readFixture()
  expect(scheduled.files.map(([path]) => path)).toEqual([
    `${backupDir}\\${unrelatedFile}`,
    expect.stringMatching(/vtsuru-client-backup-\d{8}-\d{6}-\d{3}\.zip$/),
  ])
  expect(Object.fromEntries(scheduled.entries).settings).toMatchObject({
    backup: {
      directory: backupDir,
      scheduleEnabled: true,
      lastBackupFile: scheduled.files[1]![0].split('\\').at(-1),
    },
  })

  await page.getByRole('tab', { name: '备份与恢复' }).click()
  const restoredEntries = structuredClone(payload)
  restoredEntries.settings = { backup: { scheduleEnabled: false } }
  restoredEntries['webfetcher.obsConfig'] = { address: 'ws://127.0.0.1:4466' }
  zip.file('tauri-store.json', JSON.stringify({ json: restoredEntries }))
  await panel.getByLabel('备份 ZIP 文件').setInputFiles({
    name: 'client-backup.zip',
    mimeType: 'application/zip',
    buffer: await zip.generateAsync({ type: 'nodebuffer' }),
  })
  await expect(page.getByText(/已恢复 \d+ 项配置/)).toBeVisible()
  const restored = Object.fromEntries((await readFixture()).entries)
  expect(restored['webfetcher.obsConfig']).toEqual({
    address: 'ws://127.0.0.1:4466',
    password: 'fixture-obs-secret',
  })
  expect(restored['Setting.Speech']).toEqual({
    mimo: { model: 'mimo-test', mimoApiKey: 'fixture-mimo-key' },
  })
})
