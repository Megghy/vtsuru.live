import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)

test('legacy gift window appearance and display rules apply to a separate window', async ({
  page,
  context,
}, info) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:setting:gift-window',
      JSON.stringify({
        opacity: 0.75,
        borderRadius: 17,
        fontSize: 19,
        backgroundColor: '#123456',
        sortBy: 'num',
        filterTypes: ['Gift', 'SC', 'Guard'],
        showAvatar: true,
        showPrice: false,
        showTime: true,
        showScrollbar: false,
        autoDisappearTime: 0,
      }),
    )
  })
  await page.goto(`${baseUrl()}/client/gift-window-manage?demo=1`)
  await expect(page.getByText('按礼物数量降序')).toBeVisible()
  await page.getByRole('button', { name: '发送测试礼物' }).click()
  const overlay = await context.newPage()
  await overlay.clock.install()
  await overlay.goto(`${baseUrl()}/client/gift-window`)
  const surface = overlay.getByRole('main')
  const smallGift = surface.getByText('小花花 ×5')
  await expect(smallGift).toBeVisible()
  await expect(surface).toHaveCSS('font-size', '19px')
  await expect(surface).toHaveCSS('opacity', '0.75')
  await expect(surface).toHaveCSS('border-radius', '17px')
  await expect(surface.locator('[data-slot=avatar]')).toHaveCount(2)
  await expect(surface.getByText('¥5', { exact: true })).toHaveCount(0)
  await expect(surface.getByText('刚刚').first()).toBeVisible()
  await expect(surface.locator('.no-scrollbar')).toBeVisible()
  await expect(smallGift.locator('../..')).toHaveCSS('background-color', 'rgb(18, 52, 86)')
  await page.getByRole('checkbox', { name: 'SC', exact: true }).click()
  await expect(surface.getByText(/SC ·/)).toHaveCount(0)

  await page.getByRole('tab', { name: '浮窗外观' }).click()
  await page.getByRole('switch', { name: '显示金额' }).click()
  await expect(surface.getByText('¥5', { exact: true })).toBeVisible()
  await page.getByRole('switch', { name: '显示滚动条' }).click()
  await expect(surface.locator('.no-scrollbar')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('gift-window-appearance.png') })
  await overlay.screenshot({ path: info.outputPath('gift-window-configured.png') })

  const expiry = page.getByRole('textbox', { name: '礼物保留时长（秒，0 为常驻）' })
  await expiry.fill('2')
  await expiry.press('Tab')
  await overlay.clock.fastForward(4000)
  await expect(surface.getByText('暂无本场打赏记录')).toBeVisible()
  await page.reload()
  await page.getByRole('tab', { name: '浮窗外观' }).click()
  await expect(page.getByRole('switch', { name: '显示金额' })).toBeChecked()
  await expect(expiry).toHaveValue('2')
})
