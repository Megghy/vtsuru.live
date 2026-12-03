import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)
const templates = [
  ['default', '', '直播日程'],
  ['pinky', 'Pinky', '周程样式 · Pinky'],
  ['magazine', 'Magazine', '周程样式 · Magazine'],
  ['kawaii', 'Kawaii', '周程样式 · Kawaii'],
  ['neon', 'NeonStage', '周程样式 · NeonStage'],
  ['liveposter', 'LivePoster', '周程样式 · LivePoster'],
  ['prismstage', 'PrismStage', '周程样式 · PrismStage'],
  ['kinari', 'Kinari', '周程样式 · Kinari'],
  ['retrodesktop', 'RetroDesktop', '周程样式 · RetroDesktop'],
  ['timegrid', 'TimeGrid', '周程样式 · TimeGrid'],
] as const
const week = {
  year: 2026,
  week: 49,
  days: [
    [{ title: '周一开场', tag: '歌回', time: '19:00', description: '周末见' }],
    [],
    [],
    [
      { title: '周四晚场', time: '20:30' },
      { title: '夜间加播', time: '22:15' },
    ],
    [],
    [{ title: '不定时直播' }],
    [],
  ],
}

for (const [template, suffix, heading] of templates) {
  test(`public schedule renders ${template} at desktop and mobile widths`, async ({
    page,
  }, info) => {
    await page.clock.setFixedTime(new Date('2026-12-02T04:00:00Z'))
    await page.route('**/api/**', (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const headers = {
        'access-control-allow-origin': request.headers().origin ?? '*',
        'access-control-allow-credentials': 'true',
        'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? '*',
      }
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      let data: unknown = null
      switch (url.pathname) {
        case '/api/user/info':
          data = {
            id: 42,
            name: 'schedule-fixture',
            extra: { templateTypes: { schedule: template } },
          }
          break
        case '/api/user-pages/get-user':
          data = JSON.stringify({ version: 2, siteTemplate: 'editorial-zine' })
          break
        case '/api/schedule/get':
          data = [week]
          break
        case '/api/user-config/get-user':
          expect(url.searchParams.get('name')).toBe(`Template.Schedule.${suffix}`)
          data = JSON.stringify(
            template === 'retrodesktop' ? { windowTitle: heading } : { heading },
          )
          break
      }
      return route.fulfill({ json: { code: 200, data }, headers })
    })

    await page.goto(`${hostUrl()}/@schedule-fixture/schedule`)
    const poster = page.locator(
      `[data-site-template="editorial-zine"] [data-schedule-template="${template}"]`,
    )
    await expect(poster.getByRole('heading', { name: heading, exact: true })).toBeVisible()
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })
      for (const title of ['周一开场', '周四晚场', '夜间加播', '不定时直播']) {
        await expect(
          poster.locator('article, ol, .schedule-timegrid').getByText(title, { exact: true }),
        ).toBeVisible()
      }
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width)
      await expect
        .poll(() => poster.evaluate((element) => element.scrollWidth - element.clientWidth))
        .toBeLessThanOrEqual(1)
      await poster.screenshot({
        path: info.outputPath(`${template}-${width}.png`),
        animations: 'disabled',
      })
    }
  })
}
