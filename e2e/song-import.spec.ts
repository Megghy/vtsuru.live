import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

test('song CSV import previews the file and supports add and overwrite', async ({ page }) => {
  await page.route(/^https:\/\/(?:failover-)?api\.vtsuru\.suki\.club\//, (route) =>
    route.fulfill({ json: { code: 200, data: null } }),
  )
  await page.goto(`${hostUrl()}/manage`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await page.goto(`${hostUrl()}/manage/song-list`, { waitUntil: 'domcontentloaded' })

  async function openImport() {
    await page.getByRole('button', { name: '更多操作' }).click()
    await page.getByRole('menuitem', { name: '从 CSV 导入 / 回导更新' }).click()
  }

  const dialog = page.getByRole('dialog', { name: '从 CSV 导入 / 回导更新' })
  const fixture = {
    name: '歌单.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('歌名,歌手,语种\n稻香,CSV 更新歌手,中文\nCSV 导入曲目,示例歌手,日语'),
  }
  await openImport()
  await dialog.getByLabel('CSV 文件').setInputFiles(fixture)
  await expect(dialog.getByText('已解析 2 首')).toBeVisible()
  await dialog.getByRole('button', { name: '只新增' }).click()
  await expect(page.getByText('新增 1 首，更新 0 首，跳过 1 首')).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: 'CSV 导入曲目' })).toContainText('示例歌手')
  await expect(page.getByRole('row').filter({ hasText: '稻香' })).toContainText('周杰伦')

  await openImport()
  await dialog.getByLabel('CSV 文件').setInputFiles(fixture)
  await dialog.getByRole('button', { name: '新增并覆盖更新' }).click()
  await expect(page.getByText('新增 0 首，更新 2 首，跳过 0 首')).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: '稻香' })).toContainText('CSV 更新歌手')
  await expect(page.getByRole('row').filter({ hasText: 'CSV 导入曲目' })).toHaveCount(1)
})

test('imports selected Bilibili collection videos into the song list and skips duplicate titles', async ({
  page,
}) => {
  await page.route(/^https:\/\/(?:failover-)?api\.vtsuru\.suki\.club\//, (route) =>
    route.fulfill({ json: { code: 200, data: null } }),
  )
  await page.goto(`${hostUrl()}/manage`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await page.goto(`${hostUrl()}/manage/song-list`, { waitUntil: 'domcontentloaded' })
  const dialog = page.getByRole('dialog', { name: '从 B 站收藏夹 / 合集导入歌单' })
  const name = '【演示收藏夹】歌回翻唱精选双P合集'
  async function parseCollection() {
    await page.getByRole('button', { name: '更多操作' }).click()
    await page.getByRole('menuitem', { name: '从 B 站收藏夹 / 合集导入' }).click()
    await dialog.getByPlaceholder(/favlist/).fill('https://space.bilibili.com/123/favlist?fid=456')
    await dialog.getByRole('button', { name: '解析', exact: true }).click()
    await expect(dialog.getByText(name, { exact: true })).toBeVisible()
  }
  await parseCollection()
  await dialog.getByText('【演示收藏夹】直播高能片段合辑 Vol.1', { exact: true }).click()
  await dialog.getByRole('button', { name: '确认导入 (1)' }).click()
  const song = page.getByRole('row').filter({ hasText: name })
  await expect(song).toContainText('星夜电台')
  await expect(song).toContainText('翻唱')
  await expect(page.getByRole('row').filter({ hasText: '直播高能片段合辑' })).toHaveCount(0)
  await parseCollection()
  await dialog.getByRole('button', { name: '确认导入 (2)' }).click()
  await expect(page.getByRole('row').filter({ hasText: '直播高能片段合辑' })).toBeVisible()
  await expect(song).toHaveCount(1)
})
