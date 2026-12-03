import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

const songs = [
  {
    id: 1,
    key: 'alpha',
    name: 'Alpha',
    author: ['同一位歌手'],
    language: ['中文'],
    tags: ['抒情'],
    options: { needJianzhang: true, fanMedalMinLevel: 12 },
  },
  {
    id: 2,
    key: 'bravo',
    name: 'Bravo',
    author: ['另一位歌手'],
    language: ['日语'],
    tags: ['摇滚'],
    isDisabled: true,
  },
  {
    id: 3,
    key: 'charlie',
    name: 'Charlie',
    author: ['同一位歌手'],
    language: ['英语'],
    tags: [],
    isPinned: true,
  },
]

test('traditional song list sorts columns and filters by artist across viewports', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 920 })
  await page.route('**/api/**', (route) => {
    const { pathname } = new URL(route.request().url())
    const data: unknown =
      pathname === '/api/user/info'
        ? { id: 477, name: 'traditional-songs' }
        : pathname === '/api/song-list/get'
          ? songs
          : pathname === '/api/live-request/get-active-and-settings'
            ? {
                songs: [{ id: 9, songName: 'Alpha', song: songs[0], status: 1 }],
                setting: { allowFromWeb: true, allowAnonymousFromWeb: true },
              }
            : null
    return route.fulfill({ json: { code: 200, message: null, data } })
  })
  await page.goto(`${hostUrl()}/@traditional-songs/song-list?songTemplate=traditional`)
  const table = page.getByRole('table', { name: '歌曲列表' })
  const titleButtons = table.getByRole('button', { name: /^(Alpha|Bravo|Charlie)$/ })
  await expect(titleButtons).toHaveText(['Charlie', 'Alpha', 'Bravo'])
  await expect(table.getByText('演唱中')).toBeVisible()
  await expect(table.getByText('粉丝牌 Lv12')).toBeVisible()
  await expect(table.getByText('暂不接歌')).toBeVisible()
  const sortName = table.getByRole('button', { name: '按歌名排序' })
  await sortName.click()
  await expect(titleButtons).toHaveText(['Alpha', 'Bravo', 'Charlie'])
  await sortName.click()
  await expect(titleButtons).toHaveText(['Charlie', 'Bravo', 'Alpha'])
  await table.getByRole('button', { name: '同一位歌手' }).first().click()
  await expect(titleButtons).toHaveText(['Charlie', 'Alpha'])
  await page.getByRole('button', { name: '清除歌手筛选：同一位歌手' }).click()
  await expect(titleButtons).toHaveCount(3)
  await page.screenshot({ path: testInfo.outputPath('traditional-desktop.png') })

  await page.setViewportSize({ width: 360, height: 780 })
  await expect(sortName).toBeHidden()
  await page.getByRole('combobox', { name: '歌曲排序' }).click()
  await page.getByRole('option', { name: '默认排序' }).click()
  await expect(titleButtons).toHaveText(['Charlie', 'Alpha', 'Bravo'])
  await expect
    .poll(() => page.locator('html').evaluate((root) => root.scrollWidth <= root.clientWidth))
    .toBe(true)
  await page.screenshot({ path: testInfo.outputPath('traditional-mobile.png') })
})
