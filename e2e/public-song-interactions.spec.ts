import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

const tracks = [
  { key: 'moon', name: '夜色月光' },
  { key: 'stars', name: '夜色星空' },
  { key: 'rain', name: '雨后' },
  { key: 'paused', name: '夜色停唱', isDisabled: true },
]

test('public song favorites retain the Vue store and random draws respect filters', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.route('**/api/**', async (route) => {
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
    if (url.pathname === '/api/user/info') {
      const other = url.searchParams.toString().includes('other-fixture')
      data = { id: other ? 43 : 42, name: other ? 'other-fixture' : 'favorites-fixture' }
    }
    if (url.pathname === '/api/song-list/get') {
      data = tracks.map((track, id) => ({ id, from: 0, author: ['测试歌手'], tags: [], ...track }))
    }
    if (url.pathname === '/api/live-request/get-active-and-settings') {
      data = {
        songs: [],
        setting: { allowFromWeb: true, allowAnonymousFromWeb: true, orderPrefix: '点唱' },
      }
    }
    return route.fulfill({ json: { code: 200, data }, headers })
  })
  const songUrl = `${hostUrl()}/@favorites-fixture/songs?songTemplate=standard`
  await page.goto(songUrl)
  const favoritesKey = 'SongList.FavoritesByOwner'
  await page.evaluate(async (key) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('vtsuru.live')
      request.onupgradeneeded = () => request.result.createObjectStore('kv')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        const tx = db.transaction('kv', 'readwrite')
        tx.objectStore('kv').put(JSON.stringify({ 42: ['moon'], 43: ['rain'] }), key)
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onabort = () => reject(tx.error)
      }
    })
  }, favoritesKey)
  await page.reload()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(button('取消收藏：夜色月光')).toHaveAttribute('aria-pressed', 'true')
  await button('收藏：夜色星空').click()
  await expect(button('取消收藏：夜色星空')).toBeVisible()
  await button('我的收藏').click()
  await expect(button('我的收藏')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('夜色月光', { exact: true })).toBeVisible()
  await expect(page.getByText('雨后', { exact: true })).toHaveCount(0)
  const draw = button('随机抽歌')
  await draw.click()
  const result = page.getByRole('dialog', { name: '随机抽选结果' })
  const songName = result.getByText(/^夜色(月光|星空)$/)
  const first = await songName.innerText()
  await result.getByRole('button', { name: '重新抽选' }).click()
  await expect(songName).not.toHaveText(first)
  const next = await songName.innerText()
  await result.getByRole('button', { name: '复制点歌指令' }).click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(`点唱 ${next}`)
  await result.getByRole('button', { name: '在线点歌' }).click()
  await expect(page.getByRole('dialog', { name: '确认在线点歌' })).toContainText(next)
  await page.keyboard.press('Escape')

  const search = page.getByRole('textbox', { name: '搜索歌单' })
  await search.fill('星空')
  await draw.click()
  await expect(result.getByText('夜色星空')).toBeVisible()
  await expect(result.getByRole('button', { name: '重新抽选' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await button('我的收藏').click()
  await search.fill('停唱')
  await expect(page.getByText('夜色停唱', { exact: true })).toBeVisible()
  await expect(draw).toBeDisabled()

  await page.reload()
  await expect(search).toHaveValue('停唱')
  await search.clear()
  await expect(button('取消收藏：夜色星空')).toBeVisible()
  await button('取消收藏：夜色月光').click()
  await expect(button('收藏：夜色月光')).toBeVisible()
  await page.goto(`${hostUrl()}/@other-fixture/songs`)
  await button('我的收藏').click()
  await expect(page.getByText('雨后', { exact: true })).toBeVisible()
  await expect(page.getByText('夜色星空', { exact: true })).toHaveCount(0)
  await page.goto(songUrl)
  await expect(button('收藏：夜色月光')).toBeVisible()
})
