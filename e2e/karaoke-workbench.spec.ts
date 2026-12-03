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
  }[] = []
  const resolves: string[] = []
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
        data = [{ ...song, name: '检索伴奏', sourceId: 'search-id' }]
        break
      case '/api/music/resolve':
        resolves.push(url.searchParams.get('sourceId') ?? '')
        data = { requiresHeaders: false, playableUrl: `${origin}/test-accompaniment/search.wav` }
        break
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
  await page.getByRole('button', { name: '播放 演唱曲目（已绑定）' }).click()
  const audio = page.locator('audio')
  await expect
    .poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime))
    .toBeGreaterThan(0)
  await expect
    .poll(() => writes.some((state) => state.isPlaying && state.lyricOffsetMs === 1500))
    .toBe(true)
  await page.getByRole('button', { name: '搜索', exact: true }).click()
  await page.getByRole('button', { name: '播放 检索伴奏' }).click()
  await expect(audio).toHaveAttribute('src', /search\.wav$/)
  expect(resolves).toEqual(['search-id'])
  await page
    .locator('input[aria-label="选择本地伴奏"]')
    .setInputFiles({ name: 'local.wav', mimeType: 'audio/wav', buffer: accompaniment })
  await expect(audio).toHaveAttribute('src', /^blob:/)
  await page.getByRole('button', { name: '暂停伴奏' }).click()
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
    })
  await page.screenshot({ path: testInfo.outputPath('karaoke-workbench.png') })
  await page.getByRole('tab', { name: 'OBS 舞台预览' }).click()
  await page.getByRole('button', { name: '同步歌词', exact: true }).click()
  await expect(page.frameLocator('iframe').getByText('第二句歌词')).toHaveClass(/font-bold/)
  await page.getByRole('tab', { name: '实时队列' }).click()
  await expect(audio).toHaveAttribute('src', /^blob:/)
  await expect(second).toHaveAttribute('aria-current', 'true')
})
