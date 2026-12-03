import { expect, test, type Page } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)
const color = '#ff0066'

async function sendFrame(page: Page, active: boolean) {
  await page.evaluate((pressed) => {
    const buttons = Array<number>(18).fill(0)
    if (pressed) {
      buttons[0] = 1
      buttons[6] = 0.5
      buttons[10] = 1
      buttons[12] = 1
    }
    const bus = new BroadcastChannel('vtsuru:obs:gamepad:default')
    bus.postMessage({ kind: 'frame', axes: pressed ? [0.5, 0, 0, 0] : [0, 0, 0, 0], buttons })
    bus.close()
  }, active)
}

for (const skin of [
  {
    type: 'xbox',
    body: 'xsx-black',
    width: 1534.73,
    height: 954.01,
    action: 'A Button',
    trigger: 'Left Trigger',
  },
  {
    type: 'ps',
    body: 'ps5-white',
    width: 544.707,
    height: 302.911,
    action: 'Cross',
    trigger: 'L2 Triggers',
  },
  {
    type: 'nintendo',
    body: 'switch-pro',
    width: 419.127,
    height: 304.546,
    action: 'B Button',
    trigger: 'ZL Trigger',
  },
]) {
  test(`${skin.body} displays its original SVG and restores input layers on release`, async ({
    page,
  }) => {
    const requestedBodies: string[] = []
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname
      if (path.startsWith('/obs/gamepad/') && path.endsWith('.svg')) requestedBodies.push(path)
    })
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'getGamepads', { value: () => [] }),
    )
    const params = new URLSearchParams({
      type: skin.type,
      bodyId: skin.body,
      pressedColor: color,
      stickSensitivity: '20',
    })
    await page.goto(`${hostUrl()}/obs-store/gamepad?${params}`)

    const svg = page.locator('svg[width="100%"][height="100%"]')
    await expect(svg).toHaveAttribute('viewBox', `0 0 ${skin.width} ${skin.height}`)
    expect(requestedBodies).toEqual([`/obs/gamepad/${skin.body}.svg`])
    const transforms = () =>
      svg.evaluate(
        (root, { action, trigger }) => {
          const elements = Array.from(root.querySelectorAll('*'))
          const layer = (names: string[]) =>
            names
              .map((name) =>
                elements.find(
                  (el) =>
                    el.getAttributeNS('http://www.inkscape.org/namespaces/inkscape', 'label') ===
                    name,
                ),
              )
              .find(Boolean)!
          const button = layer([action])
          const stick = layer([
            'Left Stick',
            'Left Joystick',
            'Analog Stick Left',
            'shared-Left Joystick',
          ])
          const analog = layer([trigger, 'Left Trigger', 'L2 Trigger'])
          return {
            stick: stick.getAttribute('transform'),
            trigger: analog.getAttribute('transform'),
            button: [button, ...button.querySelectorAll('*')].map(
              (el) => getComputedStyle(el).fill,
            ),
          }
        },
        { action: skin.action, trigger: skin.trigger },
      )
    const idle = await transforms()
    await sendFrame(page, true)
    const travel = (skin.width / 100).toFixed(2)
    await expect.poll(async () => (await transforms()).button).toContain('rgb(255, 0, 102)')
    await expect
      .poll(async () => (await transforms()).stick)
      .toContain(`translate(${travel}, 0.00)`)
    await expect
      .poll(async () => (await transforms()).trigger)
      .toContain(`translate(0.00, ${travel})`)
    await page.screenshot({ path: test.info().outputPath(`${skin.body}.png`) })
    await sendFrame(page, false)
    await expect.poll(transforms).toEqual(idle)
  })
}

test('a connected Gamepad drives the SVG using saved React settings', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:obs:gamepad:default',
      JSON.stringify({
        type: 'ps',
        bodyId: 'ps4-v2-blue',
        viewBox: '0 0 544.707 302.911',
        stickSensitivity: 2,
        pressedColor: '#ff0066',
      }),
    )
    const controller = {
      connected: true,
      axes: [0.5, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, index) => ({
        value: Number(index === 0),
        pressed: index === 0,
      })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [controller] })
  })
  await page.goto(`${hostUrl()}/obs-store/gamepad`)
  const svg = page.locator('svg[width="100%"][height="100%"]')
  await expect(svg).toHaveAttribute('viewBox', '0 0 1542.63 824.295')
  const position = () =>
    svg.evaluate((root) =>
      Array.from(root.querySelectorAll('*'))
        .find((el) => {
          const label = el.getAttributeNS('http://www.inkscape.org/namespaces/inkscape', 'label')
          return (
            label === 'Left Stick' || label === 'Left Joystick' || label === 'Analog Stick Left'
          )
        })
        ?.getAttribute('transform'),
    )
  await expect.poll(position).toContain('translate(23.14, 0.00)')
  await sendFrame(page, false)
  await expect.poll(position).toContain('translate(23.14, 0.00)')
})
