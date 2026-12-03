import { expect, test, type Page, type WebSocketRoute } from '@playwright/test'

import type { AddSongModel } from '../packages/api/src/generated/model/addSongModel'
import type { PlaybackSyncState } from '../packages/api/src/generated/model/playbackSyncState'
import type { WitingListModel } from '../packages/api/src/generated/model/witingListModel'
import { serveBuiltHosts } from './fixtures/hosts'
import { silentWave } from './fixtures/media'

const baseUrl = serveBuiltHosts(test)

interface MusicFixtureWindow extends Window {
  musicWrites: string[]
  resolvedSongs: number[]
  qrKeys: string[]
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1')
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'fixture-token', refreshDate: Date.now() }),
    )
    const musicWrites: string[] = []
    const resolvedSongs: number[] = []
    const qrKeys: string[] = []
    const libraryKey = 'client.musicPlayer.library'
    const vueQueueKey = 'vtsuru:setting:music-request:waiting'
    const entries = new Map<string, unknown>([
      ['settings', { enableEventFetcher: false, dev_disableDanmakuClient: true }],
      ['client.music.localDirs', ['C:\\Music']],
      [
        'client.songRequest.nowPlaying',
        { enabled: true, path: 'C:\\Broadcast\\now_playing.txt', template: '{title} / {artist}' },
      ],
      [
        'client.globalShortcuts',
        ['music_request_toggle_play', 'music_request_next'].map((action, index) => ({
          action,
          id: action,
          accelerator: `Control+Shift+${index + 1}`,
          enabled: true,
        })),
      ],
    ])
    Object.assign(window, {
      isTauri: true,
      musicWrites,
      resolvedSongs,
      qrKeys,
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
        transformCallback: () => 1,
        invoke: async (command: string, args: Record<string, unknown> = {}) => {
          switch (command) {
            case 'plugin:store|load':
              return 1
            case 'plugin:store|keys':
              return [...entries.keys()]
            case 'plugin:store|get':
              if (args.key === libraryKey || args.key === vueQueueKey) {
                const value = localStorage.getItem(String(args.key))
                return value ? [JSON.parse(value), true] : [null, false]
              }
              return [entries.get(String(args.key)), entries.has(String(args.key))]
            case 'plugin:store|set':
              if (args.key === libraryKey) {
                const delay = Number(sessionStorage.getItem('musicFixtureQueueWriteDelay'))
                if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
                localStorage.setItem(String(args.key), JSON.stringify(args.value))
              }
              entries.set(String(args.key), args.value)
              return null
            case 'plugin:window|get_all_windows':
              return ['main']
            case 'plugin:event|listen':
              return 1
            case 'netease_get_status':
              return { loggedIn: true, nickname: '音乐账号', vipType: 1, redVipLevel: 0 }
            case 'netease_qr_create':
              return { unikey: 'native-qr-key', qrUrl: 'https://example.test/qr' }
            case 'netease_qr_check':
              qrKeys.push(String(args.unikey))
              return { code: 803, status: 'confirmed', message: '扫码已确认' }
            case 'netease_search':
              return [
                { id: 42, name: '测试伴奏', author: ['测试歌手', '合唱歌手'], durationMs: 60000 },
              ]
            case 'netease_playlist':
              if (args.playlistId !== 5678 || sessionStorage.getItem('fixtureNeteaseRemote'))
                throw new Error('本机歌单暂不可读取')
              return [
                { id: 41, name: '已收录曲目', author: [], sourceId: '41' },
                { id: 45, name: '待导入曲目', author: ['原唱'], sourceId: '45' },
                { id: 46, name: '跳过曲目', author: [] },
              ]
            case 'netease_resolve_audio':
              resolvedSongs.push(Number(args.songId))
              return {
                url: 'https://example.test/audio.wav',
                isTrial: false,
                headers: { Referer: 'https://music.163.com' },
              }
            case 'host_register_proxy':
              if (
                (args.request as { headers?: Record<string, string> }).headers?.Referer !==
                'https://music.163.com'
              ) {
                throw new Error('native stream requires Referer')
              }
              return { url: '/music-fixture/online.wav', expiresAt: Date.now() + 60000 }
            case 'host_get_authorized_dirs':
              return []
            case 'host_scan_authorized_dirs':
              if (
                args.scope !== 'music' ||
                (args.dirs as string[] | undefined)?.[0] !== 'C:\\Music'
              )
                return []
              return [
                {
                  fileId: 'local-01',
                  dirRoot: 'C:\\Music',
                  relativePath: '本地伴奏.wav',
                  fileName: '本地伴奏.wav',
                  ext: 'wav',
                  size: 960044,
                  fingerprint: 'fixture-fingerprint',
                },
              ]
            case 'host_resolve_authorized_file_url':
              if (args.scope !== 'music') throw new Error('missing or invalid scope')
              return args.fileId === 'local-01' &&
                args.relativePath === '本地伴奏.wav' &&
                args.fingerprint === 'fixture-fingerprint'
                ? '/music-fixture/local.wav'
                : null
            case 'plugin:path|dirname':
              return 'C:\\Broadcast'
            case 'plugin:fs|write_text_file':
              musicWrites.push(new TextDecoder().decode(args as unknown as Uint8Array))
              return null
            default:
              return null
          }
        },
      },
      __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
    })
  })
  await page.route(/\/hub\//, (route) => route.abort())
  await page.route(/\/api\//, (route) =>
    route.fulfill({
      json: { code: 200, data: { id: 42, name: '音乐机验收主播' } },
    }),
  )
  await page.route('**/api/music-request/get', (route) =>
    route.fulfill({ json: { code: 200, data: [] } }),
  )
  const wave = silentWave(60)
  await page.route('**/music-fixture/*.wav', (route) =>
    route.fulfill({ contentType: 'audio/wav', body: wave }),
  )

  await page.goto(`${baseUrl()}/client/music-request`)
})

