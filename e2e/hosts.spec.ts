import { expect, test } from '@playwright/test'

import { EventDataTypes } from '../packages/api/src/generated/model/eventDataTypes'
import type { RequestObsSyncUpdate } from '../packages/api/src/generated/model/requestObsSyncUpdate'
import type { ResponseVideoCollectDetail } from '../packages/api/src/generated/model/responseVideoCollectDetail'
import { VideoFrom } from '../packages/api/src/generated/model/videoFrom'
import { VideoStatus } from '../packages/api/src/generated/model/videoStatus'
import { mockRealtimeGateway, serveBuiltHosts } from './fixtures/hosts'

const getBaseUrl = serveBuiltHosts(test)

for (const entry of [
  { path: '/manage', submit: '登录工作台', success: '登录成功' },
  {
    path: '/join?type=member&code=test-invite',
    submit: '登录并继续',
    success: '登录成功，可继续处理邀请',
    nextAction: '确认加入',
  },
]) {
  test(`password login submits the API contract from ${entry.path}`, async ({ page }, testInfo) => {
    const login = { nameOrEmail: 'login@example.test', password: 'test-password' }
    const account = { id: 562, name: '本地验收账号' }
    await page.addInitScript(() => sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1'))
    let selfAuthorization: string | undefined
    await page.route(
      (url) => url.pathname.startsWith('/api/'),
      async (route) => {
        const { pathname } = new URL(route.request().url())
        if (pathname === '/api/account/login') {
          const body = route.request().postDataJSON()
          if (body?.nameOrEmail !== login.nameOrEmail || body?.password !== login.password) {
            await route.fulfill({ status: 400, json: { code: 400, message: '请求参数错误' } })
            return
          }
          await route.fulfill({ json: { code: 200, data: { token: 'test-login-token', account } } })
          return
        }
        if (pathname === '/api/account/self') {
          selfAuthorization = route.request().headers().authorization
          await route.fulfill({ json: { code: 200, data: account } })
          return
        }
        if (pathname === '/api/org/invite/preview') {
          const preview = {
            type: 'member',
            orgId: 101,
            orgName: '本地验收组织',
            expiresAt: 0,
            createdByUserId: 20,
          }
          await route.fulfill({ json: { code: 200, data: preview } })
          return
        }
        await route.fulfill({ json: { code: 200, data: null } })
      },
    )

    await page.goto(`${getBaseUrl()}${entry.path}`, { waitUntil: 'domcontentloaded' })
    await page.getByPlaceholder('输入用户名或绑定邮箱').fill(login.nameOrEmail)
    await page.getByPlaceholder('输入登录密码').fill(login.password)
    const loginResponse = page.waitForResponse('**/api/account/login')
    await page.getByRole('button', { name: entry.submit }).click()
    const response = await loginResponse
    expect(response.status()).toBe(200)
    expect(response.request().postDataJSON()).toEqual(login)
    await expect.poll(() => selfAuthorization).toBe('Bearer test-login-token')
    await expect(page.getByText(entry.success, { exact: true })).toBeVisible()
    if (entry.nextAction) {
      await expect(page.getByRole('button', { name: entry.nextAction })).toBeVisible()
    }
    await page.screenshot({ path: testInfo.outputPath('password-login.png') })
  })
}

test('registration sends verification and stores the returned token', async ({
  page,
}, testInfo) => {
  const registration = {
    name: 'contract-test',
    email: 'contract@example.test',
    password: 'test-password',
  }
  const account = { id: 563, name: registration.name }
  await page.addInitScript(() => {
    sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1')
    window.Cap = class {
      async solve() {
        return { token: 'registration-captcha-token' }
      }
    }
  })
  let selfAuthorization: string | undefined
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const request = route.request()
      const { pathname } = new URL(request.url())
      if (pathname === '/api/account/register') {
        await route.fulfill({ json: { code: 200, data: 'test-registration-token' } })
        return
      }
      if (pathname === '/api/account/self') {
        selfAuthorization = request.headers().authorization
        await route.fulfill({ json: { code: 200, data: account } })
        return
      }
      await route.fulfill({ json: { code: 200, data: null } })
    },
  )

  await page.goto(`${getBaseUrl()}/manage`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('tab', { name: '注册账号' }).click()
  await page.getByPlaceholder('用于公开主页路径 /@用户名').fill(registration.name)
  await page.getByPlaceholder('用于接收验证与通知邮件').fill(registration.email)
  await page.getByPlaceholder('设置登录密码').fill(registration.password)
  const registerResponse = page.waitForResponse('**/api/account/register')
  await page.getByRole('tabpanel').getByRole('button', { name: '创建账号', exact: true }).click()
  const request = (await registerResponse).request()
  expect(request.postDataJSON()).toEqual(registration)
  expect(request.headers().turnstile).toBe('registration-captcha-token')
  await expect.poll(() => selfAuthorization).toBe('Bearer test-registration-token')
  await expect(page.getByText('注册成功，请查收邮箱验证链接', { exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('registration.png') })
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
    await page.goto(`${getBaseUrl()}${route}`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('main[data-host="studio"]')).toBeVisible()
  }

  await page.goto(`${getBaseUrl()}/client`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="desktop"]')).toBeVisible()

  expect(errors).toEqual([])
})

