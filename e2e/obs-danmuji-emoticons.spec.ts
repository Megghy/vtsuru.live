import { expect, test } from '@playwright/test'

import { mockRealtimeGateway, serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)
const api = /^https:\/\/(?:failover-)?api\.vtsuru\.suki\.club\/api\//
const token = 'danmuji-emote-fixture'

for (const withId of [false, true]) {
  test(`danmuji renders official and room emotes via ${withId ? 'user id' : 'account token'}`, async ({
    page,
  }) => {
    const roomRequested = Promise.withResolvers<void>()
    const releaseRoom = Promise.withResolvers<void>()
    const roomLookups: string[] = []
    await page.route(api, async (route) => {
      const url = new URL(route.request().url())
      let data: unknown = null
      switch (url.pathname) {
        case '/api/account/self':
          roomLookups.push(route.request().headers().authorization ?? '')
          if (!withId) data = { biliRoomId: 5678 }
          break
        case '/api/user/info':
          roomLookups.push(url.searchParams.get('id') ?? '')
          if (withId) data = { biliRoomId: 5678 }
          break
        case '/api/vtsuru/blivechat/emoticon':
          data = [
            { keyword: '[official]', url: '/official.png' },
            { keyword: '[shared]', url: '/official-shared.png' },
          ]
          break
        case '/api/bili/room-emoticons':
          roomLookups.push(url.searchParams.get('roomId') ?? '')
          roomRequested.resolve()
          await releaseRoom.promise
          data = { room: { '[room]': '/room.png', '[shared]': '/room-shared.png' } }
          break
        case '/api/user-config/get-hash':
          data = 'fixture'
          break
        case '/api/user-config/get':
        case '/api/user-config/get-user':
          data = JSON.stringify({ emoticons: [{ keyword: '[custom]', url: '/custom.png' }] })
          break
      }
      await route.fulfill({ json: { code: 200, data } })
    })
    await mockRealtimeGateway(page, (target, args) => {
      if (target !== 'Subscribe' || args[0] !== `obs:danmuji:${token}`) return
      return [
        args[0],
        'danmaku',
        {
          id: 'fixture-message',
          kind: 'danmaku',
          roomId: 5678,
          timestamp: Date.now(),
          uid: 9,
          uname: 'Fixture viewer',
          guardLevel: 0,
          msg: '[official] [shared] [room] [custom]',
        },
      ]
    })

    try {
      await page.goto(`${hostUrl()}/obs/danmuji?token=${token}${withId ? '&id=1234' : ''}`)
      await roomRequested.promise
      await expect(page.getByAltText('[official]', { exact: true })).toHaveAttribute(
        'src',
        '/official.png',
      )
      await expect(page.getByAltText('[shared]', { exact: true })).toHaveAttribute(
        'src',
        '/official-shared.png',
      )
      await expect(page.getByAltText('[custom]', { exact: true })).toHaveAttribute(
        'src',
        '/custom.png',
      )
      await expect(page.getByText('[room]', { exact: false })).toBeVisible()
    } finally {
      releaseRoom.resolve()
    }

    await expect(page.getByAltText('[room]', { exact: true })).toHaveAttribute('src', '/room.png')
    await expect(page.getByAltText('[shared]', { exact: true })).toHaveAttribute(
      'src',
      '/room-shared.png',
    )
    expect(roomLookups).toEqual([withId ? '1234' : `Bearer ${token}`, '5678'])
  })
}
