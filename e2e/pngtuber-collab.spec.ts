import { expect, test } from '@playwright/test'

import { mockRealtimeGateway, serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

test('collab diagnostics simulates members and previews layout without replacing the room', async ({
  page,
}) => {
  const topic = 'pngtuber:room:TESTROOM'
  await mockRealtimeGateway(page, (method, args) => {
    if (method === 'Subscribe' && args[0] === topic) {
      return [topic, 'room_snapshot', { members: [{ userId: 562, name: '真实房间成员' }] }]
    }
    return undefined
  })
  const room = `${hostUrl()}/obs-store/pngtuber?room=testroom`
  await page.goto(`${room}&debug=1`)
  await expect(page.getByText('真实房间成员', { exact: true })).toBeVisible()
  await expect(page.getByText('组队画面调试 · 1 人')).toBeVisible()

  await page.getByRole('button', { name: '开启 3 人模拟' }).click()
  await expect(page.getByText('真实房间成员', { exact: true })).toHaveCount(0)
  const stage = page.locator('[data-pngtuber-collab]')
  const activeMember = stage.locator('[data-speaking=true]')
  await expect(activeMember).toContainText('星川奈奈')
  await page.getByRole('button', { name: '轮流发言' }).click()
  await expect(activeMember).toContainText('雾岛晴空')
  await page.getByRole('button', { name: '添加队友' }).click()
  await expect(page.getByText('组队画面调试 · 4 人')).toBeVisible()
  await expect(stage.getByText('队友 4')).toBeVisible()

  await page.getByRole('slider', { name: '间距' }).press('ArrowRight')
  await expect(stage).toHaveCSS('gap', '36px')
  await page.getByRole('slider', { name: '大小' }).press('ArrowRight')
  await expect(stage.locator('[data-speaking=false]').first()).toHaveCSS(
    'transform',
    'matrix(1.05, 0, 0, 1.05, 0, 0)',
  )
  await page.getByRole('button', { name: '退出模拟' }).click()
  await expect(page.getByText('真实房间成员', { exact: true })).toBeVisible()
  await expect(page.getByText('组队画面调试 · 1 人')).toBeVisible()
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await expect(page.getByRole('slider', { name: '间距' })).toHaveCount(0)

  await page.goto(room)
  await expect(page.getByText('真实房间成员', { exact: true })).toBeVisible()
  await expect(stage).toHaveCSS('gap', '32px')
  await expect(page.getByRole('button', { name: '开启 3 人模拟' })).toHaveCount(0)
})

test('collab mock mode can be opened without a room code', async ({ page }) => {
  await page.goto(`${hostUrl()}/obs-store/pngtuber-collab?mock=1`)
  await expect(page.getByText('组队画面调试 · 3 人')).toBeVisible()
  await page.getByRole('button', { name: '退出模拟' }).click()
  await expect(page.getByText('组队画面调试 · 0 人')).toBeVisible()
  await expect(page.getByText(/请在 URL 附加/)).toBeVisible()
})
