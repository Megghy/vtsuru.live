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

test('desktop PNGtuber publishes captured audio and channel controls, then releases the microphone', async ({
  page,
}, info) => {
  const account = { id: 562, name: '桌面立绘验收' }
  const channel = 'studio_mic'
  const topic = `pngtuber:channel:${account.id}:${channel}`
  const roomTopic = 'pngtuber:room:DECK01'
  const roomEvents: Array<[unknown, unknown]> = []
  let state = { expressionId: 'first', muted: false, away: false, volume: 0, isSpeaking: false }
  const frames: Array<{ volume: number; isSpeaking: boolean; source: string }> = []
  const controls: unknown[] = []
  await mockRealtimeGateway(page, (method, args) => {
    if (args[0] === roomTopic) {
      if (method === 'Publish') roomEvents.push([args[1], args[2]])
      if (method === 'Subscribe') return [roomTopic, 'room_snapshot', { hasPasscode: true }]
      return undefined
    }
    if (args[0] !== topic) return undefined
    if (method === 'Subscribe') return [topic, 'state', state]
    if (method !== 'Publish') return undefined
    if (args[1] === 'audio') {
      const frame = args[2] as (typeof frames)[number]
      frames.push(frame)
      state = { ...state, volume: frame.volume, isSpeaking: frame.isSpeaking }
    } else if (args[1] === 'control') {
      const control = args[2] as Partial<typeof state>
      controls.push(control)
      state = { ...state, ...control }
    }
    if (state.muted || state.away) state = { ...state, volume: 0, isSpeaking: false }
    return [topic, 'state', state]
  })
  await page.route(api, (route) => {
    const { pathname } = new URL(route.request().url())
    const data =
      pathname === '/api/account/self'
        ? account
        : pathname === '/api/obs-store/sync/get-state'
          ? {
              hash: 'fixture',
              changed: true,
              data: JSON.stringify({
                inputMode: 'client',
                threshold: 20,
                defaultExpressionId: 'first',
                expressions: [
                  ...expressions(hostUrl()).map((expression, index) => ({
                    ...expression,
                    hotkey: `Control+Shift+${index + 6}`,
                    hotkeyMode: index === 0 ? 'toggle' : 'hold',
                  })),
                  {
                    id: 'timed',
                    name: '定时表情',
                    hotkey: 'Control+Shift+8',
                    hotkeyMode: 'timed',
                    durationMs: 350,
                  },
                ],
              }),
            }
          : null
    return route.fulfill({ json: { code: 200, data } })
  })
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'fixture-token', refreshDate: Date.now() }),
    )
    const callbacks = new Map<number, (value: unknown) => void>()
    const shortcuts = new Map<string, { id: number; index: number }>()
    const kv = new Map<string, unknown>([
      ['settings', { enableEventFetcher: false, dev_disableDanmakuClient: true }],
      [
        'client.globalShortcuts',
        [
          {
            id: 'operations',
            accelerator: 'Control+Shift+1',
            action: 'obs_save_replay',
            enabled: true,
          },
        ],
      ],
    ])
    let callbackId = 0
    Object.assign(window, {
      isTauri: true,
      fixtureShortcuts: shortcuts,
      fireExpressionKey(key: string, state: string) {
        const handler = shortcuts.get(key)
        if (handler) callbacks.get(handler.id)?.({ index: handler.index++, message: { state } })
      },
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
        transformCallback(callback: (value: unknown) => void) {
          callbacks.set(++callbackId, callback)
          return callbackId
        },
        async invoke(command: string, args: Record<string, unknown> = {}) {
          switch (command) {
            case 'plugin:store|load':
              return 1
            case 'plugin:store|get':
              return [kv.get(String(args.key)), kv.has(String(args.key))]
            case 'plugin:store|set':
              kv.set(String(args.key), args.value)
              return null
            case 'plugin:window|get_all_windows':
              return ['main']
            case 'plugin:event|listen':
              return 1
            case 'plugin:global-shortcut|is_registered':
              return shortcuts.has(String(args.shortcut))
            case 'plugin:global-shortcut|unregister':
              for (const key of args.shortcuts as string[]) shortcuts.delete(key)
              return null
            case 'plugin:global-shortcut|register':
              shortcuts.set((args.shortcuts as [string])[0], {
                id: (args.handler as { id: number }).id,
                index: 0,
              })
              return null
            default:
              return null
          }
        },
      },
      __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
    })
    const devices = [{ deviceId: 'fixture-microphone', label: '验收麦克风', kind: 'audioinput' }]
    Object.defineProperty(navigator.mediaDevices, 'enumerateDevices', {
      value: async () => devices,
    })
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async (constraints: MediaStreamConstraints) => {
        if (
          (constraints.audio as MediaTrackConstraints).deviceId &&
          (constraints.audio as MediaTrackConstraints).deviceId instanceof Object
        ) {
          const selected = (constraints.audio as MediaTrackConstraints)
            .deviceId as ConstrainDOMStringParameters
          if (selected.exact !== 'fixture-microphone')
            throw new Error('Incorrect microphone selection')
        } else throw new Error('Missing microphone selection')
        const source = new AudioContext()
        const destination = source.createMediaStreamDestination()
        const oscillator = source.createOscillator()
        oscillator.connect(destination)
        oscillator.start()
        await source.resume()
        Object.assign(window, { fixtureTracks: destination.stream.getTracks() })
        if (sessionStorage.getItem('hold-microphone')) {
          await new Promise<void>((resolve) => {
            window.addEventListener('release-microphone', () => resolve(), { once: true })
          })
        }
        return destination.stream
      },
    })
  })
  await page.goto(`${hostUrl()}/client/pngtuber?channel=${channel}`)
  await page.getByLabel('房间码').fill('deck01')
  await page.getByLabel('房间口令').fill('fixture-room-pass')
  await page.getByRole('button', { name: '加入房间' }).click()
  await expect(page.getByText('当前房间：DECK01')).toBeVisible()
  await expect(page.getByRole('button', { name: '复制合台画布链接' })).toBeVisible()
  expect(roomEvents[0]).toEqual([
    'join',
    {
      userId: account.id,
      passcode: 'fixture-room-pass',
      config: expect.objectContaining({ defaultExpressionId: 'first', inputMode: 'client' }),
    },
  ])
  await page.getByRole('combobox', { name: '麦克风' }).click()
  await page.getByRole('option', { name: '验收麦克风' }).click()
  await page.getByRole('button', { name: '启动驱动' }).click()
  await expect(page.getByText('说话中', { exact: true })).toBeVisible()
  await expect
    .poll(() =>
      frames.some((frame) => frame.source === 'client' && frame.volume > 20 && frame.isSpeaking),
    )
    .toBe(true)
  await expect
    .poll(() => roomEvents)
    .toContainEqual(['audio', { userId: account.id, isSpeaking: true, volume: expect.any(Number) }])
  await page.getByRole('button', { name: 'other', exact: true }).click()
  await expect.poll(() => controls).toContainEqual({ expressionId: 'other', durationMs: 0 })
  await expect
    .poll(() => roomEvents)
    .toContainEqual(['control', { userId: account.id, expressionId: 'other', durationMs: 0 }])
  await page.getByRole('button', { name: '一键闭麦' }).click()
  await expect
    .poll(() => roomEvents)
    .toContainEqual(['control', { userId: account.id, muted: true }])
  await expect(page.getByText('实时音量电平 (0%)')).toBeVisible()
  await page.getByRole('button', { name: '取消静音' }).click()
  await expect(page.getByText('说话中', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '暂离', exact: true }).click()
  await expect.poll(() => controls).toContainEqual({ away: true })
  await expect
    .poll(() => roomEvents)
    .toContainEqual(['control', { userId: account.id, away: true }])
  await expect(page.getByText('实时音量电平 (0%)')).toBeVisible()
  await page.getByRole('button', { name: '结束暂离' }).click()
  await expect(page.getByText('说话中', { exact: true })).toBeVisible()
  const pushKey = (key: number, ...events: string[]) =>
    page.evaluate(
      ({ key, events }) => {
        const fixture = window as unknown as {
          fireExpressionKey: (key: string, state: string) => void
        }
        for (const event of events) fixture.fireExpressionKey(`Control+Shift+${key}`, event)
      },
      { key, events },
    )
  const registered = () =>
    page.evaluate(() =>
      [
        ...(
          window as unknown as { fixtureShortcuts: Map<string, unknown> }
        ).fixtureShortcuts.keys(),
      ].sort(),
    )
  await expect
    .poll(registered)
    .toEqual(['Control+Shift+1', 'Control+Shift+6', 'Control+Shift+7', 'Control+Shift+8'])
  await page.getByRole('button', { name: '工具与启动台' }).click()
  await page.getByRole('tab', { name: '全局快捷键 (1)' }).click()
  const operationsSwitch = page.getByRole('switch')
  await operationsSwitch.click()
  await expect.poll(registered).toEqual(['Control+Shift+6', 'Control+Shift+7', 'Control+Shift+8'])
  await operationsSwitch.click()
  await expect
    .poll(registered)
    .toEqual(['Control+Shift+1', 'Control+Shift+6', 'Control+Shift+7', 'Control+Shift+8'])
  await page.getByRole('button', { name: 'PNGtuber 驱动' }).click()
  await expect(page.getByText('当前房间：DECK01')).toBeVisible()
  const beforeToggle = controls.length
  await pushKey(6, 'Pressed', 'Pressed', 'Released')
  await expect
    .poll(() => controls.slice(beforeToggle))
    .toEqual([{ expressionId: 'first', durationMs: 0 }])
  await pushKey(6, 'Pressed', 'Released')
  await expect.poll(() => controls.at(-1)).toEqual({ expressionId: '', durationMs: 0 })
  await pushKey(7, 'Pressed')
  await expect.poll(() => controls.at(-1)).toEqual({ expressionId: 'other', durationMs: 0 })
  await pushKey(7, 'Released')
  await expect.poll(() => controls.at(-1)).toEqual({ expressionId: '', durationMs: 0 })
  await pushKey(8, 'Pressed', 'Released')
  await expect.poll(() => controls.at(-1)).toEqual({ expressionId: 'timed', durationMs: 350 })
  await pushKey(7, 'Pressed')
  await expect.poll(() => controls.at(-1)).toEqual({ expressionId: 'other', durationMs: 0 })
  await page.screenshot({ path: info.outputPath('desktop-pngtuber-driving.png') })
  await page.getByRole('button', { name: '停止驱动' }).click()
  await expect.poll(registered).toEqual(['Control+Shift+1'])
  await expect.poll(() => controls.at(-1)).toEqual({ expressionId: 'timed', durationMs: 0 })
  await expect.poll(() => frames.at(-1)).toEqual({ volume: 0, isSpeaking: false, source: 'client' })
  await expect
    .poll(() => roomEvents.at(-1))
    .toEqual(['audio', { userId: account.id, volume: 0, isSpeaking: false }])
  await page.getByRole('button', { name: '离开房间' }).click()
  await expect(page.getByText('当前房间：DECK01')).toHaveCount(0)
  await expect.poll(() => roomEvents.at(-1)).toEqual(['leave', { userId: account.id }])
  const ready = await page.evaluate(() =>
    (window as unknown as { fixtureTracks: MediaStreamTrack[] }).fixtureTracks.map(
      (track) => track.readyState,
    ),
  )
  expect(ready).toEqual(['ended'])
  await expect(page.getByRole('textbox', { name: '同步通道名' })).toBeEnabled()
  await page.evaluate(() => sessionStorage.setItem('hold-microphone', '1'))
  await page.getByRole('button', { name: '启动驱动' }).click()
  const trackIsLive = () =>
    page.evaluate(() =>
      (window as unknown as { fixtureTracks: MediaStreamTrack[] }).fixtureTracks.some(
        (track) => track.readyState === 'live',
      ),
    )
  await expect.poll(trackIsLive).toBe(true)
  await page.getByRole('button', { name: '停止驱动' }).click()
  await page.evaluate(() => window.dispatchEvent(new Event('release-microphone')))
  await expect.poll(trackIsLive).toBe(false)
  await expect(page.getByRole('button', { name: '启动驱动' })).toBeVisible()
  await expect.poll(() => frames.at(-1)).toEqual({ volume: 0, isSpeaking: false, source: 'client' })
  expect(roomEvents.at(-1)).toEqual(['leave', { userId: account.id }])
})
