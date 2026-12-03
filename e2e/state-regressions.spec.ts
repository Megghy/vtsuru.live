import { expect, test, type Page, type WebSocketRoute } from '@playwright/test'

import { EventDataTypes } from '../packages/api/src/generated/model/eventDataTypes'
import type { RequestObsSyncUpdate } from '../packages/api/src/generated/model/requestObsSyncUpdate'
import type { RequestSaveDraft } from '../packages/api/src/generated/model/requestSaveDraft'
import type { RequestStartOpenLiveModel } from '../packages/api/src/generated/model/requestStartOpenLiveModel'
import { mockRealtimeGateway, serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

const api = /^https:\/\/(?:failover-)?api\.vtsuru\.suki\.club\//
const account = { id: 562, name: '本地验收主播' }
const token = 'token=local-e2e-fixture'

async function openCounterSettings(page: Page) {
  await page.goto(`${hostUrl()}/manage/obs-store?${token}`)
  await page.getByRole('button', { name: /直播挑战计数器/ }).click()
}

test('an edit made during OBS settings load keeps the server fields it did not change', async ({
  page,
}) => {
  const requested = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const writes: RequestObsSyncUpdate[] = []
  const remoteState = { title: '原计数器', count: 19, step: 7, prefix: '累计' }
  await page.route(api, async (route) => {
    const { pathname, searchParams } = new URL(route.request().url())
    if (
      pathname === '/api/obs-store/sync/get-state' &&
      searchParams.get('component') === 'counter'
    ) {
      requested.resolve()
      await release.promise
      await route.fulfill({
        json: {
          code: 200,
          data: { hash: 'existing', changed: true, data: JSON.stringify(remoteState) },
        },
      })
      return
    }
    if (pathname === '/api/obs-store/sync/update-state') {
      writes.push(route.request().postDataJSON())
      await route.fulfill({
        json: { code: 200, data: { hash: 'updated', changed: false, data: null } },
      })
      return
    }
    await route.fulfill({
      json: { code: 200, data: pathname === '/api/account/self' ? account : null },
    })
  })
  await mockRealtimeGateway(page, () => undefined)

  await openCounterSettings(page)
  await requested.promise
  await page.locator('input[value="挑战死亡计数"]').fill('只修改标题')
  release.resolve()
  await expect(page.getByText('19', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '推送同步到 OBS' }).click()
  await expect(page.getByText(/已推送至 OBS/)).toBeVisible()
  expect(writes).toHaveLength(1)
  expect(writes[0]?.expectedHash).toBe('existing')
  expect(JSON.parse(writes[0]!.data)).toMatchObject({ ...remoteState, title: '只修改标题' })
  await page.getByRole('button', { name: '推送同步到 OBS' }).focus()
  await page.screenshot({ path: test.info().outputPath('counter-fields-preserved.png') })
})

test('an OBS source fetches the latest snapshot after a refresh arrives during its first request', async ({
  page,
}) => {
  const requested = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const userId = 7301
  const channel = 'refresh'
  let loads = 0
  await page.route(api, async (route) => {
    if (new URL(route.request().url()).pathname !== '/api/obs-store/sync/get-state') {
      await route.fulfill({ json: { code: 200, data: null } })
      return
    }
    const call = ++loads
    requested.resolve()
    if (call === 1) await release.promise
    const title = call === 1 ? '旧服务器状态' : '最新服务器状态'
    await route.fulfill({
      json: {
        code: 200,
        data: { hash: `version-${call}`, changed: true, data: JSON.stringify({ title }) },
      },
    })
  })
  await mockRealtimeGateway(page, () => undefined)
  await page.goto(`${hostUrl()}/obs-store/counter?id=${userId}&channel=${channel}`)
  await requested.promise
  await page.evaluate((name) => {
    const bus = new BroadcastChannel(name)
    bus.postMessage({ type: 'state', state: { title: '临时本地预览' } })
    bus.postMessage({ type: 'refresh' })
    bus.postMessage({ type: 'refresh' })
    bus.close()
  }, `vtsuru:obs:${userId}:counter:${channel}`)
  await expect(page.getByText('临时本地预览')).toBeVisible()
  release.resolve()
  await expect(page.getByText('最新服务器状态')).toBeVisible()
  expect(loads).toBe(2)
  await page.screenshot({ path: test.info().outputPath('obs-latest-snapshot.png') })
})

test('homepage builder restores keyboard undo and redo', async ({ page }) => {
  await page.route(api, (route) => route.fulfill({ json: { code: 200, data: null } }))
  await page.goto(`${hostUrl()}/manage`)
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await page.goto(`${hostUrl()}/manage/user-page-builder`)
  const headings = page
    .getByRole('complementary')
    .filter({ has: page.getByText(/^区块编排 \(/) })
    .getByText('标题区块', { exact: true })
  await expect(page.getByText('区块编排')).toBeVisible()
  const initialCount = await headings.count()
  await page.getByRole('button', { name: '添加区块', exact: true }).click()
  await page
    .getByRole('dialog', { name: /添加页面区块/ })
    .getByRole('button', { name: /标题区块/ })
    .click()
  await expect(headings).toHaveCount(initialCount + 1)
  await page.getByRole('button', { name: '撤销', exact: true }).focus()
  await page.keyboard.press('Control+z')
  await expect(headings).toHaveCount(initialCount)
  await page.keyboard.press('Control+Shift+z')
  await expect(headings).toHaveCount(initialCount + 1)
  await page.keyboard.press('Meta+z')
  await expect(headings).toHaveCount(initialCount)
  await page.keyboard.press('Control+y')
  await expect(headings).toHaveCount(initialCount + 1)
})

const first = {
  id: 91,
  userId: 562,
  name: '编辑器项目一',
  shareKey: 'fixture-one',
  hasPublished: false,
  publishedVersion: 0,
  draftJson: null,
  publishedJson: null,
}
const second = { ...first, id: 92, name: '编辑器项目二', shareKey: 'fixture-two' }

type ProjectWrite = { path: string; body: RequestSaveDraft }

async function mockSceneProjects(page: Page, hold: (write: ProjectWrite) => Promise<void>) {
  const projects = new Map([
    [first.id, { ...first }],
    [second.id, { ...second }],
  ])
  await page.route(api, async (route) => {
    const { pathname } = new URL(route.request().url())
    const match = /^\/api\/obs-scene\/(\d+)(?:\/(draft|publish))?$/.exec(pathname)
    const project = match ? projects.get(Number(match[1])) : undefined
    if (project && match?.[2]) {
      const body: RequestSaveDraft = route.request().postDataJSON()
      await hold({ path: pathname, body })
      Object.assign(project, body)
      if (match[2] === 'publish') {
        Object.assign(project, { hasPublished: true, publishedJson: body.draftJson })
        project.publishedVersion++
      }
    }
    const data =
      pathname === '/api/account/self'
        ? account
        : pathname === '/api/obs-scene/list'
          ? [...projects.values()]
          : (project ?? null)
    await route.fulfill({ json: { code: 200, data } })
  })
  await mockRealtimeGateway(page, () => undefined)
}

async function addTextLayer(page: Page) {
  await page.getByRole('button', { name: '添加图层' }).click()
  await page.getByRole('menuitem', { name: /文字标签/ }).click()
}

async function selectProject(page: Page, current: string, next: string) {
  await page.getByRole('combobox').filter({ hasText: current }).click()
  await page.getByRole('option', { name: next }).click()
  await expect(page.getByRole('combobox').filter({ hasText: next })).toBeVisible()
}

test('disabling OBS realtime cancels queued automatic publications and manual publish captures its snapshot', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.clock.install()
  const draftStarted = Promise.withResolvers<void>()
  const releaseDraft = Promise.withResolvers<void>()
  const publications: RequestSaveDraft[] = []
  await mockSceneProjects(page, async ({ path, body }) => {
    if (path.endsWith('/draft')) {
      draftStarted.resolve()
      await releaseDraft.promise
    } else {
      publications.push(body)
    }
  })
  await page.goto(`${hostUrl()}/manage/obs-scene-editor?${token}`)
  await expect(page.getByRole('combobox').filter({ hasText: first.name })).toBeVisible()
  const realtime = page.getByText('实时同步', { exact: true }).locator('..').getByRole('switch')
  const layers = page.locator('[data-layer-type="text"]')
  const initialCount = await layers.count()
  await addTextLayer(page)
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await draftStarted.promise
  await realtime.click()
  await expect(realtime).toBeChecked()
  await addTextLayer(page)
  await page.clock.runFor(1_550)
  await realtime.click()
  await expect(realtime).not.toBeChecked()
  await addTextLayer(page)
  await page.getByRole('button', { name: '发布上线', exact: true }).click()
  await addTextLayer(page)
  await expect(layers).toHaveCount(initialCount + 4)
  releaseDraft.resolve()
  await expect(page.getByText(/场景已发布上线/)).toBeVisible()
  expect(publications).toHaveLength(1)
  const sentLayerCount = publications[0]?.draftJson?.match(/"type":"text"/g)?.length
  expect(sentLayerCount).toBe(initialCount + 3)
  await page.screenshot({ path: test.info().outputPath('obs-publication-switch-off.png') })
})

test('a manually saved scene draft survives switching projects while an earlier write is pending', async ({
  page,
}) => {
  const publishStarted = Promise.withResolvers<void>()
  const releasePublish = Promise.withResolvers<void>()
  const writes: ProjectWrite[] = []
  await mockSceneProjects(page, async (write) => {
    writes.push(write)
    if (write.path.endsWith('/publish')) {
      publishStarted.resolve()
      await releasePublish.promise
    }
  })
  await page.goto(`${hostUrl()}/manage/obs-scene-editor?${token}`)
  await expect(page.getByRole('combobox').filter({ hasText: first.name })).toBeVisible()
  const layers = page.locator('[data-layer-type="text"]')
  const initialCount = await layers.count()
  await page.getByRole('button', { name: '发布上线', exact: true }).click()
  await publishStarted.promise
  await addTextLayer(page)
  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await selectProject(page, first.name, second.name)
  releasePublish.resolve()
  await expect(page.getByText('场景草稿已保存', { exact: true })).toBeVisible()
  expect(writes.map(({ path }) => path)).toEqual([
    '/api/obs-scene/91/publish',
    '/api/obs-scene/91/draft',
  ])
  await expect(layers).toHaveCount(initialCount)
  await selectProject(page, second.name, first.name)
  await expect(layers).toHaveCount(initialCount + 1)
})

test('SignalR recovers failed initial connections and restores its original topic after the socket drops', async ({
  page,
}) => {
  let canConnect = false
  const originalChannels = new Set<WebSocketRoute>()
  const delimiter = '\x1e'
  await page.clock.install()
  await page.route(/\/obs-store\/[^/?]+\?/, (route) =>
    route.request().resourceType() === 'document'
      ? route.fulfill({ body: '<html></html>', contentType: 'text/html' })
      : route.fallback(),
  )
  await page.route(api, async (route) => {
    const endpoint = new URL(route.request().url()).pathname
    const data =
      endpoint === '/api/account/self'
        ? account
        : endpoint === '/api/obs-store/sync/get-state'
          ? { hash: '', changed: false, data: null }
          : null
    await route.fulfill({ json: { code: 200, data } })
  })
  await page.routeWebSocket(/\/hub\/realtime(?:\?|$)/, (socket) => {
    if (!canConnect) {
      void socket.close({ code: 1011 })
      return
    }
    socket.onMessage((message) => {
      for (const raw of message.toString().split(delimiter).filter(Boolean)) {
        const frame: {
          protocol?: string
          invocationId?: string
          target?: string
          arguments?: unknown[]
          type?: number
        } = JSON.parse(raw)
        if (frame.protocol) socket.send(`{}${delimiter}`)
        if (frame.type === 6) socket.send(`{"type":6}${delimiter}`)
        if (frame.invocationId === undefined) continue
        if (
          frame.target === 'Subscribe' &&
          frame.arguments?.[0] === 'obs-store:state:562:counter:default'
        ) {
          originalChannels.add(socket)
        }
        socket.send(`${JSON.stringify({ type: 3, invocationId: frame.invocationId })}${delimiter}`)
      }
    })
  })
  const failed = page.waitForEvent('console', {
    predicate: (message) =>
      /realtime connection failed|connect failed for obs-store:state:/.test(message.text()),
  })
  await openCounterSettings(page)
  await failed
  await expect(page.getByText(/^HTTP 同步(?:就绪)?$/)).toBeVisible()
  canConnect = true
  await page.clock.runFor(3_200)
  await expect(page.getByText('SignalR 实时连通', { exact: true })).toBeVisible()
  expect(originalChannels.size).toBe(1)
  const original = [...originalChannels][0]!
  await original.close({ code: 1011 })
  await expect.poll(() => originalChannels.size).toBeGreaterThan(1)
  await expect(page.getByText('SignalR 实时连通', { exact: true })).toBeVisible()
})

test('a burst of gateway messages reaches the live dashboard', async ({ page }) => {
  await page.route(api, async (route) => {
    const isSelf = new URL(route.request().url()).pathname === '/api/account/self'
    await route.fulfill({
      json: {
        code: 200,
        data: isSelf ? { ...account, roomId: 5566, isServerFetcherOnline: true } : null,
      },
    })
  })
  const topic = `user:events:${account.id}`
  const delimiter = '\x1e'
  await page.routeWebSocket(/\/hub\/realtime(?:\?|$)/, (socket) => {
    socket.onMessage((raw) => {
      for (const text of raw.toString().split(delimiter).filter(Boolean)) {
        const frame: {
          protocol?: string
          invocationId?: string
          target?: string
          arguments?: unknown[]
        } = JSON.parse(text)
        if (frame.protocol) socket.send(`{}${delimiter}`)
        if (frame.invocationId === undefined) continue
        socket.send(`${JSON.stringify({ type: 3, invocationId: frame.invocationId })}${delimiter}`)
        if (frame.target !== 'Subscribe' || frame.arguments?.[0] !== topic) continue
        const start = Date.now()
        const frames = Array.from({ length: 600 }, (_, i) =>
          JSON.stringify({
            type: 1,
            target: 'Event',
            arguments: [
              topic,
              'NewDanmaku',
              {
                time: start + i,
                type: EventDataTypes.Message,
                uId: i + 1,
                uName: '突发消息测试',
                msg: `突发消息 ${i + 1}`,
              },
            ],
          }),
        )
        socket.send(`${frames.join(delimiter)}${delimiter}`)
      }
    })
  })
  await page.goto(`${hostUrl()}/live-dashboard?${token}`)
  await expect(page.getByText('突发消息 600', { exact: true })).toBeVisible()
  await expect(page.getByText('突发消息 599', { exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('dashboard-burst.png') })
})

function openLiveWelcomePacket() {
  const payload = Buffer.from('{"code":0}')
  const frame = Buffer.alloc(16 + payload.length)
  frame.writeUInt32BE(frame.length, 0)
  frame.writeUInt16BE(16, 4)
  frame.writeUInt32BE(8, 8)
  frame.writeUInt32BE(1, 12)
  payload.copy(frame, 16)
  return frame
}

async function mockOpenLiveAnchors(page: Page) {
  const websocket = 'wss://open-live-fixture.example/ws'
  await page.route(api, async (route) => {
    const isStart = new URL(route.request().url()).pathname === '/api/open-live/start'
    let data = null
    if (isStart) {
      const { code }: RequestStartOpenLiveModel = route.request().postDataJSON()
      const uid = code.startsWith('anchor-a') ? 87601 : code === 'anchor-b' ? 87602 : null
      if (uid) {
        data = {
          game_info: { game_id: `game-${uid}` },
          anchor_info: { uid, room_id: uid + 1000, uname: `主播 ${uid}` },
          websocket_info: { auth_body: '{}', wss_link: [websocket] },
        }
      }
    }
    await route.fulfill({ json: { code: 200, data } })
  })
  const welcome = openLiveWelcomePacket()
  await page.routeWebSocket(websocket, (socket) => {
    let welcomed = false
    socket.onMessage(() => {
      if (welcomed) return
      welcomed = true
      socket.send(welcome)
    })
  })
}

test.describe(() => {
  const modules = [
    { path: 'queue', action: '模拟排队', countLabel: '当前队列' },
    { path: 'live-request', action: '模拟点歌弹幕', countLabel: '待播队列' },
  ]
  for (const { path, action, countLabel } of modules) {
    test(`open-live ${path} stays separate by verified anchor and demo`, async ({ page }) => {
      await mockOpenLiveAnchors(page)
      const target = `${hostUrl()}/open-live/${path}`
      const tab = (count: number) =>
        page.getByRole('tab', { name: `${countLabel} (${count})`, exact: true })
      await page.goto(`${target}?Code=DEMO-OPEN-LIVE-CODE`)
      await page.getByRole('button', { name: action, exact: true }).click()
      await expect(tab(1)).toBeVisible()
      await page.goto(`${target}?Code=anchor-a`)
      await expect(page.getByText('房间 88601', { exact: true })).toBeVisible()
      await expect(tab(0)).toBeVisible()
      await page.getByRole('button', { name: action, exact: true }).click()
      await expect(tab(1)).toBeVisible()
      await page.goto(`${target}?Code=anchor-b`)
      await expect(page.getByText('房间 88602', { exact: true })).toBeVisible()
      await expect(tab(0)).toBeVisible()
      await page.goto(`${target}?Code=anchor-a-renewed`)
      await expect(page.getByText('房间 88601', { exact: true })).toBeVisible()
      await expect(tab(1)).toBeVisible()
      await page.screenshot({ path: test.info().outputPath(`${path}-isolated.png`) })
    })
  }
})

test('legacy open-live data stays unassigned until the verified anchor imports it', async ({
  page,
}) => {
  await mockOpenLiveAnchors(page)
  const legacyKey = 'vtsuru:open-live:queue:items'
  const seed = [
    {
      id: 991,
      uid: 123,
      uname: '旧版排队观众',
      guardLevel: 0,
      fansMedalLevel: 0,
      fansMedalName: '',
      note: '',
      status: 'waiting',
      joinedAt: 1710000000000,
    },
  ]
  await page.addInitScript(
    ({ key, data }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(data))
    },
    { key: legacyKey, data: seed },
  )
  const path = `${hostUrl()}/open-live/queue`
  const importButton = page.getByRole('button', { name: '导入旧版数据', exact: true })
  await page.goto(`${path}?Code=unknown`)
  await expect(importButton).toHaveCount(0)
  await expect(page.getByText('旧版排队观众', { exact: true })).toHaveCount(0)
  await page.goto(`${path}?Code=anchor-a`)
  await expect(page.getByRole('tab', { name: '当前队列 (0)' })).toBeVisible()
  await importButton.click()
  await expect(page.getByText(/旧版数据没有记录归属/)).toBeVisible()
  await page.getByRole('button', { name: '确认导入', exact: true }).click()
  await expect(page.getByText('旧版排队观众', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText('旧版排队观众', { exact: true })).toBeVisible()
  await expect(importButton).toHaveCount(0)
  expect(
    await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '[]'), legacyKey),
  ).toEqual(seed)
})
