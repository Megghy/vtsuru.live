import { expect, test } from '@playwright/test'

import { QueueFrom } from '../packages/api/src/generated/model/queueFrom'
import { QueueSortType } from '../packages/api/src/generated/model/queueSortType'
import { QueueStatus } from '../packages/api/src/generated/model/queueStatus'
import { serveBuiltHosts } from './fixtures/hosts'

const getBaseUrl = serveBuiltHosts(test)
const viewerOpenId = 'b78773cc-19ec-4d32-8efd-89d867c7c695'

function entry(id: number, name: string, from: QueueFrom, fields = {}) {
  return {
    id,
    status: QueueStatus.Waiting,
    priorityLevel: 0,
    createAt: 1_780_000_000 + id,
    from,
    user: { name, uid: id },
    ...fields,
  }
}

test('orders and groups the public queue and refreshes authenticated operations', async ({
  page,
}) => {
  const note = '跨区备注'.repeat(25)
  let allowFromWeb = true
  let points = 200
  let rejectJoin = true
  let failQueueRead = false
  let queue = [
    entry(21, '低价礼物', QueueFrom.Gift, { giftPrice: 5 }),
    entry(22, '观众小林', QueueFrom.Danmaku, { giftPrice: 10 }),
    entry(23, '高额留言', QueueFrom.SC, { giftPrice: 30 }),
    entry(24, '手工调序', QueueFrom.Manual, { sortOrder: 3 }),
    entry(25, '置顶观众', QueueFrom.Manual, { isPinned: true }),
    entry(26, '直播连线中', QueueFrom.Danmaku, { status: QueueStatus.Progressing, batchNo: 7 }),
    entry(27, '已完成的观众', QueueFrom.Danmaku, { status: QueueStatus.Finish }),
  ]
  await page.addInitScript(() =>
    localStorage.setItem('Bili.Auth.Selected', 'fixture-verified-viewer'),
  )
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const request = route.request()
      const { pathname, searchParams } = new URL(request.url())
      const ok = (data: unknown) => route.fulfill({ json: { code: 200, data } })
      const assertViewer = () =>
        expect(request.headers()['bili-auth']).toBe('fixture-verified-viewer')
      switch (pathname) {
        case '/api/user/info':
          return ok({ id: 42, name: 'sample' })
        case '/api/user-pages/get-user':
          return ok(
            JSON.stringify({
              home: {
                mode: 'block',
                block: {
                  version: 1,
                  blocks: [{ id: 'queue-summary', type: 'queueStatus', props: {} }],
                },
              },
            }),
          )
        case '/api/bili-auth/info':
          assertViewer()
          return ok({ id: 87, userId: 321, openId: viewerOpenId, name: '观众小林' })
        case '/api/queue/get-active-and-settings':
          expect(searchParams.get('id')).toBe('42')
          if (failQueueRead)
            return route.fulfill({ json: { code: 500, message: '排队接口暂不可用' } })
          return ok({
            setting: {
              queueMaxSize: 10,
              teamSize: 2,
              allowFromWeb,
              keyword: '来排队',
              leaveKeyword: '离开队列',
              sortType: QueueSortType.PaymentFist,
              isReverse: true,
              enablePointJoin: true,
              pointJoinCost: 20,
              allowPointPriority: true,
              pointPriorityCost: 30,
            },
            queue,
          })
        case '/api/point/user/get-point':
          assertViewer()
          expect(searchParams.get('id')).toBe('42')
          return ok(points)
        case '/api/queue/join-from-web': {
          assertViewer()
          expect(request.method()).toBe('POST')
          expect(Object.fromEntries(searchParams)).toEqual({
            target: '42',
            usePriority: 'false',
            content: note,
          })
          if (rejectJoin) {
            rejectJoin = false
            return route.fulfill({ json: { code: 400, message: '直播尚未开始' } })
          }
          points -= 20
          queue = [
            ...queue,
            entry(28, '观众小林', QueueFrom.Web, {
              user: { name: '观众小林', oid: viewerOpenId },
              content: note,
            }),
          ]
          return ok(true)
        }
        case '/api/queue/priority-from-web':
          assertViewer()
          expect(request.method()).toBe('POST')
          expect(Object.fromEntries(searchParams)).toEqual({ target: '42', id: '28' })
          points -= 30
          queue = queue.map((row) =>
            row.id === 28 ? { ...row, priorityLevel: 1, pointCost: 50 } : row,
          )
          return ok(true)
        case '/api/queue/cancel-from-web':
          assertViewer()
          expect(request.method()).toBe('POST')
          expect(Object.fromEntries(searchParams)).toEqual({ target: '42', id: '28' })
          points += 50
          queue = queue.filter((row) => row.id !== 28)
          allowFromWeb = true
          return ok({ pointRefunded: true, refundedAmount: 50 })
        default:
          return ok(null)
      }
    },
  )
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${getBaseUrl()}/@sample/queue`)
  const waiting = page.getByRole('region', { name: '等待队列' })
  const first = waiting.getByRole('region', { name: '下一车准备中' })
  const second = waiting.getByRole('region', { name: '第 2 车' })
  await expect(first).toContainText(/#1.*置顶观众.*主播添加.*#2.*手工调序/s)
  await expect(second).toContainText(/#3.*低价礼物.*礼物.*#4.*观众小林.*弹幕/s)
  await expect(waiting.getByRole('region', { name: '第 3 车' })).toContainText('SC')
  await expect(page.getByRole('heading', { name: '本局车队 (1/2)' })).toBeVisible()
  await expect(page.getByText('已完成的观众')).toHaveCount(0)
  await expect(page.getByText('弹幕「离开队列」可自助退队')).toBeVisible()

  const join = page.getByRole('button', { name: '消耗 20 积分加入' })
  const input = page.getByRole('textbox', { name: '排队备注' })
  await expect(page.getByRole('button', { name: '撤回排队' })).toHaveCount(0)
  await input.fill(note)
  await join.press('Enter')
  await expect(page.getByText('直播尚未开始')).toBeVisible()
  await expect(input).toHaveValue(note)
  await expect(page.getByText(/我的积分：200/)).toBeVisible()
  await join.click()
  await expect(page.getByText(/当前排在第 3 位/)).toBeVisible()
  await expect(page.getByText(/我的积分：180/)).toBeVisible()
  await expect(second).toContainText(/#3.*观众小林.*网页排队/s)
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true)

  await page.getByRole('button', { name: '积分插队 (30)' }).click()
  await expect(page.getByText(/我的积分：150/)).toBeVisible()
  await expect(second).toContainText('50 积分')
  allowFromWeb = false
  await page.getByRole('button', { name: '刷新', exact: true }).click()
  await expect(page.getByRole('button', { name: '复制口令' })).toBeVisible()
  await page.getByRole('button', { name: '撤回排队' }).click()
  await expect(page.getByText('已撤回排队并退还 50 积分')).toBeVisible()
  await expect(page.getByText(/我的积分：200/)).toBeVisible()
  await expect(input).toHaveValue(note)
  await page.goto(`${getBaseUrl()}/@sample`)
  await expect(page.getByRole('button', { name: '排队详情' })).toBeVisible()
  await expect(page.getByText('进行中', { exact: true })).toHaveCount(1)
  await expect(page.getByText('等待中', { exact: true })).toHaveCount(4)
  await expect(page.getByText('直播连线中')).toBeVisible()

  failQueueRead = true
  await page.getByRole('button', { name: '排队详情' }).click()
  await expect(page.getByText('无法获取排队信息')).toBeVisible({ timeout: 15_000 })
  failQueueRead = false
  await page.getByRole('button', { name: '重试', exact: true }).click()
  await expect(page.getByRole('heading', { name: '本局车队 (1/2)' })).toBeVisible()
})
