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