test('desktop music plays native search and local files across the shortcut page', async ({
  page,
}) => {
  await expect(page.getByText('音乐账号 (VIP)')).toBeVisible()
  await expect(page.getByPlaceholder('例如: C:\\Stream\\now_playing.txt')).toHaveValue(
    'C:\\Broadcast\\now_playing.txt',
  )
  await page.getByRole('button', { name: '扫码登录' }).click()
  await page.getByRole('button', { name: '检查扫码状态' }).click()
  await expect(page.getByText('扫码已确认')).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as MusicFixtureWindow).qrKeys)).toEqual([
    'native-qr-key',
  ])
  await page.getByPlaceholder('输入歌名或歌手试搜').fill('测试伴奏')
  await page.getByRole('button', { name: '搜索', exact: true }).click()
  await expect(page.getByText('测试歌手 / 合唱歌手')).toBeVisible()
  await page.getByRole('button', { name: '加入队列 测试伴奏' }).click()
  await page.getByRole('textbox', { name: '本地曲库 (1)' }).fill('本地')
  await page.getByRole('button', { name: '加入队列 本地伴奏.wav' }).click()
  await expect(page.getByRole('list', { name: '待播队列' }).getByRole('listitem')).toHaveCount(2)
  const lastWrite = () =>
    page.evaluate(() => (window as unknown as MusicFixtureWindow).musicWrites.at(-1))
  await page.getByRole('button', { name: '播放', exact: true }).click()
  await expect(page.getByRole('button', { name: '暂停', exact: true })).toBeVisible()
  await expect(page.getByText('最近写入内容：')).toBeVisible()
  await expect.poll(lastWrite).toBe('测试伴奏 / 测试歌手 / 合唱歌手')
  const progress = page.getByRole('slider', { name: '播放进度' })
  await expect(progress).toHaveAttribute('max', '60')
  await progress.press('ArrowRight')
  await expect(progress).toHaveAttribute('aria-valuenow', /^[1-9]\d*$/)

  await page.getByRole('button', { name: '工具与启动台' }).click()
  await page.getByRole('tab', { name: '全局快捷键 (2)' }).click()
  const run = (label: string) =>
    page
      .getByText(label, { exact: true })
      .locator('../..')
      .getByRole('button', { name: '测试触发' })
      .click()
  await run('音乐机播放/暂停')
  await expect.poll(lastWrite).toBe('')
  await run('音乐机播放/暂停')
  await expect.poll(lastWrite).toBe('测试伴奏 / 测试歌手 / 合唱歌手')
  await run('音乐机下一首')
  await expect.poll(lastWrite).toBe('本地伴奏.wav / 未知歌手')
  expect(
    await page.evaluate(() => (window as unknown as MusicFixtureWindow).resolvedSongs),
  ).toEqual([42])

  await page.getByRole('button', { name: '点歌控制台' }).click()
  await expect(page.locator('[aria-live="polite"]').getByText('本地伴奏.wav')).toBeVisible()
  await expect(page.getByRole('button', { name: '下一首', exact: true })).toBeDisabled()
})

test('desktop music restores the queue and keeps a failed track until playback starts', async ({
  page,
}) => {
  let onlineAvailable = false
  const wave = silentWave(60)
  await page.route('**/music-fixture/online.wav', (route) =>
    onlineAvailable ? route.fulfill({ contentType: 'audio/wav', body: wave }) : route.abort(),
  )
  await page.getByPlaceholder('输入歌名或歌手试搜').fill('测试伴奏')
  await page.getByRole('button', { name: '搜索', exact: true }).click()
  await page.getByRole('button', { name: '加入队列 测试伴奏' }).click()
  await page.getByRole('textbox', { name: '本地曲库 (1)' }).fill('本地')
  await page.getByRole('button', { name: '加入队列 本地伴奏.wav' }).click()
  const queue = page.getByRole('list', { name: '待播队列' })
  await expect(queue.getByRole('listitem')).toHaveCount(2)
  await page.reload()
  await expect(queue.getByRole('listitem').nth(0)).toContainText('测试伴奏')
  await expect(queue.getByRole('listitem').nth(1)).toContainText('本地伴奏.wav')

  await queue.getByRole('button', { name: '播放 测试伴奏' }).click()
  await expect(page.getByText(/播放《测试伴奏》失败/)).toBeVisible()
  await expect(queue.getByRole('listitem')).toHaveCount(2)

  onlineAvailable = true
  await page.getByRole('button', { name: '播放', exact: true }).click()
  await expect(page.getByRole('button', { name: '暂停', exact: true })).toBeVisible()
  await expect(queue.getByRole('listitem')).toHaveCount(1)
  await expect(queue.getByRole('listitem')).toContainText('本地伴奏.wav')
  await page.reload()
  await expect(queue.getByRole('listitem')).toHaveCount(1)
  await queue.getByRole('button', { name: '移出队列 本地伴奏.wav' }).click()
  await expect(page.getByText('待播队列 (0)')).toBeVisible()
  await page.reload()
  await expect(page.getByText('待播队列 (0)')).toBeVisible()
  await expect(page.getByRole('textbox', { name: '本地曲库 (1)' })).toBeVisible()
  await expect(queue).toHaveCount(0)
})

