import { expect, test, type Page } from '@playwright/test'

import type { SubmitFanSelfCardRequest } from '../packages/api/src/generated/model/submitFanSelfCardRequest'
import { serveBuiltHosts } from './fixtures/hosts'

const getBaseUrl = serveBuiltHosts(test)
const publicViewerId = '8d453b3d-7417-4b0b-a8d7-843bc3d3834a'
const privateViewerId = '8d453b3d-7417-4b0b-a8d7-843bc3d3834b'

async function mockPublicPage(page: Page) {
  const config = {
    streamerId: 42,
    streamerName: '公开页验收',
    enableSelfCard: true,
    selfCardPrompt: '欢迎来直播间',
  }
  const emptyCard = {
    ...config,
    submitted: false,
    preferredNickname: '',
    pronunciation: '',
    likes: '',
    interactionPreference: '',
    bio: '',
    showCardPublicly: false,
    showBirthdayPublicly: false,
  }
  let approval = { ...emptyCard }
  const submissions: SubmitFanSelfCardRequest[] = []
  const withdrawals: string[] = []
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const { pathname, searchParams } = new URL(route.request().url())
      const ok = (data: unknown) => route.fulfill({ json: { code: 200, data } })
      switch (pathname) {
        case '/api/user/info':
          return ok({ id: 42, name: 'sample' })
        case '/api/user-pages/get-user':
          return ok(
            JSON.stringify({
              customCss: '.sider-nav .nav-item__label { letter-spacing: 2px; }',
              theme: { primaryColor: '#ec4899', backgroundColor: '#fff1f5' },
              background: {
                pageBackgroundType: 'color',
                pageBackgroundColor: '#8a7358',
                pageBackgroundCoverSidebar: false,
              },
              home: {
                mode: 'block',
                block: {
                  version: 1,
                  theme: { cellRadius: 12, primaryColor: '#ffc0cb' },
                  blocks: [
                    { id: 'test-title', type: 'heading', props: { text: '用户已发布的主页' } },
                  ],
                },
              },
              pages: {
                profile: {
                  mode: 'block',
                  title: '子页面',
                  background: { pageBackgroundType: 'color', pageBackgroundColor: '#718daa' },
                },
                article: {
                  mode: 'contrib',
                  title: '投稿文章',
                  contrib: { scope: 'global', pageId: 'missing', config: { featured: true } },
                },
              },
            }),
          )
        case '/api/bili-auth/info':
          expect(route.request().headers()['bili-auth']).toBe('fixture-verified-viewer')
          return ok({ id: 87, userId: 321, name: '本地观众' })
        case '/api/fan-card/public/config':
          expect(searchParams.get('target')).toBe('42')
          return ok(config)
        case '/api/checkin/keyword':
          return ok({ keyword: '签到' })
        case '/api/checkin/ranking': {
          const rank = {
            consecutiveDays: 12,
            points: 880,
            lastCheckInTime: Date.now(),
            isAuthed: true,
            monthlyCheckInCount: 8,
            totalCheckInCount: 24,
          }
          return ok([
            { ...rank, ouId: publicViewerId, name: '签到观众' },
            { ...rank, ouId: privateViewerId, name: '私密观众' },
            { ...rank, name: '无标识观众' },
          ])
        }
        case '/api/fan-card/viewer/streamer':
          expect(route.request().headers()['bili-auth']).toBe('fixture-verified-viewer')
          expect(searchParams.get('target')).toBe('42')
          return ok(approval)
        case '/api/fan-card/viewer/submit': {
          expect(route.request().headers()['bili-auth']).toBe('fixture-verified-viewer')
          const body: SubmitFanSelfCardRequest = route.request().postDataJSON()
          submissions.push(body)
          approval = {
            ...emptyCard,
            submitted: true,
            preferredNickname: body.preferredNickname ?? '',
            showCardPublicly: body.showCardPublicly,
          }
          return ok(approval)
        }
        case '/api/fan-card/viewer/withdraw':
          expect(route.request().headers()['bili-auth']).toBe('fixture-verified-viewer')
          withdrawals.push(searchParams.get('streamerId') ?? '')
          approval = { ...emptyCard }
          return ok(true)
        default:
          return ok(null)
      }
    },
  )
  return { submissions, withdrawals }
}

