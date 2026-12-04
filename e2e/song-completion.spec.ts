import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

test('batch completion previews matches, continues after a failed lookup and preserves existing values', async ({
  page,
}, testInfo) => {
  const song = {
    key: 'completion-song',
    id: -1,
    from: 0,
    name: '待补全曲目',
    author: ['原有歌手'],
    url: 'https://example.test/existing.mp3',
    tags: ['原有标签'],
  }
  const failed = { ...song, key: 'failed-lookup', name: '查询失败曲目' }
  const unrelated = { ...song, key: 'unrelated', name: '没有匹配曲目' }
  const match = {
    id: 123,
    name: song.name,
    author: song.author,
    cover: 'https://example.test/cover.png',
    translateName: '示例译名',
    url: 'https://example.test/different.mp3',
  }
  const lookups: string[] = []
  const updates: unknown[] = []
  await page.route('http://127.0.0.1:29304/health', (route) => route.abort())
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname === '/api/song-list/search-netease-list') {
        const keyword = url.searchParams.get('keyword') ?? ''
        lookups.push(keyword)
        if (keyword.startsWith(failed.name)) {
          await route.fulfill({ json: { code: 400, message: '曲目检索失败', data: null } })
          return
        }
        await route.fulfill({
          json: {
            code: 200,
            message: null,
            data: [
              { ...match, id: 456, author: ['其他歌手'] },
              { ...match, id: 789, name: `${song.name}（混音版）` },
              match,
            ],
          },
        })
        return
      }
      let data: unknown = null
      if (url.pathname === '/api/account/self') data = { id: 42, name: '歌单验收主播' }
      if (url.pathname === '/api/song-list/get') data = [failed, unrelated, song]
      if (url.pathname === '/api/song-list/update-batch') {
        const entries = route.request().postDataJSON()
        updates.push(entries)
        data = entries.map((entry: { key: string; song: object }) => ({
          ...entry.song,
          key: entry.key,
        }))
      }
      await route.fulfill({ json: { code: 200, message: null, data } })
    },
  )

  await page.goto(`${hostUrl()}/manage/song-list?token=local-e2e-fixture`, {
    waitUntil: 'domcontentloaded',
  })
  await expect(page.getByRole('row').filter({ hasText: song.name })).toBeVisible()
  await page.getByRole('button', { name: '更多操作' }).click()
  await page.getByRole('menuitem', { name: '批量补全曲目信息' }).click()
  const dialog = page.getByRole('dialog', { name: '批量补全曲目信息' })
  await dialog.getByRole('checkbox', { name: '封面', exact: true }).uncheck()
  await dialog.getByRole('button', { name: '扫描网易云' }).click()
  await expect(dialog.getByRole('status')).toHaveText(
    '已扫描 3 / 3 首 · 可补全 1 首 · 查询失败 1 首',
  )
  await expect(dialog.getByText(`${song.name} · 原有歌手`)).toBeVisible()
  await expect(dialog.getByText('译名', { exact: true })).toHaveCount(2)
  expect(lookups).toEqual([
    `${failed.name} 原有歌手`,
    `${unrelated.name} 原有歌手`,
    `${song.name} 原有歌手`,
  ])
  expect(updates).toHaveLength(0)
  await testInfo.attach('batch-completion-preview', {
    body: await dialog.screenshot(),
    contentType: 'image/png',
  })

  const candidate = dialog.getByRole('checkbox', { name: `补全 ${song.name}` })
  await candidate.uncheck()
  await expect(dialog.getByRole('button', { name: '保存 0 首' })).toBeDisabled()
  await candidate.check()
  await dialog.getByRole('button', { name: '保存 1 首' }).click()
  await expect(dialog).toBeHidden()
  expect(updates).toMatchObject([
    [
      {
        key: song.key,
        song: {
          id: song.id,
          from: song.from,
          name: song.name,
          author: song.author,
          url: song.url,
          tags: song.tags,
          translateName: match.translateName,
          externalUrl: 'https://music.163.com/#/song?id=123',
        },
      },
    ],
  ])
  expect(JSON.stringify(updates)).not.toContain(match.cover)
  await expect(page.getByRole('row').filter({ hasText: song.name })).toContainText(
    match.translateName,
  )
})