test('a short track advances once even when saving its removal is slow', async ({ page }) => {
  await page.route('**/music-fixture/online.wav', (route) =>
    route.fulfill({ contentType: 'audio/wav', body: silentWave(0.1) }),
  )
  await page.getByPlaceholder('输入歌名或歌手试搜').fill('测试伴奏')
  await page.getByRole('button', { name: '搜索', exact: true }).click()
  await page.getByRole('button', { name: '加入队列 测试伴奏' }).click()
  await page.getByRole('textbox', { name: '本地曲库 (1)' }).fill('本地')
  await page.getByRole('button', { name: '加入队列 本地伴奏.wav' }).click()
  await expect(page.getByRole('list', { name: '待播队列' }).getByRole('listitem')).toHaveCount(2)
  await page.evaluate(() => sessionStorage.setItem('musicFixtureQueueWriteDelay', '800'))
  await page.getByRole('button', { name: '播放', exact: true }).click()
  await expect(page.locator('[aria-live="polite"]').getByText('本地伴奏.wav')).toBeVisible()
  await expect(page.getByText('待播队列 (0)')).toBeVisible()
  expect(
    await page.evaluate(() => (window as unknown as MusicFixtureWindow).resolvedSongs),
  ).toEqual([42])
})

test('desktop music records, restores, requeues, and clears playback history', async ({ page }) => {
  await page.route('**/music-fixture/online.wav', (route) =>
    route.fulfill({ contentType: 'audio/wav', body: silentWave(60) }),
  )
  await page.getByPlaceholder('输入歌名或歌手试搜').fill('测试伴奏')
  await page.getByRole('button', { name: '搜索', exact: true }).click()
  await page.getByRole('button', { name: '加入队列 测试伴奏' }).click()
  const queue = page.getByRole('list', { name: '待播队列' })
  await queue.getByRole('button', { name: '播放 测试伴奏' }).click()
  await expect(page.getByRole('list', { name: '播放历史' }).getByRole('listitem')).toHaveCount(1)
  await expect(page.getByRole('list', { name: '播放历史' })).toContainText('已播放')

  await page.getByRole('textbox', { name: '本地曲库 (1)' }).fill('本地')
  await page.getByRole('button', { name: '加入队列 本地伴奏.wav' }).click()
  await queue.getByRole('button', { name: '移出队列 本地伴奏.wav' }).click()
  await expect(page.getByRole('list', { name: '播放历史' }).getByRole('listitem')).toHaveCount(2)
  await expect(page.getByRole('list', { name: '播放历史' })).toContainText('已取消')

  await page.reload()
  await expect(page.getByRole('list', { name: '播放历史' }).getByRole('listitem')).toHaveCount(2)
  await page
    .getByRole('list', { name: '播放历史' })
    .getByRole('button', { name: '再次加入' })
    .first()
    .click()
  await expect(queue.getByRole('listitem')).toHaveCount(1)
  await expect(queue).toContainText('本地伴奏.wav')

  await page.getByRole('button', { name: '清空', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '清空' }).click()
  await expect(page.getByText('播放历史 (0)')).toBeVisible()
  await page.reload()
  await expect(page.getByText('播放历史 (0)')).toBeVisible()
})

test('desktop music keeps legacy history and writes concurrent queue removals with their records', async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem(
      'Setting.MusicRequest.History',
      JSON.stringify([
        {
          music: { name: '旧网易云曲目', from: 1, id: 42, author: ['旧歌手'] },
          from: { name: '旧观众' },
          status: 'played',
          time: 1720000000000,
        },
        {
          music: { name: '旧 B 站曲目', from: 4, author: [] },
          status: 'cancelled',
          time: 1719999999000,
        },
      ]),
    )
  })
  await page.reload()
  const history = page.getByRole('list', { name: '播放历史' })
  const legacyTrack = history.getByRole('listitem').filter({ hasText: '旧网易云曲目' })
  await expect(legacyTrack).toContainText('旧观众')
  await expect(legacyTrack).toContainText('旧歌手')
  await expect(
    history.getByRole('listitem').filter({ hasText: '旧 B 站曲目' }).getByRole('button'),
  ).toBeDisabled()
  await legacyTrack.getByRole('button', { name: '再次加入' }).click()
  await page.getByRole('textbox', { name: '本地曲库 (1)' }).fill('本地')
  await page.getByRole('button', { name: '加入队列 本地伴奏.wav' }).click()
  const queue = page.getByRole('list', { name: '待播队列' })
  await expect(queue.getByRole('listitem')).toHaveCount(2)
  await page.evaluate(() => sessionStorage.setItem('musicFixtureQueueWriteDelay', '500'))
  await queue.evaluate((list) => {
    for (const button of list.querySelectorAll<HTMLButtonElement>('button[aria-label^="移出队列"]'))
      button.click()
  })
  await expect(history.getByRole('listitem')).toHaveCount(4)
  await expect(queue).toHaveCount(0)
  await page.reload()
  await expect(history.getByRole('listitem')).toHaveCount(4)
  await expect(queue).toHaveCount(0)
  await expect(history.getByRole('listitem').first()).toContainText('本地伴奏.wav')
  await expect(history.getByRole('listitem').first()).toContainText('已取消')
})

