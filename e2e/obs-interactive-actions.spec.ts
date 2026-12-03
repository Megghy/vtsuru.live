import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\/(?:failover-)?api\.vtsuru\.suki\.club\//, (route) =>
    route.fulfill({ json: { code: 200, data: null } }),
  )
  await page.goto(`${hostUrl()}/manage`)
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await page.goto(`${hostUrl()}/manage/obs-store`)
})

test('the alert test button previews the event rule and its configured image', async ({ page }) => {
  const mediaUrl = `${hostUrl()}/alert-fixture.svg`
  await page.route(mediaUrl, (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="green"/></svg>',
    }),
  )
  await page.getByRole('button', { name: /事件播报提醒盒/ }).click()
  const frame = page.frameLocator('iframe[aria-label="事件播报提醒盒 preview"]')
  await expect(frame.getByText('提醒盒待命')).toBeVisible()
  await page.getByRole('button', { name: '大航海登船', exact: true }).click()
  await page.getByRole('textbox', { name: '自定义配图 / GIF URL（可选）' }).fill(mediaUrl)
  await page.getByRole('button', { name: '测试推送' }).click()
  await expect(frame.getByText(/测试舰长/)).toBeVisible()
  const image = frame.locator(`img[src="${mediaUrl}"]`)
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(16)
  await page.screenshot({ path: test.info().outputPath('alert-box.png') })
})

test('the hype test button raises the meter and emits a text particle', async ({ page }) => {
  await page.getByRole('button', { name: /氛围热度槽与表情喷泉/ }).click()
  const frame = page.frameLocator('iframe[aria-label="氛围热度槽与表情喷泉 preview"]')
  await expect(frame.getByText('0%', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '触发一次高能热浪' }).click()
  await expect(frame.getByText('666', { exact: true })).toBeVisible()
  await expect(frame.getByText(/^[23]\d%$/)).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('emote-hype.png') })
})
