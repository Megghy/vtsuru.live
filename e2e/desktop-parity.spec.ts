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
    `${baseUrl()}/obs-store/pngtuber?id=10001&channel=secondary_stage&demo=1`,
  )
  const name = page.getByRole('textbox', { name: '表情名称' })
  await name.fill('副频道立绘')
  await page.getByRole('button', { name: '推送同步到 OBS' }).click()
  await expect(page.getByText('已同步本地预览（通道 secondary_stage）')).toBeVisible()
  await page.reload()
  await expect(name).toHaveValue('副频道立绘')
  await page.getByRole('tab', { name: '语音门限 (VAD)' }).click()
  await expect(page.getByText('语音输入来源')).toBeVisible()
  await page.getByRole('tab', { name: '动作与画布' }).click()
  await expect(page.getByText('启用自动眨眼')).toBeVisible()
  await page.getByRole('tab', { name: '表情与差分 (1)' }).click()
  await page.screenshot({ path: info.outputPath('desktop-pngtuber-model.png') })
  await page.getByRole('link', { name: '返回音频驱动' }).click()
  await expect(page.getByRole('textbox', { name: '同步通道名' })).toHaveValue('secondary_stage')
  await page.goto(`${baseUrl()}/client/test?demo=1`)
  await expect(startupToggle).toBeChecked()
})

test('desktop pushes the selected PNGtuber model and Studio reads the same configuration', async ({
  page,
}) => {
  const channel = 'desktop_stage'
  let model = { inputMode: 'client', expressions: [{ id: 'default', name: '原始表情' }] }
  let hash = 'initial'
  const writes: unknown[] = []
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'fixture-token', refreshDate: Date.now() }),
    )
  })
  await page.route(/\/api\/account\/self/, (route) =>
    route.fulfill({ json: { code: 200, data: { id: 562, name: '立绘验收' } } }),
  )
  await page.route(/\/api\/obs-store\/sync\/get-state/, (route) => {
    const params = new URL(route.request().url()).searchParams
    const selected = params.get('channel') === channel
    return route.fulfill({
      json: {
        code: 200,
        data: {
          hash: selected ? hash : 'other-channel',
          changed: true,
          updatedAt: 1,
          data: JSON.stringify(selected ? model : {}),
        },
      },
    })
  })
  await page.route(/\/api\/obs-store\/sync\/update-state/, (route) => {
    const body = route.request().postDataJSON()
    writes.push(body)
    model = JSON.parse(body.data)
    hash = 'saved'
    return route.fulfill({ json: { code: 200, data: { hash, updatedAt: 2 } } })
  })
  await page.goto(`${baseUrl()}/client/pngtuber/model?channel=${channel}`)
  const name = page.getByRole('textbox', { name: '表情名称' })
  await expect(name).toHaveValue('原始表情')
  await name.fill('桌面发布表情')
  expect(writes).toHaveLength(0)
  await page.getByRole('button', { name: '推送同步到 OBS' }).click()
  await expect(page.getByText(`已推送至 OBS（通道 ${channel}）`)).toBeVisible()
  expect(writes).toEqual([
    { component: 'pngtuber', channel, expectedHash: 'initial', data: expect.any(String) },
  ])
  expect(model).toMatchObject({
    inputMode: 'client',
    expressions: [{ id: 'default', name: '桌面发布表情' }],
  })

  await page.goto(`${baseUrl()}/manage/obs-store?component=pngtuber&channel=${channel}`)
  await expect(name).toHaveValue('桌面发布表情')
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

interface QueueShortcutFixtureWindow extends Window {
  fireQueueShortcut: (accelerator: string, state: 'Pressed' | 'Released') => boolean
}

