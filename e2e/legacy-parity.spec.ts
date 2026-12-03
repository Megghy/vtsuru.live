import { expect, test } from '@playwright/test'

import { mockRealtimeGateway, serveBuiltHosts } from './fixtures/hosts'

const getBaseUrl = serveBuiltHosts(test)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1'))
  await page.route('**/hub/**', (route) => route.abort())
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (route) => route.fulfill({ json: { code: 404, message: '本地测试未配置此接口' } }),
  )
})

test('legacy viewer links reach every corresponding gated section and retain search and hash', async ({
  page,
}) => {
  const aliases = [
    '',
    'points',
    'grants',
    'orders',
    'history',
    'qa',
    'video-collect',
    'requests',
    'forum',
    'fan-card',
    'settings',
  ]
  for (const section of aliases) {
    await page.goto(
      `${getBaseUrl()}/bili-user${section ? `/${section}/` : ''}?as=100&tag=a&tag=b#result`,
    )
    await expect
      .poll(() => new URL(page.url()).pathname)
      .toBe(`/manage/user/${section || 'points'}`)
    const result = new URL(page.url())
    expect(result.searchParams.get('as')).toBe('100')
    expect(result.searchParams.getAll('tag')).toEqual(['a', 'b'])
    expect(result.hash).toBe('#result')
  }
  await expect(page.getByRole('heading', { name: '登录主播与观众工作台' })).toBeVisible()
  await page.getByRole('button', { name: '使用 B 站弹幕快捷认证' }).click()
  await expect
    .poll(() => new URL(page.url()).searchParams.get('redirect'))
    .toBe('/manage/user/settings?as=100&tag=a&tag=b#result')
})

const publicTicket = {
  id: 54,
  title: '公开的工单测试',
  type: 0,
  status: 0,
  source: 0,
  isPublic: true,
  emailOnStaffReply: false,
  createTime: 1700000000000,
  updateTime: 1700000000000,
  lastMessageTime: 1700000000000,
  images: [],
  messages: [],
}
const privateTicket = { ...publicTicket, id: 55, title: '仅工单所有者可见', isPublic: false }

