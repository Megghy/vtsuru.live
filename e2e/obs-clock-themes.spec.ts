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
    if (theme === 'dotmatrix') {
      await expect(surface.getByRole('img', { name: '02:35', exact: true })).toBeVisible()
      await expect(surface.getByText('PM', { exact: true })).toBeVisible()
    } else {
      await expect(surface.locator('.tabular-nums')).toHaveText(/^02:35\s*PM$/)
    }
    await expect(surface).not.toContainText('02:35:49')
    await expect(surface).toContainText('2026-12-04')
    await expect(surface).toContainText(/FRI|周五/)
    expect((await surface.boundingBox())!.width).toBeLessThanOrEqual(360)
    await page.screenshot({ path: info.outputPath(`${theme}.png`) })
  })
}

test('LED clock uses its accent when text color is not set', async ({ page }) => {
  const surface = await openClock(page, 'dotmatrix')
  await expect(surface.locator('[data-lit]')).toHaveCSS('fill', 'rgb(255, 136, 0)')
})

test('LED clock honors a custom text color over its accent', async ({ page }) => {
  const surface = await openClock(page, 'dotmatrix', { textColor: '#40ffaa' })
  await expect(surface.locator('[data-lit]')).toHaveCSS('fill', 'rgb(64, 255, 170)')
})

test('LED clock shows round lit and unlit cells and updates their geometry as time advances', async ({
  page,
}) => {
  const surface = await openClock(page, 'dotmatrix', { showSeconds: true, showMilliseconds: true })
  const face = surface.getByRole('img', { name: '02:35:49.00', exact: true })
  await expect(face).toBeVisible()
  const lit = surface.locator('[data-lit]')
  const unlit = surface.locator('[data-unlit]')
  await expect(lit).toHaveAttribute('d', /^M.*a2\.5/)
  await expect(unlit).toHaveAttribute('d', /^M.*a2\.5/)
  const path = await lit.getAttribute('d')
  const background = await unlit.getAttribute('d')
  expect(path).not.toBe(background)
  const bounds = (await face.boundingBox())!
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(360)
  await page.clock.setFixedTime(new Date('2026-12-04T14:35:50.250Z'))
  await expect(surface.getByRole('img', { name: '02:35:50.25', exact: true })).toBeVisible()
  await expect(lit).not.toHaveAttribute('d', path!)
  await expect(unlit).toHaveAttribute('d', background!)
})

test('LED countdown updates the digits and then shows the configured end message', async ({
  page,
}) => {
  const surface = await openClock(page, 'dotmatrix', {
    mode: 'countdown',
    countdownDuration: 4,
    timerRunning: true,
    timerStartTime: Date.parse('2026-12-04T14:35:49Z'),
    timerEndText: '直播开始',
  })
  await expect(surface.getByRole('img', { name: '00:04', exact: true })).toBeVisible()
  await page.clock.setFixedTime(new Date('2026-12-04T14:35:51Z'))
  await expect(surface.getByRole('img', { name: '00:02', exact: true })).toBeVisible()
  await page.clock.setFixedTime(new Date('2026-12-04T14:35:53Z'))
  await expect(surface.getByText('直播开始', { exact: true })).toBeVisible()
  await expect(surface.getByRole('img')).toHaveCount(0)
})

test('LED stopwatch shows elapsed hours', async ({ page }) => {
  const surface = await openClock(page, 'dotmatrix', { mode: 'stopwatch', timerElapsed: 3_661_000 })
  await expect(surface.getByRole('img', { name: '01:01:01', exact: true })).toBeVisible()
})

test('LED countdown renders Latin end text in the matrix', async ({ page }) => {
  const surface = await openClock(page, 'dotmatrix', {
    mode: 'countdown',
    countdownDuration: 4,
    timerElapsed: 4000,
    timerEndText: 'LIVE NOW',
  })
  const face = surface.getByRole('img', { name: 'LIVE NOW', exact: true })
  await expect(face).toBeVisible()
  await expect(face.locator('[data-lit]')).toHaveAttribute('d', /^M/)
})
