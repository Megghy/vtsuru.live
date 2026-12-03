import { expect, test } from '@playwright/test'

import { mockRealtimeGateway, serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)
const api = /^https:\/\/(?:failover-)?api\.vtsuru\.suki\.club\//

function expressions(origin: string) {
  return ['first', 'other'].map((id) => ({
    id,
    name: id,
    idleImage: `${origin}/pngtuber-fixture/${id}-idle.svg`,
    speakingImage: `${origin}/pngtuber-fixture/${id}-speaking.svg`,
    shoutImage: `${origin}/pngtuber-fixture/${id}-shout.svg`,
  }))
}

test('OBS receives temporary voice tests and changes expression on the matching channel', async ({
  page,
}) => {
  const models = expressions(hostUrl())
  await page.route('**/pngtuber-fixture/*.svg', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><circle cx="4" cy="4" r="3" fill="green"/></svg>',
    }),
  )
  await page.addInitScript((items) => {
    localStorage.setItem(
      'vtsuru:obs:pngtuber:test',
      JSON.stringify({
        expressions: items,
        defaultExpressionId: 'first',
        inputMode: 'controller',
        blinkEnabled: false,
      }),
    )
  }, models)
  await page.goto(`${hostUrl()}/obs-store/pngtuber?channel=test&debug=1`)
  await expect(page.getByRole('img', { name: 'first' })).toHaveAttribute(
    'src',
    models[0]!.idleImage,
  )
  const send = (action: Record<string, unknown>) =>
    page.evaluate((payload) => {
      const bus = new BroadcastChannel('vtsuru:obs:pngtuber:test')
      bus.postMessage({ type: 'action', action: payload })
      bus.close()
    }, action)
  await send({ type: 'SET_EXPRESSION', expressionId: 'other' })
  const other = page.getByRole('img', { name: 'other' })
  await expect(other).toHaveAttribute('src', models[1]!.idleImage)
  await send({ type: 'TEST_VOICE', speaking: true, shout: false })
  await expect(other).toHaveAttribute('src', models[1]!.speakingImage)
  await expect(other).toHaveAttribute('src', models[1]!.idleImage)
  await send({ type: 'TEST_VOICE', speaking: true, shout: true })
  await expect(other).toHaveAttribute('src', models[1]!.shoutImage)
  await expect(other).toHaveAttribute('src', models[1]!.idleImage)
  await send({ type: 'AUDIO_FRAME', level: 0.5, speaking: false })
  await expect(page.getByText(/音量 1 · 安静/)).toBeVisible()
})

test('the control panel publishes expression and microphone commands accepted by the channel protocol', async ({
  page,
}) => {
  const account = { id: 562, name: '本地验收主播' }
  const topic = `pngtuber:channel:${account.id}:default`
  const publications: Array<[unknown, unknown]> = []
  await mockRealtimeGateway(page, (method, args) => {
    if (method === 'Publish' && args[0] === topic) publications.push([args[1], args[2]])
    return undefined
  })
  await page.route(api, async (route) => {
    const { pathname } = new URL(route.request().url())
    const data =
      pathname === '/api/account/self'
        ? account
        : pathname === '/api/obs-store/sync/get-state'
          ? {
              hash: 'fixture',
              changed: true,
              data: JSON.stringify({
                inputMode: 'controller',
                defaultExpressionId: 'first',
                expressions: expressions(hostUrl()),
              }),
            }
          : null
    await route.fulfill({ json: { code: 200, data } })
  })
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        const context = new AudioContext()
        const destination = context.createMediaStreamDestination()
        const oscillator = context.createOscillator()
        oscillator.connect(destination)
        oscillator.start()
        return destination.stream
      },
    })
  })
  await page.goto(`${hostUrl()}/manage/obs-store?token=local-e2e-fixture`)
  await page.getByRole('button', { name: /PNGTuber 反应立绘/ }).click()
  await page.getByRole('button', { name: 'other', exact: true }).click()
  await expect.poll(() => publications).toContainEqual(['control', { expressionId: 'other' }])
  await page.getByRole('button', { name: '本地麦克风试音' }).click()
  await expect
    .poll(() => publications)
    .toContainEqual([
      'audio',
      {
        source: 'controller',
        isSpeaking: true,
        volume: expect.any(Number),
      },
    ])
  const beforeStop = publications.length
  await page.getByRole('button', { name: /停止麦克风/ }).click()
  await expect
    .poll(() => publications.slice(beforeStop))
    .toContainEqual([
      'audio',
      {
        source: 'controller',
        isSpeaking: false,
        volume: 0,
      },
    ])
})

test('Studio joins a protected collab room and streams as the signed-in member', async ({
  page,
}) => {
  const account = { id: 562, name: '本地验收主播' }
  const topic = 'pngtuber:room:ABC123'
  const events: Array<[unknown, unknown]> = []
  await mockRealtimeGateway(page, (method, args) => {
    if (args[0] !== topic) return undefined
    if (method === 'Publish') events.push([args[1], args[2]])
    if (method === 'Subscribe') return [topic, 'room_snapshot', { hasPasscode: true, members: [] }]
    return undefined
  })
  await page.route(api, async (route) => {
    const { pathname } = new URL(route.request().url())
    const data = pathname === '/api/account/self' ? account : null
    await route.fulfill({ json: { code: 200, data } })
  })
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        const context = new AudioContext()
        const destination = context.createMediaStreamDestination()
        const oscillator = context.createOscillator()
        oscillator.connect(destination)
        oscillator.start()
        return destination.stream
      },
    })
  })
  await page.goto(`${hostUrl()}/manage/obs-store?token=local-e2e-fixture`)
  await page.getByRole('button', { name: /PNGTuber 反应立绘/ }).click()
  await page.getByRole('tab', { name: '多人联动房间' }).click()
  await page.getByPlaceholder('例如 ABC123').fill('abc123')
  await page.getByLabel('房间口令', { exact: true }).fill('local-test')
  await page.getByRole('button', { name: '加入房间', exact: true }).click()
  await expect(page.getByText('当前房间：ABC123')).toBeVisible()
  expect(events[0]).toEqual([
    'join',
    {
      userId: account.id,
      passcode: 'local-test',
      config: expect.objectContaining({ expressions: expect.any(Array) }),
    },
  ])
  await page.getByRole('tab', { name: /表情与差分/ }).click()
  await page.getByRole('button', { name: '默认 (默认)', exact: true }).click()
  await expect
    .poll(() => events)
    .toContainEqual(['control', { userId: account.id, expressionId: 'default' }])
  await page.getByRole('tab', { name: /语音门限/ }).click()
  await page.getByRole('button', { name: '本地麦克风试音' }).click()
  await expect
    .poll(() => events)
    .toContainEqual(['audio', { userId: account.id, isSpeaking: true, volume: expect.any(Number) }])
  await page.getByRole('tab', { name: '多人联动房间' }).click()
  await page.getByRole('button', { name: '离开房间' }).click()
  await expect(page.getByText('当前房间：ABC123')).toHaveCount(0)
  await expect.poll(() => events).toContainEqual(['leave', { userId: account.id }])
})