test('public work-order details open at historic paths and maintain browser history', async ({
  page,
}) => {
  await page.route('**/api/support-tickets/public', (route) =>
    route.fulfill({ json: { code: 200, data: [publicTicket] } }),
  )
  await page.route('**/api/support-tickets/54', (route) =>
    route.fulfill({ json: { code: 200, data: publicTicket } }),
  )
  await page.goto(`${getBaseUrl()}/feedback?campaign=original#thread`)
  await page.getByRole('button', { name: /公开的工单测试/ }).click()
  await expect(page).toHaveURL(/\/feedback\/54\?campaign=original&view=public#thread$/)
  await expect(page.getByRole('heading', { name: publicTicket.title })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('button', { name: /公开的工单测试/ })).toBeVisible()
  await page.goto(`${getBaseUrl()}/feedback/54?view=public#thread`)
  await expect(page.getByRole('heading', { name: publicTicket.title })).toBeVisible()
  await page.goto(`${getBaseUrl()}/feedback?id=54&view=public`)
  await expect(page.getByRole('heading', { name: publicTicket.title })).toBeVisible()
})

test('management work-order deep links gate anonymous viewers and open the original ticket after login', async ({
  page,
}) => {
  await page.route('**/api/account/login', (route) =>
    route.fulfill({ json: { code: 200, data: { token: 'legacy-ticket-test' } } }),
  )
  await page.route('**/api/account/self', (route) =>
    route.fulfill({
      json: { code: 200, data: { id: 468, name: '工单测试账号', isEmailVerified: true } },
    }),
  )
  await page.route('**/api/support-tickets/mine', (route) =>
    route.fulfill({ json: { code: 200, data: [privateTicket] } }),
  )
  let detailRequests = 0
  await page.route('**/api/support-tickets/55', (route) => {
    detailRequests++
    const ownsTicket = route.request().headers().authorization === 'Bearer legacy-ticket-test'
    return route.fulfill({
      json: ownsTicket ? { code: 200, data: privateTicket } : { code: 404, message: '工单不存在' },
    })
  })
  await page.goto(`${getBaseUrl()}/feedback/55`)
  await expect(page.getByText('该工单不可访问或已被删除')).toBeVisible()
  expect(detailRequests).toBe(1)
  await page.goto(`${getBaseUrl()}/manage/feedback/55?view=mine#thread`)
  await expect(page.getByRole('heading', { name: '登录主播与观众工作台' })).toBeVisible()
  expect(detailRequests).toBe(1)
  await page.getByPlaceholder('输入用户名或绑定邮箱').fill('legacy-ticket@example.test')
  await page.getByPlaceholder('输入登录密码').fill('local-test-password')
  await page.getByRole('button', { name: '登录工作台' }).click()
  await expect(page).toHaveURL(/\/manage\/feedback\/55\?view=mine#thread$/)
  await expect(page.getByRole('heading', { name: privateTicket.title })).toBeVisible()
  await page.goto(`${getBaseUrl()}/manage/feedback`)
  await expect(page.getByText(privateTicket.title, { exact: true }).first()).toBeVisible()
})

function song(id: number, songName: string, fields: Record<string, unknown> = {}) {
  return {
    id,
    songName,
    createAt: id,
    status: 0,
    from: 1,
    priorityLevel: 0,
    isPinned: false,
    ...fields,
  }
}

test('legacy and current OBS song routes use the typed list, settings and canonical order', async ({
  page,
}) => {
  const songs = [
    song(1, '按时间的歌曲'),
    song(2, '网页点播歌曲', {
      from: 3,
      priorityLevel: 8,
      user: { name: '网页观众', fans_medal_name: '观众牌', fans_medal_level: 12 },
    }),
    song(3, '手工排序歌曲', { from: 0, sortOrder: 2 }),
    song(4, '置顶歌曲', { isPinned: true }),
    song(5, '正在唱的歌曲', { status: 1 }),
    song(6, '已取消歌曲', { status: 3 }),
  ]
  const setting = {
    obsTitle: '直播点播',
    obsTitleToday: '今天已唱',
    sortType: 2,
    isReverse: true,
    showUserName: true,
    showFanMadelInfo: true,
    showRequireInfo: true,
    needJianzhang: true,
  }
  await page.route('**/api/live-request/get-active-and-settings?*', (route) =>
    route.fulfill({ json: { code: 200, data: { songs, setting } } }),
  )
  await page.route('**/api/live-request/get-today?*', (route) =>
    route.fulfill({
      json: {
        code: 200,
        data: {
          songs: [
            song(7, '今天先完成', { status: 2, finishAt: 1_700_000_000 }),
            song(8, '今天后来完成', { status: 2, finishAt: 1_700_000_010_000 }),
          ],
          setting,
        },
      },
    }),
  )
  for (const path of ['/obs/song-request', '/obs/live-request']) {
    await page.goto(`${getBaseUrl()}${path}?id=468&style=minimal&speed=0`)
    await expect(page.getByText('直播点播')).toBeVisible()
    await expect(
      page
        .locator('span:not([aria-hidden] *)')
        .getByText(/^(置顶歌曲|手工排序歌曲|网页点播歌曲|按时间的歌曲)$/),
    ).toHaveText(['置顶歌曲', '手工排序歌曲', '网页点播歌曲', '按时间的歌曲'])
    await expect(page.getByText('主播添加', { exact: true }).first()).toBeVisible()
    await expect(page.getByText('网页观众', { exact: true }).first()).toBeVisible()
    await expect(page.getByText('观众牌 12').first()).toBeVisible()
    await expect(page.getByText('舰长', { exact: true })).toBeVisible()
    await expect(page.getByText('正在唱的歌曲')).toBeVisible()
    await expect(page.getByText('已取消歌曲')).toHaveCount(0)
  }
  await page.goto(`${getBaseUrl()}/obs/live-request-today?id=468`)
  await expect(page.getByText('今天已唱')).toBeVisible()
  await expect(page.getByText(/最新完成/)).toBeVisible()
  await expect(page.getByText('今天后来完成', { exact: true }).first()).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('live-request-today.png') })
})

test('OBS song refresh follows a Changed notification received during initial loading', async ({
  page,
}) => {
  await page.unroute('**/hub/**')
  const topic = 'obs:display:live-request:968'
  const initialStarted = Promise.withResolvers<void>()
  const subscribed = Promise.withResolvers<void>()
  const releaseInitial = Promise.withResolvers<void>()
  const setting = { obsTitle: '刷新后的点播', sortType: 2, hideWhenEmpty: true }
  let reads = 0
  await page.route('**/api/live-request/get-active-and-settings?*', async (route) => {
    const first = ++reads === 1
    if (first) {
      initialStarted.resolve()
      await releaseInitial.promise
    }
    await route.fulfill({
      json: { code: 200, data: { setting, songs: first ? [] : [song(1, '刷新收到的歌曲')] } },
    })
  })
  await mockRealtimeGateway(
    page,
    (target, args) => {
      if (target === 'Subscribe' && args[0] === topic) {
        subscribed.resolve()
        return [topic, 'Changed', { updatedAt: 1 }]
      }
    },
    initialStarted.promise,
  )
  await page.goto(`${getBaseUrl()}/obs/live-request?id=968`)
  await subscribed.promise
  releaseInitial.resolve()
  await expect(page.getByText('刷新收到的歌曲', { exact: true }).first()).toBeVisible()
  expect(reads).toBe(2)
})

test('historical download and OBS widget management links retain their parameters', async ({
  page,
}) => {
  await page.goto(`${getBaseUrl()}/client-download?source=old#release`)
  await expect(page).toHaveURL(/\/download\?source=old#release$/)
  await page.goto(`${getBaseUrl()}/obs-store/clock-manage?demo=1&source=old#widget`)
  await expect(page).toHaveURL(/\/manage\/obs-store\?demo=1&source=old&component=clock#widget$/)
  await expect(page.getByText('时钟与倒计时', { exact: true }).first()).toBeVisible()
})
