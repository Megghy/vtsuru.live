import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'
import { silentWave } from './fixtures/media'

const hostUrl = serveBuiltHosts(test)

test('immersive song list keeps a selected stage and virtualizes the library', async ({ page }) => {
  const origin = hostUrl()
  const songs = Array.from({ length: 300 }, (_, id) => ({
    key: `song-${id}`,
    id,
    name: `测试曲目 ${String(id + 1).padStart(3, '0')}`,
    author: ['测试歌手'],
    tags: id === 1 ? ['独家'] : [],
    cover: id === 1 ? `${origin}/song-art.svg` : undefined,
    url: id === 1 ? `${origin}/song-preview.wav` : undefined,
    externalUrl: id === 1 ? 'https://example.org/song' : undefined,
  }))
  await page.route('**/song-art.svg', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#426eba"/></svg>',
    }),
  )
  await page.route('**/song-preview.wav', (route) =>
    route.fulfill({
      contentType: 'audio/wav',
      body: silentWave(8),
    }),
  )
  await page.route('**/api/**', (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    const headers = {
      'access-control-allow-origin': request.headers().origin ?? '*',
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': '*',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    let data: unknown = null
    if (pathname === '/api/user/info') data = { id: 42, name: 'immersive-fixture' }
    if (pathname === '/api/song-list/get') data = songs
    if (pathname === '/api/live-request/get-active-and-settings') {
      data = {
        setting: { allowFromWeb: true, allowAnonymousFromWeb: true },
        songs: [{ id: 1, songName: songs[1]?.name, song: songs[1], status: 1 }],
      }
    }
    return route.fulfill({ json: { code: 200, data }, headers })
  })

  await page.goto(`${origin}/@immersive-fixture/songs?songTemplate=immersive`)
  const stage = page.getByRole('region', { name: '所选歌曲' })
  const library = page.getByRole('region', { name: '曲库' })
  await expect(stage.getByRole('heading')).toHaveText('测试曲目 001')
  await expect.poll(() => library.getByRole('listitem').count()).toBeLessThan(40)
  await library.getByRole('button', { name: /测试曲目 002/ }).click()
  await expect(stage.getByRole('heading')).toHaveText('测试曲目 002')
  await expect(stage.getByText('演唱中')).toBeVisible()
  await expect(stage.getByRole('link', { name: '打开歌曲链接' })).toHaveAttribute(
    'href',
    'https://example.org/song',
  )
  await stage.getByRole('button', { name: '查看大图：测试曲目 002封面' }).click()
  const image = page.getByRole('dialog', { name: '测试曲目 002封面' })
  await expect(image.getByRole('img')).toBeVisible()
  await image.getByRole('button', { name: '关闭预览' }).click()
  await stage.getByRole('button', { name: '在线点歌' }).click()
  const request = page.getByRole('dialog', { name: '确认在线点歌' })
  await expect(request).toContainText('测试曲目 002')
  await page.keyboard.press('Escape')
  await expect(request).toBeHidden()
  await stage.getByRole('button', { name: '试听：测试曲目 002' }).click()
  await expect(page.getByRole('region', { name: '歌单试听播放器' })).toBeVisible()
  await expect
    .poll(() => page.locator('audio').evaluate((audio) => (audio as HTMLAudioElement).currentTime))
    .toBeGreaterThan(0)

  await stage.getByRole('button', { name: '独家' }).click()
  await expect(library.getByRole('listitem')).toHaveCount(1)
  await stage.getByRole('button', { name: '独家' }).click()
  const search = page.getByRole('textbox', { name: '搜索歌单' })
  await search.fill('测试曲目 003')
  await expect(stage.getByRole('heading')).toHaveText('测试曲目 003')
  await search.clear()
  await expect(stage.getByRole('heading')).toHaveText('测试曲目 003')
  await library.evaluate((element) => {
    element.scrollTop = element.scrollHeight
  })
  await library.getByRole('button', { name: /测试曲目 300/ }).click()
  await expect(stage.getByRole('heading')).toHaveText('测试曲目 300')

  await page.setViewportSize({ width: 360, height: 760 })
  await expect
    .poll(async () => {
      const stageBox = await stage.boundingBox()
      const libraryBox = await library.boundingBox()
      return stageBox && libraryBox ? libraryBox.y > stageBox.y + stageBox.height : false
    })
    .toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})
