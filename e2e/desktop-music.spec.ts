import { expect, test } from '@playwright/test'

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
            case 'get_local_music_dirs':
              return ['C:\\Music']
            case 'host_scan_authorized_dirs':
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
              return (args.query as { scope?: string; fileId?: string; fingerprint?: string })
                .scope === 'music' &&
                (args.query as { fileId?: string }).fileId === 'local-01' &&
                (args.query as { fingerprint?: string }).fingerprint === 'fixture-fingerprint'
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

  await page.getByRole('button', { name: '清空' }).click()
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
