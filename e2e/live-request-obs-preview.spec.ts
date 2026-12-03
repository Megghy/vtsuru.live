import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

test('live request preview loads all OBS sources and copies the configured URL', async ({
  page,
  context,
}, testInfo) => {
  const origin = hostUrl()
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const queue = { id: 1, songName: '正在唱的歌', status: 1, from: 0, createAt: 1700000000000 }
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
        data = { id: 42, name: 'test-live-request', settings: {} }
        break
      case '/api/live-request/get-active-and-settings':
        data = {
          songs: [queue, { ...queue, id: 2, status: 0, songName: '待唱的歌' }],
          setting: { sortType: 2 },
        }
        break
      case '/api/live-request/get-today':
        data = { songs: [{ ...queue, songName: '完成的歌', status: 2 }], setting: { sortType: 2 } }
        break
      case '/api/live-request/playback-state':
        data = {
          source: 'karaoke',
          title: queue.songName,
          positionMs: 1700,
          durationMs: 9999,
          lrc: '[00:00.00]ひかり\n[00:03.00]あした',
          tlyric: '[00:00.00]光',
          romalrc: '[00:00.00]hikari',
        }
        break
    }
    return route.fulfill({ headers, json: { code: 200, message: null, data } })
  })
  await page.goto(`${origin}/manage/live-request?token=local-preview-fixture`, {
    waitUntil: 'domcontentloaded',
  })
  await page.getByRole('tab', { name: 'OBS 舞台预览' }).click()
  const panel = page.getByRole('tabpanel', { name: 'OBS 舞台预览' })
  const source = panel.getByRole('textbox', { name: '浏览器源链接' })
  await expect(panel.frameLocator('iframe').getByText('待唱的歌').first()).toBeVisible()
  await expect(source).toHaveValue(`${origin}/obs/live-request?id=42&style=glass`)
  await panel.getByRole('combobox', { name: 'OBS 样式' }).click()
  await page.getByRole('option', { name: '纯透明' }).click()
  await panel.getByRole('combobox', { name: '预览背景' }).click()
  await page.getByRole('option', { name: '网格' }).click()
  await expect(source).toHaveValue(`${origin}/obs/live-request?id=42&style=transparent`)
  await panel.getByRole('button', { name: '今日已唱', exact: true }).click()
  await expect(panel.frameLocator('iframe').getByText('完成的歌').first()).toBeVisible()
  const speed = panel.getByRole('textbox', { name: '滚动轮播速度' })
  await speed.fill('2')
  await speed.press('Tab')
  await expect(source).toHaveValue(
    `${origin}/obs/live-request-today?id=42&style=transparent&speed=2`,
  )
  await panel.getByRole('button', { name: '同步歌词', exact: true }).click()
  const lyric = panel.frameLocator('iframe')
  await expect(lyric.getByText('ひかり')).toBeVisible()
  await expect(lyric.getByText('光', { exact: true })).toBeVisible()
  await panel.getByRole('switch', { name: '显示日语罗马音' }).click()
  await panel.getByRole('switch', { name: '显示双语翻译' }).click()
  await expect(lyric.getByText('hikari', { exact: true })).toBeVisible()
  await expect(lyric.getByText('光', { exact: true })).toHaveCount(0)
  const lyricUrl = `${origin}/obs/live-request-lyric?id=42&style=transparent&showRomaji=1&showTranslation=0`
  await expect(source).toHaveValue(lyricUrl)
  await expect(panel.getByRole('button', { name: '新窗口预览' })).toHaveAttribute('href', lyricUrl)
  await panel.getByRole('button', { name: '复制链接' }).click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(lyricUrl)
  await page.screenshot({ path: testInfo.outputPath('live-request-obs-desktop.png') })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.screenshot({ path: testInfo.outputPath('live-request-obs-mobile.png') })
})
