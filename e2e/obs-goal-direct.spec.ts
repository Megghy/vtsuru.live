import { expect, test, type WebSocketRoute } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

function danmakuFrame(operation: number, message: unknown) {
  const payload = Buffer.from(JSON.stringify(message))
  const frame = Buffer.alloc(16 + payload.length)
  frame.writeUInt32BE(frame.length, 0)
  frame.writeUInt16BE(16, 4)
  frame.writeUInt32BE(operation, 8)
  frame.writeUInt32BE(1, 12)
  payload.copy(frame, 16)
  return frame
}

function gift(id: string, name = '星球') {
  return danmakuFrame(5, {
    cmd: 'LIVE_OPEN_PLATFORM_SEND_GIFT',
    data: {
      msg_id: id,
      room_id: 1234,
      gift_name: name,
      gift_num: 2,
      paid: true,
      price: 2000,
    },
  })
}

test('a standalone goal source tracks real binary event frames and reconciles with the cloud snapshot', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'fixture-goal', refreshDate: Date.now() }),
    )
  })
  const address = 'wss://obs-goal-fixture.example/ws'
  const sockets: WebSocketRoute[] = []
  let starts = 0
  let closes = 0
  const directSettings = {
    title: '直播目标测试',
    directTrackOnObs: true,
    current: 10,
    target: 30,
    unit: '件',
    mode: 'combo',
    metric: 'gift_count',
    targetGiftName: '星球',
    countdownPaused: true,
    pausedRemainingMs: 60000,
    secondsPerYuan: 15,
  }
  let snapshot = { hash: 'initial', updatedAt: 1, changed: true, data: directSettings }
  await page.route(/\/api\//, async (route) => {
    const path = new URL(route.request().url()).pathname
    let data: unknown = null
    if (path === '/api/account/self') data = { id: 42, biliRoomId: 1234 }
    if (path === '/api/open-live/start-internal') {
      starts += 1
      data = {
        anchor_info: { room_id: 1234 },
        websocket_info: { auth_body: '{}', wss_link: [address] },
      }
    }
    if (path === '/api/obs-store/sync/get-state') data = snapshot
    await route.fulfill({ json: { code: 200, data } })
  })
  await page.routeWebSocket(address, (socket) => {
    socket.onClose(() => {
      closes += 1
    })
    socket.onMessage(() => {
      if (sockets.includes(socket)) return
      socket.send(danmakuFrame(8, { code: 0 }))
      sockets.push(socket)
    })
  })

  const viewer = `${hostUrl()}/obs-store/goal`
  await page.goto(`${viewer}?id=42&channel=fixture`)
  const progress = (amount: number) => page.getByText(`${amount}件`, { exact: true })
  await expect(progress(10)).toBeVisible()
  await expect.poll(() => sockets.length).toBe(1)
  const socket = sockets[0]!
  socket.send(gift('gift-1'))
  socket.send(gift('gift-1'))
  socket.send(gift('other', '花束'))
  await expect(progress(12)).toBeVisible()
  await expect(page.getByText('00:03:00', { exact: true })).toBeVisible()

  const sync = async (settings: typeof directSettings & { recentGoalEventIds?: string[] }) => {
    snapshot = {
      hash: `state-${snapshot.updatedAt + 1}`,
      updatedAt: snapshot.updatedAt + 1,
      changed: true,
      data: settings,
    }
    await page.evaluate(() => {
      const bus = new BroadcastChannel('vtsuru:obs:42:goal:fixture')
      bus.postMessage({ type: 'refresh' })
      bus.close()
    })
  }
  await sync({
    ...directSettings,
    current: 12,
    pausedRemainingMs: 180000,
    recentGoalEventIds: ['gift-1', 'other', 'cloud-first'],
  })
  await expect(page.getByText('00:03:00', { exact: true })).toBeVisible()
  await expect
    .poll(async () =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem('vtsuru_obs_state:42:goal:fixture') ?? '{}')
            .recentGoalEventIds ?? [],
      ),
    )
    .toContain('cloud-first')
  socket.send(gift('cloud-first'))
  socket.send(gift('gift-2'))
  await expect(progress(14)).toBeVisible()
  await expect(page.getByText('00:04:00', { exact: true })).toBeVisible()
  expect(starts).toBe(1)

  await sync({ ...directSettings, current: 21, directTrackOnObs: false })
  await expect(progress(21)).toBeVisible()
  await expect.poll(() => closes).toBe(1)
  await expect(page.getByText('00:01:00', { exact: true })).toBeVisible()

  snapshot = { hash: 'next', updatedAt: 10, changed: true, data: directSettings }
  await page.goto(`${viewer}?id=99&channel=fixture`)
  await expect(progress(10)).toBeVisible()
  await page.goto(`${viewer}?id=42&channel=fixture&embedded=true`)
  await expect(progress(10)).toBeVisible()
  expect(starts).toBe(1)
})