test('desktop plays and queues songs from the account library', async ({ page }) => {
  const online = {
    key: 'site-online',
    name: '曲库在线曲目',
    author: ['曲库歌手'],
    aliases: ['备用名'],
    from: 4,
    sourceId: 'BVFixture',
    id: 0,
    durationMs: 60000,
  }
  const local = {
    key: 'site-local',
    name: '曲库本地曲目',
    author: [],
    aliases: [],
    from: 7,
    sourceId: '本地伴奏.wav',
  }
  const hidden = { ...online, key: 'disabled', name: '已停用曲目', isDisabled: true }
  await page.route('**/api/music-request/get', (route) =>
    route.fulfill({ json: { code: 200, data: [online, local, hidden] } }),
  )
  const calls: URLSearchParams[] = []
  await page.route('**/api/music/resolve?*', (route) => {
    calls.push(new URL(route.request().url()).searchParams)
    const proxyStreamUrl = new URL('/music-fixture/online.wav', page.url()).href
    return route.fulfill({ json: { code: 200, data: { proxyStreamUrl } } })
  })
  await page.reload()
  const library = page.getByRole('list', { name: '站内闲置曲库' })
  await expect(library.getByRole('listitem')).toHaveCount(2)
  await expect(library).not.toContainText('已停用曲目')
  const search = page.getByRole('textbox', { name: '站内曲库 (2)' })
  await search.fill('备用名')
  await expect(library.getByRole('listitem')).toHaveCount(1)
  await library.getByRole('button', { name: '加入队列 曲库在线曲目' }).click()
  const queue = page.getByRole('list', { name: '待播队列' })
  await expect(queue.getByRole('listitem')).toHaveCount(1)
  await page.reload()
  await queue.getByRole('button', { name: '播放 曲库在线曲目' }).click()
  await expect(page.getByRole('list', { name: '播放历史' })).toContainText('曲库在线曲目')
  expect(
    calls.map((params) => [
      params.get('platform'),
      params.get('sourceId'),
      params.get('allowFallback'),
    ]),
  ).toEqual([['4', 'BVFixture', 'false']])
  await library.getByRole('button', { name: '播放 曲库本地曲目' }).click()
  await expect(page.getByText(/请授权此曲目所在的本地目录/)).toBeVisible()
  expect(calls).toHaveLength(1)
})

test('desktop imports the Vue waiting queue once while keeping the existing queue', async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem(
      'client.musicPlayer.library',
      JSON.stringify({
        queue: [{ id: 'existing', track: { title: '已有待播', source: 'netease', songId: 42 } }],
        history: [],
      }),
    )
    localStorage.setItem(
      'vtsuru:setting:music-request:waiting',
      JSON.stringify([
        {
          requestId: 'pinned',
          isPinned: true,
          from: { name: '观众甲' },
          music: { name: '置顶旧曲目', author: [], from: 4, sourceId: 'BVFixture' },
        },
        {
          requestId: 'one',
          from: { name: '观众乙' },
          music: { name: '第一首旧曲目', author: [], from: 2, sourceId: 'one' },
        },
        {
          requestId: 'two',
          from: { name: '观众乙' },
          music: { name: '第二首旧曲目', author: [], from: 0 },
        },
      ]),
    )
  })
  await page.reload()
  const queue = page.getByRole('list', { name: '待播队列' })
  const rows = queue.getByRole('listitem')
  await expect(rows).toHaveCount(4)
  await expect(rows.nth(0)).toContainText('置顶旧曲目')
  await expect(rows.nth(0)).toContainText('观众甲')
  await expect(rows.nth(0).getByText('置顶', { exact: true })).toBeVisible()
  await expect(rows.nth(1)).toContainText('已有待播')
  await expect(rows.nth(2)).toContainText('第一首旧曲目')
  await expect(rows.nth(3)).toContainText('第二首旧曲目')
  await queue.getByRole('button', { name: '移出队列 置顶旧曲目' }).click()
  const history = page.getByRole('list', { name: '播放历史' })
  await expect(history).toContainText('观众甲')
  await page.reload()
  await expect(rows).toHaveCount(3)
  await expect(history).toContainText('置顶旧曲目')
  await expect(queue).not.toContainText('置顶旧曲目')
})

function danmakuFrame(operation: number, message: unknown): Buffer {
  const payload = Buffer.from(JSON.stringify(message))
  const frame = Buffer.alloc(16 + payload.length)
  frame.writeUInt32BE(frame.length, 0)
  frame.writeUInt16BE(16, 4)
  frame.writeUInt32BE(operation, 8)
  frame.writeUInt32BE(1, 12)
  payload.copy(frame, 16)
  return frame
}