test('native and test buttons run the song and audience queue shortcuts', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'fixture-token', refreshDate: Date.now() }),
    )
    const callbacks = new Map<number, (event: unknown) => void>()
    const handlers = new Map<string, { id: number; index: number }>()
    let callbackId = 0
    const entries = new Map<string, unknown>([
      ['settings', { enableEventFetcher: false, dev_disableDanmakuClient: true }],
      [
        'client.globalShortcuts',
        [
          'song_request_start_next',
          'song_request_finish_and_next',
          'queue_next_batch',
          'queue_finish_and_next_batch',
        ].map((action, index) => ({
          action,
          id: action,
          accelerator: `Control+Shift+${index + 1}`,
          enabled: true,
        })),
      ],
    ])
    Object.assign(window, {
      isTauri: true,
      fireQueueShortcut: (accelerator: string, state: string) => {
        const handler = handlers.get(accelerator)
        if (!handler) return false
        callbacks.get(handler.id)?.({ index: handler.index++, message: { state } })
        return true
      },
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
        transformCallback: (callback: (event: unknown) => void) => {
          callbacks.set(++callbackId, callback)
          return callbackId
        },
        invoke: async (command: string, args: Record<string, unknown> = {}) => {
          switch (command) {
            case 'plugin:store|load':
              return 1
            case 'plugin:store|get':
              return [entries.get(String(args.key)), entries.has(String(args.key))]
            case 'plugin:store|set':
              entries.set(String(args.key), args.value)
              return null
            case 'plugin:window|get_all_windows':
              return ['main']
            case 'plugin:event|listen':
              return 1
            case 'plugin:global-shortcut|is_registered':
              return handlers.has(String(args.shortcut))
            case 'plugin:global-shortcut|unregister':
              for (const shortcut of args.shortcuts as string[]) handlers.delete(shortcut)
              return null
            case 'plugin:global-shortcut|register':
              handlers.set((args.shortcuts as [string])[0], {
                id: (args.handler as { id: number }).id,
                index: 0,
              })
              return null
            default:
              return null
          }
        },
      },
      __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
    })
  })

  const operations: string[] = []
  const queueResponse = Promise.withResolvers<void>()
  let rejectNext = false
  await page.route(/\/api\//, async (route) => {
    const url = new URL(route.request().url())
    let data: unknown = null
    switch (url.pathname) {
      case '/api/account/self':
        data = { id: 42, name: '快捷键验收主播' }
        break
      case '/api/live-request/get-active-and-settings':
        operations.push(`${route.request().method()} ${url.pathname}${url.search}`)
        await queueResponse.promise
        data = {
          songs: [
            {
              id: 1,
              songName: '插队曲目',
              status: 0,
              isPinned: false,
              sortOrder: 0,
              priorityLevel: 9,
              createAt: 1,
            },
            {
              id: 2,
              songName: '置顶曲目',
              status: 0,
              isPinned: true,
              sortOrder: 1,
              priorityLevel: 0,
              createAt: 2,
            },
            { id: 3, songName: '已唱曲目', status: 2, isPinned: true, sortOrder: 0 },
          ],
          setting: { sortType: 2, isReverse: true },
        }
        break
      case '/api/live-request/singing':
        operations.push(`${route.request().method()} ${url.pathname}${url.search}`)
        break
      case '/api/live-request/finish-and-next':
        operations.push(`${route.request().method()} ${url.pathname}`)
        data = { finishedId: 2, next: { id: 1, songName: '插队曲目' } }
        break
      case '/api/queue/next-batch':
        operations.push(`${route.request().method()} ${url.pathname}`)
        if (rejectNext) {
          await route.fulfill({ json: { code: 400, message: '当前直播间未开启叫号' } })
          return
        }
        data = { finishedIds: [], started: [{ id: 31 }, { id: 32 }] }
        break
      case '/api/queue/finish-and-next-batch':
        operations.push(`${route.request().method()} ${url.pathname}`)
        data = { finishedIds: [31, 32], started: [{ id: 33 }] }
        break
    }
    await route.fulfill({ json: { code: 200, data } })
  })

  await page.goto(`${baseUrl()}/client/tools`)
  await page.getByRole('tab', { name: '全局快捷键 (4)' }).click()
  const testAction = (label: string) =>
    page
      .getByText(label, { exact: true })
      .locator('../..')
      .getByRole('button', { name: '测试触发' })
      .click()

  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as QueueShortcutFixtureWindow).fireQueueShortcut(
          'Control+Shift+1',
          'Released',
        ),
      ),
    )
    .toBe(true)
  await page.evaluate(() => {
    const native = window as unknown as QueueShortcutFixtureWindow
    native.fireQueueShortcut('Control+Shift+1', 'Pressed')
    native.fireQueueShortcut('Control+Shift+1', 'Pressed')
  })
  await expect
    .poll(() => operations.slice())
    .toEqual(['GET /api/live-request/get-active-and-settings?id=42'])
  queueResponse.resolve()
  await expect(page.getByText('已开始演唱《置顶曲目》')).toBeVisible()
  await testAction('完成点播并切下一首')
  await expect(page.getByText('已切至《插队曲目》')).toBeVisible()
  await testAction('叫号下一批观众')
  await expect(page.getByText('已叫号 2 人', { exact: true })).toBeVisible()
  await testAction('完成当前批并叫下一批')
  await expect(page.getByText('已完成 2 人，已叫号 1 人')).toBeVisible()
  rejectNext = true
  await testAction('叫号下一批观众')
  await expect(page.getByText('快捷键执行失败：当前直播间未开启叫号')).toBeVisible()
  expect(operations).toEqual([
    'GET /api/live-request/get-active-and-settings?id=42',
    'POST /api/live-request/singing?id=2',
    'POST /api/live-request/finish-and-next',
    'POST /api/queue/next-batch',
    'POST /api/queue/finish-and-next-batch',
    'POST /api/queue/next-batch',
  ])
})

test('clip panel does not offer an export without a live buffer', async ({ page }) => {
  await page.goto(`${baseUrl()}/client/live-manage?demo=1`)
  await page.getByRole('tab', { name: '高能录制切片' }).click()
  await expect(page.getByRole('heading', { name: '直播高能切片' })).toBeVisible()
  await expect(page.getByRole('button', { name: '切出最近 45 秒' })).toBeDisabled()
  await expect(page.getByRole('heading', { name: '已保存切片 (0)' })).toBeVisible()
  await page.getByRole('button', { name: '启动缓存' }).click()
  await expect(page.getByText('请在桌面客户端登录并绑定 B 站直播间')).toBeVisible()
  await expect(page.getByRole('button', { name: '停止缓存' })).toBeDisabled()
  await expect(page.getByRole('heading', { name: '已保存切片 (0)' })).toBeVisible()
})
