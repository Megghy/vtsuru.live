import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const getBaseUrl = serveBuiltHosts(test)
const now = Date.parse('2026-12-04T08:00:00Z')
const table = {
  owner: { id: 42, name: 'sample' },
  id: 'internal-active',
  shortId: 'active-campaign',
  name: '公开切片征集',
  description: '活动说明'.repeat(24),
  createAt: (now - 86_400_000) / 1000,
  startAt: (now - 120_000) / 1000,
  endAt: (now + 3_600_000) / 1000,
  videoCount: 2,
  maxVideoCount: 5,
  minVideoDuration: 15,
  maxVideoDuration: 300,
  allowedPartitions: [],
  allowUnregisteredUser: true,
  maxVideoPerUser: 3,
  requireDescription: false,
  duplicatePolicy: 0,
  isFinish: false,
}
const future = {
  ...table,
  id: 'internal-upcoming',
  shortId: 'upcoming-campaign',
  name: '周年庆征集',
  startAt: (now + 5000) / 1000,
}
const full = {
  ...table,
  id: 'internal-full',
  shortId: 'full-campaign',
  name: '满额征集',
  videoCount: 5,
}

test('opens each public campaign from its list or homepage block and updates lifecycle in place', async ({
  page,
  context,
}, testInfo) => {
  let rejectList = true
  const opened: string[] = []
  await context.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const { pathname, searchParams } = new URL(route.request().url())
      const ok = (data: unknown) => route.fulfill({ json: { code: 200, data } })
      switch (pathname) {
        case '/api/user/info':
          return ok(table.owner)
        case '/api/user-pages/get-user':
          return ok(
            JSON.stringify({
              theme: { primaryColor: '#a34175', backgroundColor: '#fae7ef' },
              home: {
                mode: 'block',
                block: {
                  version: 1,
                  blocks: [{ id: 'campaigns', type: 'videoCollect', props: {} }],
                },
              },
            }),
          )
        case '/api/video-collect/get-active':
          expect(searchParams.get('id')).toBe('42')
          if (rejectList) return route.fulfill({ json: { code: 500, message: '读取失败' } })
          return ok([future, table, full])
        case '/api/video-collect/get': {
          const campaign = [future, table, full].find(
            (item) => item.shortId === searchParams.get('id'),
          )
          expect(campaign).toBeDefined()
          opened.push(campaign!.shortId)
          return ok({ table: campaign, videos: [] })
        }
        default:
          return ok(null)
      }
    },
  )
  await page.clock.setFixedTime(now)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${getBaseUrl()}/@sample/video-collect`)
  await expect(page.getByText('无法获取视频征集活动')).toBeVisible({ timeout: 12_000 })
  rejectList = false
  await page.getByRole('button', { name: '重试' }).click()
  const upcoming = page
    .locator('[data-slot="surface-card"]')
    .filter({ has: page.getByRole('heading', { name: future.name }) })
  await expect(upcoming.getByText('未开始')).toBeVisible()
  await expect(upcoming.getByText('开放倒计时 00时 00分 05秒')).toBeVisible()
  await expect(page.getByText('名额已满')).toBeVisible()
  await expect(page.getByText('已占用名额 2 / 5').first()).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true)
  await page.screenshot({ path: testInfo.outputPath('campaign-list-mobile.png') })

  await page.clock.setFixedTime(now + 6000)
  await expect(upcoming.getByText('进行中')).toBeVisible()
  const activeLink = page.getByRole('link', { name: `打开视频征集：${table.name}` })
  await expect(activeLink).toHaveAttribute('href', '/video-collect/active-campaign')
  const [detail] = await Promise.all([context.waitForEvent('page'), activeLink.press('Enter')])
  await expect(detail.getByRole('heading', { name: table.name })).toBeVisible()
  expect(opened).toEqual([table.shortId])
  await detail.close()

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`${getBaseUrl()}/@sample`)
  const fullLink = page.getByRole('link', { name: `打开视频征集：${full.name}` })
  await expect(fullLink).toBeVisible()
  await expect(fullLink).toHaveAttribute('href', '/video-collect/full-campaign')
  await page.getByRole('button', { name: '切换深色模式' }).click()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  await page.screenshot({ path: testInfo.outputPath('campaign-block-dark.png') })
  const [fullDetail] = await Promise.all([context.waitForEvent('page'), fullLink.click()])
  await expect(fullDetail.getByRole('heading', { name: full.name })).toBeVisible()
  expect(opened).toEqual([table.shortId, full.shortId])
})
