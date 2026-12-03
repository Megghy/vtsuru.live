import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)

test('desktop danmaku overlay uses legacy text settings and reacts to display controls', async ({
  page,
  context,
}, info) => {
  await context.grantPermissions(['notifications'])
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:setting:danmaku-window',
      JSON.stringify({
        displayStyle: 'text',
        opacity: 0.8,
        fontSize: 20,
        showAvatar: false,
        showUsername: true,
        showFansMedal: false,
        showGuardIcon: false,
        textStyleNameSeparator: ' → ',
        filterTypes: ['Message', 'Gift', 'SC'],
        autoDisappearTime: 0,
        hideIncomeAmount: true,
        showLikeCount: false,
      }),
    )
  })
  await page.goto(`${baseUrl()}/client/danmaku-window-manage?demo=1`)
  await expect(page.getByText('采集中', { exact: true })).toBeVisible()
  await expect(page.getByText('极简无边框文字')).toBeVisible()
  const overlay = await context.newPage()
  await overlay.setViewportSize({ width: 380, height: 600 })
  await overlay.goto(`${baseUrl()}/client/danmaku-window`)
  const surface = overlay.getByRole('main')
  await expect(surface).toHaveCSS('opacity', '0.8')
  await expect(surface.getByLabel('点赞')).toHaveCount(0)
  await expect(surface.getByLabel('在线观众')).toBeVisible()
  await expect(surface.getByText('¥***', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: '发送测试弹幕' }).click()
  const cards = surface.locator('[data-danmaku-id]')
  await expect(cards.first()).toBeVisible()
  await expect(cards.first()).toHaveCSS('font-size', '20px')
  await expect(cards.first()).toContainText('→')
  await expect(cards.first().locator('[data-slot=avatar]')).toHaveCount(0)
  await page.getByRole('switch', { name: '显示用户名' }).click()
  await expect(cards.first()).not.toContainText('→')
  await page.getByRole('switch', { name: '显示头像' }).click()
  await expect(cards.first().locator('[data-slot=avatar]')).toBeVisible()
  await page.getByRole('switch', { name: '显示点赞数' }).click()
  await expect(surface.getByLabel('点赞')).toBeVisible()
  await overlay.screenshot({ path: info.outputPath('danmaku-overlay-text.png') })

  await page.getByRole('checkbox', { name: '弹幕', exact: true }).click()
  await expect(cards).toHaveCount(0)
  await expect(surface.getByText('等待弹幕事件流入')).toBeVisible()
  await page.getByRole('switch', { name: '显示状态栏' }).click()
  await expect(surface.getByLabel('在线观众')).toHaveCount(0)
})