test('apps/studio auth gate, manage pages, live-dashboard, obs-scene editor and user-page builder work cleanly', async ({
  page,
}) => {
  const errors = trackRuntimeErrors(page)

  // 1. 未登录访问 /manage 时显示鉴权门禁，点击演示模式进入工作台
  await page.goto(`${getBaseUrl()}/manage`, { waitUntil: 'domcontentloaded' })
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
    await page.goto(`${getBaseUrl()}${route}`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('main[data-host="studio"]')).toBeVisible()
    await expect(page.locator('header h1').first()).toBeVisible()
  }

  // 邀请加入页 & 开放直播免登录控制台与工具箱
  await page.goto(`${getBaseUrl()}/join?type=member&token=demo-token`, {
    waitUntil: 'domcontentloaded',
  })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  await page.goto(`${getBaseUrl()}/open-live`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()
  await expect(page.getByText('幻星').or(page.getByText('开放直播')).first()).toBeVisible()

  await page.goto(`${getBaseUrl()}/open-live/lottery`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  await page.goto(`${getBaseUrl()}/open-live/tools`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  // 独立提问箱投屏控制台 + 视频征集公开投稿/鉴赏舞台
  await page.goto(`${getBaseUrl()}/question-display`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  await page.goto(`${getBaseUrl()}/video-collect/demo-vc-1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  await page.goto(`${getBaseUrl()}/video-collect/list/demo-vc-1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  expect(errors).toEqual([])
})

test('Batch 5 workbenches: live-dashboard, obs-scene-editor and user-page-builder work cleanly', async ({
  page,
}) => {
  const errors = trackRuntimeErrors(page)

  await page.goto(`${getBaseUrl()}/manage`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await expect(page.getByText('VTSURU CENTER')).toBeVisible()

  // 1. 实时播控台（跨宿主包 @vtsuru/live-dashboard：ResizableSplitpanes + 13 工具面板）
  await page.goto(`${getBaseUrl()}/live-dashboard`, { waitUntil: 'domcontentloaded' })
  const reminder = page.getByRole('dialog', { name: '今日粉丝关怀提醒' })
  await expect(reminder).toBeVisible()
  await reminder.getByRole('button', { name: '开始直播' }).click()
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()
  await expect(page.locator('[data-slot="resizable-panel-group"]').first()).toBeVisible()
  await expect(page.getByRole('button', { name: '暂停演示' })).toBeVisible()
  await page.getByRole('button', { name: '打点', exact: true }).first().click()
  const markDialog = page.getByRole('dialog', { name: '记录高光打点' })
  await expect(markDialog).toBeVisible()
  await markDialog.getByRole('button', { name: '保存打点' }).click()

  // 2. OBS 场景编辑器（分组钻入 + 15 种遮罩 + OBS 槽位输出弹窗）
  await page.goto(`${getBaseUrl()}/manage/obs-scene-editor`, { waitUntil: 'domcontentloaded' })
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
  await page.goto(`${getBaseUrl()}/manage/user-page-builder`, { waitUntil: 'domcontentloaded' })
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

  await page.goto(`${getBaseUrl()}/live-dashboard?token=local-e2e-fixture`)
  await expect(page.getByText('网关测试弹幕 562', { exact: true })).toBeVisible()

  await page.goto(`${getBaseUrl()}/manage`)
  await page.getByRole('button', { name: /本地验收主播/ }).click()
  await page.getByRole('menuitem', { name: '退出登录' }).click()
  await expect(page.getByRole('button', { name: '使用演示账号体验工作台' })).toBeVisible()
})

test('open-live consoles apply simulated events and restore persisted queues', async ({ page }) => {
  const errors = trackRuntimeErrors(page)
  const openLive = `${getBaseUrl()}/open-live`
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

  await page.goto(`${getBaseUrl()}/obs/scene?demo=1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(bg).toBe('rgba(0, 0, 0, 0)')

  // 验证槽位过滤参数不报错
  await page.goto(`${getBaseUrl()}/obs/scene?demo=1&slot=global`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()

  // 弹幕机演示流
  await page.goto(`${getBaseUrl()}/obs/danmuji?demo=1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()

  // 线上旧链接 /obs-store/clock 与新增高阶挂件路由到 apps/obs
  await page.goto(`${getBaseUrl()}/obs-store/clock?demo=1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()

  await page.goto(`${getBaseUrl()}/obs-store/gamepad?type=xbox&demo=1`, {
    waitUntil: 'domcontentloaded',
  })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()

  await page.goto(`${getBaseUrl()}/obs-store/wheel?demo=1`, { waitUntil: 'domcontentloaded' })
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

  await page.goto(`${getBaseUrl()}/manage/obs-store?token=local-e2e-fixture`)
  const channel = page.getByPlaceholder('default', { exact: true })
  await expect(page.getByText('HTTP 同步', { exact: true })).toBeVisible()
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
    page.goto(`${getBaseUrl()}/obs-store/counter?id=7301&channel=first&mock=1`),
    other.goto(`${getBaseUrl()}/obs-store/counter?id=7301&channel=other&mock=1`),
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
    page.goto(`${getBaseUrl()}/video-collect/list/${tableId}?token=local-e2e-fixture`),
    target.goto(`${getBaseUrl()}/obs-store/video-collect?id=${userId}`),
    other.goto(`${getBaseUrl()}/obs-store/video-collect?id=${userId + 1}`),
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

  await page.goto(`${getBaseUrl()}/%40demo`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible()
  await expect(page).toHaveURL(/\/@demo/)

  await page.goto(`${getBaseUrl()}/user/demo`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible()

  for (const tpl of ['broadcast-hud', 'liquid-prism', 'acid-desktop', 'raw-brutalist']) {
    await page.goto(`${getBaseUrl()}/@demo?template=${tpl}`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator(`[data-site-template="${tpl}"]`)).toBeVisible()
  }

  // 验证内置子页路由
  await page.goto(`${getBaseUrl()}/@demo/song-list`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible()

  await page.goto(`${getBaseUrl()}/@demo/schedule`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible()

  await page.goto(`${getBaseUrl()}/@demo/qa`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('heading', { name: /提问箱/ })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('未找到页面')).toHaveCount(0)

  expect(errors).toEqual([])
})

test('public-page theme and viewer authentication controls stay in sync', async ({ page }) => {
  await page.goto(`${getBaseUrl()}/@demo?template=default`)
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
    await page.goto(`${getBaseUrl()}${route}`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('main[data-host="public-page"]')).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)
  }
})

test('apps/public-page renders isolated .tsx sandbox iframe in custom mode', async ({ page }) => {
  const errors = trackRuntimeErrors(page)
  await page.goto(`${getBaseUrl()}/@demo?mode=custom`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible()
  const iframe = page.locator('iframe[sandbox*="allow-scripts"]').first()
  await expect(iframe).toBeVisible({ timeout: 10_000 })
  const frame = page.frameLocator('iframe[sandbox*="allow-scripts"]').first()
  await expect(frame.getByText('TSX SANDBOX LIVE')).toBeVisible({ timeout: 10_000 })
  expect(errors).toEqual([])
})

test('studio theme stays synchronized across command palette and header', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto(`${getBaseUrl()}/manage`)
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
  await page.goto(`${getBaseUrl()}/obs`)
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
  const res = await request.get(`${getBaseUrl()}/assets/does-not-exist.js`)
  expect(res.status()).toBe(404)
})

test('apps/desktop /client workspace routes, AutoAction @xyflow canvas, ECharts and overlays work cleanly', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const errors = trackRuntimeErrors(page)

  // 1. 进入 /client 鉴权门禁，点击「体验演示客户端」进入桌面工作台
  await page.goto(`${getBaseUrl()}/client`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="desktop"]')).toBeVisible()
  const demoBtn = page.getByRole('button', { name: '体验演示客户端' })
  await expect(demoBtn).toBeVisible({ timeout: 15_000 })
  await demoBtn.click()

  await expect(page.getByRole('heading', { name: '桌面工作台' })).toBeVisible({ timeout: 15_000 })
  await page.screenshot({ path: testInfo.outputPath('client-home.png'), fullPage: true })

  // 2. AutoAction：新建规则并进入 @xyflow/react 节点画布
  await page.goto(`${getBaseUrl()}/client/auto-action`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: '自动操作 (AutoAction)' })).toBeVisible({
    timeout: 15_000,
  })
  await page.getByRole('button', { name: '新建规则' }).click()
  await expect(page.locator('.react-flow')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.react-flow__node').first()).toBeVisible({ timeout: 15_000 })
  await page.screenshot({
    path: testInfo.outputPath('client-auto-action-flow.png'),
    fullPage: true,
  })

  // 3. 直播管理与 OBS 现场控制台
  await page.goto(`${getBaseUrl()}/client/live-manage`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: '开播与 OBS 现场控制台' })).toBeVisible({
    timeout: 15_000,
  })
  await page.screenshot({ path: testInfo.outputPath('client-live-obs.png'), fullPage: true })

  // 4. 弹幕与采集统计页 (ECharts 懒加载渲染)
  await page.goto(`${getBaseUrl()}/client/fetcher`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByText(/近 30 天弹幕与互动事件统计趋势/)).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: '注入模拟弹幕' }).click()
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const databases = await indexedDB.databases()
          if (!databases.some((db) => db.name === 'vtsuru.desktop')) return false
          return new Promise<boolean>((resolve, reject) => {
            const open = indexedDB.open('vtsuru.desktop')
            open.onerror = () => reject(open.error)
            open.onsuccess = () => {
              const db = open.result
              const tx = db.transaction('kv', 'readonly')
              const keys = tx.objectStore('kv').getAllKeys()
              tx.oncomplete = () => {
                db.close()
                resolve(keys.result.some((key) => String(key).startsWith('webfetcher.statistics.')))
              }
              tx.onerror = () => reject(tx.error)
            }
          })
        }),
      { timeout: 10_000 },
    )
    .toBe(true)
  await page.reload()
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 15_000 })
  await page.screenshot({ path: testInfo.outputPath('client-fetcher-chart.png'), fullPage: true })

  // 5. 遍历其余关键桌面页面路由与独立浮窗路由
  for (const check of [
    { path: '/client/tools', heading: '工具中心与系统桥接' },
    { path: '/client/vts', heading: 'VTube Studio 控制台' },
    { path: '/client/music-request', heading: /点歌|音乐/ },
    { path: '/client/accounts', heading: /B 站多账号/ },
    { path: '/client/settings', heading: /客户端系统设置/ },
  ]) {
    await page.goto(`${getBaseUrl()}${check.path}`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('main[data-host="desktop"]')).toBeVisible()
    await expect(page.getByRole('heading', { name: check.heading }).first()).toBeVisible({
      timeout: 15_000,
    })
  }

  await page.goto(`${getBaseUrl()}/client/dashboard`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="desktop"]')).toBeVisible()

  await page.goto(`${getBaseUrl()}/danmaku-window?demo=1#overlay`)
  await expect(page).toHaveURL(/\/client\/danmaku-window\?demo=1#overlay$/)
  await expect(page.locator('main[data-host="desktop"]')).toBeVisible()
  await expect(page.getByRole('button', { name: '切换弹幕浮窗交互' })).toBeVisible()

  await page.goto(`${getBaseUrl()}/gift-window?demo=1#overlay`)
  await expect(page).toHaveURL(/\/client\/gift-window\?demo=1#overlay$/)
  await expect(page.locator('main[data-host="desktop"]')).toBeVisible()
  await expect(page.getByText('礼物感谢榜', { exact: true })).toBeVisible()

  expect(errors).toEqual([])
})
