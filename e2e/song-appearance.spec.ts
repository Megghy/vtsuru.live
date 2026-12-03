import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)
const configName = 'Template.SongList.Traditional'

test('song template changes preview live and the public song list reads the saved appearance', async ({
  page,
}, testInfo) => {
  let selectedTemplate = 'traditional'
  let appearance = { title: '已保存的歌单', fixedHeight: true }
  const writes: unknown[] = []
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const headers = {
      'access-control-allow-origin': request.headers().origin ?? '*',
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': '*',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    let data: unknown = null
    switch (url.pathname) {
      case '/api/account/self':
        data = {
          id: 42,
          name: 'song-template-fixture',
          settings: { songListTemplate: selectedTemplate },
        }
        break
      case '/api/user/info':
        data = {
          id: 42,
          name: 'song-template-fixture',
          extra: { templateTypes: { songlist: selectedTemplate } },
        }
        break
      case '/api/user-config/get-user':
      case '/api/user-config/get':
        if (url.searchParams.get('name') === configName) data = JSON.stringify(appearance)
        break
      case '/api/user-pages/get-user':
        data = JSON.stringify({ version: 2, siteTemplate: 'editorial-zine' })
        break
      case '/api/user-config/set': {
        const body = request.postDataJSON()
        writes.push(body)
        appearance = JSON.parse(body.json)
        break
      }
      case '/api/account/settings/templates': {
        const body = request.postDataJSON()
        writes.push(body)
        selectedTemplate = body.songListTemplate
        break
      }
      case '/api/song-list/get':
        data = [
          {
            key: 'template-song',
            id: 123,
            from: 0,
            name: '预览曲目',
            author: ['测试歌手'],
            tags: [],
          },
          {
            key: 'other-template-song',
            id: 124,
            from: 0,
            name: '另一首预览曲目',
            author: ['测试歌手'],
            tags: [],
          },
        ]
        break
    }
    return route.fulfill({ json: { code: 200, message: null, data }, headers })
  })
  await page.goto(`${hostUrl()}/manage/song-list?token=local-e2e-fixture`, {
    waitUntil: 'domcontentloaded',
  })
  await page.getByRole('button', { name: '展示模板', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '公开歌单展示模板' })
  const preview = editor.getByRole('region', { name: '歌单预览' })
  await expect(preview.getByRole('heading', { name: '已保存的歌单' })).toBeVisible()
  await editor.getByRole('textbox', { name: '标题', exact: true }).fill('现场演唱曲库')
  await editor.getByRole('textbox', { name: '简介', exact: true }).fill('歌回点唱曲目')
  await editor.getByRole('textbox', { name: '链接名称' }).fill('演出档案')
  await editor.getByRole('textbox', { name: '链接地址' }).fill('https://example.test/events')
  await editor.getByRole('button', { name: '添加链接' }).click()
  await editor.getByRole('switch', { name: '固定歌曲列表高度' }).click()
  await expect(preview.getByRole('heading', { name: '现场演唱曲库' })).toBeVisible()
  await expect(preview.getByRole('link', { name: '演出档案' })).toBeVisible()
  expect(writes).toHaveLength(0)
  await editor.getByRole('button', { name: '保存外观' }).click()
  await expect(page.getByText('歌单外观已保存')).toBeVisible()
  expect(writes[0]).toMatchObject({ name: configName, public: true })
  expect(appearance).toMatchObject({
    title: '现场演唱曲库',
    description: '歌回点唱曲目',
    fixedHeight: false,
    links: [{ name: '演出档案', url: 'https://example.test/events' }],
  })

  await editor.getByRole('combobox', { name: '展示模板' }).click()
  await page.getByRole('option', { name: '封面画廊' }).click()
  await expect(preview.locator('[data-song-template="gallery"]')).toBeVisible()
  await editor.getByRole('combobox', { name: '展示模板' }).click()
  await page.getByRole('option', { name: '标准卡片' }).click()
  await expect(preview.locator('[data-song-template="standard"]')).toBeVisible()
  await expect(editor.getByRole('link', { name: '打开公开页' })).toHaveAttribute(
    'href',
    /\?songTemplate=standard$/,
  )
  await editor.getByRole('button', { name: '应用模板' }).click()
  await expect(page.getByText('歌单模板已应用')).toBeVisible()
  expect(writes[1]).toMatchObject({
    songListTemplate: 'standard',
    updateSongListTemplate: true,
    updateScheduleTemplate: false,
  })
  await testInfo.attach('song-template-editor', {
    body: await editor.screenshot(),
    contentType: 'image/png',
  })

  await page.goto(`${hostUrl()}/@song-template-fixture/songs`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: '现场演唱曲库' })).toBeVisible()
  const songs = page.locator('[data-song-template="standard"]')
  const firstTitle = songs.getByText('预览曲目', { exact: true })
  const secondTitle = songs.getByText('另一首预览曲目', { exact: true })
  await expect(firstTitle).toBeVisible()
  await expect(secondTitle).toBeVisible()
  expect((await firstTitle.boundingBox())?.y).toBeCloseTo((await secondTitle.boundingBox())!.y, 0)
  await expect(page.getByRole('link', { name: '演出档案' })).toHaveAttribute(
    'href',
    'https://example.test/events',
  )
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(firstTitle).toBeVisible()
  expect((await secondTitle.boundingBox())!.y).toBeGreaterThan((await firstTitle.boundingBox())!.y)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391)

  await page.goto(`${hostUrl()}/@song-template-fixture/songs?songTemplate=compact`, {
    waitUntil: 'domcontentloaded',
  })
  await expect(
    page.locator('[data-site-template="editorial-zine"] [data-song-template="compact"]'),
  ).toBeVisible()
})
