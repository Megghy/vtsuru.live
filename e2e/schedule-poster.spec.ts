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

test('studio previews template changes and keeps per-template appearance on the public page', async ({
  page,
}) => {
  const configs = new Map<string, Record<string, unknown>>([
    ['Template.Schedule.Magazine', { heading: '保存的刊头', legacyField: '保留旧配置' }],
    ['Template.Schedule.Kawaii', { heading: '保存的手帐' }],
  ])
  const updates: unknown[] = []
  let currentTemplate = 'magazine'
  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB8cAAAAASUVORK5CYII=',
    'base64',
  )
  await page.route('**/test-sticker.png', (route) =>
    route.fulfill({ body: tinyPng, contentType: 'image/png' }),
  )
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
    let code = 200
    switch (url.pathname) {
      case '/api/account/self':
        data = { id: 42, name: 'schedule-fixture', settings: { scheduleTemplate: currentTemplate } }
        break
      case '/api/user/info':
        data = {
          id: 42,
          name: 'schedule-fixture',
          extra: { templateTypes: { schedule: currentTemplate } },
        }
        break
      case '/api/user-pages/get-user':
        data = JSON.stringify({ version: 2, siteTemplate: 'editorial-zine' })
        break
      case '/api/schedule/get':
        data = fixtures
        break
      case '/api/schedule/bili-reserve':
        data = { items: [], fetchedAt: 0, intervalMinutes: 15, syncEnabled: false }
        break
      case '/api/user-config/get':
      case '/api/user-config/get-user': {
        const config = configs.get(url.searchParams.get('name') ?? '')
        if (config) data = JSON.stringify(config)
        else code = 404
        break
      }
      case '/api/files/upload':
        expect(request.postData()).toContain('configs')
        data = [
          {
            id: 7,
            path: `${hostUrl()}/test-sticker.png`,
            name: '贴纸.png',
            size: tinyPng.length,
            store: 'configs',
          },
        ]
        break
      case '/api/user-config/set': {
        const write = request.postDataJSON()
        expect(write.public).toBe(true)
        configs.set(write.name, JSON.parse(write.json))
        break
      }
      case '/api/account/settings/templates': {
        const write = request.postDataJSON()
        updates.push(write)
        currentTemplate = write.scheduleTemplate
        break
      }
    }
    return route.fulfill({ json: { code, message: null, data }, headers })
  })
  await page.goto(`${hostUrl()}/manage/schedule?token=local-e2e-fixture`)
  await page.getByRole('button', { name: '展示模板', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '公开日程展示模板' })
  const preview = editor.getByRole('region', { name: '日程预览' })
  const chooser = editor.getByRole('combobox', { name: '展示模板' })
  await expect(preview.getByRole('heading', { name: '保存的刊头' })).toBeVisible()
  await editor.getByRole('textbox', { name: '刊头标题' }).fill('本周节目单')
  await expect(preview.getByRole('heading', { name: '本周节目单' })).toBeVisible()
  expect(configs.get('Template.Schedule.Magazine')?.heading).toBe('保存的刊头')
  await editor.getByRole('button', { name: '保存外观' }).click()
  await expect(page.getByText('日程外观已保存')).toBeVisible()
  expect(configs.get('Template.Schedule.Magazine')).toEqual({
    heading: '本周节目单',
    legacyField: '保留旧配置',
  })
  await chooser.click()
  await page.getByRole('option', { name: '梦色直播手帐' }).click()
  await expect(preview.getByRole('heading', { name: '保存的手帐' })).toBeVisible()
  await editor.getByRole('textbox', { name: '手帐标题' }).fill('周末放送记录')
  await editor
    .getByLabel('自由装饰文件')
    .setInputFiles({ name: '贴纸.png', mimeType: 'image/png', buffer: tinyPng })
  const sticker = preview.locator('.schedule-poster-decoration')
  await expect(sticker).toBeVisible()
  await expect(sticker).toHaveCSS('opacity', '1')
  const width = editor.getByRole('textbox', { name: '宽度 (%)', exact: true })
  await width.fill('35')
  await width.press('Tab')
  await editor.getByRole('button', { name: '保存外观' }).click()
  await expect
    .poll(() => configs.get('Template.Schedule.Kawaii'))
    .toMatchObject({ heading: '周末放送记录', decorativeFile: [{ id: 7, width: 35 }] })
  await editor.getByRole('button', { name: '应用模板' }).click()
  await expect(page.getByText('日程展示模板已应用')).toBeVisible()
  expect(updates).toEqual([
    {
      songListTemplate: null,
      updateSongListTemplate: false,
      scheduleTemplate: 'kawaii',
      updateScheduleTemplate: true,
    },
  ])
  await expect(editor.getByRole('link', { name: '打开公开页' })).toHaveAttribute(
    'href',
    /schedule\?scheduleTemplate=kawaii$/,
  )
  await page.goto(`${hostUrl()}/@schedule-fixture/schedule`)
  const publicPoster = page.locator(
    '[data-site-template="editorial-zine"] [data-schedule-template="kawaii"]',
  )
  await expect(publicPoster.getByRole('heading', { name: '周末放送记录' })).toBeVisible()
  await expect(publicPoster.locator('.schedule-poster-decoration')).toBeVisible()
  await page.goto(`${hostUrl()}/@schedule-fixture/schedule?scheduleTemplate=magazine`)
  await expect(
    page
      .locator('[data-site-template="editorial-zine"] [data-schedule-template="magazine"]')
      .getByRole('heading', { name: '本周节目单' }),
  ).toBeVisible()
})
