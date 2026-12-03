import { expect, test, type Page } from '@playwright/test'

import { mockRealtimeGateway, serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)
const api = /^https:\/\/(?:failover-)?api\.vtsuru\.suki\.club\//

function model() {
  const url = `${hostUrl()}/scene-model`
  return {
    id: 'main',
    name: '场景立绘',
    idleImage: `${url}/idle.svg`,
    speakingImage: `${url}/talk.svg`,
    shoutImage: `${url}/shout.svg`,
  }
}

function mockImages(page: Page) {
  return page.route('**/scene-model/*.svg', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="green"/></svg>',
    }),
  )
}

test('scene canvas renders the widget on its channel and receives PNGTuber drawer actions', async ({
  page,
}) => {
  const expression = model()
  await mockImages(page)
  await page.route(api, (route) => route.fulfill({ json: { code: 200, data: null } }))
  await page.addInitScript((expression) => {
    localStorage.setItem(
      'vtsuru_obs_demo_state:10001:pngtuber:default',
      JSON.stringify({ expressions: [expression], defaultExpressionId: expression.id }),
    )
  }, expression)
  await page.goto(`${hostUrl()}/manage`)
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await page.goto(`${hostUrl()}/manage/obs-scene-editor`)
  await page.getByRole('button', { name: '添加图层' }).click()
  await page.getByRole('menuitem', { name: '互动小组件' }).hover()
  await page.getByRole('menuitem', { name: /PNGTuber 反应立绘/ }).click()

  const iframe = page.locator(
    '[data-layer-type="vtsuru-widget"] iframe[src*="/obs-store/pngtuber"]',
  )
  await expect(iframe).toHaveAttribute('src', /id=10001&channel=default/)
  const avatar = iframe.contentFrame().getByRole('img', { name: expression.name })
  await expect(avatar).toHaveAttribute('src', expression.idleImage)

  await page.getByRole('button', { name: '原始像素' }).click()
  await expect(iframe).toHaveAttribute('src', /scaleMode=native/)
  await expect(avatar).toHaveAttribute('src', expression.idleImage)
  await page.getByRole('button', { name: '配置组件外观/规则' }).click()
  await page.getByRole('button', { name: '测试说话', exact: true }).click()
  await expect(avatar).toHaveAttribute('src', expression.speakingImage)
  await expect(avatar).toHaveAttribute('src', expression.idleImage)
})

test('published scenes use channel audio even when the standalone PNGTuber uses its microphone', async ({
  page,
}) => {
  const expression = model()
  await mockImages(page)
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: () => {
        document.documentElement.dataset.requestedMic = 'true'
        return Promise.reject(new Error('Unexpected capture'))
      },
    })
  })
  const sceneDocument = {
    version: 1,
    canvas: { width: 640, height: 360 },
    activeSceneId: 'main',
    sceneOrder: ['main'],
    scenes: { main: { id: 'main', name: '主场景', layerIds: ['model'] } },
    layers: {
      model: {
        id: 'model',
        name: '立绘',
        type: 'vtsuru-widget',
        x: 0,
        y: 0,
        width: 320,
        height: 320,
        visible: true,
        opacity: 1,
        widget: {
          componentId: 'pngtuber',
          configMode: 'shared',
          channelId: 'model',
          scaleMode: 'fit',
        },
      },
    },
  }
  await page.route(api, (route) => {
    const path = new URL(route.request().url()).pathname
    const data =
      path === '/api/obs-scene/public/scene-test'
        ? { ownerUserId: 562, data: sceneDocument, changed: true }
        : path === '/api/obs-store/sync/get-state'
          ? {
              hash: 'model',
              changed: true,
              data: JSON.stringify({
                inputMode: 'microphone',
                expressions: [expression],
                defaultExpressionId: expression.id,
              }),
            }
          : null
    return route.fulfill({ json: { code: 200, data } })
  })
  const topic = 'pngtuber:channel:562:model'
  await mockRealtimeGateway(page, (method, args) =>
    method === 'Subscribe' && args[0] === topic
      ? [topic, 'state', { expressionId: expression.id, isSpeaking: true, volume: 100 }]
      : undefined,
  )
  await page.goto(`${hostUrl()}/obs/scene?key=scene-test`)
  await expect(page.getByRole('img', { name: expression.name })).toHaveAttribute(
    'src',
    expression.shoutImage,
  )
  await expect(page.locator('html')).not.toHaveAttribute('data-requested-mic')
})