async function prepareRoomRequests(page: Page, orderMusicFirst = false) {
  const roomId = 1942
  const address = 'wss://desktop-music-fixture.example/ws'
  const sockets: WebSocketRoute[] = []
  await page.routeWebSocket(/\/hub\/web-fetcher(?:\?|$)/, (socket) => {
    socket.onMessage((message) => {
      if (typeof message !== 'string') {
        if (message.includes(Buffer.from('SetSelfInfo'))) {
          // Completion [type, headers, invocation id, void result].
          socket.send(Buffer.from([6, 0x94, 3, 0x80, 0xa1, 0x30, 2]))
        }
        return
      }
      if (!message.includes('"protocol":"messagepack"')) return
      socket.send('{}\x1e')
      // Length-prefixed MessagePack invocation [type, headers, id, target, args].
      socket.send(
        Buffer.concat([
          Buffer.from([14, 0x95, 1, 0x80, 0xc0, 0xa8]),
          Buffer.from('Finished'),
          Buffer.from([0x90]),
        ]),
      )
    })
  })
  await page.routeWebSocket(address, (socket) => {
    let welcomed = false
    socket.onMessage(() => {
      if (welcomed) return
      welcomed = true
      socket.send(danmakuFrame(8, { code: 0 }))
      sockets.push(socket)
    })
  })
  await page.route('**/api/account/self', (route) =>
    route.fulfill({
      json: {
        code: 200,
        data: {
          id: 42,
          name: '点歌规则主播',
          biliRoomId: roomId,
          biliId: 42,
          settings: {
            musicRequest: {
              enabled: true,
              orderPrefix: '唱',
              orderMusicFirst,
              onlyAllowLibrary: true,
              blacklist: ['禁歌'],
              requireFansMedal: true,
              minFansMedalLevel: 3,
              orderCooldown: 60,
              maxWaitingSize: 3,
              maxSongsPerUser: 1,
              preventDuplicateInQueue: true,
              guardIgnoreCooldown: true,
              guardAutoPin: true,
              allowCancelCommand: true,
              cancelPrefix: '撤回',
              allowSkipCommand: true,
              skipPrefix: '换一首',
              obsTitle: '直播点歌',
              hideWhenEmpty: true,
              obsMaxDisplayCount: 1,
            },
          },
        },
      },
    }),
  )
  await page.route('**/api/open-live/start-internal', (route) =>
    route.fulfill({
      json: {
        code: 200,
        data: {
          anchor_info: { room_id: roomId },
          websocket_info: { auth_body: '{}', wss_link: [address] },
        },
      },
    }),
  )
  await page.route('**/api/music-request/get', (route) =>
    route.fulfill({
      json: {
        code: 200,
        data: [
          { key: 'a', name: '晴天', from: 1, id: 42, author: [], aliases: ['晴 天'] },
          { key: 'b', name: '晚安', from: 1, id: 43, author: [] },
          { key: 'c', name: '第三首', from: 1, id: 44, author: [] },
        ],
      },
    }),
  )
  await page.route('**/music-fixture/short.wav', (route) =>
    route.fulfill({ contentType: 'audio/wav', body: silentWave(3) }),
  )
  await page.route('**/api/music/resolve?*', (route) => {
    const songId = new URL(route.request().url()).searchParams.get('id')
    const filename = orderMusicFirst && songId === '42' ? 'short.wav' : 'online.wav'
    const proxyStreamUrl = new URL(`/music-fixture/${filename}`, page.url()).href
    return route.fulfill({ json: { code: 200, data: { proxyStreamUrl } } })
  })
  await page.reload()
  async function connect() {
    await page.getByRole('button', { name: 'EventFetcher', exact: true }).click()
    await page.getByRole('button', { name: '启动采集' }).click()
    await expect(page.getByText('openlive 已连')).toBeVisible()
    await expect(page.getByRole('button', { name: '上报:在线' })).toBeVisible()
    expect(sockets).toHaveLength(1)
  }
  let sequence = 0
  const emit = (
    uid: number,
    msg: string,
    options: { guard?: number; medal?: number; roomId?: number } = {},
  ) => {
    sockets.at(-1)?.send(
      danmakuFrame(5, {
        cmd: 'LIVE_OPEN_PLATFORM_DM',
        data: {
          uid,
          uname: `观众 ${uid}`,
          msg,
          msg_id: String(++sequence),
          room_id: options.roomId ?? roomId,
          guard_level: options.guard ?? 0,
          fans_medal_wearing_status: Boolean(options.medal),
          fans_medal_level: options.medal ?? 0,
        },
      }),
    )
  }
  return { connect, emit, roomId }
}

