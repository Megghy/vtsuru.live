import { expect, test } from '@playwright/test'

import { ForumUserLevels } from '../packages/api/src/generated/model/forumUserLevels'
import { serveBuiltHosts } from './fixtures/hosts'

const getBaseUrl = serveBuiltHosts(test)
const owner = { id: 42, name: 'sample' }
const author = { id: 17, name: '评论作者' }
const other = { id: 18, name: '回复作者' }

test('limits comment actions to authors and moderators and refreshes deleted content', async ({
  page,
}, testInfo) => {
  let deleted = false
  let replyDeleted = false
  const writes: string[] = []
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'comment-author', refreshDate: Date.now() }),
    )
    Object.assign(window, {
      Cap: class {
        async solve() {
          return { token: 'fixture-captcha' }
        }
      },
    })
  })
  await page.route(
    (url) => url.hostname === 'rsms.me' || url.hostname === 'fonts.bunny.net',
    (route) => route.abort(),
  )
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const { pathname, searchParams } = new URL(request.url())
    const isAdmin = request.headers().authorization === 'Bearer comment-admin'
    const ok = (data: unknown) => route.fulfill({ json: { code: 200, data } })
    const stamp = 1_780_000_000
    switch (pathname) {
      case '/api/user/info':
        return ok(owner)
      case '/api/account/self':
        return ok({ id: author.id })
      case '/api/forum/get-forum':
        return ok({
          owner,
          name: '粉丝讨论区',
          level: isAdmin ? ForumUserLevels.Admin : ForumUserLevels.Member,
          topicCount: 1,
          settings: {
            allowedViewerLevel: ForumUserLevels.Member,
            requireApply: true,
            allowPost: false,
            allowedPostLevel: ForumUserLevels.Member,
          },
        })
      case '/api/forum/get-topic':
        return ok({
          id: 81,
          title: '测试话题',
          user: owner,
          createAt: stamp,
          content: '<p>正文</p>',
          commentCount: Number(!deleted) + Number(!replyDeleted),
          isAdmin,
        })
      case '/api/forum/get-comments': {
        const data =
          deleted && !isAdmin
            ? []
            : [
                {
                  id: 12,
                  user: author,
                  content: '<p>可管理评论</p>',
                  sendAt: stamp,
                  likeCount: 0,
                  isDeleted: deleted,
                  replies: replyDeleted
                    ? []
                    : [{ id: 13, user: other, content: '<p>其他人的回复</p>', sendAt: stamp }],
                },
              ]
        return route.fulfill({ json: { code: 200, data, total: data.length, more: false } })
      }
      case '/api/forum/manage/delete-comment':
        expect(request.method()).toBe('POST')
        expect(isAdmin).toBe(false)
        expect(searchParams.get('comment')).toBe('12')
        writes.push('delete-comment')
        deleted = true
        return ok(null)
      case '/api/forum/manage/restore-comment':
        expect(isAdmin && deleted).toBe(true)
        expect(searchParams.get('comment')).toBe('12')
        writes.push('restore-comment')
        deleted = false
        return ok(null)
      case '/api/forum/manage/delete-reply':
        expect(isAdmin).toBe(true)
        expect(searchParams.get('reply')).toBe('13')
        writes.push('delete-reply')
        replyDeleted = true
        return ok(null)
      default:
        return ok(null)
    }
  })

  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${getBaseUrl()}/@sample/forum/topic/81`)
  const dialog = page.getByRole('alertdialog')
  const remove = page.getByRole('button', { name: '删除评论', exact: true })
  await remove.press('Enter')
  await expect(page.getByRole('button', { name: '删除回复' })).toHaveCount(0)
  await dialog.getByRole('button', { name: '取消' }).click()
  expect(writes).toEqual([])
  await remove.click()
  await dialog.getByRole('button', { name: '确认删除' }).click()
  await expect(page.getByText('暂无评论')).toBeVisible()

  await page.evaluate(() => {
    const bus = new BroadcastChannel('vtsuru:auth')
    const payload = { cookie: 'comment-admin', refreshDate: Date.now() }
    bus.postMessage({ type: 'cookie-updated', payload, sentAt: Date.now() })
    bus.close()
  })
  await expect(page.getByText('评论已删除')).toBeVisible()
  await expect(page.getByRole('button', { name: '回复', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '永久删除评论' })).toBeVisible()
  await page.getByRole('button', { name: '恢复评论' }).click()
  await dialog.getByRole('button', { name: '确认恢复' }).click()
  await expect(page.getByText('评论已删除')).toHaveCount(0)
  await expect(page.getByText('可管理评论')).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true)
  await page.screenshot({ path: testInfo.outputPath('forum-comment-controls-mobile.png') })
  await page.getByRole('button', { name: '删除回复' }).click()
  await expect(dialog.getByText('此操作不可撤销。')).toBeVisible()
  await dialog.getByRole('button', { name: '确认删除' }).click()
  await expect(page.getByText('其他人的回复')).toHaveCount(0)
  expect(writes).toEqual(['delete-comment', 'restore-comment', 'delete-reply'])
})