test('the OBS setup guide shows source order, copyable slots and model capture steps', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.route(api, (route) => route.fulfill({ json: { code: 200, data: null } }))
  await page.goto(`${hostUrl()}/manage`)
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await page.goto(`${hostUrl()}/manage/obs-scene-editor`)
  await page.getByRole('button', { name: /OBS 槽位输出/ }).click()
  const guide = page.getByRole('dialog', { name: /OBS 浏览器源槽位与分层接入/ })
  await expect(guide.getByRole('tab', { name: '分层布局' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  const layout = guide.getByRole('tabpanel', { name: '分层布局' })
  await expect(layout.getByText(/浏览器源尺寸 \d+ × \d+/)).toBeVisible()
  await expect(layout.getByText('OBS 来源顺序（从上到下）')).toBeVisible()
  const sourceOrder = await layout.getByText(/\d+\. (浏览器槽位|OBS 原生源)：/).allTextContents()
  const modelIndex = sourceOrder.findIndex((text) => text.includes('VTube Studio'))
  expect(modelIndex).toBeGreaterThan(0)
  expect(sourceOrder[modelIndex - 1]).toContain('浏览器槽位')
  expect(sourceOrder[modelIndex + 1]).toContain('浏览器槽位')

  const url = await layout.getByRole('textbox').first().inputValue()
  expect(new URL(url).pathname).toBe('/obs/scene')
  expect(new URL(url).searchParams.get('slot')).toBe('0')
  await layout.getByRole('button', { name: '复制链接' }).first().click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(url)

  await layout.getByRole('button', { name: '连接本地 OBS' }).click()
  await expect(
    guide.getByRole('tabpanel', { name: 'OBS 连接' }).getByText('OBS WebSocket 地址'),
  ).toBeVisible()
  await guide.getByRole('tab', { name: '模型捕获' }).click()
  await expect(guide.getByText(/在 VTube Studio 的摄像头设置中启用 Spout2/)).toBeVisible()
  await expect(guide.getByText('Veadotube 与 PNGTuber Plus')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(guide).toBeHidden()
})

test('the setup guide creates and reorders browser slots around native OBS sources', async ({
  page,
}) => {
  const sceneName = '录制场景'
  const nativeModel = { sourceName: 'VTube Studio', sceneItemId: 1, inputKind: 'game_capture' }
  const gameName = '游戏捕获 - 主画面'
  const unrelated = { sourceName: '本地提示', sceneItemId: 2, inputKind: 'text_gdiplus' }
  const sceneItems = [unrelated, nativeModel]
  const created: string[] = []
  const transforms = new Map<number, unknown>()
  await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:4455\/?$/, (socket) => {
    socket.send(JSON.stringify({ op: 0, d: { obsWebSocketVersion: '5.0.0', rpcVersion: 1 } }))
    socket.onMessage((message) => {
      const { op, d } = JSON.parse(String(message))
      if (op === 1) {
        socket.send(JSON.stringify({ op: 2, d: { negotiatedRpcVersion: 1 } }))
        return
      }
      if (op !== 6) return
      const request = d.requestData
      let responseData: unknown
      switch (d.requestType) {
        case 'GetVideoSettings':
          responseData = { baseWidth: 1280, baseHeight: 720 }
          break
        case 'GetSceneList':
          responseData = { currentProgramSceneName: sceneName, scenes: [{ sceneName }] }
          break
        case 'GetSceneItemList':
          responseData = { sceneItems }
          break
        case 'GetInputList':
          responseData = {
            inputs: sceneItems
              .filter(({ inputKind }) => !request?.inputKind || request.inputKind === inputKind)
              .map(({ sourceName }) => ({ inputName: sourceName })),
          }
          break
        case 'CreateInput': {
          created.push(request.inputName)
          const sceneItemId = sceneItems.length + 1
          sceneItems.push({
            sourceName: request.inputName,
            sceneItemId,
            inputKind: 'browser_source',
          })
          responseData = { sceneItemId }
          break
        }
        case 'SetSceneItemIndex': {
          const index = sceneItems.findIndex(
            ({ sceneItemId }) => sceneItemId === request.sceneItemId,
          )
          const [item] = sceneItems.splice(index, 1)
          sceneItems.splice(request.sceneItemIndex, 0, item!)
          break
        }
        case 'SetSceneItemTransform':
          transforms.set(request.sceneItemId, request.sceneItemTransform)
          break
      }
      socket.send(
        JSON.stringify({
          op: 7,
          d: {
            requestType: d.requestType,
            requestId: d.requestId,
            requestStatus: { result: true, code: 100 },
            responseData,
          },
        }),
      )
    })
  })
  await page.route(api, (route) => route.fulfill({ json: { code: 200, data: null } }))
  await page.goto(`${hostUrl()}/manage`)
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await page.goto(`${hostUrl()}/manage/obs-scene-editor`)
  await page.getByRole('button', { name: /OBS 槽位输出/ }).click()
  const guide = page.getByRole('dialog', { name: /OBS 浏览器源槽位与分层接入/ })
  await guide.getByRole('button', { name: '连接本地 OBS' }).click()
  await guide.getByRole('button', { name: '直连测试' }).click()
  await expect(guide.getByText(`当前 OBS 场景：${sceneName}`, { exact: false })).toBeVisible()
  await guide.getByRole('tab', { name: '分层布局' }).click()
  const sync = guide.getByRole('button', { name: '一键同步分层布局到 OBS' })
  await sync.click()
  await expect(guide.getByText(`OBS 中未找到源「${gameName}」`)).toBeVisible()
  expect(created.length).toBeGreaterThan(2)
  expect(sceneItems[0]).toBe(unrelated)
  const modelIndex = sceneItems.indexOf(nativeModel)
  expect(sceneItems[modelIndex - 1]?.inputKind).toBe('browser_source')
  expect(sceneItems[modelIndex + 1]?.inputKind).toBe('browser_source')
  expect(transforms.get(1)).toMatchObject({ alignment: 0, boundsWidth: 320 })

  const initialCount = created.length
  await sync.click()
  await expect(guide.getByText(`OBS 中未找到源「${gameName}」`)).toBeVisible()
  expect(created).toHaveLength(initialCount)
})

test('OBS setup can dispatch the same layout through a connected desktop bridge', async ({
  page,
}) => {
  const scene = '桌面录制场景'
  const layouts: unknown[] = []
  await page.route('http://127.0.0.1:29304/health', (route) =>
    route.fulfill({
      json: { rpc: true, version: '99.0.0' },
      headers: { 'access-control-allow-origin': '*' },
    }),
  )
  await page.routeWebSocket('ws://127.0.0.1:29304/rpc', (socket) => {
    socket.onMessage((message) => {
      const { m, a, i } = JSON.parse(String(message))
      const results: Record<string, unknown> = {
        obsGetStatus: {
          connected: true,
          scenes: [scene],
          currentScene: scene,
          baseWidth: 1920,
          baseHeight: 1080,
        },
        obsGetFilterCapabilities: {
          filterKinds: [],
          hasShaderFilter: false,
          hasCompositeBlur: false,
          canStageLocalAssets: false,
        },
        obsSyncSceneLayout: { ok: true, message: '桌面端布局同步完成' },
      }
      if (m === 'obsSyncSceneLayout') layouts.push(a[0])
      socket.send(JSON.stringify({ t: 's', i, r: results[m] }))
    })
  })
  await page.route(api, (route) => route.fulfill({ json: { code: 200, data: null } }))
  await page.goto(`${hostUrl()}/manage`)
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await page.goto(`${hostUrl()}/manage/obs-scene-editor`)
  await page.getByRole('button', { name: /OBS 槽位输出/ }).click()
  const guide = page.getByRole('dialog', { name: /OBS 浏览器源槽位与分层接入/ })
  await guide.getByRole('button', { name: '连接本地 OBS' }).click()
  await guide.getByRole('button', { name: '探测桌面桥接' }).click()
  await expect(guide.getByText(`当前 OBS 场景：${scene}`, { exact: false })).toBeVisible()
  await guide.getByRole('tab', { name: '分层布局' }).click()
  await guide.getByRole('button', { name: '一键同步分层布局到 OBS' }).click()
  await expect(page.getByText('桌面端布局同步完成')).toBeVisible()
  expect(layouts).toHaveLength(1)
  expect(layouts[0]).toMatchObject({
    sceneName: scene,
    items: expect.arrayContaining([
      expect.objectContaining({ kind: 'browser-slot', url: expect.stringContaining('slot=0') }),
      expect.objectContaining({
        kind: 'obs-source',
        sourceName: 'VTube Studio',
        applyTransform: true,
      }),
    ]),
  })
})

test('scene danmuji edits preview styling immediately and saves it to the layer', async ({
  page,
}) => {
  await page.route(api, (route) => route.fulfill({ json: { code: 200, data: null } }))
  await page.goto(`${hostUrl()}/manage`)
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await page.goto(`${hostUrl()}/manage/obs-scene-editor`)
  const frame = page.locator('[data-layer-id="layer_danmuji"] iframe')
  await expect(frame.contentFrame().locator('main[data-host="obs"]')).toBeAttached()
  await expect(frame).toHaveAttribute('src', /fontSize=18/)
  await page.getByText('侧栏弹幕机', { exact: true }).click()
  await page.getByRole('button', { name: '弹幕机配置与预览' }).click()
  const config = page.getByRole('dialog', { name: '弹幕机配置与预览' })
  const content = config.getByText('晚上好！今天的歌单好好听', { exact: true })
  await expect(content).toHaveCSS('font-size', '18px')
  await config.getByRole('textbox', { name: '基础字号 (px)', exact: true }).fill('32')
  await config.getByRole('textbox', { name: '基础字号 (px)', exact: true }).press('Tab')
  await expect(content).toHaveCSS('font-size', '32px')
  await expect(frame).toHaveAttribute('src', /fontSize=18/)
  await config.getByRole('button', { name: '保存并同步' }).click()
  await expect(config).toBeHidden()
  await expect(frame).toHaveAttribute('src', /fontSize=32/)
  await page.getByRole('button', { name: '弹幕机配置与预览' }).click()
  await expect(config.getByRole('textbox', { name: '基础字号 (px)', exact: true })).toHaveValue(
    '32',
  )
})

test('scene question display previews samples and synchronizes the rectangular layer radius', async ({
  page,
}) => {
  await page.route(api, (route) => route.fulfill({ json: { code: 200, data: null } }))
  await page.goto(`${hostUrl()}/manage`)
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await page.goto(`${hostUrl()}/manage/obs-scene-editor`)
  await page.getByText('歌回 / 杂谈舞台', { exact: true }).click()
  await page.getByText('上屏提问箱卡片', { exact: true }).click()
  const layer = page.locator('[data-layer-id="layer_chat_question"]')
  await page.getByRole('button', { name: '提问箱投屏配置与预览' }).click()
  const dialog = page.getByRole('dialog', { name: '提问箱投屏配置与预览' })
  const preview = dialog.frameLocator('iframe')
  const short = preview.getByText('晚上好！这周会有点歌专场吗？')
  await expect(short).toBeVisible()
  await dialog.getByRole('tab', { name: '长示例' }).click()
  await expect(preview.getByText(/最近一直在看每场杂谈和歌回/)).toBeVisible()
  await dialog.getByRole('tab', { name: '空白' }).click()
  await expect(preview.getByText(/最近一直在看每场杂谈和歌回/)).toBeHidden()
  await dialog.getByRole('tab', { name: '短示例' }).click()
  const radius = dialog.getByRole('textbox', { name: '圆角', exact: true })
  await radius.fill('32')
  await radius.press('Tab')
  await expect(preview.locator('[data-slot="overlay-surface"]')).toHaveCSS('border-radius', '32px')
  await dialog.getByRole('button', { name: '保存并同步' }).click()
  await expect(dialog).toBeHidden()
  await expect(layer).toHaveCSS('border-radius', '32px')
  await page.getByRole('button', { name: '提问箱投屏配置与预览' }).click()
  await expect(radius).toHaveValue('32')
})
