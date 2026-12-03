import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)
const songs = Array.from({ length: 60 }, (_, id) => ({
  key: `gallery-${id}`,
  id,
  requestCount: id,
  name: `曲目 ${String(id + 1).padStart(2, '0')}`,
  author: [id === 1 ? '另一歌手' : '画廊歌手'],
  description: id === 1 ? '慢板版' : undefined,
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

test('sidebar cards keep desktop filters beside the catalog and collapse them on phones', async ({
  page,
}) => {
  await page.goto(`${hostUrl()}/@cover-fixture/songs?songTemplate=simple`)
  const filters = page.getByRole('region', { name: '歌单筛选' })
  const list = page.getByRole('region', { name: '侧栏卡片' })
  await expect(filters.getByRole('group', { name: '风格' })).toBeVisible()
  const filterBox = await filters.boundingBox()
  const catalogBox = await list.boundingBox()
  expect(filterBox && catalogBox && filterBox.x + filterBox.width < catalogBox.x).toBe(true)
  await expect(page.getByRole('region', { name: '当前点歌队列' })).toContainText('曲目 01')
  const second = list.getByRole('article', { name: '曲目 02' })
  await second.getByRole('button', { name: '另一歌手' }).click()
  await expect(list.getByRole('article')).toHaveCount(1)
  await expect(second.getByRole('button', { name: '另一歌手' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: '清除歌手筛选：另一歌手' }).click()
  await expect(list.getByRole('article', { name: '曲目 01' })).toBeVisible()
  await page.setViewportSize({ width: 360, height: 760 })
  await expect(filters.getByRole('group', { name: '风格' })).toBeHidden()
  await expect(filters.getByRole('textbox', { name: '搜索歌单' })).toBeVisible()
  await filters.getByRole('button', { name: '展开筛选' }).click()
  await filters.getByRole('group', { name: '风格' }).getByRole('button', { name: '推荐' }).click()
  await expect(list.getByRole('article')).toHaveCount(1)
  await filters.getByRole('button', { name: '收起筛选' }).click()
  await expect(filters.getByRole('group', { name: '风格' })).toBeHidden()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})

test('catalog sorting controls share the same hot-song ranking across templates', async ({
  page,
}) => {
  await page.goto(`${hostUrl()}/@cover-fixture/songs?songTemplate=gallery`)
  const catalog = page.getByRole('region', { name: '封面画廊' })
  await expect(catalog.getByRole('article').first()).toHaveAccessibleName('曲目 01')
  await page.getByRole('combobox', { name: '歌曲排序' }).click()
  await page.getByRole('option', { name: '按热度' }).click()
  await expect(catalog.getByRole('article').first()).toHaveAccessibleName('曲目 60')
  await page.getByRole('button', { name: '改为升序' }).click()
  await expect(catalog.getByRole('article').first()).toHaveAccessibleName('曲目 01')
})

test('legacy filter links reopen the same catalog and sharing preserves active filters', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const templateUrl = `${hostUrl()}/@cover-fixture/songs?songTemplate=gallery`
  await page.goto(`${templateUrl}&req=1&opt=unset&sort=popular&dir=desc&ref=campaign`)
  const catalog = page.getByRole('region', { name: '封面画廊' })
  const filters = page.getByRole('region', { name: '歌单筛选' })
  const requestable = filters.getByRole('button', { name: '我当前可点' })
  await expect(requestable).toHaveAttribute('aria-pressed', 'true')
  await expect(catalog.getByRole('article').first()).toHaveAccessibleName('曲目 60')
  await filters.getByRole('combobox', { name: '点歌条件' }).click()
  await page.getByRole('option', { name: '全部条件', exact: true }).click()
  const search = filters.getByRole('textbox', { name: '搜索歌单' })
  await search.pressSequentially('曲目 01')
  await expect(search).toHaveValue('曲目 01')
  await expect(page).toHaveURL(
    (url) => url.searchParams.get('q') === '曲目 01' && url.searchParams.get('ref') === 'campaign',
  )
  await expect(page.getByText('没有匹配的曲目')).toBeVisible()
  await requestable.click()
  await expect(catalog.getByRole('article')).toHaveCount(1)
  await filters.getByRole('button', { name: '分享歌单' }).click()
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('songTemplate=gallery')
  const shared = new URL(await page.evaluate(() => navigator.clipboard.readText()))
  expect(shared.searchParams.get('q')).toBe('曲目 01')
  expect(shared.searchParams.get('songTemplate')).toBe('gallery')
  expect(shared.searchParams.get('sort')).toBe('popular')
  await page.goto(shared.href)
  await expect(search).toHaveValue('曲目 01')
  await expect(catalog.getByRole('article')).toHaveCount(1)
  await expect(catalog.getByRole('article').first()).toHaveAccessibleName('曲目 01')
  await search.fill('lygs')
  await expect(catalog.getByRole('article')).toHaveCount(1)
  await expect(catalog.getByRole('article').first()).toHaveAccessibleName('曲目 02')
  await search.fill('慢板版')
  await expect(catalog.getByRole('article').first()).toHaveAccessibleName('曲目 02')
})

test('traditional rows and standard cards append additional pages for large catalogs', async ({
  page,
}) => {
  const url = `${hostUrl()}/@cover-fixture/songs?songTemplate=`
  await page.goto(`${url}traditional`)
  const table = page.getByRole('table', { name: '歌曲列表' })
  await expect(table.getByRole('button', { name: '曲目 48', exact: true })).toBeAttached()
  await expect(table.getByRole('button', { name: '曲目 49', exact: true })).toHaveCount(0)
  await table.evaluate((element) => {
    const viewport = element.parentElement
    if (viewport) viewport.scrollTop = viewport.scrollHeight
  })
  await expect(table.getByRole('button', { name: '曲目 60', exact: true })).toBeAttached()

  await page.goto(`${url}standard`)
  const favorites = page.getByRole('button', { name: /^收藏：曲目 / })
  await expect(favorites).toHaveCount(24)
  await favorites.first().evaluate((button) => {
    const viewport = button.closest('[data-slot=surface-card]')?.parentElement
    if (viewport) viewport.scrollTop = viewport.scrollHeight
  })
  await expect(favorites).toHaveCount(48)
})
