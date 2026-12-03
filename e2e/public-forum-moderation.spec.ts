import { expect, test } from '@playwright/test'

import { ForumUserLevels } from '../packages/api/src/generated/model/forumUserLevels'
import { serveBuiltHosts } from './fixtures/hosts'

const getBaseUrl = serveBuiltHosts(test)
const owner = { id: 42, name: 'sample' }
const author = { id: 17, name: '话题作者' }

test('surfaces topic moderation by role and refreshes the list after each removal', async ({
  page,
}, testInfo) => {
  let deleted = false
  let permanent = false
  let pinned = false
  let rejectPin = true
  const actions: string[] = []
  await page.addInitScript(() => {
    if (!localStorage.getItem('vtsuru:cookie'))
      localStorage.setItem(
        'vtsuru:cookie',
        JSON.stringify({ cookie: 'author', refreshDate: Date.now() }),
      )
  })
  await page.route(
    (url) => url.hostname === 'rsms.me' || url.hostname === 'fonts.bunny.net',
    (route) => route.abort(),
  )
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const { pathname, searchParams } = new URL(request.url())
    const role = request.headers().authorization?.replace('Bearer ', '')
    const isAdmin = role === 'admin'
    const visible = !permanent && (!deleted || isAdmin)
    const ok = (data: unknown) => route.fulfill({ json: { code: 200, data } })
    const collection = (data: unknown[]) =>
      route.fulfill({ json: { code: 200, data, total: data.length, more: false } })
    const topic = {
      id: 81,
      title: '待管理话题',
      user: author,
      createAt: 1_780_000_000,
      content: '<p>话题正文</p>',
      viewCount: 0,
      commentCount: 0,
      likeCount: 0,
      isDeleted: deleted,
      isPinned: pinned,
      isAdmin,
    }
    if (pathname.startsWith('/api/forum/manage/')) {
      expect(request.method()).toBe('POST')
      expect(searchParams.get('topic')).toBe('81')
      actions.push(`${role}:${pathname.split('/').at(-1)}`)
    }
    switch (pathname) {
      case '/api/user/info':
        return ok(owner)
      case '/api/account/self':
        return ok({ id: role === 'author' ? author.id : 99 })
      case '/api/forum/get-forum':
        return ok({
          owner,
          name: '粉丝讨论区',
          level: isAdmin ? ForumUserLevels.Admin : ForumUserLevels.Member,
          topicCount: visible ? 1 : 0,
          settings: {
            allowedViewerLevel: ForumUserLevels.Member,
            requireApply: true,
            allowPost: false,
            allowedPostLevel: ForumUserLevels.Member,
          },
        })
      case '/api/forum/get-topics':
        return collection(visible ? [topic] : [])
      case '/api/forum/get-comments':
        return collection([])
      case '/api/forum/get-topic':
        return visible ? ok(topic) : route.fulfill({ json: { code: 404, message: '话题不存在' } })
      case '/api/forum/manage/delete-topic':
        expect(['admin', 'author']).toContain(role)
        deleted = true
        permanent = isAdmin
        return ok(null)
      case '/api/forum/manage/restore-topic':
        expect(isAdmin && deleted && !permanent).toBe(true)
        deleted = false
        return ok(null)
      case '/api/forum/manage/set-topic-top':
        expect(isAdmin && !deleted).toBe(true)
        if (rejectPin) {
          rejectPin = false
          return route.fulfill({ json: { code: 403, message: '暂时无法置顶' } })
        }
        pinned = searchParams.get('top') === 'true'
        return ok(null)
      default:
        return ok(null)
    }
  })

  const base = `${getBaseUrl()}/@sample/forum`
  const actionsGroup = page.getByRole('group', { name: '话题管理' })
  const confirm = page.getByRole('alertdialog')
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${base}/topic/81`)
  const authorDelete = actionsGroup.getByRole('button', { name: '删除话题', exact: true })
  await authorDelete.press('Enter')
  await confirm.getByRole('button', { name: '取消' }).click()
  expect(actions).toEqual([])
  await authorDelete.click()
  await confirm.getByRole('button', { name: '确认删除' }).click()
  await expect(page).toHaveURL(base)
  await expect(page.getByText('暂无讨论话题')).toBeVisible()

  await page.evaluate(() => {
    const payload = { cookie: 'admin', refreshDate: Date.now() }
    const bus = new BroadcastChannel('vtsuru:auth')
    bus.postMessage({ type: 'cookie-updated', payload, sentAt: Date.now() })
    bus.close()
  })
  await expect(page.getByText('已删除')).toBeVisible()
  await page.getByRole('button', { name: '查看详情' }).click()
  await expect(page.getByText('已删除')).toBeVisible()
  await expect(page.getByRole('button', { name: '发表评论' })).toHaveCount(0)
  await actionsGroup.getByRole('button', { name: '恢复话题' }).click()
  await confirm.getByRole('button', { name: '确认恢复' }).click()
  await expect(page.getByText('已删除')).toHaveCount(0)
  const pin = actionsGroup.getByRole('button', { name: '置顶话题' })
  await pin.click()
  await expect(page.getByText('暂时无法置顶', { exact: true })).toBeVisible()
  await pin.click()
  await expect(page.getByText('置顶', { exact: true })).toBeVisible()
  await actionsGroup.getByRole('button', { name: '取消置顶' }).click()
  await expect(page.getByText('置顶', { exact: true })).toHaveCount(0)

  await actionsGroup.getByRole('button', { name: '永久删除话题' }).click()
  await expect(confirm.getByText('此操作不可撤销。')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('forum-moderation-mobile.png') })
  await confirm.getByRole('button', { name: '确认删除' }).click()
  await expect(page).toHaveURL(base)
  await expect(page.getByText('暂无讨论话题')).toBeVisible()
  expect(actions).toEqual([
    'author:delete-topic',
    'admin:restore-topic',
    'admin:set-topic-top',
    'admin:set-topic-top',
    'admin:set-topic-top',
    'admin:delete-topic',
  ])
})
