import { expect, test, type Page } from '@playwright/test'

import { mockRealtimeGateway, serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)

const skins = [
  ['casio', 'border-4'],
  ['flip', 'items-center'],
  ['swiss', 'border-l-4'],
  ['tactical', 'relative'],
  ['pill', 'rounded-full'],
  ['minimal', 'flex-col'],
  ['cute', 'rounded-3xl'],
  ['vintage', 'items-center'],
  ['fresh', 'rounded-2xl'],
  ['pixel', 'border-4'],
  ['dotmatrix', 'rounded-lg'],
  ['calculator', 'rounded-xl'],
  ['nixie', 'items-center'],
] as const

test.use({ viewport: { width: 360, height: 240 }, timezoneId: 'UTC' })

async function openClock(page: Page, theme: string, extra: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(new Date('2026-12-04T14:35:49Z'))
  await mockRealtimeGateway(page, () => undefined)
  await page.route('**/api/obs-store/sync/get-state?*', (route) =>
    route.fulfill({
      json: {
        code: 200,
        data: {
          hash: theme,
          changed: true,
          data: JSON.stringify({
            theme,
            title: `Clock ${theme}`,
            accentColor: '#ff8800',
            is24Hour: false,
            showSeconds: false,
            ...extra,
          }),
        },
      },
    }),
  )
  await page.goto(`${baseUrl()}/obs-store/clock?id=42`, { waitUntil: 'domcontentloaded' })
  const surface = page.locator('[style*="--clock-accent"]').filter({ hasText: `Clock ${theme}` })
  await expect(surface).toBeVisible()
  return surface
}

for (const [theme, shape] of skins) {
  test(`${theme} renders a saved clock configuration in a narrow OBS source`, async ({
    page,
  }, info) => {
    const surface = await openClock(page, theme)
    await expect(surface).toHaveClass(new RegExp(`(?:^| )${shape}(?: |$)`))
    await expect(surface.locator('.tabular-nums')).toHaveText(/^02:35\s*PM$/)
    await expect(surface).not.toContainText('02:35:49')
    await expect(surface).toContainText('2026-12-04')
    await expect(surface).toContainText(/FRI|周五/)
    expect((await surface.boundingBox())!.width).toBeLessThanOrEqual(360)
    await page.screenshot({ path: info.outputPath(`${theme}.png`) })
  })
}

test('LED clock uses its accent when text color is not set', async ({ page }) => {
  const surface = await openClock(page, 'dotmatrix')
  await expect(surface.getByText('02', { exact: true })).toHaveCSS('color', 'rgb(255, 136, 0)')
})

test('LED clock honors a custom text color over its accent', async ({ page }) => {
  const surface = await openClock(page, 'dotmatrix', { textColor: '#40ffaa' })
  await expect(surface.getByText('02', { exact: true })).toHaveCSS('color', 'rgb(64, 255, 170)')
})
