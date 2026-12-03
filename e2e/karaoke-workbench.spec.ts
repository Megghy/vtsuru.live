import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'
import { silentWave } from './fixtures/media'

const hostUrl = serveBuiltHosts(test)

test('karaoke plays accompaniment and sends the adjusted lyric timeline to OBS', async ({
  page,
}, testInfo) => {
  const origin = hostUrl()
  const accompaniment = silentWave(20)
  const song = {
    name: '演唱曲目',
    id: 25,
    key: 'fixture-song',
    from: 1,
    author: ['演唱者'],
    lyricOffsetMs: 1500,
    keyShiftSemitones: -2,
    instrumentalUrl: `${origin}/test-accompaniment/bound.wav`,
  }
  const item = { id: 7, songName: song.name, status: 1, from: 0, song, createAt: Date.now() }
  const lyrics = {
    lrc: '[00:00.00]第一句歌词\n[00:06.00]第二句歌词\n[00:10.00]第三句歌词',
    tlyric: '[00:06.00]第二句翻译',
  }
  const writes: {
    requestId: number
    source: string
    positionMs: number
    isPlaying: boolean
    lyricOffsetMs: number
    keyShiftSemitones: number
  }[] = []
  const resolves: string[] = []
  const parts: string[] = []
  const rpcCalls: unknown[] = []
  const songUpdates: { key: string; song: Record<string, unknown> }[] = []
  await page.addInitScript(() => {
    navigator.mediaDevices.enumerateDevices = async () => [
      {
        deviceId: 'fixture-output',
        groupId: '',
        kind: 'audiooutput',
        label: '测试输出',
        toJSON: () => ({}),
      },
    ]
    const addModule = AudioWorklet.prototype.addModule
    AudioWorklet.prototype.addModule = async function (url, options) {
      await addModule.call(this, url, options)
      document.documentElement.dataset.karaokeWorklet = String(url)
    }
    const nativeWorklet = window.AudioWorkletNode
    window.AudioWorkletNode = class extends nativeWorklet {
      constructor(context: BaseAudioContext, name: string, options?: AudioWorkletNodeOptions) {
        super(context, name, options)
        if (name.includes('soundtouch'))
          Object.defineProperty(window, 'karaokeTestNode', { value: this, configurable: true })
      }
    }
    const outputs: string[] = []
    Object.defineProperty(window, 'karaokeTestOutputs', { value: outputs })
    Object.defineProperty(HTMLMediaElement.prototype, 'setSinkId', {
      value: async (id: string) => {
        outputs.push(`element:${id}`)
      },
    })
    Object.defineProperty(AudioContext.prototype, 'setSinkId', {
      value: async (id: string) => {
        outputs.push(`context:${id}`)
      },
    })
  })
  await page.route('http://127.0.0.1:29304/health', (route) =>
    route.fulfill({
      json: { rpc: true, version: '99.0.0' },
      headers: { 'access-control-allow-origin': '*' },
    }),
  )
  await page.routeWebSocket('ws://127.0.0.1:29304/rpc', (socket) => {
    socket.onMessage((message) => {
      const { m, a, i } = JSON.parse(String(message))
      rpcCalls.push([m, a])
      const results: Record<string, unknown> = {
        fsGetAuthorizedDirs: ['C:/Fixture/Music'],
        fsScanAuthorizedDirs: [
          { dirRoot: 'C:/Fixture/Music', relativePath: '伴奏/演唱者 - 演唱曲目桌面.wav' },
        ],
        fsResolveFileUrl: `${origin}/test-accompaniment/desktop.wav`,
      }
      socket.send(JSON.stringify({ t: 's', i, r: results[m] }))
    })
  })
  await page.route('**/test-accompaniment/*.wav', (route) => {
    const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range ?? '')
    const headers = { 'accept-ranges': 'bytes' }
    if (!range) return route.fulfill({ contentType: 'audio/wav', body: accompaniment, headers })
    const start = Number(range[1])
    const end = range[2]
      ? Math.min(Number(range[2]), accompaniment.length - 1)
      : accompaniment.length - 1
    return route.fulfill({
      status: 206,
      body: accompaniment.subarray(start, end + 1),
      contentType: 'audio/wav',
      headers: { ...headers, 'content-range': `bytes ${start}-${end}/${accompaniment.length}` },
    })
  })
  await page.route('**/api/**', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const headers = {
      'access-control-allow-origin': origin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': '*',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    let data: unknown = null
    switch (url.pathname) {
      case '/api/account/self':
        data = { id: 42, name: 'karaoke-fixture', settings: { enableFunctions: ['SongRequest'] } }
        break
      case '/api/live-request/get-all':
      case '/api/live-request/get-active':
        data = [item]
        break
      case '/api/live-request/get-active-and-settings':
        data = { songs: [item], setting: { sortType: 2 } }
        break
      case '/api/music/lyric':
        data = lyrics
        break
      case '/api/music/search-instrumental':
        data = [
          { ...song, name: '检索伴奏', sourceId: 'search-id' },
          { ...song, id: 26, from: 4, name: '分 P 视频', sourceId: 'BV1ab1234567' },
        ]
        break
      case '/api/music/bilibili-pages':
        parts.push(url.searchParams.get('bvid') ?? '')
        data = [{ cid: 888, page: 2, part: '纯伴奏', durationMs: 20_000 }]
        break
      case '/api/music/resolve':
        resolves.push(url.searchParams.get('sourceId') ?? '')
        data = {
          requiresHeaders: false,
          playableUrl: `${origin}/test-accompaniment/${resolves.at(-1) === 'search-id' ? 'search' : 'bilibili'}.wav`,
        }
        break
      case '/api/song-list/update': {
        const update = request.postDataJSON()
        songUpdates.push(update)
        data = { ...song, ...update.song }
        break
      }
      case '/api/live-request/playback-state':
        if (request.method() === 'POST') writes.push(request.postDataJSON())
        data = writes.at(-1) ?? null
        break
    }
    return route.fulfill({ headers, json: { code: 200, message: null, data } })
  })
  await page.goto(`${origin}/manage/live-request?token=local-karaoke-fixture`, {
    waitUntil: 'domcontentloaded',
  })
  const offset = page.getByRole('textbox', { name: '歌词偏移（毫秒）' })
  await expect(offset).toHaveValue(/1.?500/)
  const pitch = page.getByRole('textbox', { name: '升降调（半音）' })
  await expect(pitch).toHaveValue('-2')
  await page.getByRole('button', { name: '输出设备' }).click()
  await page.getByRole('combobox', { name: '伴奏输出设备' }).click()
  await page.getByRole('option', { name: '测试输出' }).click()
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('karaoke.deviceId')))
    .toBe('fixture-output')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '播放 演唱曲目（已绑定）' }).click()
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.karaokeWorklet))
    .toMatch(/soundtouch-processor.+\.js$/)
  const workletPitch = () =>
    page.evaluate(
      () =>
        (
          window as unknown as { karaokeTestNode: AudioWorkletNode }
        ).karaokeTestNode?.parameters.get('pitchSemitones')?.value,
    )
  await expect.poll(workletPitch).toBe(-2)
  expect(
    await page.evaluate(
      () => (window as unknown as { karaokeTestOutputs: string[] }).karaokeTestOutputs,
    ),
  ).toContain('context:fixture-output')
  const audio = page.locator('audio[src]')
  await expect
    .poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime))
    .toBeGreaterThan(0)
  await expect
    .poll(() =>
      writes.some(
        (state) =>
          state.isPlaying && state.lyricOffsetMs === 1500 && state.keyShiftSemitones === -2,
      ),
    )
    .toBe(true)
  await page.getByRole('button', { name: '搜索', exact: true }).click()
  await page.getByRole('button', { name: '播放 检索伴奏' }).click()
  await expect(audio).toHaveAttribute('src', /search\.wav$/)
  expect(resolves).toEqual(['search-id'])
  await page.getByRole('button', { name: '分 P', exact: true }).click()
  await page.getByRole('button', { name: 'P2 纯伴奏' }).click()
  await expect(audio).toHaveAttribute('src', /bilibili\.wav$/)
  expect(parts).toEqual(['BV1ab1234567'])
  expect(resolves).toEqual(['search-id', 'BV1ab1234567:888'])
  await page.getByRole('button', { name: '桌面伴奏目录' }).click()
  await expect(page.getByText('已索引 1 首伴奏')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '播放 演唱曲目桌面' }).click()
  await expect(audio).toHaveAttribute('src', /desktop\.wav$/)
  expect(rpcCalls).toContainEqual(['fsScanAuthorizedDirs', ['music']])
  expect(rpcCalls).toContainEqual([
    'fsResolveFileUrl',
    [{ scope: 'music', relativePath: '伴奏/演唱者 - 演唱曲目桌面.wav' }],
  ])
  await page
    .locator('input[aria-label="选择本地伴奏"]')
    .setInputFiles({ name: 'local.wav', mimeType: 'audio/wav', buffer: accompaniment })
  await expect(audio).toHaveAttribute('src', /^blob:/)
  await page.getByRole('button', { name: '暂停伴奏' }).click()
  await pitch.fill('3')
  await pitch.press('Tab')
  await expect.poll(workletPitch).toBe(3)
  await offset.fill('0')
  await offset.press('Tab')
  const second = page.getByRole('button', { name: /第二句歌词/ })
  await second.click()
  await expect(second).toHaveAttribute('aria-current', 'true')
  await expect
    .poll(() => writes.at(-1))
    .toMatchObject({
      requestId: 7,
      source: 'karaoke',
      positionMs: 6000,
      isPlaying: false,
      lyricOffsetMs: 0,
      keyShiftSemitones: 3,
    })
  await page.screenshot({ path: testInfo.outputPath('karaoke-workbench.png') })
  await page.getByRole('tab', { name: 'OBS 舞台预览' }).click()
  await page.getByRole('button', { name: '同步歌词', exact: true }).click()
  await expect(page.frameLocator('iframe').getByText('第二句歌词')).toHaveClass(/font-bold/)
  await page.getByRole('tab', { name: '实时队列' }).click()
  await expect(audio).toHaveAttribute('src', /^blob:/)
  await expect(second).toHaveAttribute('aria-current', 'true')
  await page.getByRole('button', { name: '保存到常驻歌单' }).click()
  await expect(page.getByText('已保存到常驻歌单')).toBeVisible()
  expect(songUpdates).toMatchObject([
    {
      key: 'fixture-song',
      song: {
        name: '演唱曲目',
        author: ['演唱者'],
        instrumentalUrl: `${origin}/test-accompaniment/bound.wav`,
        lyricOffsetMs: 0,
        keyShiftSemitones: 3,
        keyShift: '+3',
      },
    },
  ])
})