test('themes public controls and portals without leaking block colors into navigation', async ({
  page,
}, testInfo) => {
  await mockPublicPage(page)
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto(`${getBaseUrl()}/@sample`)
  const shell = page.locator('.page-root')
  const authTrigger = shell.getByRole('button', { name: '观众认证', exact: true })
  await expect(authTrigger).toHaveCSS('background-color', 'rgba(255, 241, 245, 0.52)')
  const cssVar = (element: Element, name: string) =>
    getComputedStyle(element).getPropertyValue(name)
  const primary = await shell.evaluate(cssVar, '--primary')
  expect(await shell.locator('.viewer-scroll').evaluate(cssVar, '--primary')).not.toBe(primary)
  await expect(shell.locator('[aria-current="page"]').first()).toHaveCSS(
    'background-color',
    primary,
  )
  await authTrigger.click()
  const auth = page.getByRole('dialog')
  await expect(auth).toHaveCSS('background-color', 'rgba(255, 241, 245, 0.92)')
  await expect(auth.getByRole('button', { name: '获取弹幕认证码' })).toHaveCSS(
    'background-color',
    primary,
  )

  await page.goto(`${getBaseUrl()}/@sample/goods`)
  await expect(page.getByRole('textbox', { name: '搜索积分商品' })).toHaveCSS(
    'background-color',
    'rgba(255, 241, 245, 0.52)',
  )
  await page.getByRole('combobox').first().click()
  await expect(page.locator('[data-slot="select-content"]')).toHaveCSS(
    'background-color',
    'rgba(255, 241, 245, 0.92)',
  )

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${getBaseUrl()}/@sample`)
  await page.getByRole('button', { name: '切换深色模式' }).click()
  await page.getByRole('button', { name: '打开导航菜单' }).click()
  const sheet = page.getByRole('dialog')
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  await expect(sheet).toHaveCSS('background-color', await shell.evaluate(cssVar, '--popover'))
  expect(await sheet.evaluate(cssVar, '--primary')).not.toBe(primary)
  await page.screenshot({ path: testInfo.outputPath('dark-mobile-theme.png') })
})

test('uses saved site backgrounds and established public navigation selectors', async ({
  page,
}, testInfo) => {
  await mockPublicPage(page)
  await page.goto(`${getBaseUrl()}/@sample`)
  const root = page.locator('.page-root')
  const content = root.locator('[data-host="public-page"]')
  const sidebar = root.getByRole('navigation', { name: '侧栏导航' })
  await expect(page.getByRole('heading', { name: '用户已发布的主页' })).toBeVisible()
  await expect(root.locator(':scope > .page-root__background')).toHaveCount(0)
  await expect(content.locator('.page-root__bg-layer')).toHaveCSS(
    'background-color',
    'rgb(138, 115, 88)',
  )
  await expect(sidebar.getByText('子页面')).toHaveCSS('letter-spacing', '2px')
  await expect(content.locator('.viewer-scroll')).toHaveCSS('max-width', '820px')
  await page.screenshot({ path: testInfo.outputPath('homepage-background.png'), fullPage: true })

  await sidebar.getByRole('button', { name: '子页面' }).click()
  await expect(root.locator(':scope > .page-root__background .page-root__bg-layer')).toHaveCSS(
    'background-color',
    'rgb(113, 141, 170)',
  )
  await expect(sidebar.getByRole('button', { name: '子页面' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await sidebar.getByRole('button', { name: '投稿文章' }).click()
  await expect(page.getByRole('alert').getByText('此社区投稿页面尚未发布或已下架。')).toBeVisible()
})

test('check-in ranking shows only the selected viewer’s public card', async ({
  page,
}, testInfo) => {
  await mockPublicPage(page)
  const lookups: string[] = []
  const writes: string[] = []
  page.on('request', (request) => {
    if (request.method() !== 'GET' && new URL(request.url()).pathname.startsWith('/api/fan-card/'))
      writes.push(request.url())
  })
  await page.route('**/api/fan-card/public/card?*', (route) => {
    const request = route.request()
    const params = new URL(request.url()).searchParams
    expect(params.get('target')).toBe('42')
    expect(request.headers()['bili-auth']).toBeUndefined()
    const ouid = params.get('ouid')!
    lookups.push(ouid)
    const ok = (data: unknown) => route.fulfill({ json: { code: 200, data } })
    if (ouid === privateViewerId) return ok(null)
    expect(ouid).toBe(publicViewerId)
    if (lookups.length === 1) return route.fulfill({ json: { code: 400, message: '模拟查询失败' } })
    return ok({
      canonicalOUId: publicViewerId,
      displayName: '签到观众',
      preferredNickname: '观测员',
      pronunciation: 'guān cè yuán',
      birthdayMonth: 12,
      birthdayDay: 4,
      likes: '点歌',
      interactionPreference: '文字互动',
      bio: '观众本人填写的公开简介',
      isActiveGuard: true,
      guardLevel: 3,
      accompanyDays: 42,
    })
  })
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${getBaseUrl()}/@sample/check-in`)
  const trigger = page.getByRole('button', { name: '查看签到观众的公开粉丝名片' })
  await expect(trigger).toBeVisible()
  await expect(page.getByText('无标识观众', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /查看无标识观众/ })).toHaveCount(0)
  expect(lookups).toEqual([])
  await trigger.press('Enter')
  const dialog = page.getByRole('dialog', { name: '粉丝名片', exact: true })
  await expect(dialog.getByText('无法加载粉丝名片')).toBeVisible()
  await dialog.getByRole('button', { name: '重试' }).click()
  await expect(dialog.getByText('观测员', { exact: true })).toBeVisible()
  await expect(dialog.getByText('观众本人填写的公开简介')).toBeVisible()
  await expect(dialog.getByText('舰长', { exact: true })).toBeVisible()
  await expect(dialog.getByText('12 月 4 日')).toBeVisible()
  await expect(dialog.getByRole('button', { name: '登录或认证' })).toHaveCount(0)
  await expect(dialog).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  await page.screenshot({ path: testInfo.outputPath('public-fan-card-mobile.png') })
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await page.getByRole('button', { name: '查看私密观众的公开粉丝名片' }).click()
  await expect(dialog.getByText('「私密观众」暂未公开展示粉丝名片')).toBeVisible()
  await expect(dialog.getByText('观测员', { exact: true })).toHaveCount(0)
  expect(lookups).toEqual([publicViewerId, publicViewerId, privateViewerId])
  expect(writes).toEqual([])
})

