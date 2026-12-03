import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader'] } })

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

test('keycast renders and responds to simulated input in both display modes', async ({ page }) => {
  await page.getByRole('button', { name: /键鼠映射与按键投屏/ }).click()
  const frame = page.frameLocator('iframe[aria-label="键鼠映射与按键投屏 preview"]')
  const canvas = frame.locator('canvas')
  await expect(canvas).toBeVisible()
  const pixels = () => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL())
  await expect.poll(async () => (await pixels()).length).toBeGreaterThan(1000)
  const idlePixels = await pixels()
  await page.getByRole('button', { name: '模拟按键触发' }).click()
  await expect.poll(pixels, { intervals: [20, 30, 50] }).not.toBe(idlePixels)

  await page.getByRole('combobox').filter({ hasText: '实体键盘矩阵 (Overlay)' }).click()
  await page.getByRole('option', { name: '流动按键气泡 (Stream)' }).click()
  await expect(canvas).toHaveCount(0)
  await expect(frame.getByText('0 KPM', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '模拟按键触发' }).click()
  await expect(frame.getByText('Space', { exact: true })).toBeVisible()
  await expect(frame.getByText('1 KPM', { exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('keycast-stream.png') })
})

test.describe('3D typing cat', () => {
  test('plays a three-tap burst and gates simulated danmaku on the live reaction switch', async ({
    page,
  }) => {
    await page.getByRole('button', { name: /小猫打字/ }).click()
    const frame = page.frameLocator('iframe[aria-label="小猫打字 (3D 桌宠) preview"]')
    await expect(frame.locator('canvas')).toBeVisible()
    await page.getByRole('switch', { name: '显示每分钟按键数' }).click()
    await expect(frame.getByText('0 KPM', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: '暴风打字演示' }).click()
    await expect(frame.getByText('3 KPM', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: '模拟弹幕', exact: true }).click()
    await page.getByRole('tab', { name: '行为与直播联动' }).click()
    await page.getByRole('switch', { name: '开启直播事件联动动作' }).click()
    await page.getByRole('button', { name: '模拟弹幕', exact: true }).click()
    await expect(frame.getByText('4 KPM', { exact: true })).toBeVisible()
    await page.screenshot({ path: test.info().outputPath('typing-cat.png') })
  })
})
