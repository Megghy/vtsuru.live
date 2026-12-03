import { readFile } from 'node:fs/promises'

import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)
const fixtures = [
  {
    year: 2026,
    week: 49,
    version: 'v1',
    days: [[{ title: '周一首播', time: '19:00' }], [], [], [], [], [], []],
  },
  {
    year: 2026,
    week: 50,
    version: 'v2',
    days: [[{ title: '下周歌回', time: '20:00' }], [], [], [], [], [], []],
  },
]

test('studio exports the chosen week with the saved public poster template', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T12:00:00+08:00'))
  const requestedConfigs: string[] = []
  await page.route('**/api/**', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const headers = {
      'access-control-allow-origin': request.headers().origin ?? '*',
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? '*',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    let data: unknown = null
    if (url.pathname === '/api/account/self') {
      data = { id: 42, name: 'schedule-fixture', settings: { scheduleTemplate: 'magazine' } }
    }
    if (url.pathname === '/api/schedule/get') data = fixtures
    if (url.pathname === '/api/schedule/bili-reserve') {
      data = { items: [], fetchedAt: 0, intervalMinutes: 15, syncEnabled: false }
    }
    if (url.pathname === '/api/user-config/get') {
      const name = url.searchParams.get('name') ?? ''
      requestedConfigs.push(name)
      if (name === 'Template.Schedule.Magazine') {
        data = JSON.stringify({ heading: '现场周刊', accentColor: { r: 28, g: 88, b: 130, a: 1 } })
      }
    }
    return route.fulfill({ json: { code: 200, message: null, data }, headers })
  })
  await page.goto(`${hostUrl()}/manage/schedule?token=local-e2e-fixture`)
  await page.getByRole('button', { name: '导出海报', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '导出周程海报图' })
  const poster = dialog.locator('[data-schedule-template="magazine"]')
  await expect(poster.getByRole('heading', { name: '现场周刊' })).toBeVisible()
  await expect(poster).toHaveCSS('--schedule-accent', 'rgba(28, 88, 130, 1)')
  await expect(poster.getByText('周一首播')).toBeVisible()
  expect(requestedConfigs).toContain('Template.Schedule.Magazine')
  await dialog.getByRole('button', { name: '下一周' }).click()
  await expect(poster.getByText('下周歌回')).toBeVisible()
  const downloadReady = page.waitForEvent('download')
  await dialog.getByRole('button', { name: '保存图片' }).click()
  const download = await downloadReady
  expect(download.suggestedFilename()).toBe('直播日程_2026-50_schedule-fixture.png')
  const image = await readFile((await download.path())!)
  expect(image.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect(image.readUInt32BE(16)).toBeGreaterThan(700)
})