test('desktop applies account music request rules to room messages while off the music page', async ({
  page,
}) => {
  const { connect, emit, roomId } = await prepareRoomRequests(page)
  await page.getByRole('button', { name: '播放 本地伴奏.wav' }).click()
  await expect(page.getByRole('button', { name: '暂停', exact: true })).toBeVisible()
  await connect()
  emit(1, '唱 晴天')
  await expect(page.getByText(/观众 1 · 未达到粉丝牌要求/)).toBeVisible()
  emit(2, '唱 禁歌', { medal: 3 })
  await expect(page.getByText(/观众 2 · 歌名命中点歌黑名单/)).toBeVisible()
  emit(2, '唱 晴 天', { medal: 3 })
  emit(2, '唱 第三首', { medal: 3 })
  await expect(page.getByText(/观众 2 · 点歌仍在冷却中/)).toBeVisible()
  emit(3, '唱 晴天', { medal: 3 })
  await expect(page.getByText(/观众 3 · 曲目已在待播或播放中/)).toBeVisible()
  emit(4, '唱 晚安', { guard: 3 })
  emit(5, '唱 第三首', { guard: 3, roomId: roomId + 1 })
  emit(4, '唱 第三首', { guard: 3 })
  await expect(page.getByText(/观众 4 · 已达到单人点播上限/)).toBeVisible()

  await page.getByRole('button', { name: '点歌控制台' }).click()
  const rows = page.getByRole('list', { name: '待播队列' }).getByRole('listitem')
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText('晚安')
  await expect(rows.first().getByText('置顶', { exact: true })).toBeVisible()
  await expect(rows.nth(1)).toContainText('晴天')
  emit(2, '撤回')
  await expect(rows).toHaveCount(1)
  await expect(page.getByRole('list', { name: '播放历史' })).toContainText('观众 2')
  emit(2, '唱 第三首', { medal: 3 })
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(1)).toContainText('第三首')

  await rows.nth(1).getByRole('button', { name: '播放 第三首' }).click()
  await expect(rows).toHaveCount(1)
  await expect(page.getByRole('button', { name: '暂停', exact: true })).toBeVisible()
  emit(2, '唱 晴天', { guard: 3 })
  await expect(page.getByText(/观众 2 · 已达到单人点播上限/)).toBeVisible()
  emit(3, '换一首', { medal: 3 })
  await expect(page.getByText(/观众 3 · 仅点歌人本人、主播或大航海可切歌/)).toBeVisible()
  await expect(rows).toHaveCount(1)
  emit(42, '换一首')
  await expect(rows).toHaveCount(0)
  await expect(page.getByRole('list', { name: '播放历史' })).toContainText('晚安')
  emit(4, '换一首')
  await expect(page.getByText('暂无播放曲目')).toBeVisible()
})

test('prioritized desktop requests interrupt background audio and advance in queue order', async ({
  page,
}) => {
  const { connect, emit } = await prepareRoomRequests(page, true)
  await page.getByRole('button', { name: '播放 本地伴奏.wav' }).click()
  await expect(page.getByRole('button', { name: '暂停', exact: true })).toBeVisible()
  await connect()
  emit(2, '唱 晴天', { medal: 3 })
  await page.getByRole('button', { name: '点歌控制台' }).click()
  const history = page.getByRole('list', { name: '播放历史' })
  const rows = page.getByRole('list', { name: '待播队列' }).getByRole('listitem')
  await expect(history).toContainText('晴天')
  await expect(page.getByRole('button', { name: '暂停', exact: true })).toBeVisible()
  emit(4, '唱 晚安', { guard: 3 })
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('晚安')
  await expect(history).toContainText('晚安')
  await expect(rows).toHaveCount(0)
})

for (const scenario of [
  {
    name: 'plays enabled songs once in order',
    repeat: 'no-repeat',
    shuffle: false,
    first: '42',
    next: '44',
  },
  {
    name: 'repeats the current library song',
    repeat: 'repeat-one',
    shuffle: false,
    first: '42',
    next: '42',
  },
  { name: 'shuffles without immediately repeating', repeat: 'repeat-all', shuffle: true },
]) {
  test(`desktop idle library ${scenario.name}`, async ({ page }) => {
    await page.route('**/api/account/self', (route) =>
      route.fulfill({
        json: {
          code: 200,
          data: {
            id: 42,
            name: '闲置曲库主播',
            settings: {
              musicRequest: {
                playMusicWhenFree: true,
                repeat: scenario.repeat,
                shuffle: scenario.shuffle,
              },
            },
          },
        },
      }),
    )
    await page.route('**/api/music-request/get', (route) =>
      route.fulfill({
        json: {
          code: 200,
          data: [
            { key: 'a', name: '晴天', from: 1, id: 42, author: [] },
            { key: 'b', name: '已停用', from: 1, id: 43, author: [], isDisabled: true },
            { key: 'c', name: '晚安', from: 1, id: 44, author: [] },
          ],
        },
      }),
    )
    const resolved: string[] = []
    await page.route('**/music-fixture/idle.wav', (route) =>
      route.fulfill({ contentType: 'audio/wav', body: silentWave(1.5) }),
    )
    await page.route('**/api/music/resolve?*', (route) => {
      resolved.push(new URL(route.request().url()).searchParams.get('id') ?? '')
      const proxyStreamUrl = new URL('/music-fixture/idle.wav', page.url()).href
      return route.fulfill({ json: { code: 200, data: { proxyStreamUrl } } })
    })
    await page.reload()
    const play = page.getByRole('button', { name: '播放', exact: true })
    await expect(play).toBeEnabled()
    await play.click()
    await expect.poll(() => resolved.length).toBeGreaterThanOrEqual(2)
    if (scenario.first) expect(resolved.slice(0, 2)).toEqual([scenario.first, scenario.next])
    else expect(resolved.slice(0, 2).toSorted()).toEqual(['42', '44'])
    if (scenario.repeat === 'no-repeat') {
      await expect(play).toBeVisible()
      expect(resolved).toEqual(['42', '44'])
    }
    await expect(page.getByRole('list', { name: '播放历史' })).toHaveCount(0)
  })
}

