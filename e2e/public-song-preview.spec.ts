import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

function silentWave(seconds: number): Buffer {
  const sampleRate = 8000
  const bytes = seconds * sampleRate * 2
  const wave = Buffer.alloc(44 + bytes)
  wave.write('RIFF', 0)
  wave.writeUInt32LE(bytes + 36, 4)
  wave.write('WAVEfmt ', 8)
  wave.writeUInt32LE(16, 16)
  wave.writeUInt16LE(1, 20)
  wave.writeUInt16LE(1, 22)
  wave.writeUInt32LE(sampleRate, 24)
  wave.writeUInt32LE(sampleRate * 2, 28)
  wave.writeUInt16LE(2, 32)
  wave.writeUInt16LE(16, 34)
  wave.write('data', 36)
  wave.writeUInt32LE(bytes, 40)
  return wave
}

test('public song preview plays real media, keeps playing while minimized, and releases the source', async ({
  page,
}) => {
  const origin = hostUrl()
  const media = silentWave(16)
  await page.route('**/preview-media/*.wav*', (route) => {
    if (new URL(route.request().url()).pathname.endsWith('/missing.wav')) {
      return route.fulfill({ status: 404, body: '' })
    }
    const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range ?? '')
    const headers = { 'accept-ranges': 'bytes' }
    if (!range) return route.fulfill({ body: media, contentType: 'audio/wav', headers })
    const start = Number(range[1])
    const end = range[2] ? Math.min(Number(range[2]), media.length - 1) : media.length - 1
    return route.fulfill({
      status: 206,
      body: media.subarray(start, end + 1),
      contentType: 'audio/wav',
      headers: { ...headers, 'content-range': `bytes ${start}-${end}/${media.length}` },
    })
  })
  await page.route('**/api/**', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const headers = {
      'access-control-allow-origin': request.headers().origin ?? '*',
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': '*',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    let data: unknown = null
    switch (url.pathname) {
      case '/api/user/info':
        data = { id: 42, name: 'preview-fixture' }
        break
      case '/api/song-list/get':
        data = [
          { name: '第一首', from: 1, url: `${origin}/preview-media/first.wav?revision=1` },
          { name: '第二首', from: 0, url: `${origin}/preview-media/second.wav` },
          { name: '失效音频', from: 0, url: `${origin}/preview-media/missing.wav` },
          { name: '外链页面', from: 2, url: 'https://5sing.kugou.com/bz/42.html' },
        ].map((track, index) => ({
          key: String(index),
          id: index + 1,
          author: ['歌手'],
          tags: [],
          ...track,
        }))
        break
      case '/api/song-list/get-netease-lyric':
        data = { lyric: '[00:00.00]测试歌词', tlyric: '[00:00.00]歌词译文' }
        break
    }
    return route.fulfill({ json: { code: 200, data }, headers })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${origin}/@preview-fixture/songs?songTemplate=standard`)
  const byButton = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(page.getByText('外链页面')).toBeVisible()
  await expect(byButton('试听：外链页面')).toHaveCount(0)
  await byButton('可试听').click()
  await expect(page.getByText('外链页面')).toHaveCount(0)
  await byButton('试听：第一首').click()
  const player = page.getByRole('region', { name: '歌单试听播放器' })
  const audio = player.locator('audio')
  const firstAudio = (await audio.elementHandle())!
  await expect(player).toContainText('测试歌词')
  await expect(player).toContainText('歌词译文')
  await expect(byButton('暂停试听')).toBeVisible()
  const seek = player.getByRole('slider', { name: '试听进度' })
  await expect(seek).toBeEnabled()
  await byButton('暂停试听').click()
  await seek.press('End')
  await expect(seek).toHaveValue('16')
  await expect
    .poll(() => audio.evaluate((element) => (element as HTMLAudioElement).currentTime))
    .toBeGreaterThan(14)
  await seek.press('Home')
  await byButton('播放试听').click()
  await expect(byButton('暂停试听')).toBeVisible()
  const volume = player.getByRole('slider', { name: '试听音量' })
  await volume.press('ArrowLeft')
  await expect
    .poll(() => audio.evaluate((element) => (element as HTMLAudioElement).volume))
    .toBe(0.99)
  const before = await audio.evaluate((element) => (element as HTMLAudioElement).currentTime)
  await byButton('收起播放器').click()
  await expect(seek).toBeHidden()
  await expect
    .poll(() => audio.evaluate((element) => (element as HTMLAudioElement).currentTime))
    .toBeGreaterThan(before)
  await byButton('展开播放器').click()
  await expect(seek).toBeVisible()
  await byButton('试听：第二首').click()
  await expect(player).toContainText('第二首')
  await expect(byButton('暂停试听')).toBeVisible()
  expect(
    await firstAudio.evaluate((element) => ({
      paused: (element as HTMLAudioElement).paused,
      source: element.getAttribute('src'),
    })),
  ).toEqual({ paused: true, source: null })
  const secondAudio = (await audio.elementHandle())!
  await byButton('关闭试听').click()
  await expect(player).toHaveCount(0)
  expect(
    await secondAudio.evaluate((element) => ({
      paused: (element as HTMLAudioElement).paused,
      source: element.getAttribute('src'),
    })),
  ).toEqual({ paused: true, source: null })
  await byButton('试听：失效音频').click()
  await expect(player.getByRole('alert')).toHaveText('音频加载失败，请检查音频链接')
})
