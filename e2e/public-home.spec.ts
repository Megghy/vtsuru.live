import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const getBaseUrl = serveBuiltHosts(test)

test('keeps channel feature descriptions within their buttons', async ({ page }, testInfo) => {
  await page.route('**/api/**', (route) => {
    const { pathname } = new URL(route.request().url())
    const data =
      pathname === '/api/user/info'
        ? { id: 42, name: 'sample' }
        : pathname === '/api/user-pages/get-user'
          ? JSON.stringify({ home: { mode: 'legacy' }, theme: { primaryColor: '#0d5067' } })
          : null
    return route.fulfill({ json: { code: 200, data } })
  })
  await page.setViewportSize({ width: 360, height: 860 })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto(`${getBaseUrl()}/@sample`)

  const card = page.locator('[data-slot=surface-card]').filter({ hasText: '频道功能入口' })
  const buttons = card.getByRole('button')
  await expect(buttons.first()).toBeVisible()
  await page.evaluate(() => document.fonts.ready)

  for (const { width, colorScheme } of [
    { width: 360, colorScheme: 'light' },
    { width: 1280, colorScheme: 'dark' },
  ] as const) {
    await page.setViewportSize({ width, height: 860 })
    await page.emulateMedia({ colorScheme })
    const bounds = await buttons.evaluateAll((items) =>
      items.map((button) => {
        const outer = button.getBoundingClientRect()
        const description = button.querySelector('.line-clamp-1')!.getBoundingClientRect()
        return { label: button.textContent, bottom: outer.bottom, textBottom: description.bottom }
      }),
    )
    for (const { label, bottom, textBottom } of bounds) {
      expect(textBottom, `${width}px: ${label}`).toBeLessThan(bottom)
    }
    expect(await page.locator('html').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    await card.screenshot({ path: testInfo.outputPath(`feature-entries-${width}.png`) })
  }

  await buttons.filter({ hasText: '曲目检索' }).click()
  await expect(page).toHaveURL(/\/@sample\/song-list$/)
})