test('desktop publishes the queue and current requester to the OBS browser source', async ({
  context,
  page,
}) => {
  let snapshot: WitingListModel | undefined
  await page.route('**/api/music-request/update-waiting', (route) => {
    snapshot = route.request().postDataJSON() as WitingListModel
    return route.fulfill({ json: { code: 200, data: snapshot } })
  })
  const { connect, emit } = await prepareRoomRequests(page)
  await page.getByRole('button', { name: '播放 本地伴奏.wav' }).click()
  await expect(page.getByRole('button', { name: '暂停', exact: true })).toBeVisible()
  expect(snapshot).toBeUndefined()
  await connect()
  emit(2, '唱 晴天', { medal: 3 })
  emit(4, '唱 晚安', { guard: 3 })
  await expect
    .poll(() => snapshot?.waiting.map(({ music }) => music.name))
    .toEqual(['晚安', '晴天'])
  expect(snapshot?.playing).toBeUndefined()
  expect(snapshot?.waiting[0]).toMatchObject({ from: { name: '观众 4' }, isPinned: true })

  const obs = await context.newPage()
  await obs.routeWebSocket(/\/hub\//, (socket) => socket.close())
  await obs.route('**/api/music-request/get-waiting?*', (route) =>
    route.fulfill({ json: { code: 200, data: snapshot } }),
  )
  await obs.goto(`${baseUrl()}/obs/music-request?id=42&speed=0`)
  await expect(obs.getByText('直播点歌')).toBeVisible()
  await expect(obs.getByText('待播 2 首')).toBeVisible()
  await expect(obs.getByText('观众 4', { exact: true }).first()).toBeVisible()
  await expect(obs.getByText('置顶', { exact: true }).first()).toBeVisible()
  await expect(obs.getByText('晴天')).toHaveCount(0)

  await page.getByRole('button', { name: '点歌控制台' }).click()
  const queue = page.getByRole('list', { name: '待播队列' })
  await queue.getByRole('button', { name: '播放 晚安' }).click()
  await expect.poll(() => snapshot?.playing?.music.name).toBe('晚安')
  await obs.reload()
  await expect(obs.getByText('观众 4', { exact: true }).first()).toBeVisible()
  await expect(obs.getByText('待播 1 首')).toBeVisible()
  await expect(obs.getByText('晴天', { exact: true }).first()).toBeVisible()

  emit(2, '撤回')
  emit(4, '换一首')
  await expect
    .poll(() => snapshot)
    .toEqual({
      waiting: [],
      obsTitle: '直播点歌',
      hideWhenEmpty: true,
      maxDisplayCount: 1,
    })
  await Promise.all([obs.waitForResponse('**/api/music-request/get-waiting?*'), obs.reload()])
  await expect(obs.getByText(/^(直播点歌|点歌机)$/)).toHaveCount(0)
  await obs.close()
})

test('OBS now-playing follows desktop playback, pause and seek', async ({ context, page }) => {
  let playback: PlaybackSyncState | undefined
  await page.route('**/api/live-request/playback-state', (route) => {
    playback = route.request().postDataJSON() as PlaybackSyncState
    return route.fulfill({ json: { code: 200, data: playback } })
  })
  const { connect, emit } = await prepareRoomRequests(page, true)
  await connect()
  emit(4, '唱 晚安', { guard: 3 })
  await expect
    .poll(() => playback)
    .toMatchObject({
      source: 'music_request',
      title: '晚安',
      isPlaying: true,
      durationMs: 60000,
    })
  const obs = await context.newPage()
  await obs.routeWebSocket(/\/hub\//, (socket) => socket.close())
  await obs.route('**/api/obs-store/sync/get-state?*', (route) =>
    route.fulfill({
      json: {
        code: 200,
        data: {
          hash: 'now-playing-config',
          changed: true,
          data: JSON.stringify({ config: { source: 'music_request', showProgress: true } }),
        },
      },
    }),
  )
  await obs.route('**/api/music-request/get-waiting?*', (route) =>
    route.fulfill({ json: { code: 200, data: { waiting: [] } } }),
  )
  await obs.route('**/api/live-request/playback-state?*', (route) =>
    route.fulfill({ json: { code: 200, data: playback } }),
  )
  await obs.goto(`${baseUrl()}/obs-store/now-playing?id=42`)
  await expect(obs.getByText('晚安', { exact: true })).toBeVisible()
  const progress = obs.getByRole('progressbar', { name: '播放进度' })
  await expect(progress).toHaveAttribute('aria-valuenow', /^[1-9]\d*$/)

  await page.getByRole('button', { name: '点歌控制台' }).click()
  await page.getByRole('button', { name: '暂停', exact: true }).click()
  await expect.poll(() => playback?.isPlaying).toBe(false)
  const slider = page.getByRole('slider', { name: '播放进度' })
  await slider.press('Home')
  await expect.poll(() => playback?.positionMs).toBe(0)
  await obs.reload()
  await expect(obs.getByText('晚安', { exact: true })).toBeVisible()
  await expect(progress).toHaveAttribute('aria-valuenow', '0')

  emit(4, '换一首')
  await expect.poll(() => playback).toMatchObject({ title: '', isPlaying: false, positionMs: 0 })
  await obs.reload()
  await expect(obs.getByText('暂无播放', { exact: true })).toBeVisible()
  await obs.close()
})

test('desktop updates the shared account library from search results and the song list', async ({
  page,
}) => {
  let songs: Array<AddSongModel & { key: string }> = []
  const insertions: AddSongModel[][] = []
  let deleteAttempts = 0
  let clearCount = 0
  await page.route('**/api/music-request/get', (route) =>
    route.fulfill({ json: { code: 200, data: songs } }),
  )
  await page.route('**/api/song-list/get', (route) =>
    route.fulfill({
      json: {
        code: 200,
        data: [
          { id: 61, from: 1, name: '我的歌单曲目', author: [] },
          { id: 62, from: 1, name: '歌单停用曲目', author: [], isDisabled: true },
        ],
      },
    }),
  )
  await page.route('**/api/music-request/add', (route) => {
    const input = route.request().postDataJSON() as AddSongModel[]
    insertions.push(input)
    const added = input.map((song) => ({ ...song, key: String(song.id) }))
    songs.push(...added)
    return route.fulfill({ json: { code: 200, data: added } })
  })
  await page.route('**/api/music-request/delete', (route) => {
    deleteAttempts++
    if (deleteAttempts === 1) return route.fulfill({ json: { code: 400, message: '曲库暂不可写' } })
    const keys = route.request().postDataJSON() as string[]
    songs = songs.filter((song) => !keys.includes(song.key))
    return route.fulfill({ json: { code: 200, data: keys.length } })
  })
  await page.route('**/api/music-request/clear', (route) => {
    clearCount++
    songs = []
    return route.fulfill({ json: { code: 200 } })
  })

  await page.reload()
  await page.getByPlaceholder('输入歌名或歌手试搜').fill('测试伴奏')
  await page.getByRole('button', { name: '搜索', exact: true }).click()
  await page.getByRole('button', { name: '收录 测试伴奏' }).click()
  const library = page.getByRole('list', { name: '站内闲置曲库' })
  await expect(library).toContainText('测试伴奏')
  expect(insertions[0]).toEqual([
    { id: 42, from: 1, name: '测试伴奏', author: ['测试歌手', '合唱歌手'] },
  ])
  await page.getByRole('button', { name: '从我的歌单同步' }).click()
  await expect(library.getByRole('listitem')).toHaveCount(2)
  await expect(library).toContainText('我的歌单曲目')
  expect(insertions.map((batch) => batch.map((song) => song.id))).toEqual([[42], [61]])

  const remove = library.getByRole('button', { name: '从曲库移除 测试伴奏' })
  await remove.click()
  await expect(page.getByText('曲库暂不可写')).toBeVisible()
  await expect(library).toContainText('测试伴奏')
  await remove.click()
  await expect(library.getByRole('listitem')).toHaveCount(1)
  const clear = page.getByRole('button', { name: '清空曲库', exact: true })
  await clear.click()
  let dialog = page.getByRole('alertdialog')
  await dialog.getByRole('button', { name: '取消' }).click()
  expect(clearCount).toBe(0)
  await clear.click()
  dialog = page.getByRole('alertdialog')
  await dialog.getByRole('button', { name: '清空曲库' }).click()
  await expect(page.getByText('站内闲置曲库暂无可播放曲目')).toBeVisible()
  expect(clearCount).toBe(1)
})

for (const origin of ['native', 'server'] as const) {
  test(`desktop imports selected NetEase playlist tracks using ${origin} resolution`, async ({
    page,
  }) => {
    let serverReads = 0
    let added: AddSongModel[] = []
    await page.route('**/api/song-list/get-netease-list?*', (route) => {
      expect(new URL(route.request().url()).searchParams.get('id')).toBe('5678')
      serverReads++
      return route.fulfill({
        json: {
          code: 200,
          data: [
            { id: 41, name: '已收录曲目', author: [], from: 1 },
            { id: 45, name: '待导入曲目', author: ['原唱'], from: 1 },
            { id: 46, name: '跳过曲目', author: [], from: 1 },
          ],
        },
      })
    })
    await page.route('**/api/music-request/get', (route) =>
      route.fulfill({
        json: {
          code: 200,
          data: [
            { id: 41, name: '已收录曲目', author: [], key: 'stored41', from: 1 },
            ...added.map((song) => ({ ...song, key: String(song.id) })),
          ],
        },
      }),
    )
    await page.route('**/api/music-request/add', (route) => {
      added = route.request().postDataJSON() as AddSongModel[]
      return route.fulfill({ json: { code: 200, data: added } })
    })
    if (origin === 'server')
      await page.evaluate(() => sessionStorage.setItem('fixtureNeteaseRemote', '1'))
    await page.reload()
    const library = page.getByRole('list', { name: '站内闲置曲库' })
    await expect(library).toContainText('已收录曲目')
    await page.getByRole('button', { name: '网易云歌单', exact: true }).click()
    const importDialog = page.getByRole('dialog', { name: '导入网易云歌单' })
    await importDialog
      .getByRole('textbox', { name: '歌单链接或 ID' })
      .fill('https://music.163.com/#/playlist?id=5678')
    await importDialog.getByRole('button', { name: '解析歌单' }).click()
    await expect(importDialog.getByRole('checkbox', { name: '已收录曲目' })).toBeDisabled()
    await importDialog.getByRole('checkbox', { name: '跳过曲目' }).click()
    await importDialog.getByRole('button', { name: '导入所选曲目 (1)' }).click()
    await expect(importDialog).toHaveCount(0)
    await expect(library).toContainText('待导入曲目')
    expect(added).toEqual([
      { id: 45, name: '待导入曲目', author: ['原唱'], from: 1, sourceId: '45' },
    ])
    expect(serverReads).toBe(origin === 'native' ? 0 : 1)
  })
}
