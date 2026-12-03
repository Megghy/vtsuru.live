import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)
const songs = Array.from({ length: 60 }, (_, id) => ({
  key: `gallery-${id}`,
  id,
  name: `曲目 ${String(id + 1).padStart(2, '0')}`,
  author: ['画廊歌手'],
  language: id === 0 ? ['中文'] : [],
  tags: id === 0 ? ['推荐'] : [],
  options: id === 0 ? { needJianzhang: true } : undefined,
}))

test.beforeEach(async ({ page }) => {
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
    if (pathname === '/api/user/info') data = { id: 42, name: 'cover-fixture' }
    if (pathname === '/api/song-list/get') data = songs
    if (pathname === '/api/live-request/get-active-and-settings') {
      data = {
        setting: { allowFromWeb: true, allowAnonymousFromWeb: true },
        songs: [{ id: 1, songName: songs[0]?.name, song: songs[0], status: 0 }],
      }
    }
    return route.fulfill({ json: { code: 200, data }, headers })
  })
})

test('gallery shows desktop cover actions on hover or focus and keeps them available on mobile', async ({
  page,
}) => {
  await page.goto(`${hostUrl()}/@cover-fixture/songs?songTemplate=gallery`)
  const gallery = page.getByRole('region', { name: '封面画廊' })
  const first = gallery.getByRole('article', { name: '曲目 01' })
  const actions = first.getByRole('group', { name: '曲目操作' })
  await expect(actions).toHaveCSS('opacity', '0')
  const cover = first.locator('.group\\/cover')
  await cover.hover()
  await expect(actions).toHaveCSS('opacity', '1')
  await page.mouse.move(0, 0)
  await expect(actions).toHaveCSS('opacity', '0')
  await actions.getByRole('button', { name: '收藏：曲目 01' }).focus()
  await expect(actions).toHaveCSS('opacity', '1')
  await expect(first.getByText('排队中')).toBeVisible()
  await expect(first.getByText('舰长', { exact: true })).toBeVisible()
  await expect(gallery.getByRole('article')).toHaveCount(24)
  await first.evaluate((item) => {
    const viewport = item.parentElement
    if (viewport) viewport.scrollTop = viewport.scrollHeight
  })
  await expect(gallery.getByRole('article', { name: '曲目 48' })).toBeAttached()
  await first.getByRole('button', { name: '推荐' }).click()
  await expect(gallery.getByRole('article')).toHaveCount(1)
  await first.getByRole('button', { name: '推荐' }).click()
  await expect(gallery.getByRole('article')).toHaveCount(24)

  await page.getByRole('heading', { name: '我的歌单' }).click()
  await page.mouse.move(0, 0)
  await page.setViewportSize({ width: 360, height: 760 })
  await expect(actions).toHaveCSS('opacity', '1')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})
