import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)

test('desktop fans loads the next Bilibili page and filters by identity and relationship', async ({
  page,
  context,
}, info) => {
  await context.grantPermissions(['notifications'])
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'fixture-desktop-fans', refreshDate: Date.now() }),
    )
    sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1')
    localStorage.setItem(
      'user.bilibili.accounts_pool',
      JSON.stringify([
        {
          id: 'fixture-bili',
          mid: 42,
          name: '验收主号',
          face: '',
          isValid: true,
          addedAt: Date.now(),
          cookie: 'DedeUserID=42; SESSDATA=fixture; bili_jct=fixture-csrf',
        },
      ]),
    )
  })
  await page.route(/\/api\//, async (route) => {
    const url = new URL(route.request().url())
    const data =
      url.pathname === '/api/account/self' ? { id: 42, name: '验收主播', biliId: 70 } : null
    await route.fulfill({ json: { code: 200, data } })
  })
  const fetched: string[] = []
  const now = Math.floor(Date.now() / 1000)
  await page.route('https://api.bilibili.com/**', async (route) => {
    const url = new URL(route.request().url())
    let data: unknown = null
    if (url.pathname === '/x/web-interface/nav') {
      data = {
        wbi_img: {
          img_url: `https://i0.hdslb.com/${'a'.repeat(32)}.png`,
          sub_url: `https://i0.hdslb.com/${'b'.repeat(32)}.png`,
        },
      }
    }
    if (url.pathname === '/x/relation/followers') {
      const pageNumber = url.searchParams.get('pn')
      fetched.push(`${url.searchParams.get('vmid')}:${pageNumber}:${url.searchParams.get('ps')}`)
      const list =
        pageNumber === '1'
          ? Array.from({ length: 50 }, (_, index) => ({
              mid: index + 1000,
              uname: index === 0 ? '第一页互关粉丝' : `粉丝 ${index}`,
              face: '',
              sign: '',
              attribute: index === 0 ? 6 : 2,
              mtime: now - index,
            }))
          : [
              {
                mid: 2001,
                uname: '第二页待回关观众',
                face: '',
                sign: '',
                attribute: 0,
                mtime: now - 50,
              },
            ]
      data = { total: 51, list }
    }
    await route.fulfill({
      json: { code: 0, data },
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  })

  await page.goto(`${baseUrl()}/client/fans-viewer`)
  await page.getByRole('tab', { name: '粉丝列表 (51)' }).click()
  const panel = page.getByRole('tabpanel', { name: '粉丝列表 (51)' })
  await expect(panel.getByText('第一页互关粉丝')).toBeVisible()
  await expect(panel.getByText('第二页待回关观众')).toHaveCount(0)
  await panel.getByRole('button', { name: '加载更多' }).click()
  await expect(panel.getByText('第二页待回关观众')).toBeVisible()
  expect(fetched).toEqual(['70:1:50', '70:2:50'])
  await expect(panel.getByRole('button', { name: '加载更多' })).toHaveCount(0)

  const search = panel.getByRole('textbox', { name: '搜索粉丝' })
  await search.fill('2001')
  await expect(panel.getByRole('listitem')).toHaveCount(1)
  await expect(panel.getByRole('listitem')).toContainText('第二页待回关观众')
  await search.clear()
  const relation = panel.getByRole('combobox', { name: '关注关系' })
  await relation.click()
  await page.getByRole('option', { name: '互相关注' }).click()
  await expect(panel.getByRole('listitem')).toHaveCount(1)
  await expect(panel.getByText('第一页互关粉丝')).toBeVisible()
  await relation.click()
  await page.getByRole('option', { name: '仅看未回关' }).click()
  await expect(panel.getByRole('listitem')).toHaveCount(1)
  await expect(panel.getByText('第二页待回关观众')).toBeVisible()
  await page.screenshot({ path: info.outputPath('desktop-followers-filter.png') })
})
