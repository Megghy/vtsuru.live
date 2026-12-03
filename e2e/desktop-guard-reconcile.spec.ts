import { expect, test } from '@playwright/test'

import type { ReconcileRequest, SyncRequest } from '../packages/api/src/generated'
import { serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)

test('desktop reconciles paged guard revenue, supports cancellation, and checks results after sync', async ({
  page,
  context,
}, info) => {
  await context.grantPermissions(['notifications'])
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'fixture-reconcile', refreshDate: Date.now() }),
    )
    sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1')
    localStorage.setItem(
      'user.bilibili.accounts_pool',
      JSON.stringify([
        {
          id: 'fixture-bili',
          mid: 70,
          name: '验收主号',
          face: '',
          isValid: true,
          addedAt: Date.now(),
          cookie: 'DedeUserID=70; SESSDATA=fixture; bili_jct=fixture-csrf',
        },
      ]),
    )
  })
  const requests: ReconcileRequest[] = []
  const syncs: SyncRequest[] = []
  await page.route(/\/api\//, async (route) => {
    const { pathname } = new URL(route.request().url())
    let data: unknown = null
    if (pathname === '/api/account/self')
      data = { id: 42, name: '验收主播', biliId: 70, biliRoomId: 450, isBiliVerified: true }
    if (pathname === '/api/event/guard/reconcile-sync') {
      syncs.push(route.request().postDataJSON() as SyncRequest)
      data = {
        insertedCount: 1,
        skippedCount: 0,
        guardMembersRefreshedCount: 0,
        pointsGrantedCount: 0,
        rewardsGrantedCount: 0,
        insertedEvents: [],
      }
    }
    if (pathname === '/api/event/guard/reconcile') {
      const request = route.request().postDataJSON() as ReconcileRequest
      requests.push(request)
      const entry = { streamItem: request.items[0], status: 'missing', matchReason: 'missing' }
      data = {
        existingCount: syncs.length,
        timeWindowSeconds: 120,
        matched: syncs.length ? [{ ...entry, status: 'matched', matchReason: 'uid' }] : [],
        needsConfirm: [],
        missing: syncs.length ? [] : [entry],
      }
    }
    await route.fulfill({ json: { code: 200, data } })
  })
  await page.route('https://api.bilibili.com/**', (route) =>
    route.fulfill({ json: { code: 0, data: { list: [], total: 0 } } }),
  )
  const streamPages: string[] = []
  let ready = false
  await page.route('https://api.live.bilibili.com/**', async (route) => {
    const { pathname } = new URL(route.request().url())
    let data: unknown = null
    if (pathname.endsWith('/getGiftTypes')) {
      data = {
        list: [
          { category_type: 0, category_name: '大航海', items: [{ goods_id: 7, name: '舰长' }] },
        ],
      }
    }
    if (pathname.endsWith('/getReceivedGiftStream')) {
      const form = new URLSearchParams(route.request().postData() ?? '')
      const begin = form.get('begin_date')
      const end = form.get('end_date')
      const current = form.get('page')
      streamPages.push(`${begin}:${end}:${current}:${form.get('goods_id')}:${form.get('csrf')}`)
      const secondMonth = begin === '20260301'
      data = ready
        ? {
            ready: 1,
            total_page: secondMonth ? 1 : 2,
            list: secondMonth
              ? []
              : [
                  {
                    uid: 1001,
                    uname: '验收舰长',
                    goods_id: 7,
                    time: '2026-02-28 23:50:00',
                    hamster: 69000,
                    num: 1,
                  },
                ],
          }
        : { ready: 0 }
    }
    await route.fulfill({
      json: { code: 0, data },
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  })

  await page.goto(`${baseUrl()}/client/fans-viewer`)
  await page.getByRole('button', { name: '舰长流水对账' }).click()
  const sheet = page.getByRole('dialog', { name: '舰长事件对账与补录' })
  await sheet.getByLabel('开始日期').fill('2026-02-28')
  await sheet.getByLabel('结束日期').fill('2026-03-01')
  const start = sheet.getByRole('button', { name: '开始对账' })
  await start.click()
  await expect(sheet.getByRole('status')).toContainText('等待 B 站生成流水')
  await sheet.getByRole('button', { name: '取消对账' }).click()
  await expect(start).toBeEnabled()
  expect(requests).toHaveLength(0)
  streamPages.length = 0
  ready = true
  await start.click()
  await expect(sheet.getByText('待同步缺失 1 笔')).toBeVisible()
  expect(streamPages).toEqual([
    '20260228:20260228:0:7:fixture-csrf',
    '20260228:20260228:1:7:fixture-csrf',
    '20260301:20260301:0:7:fixture-csrf',
  ])
  const request = requests[0]
  expect(request).toMatchObject({
    start: Date.parse('2026-02-28T00:00:00+08:00'),
    end: Date.parse('2026-03-01T23:59:59+08:00'),
    timeWindowSeconds: 120,
  })
  expect(request?.items).toHaveLength(2)
  expect(request?.items.map(({ streamKey }) => streamKey.at(-1))).toEqual(['0', '1'])
  expect(request?.items[0]).toMatchObject({
    uid: 1001,
    uname: '验收舰长',
    guardLevel: 3,
    msg: '舰长',
    time: Date.parse('2026-02-28T23:50:00+08:00'),
    num: 1,
    price: 138,
  })
  await sheet.screenshot({ path: info.outputPath('guard-reconcile.png') })
  await sheet.getByRole('button', { name: '同步所选 1 条到舰长事件列表' }).click()
  await expect(sheet.getByText('已匹配 1 笔')).toBeVisible()
  expect(syncs).toEqual([
    {
      items: [
        {
          uid: 1001,
          uname: '验收舰长',
          msg: '舰长',
          time: Date.parse('2026-02-28T23:50:00+08:00'),
          num: 1,
          price: 138,
        },
      ],
      grantPoints: false,
      grantRewards: false,
    },
  ])
  expect(requests).toEqual([request, request])
  expect(streamPages).toHaveLength(3)
})
