import { createReadStream, existsSync, statSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { expect, test, type Page } from '@playwright/test'

import { EventDataTypes } from '../packages/api/src/generated/model/eventDataTypes'
import type { RequestObsSyncUpdate } from '../packages/api/src/generated/model/requestObsSyncUpdate'
import type { ResponseVideoCollectDetail } from '../packages/api/src/generated/model/responseVideoCollectDetail'
import { VideoFrom } from '../packages/api/src/generated/model/videoFrom'
import { VideoStatus } from '../packages/api/src/generated/model/videoStatus'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distRoot = path.join(repoRoot, 'dist')

const mimeTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

function resolveDistFile(pathname: string): { filePath: string; status: number } {
  const isAssetPath =
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/obs/assets/') ||
    pathname.startsWith('/_public/assets/') ||
    pathname.startsWith('/client/assets/')

  const directPath = path.join(distRoot, pathname.replace(/^\/+/, ''))
  if (existsSync(directPath) && statSync(directPath).isFile()) {
    return { filePath: directPath, status: 200 }
  }

  if (isAssetPath) {
    return { filePath: '', status: 404 }
  }

  if (
    pathname === '/obs' ||
    pathname.startsWith('/obs/') ||
    /^\/obs-store\/(?!.*-manage\/?$)[^/]+\/?$/.test(pathname)
  ) {
    return { filePath: path.join(distRoot, 'obs', 'index.html'), status: 200 }
  }
  if (pathname === '/client' || pathname.startsWith('/client/')) {
    return { filePath: path.join(distRoot, 'client', 'index.html'), status: 200 }
  }
  if (
    pathname.startsWith('/@') ||
    pathname.startsWith('/%40') ||
    pathname.startsWith('/user/') ||
    pathname === '/_public' ||
    pathname.startsWith('/_public/')
  ) {
    return { filePath: path.join(distRoot, '_public', 'index.html'), status: 200 }
  }

  return { filePath: path.join(distRoot, 'index.html'), status: 200 }
}

let server: http.Server | null = null
let baseUrl = process.env.E2E_BASE_URL ?? ''

test.beforeAll(async () => {
  if (baseUrl) return
  server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
    const resolved = resolveDistFile(reqUrl.pathname)
    if (resolved.status === 404 || !resolved.filePath || !existsSync(resolved.filePath)) {
      res.writeHead(404)
      res.end('Not Found')
      return
    }
    const ext = path.extname(resolved.filePath)
    res.writeHead(200, { 'content-type': mimeTypes[ext] ?? 'application/octet-stream' })
    createReadStream(resolved.filePath).pipe(res)
  })

  await new Promise<void>((resolve) => {
    server?.listen(0, '127.0.0.1', () => {
      const addr = server?.address()
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`
      }
      resolve()
    })
  })
})

test.afterAll(async () => {
  if (!server) return
  await new Promise<void>((resolve) => server?.close(() => resolve()))
})

function trackRuntimeErrors(page: import('@playwright/test').Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text()
      // 忽略本地无真实后端/外网镜像时预期的网络请求失败日志
      if (
        /Failed to load resource|ERR_CONNECTION|ERR_NAME_NOT_RESOLVED|api\.vtsuru|font\.webcache/.test(
          text,
        )
      ) {
        return
      }
      errors.push(text)
    }
  })
  return errors
}

test('studio & desktop route boundaries stay intact', async ({ page }) => {
  const errors = trackRuntimeErrors(page)

  for (const route of [
    '/',
    '/docs',
    '/docs/getting-started/quick-start',
    '/live',
    '/bili-auth',
    '/obs-store',
    '/obs-store/clock-manage',
  ]) {
    await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('main[data-host="studio"]')).toBeVisible()
  }

  await page.goto(`${baseUrl}/client`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="desktop"]')).toBeVisible()

  expect(errors).toEqual([])
})

test('apps/studio auth gate, manage pages, live-dashboard, obs-scene editor and user-page builder work cleanly', async ({
  page,
}) => {
  const errors = trackRuntimeErrors(page)

  // 1. 未登录访问 /manage 时显示鉴权门禁，点击演示模式进入工作台
  await page.goto(`${baseUrl}/manage`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('button', { name: '使用演示账号体验工作台' })).toBeVisible()
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await expect(page.getByText('VTSURU CENTER')).toBeVisible()

  // 2. 遍历核心主播管理页、观众中心与组织页
  for (const route of [
    '/manage/song-list',
    '/manage/live-request',
    '/manage/music-request',
    '/manage/danmuji',
    '/manage/schedule',
    '/manage/question-box',
    '/manage/point',
    '/manage/queue',
    '/manage/lottery',
    '/manage/live-lottery',
    '/manage/vote',
    '/manage/video-collect',
    '/manage/video-collect/demo-vc-1',
    '/manage/history',
    '/manage/live',
    '/manage/live/demo-live-1',
    '/manage/analyze',
    '/manage/event',
    '/manage/fans',
    '/manage/forum',
    '/manage/speech',
    '/manage/qq-bot',
    '/manage/tools',
    '/manage/tools/qrcode',
    '/manage/obs-store',
    '/manage/user/points',
    '/manage/user/grants',
    '/manage/user/orders',
    '/manage/user/history',
    '/manage/user/qa',
    '/manage/user/video-collect',
    '/manage/user/requests',
    '/manage/user/forum',
    '/manage/user/fan-card',
    '/manage/user/settings',
    '/org',
    '/org/1',
  ]) {
    await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('main[data-host="studio"]')).toBeVisible()
    await expect(page.locator('header h1').first()).toBeVisible()
  }

  // 邀请加入页 & 开放直播免登录控制台与工具箱
  await page.goto(`${baseUrl}/join?type=member&token=demo-token`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  await page.goto(`${baseUrl}/open-live`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()
  await expect(page.getByText('幻星').or(page.getByText('开放直播')).first()).toBeVisible()

  await page.goto(`${baseUrl}/open-live/lottery`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  await page.goto(`${baseUrl}/open-live/tools`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  // 独立提问箱投屏控制台 + 视频征集公开投稿/鉴赏舞台
  await page.goto(`${baseUrl}/question-display`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  await page.goto(`${baseUrl}/video-collect/demo-vc-1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  await page.goto(`${baseUrl}/video-collect/list/demo-vc-1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  expect(errors).toEqual([])
})

test('Batch 5 workbenches: live-dashboard, obs-scene-editor and user-page-builder work cleanly', async ({
  page,
}) => {
  const errors = trackRuntimeErrors(page)

  await page.goto(`${baseUrl}/manage`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await expect(page.getByText('VTSURU CENTER')).toBeVisible()

  // 1. 实时播控台（跨宿主包 @vtsuru/live-dashboard：ResizableSplitpanes + 13 工具面板）
  await page.goto(`${baseUrl}/live-dashboard`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()
  await expect(page.locator('[data-slot="resizable-panel-group"]').first()).toBeVisible()
  await expect(page.getByText('Web 只读监控模式')).toBeVisible()
  const reminderBtn = page.getByRole('button', { name: '开始直播' })
  if (await reminderBtn.isVisible().catch(() => false)) {
    await reminderBtn.click()
  }
  await page.getByRole('button', { name: '打点', exact: true }).first().click()
  const markDialog = page.getByRole('dialog', { name: '记录高光打点' })
  await expect(markDialog).toBeVisible()
  await markDialog.getByRole('button', { name: '保存打点' }).click()

  // 2. OBS 场景编辑器（分组钻入 + 15 种遮罩 + OBS 槽位输出弹窗）
  await page.goto(`${baseUrl}/manage/obs-scene-editor`, { waitUntil: 'domcontentloaded' })
  const slotBtn = page.getByRole('button', { name: /OBS 槽位输出/ })
  await expect(slotBtn).toBeVisible()
  await slotBtn.click()
  const slotDialog = page.getByRole('dialog', { name: /OBS 浏览器源槽位/ })
  await expect(slotDialog).toBeVisible()
  await expect(slotDialog.getByRole('textbox').first()).toHaveValue(/\/obs\/scene\?/)
  await page.keyboard.press('Escape')

  const textLayers = page.locator('[data-layer-type="text"]')
  const initialTextLayerCount = await textLayers.count()
  await page.getByRole('button', { name: '添加图层' }).click()
  await page.getByRole('menuitem', { name: /文字标签/ }).click()
  await expect(textLayers).toHaveCount(initialTextLayerCount + 1)
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(textLayers).toHaveCount(initialTextLayerCount)
  await page.getByRole('button', { name: '重做', exact: true }).click()
  await expect(textLayers).toHaveCount(initialTextLayerCount + 1)

  await expect(page.getByText('有未保存更改', { exact: true })).toBeVisible()
  await expect(page.getByText('已同步', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '新建场景项目' }).click()
  const projectDialog = page.getByRole('dialog', { name: '新建 OBS 场景项目' })
  await projectDialog.getByRole('textbox').fill('场景历史隔离')
  await projectDialog.getByRole('button', { name: '创建项目' }).click()
  await expect(textLayers).toHaveCount(initialTextLayerCount)
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled()
  await page.getByRole('combobox').filter({ hasText: '场景历史隔离' }).click()
  await page.getByRole('option', { name: '默认直播场景包' }).click()
  await expect(textLayers).toHaveCount(initialTextLayerCount + 1)
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled()

  // 3. 个人主页可视化构建器（7 套模板 + 智能取色 + 全量 46 类 Block）
  await page.goto(`${baseUrl}/manage/user-page-builder`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('区块编排')).toBeVisible()

  const headings = page
    .getByRole('complementary')
    .filter({ has: page.getByText(/^区块编排 \(/) })
    .getByText('标题区块', { exact: true })
  const initialHeadingCount = await headings.count()
  await page.getByRole('button', { name: '添加区块', exact: true }).click()
  await page
    .getByRole('dialog', { name: /添加页面区块/ })
    .getByRole('button', { name: /标题区块/ })
    .click()
  await expect(headings).toHaveCount(initialHeadingCount + 1)
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(headings).toHaveCount(initialHeadingCount)
  await page.getByRole('button', { name: '重做', exact: true }).click()
  await expect(headings).toHaveCount(initialHeadingCount + 1)

  await page.getByRole('button', { name: '保存草稿', exact: true }).click()
  await expect(page.getByText('个人主页草稿已保存', { exact: true })).toBeVisible()
  await page.reload()
  await expect(headings).toHaveCount(initialHeadingCount + 1)
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled()

  const themeBtn = page.getByRole('button', { name: '模板与主题' })
  await expect(themeBtn).toBeVisible()
  await themeBtn.click()
  await expect(
    page.getByRole('tabpanel', { name: '整站模板 (7)' }).getByText('信号控制台'),
  ).toBeVisible()

  expect(errors).toEqual([])
})

function mockRealtimeGateway(
  page: Page,
  onInvocation: (target: string, args: unknown[]) => unknown[] | undefined,
  handshake = Promise.resolve(),
) {
  const delimiter = '\x1e'
  return page.routeWebSocket(/\/hub\/realtime(?:\?|$)/, (socket) => {
    socket.onMessage((message) => {
      for (const text of message.toString().split(delimiter).filter(Boolean)) {
        const frame: {
          protocol?: string
          invocationId?: string
          target?: string
          arguments?: unknown[]
        } = JSON.parse(text)
        if (frame.protocol) {
          void (async () => {
            await handshake
            socket.send(`{}${delimiter}`)
          })()
        }
        if (frame.invocationId === undefined || !frame.target) continue
        socket.send(`${JSON.stringify({ type: 3, invocationId: frame.invocationId })}${delimiter}`)
        const event = onInvocation(frame.target, frame.arguments ?? [])
        if (event) {
          socket.send(
            `${JSON.stringify({ type: 1, target: 'Event', arguments: event })}${delimiter}`,
          )
        }
      }
    })
  })
}

test('dashboard renders realtime gateway events for the signed-in Studio account', async ({
  page,
}) => {
  const apiHost = /^https:\/\/(?:failover-)?api\.vtsuru\.suki\.club\//
  const account = { id: 562, name: '本地验收主播', roomId: 5566, isServerFetcherOnline: true }
  await page.route(apiHost, async (route) => {
    const self = new URL(route.request().url()).pathname === '/api/account/self'
    await route.fulfill({ json: { code: 200, data: self ? account : null } })
  })

  const topic = `user:events:${account.id}`
  await mockRealtimeGateway(page, (target, args) => {
    if (target !== 'Subscribe' || args[0] !== topic) return
    return [
      topic,
      'NewDanmaku',
      {
        time: Date.now(),
        type: EventDataTypes.Message,
        uId: 72,
        uName: '验收观众',
        msg: '网关测试弹幕 562',
      },
    ]
  })

  await page.goto(`${baseUrl}/live-dashboard?token=local-e2e-fixture`)
  await expect(page.getByText('网关测试弹幕 562', { exact: true })).toBeVisible()

  await page.goto(`${baseUrl}/manage`)
  await page.getByRole('button', { name: /本地验收主播/ }).click()
  await page.getByRole('menuitem', { name: '退出登录' }).click()
  await expect(page.getByRole('button', { name: '使用演示账号体验工作台' })).toBeVisible()
})

test('open-live consoles apply simulated events and restore persisted queues', async ({ page }) => {
  const errors = trackRuntimeErrors(page)
  const openLive = `${baseUrl}/open-live`
  const demoCode = 'Code=DEMO-OPEN-LIVE-CODE'

  await page.goto(`${openLive}/danmuji?${demoCode}`)
  await page.getByRole('button', { name: '模拟弹幕', exact: true }).click()
  await expect(page.getByText('主播声音好好听！', { exact: true })).toBeVisible()

  await page.goto(`${openLive}/queue?${demoCode}`)
  await page.getByRole('button', { name: '模拟排队', exact: true }).click()
  const queue = page.getByRole('tab', { name: '当前队列 (1)' })
  await expect(queue).toBeVisible()
  await page.reload()
  await expect(queue).toBeVisible()
  await page.getByRole('button', { name: '下一组上场 (1 人)' }).click()
  await expect(page.getByRole('button', { name: '下一组上场 (0 人)' })).toBeDisabled()

  await page.goto(`${openLive}/live-request?${demoCode}`)
  await page.getByRole('button', { name: '模拟点歌弹幕', exact: true }).click()
  const request = page.getByRole('tab', { name: '待播队列 (1)' })
  await expect(request).toBeVisible()
  await page.reload()
  await expect(request).toBeVisible()

  await page.goto(`${openLive}/lottery?${demoCode}`)
  const simulateEntry = page.getByRole('button', { name: '模拟入池', exact: true })
  await page.getByRole('button', { name: '暂停收集', exact: true }).click()
  await simulateEntry.click()
  await expect(page.getByText('参与观众池 (0)', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '开始收集', exact: true }).click()
  await simulateEntry.click()
  await expect(page.getByText('参与观众池 (1)', { exact: true })).toBeVisible()

  expect(errors).toEqual([])
})

test('apps/obs mounts transparent scene player, danmuji demo and legacy /obs-store widget', async ({
  page,
}) => {
  const errors = trackRuntimeErrors(page)

  await page.goto(`${baseUrl}/obs/scene?demo=1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(bg).toBe('rgba(0, 0, 0, 0)')

  // 验证槽位过滤参数不报错
  await page.goto(`${baseUrl}/obs/scene?demo=1&slot=global`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()

  // 弹幕机演示流
  await page.goto(`${baseUrl}/obs/danmuji?demo=1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()

  // 线上旧链接 /obs-store/clock 与新增高阶挂件路由到 apps/obs
  await page.goto(`${baseUrl}/obs-store/clock?demo=1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()

  await page.goto(`${baseUrl}/obs-store/gamepad?type=xbox&demo=1`, {
    waitUntil: 'domcontentloaded',
  })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()

  await page.goto(`${baseUrl}/obs-store/wheel?demo=1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()

  expect(errors).toEqual([])
})

test('empty OBS channels show confirmed subscriptions and release replaced channels', async ({
  page,
}) => {
  const userId = 562
  await page.route(/^https:\/\/(?:failover-)?api\.vtsuru\.suki\.club\//, async (route) => {
    const endpoint = new URL(route.request().url()).pathname
    const data =
      endpoint === '/api/account/self'
        ? { id: userId, name: '本地验收主播' }
        : endpoint === '/api/obs-store/sync/get-state'
          ? { hash: '', changed: false, data: null }
          : null
    await route.fulfill({ json: { code: 200, data } })
  })

  const handshake = Promise.withResolvers<void>()
  const calls: Array<{ target: string; channel: string }> = []
  await mockRealtimeGateway(
    page,
    (target, [topic]) => {
      if (typeof topic === 'string' && topic.startsWith(`obs-store:state:${userId}:`)) {
        calls.push({ target, channel: topic.split(':').at(-1)! })
      }
      return undefined
    },
    handshake.promise,
  )

  await page.goto(`${baseUrl}/manage/obs-store?token=local-e2e-fixture`)
  const channel = page.getByPlaceholder('default', { exact: true })
  await expect(page.getByText('HTTP 同步就绪', { exact: true })).toBeVisible()
  await channel.fill('discarded')
  await channel.fill('live')
  handshake.resolve()
  await expect(page.getByText('SignalR 实时连通', { exact: true })).toBeVisible()
  expect(calls.filter(({ target }) => target === 'Subscribe')).toEqual([
    { target: 'Subscribe', channel: 'live' },
  ])

  await channel.fill('next')
  await expect
    .poll(() => calls.slice(-2))
    .toEqual([
      { target: 'Unsubscribe', channel: 'live' },
      { target: 'Subscribe', channel: 'next' },
    ])
  await expect(page.getByText('SignalR 实时连通', { exact: true })).toBeVisible()
})

test('OBS widgets receive updates only for their preview channel', async ({ page, context }) => {
  const other = await context.newPage()
  await Promise.all([
    page.goto(`${baseUrl}/obs-store/counter?id=7301&channel=first&mock=1`),
    other.goto(`${baseUrl}/obs-store/counter?id=7301&channel=other&mock=1`),
  ])
  await expect(page.getByText('计数器', { exact: true })).toBeVisible()
  await expect(other.getByText('计数器', { exact: true })).toBeVisible()

  await page.evaluate(() => {
    for (const [channel, title] of [
      ['first', '第一路计数'],
      ['other', '第二路计数'],
    ]) {
      const bus = new BroadcastChannel(`vtsuru:obs-demo:7301:counter:${channel}`)
      bus.postMessage({ type: 'state', state: { title } })
      bus.close()
    }
  })
  await expect(page.getByText('第一路计数')).toBeVisible()
  await expect(other.getByText('第二路计数')).toBeVisible()
  await expect(page.getByText('第二路计数')).toHaveCount(0)
  await expect(other.getByText('第一路计数')).toHaveCount(0)
})

test('video collection pushes the selected video only to its owner’s OBS source', async ({
  page,
  context,
}) => {
  const userId = 562
  const tableId = 'obs-sync-fixture'
  const title = '视频征集验收标题'
  const bvid = 'BV1xx411c7mD'
  const now = Date.now()
  const detail: ResponseVideoCollectDetail = {
    table: {
      id: tableId,
      shortId: tableId,
      description: '',
      owner: { id: userId, name: '本地验收主播', isBiliAuthed: false },
      name: '视频征集验收',
      createAt: now,
      startAt: now - 60_000,
      endAt: now + 60_000,
      videoCount: 1,
      maxVideoCount: 10,
      minVideoDuration: 0,
      maxVideoDuration: 600,
      allowedPartitions: [],
      allowUnregisteredUser: true,
      maxVideoPerUser: 1,
      requireDescription: false,
      duplicatePolicy: 0,
      isFinish: false,
    },
    videos: [
      {
        info: {
          bvid,
          status: VideoStatus.Accepted,
          watched: false,
          page: 1,
          senders: [{ from: VideoFrom.Collect, sender: '投稿观众', sendAt: now }],
        },
        video: {
          id: bvid,
          title,
          ownerName: '视频作者',
          description: '',
          cover: '',
          partitionId: 1,
          partitionName: '验收分区',
          ownerUId: 42,
          length: 120,
          publistTime: now,
          createTime: new Date(now).toISOString(),
          updateTime: new Date(now).toISOString(),
          isDeleted: false,
          sort: 0,
        },
      },
    ],
  }
  const writes: RequestObsSyncUpdate[] = []
  let snapshot = { hash: 'before', changed: true, data: JSON.stringify({ badgeLabel: '直播鉴赏' }) }

  await context.route(/^https:\/\/(?:failover-)?api\.vtsuru\.suki\.club\//, async (route) => {
    const request = route.request()
    const { pathname, searchParams } = new URL(request.url())
    if (pathname === '/api/obs-store/sync/update-state') {
      const write: RequestObsSyncUpdate = request.postDataJSON()
      writes.push(write)
      if (writes.length === 1) {
        snapshot = {
          hash: 'concurrent',
          changed: true,
          data: JSON.stringify({ badgeLabel: '最新鉴赏设置' }),
        }
        await route.fulfill({ json: { code: 409, data: snapshot } })
        return
      }
      snapshot = { hash: 'after', changed: true, data: write.data }
      await route.fulfill({
        json: { code: 200, data: { ...snapshot, changed: false, data: null } },
      })
      return
    }
    const data =
      pathname === '/api/account/self'
        ? { id: userId, name: '本地验收主播' }
        : pathname === '/api/video-collect/get'
          ? detail
          : pathname === '/api/obs-store/sync/get-state' &&
              searchParams.get('id') === String(userId)
            ? snapshot
            : null
    await route.fulfill({ json: { code: 200, data } })
  })

  const target = await context.newPage()
  const other = await context.newPage()
  await Promise.all([page, target, other].map((tab) => mockRealtimeGateway(tab, () => undefined)))
  await Promise.all([
    page.goto(`${baseUrl}/video-collect/list/${tableId}?token=local-e2e-fixture`),
    target.goto(`${baseUrl}/obs-store/video-collect?id=${userId}`),
    other.goto(`${baseUrl}/obs-store/video-collect?id=${userId + 1}`),
  ])
  await expect(target.getByText('直播鉴赏', { exact: true })).toBeVisible()
  await expect(other.getByText('正在鉴赏', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '同步到 OBS 鉴赏角标', exact: true }).click()

  await expect(target.getByText(title, { exact: true })).toBeVisible()
  await expect(target.getByText('最新鉴赏设置', { exact: true })).toBeVisible()
  await expect(other.getByText(title, { exact: true })).toHaveCount(0)
  expect(writes.map(({ expectedHash }) => expectedHash)).toEqual(['before', 'concurrent'])
  expect(JSON.parse(snapshot.data)).toMatchObject({
    badgeLabel: '最新鉴赏设置',
    selectedTableId: tableId,
    currentBvid: bvid,
  })
  await target.screenshot({ path: test.info().outputPath('video-collect-obs.png') })
})

test('apps/public-page mounts /@demo, /%40demo, /user/demo and 4 site shell templates', async ({
  page,
}) => {
  const errors = trackRuntimeErrors(page)

  await page.goto(`${baseUrl}/%40demo`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible()
  await expect(page).toHaveURL(/\/@demo/)

  await page.goto(`${baseUrl}/user/demo`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible()

  for (const tpl of ['broadcast-hud', 'liquid-prism', 'acid-desktop', 'raw-brutalist']) {
    await page.goto(`${baseUrl}/@demo?template=${tpl}`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator(`[data-site-template="${tpl}"]`)).toBeVisible()
  }

  // 验证内置子页路由
  await page.goto(`${baseUrl}/@demo/song-list`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible()

  await page.goto(`${baseUrl}/@demo/schedule`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible()

  await page.goto(`${baseUrl}/@demo/qa`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('heading', { name: /提问箱/ })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('未找到页面')).toHaveCount(0)

  expect(errors).toEqual([])
})

test('public-page theme and viewer authentication controls stay in sync', async ({ page }) => {
  await page.goto(`${baseUrl}/@demo?template=default`)
  const themeToggle = page.getByRole('button', { name: '切换深色模式' }).first()
  await themeToggle.click()
  const lightToggle = page.getByRole('button', { name: '切换浅色模式' }).first()
  await expect(lightToggle).toBeVisible()
  await page.reload()
  await expect(lightToggle).toBeVisible()

  const guestButton = page.getByRole('button', { name: '观众认证', exact: true }).first()
  await guestButton.click()
  const dialog = page.getByRole('dialog', { name: '观众身份认证' })
  await dialog.getByRole('button', { name: '一键体验观众登录' }).click()
  await expect(dialog).toBeHidden()
  await page
    .getByRole('button', { name: /星尘观测员/ })
    .first()
    .click()
  await expect(dialog.getByText('已认证', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: '退出认证' }).click()
  await expect(dialog).toBeHidden()
  await expect(guestButton).toBeVisible()
})

test('apps/public-page has zero horizontal overflow at 360px mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  for (const route of [
    '/@demo',
    '/@demo/song-list',
    '/@demo/schedule',
    '/@demo/qa',
    '/@demo/goods',
  ]) {
    await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('main[data-host="public-page"]')).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)
  }
})

test('apps/public-page renders isolated .tsx sandbox iframe in custom mode', async ({ page }) => {
  const errors = trackRuntimeErrors(page)
  await page.goto(`${baseUrl}/@demo?mode=custom`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible()
  const iframe = page.locator('iframe[sandbox*="allow-scripts"]').first()
  await expect(iframe).toBeVisible({ timeout: 10_000 })
  const frame = page.frameLocator('iframe[sandbox*="allow-scripts"]').first()
  await expect(frame.getByText('TSX SANDBOX LIVE')).toBeVisible({ timeout: 10_000 })
  expect(errors).toEqual([])
})

test('studio theme stays synchronized across command palette and header', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto(`${baseUrl}/manage`)
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()

  const root = page.locator('html')
  await expect(root).toHaveClass(/\bdark\b/)
  await expect(page.getByRole('button', { name: '切换主题，当前 跟随系统' })).toBeVisible()
  await page.getByRole('button', { name: '打开命令面板 (Ctrl+K)' }).click()
  await page.getByText('切换明暗主题（当前：跟随系统）', { exact: true }).click()
  await expect(page.getByRole('button', { name: '切换主题，当前 浅色模式' })).toBeVisible()
  await expect(root).toHaveCSS('color-scheme', 'light')

  await page.reload()
  await page.getByRole('button', { name: '切换主题，当前 浅色模式' }).click()
  await expect(root).toHaveCSS('color-scheme', 'dark')
  await page.getByRole('button', { name: '切换主题，当前 深色模式' }).click()
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(root).toHaveCSS('color-scheme', 'light')
})

test('OBS host handles visibility and activity callbacks independently', async ({ page }) => {
  await page.addInitScript(() => {
    window.obsstudio = {
      onActiveChange: (active) =>
        document.documentElement.setAttribute('data-host-callback', String(active)),
    }
  })
  await page.goto(`${baseUrl}/obs`)
  const main = page.locator('main[data-host="obs"]')
  await expect(page.getByText('OBS 环境')).toBeVisible()

  await page.evaluate(() => window.obsstudio?.onActiveChange?.(false))
  await expect(main).toHaveAttribute('data-obs-active', '0')
  await expect(page.locator('html')).toHaveAttribute('data-host-callback', 'false')
  await page.evaluate(() => window.obsstudio?.onVisibilityChange?.(false))
  await expect(main).toHaveAttribute('data-obs-visible', '0')
  await page.evaluate(() => window.obsstudio?.onActiveChange?.(true))
  await expect(main).toHaveAttribute('data-obs-active', '1')
  await expect(main).toHaveAttribute('data-obs-visible', '0')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(main).toHaveAttribute('data-obs-visible', '1')
})

test('missing hashed asset returns 404 instead of HTML fallback', async ({ request }) => {
  test.skip(
    Boolean(process.env.E2E_BASE_URL),
    'Static asset 404 check runs against built dist server',
  )
  const res = await request.get(`${baseUrl}/assets/does-not-exist.js`)
  expect(res.status()).toBe(404)
})
