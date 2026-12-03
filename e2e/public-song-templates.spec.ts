import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)
const songs = Array.from({ length: 60 }, (_, id) => ({
  key: `gallery-${id}`,
  id,
  name: `曲目 ${String(id + 1).padStart(2, '0')}`,
  author: ['画廊歌手'],
  externalUrl: id === 0 ? 'https://example.org/track' : undefined,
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

test('card list separates cover details and filters and keeps its actions available on mobile', async ({
  page,
}) => {
  await page.goto(`${hostUrl()}/@cover-fixture/songs?songTemplate=card`)
  const list = page.getByRole('region', { name: '卡片列表' })
  const first = list.getByRole('article', { name: '曲目 01' })
  await expect(first.getByText('排队中')).toBeVisible()
  await expect(first.getByText('舰长', { exact: true })).toBeVisible()
  await expect(first.getByText('画廊歌手')).toBeVisible()
  await expect(first.getByRole('link', { name: '打开歌曲链接：曲目 01' })).toHaveAttribute(
    'href',
    'https://example.org/track',
  )
  await first.getByRole('button', { name: '中文' }).click()
  await expect(list.getByRole('article')).toHaveCount(1)
  await first.getByRole('button', { name: '中文' }).click()

  const second = list.getByRole('article', { name: '曲目 02' })
  await second.getByRole('button', { name: '曲目 02', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '确认在线点歌' })).toContainText('曲目 02')
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 360, height: 760 })
  await expect(second.getByRole('button', { name: '在线点歌' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})

test('compact list virtualizes numbered rows and keeps point requests within a phone viewport', async ({
  page,
}) => {
  await page.goto(`${hostUrl()}/@cover-fixture/songs?songTemplate=compact`)
  const list = page.getByRole('region', { name: '紧凑列表' })
  const first = list.getByRole('listitem').filter({ hasText: '曲目 01' })
  await expect(first).toContainText('排队中')
  await expect(first.getByRole('button', { name: '推荐' })).toBeVisible()
  await first.getByRole('button', { name: '推荐' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await first.getByRole('button', { name: '推荐' }).click()
  await expect.poll(() => list.getByRole('listitem').count()).toBeLessThan(30)
  await list.evaluate((element) => {
    element.scrollTop = element.scrollHeight
  })
  const last = list.getByRole('listitem').filter({ hasText: '曲目 60' })
  await expect(last).toHaveAttribute('aria-posinset', '60')
  await page.setViewportSize({ width: 360, height: 760 })
  await last.getByRole('button', { name: '在线点歌：曲目 60' }).click()
  await expect(page.getByRole('dialog', { name: '确认在线点歌' })).toContainText('曲目 60')
  await page.keyboard.press('Escape')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})