test.describe('check-in outside the service timezone', () => {
  test.use({ timezoneId: 'America/Los_Angeles' })

  test('public check-in ranking paginates and filters by Shanghai calendar dates', async ({
    page,
  }, testInfo) => {
    await mockPublicPage(page)
    await page.clock.setFixedTime(new Date('2026-12-01T16:30:00Z'))
    await page.setViewportSize({ width: 360, height: 800 })
    const times = [
      '2026-12-01T16:00:00Z', // December 2 in Shanghai
      '2026-12-01T15:59:59Z', // December 1 in Shanghai
      '2026-11-30T15:59:59Z', // November 30 in Shanghai
      '2026-11-29T15:59:59Z', // November 29 in Shanghai
    ]
    const items = Array.from({ length: 31 }, (_, index) => ({
      ouId: index === 0 ? publicViewerId : undefined,
      name: index === 0 ? '一位名字特别长的观众'.repeat(10) : `签到用户${index + 1}`,
      consecutiveDays: 31 - index,
      lastCheckInTime: Date.parse(times[Math.min(index, 3)]!),
      monthlyCheckInCount: 8,
      totalCheckInCount: 24,
      points: -1,
    }))
    let reads = 0
    await page.route(
      (url) => url.pathname === '/api/checkin/ranking',
      (route) => {
        const query = new URL(route.request().url()).searchParams
        expect(Object.fromEntries(query)).toEqual({ vId: '42', count: '100' })
        const json =
          ++reads === 1 ? { code: 400, message: '模拟访问失败' } : { code: 200, data: items }
        return route.fulfill({ json })
      },
    )
    await page.goto(`${getBaseUrl()}/@sample/check-in`)
    await expect(page.getByText('模拟访问失败')).toBeVisible()
    await page.getByRole('button', { name: '重试' }).click()
    const ranking = page.getByRole('table', { name: '签到排行榜' })
    const rows = ranking.getByRole('row')
    const pagination = page.getByRole('navigation', { name: '签到榜分页' })
    await expect(rows).toHaveCount(11)
    await expect(rows.nth(1).getByRole('cell', { name: '24 次' })).toBeVisible()
    await expect(ranking.getByRole('columnheader', { name: '累计签到' })).toBeVisible()
    await expect(ranking.getByRole('columnheader', { name: '积分' })).toHaveCount(0)
    expect(await ranking.evaluate((table) => table.parentElement!.scrollWidth)).toBe(
      await ranking.evaluate((table) => table.parentElement!.clientWidth),
    )
    await page.screenshot({
      path: testInfo.outputPath('check-in-ranking-mobile.png'),
      fullPage: true,
    })
    await pagination.getByRole('button', { name: '下一页' }).click()
    await expect(rows.nth(1).getByText('#11', { exact: true })).toBeVisible()
    const size = pagination.getByRole('combobox', { name: '每页条数' })
    await size.click()
    await page.getByRole('option', { name: '20 条/页' }).click()
    await expect(rows).toHaveCount(21)
    await expect(rows.nth(1).getByText('#1', { exact: true })).toBeVisible()
    await size.click()
    await page.getByRole('option', { name: '50 条/页' }).click()
    await expect(rows).toHaveCount(32)
    for (const [label, count] of [
      ['今日', 1],
      ['本周', 3],
      ['本月', 2],
    ] as const) {
      await page.getByRole('tab', { name: label, exact: true }).click()
      await expect(rows).toHaveCount(count + 1)
    }
    expect(reads).toBe(2)
    await page.getByRole('textbox', { name: '搜索签到用户' }).fill('签到用户2')
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(1)).toContainText('签到用户2')
    await page.setViewportSize({ width: 1280, height: 800 })
    await rows
      .nth(1)
      .getByRole('button', { name: /^30\s*分钟前$/ })
      .hover()
    await expect(page.locator('[data-slot=tooltip-content]')).toContainText('23:59:59（北京时间）')
  })
})

