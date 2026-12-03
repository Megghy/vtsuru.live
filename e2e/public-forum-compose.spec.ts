import { expect, test } from '@playwright/test'

import { ForumUserLevels } from '../packages/api/src/generated/model/forumUserLevels'
import { serveBuiltHosts } from './fixtures/hosts'

const getBaseUrl = serveBuiltHosts(test)
const owner = { id: 42, name: 'sample' }
const image = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jLz0AAAAASUVORK5CYII=',
  'base64',
)
const imageUrl = 'https://fixtures.invalid/vtsuru/objects/picture?fid=7'
const firstDraftKey = 'vtsuru:forum-topic:101:42'

test('restores formatted forum drafts, isolates accounts and clears only after successful publish', async ({
  page,
}, testInfo) => {
  const posts: { token?: string; owner: number; title: string; content: string }[] = []
  const uploads: string[] = []
  await page.addInitScript(() => {
    if (!localStorage.getItem('vtsuru:cookie'))
      localStorage.setItem(
        'vtsuru:cookie',
        JSON.stringify({ cookie: 'forum-author-one', refreshDate: Date.now() }),
      )
    Object.assign(window, {
      Cap: class {
        async solve() {
          return { token: 'forum-captcha' }
        }
      },
    })
  })
  await page.route(
    (url) => url.hostname === 'rsms.me' || url.hostname === 'fonts.bunny.net',
    (route) => route.abort(),
  )
  await page.route(imageUrl, (route) => route.fulfill({ body: image, contentType: 'image/png' }))
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const headers = request.headers()
    const ok = (data: unknown) => route.fulfill({ json: { code: 200, data } })
    switch (new URL(request.url()).pathname) {
      case '/api/user/info':
        return ok(owner)
      case '/api/account/self':
        return ok({ id: headers.authorization === 'Bearer forum-author-two' ? 102 : 101 })
      case '/api/forum/get-forum':
        return ok({
          owner,
          name: '粉丝讨论区',
          level: ForumUserLevels.Member,
          topicCount: 0,
          settings: {
            allowedViewerLevel: ForumUserLevels.Member,
            requireApply: true,
            allowPost: true,
            allowedPostLevel: ForumUserLevels.Member,
          },
        })
      case '/api/forum/get-topics':
      case '/api/forum/get-comments':
        return route.fulfill({ json: { code: 200, data: [], total: 0, more: false } })
      case '/api/files/upload':
        expect(headers.authorization).toBe('Bearer forum-author-one')
        uploads.push(request.postData() ?? '')
        return ok([{ id: 7, name: 'picture.png', path: imageUrl }])
      case '/api/forum/post-topic': {
        expect(headers.authorization).toBe('Bearer forum-author-one')
        posts.push({ token: headers.turnstile, ...request.postDataJSON() })
        if (posts.length === 1) return route.fulfill({ json: { code: 403, message: '请重新验证' } })
        return ok({ id: 81 })
      }
      case '/api/forum/get-topic':
        return ok({
          id: 81,
          title: posts.at(-1)?.title,
          content: posts.at(-1)?.content,
          user: owner,
          createAt: 1_780_000_000,
          viewCount: 0,
          commentCount: 0,
          likeCount: 0,
        })
      default:
        return ok(null)
    }
  })

  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${getBaseUrl()}/@sample/forum`)
  const dialog = page.getByRole('dialog', { name: '发布新话题' })
  const title = dialog.getByRole('textbox', { name: '话题标题' })
  const body = dialog.getByRole('textbox', { name: '正文内容' })
  const publish = dialog.getByRole('button', { name: '发布话题' })
  const open = () => page.getByRole('button', { name: '发布话题' }).click()
  await open()
  await title.fill('格式化话题')
  await expect(body).toBeVisible()
  await body.press('Control+b')
  await body.pressSequentially('加粗正文')
  await expect(body.locator('strong')).toHaveText('加粗正文')
  await dialog
    .getByLabel('图片文件')
    .setInputFiles({ name: 'picture.png', mimeType: 'image/png', buffer: image })
  await expect(body.getByRole('img', { name: 'picture.png' })).toHaveAttribute('src', imageUrl)
  expect(uploads).toHaveLength(1)
  expect(uploads[0]).toContain('filename="picture.png"')
  expect(uploads[0]).toContain('name="store"\r\n\r\nforum')
  await expect.poll(() => dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('forum-composer-mobile.png') })
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), firstDraftKey))
    .toContain('<strong>加粗正文</strong>')
  await page.reload()
  await open()
  await expect(title).toHaveValue('格式化话题')
  await expect(body.locator('strong')).toHaveText('加粗正文')
  await expect(body.getByRole('img')).toBeVisible()

  async function switchAccount(cookie: string) {
    await page.evaluate((cookie) => {
      const payload = { cookie, refreshDate: Date.now() }
      localStorage.setItem('vtsuru:cookie', JSON.stringify(payload))
      const bus = new BroadcastChannel('vtsuru:auth')
      bus.postMessage({ type: 'cookie-updated', payload, sentAt: Date.now() })
      bus.close()
    }, cookie)
    await expect(dialog).toHaveCount(0)
    await open()
  }

  await switchAccount('forum-author-two')
  await expect(title).toHaveValue('')
  await expect(body).toHaveText('')
  await switchAccount('forum-author-one')
  await expect(title).toHaveValue('格式化话题')
  await publish.click()
  await expect(dialog.getByText('请重新验证')).toBeVisible()
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), firstDraftKey))
    .toContain('加粗正文')
  await publish.click()
  await expect(page).toHaveURL(/\/forum\/topic\/81$/)
  await expect(page.getByRole('heading', { name: '格式化话题' })).toBeVisible()
  expect(posts).toHaveLength(2)
  expect(posts[1]).toMatchObject({ owner: 42, title: '格式化话题', token: 'forum-captcha' })
  expect(posts[1]?.content).toContain('<strong>加粗正文</strong>')
  expect(posts[1]?.content).toContain(imageUrl)
  expect(await page.evaluate((key) => localStorage.getItem(key), firstDraftKey)).toBeNull()
})
