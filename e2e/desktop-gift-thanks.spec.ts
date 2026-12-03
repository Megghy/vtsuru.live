import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)

async function mockGiftDesktop(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'fixture-gift-thanks', refreshDate: Date.now() }),
    )
    sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1')
    const nativeEntries = new Map<string, unknown>([
      [
        'settings',
        { autoStartFetcher: false, dev_disableDanmakuClient: true, hideIncomeAmount: true },
      ],
      [
        'user.bilibili.accounts_pool',
        [
          {
            id: 'bili-42',
            mid: 42,
            name: '验收账号',
            cookie: 'DedeUserID=42; SESSDATA=fixture',
            face: '',
            isValid: true,
            addedAt: Date.now(),
          },
        ],
      ],
    ])
    const requests = new Map<number, string>()
    let nextRid = 0
    const gold = [
      { uid: 123, name: '新昵称', guard_level: 3 },
      { uid: 124, name: '在线提督', guard_level: 2 },
      {
        uid: 125,
        name: '在线观众',
        guard_level: 0,
        medal_info: { medal_level: 10, medal_name: '星光' },
      },
    ]
    Object.assign(window, {
      isTauri: true,
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
        transformCallback: () => 1,
        invoke: async (
          command: string,
          args: Record<string, unknown> = {},
          options?: { headers: Record<string, string> },
        ) => {
          switch (command) {
            case 'plugin:store|load':
            case 'plugin:event|listen':
              return 1
            case 'plugin:store|get':
              return [nativeEntries.get(String(args.key)), nativeEntries.has(String(args.key))]
            case 'plugin:window|get_all_windows':
              return ['main']
            case 'plugin:store|keys':
              return [...nativeEntries.keys()]
            case 'plugin:store|set':
              nativeEntries.set(String(args.key), args.value)
              return null
            case 'plugin:http|fetch': {
              const config = JSON.parse(decodeURIComponent(options?.headers['client-config'] ?? ''))
              requests.set(++nextRid, config.url)
              return nextRid
            }
            case 'plugin:http|fetch_send':
              return {
                status: 200,
                statusText: 'OK',
                url: requests.get(Number(args.rid)),
                headers: [],
                rid: args.rid,
              }
            case 'plugin:http|fetch_read_body': {
              const url = requests.get(Number(args.rid))
              if (!url) return [1]
              requests.delete(Number(args.rid))
              const data = url.includes('getOnlineGoldRank') ? { OnlineRankItem: gold } : null
              return [...new TextEncoder().encode(JSON.stringify({ code: 0, data })), 0]
            }
            default:
              return null
          }
        },
      },
      __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
    })
  })
}

test('desktop thanks uses the current live ranking and online viewers in priority order', async ({
  page,
  context,
}, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await mockGiftDesktop(page)
  let liveId = 'current'
  await page.route(/\/api\//, async (route) => {
    const url = new URL(route.request().url())
    let data: unknown = null
    if (url.pathname === '/api/account/self')
      data = { id: 42, name: '验收主播', biliId: 42, biliRoomId: 43 }
    if (url.pathname === '/api/live/current')
      data = { live: { liveId, startAt: Math.floor(Date.now() / 1000) - 1800 } }
    if (url.pathname === '/api/live/ranking') {
      data =
        url.searchParams.get('liveId') === 'current'
          ? [{ ouId: '00000000-0000-0000-7b00-000000000000', uName: '打赏时昵称', totalPaid: 150 }]
          : []
    }
    if (url.pathname === '/api/event/get') data = []
    await route.fulfill({ json: { code: 200, data } })
  })
  await page.goto(`${baseUrl()}/client/gift-window-manage`)
  await page.getByRole('tab', { name: '下播感谢' }).click()
  const panel = page.getByRole('tabpanel', { name: '下播感谢' })
  await expect(panel.getByText('打赏时昵称')).toBeVisible()
  await expect(panel.getByText('在线提督')).toBeVisible()
  await expect(panel.getByText('在线观众', { exact: true })).toBeVisible()
  await expect(panel.getByText('新昵称')).toHaveCount(0)
  await expect(panel.getByText('在线提督')).toHaveCount(1)
  await expect(panel.getByText('¥150.00')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('desktop-gift-thanks.png') })

  await panel.getByRole('button', { name: '复制下播感谢文案' }).click()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toMatch(/打赏时昵称.*舰长.*在场[\s\S]*在线提督[\s\S]*在线观众/)
  expect(copied).not.toContain('¥150')
  await panel.getByRole('switch', { name: '自动去重' }).click()
  await expect(panel.getByText('新昵称')).toHaveCount(2)
  await expect(panel.getByText('在线提督')).toHaveCount(2)
  liveId = 'next'
  await panel.getByRole('button', { name: '刷新榜单' }).click()
  await expect(panel.getByText('本场暂无打赏记录')).toBeVisible()
  await expect(panel.getByText('打赏时昵称')).toHaveCount(0)
})

test('gift overlay switches between four ranking views and remembers the selected view', async ({
  page,
  context,
}, info) => {
  await context.grantPermissions(['notifications', 'clipboard-read', 'clipboard-write'])
  await page.goto(`${baseUrl()}/client/gift-window-manage?demo=1`)
  await expect(page.getByText('采集中', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '打开礼物窗' }).click()
  const overlay = await context.newPage()
  await overlay.setViewportSize({ width: 400, height: 560 })
  await overlay.goto(`${baseUrl()}/client/gift-window`)
  const navigation = overlay.getByRole('tablist', { name: '礼物窗排行' })
  await expect(navigation.getByRole('tab')).toHaveCount(4)
  await page.getByRole('button', { name: '发送测试礼物' }).click()
  await expect(page.getByText('小花花 ×5')).toBeVisible()
  await expect(overlay.getByText('小花花 ×5')).toBeVisible()
  await expect(navigation.getByRole('tab', { name: '感谢名单' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await expect(overlay.getByRole('tabpanel', { name: '感谢名单' }).getByText('提督')).toBeVisible()
  await navigation.getByRole('tab', { name: '本场打赏' }).click()
  await expect(
    overlay.getByRole('tabpanel', { name: '本场打赏' }).getByText('¥30', { exact: true }),
  ).toBeVisible()
  await navigation.getByRole('tab', { name: '在场大航海' }).click()
  await expect(
    overlay.getByRole('tabpanel', { name: '在场大航海' }).getByText('提督'),
  ).toBeVisible()
  await navigation.getByRole('tab', { name: '在场观众' }).click()
  await expect(
    overlay.getByRole('tabpanel', { name: '在场观众' }).getByText('青柠气泡', { exact: true }),
  ).toHaveCount(1)
  await overlay.reload()
  await expect(navigation.getByRole('tab', { name: '在场观众' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await overlay.screenshot({ path: info.outputPath('gift-overlay-rank-tabs.png') })
  await overlay.getByRole('button', { name: '复制感谢名单' }).click()
  const copied = await overlay.evaluate(() => navigator.clipboard.readText())
  expect(copied.match(/北极星/g)).toHaveLength(1)

  await page.getByRole('tab', { name: '浮窗外观' }).click()
  const switchRanking = page.getByRole('switch', { name: '显示排行与在场名单' })
  await switchRanking.click()
  await expect(navigation).toHaveCount(0)
  await switchRanking.click()
  await expect(navigation.getByRole('tab', { name: '在场观众' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
})
