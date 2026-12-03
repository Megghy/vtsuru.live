import { expect, test } from '@playwright/test'
import JSZip from 'jszip'

import { serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)
const diagnostics = {
  version: '0.1.16',
  os: 'windows',
  arch: 'x86_64',
  autostartLaunch: false,
  logDir: 'C:\\VTsuru\\logs',
  logFiles: [{ name: 'desktop.log', sizeBytes: 2048, modifiedAt: 1_780_000_000 }],
  rpc: { running: true, port: 29304, connectionCount: 3, lastError: '测试 RPC 错误' },
  heartbeat: {
    lastHeartbeat: '2026-05-28T20:26:40Z',
    elapsedSeconds: 4,
    timeoutSeconds: 30,
    isMonitoring: true,
    timeoutCount: 2,
    autoReloadEnabled: true,
  },
  ffmpeg: {
    available: true,
    path: 'C:\\VTsuru\\ffmpeg.exe',
    source: 'system',
    version: '8.0',
    customPath: null,
    canAutoDownload: true,
    downloading: false,
  },
  activeFfmpegJobs: 2,
  memoryTotal: 16 * 1024 ** 3,
  memoryFree: 6 * 1024 ** 3,
}

interface TestWindow extends Window {
  diagnosticsFixture: {
    fail: boolean
    cancelSave: boolean
    calls: { command: string; args: unknown }[]
    saved: { path: string; bytes: number[] } | null
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1'))
})

test('browser preview explains where to find native diagnostics', async ({ page }) => {
  await page.goto(`${baseUrl()}/client/settings?demo=1`)
  await page.getByRole('tab', { name: '诊断日志' }).click()
  await expect(page.getByText('原生诊断与日志功能仅在桌面客户端中可用。')).toBeVisible()
  await expect(page.getByRole('button', { name: '导出脱敏诊断包' })).toHaveCount(0)
})

test('native diagnostics can retry, open the log folder, reload and save a redacted ZIP', async ({
  page,
}, info) => {
  await page.addInitScript((snapshot) => {
    const fixture: TestWindow['diagnosticsFixture'] = {
      fail: false,
      cancelSave: true,
      calls: [],
      saved: null,
    }
    ;(window as unknown as TestWindow).diagnosticsFixture = fixture
    Object.assign(window, {
      isTauri: true,
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
        transformCallback: () => 1,
        invoke: async (command: string, args: unknown, options?: { headers: { path: string } }) => {
          fixture.calls.push({ command, args })
          switch (command) {
            case 'get_diagnostics_info':
              if (fixture.fail) throw new Error('诊断接口暂不可用')
              return snapshot
            case 'read_diagnostic_logs':
              return [{ name: 'desktop.log', content: 'SESSDATA=[REDACTED]', truncated: true }]
            case 'plugin:dialog|save':
              return fixture.cancelSave ? null : 'C:\\VTsuru\\diagnostics.zip'
            case 'plugin:fs|write_file':
              if (!options) throw new Error('没有保存路径')
              fixture.saved = {
                bytes: Array.from(args as Uint8Array),
                path: decodeURIComponent(options.headers.path),
              }
              return null
            case 'plugin:store|load':
            case 'plugin:event|listen':
              return 1
            case 'plugin:store|get':
              return [null, false]
            default:
              return null
          }
        },
      },
      __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
    })
  }, diagnostics)

  await page.goto(`${baseUrl()}/client/settings?demo=1`)
  await page.getByRole('tab', { name: '诊断日志' }).click()
  const panel = page.getByRole('tabpanel', { name: '诊断日志' })
  await expect(panel.getByText('测试 RPC 错误')).toBeVisible()
  await expect(panel.getByText('4 秒', { exact: true })).toBeVisible()
  await expect(panel.getByText('系统 PATH')).toBeVisible()
  await expect(panel.getByText('10.0 GB / 16.0 GB')).toBeVisible()
  await expect(panel.getByText('desktop.log')).toBeVisible()
  await expect(panel.getByText(/2\.0 KB/)).toBeVisible()
  await page.screenshot({ path: info.outputPath('desktop-diagnostics.png') })

  await page.evaluate(() => {
    ;(window as unknown as TestWindow).diagnosticsFixture.fail = true
  })
  await panel.getByRole('button', { name: '刷新状态' }).click()
  await expect(panel.getByText(/读取诊断状态失败.*诊断接口暂不可用/)).toBeVisible()
  await expect(panel.getByText('desktop.log')).toHaveCount(0)
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).diagnosticsFixture.fail = false
  })
  await panel.getByRole('button', { name: '刷新状态' }).click()
  await expect(panel.getByText('desktop.log')).toBeVisible()
  await panel.getByRole('button', { name: '打开日志目录' }).click()
  await panel.getByRole('button', { name: '重载主界面' }).click()

  const exportButton = panel.getByRole('button', { name: '导出脱敏诊断包' })
  const readFixture = () =>
    page.evaluate(() => (window as unknown as TestWindow).diagnosticsFixture)
  await exportButton.click()
  await expect(exportButton).toBeEnabled()
  const cancelled = await readFixture()
  expect(cancelled.calls.map(({ command }) => command)).toEqual(
    expect.arrayContaining(['open_log_dir', 'reload_main_window', 'plugin:dialog|save']),
  )
  expect(cancelled.calls.some(({ command }) => command === 'read_diagnostic_logs')).toBe(false)
  expect(cancelled.saved).toBeNull()

  await page.evaluate(() => {
    ;(window as unknown as TestWindow).diagnosticsFixture.cancelSave = false
  })
  await exportButton.click()
  await expect(page.getByText('脱敏诊断包已导出')).toBeVisible()
  const exported = await readFixture()
  expect(exported.calls).toContainEqual({
    command: 'read_diagnostic_logs',
    args: { maxBytesPerFile: 1024 * 1024 },
  })
  expect(exported.saved?.path).toBe('C:\\VTsuru\\diagnostics.zip')
  const zip = await JSZip.loadAsync(Uint8Array.from(exported.saved!.bytes))
  expect(JSON.parse(await zip.file('diagnostics.json')!.async('string'))).toMatchObject({
    diagnostics,
  })
  const log = await zip.file('logs/desktop.log')!.async('string')
  expect(log).toContain('仅包含已脱敏的末尾部分')
  expect(log).toContain('SESSDATA=[REDACTED]')
})
