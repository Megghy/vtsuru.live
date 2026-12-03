import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1'))
  await page.route(/\/hub\//, (route) => route.abort())
  await page.route(/\/api\//, (route) => route.fulfill({ json: { code: 200, data: {} } }))
})

test('desktop diagnostics and PNGtuber model retain workspace and channel', async ({
  page,
}, info) => {
  await page.goto(`${baseUrl()}/client/test?demo=1`)
  await expect(page.getByRole('heading', { name: '开发与测试工具' })).toBeVisible()
  await page.getByRole('button', { name: '测试触发提问通知' }).click()
  await expect(page.getByText('这是一条测试问题')).toBeVisible()
  const startupToggle = page.getByRole('switch', { name: '启动时跳过弹幕连接' })
  await startupToggle.check()
  await expect(startupToggle).toBeChecked()
  await page.evaluate(() => {
    document
      .querySelector('main[data-host=desktop]')!
      .setAttribute('data-test-instance', 'original')
  })
  await page.getByRole('link', { name: '跳转弹幕机配置' }).click()
  await expect(page.getByRole('heading', { name: '桌面弹幕悬浮窗' })).toBeVisible()
  await expect(page.locator('main[data-host=desktop]')).toHaveAttribute(
    'data-test-instance',
    'original',
  )
  await page.getByRole('button', { name: 'PNGtuber 驱动' }).click()
  await page.getByRole('textbox', { name: '同步通道名' }).fill('secondary_stage')
  await page.getByRole('link', { name: '模型设置' }).click()
  await expect(page.getByRole('heading', { name: 'PNGtuber 模型' })).toBeVisible()
  await expect(page.getByTitle('PNGtuber 模型预览')).toHaveAttribute(
    'src',
    '/obs-store/pngtuber?id=10001&channel=secondary_stage&demo=1',
  )
  await expect(page.getByRole('link', { name: '编辑模型' })).toHaveAttribute(
    'href',
    '/manage/obs-store?component=pngtuber&channel=secondary_stage&demo=1',
  )
  const [editor] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: '编辑模型' }).click(),
  ])
  await expect(editor.getByPlaceholder('default')).toHaveValue('secondary_stage')
  await editor.close()
  await page.screenshot({ path: info.outputPath('desktop-pngtuber-model.png') })
  await page.getByRole('link', { name: '返回音频驱动' }).click()
  await expect(page.getByRole('textbox', { name: '同步通道名' })).toHaveValue('secondary_stage')
  await page.goto(`${baseUrl()}/client/test?demo=1`)
  await expect(startupToggle).toBeChecked()
})

test('native IPC reads Vue settings and toggles overlay click-through with the Rust signature', async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    const entries = new Map<string, unknown>([
      [
        'settings',
        {
          enableEventFetcher: false,
          useDanmakuClientType: 'direct',
          dev_disableDanmakuClient: true,
        },
      ],
      [
        'vtsuru:setting:danmaku-window',
        {
          showFansMedal: false,
          showGuardIcon: false,
          interactive: false,
          displayStyle: 'text',
          fontSize: 22,
          filterTypes: ['SC'],
        },
      ],
    ])
    const calls: Array<{ command: string; args: Record<string, unknown> }> = []
    const native = {
      isTauri: true,
      desktopParityIpc: calls,
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
        transformCallback: () => 1,
        invoke: async (command: string, args: Record<string, unknown> = {}) => {
          calls.push({ command, args })
          switch (command) {
            case 'get_client_capabilities':
              return {
                version: '0.1.16',
                apiLevel: 3,
                os: 'windows',
                arch: 'x86_64',
                features: ['overlay_click_through_hotzone'],
              }
            case 'plugin:store|load':
              return 1
            case 'plugin:store|get':
              return [entries.get(String(args.key)), entries.has(String(args.key))]
            case 'plugin:store|set':
              entries.set(String(args.key), args.value)
              return null
            case 'plugin:window|get_all_windows':
              return ['main', 'danmaku-window']
            case 'plugin:event|listen':
              return 1
            case 'set_overlay_click_through':
              if (args.label !== 'danmaku-window' || typeof args.enabled !== 'boolean')
                throw new Error('invalid Rust IPC arguments')
              return null
            default:
              return null
          }
        },
      },
      __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
    }
    Object.assign(window, native)
  })
  await page.goto(`${baseUrl()}/client/danmaku-window-manage?demo=1`)
  await expect(page.getByRole('heading', { name: '桌面弹幕悬浮窗' })).toBeVisible()
  await expect(page.getByRole('button', { name: '解除穿透' })).toBeVisible()
  await expect(page.getByText('极简无边框文字')).toBeVisible()
  await page.getByRole('button', { name: '解除穿透' }).click()
  const readInvocations = () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            desktopParityIpc: Array<{ command: string; args: Record<string, unknown> }>
          }
        ).desktopParityIpc,
    )
  await expect.poll(readInvocations).toContainEqual({
    command: 'set_overlay_click_through',
    args: { label: 'danmaku-window', enabled: false },
  })
  await page.getByRole('button', { name: '开发与测试工具' }).click()
  await expect(page.getByRole('switch', { name: '启动时跳过弹幕连接' })).toBeChecked()
  expect(
    (await readInvocations()).filter((call) => call.command === 'get_client_capabilities'),
  ).toHaveLength(1)
  await page.screenshot({ path: info.outputPath('desktop-native-diagnostics.png') })
})
