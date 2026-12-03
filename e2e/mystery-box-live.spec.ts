import { expect, test } from '@playwright/test'

import { mockRealtimeGateway, serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

test('blind box live tracking records server gift value and total cost once', async ({ page }) => {
  const topic = 'user:events:562'
  const gift = {
    type: 2,
    uName: '直播观众',
    uId: 7,
    msg: '告白气球',
    time: 1700000000000,
    price: 52,
    num: 2,
    mysteryBoxName: '心动盲盒',
    mysteryBoxPrice: 30,
  }
  const writes: Record<string, unknown>[] = []
  let data = '{}'
  let revision = 0
  let subscriptions = 0
  await mockRealtimeGateway(page, (method, args) => {
    if (method === 'Subscribe' && args[0] === topic) {
      subscriptions += 1
      return [topic, 'NewDanmaku', gift]
    }
    return undefined
  })
  await page.route(/^https:\/\/(?:failover-)?api\.vtsuru\.suki\.club\//, async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/account/self') {
      await route.fulfill({
        json: { code: 200, data: { id: 562, name: '本地验收主播', isServerFetcherOnline: true } },
      })
      return
    }
    if (path === '/api/obs-store/sync/update-state') {
      data = route.request().postDataJSON().data
      revision += 1
      writes.push(JSON.parse(data))
    }
    await route.fulfill({
      json: { code: 200, data: { hash: `r${revision}`, changed: true, data } },
    })
  })
  await page.goto(`${hostUrl()}/manage/obs-store?token=local-e2e-fixture&component=mystery-box`)
  await page.getByRole('button', { name: '连接实时弹幕流' }).click()
  const frame = page.frameLocator('iframe[aria-label="盲盒拆盒与盈亏统计 preview"]')
  await expect(frame.getByText('2 盒 · +¥22')).toBeVisible()
  await expect
    .poll(() => writes)
    .toEqual([
      expect.objectContaining({
        totalOpens: 2,
        totalCost: 30,
        totalValue: 52,
        userStats: [expect.objectContaining({ uname: '直播观众', netProfit: 22 })],
      }),
    ])
  await page.getByRole('button', { name: '已连接实时弹幕流' }).click()
  await page.getByRole('button', { name: '连接实时弹幕流' }).click()
  await expect.poll(() => subscriptions).toBe(2)
  expect(writes).toHaveLength(1)
  await expect(frame.getByText('2 盒 · +¥22')).toBeVisible()
})
