import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)

test('starts and stops Bilibili with persisted dynamic settings and retries only the failed pin', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'fixture-dynamic-token', refreshDate: Date.now() }),
    )
    sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1')
    localStorage.setItem(
      'user.bilibili.accounts_pool',
      JSON.stringify([
        {
          id: 'bili-42',
          mid: 42,
          name: '验收账号',
          cookie: 'DedeUserID=42; SESSDATA=fixture; bili_jct=fixture',
          face: '',
          isValid: true,
          addedAt: Date.now(),
        },
      ]),
    )
    localStorage.setItem(
      'Client.BiliDynamicAutomation',
      JSON.stringify({
        autoPublishOnLiveStart: true,
        pinLiveStartDynamic: true,
        autoDeleteOnLiveEnd: true,
        liveStartTemplate: '旧模板 {uname}',
      }),
    )
  })
  await page.route(/\/api\//, async (route) => {
    const self = new URL(route.request().url()).pathname === '/api/account/self'
    await route.fulfill({
      json: {
        code: 200,
        data: self ? { id: 12, name: '验收主播', biliId: 42, biliRoomId: 1234 } : null,
      },
    })
  })

  let startCode = -1
  let stopCode = -1
  let restoreCode = -1
  const posts: { path: string; json?: unknown }[] = []
  await page.route(/^https:\/\/[^/]+\.bilibili\.com\//, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
    }
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers })
      return
    }
    const respond = (data: unknown, code = 0) =>
      route.fulfill({ headers, json: { code, data, message: code ? '模拟失败' : '' } })
    if (request.method() === 'POST') {
      posts.push({
        path,
        json: request.headers()['content-type']?.startsWith('application/json')
          ? request.postDataJSON()
          : undefined,
      })
    }
    switch (path) {
      case '/room/v1/Room/get_info':
        return respond({ room_id: 1234, uid: 42, title: '今晚歌回', area_id: 371, live_status: 0 })
      case '/room/v1/Room/startLive':
        return respond(
          { change: 1, rtmp: { addr: 'rtmp://fixture.example/live', code: 'fixture-key' } },
          startCode,
        )
      case '/room/v1/Room/stopLive':
        return respond(null, stopCode)
      case '/x/dynamic/feed/create/dyn':
        return respond({ dyn_id_str: '9001' })
      case '/x/dynamic/feed/space/set_top':
        return respond(null, request.postDataJSON().dyn_str === '8888' ? restoreCode : 0)
      case '/x/web-interface/nav':
        return respond({
          wbi_img: {
            img_url: 'https://fixture.example/0123456789abcdef0123456789abcdef.png',
            sub_url: 'https://fixture.example/abcdef0123456789abcdef0123456789.png',
          },
        })
      default:
        return respond(null)
    }
  })

  await page.goto(`${baseUrl()}/client/live-manage`)
  await expect(page.getByText('房间 1234 · 未开播')).toBeVisible()
  const tab = (name: string) => page.getByRole('tab', { name })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await tab('动态联动').click()
  await expect(page.getByRole('switch', { name: '开播时自动发布动态' })).toBeChecked()
  await expect(page.getByLabel('开播动态模板')).toHaveValue('旧模板 {uname}')
  await page.getByLabel('开播动态模板').fill('{title} / {roomId} / {uname}')
  await page.getByLabel('下播后恢复置顶的动态 ID').fill('8888')
  await button('保存联动设置').click()
  await expect(page.getByText('动态联动设置已保存')).toBeVisible()

  await tab('B 站开播推流').click()
  await button('B 站开播并获取推流码').click()
  await expect(page.getByText('开播失败: 模拟失败')).toBeVisible()
  expect(posts.map(({ path }) => path)).toEqual(['/room/v1/Room/startLive'])
  startCode = 0
  await button('B 站开播并获取推流码').click()
  await expect(page.getByText('已自动发布开播动态')).toBeVisible()
  expect(posts.slice(-2)).toEqual([
    {
      path: '/x/dynamic/feed/create/dyn',
      json: expect.objectContaining({
        dyn_req: expect.objectContaining({
          content: { contents: [{ raw_text: '今晚歌回 / 1234 / 验收主播', type: 1, biz_id: '' }] },
        }),
      }),
    },
    { path: '/x/dynamic/feed/space/set_top', json: { dyn_str: '9001' } },
  ])
  await button('停止 B 站直播').click()
  await expect(page.getByText('下播失败：模拟失败')).toBeVisible()
  expect(posts.filter(({ path }) => path.endsWith('/remove'))).toHaveLength(0)
  stopCode = 0
  await button('停止 B 站直播').click()
  await expect(page.getByText('开播动态：开播动态已清理，恢复置顶失败：模拟失败')).toBeVisible()

  await page.reload()
  await tab('动态联动').click()
  await expect(page.getByText('待恢复置顶动态 8888')).toBeVisible()
  restoreCode = 0
  await button('重试恢复置顶').click()
  await expect(page.getByText('已恢复置顶动态')).toBeVisible()
  await expect(button('重试恢复置顶')).toHaveCount(0)
  expect(posts.filter(({ path }) => path.endsWith('/remove'))).toEqual([
    {
      path: '/x/dynamic/feed/operate/remove',
      json: { dyn_id_str: '9001', dyn_type: 1, rid_str: '9001' },
    },
  ])
  expect(posts.slice(-2)).toEqual([
    { path: '/x/dynamic/feed/space/set_top', json: { dyn_str: '8888' } },
    { path: '/x/dynamic/feed/space/set_top', json: { dyn_str: '8888' } },
  ])
})
