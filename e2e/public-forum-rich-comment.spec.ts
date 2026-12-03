import { expect, test } from '@playwright/test'

import { ForumUserLevels } from '../packages/api/src/generated/model/forumUserLevels'
import { serveBuiltHosts } from './fixtures/hosts'

const getBaseUrl = serveBuiltHosts(test)
const owner = { id: 42, name: 'sample' }
const image = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jLz0AAAAASUVORK5CYII=',
  'base64',
)
const imageUrl = 'https://fixtures.invalid/vtsuru/objects/comment?fid=7'

test('posts formatted comments with images, enforces the HTML limit and retains rejected drafts', async ({
  page,
}) => {
  const posts: { topic: number; content: string; token?: string }[] = []
  const uploads: string[] = []
  const uploadGate = Promise.withResolvers<void>()
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'forum-comment-author', refreshDate: Date.now() }),
    )
    Object.assign(window, {
      Cap: class {
        async solve() {
          return { token: 'forum-comment-captcha' }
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
    const ok = (data: unknown) => route.fulfill({ json: { code: 200, data } })
    switch (new URL(request.url()).pathname) {
      case '/api/user/info':
        return ok(owner)
      case '/api/account/self':
        return ok(owner)
      case '/api/forum/get-forum':
        return ok({
          owner,
          name: '粉丝讨论区',
          level: ForumUserLevels.Member,
          settings: { allowedViewerLevel: ForumUserLevels.Member },
        })
      case '/api/forum/get-topic':
        return ok({
          id: 81,
          title: '话题',
          content: '<p>正文</p>',
          user: owner,
          createAt: 1780000000,
          viewCount: 0,
          likeCount: 0,
          commentCount: posts.length < 2 ? 0 : 1,
        })
      case '/api/forum/get-comments': {
        const data =
          posts.length < 2
            ? []
            : [
                {
                  id: 14,
                  user: owner,
                  sendAt: 1780000000,
                  content: posts[1]?.content,
                  replies: [],
                  likeCount: 0,
                  isLiked: false,
                  isDeleted: false,
                },
              ]
        return route.fulfill({ json: { code: 200, data, total: data.length, more: false } })
      }
      case '/api/files/upload':
        expect(request.headers().authorization).toBe('Bearer forum-comment-author')
        uploads.push(request.postData() ?? '')
        await uploadGate.promise
        return ok([{ path: imageUrl, name: 'comment.png' }])
      case '/api/forum/post-comment':
        expect(request.headers().authorization).toBe('Bearer forum-comment-author')
        posts.push({ ...request.postDataJSON(), token: request.headers().turnstile })
        return posts.length === 1
          ? route.fulfill({ json: { code: 403, message: '请重新验证评论' } })
          : ok({ id: 14 })
      default:
        return ok(null)
    }
  })

  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${getBaseUrl()}/@sample/forum/topic/81`)
  const editor = page.getByRole('textbox', { name: '评论内容' })
  const submit = page.getByRole('button', { name: '发表评论' })
  await expect(editor).toBeVisible()
  await expect(submit).toBeDisabled()
  await editor.fill('文'.repeat(1994))
  await expect(page.getByText('评论正文（含格式）不能超过 2000 字符')).toBeVisible()
  await expect(submit).toBeDisabled()
  expect(posts).toHaveLength(0)
  await editor.fill('')
  await editor.press('Control+b')
  await editor.pressSequentially('加粗评论')
  await page
    .getByLabel('图片文件')
    .setInputFiles({ name: 'comment.png', mimeType: 'image/png', buffer: image })
  await expect(submit).toBeDisabled()
  uploadGate.resolve()
  await expect(editor.getByRole('img', { name: 'comment.png' })).toHaveAttribute('src', imageUrl)
  expect(uploads).toHaveLength(1)
  expect(uploads[0]).toContain('name="store"\r\n\r\nforum')
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true)

  await submit.click()
  await expect(page.getByText('请重新验证评论')).toBeVisible()
  await expect(editor.locator('strong')).toHaveText('加粗评论')
  await expect(editor.getByRole('img')).toBeVisible()
  await submit.click()
  await expect(page.getByText('评论已发布')).toBeVisible()
  await expect(editor).toHaveText('')
  await expect(editor.getByRole('img')).toHaveCount(0)
  await expect(page.locator('strong', { hasText: '加粗评论' })).toBeVisible()
  expect(posts).toHaveLength(2)
  expect(posts[1]).toMatchObject({ topic: 81, token: 'forum-comment-captcha' })
  expect(posts[1]?.content).toContain('<strong>加粗评论</strong>')
  expect(posts[1]?.content).toContain(imageUrl)
})
