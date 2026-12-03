import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)

test('desktop gift history loads only finished streams and refreshes the selected ranking', async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'fixture-gift-history-token', refreshDate: Date.now() }),
    )
    sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1')
  })
  const requested: string[] = []
  let rejectRanking = false
  let latestLabel = '新场打赏观众'
  await page.route(/\/api\//, async (route) => {
    const url = new URL(route.request().url())
    let data: unknown = null
    if (url.pathname === '/api/account/self') data = { id: 42, name: '验收主播' }
    if (url.pathname === '/api/live/get-all') {
      requested.push('sessions')
      data = [
        {
          liveId: 'older',
          isFinish: true,
          title: '较早的直播',
          startAt: Date.UTC(2026, 10, 30, 10),
        },
        {
          liveId: 'active',
          isFinish: false,
          title: '进行中的直播',
          startAt: Date.UTC(2026, 11, 3, 10),
        },
        {
          liveId: 'latest',
          isFinish: true,
          title: '最近结束的直播',
          startAt: Date.UTC(2026, 11, 2, 10),
        },
      ]
    }
    if (url.pathname === '/api/live/ranking') {
      const id = url.searchParams.get('liveId')
      requested.push(`${id}:${url.searchParams.get('limit')}`)
      if (rejectRanking) {
        await route.fulfill({ json: { code: 500, message: '榜单暂不可用' } })
        return
      }
      data = id === 'latest' ? [{ ouId: 'listener', uName: latestLabel, totalPaid: 52.5 }] : []
    }
    await route.fulfill({ json: { code: 200, data } })
  })

  await page.goto(`${baseUrl()}/client/gift-window-manage`)
  await expect(page.getByRole('heading', { name: '本场感谢名单汇总' })).toBeVisible()
  expect(requested).toEqual([])
  await page.getByRole('tab', { name: '往期榜单' }).click()
  const panel = page.getByRole('tabpanel', { name: '往期榜单' })
  const sessions = panel.getByRole('combobox', { name: '直播场次' })
  await expect(panel.getByRole('cell', { name: '新场打赏观众' })).toBeVisible()
  await expect(panel.getByRole('cell', { name: /52\.50/ })).toBeVisible()
  await expect(sessions).toContainText('最近结束的直播')
  await page.screenshot({ path: info.outputPath('desktop-gift-history.png') })
  expect(requested).toEqual(['sessions', 'latest:100'])

  await sessions.click()
  await expect(page.getByRole('option', { name: /进行中的直播/ })).toHaveCount(0)
  await page.getByRole('option', { name: /较早的直播/ }).click()
  await expect(panel.getByText('该场次暂无打赏记录')).toBeVisible()
  expect(requested.at(-1)).toBe('older:100')

  await sessions.click()
  await page.getByRole('option', { name: /最近结束的直播/ }).click()
  rejectRanking = true
  await panel.getByRole('button', { name: '刷新场次' }).click()
  await expect(panel.getByText('榜单暂不可用')).toBeVisible()
  await expect(panel.getByText('新场打赏观众')).toHaveCount(0)

  rejectRanking = false
  latestLabel = '刷新后的观众'
  await panel.getByRole('button', { name: '刷新场次' }).click()
  await expect(panel.getByRole('cell', { name: latestLabel })).toBeVisible()
  await expect(sessions).toContainText('最近结束的直播')
})
