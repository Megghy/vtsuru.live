import { readFile } from 'node:fs/promises'

import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const hostUrl = serveBuiltHosts(test)

test('question box exposes tagged QR exports and a public OBS source', async ({
  page,
  context,
}) => {
  const origin = hostUrl()
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.route('**/*', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin === origin) return route.continue()
    if (url.pathname !== '/api/qa/get-current-and-settings') return route.abort()
    const headers = {
      'access-control-allow-origin': origin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-headers': '*',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    return route.fulfill({
      headers,
      json: {
        code: 200,
        message: null,
        data: {
          question: { id: 1, question: { message: '当前投屏提问' }, sender: { name: '观众' } },
          setting: {},
        },
      },
    })
  })
  await page.goto(`${origin}/manage/question-box`)
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await page.getByRole('button', { name: '分享提问箱', exact: true }).click()
  const share = page.getByRole('dialog', { name: '分享我的提问箱' })
  const qr = share.getByRole('img', { name: '提问箱二维码' })
  await expect(qr).toHaveAttribute('src', /^data:image\/png/)
  const defaultCode = await qr.getAttribute('src')
  await share.getByRole('combobox', { name: '附加话题' }).click()
  await page.getByRole('option', { name: '#歌回', exact: true }).click()
  await expect(share.getByRole('textbox', { name: '分享链接' })).toHaveValue(
    `${origin}/@demo/question-box?tag=${encodeURIComponent('歌回')}`,
  )
  await expect(qr).not.toHaveAttribute('src', defaultCode!)
  for (const [label, filename] of [
    ['保存二维码', 'vtsuru-提问箱二维码-demo.png'],
    ['保存分享图', 'vtsuru-提问箱-demo.png'],
  ]) {
    const ready = page.waitForEvent('download')
    await share.getByRole('button', { name: label }).click()
    const download = await ready
    expect(download.suggestedFilename()).toBe(filename)
    const png = await readFile((await download.path())!)
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  }
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'OBS 组件', exact: true }).click()
  const obs = page.getByRole('dialog', { name: 'OBS 提问展示' })
  const source = `${origin}/obs/question-display?id=10001`
  await expect(obs.getByRole('textbox', { name: '浏览器源链接' })).toHaveValue(source)
  await expect(obs.frameLocator('iframe').getByText('当前投屏提问')).toBeVisible()
  await obs.getByRole('button', { name: '复制链接' }).click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(source)
  await obs.getByRole('button', { name: '打开投屏控制台' }).click()
  await expect(page).toHaveURL(/\/question-display$/)
})
