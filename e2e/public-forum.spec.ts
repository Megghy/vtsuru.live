import { expect, test, type Page } from '@playwright/test'

import { ForumUserLevels } from '../packages/api/src/generated/model/forumUserLevels'
import { serveBuiltHosts } from './fixtures/hosts'

const getBaseUrl = serveBuiltHosts(test)
const token = 'fixture-forum-user'
const owner = { id: 42, name: 'sample' }
const topic = {
  id: 81,
  title: '会员话题',
  user: owner,
  createAt: 1_780_000_000,
  viewCount: 8,
  commentCount: 1,
  likeCount: 2,
  content: '<p>话题正文</p>',
}

async function changeForumSession(page: Page, signedIn: boolean) {
  await page.evaluate(
    ({ signedIn, token }) => {
      const auth = new BroadcastChannel('vtsuru:auth')
      const payload = { cookie: token, refreshDate: Date.now() }
      auth.postMessage({
        type: signedIn ? 'cookie-updated' : 'logout',
        payload,
        sentAt: Date.now(),
      })
      auth.close()
    },
    { signedIn, token },
  )
}

test('keeps a public forum gated while the application is pending and reacts to approval and logout', async ({
  page,
}, testInfo) => {
  let member = false
  let applied = false
  let attempts = 0
  let rejectedComments = false
  const contentRequests: string[] = []
  const baseUrl = getBaseUrl()
  await page.route(
    (url) => url.hostname === 'rsms.me' || url.hostname === 'fonts.bunny.net',
    (route) => route.abort(),
  )
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const request = route.request()
      const { pathname, searchParams } = new URL(request.url())
      const hasSession = request.headers().authorization === `Bearer ${token}`
      const level = !hasSession
        ? ForumUserLevels.Guest
        : member
          ? ForumUserLevels.Member
          : ForumUserLevels.User
      const ok = (data: unknown) => route.fulfill({ json: { code: 200, data } })
      switch (pathname) {
        case '/api/user/info':
          return ok(owner)
        case '/api/forum/get-forum':
          expect(searchParams.get('owner')).toBe('42')
          return ok({
            owner,
            name: '粉丝讨论区',
            level,
            isApplied: hasSession && applied,
            topicCount: 1,
            settings: {
              allowedViewerLevel: ForumUserLevels.Member,
              requireApply: true,
              allowPost: true,
              allowedPostLevel: ForumUserLevels.AuthedMember,
            },
          })
        case '/api/forum/apply':
          expect(request.method()).toBe('POST')
          expect(hasSession).toBe(true)
          expect(searchParams.get('owner')).toBe('42')
          attempts++
          if (attempts === 1)
            return route.fulfill({ json: { code: 403, message: '请先绑定 B 站账号' } })
          applied = true
          return ok(null)
        case '/api/forum/get-topics':
        case '/api/forum/get-topic':
        case '/api/forum/get-comments': {
          contentRequests.push(pathname)
          expect(level).toBe(ForumUserLevels.Member)
          if (pathname === '/api/forum/get-topic') {
            expect(searchParams.get('topic')).toBe('81')
            return ok(topic)
          }
          if (pathname === '/api/forum/get-topics') {
            expect(searchParams.get('owner')).toBe('42')
            return route.fulfill({ json: { code: 200, data: [topic], total: 1, more: false } })
          }
          if (!rejectedComments)
            return route.fulfill({ json: { code: 500, message: '评论服务暂不可用' } })
          return route.fulfill({
            json: {
              code: 200,
              data: [
                {
                  id: 12,
                  user: owner,
                  content: '<p>第一条评论</p>',
                  sendAt: 1_780_000_000,
                  likeCount: 0,
                  replies: [],
                },
              ],
              total: 1,
              more: false,
            },
          })
        }
        default:
          return ok(null)
      }
    },
  )

  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${baseUrl}/@sample/forum`)
  await expect(page.getByRole('link', { name: '工作台登录站内账号' })).toHaveAttribute(
    'href',
    '/manage',
  )
  await expect(page.getByRole('button', { name: '发布话题' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '申请加入讨论区' })).toHaveCount(0)
  expect(contentRequests).toEqual([])

  await changeForumSession(page, true)
  const apply = page.getByRole('button', { name: '申请加入讨论区' })
  await apply.press('Enter')
  await expect(page.getByText('请先绑定 B 站账号')).toBeVisible()
  await apply.click()
  await expect(page.getByText('申请已提交，正在等待管理员审核。')).toBeVisible()
  await expect(apply).toHaveCount(0)
  await expect(page.getByRole('button', { name: '发布话题' })).toHaveCount(0)
  expect(contentRequests).toEqual([])
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true)
  await page.screenshot({ path: testInfo.outputPath('forum-pending-mobile.png') })

  member = true
  await page.getByRole('button', { name: '刷新访问状态' }).click()
  await expect(page.getByRole('heading', { name: topic.title })).toBeVisible()
  await expect(page.getByRole('button', { name: '发布话题' })).toHaveCount(0)
  await page.getByRole('button', { name: '查看详情' }).click()
  await expect(page.getByText('无法获取评论')).toBeVisible({ timeout: 12_000 })
  expect(contentRequests.indexOf('/api/forum/get-comments')).toBeGreaterThan(
    contentRequests.indexOf('/api/forum/get-topic'),
  )
  rejectedComments = true
  await page.getByRole('button', { name: '重试' }).click()
  await expect(page.getByText('第一条评论')).toBeVisible()
  await expect(page.getByPlaceholder('分享你的想法...')).toHaveAttribute('maxlength', '2000')
  await page.getByRole('button', { name: '回复', exact: true }).click()
  const reply = page.getByRole('dialog')
  await expect(reply).toBeVisible()
  await expect(reply.getByRole('textbox')).toHaveAttribute('maxlength', '233')
  await reply.getByRole('textbox').fill('待发送回复')
  await changeForumSession(page, false)
  await expect(reply).toHaveCount(0)
  await expect(page.getByRole('link', { name: '工作台登录站内账号' })).toBeVisible()
  await expect(page.getByText('第一条评论')).toHaveCount(0)
  await expect(page.getByText('话题正文')).toHaveCount(0)

  contentRequests.length = 0
  await page.goto(`${baseUrl}/@sample/forum/topic/81`)
  await expect(page.getByRole('link', { name: '工作台登录站内账号' })).toBeVisible()
  expect(contentRequests).toEqual([])
})
