import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="red"/></svg>'
const asset = (id: string) => `https://api.vtsuru.suki.club/api/obs-store/pngtuber/assets/562/${id}`

test('keeps the previous composite visible until the next expression has decoded', async ({
  page,
}) => {
  const pending = Promise.withResolvers<void>()
  const requested = Promise.withResolvers<void>()
  await page.route('**/api/obs-store/pngtuber/assets/562/*', async (route) => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1)
    if (name === 'slow') {
      requested.resolve()
      await pending.promise
    }
    if (name === 'broken') {
      await route.fulfill({ status: 404 })
      return
    }
    await route.fulfill({ contentType: 'image/svg+xml', body: svg })
  })
  await page.addInitScript(
    (models) => {
      localStorage.setItem(
        'vtsuru:obs:pngtuber:layers',
        JSON.stringify({
          expressions: models,
          defaultExpressionId: 'initial',
          inputMode: 'controller',
          transitionMs: 180,
          blinkEnabled: false,
        }),
      )
    },
    [
      {
        id: 'initial',
        name: 'Initial',
        idleImage: asset('initial'),
        accessories: [{ id: 'hat', name: 'Hat', image: asset('hat'), front: true, rotation: 12 }],
      },
      { id: 'slow', name: 'Slow', idleImage: asset('slow'), playback: 'once' },
      { id: 'broken', name: 'Broken', idleImage: asset('broken') },
      { id: 'restart', name: 'Restart', idleImage: asset('restart'), playback: 'restart' },
    ],
  )
  await page.goto(`${hostUrl()}/obs-store/pngtuber?channel=layers&debug=1`, {
    waitUntil: 'domcontentloaded',
  })
  const select = (expressionId: string) =>
    page.evaluate((id) => {
      const channel = new BroadcastChannel('vtsuru:obs:pngtuber:layers')
      channel.postMessage({ type: 'action', action: { type: 'SET_EXPRESSION', expressionId: id } })
      channel.close()
    }, expressionId)
  const initial = page.getByRole('img', { name: 'Initial' })
  await expect(initial).toHaveCSS('opacity', '1')
  await expect(page.getByRole('img', { name: 'Hat' })).toHaveCSS('z-index', '3')
  await select('slow')
  await requested.promise
  try {
    await expect(initial).toHaveCSS('opacity', '1')
    await expect(page.getByRole('img', { name: 'Slow' })).toHaveCount(0)
  } finally {
    pending.resolve()
  }
  const slow = page.getByRole('img', { name: 'Slow' })
  await expect(slow).toHaveAttribute('src', /slow\?once=true&_play=/)
  await expect(slow).toHaveCSS('transition-duration', '0.18s')
  await expect(slow).toHaveCSS('opacity', '1')
  await select('broken')
  await expect(page.getByText('立绘素材加载失败', { exact: true })).toBeVisible()
  await expect(slow).toHaveCSS('opacity', '1')
  await select('restart')
  const restart = page.getByRole('img', { name: 'Restart' })
  await expect(restart).toHaveAttribute('src', /restart\?_play=/)
  const first = await restart.getAttribute('src')
  await select('initial')
  await expect(initial).toHaveCSS('opacity', '1')
  await select('restart')
  await expect(restart).toHaveAttribute('src', /restart\?_play=/)
  await expect(restart).not.toHaveAttribute('src', first!)
  await page.screenshot({
    path: test.info().outputPath('pngtuber-layer-composite.png'),
    omitBackground: true,
  })
})

test('blinking preserves the activation of an animated open-eye frame', async ({ page }) => {
  await page.route('**/api/obs-store/pngtuber/assets/562/*', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: svg }),
  )
  await page.clock.install()
  await page.addInitScript(
    ({ open, closed }) => {
      localStorage.setItem(
        'vtsuru:obs:pngtuber:blink',
        JSON.stringify({
          expressions: [
            {
              id: 'blink',
              name: 'Blink',
              idleImage: open,
              idleBlinkImage: closed,
              playback: 'restart',
            },
          ],
          inputMode: 'controller',
          blinkEnabled: true,
          blinkMin: 3000,
          blinkMax: 3000,
          blinkDuration: 800,
        }),
      )
    },
    { open: asset('open'), closed: asset('closed') },
  )
  await page.goto(`${hostUrl()}/obs-store/pngtuber?channel=blink`)
  const image = page.getByRole('img', { name: 'Blink' })
  await expect(image).toHaveAttribute('src', /open\?_play=/)
  const opened = await image.getAttribute('src')
  await page.clock.runFor(3100)
  await expect(image).toHaveAttribute('src', /closed\?_play=/)
  await page.clock.runFor(800)
  await expect(image).toHaveAttribute('src', opened!)
})

test('runs speaking animations saved under Vue and React names', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:obs:pngtuber:motion-test',
      JSON.stringify({
        inputMode: 'controller',
        expressions: ['jelly', 'squash', 'float', 'wave', 'tremble', 'nod'].map((name) => ({
          id: name,
          name,
          speakingAnimation: name,
        })),
        defaultExpressionId: 'jelly',
      }),
    )
  })
  await page.goto(`${hostUrl()}/obs-store/pngtuber?channel=motion-test&debug=1`)
  await expect(page.getByText(/表情 jelly/)).toBeVisible()
  const motion = page.locator('.pngtuber-motion-wrap')
  for (const [id, keyframes] of [
    ['jelly', 'jelly'],
    ['squash', 'jelly'],
    ['float', 'speaking-float'],
    ['wave', 'speaking-float'],
    ['tremble', 'tremble'],
    ['nod', 'nod'],
  ]) {
    await page.evaluate((expressionId) => {
      const channel = new BroadcastChannel('vtsuru:obs:pngtuber:motion-test')
      channel.postMessage({ type: 'action', action: { type: 'SET_EXPRESSION', expressionId } })
      channel.postMessage({
        type: 'action',
        action: { type: 'AUDIO_FRAME', level: 64, speaking: true },
      })
      channel.close()
    }, id)
    await expect(page.getByText(new RegExp(`表情 ${id} ·`))).toBeVisible()
    await expect(motion).toHaveCSS('animation-name', `pngtuber-${keyframes}`)
  }
})
