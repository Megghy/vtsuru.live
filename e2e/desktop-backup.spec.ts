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
  await page
    .getByRole('dialog', { name: '恢复备份' })
    .getByRole('button', { name: '恢复所选配置' })
    .click()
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

async function legacyBackup(corrupt = false, additionalEntries: [string, unknown][] = []) {
  const zip = new JSZip()
  const payloads = {
    tauriStore: [
      'tauri-store.json',
      [['settings', { backup: { includeSensitiveCredentials: true } }]],
    ],
    persistKv: [
      'idb-persist-kv.json',
      [['vtsuru:setting:danmaku-window', { displayStyle: 'text', showFansMedal: false }], ...additionalEntries],
    ],
    autoActionConfig: [
      'idb-autoaction-config.json',
      [
        [
          'autoAction.items',
          [
            {
              id: 'legacy-rule',
              name: '旧版欢迎规则',
              enabled: false,
              triggerType: 'danmaku',
              actionType: 'send_danmaku',
              template: '欢迎',
              triggerConfig: {},
              actionConfig: {},
            },
          ],
        ],
        ['autoAction.globalInterval', 45],
        ['autoAction.globalMode', 'sequential'],
      ],
    ],
    autoActionUserData: ['idb-autoaction-user-data.json', [['last-count', 15]]],
    autoActionHistory: [
      'idb-autoaction-history.json',
      [
        [
          'autoAction_history_danmaku',
          [
            {
              id: 'legacy-history',
              actionId: 'legacy-rule',
              actionName: '旧版欢迎规则',
              actionType: 'send_danmaku',
              timestamp: 1_790_000_000_000,
              content: '旧版执行记录',
              target: '42',
              success: true,
            },
          ],
        ],
      ],
    ],
  } as const
  const modules = Object.fromEntries(
    Object.entries(payloads).map(([id, [file, entries]]) => {
      if (!(corrupt && id === 'autoActionHistory'))
        zip.file(file, JSON.stringify({ json: entries }))
      return [id, { file, count: entries.length }]
    }),
  )
  zip.file(
    'manifest.json',
    JSON.stringify({
      app: 'vtsuru-client',
      schemaVersion: 1,
      encoding: 'superjson',
      includesSensitiveCredentials: false,
      modules,
    }),
  )
  return {
    name: 'vue-backup.zip',
    mimeType: 'application/zip',
    buffer: await zip.generateAsync({ type: 'nodebuffer' }),
  }
}

test('restores Vue music over an initialized desktop library', async ({ page }) => {
  const musicUrl = `${baseUrl()}/client/music-request?demo=1`
  await page.goto(musicUrl)
  await page.getByText('播放历史 (0)').waitFor()
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('vtsuru.desktop')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const transaction = db.transaction('kv', 'readwrite')
      transaction.objectStore('kv').put({
        key: 'client.musicPlayer.library',
        value: {
          importedVueQueue: true,
          queue: [{ id: 'react', track: { title: 'React queue fixture', source: 'netease', songId: 20 } }],
          history: [{ id: 'react', title: 'React history fixture', status: 'played', time: 1_791_000_000_000 }],
        },
      })
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => reject(transaction.error)
      })
    } finally {
      db.close()
    }
  })
  await page.reload()
  await expect(page.getByRole('list', { name: '待播队列' })).toContainText('React queue fixture')
  await expect(page.getByRole('list', { name: '播放历史' })).toContainText('React history fixture')

  await page.goto(`${baseUrl()}/client/settings?demo=1`)
  await page.getByRole('tab', { name: '备份与恢复' }).click()
  const fixture = await legacyBackup(false, [
    ['vtsuru:setting:music-request:waiting', [{ requestId: 'vue-request', isPinned: true, from: { uid: 42, name: 'Queue requester' }, music: { name: 'Vue queue fixture', from: 1, id: 13, author: ['Vue artist'] } }]],
    ['vtsuru:setting:music-request:history', [{ music: { name: 'Vue history fixture', from: 1, id: 14, author: ['Vue artist'] }, from: { name: 'History requester' }, status: 'played', time: 1_790_000_000_000 }]],
  ])
  await page.getByLabel('备份 ZIP 文件').setInputFiles(fixture)
  const dialog = page.getByRole('dialog', { name: '恢复备份' })
  await dialog.getByRole('button', { name: '恢复所选配置' }).click()
  await page.getByRole('button', { name: '重新加载以应用全部设置' }).click()
  await page.goto(musicUrl)
  const queue = page.getByRole('list', { name: '待播队列' })
  await expect(queue.getByRole('listitem')).toHaveCount(1)
  await expect(queue).toContainText('Vue queue fixture')
  await expect(queue).toContainText('Queue requester')
  await expect(queue.getByText('置顶', { exact: true })).toBeVisible()
  const history = page.getByRole('list', { name: '播放历史' })
  await expect(history.getByRole('listitem')).toHaveCount(1)
  await expect(history).toContainText('Vue history fixture')
  await expect(history).toContainText('History requester')
  await expect(history.getByRole('button', { name: '再次加入' })).toBeEnabled()
})
test('legacy backup validates modules and restores only selected data across reload', async ({
  page,
}, info) => {
  await page.goto(`${baseUrl()}/client/settings?demo=1`)
  const showBackup = () => page.getByRole('tab', { name: '备份与恢复' }).click()
  await showBackup()
  const input = page.getByLabel('备份 ZIP 文件')
  const dialog = page.getByRole('dialog', { name: '恢复备份' })
  const fixture = await legacyBackup()
  await input.setInputFiles(await legacyBackup(true))
  await expect(page.getByText(/无法读取备份.*idb-autoaction-history.json/)).toBeVisible()
  await expect(dialog).toHaveCount(0)
  await input.setInputFiles(fixture)
  await expect(dialog.getByRole('checkbox')).toHaveCount(5)
  await dialog.getByRole('button', { name: '取消' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: '重新加载以应用全部设置' })).toHaveCount(0)

  await input.setInputFiles(fixture)
  await dialog.getByRole('checkbox', { name: '客户端设置' }).uncheck()
  await page.screenshot({ path: info.outputPath('desktop-legacy-backup.png') })
  await dialog.getByRole('button', { name: '恢复所选配置' }).click()
  await expect(page.getByText('已恢复 5 项配置')).toBeVisible()
  await page.getByRole('button', { name: '重新加载以应用全部设置' }).click()
  await showBackup()
  await expect(page.getByRole('switch', { name: '备份中包含敏感凭据' })).not.toBeChecked()
  await page.goto(`${baseUrl()}/client/auto-action?demo=1`)
  await expect(page.getByText('旧版欢迎规则', { exact: true })).toBeVisible()
  const data = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('vtsuru.desktop')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const store = db.transaction('kv').objectStore('kv')
      const keys = [
        'Setting.DanmakuWindow',
        'autoAction.globalSchedule',
        'autoAction.userData.last-count',
        'autoAction_history_danmaku',
      ]
      return await Promise.all(
        keys.map(
          (key) =>
            new Promise<unknown>((resolve, reject) => {
              const request = store.get(key)
              request.onsuccess = () => resolve(request.result?.value)
              request.onerror = () => reject(request.error)
            }),
        ),
      )
    } finally {
      db.close()
    }
  })
  expect(data).toMatchObject([
    { style: 'text', showMedal: false },
    { interval: 45, mode: 'sequential' },
    15,
    [
      {
        category: 'danmaku',
        workflowId: 'legacy-rule',
        workflowName: '旧版欢迎规则',
        renderedContent: '旧版执行记录',
      },
    ],
  ])
})