test('opens the legacy fan card link and keeps the other URL parameters', async ({ page }) => {
  await mockPublicPage(page)
  await page.goto(`${getBaseUrl()}/@sample?fan-card=1&as=120#test-title`)
  const dialog = page.getByRole('dialog', { name: '递交粉丝名片' })
  await expect(dialog.getByRole('button', { name: '登录或认证' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(page).toHaveURL(/\/@sample\?as=120#test-title$/)
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: '粉丝名片', exact: true }).click()
  await dialog.getByRole('button', { name: '登录或认证' }).click()
  await expect(
    page.getByRole('dialog').getByText('B 站认证', { exact: false }).last(),
  ).toBeVisible()
})

test('authenticated viewer submits and withdraws a fan card from a public page', async ({
  page,
}, testInfo) => {
  const { submissions, withdrawals } = await mockPublicPage(page)
  await page.addInitScript(() =>
    localStorage.setItem('Bili.Auth.Selected', 'fixture-verified-viewer'),
  )
  await page.goto(`${getBaseUrl()}/@sample?fan-card=1`)
  const dialog = page.getByRole('dialog', { name: '向 公开页验收 递交粉丝名片' })
  await dialog.getByPlaceholder('例如：阿白 / 小林').fill('本地观众')
  await page.screenshot({ path: testInfo.outputPath('fan-card-form.png') })
  await dialog.getByRole('button', { name: '递交名片' }).click()
  await expect(dialog).toHaveCount(0)
  expect(submissions).toEqual([
    expect.objectContaining({
      streamerId: 42,
      preferredNickname: '本地观众',
      saveAsTemplate: true,
      showCardPublicly: false,
    }),
  ])

  await page.getByRole('button', { name: '粉丝名片', exact: true }).click()
  await expect(dialog.getByPlaceholder('例如：阿白 / 小林')).toHaveValue('本地观众')
  await dialog.getByRole('button', { name: '撤回名片' }).click()
  await page.getByRole('button', { name: '确认撤回' }).click()
  await expect(dialog).toHaveCount(0)
  expect(withdrawals).toEqual(['42'])
})