test('retrying a failed karaoke request link reuses the song already saved', async ({ page }) => {
  const origin = hostUrl()
  const item = { id: 77, songName: '尚未收录的曲目', status: 1, from: 0, createAt: Date.now() }
  const created = {
    id: 0,
    key: 'created-song',
    from: 0,
    author: [],
    name: item.songName,
    lyricOffsetMs: 0,
  }
  const inserted: unknown[] = []
  const linked: unknown[] = []
  await page.route('**/api/**', (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    const headers = {
      'access-control-allow-origin': origin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': '*',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    let data: unknown = null
    switch (pathname) {
      case '/api/account/self':
        data = { id: 42, name: 'karaoke-fixture', settings: {} }
        break
      case '/api/live-request/get-all':
        data = [item]
        break
      case '/api/song-list/add':
        inserted.push(request.postDataJSON())
        data = [created]
        break
      case '/api/song-list/update':
        data = created
        break
      case '/api/live-request/update-item':
        linked.push(request.postDataJSON())
        if (linked.length === 1)
          return route.fulfill({
            headers,
            json: { code: 400, message: '绑定暂时失败', data: null },
          })
        data = { ...item, song: created }
        break
    }
    return route.fulfill({ headers, json: { code: 200, message: null, data } })
  })
  await page.goto(`${origin}/manage/live-request?token=local-karaoke-fixture`, {
    waitUntil: 'domcontentloaded',
  })
  await page.getByRole('button', { name: '保存到常驻歌单' }).click()
  await expect(page.getByText('曲目已加入歌单，绑定点播失败：绑定暂时失败')).toBeVisible()
  await page.getByRole('button', { name: '重试绑定点播' }).click()
  await expect(page.getByText('已保存到常驻歌单')).toBeVisible()
  expect(inserted).toMatchObject([[{ name: item.songName, lyricOffsetMs: 0 }]])
  expect(linked).toEqual(
    Array.from({ length: 2 }, () => ({
      id: item.id,
      songListKey: created.key,
      clearSongListKey: false,
    })),
  )
})
