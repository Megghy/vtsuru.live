import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)

test('preflight refreshes OBS settings, reports a missing scene and links to live controls', async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'fixture-preflight-token', refreshDate: Date.now() }),
    )
    sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1')
    const entries = new Map<string, unknown>([
      ['settings', { autoStartFetcher: false, dev_disableDanmakuClient: true }],
      ['webfetcher.obsSceneConfig', { autoSwitchEnabled: true, startScene: '开播场景' }],
    ])
    Object.assign(window, {
      isTauri: true,
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
        transformCallback: () => 1,
        invoke: async (command: string, args: Record<string, unknown> = {}) => {
          switch (command) {
            case 'plugin:store|load':
            case 'plugin:event|listen':
              return 1
            case 'plugin:store|get':
              return [entries.get(String(args.key)), entries.has(String(args.key))]
            case 'plugin:store|keys':
              return [...entries.keys()]
            case 'plugin:store|set':
              entries.set(String(args.key), args.value)
              return null
            case 'get_ffmpeg_status':
              return { available: false }
            default:
              return null
          }
        },
      },
      __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
    })
  })
  await page.route(/\/api\//, async (route) => {
    const self = new URL(route.request().url()).pathname === '/api/account/self'
    await route.fulfill({ json: { code: 200, data: self ? { id: 42, name: '验收主播' } : null } })
  })

  let obsConfiguration: 'incomplete' | 'complete' | 'error' = 'incomplete'
  const requests: string[] = []
  await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:4455\/?$/, (socket) => {
    socket.send(JSON.stringify({ op: 0, d: { obsWebSocketVersion: '5.0.0', rpcVersion: 1 } }))
    socket.onMessage((message) => {
      const { op, d } = JSON.parse(String(message))
      if (op === 1) {
        socket.send(JSON.stringify({ op: 2, d: { negotiatedRpcVersion: 1 } }))
        return
      }
      if (op !== 6) return
      const { requestType, requestId } = d
      requests.push(requestType)
      let responseData: unknown = {}
      if (requestType === 'GetSceneList') {
        const names = obsConfiguration === 'complete' ? ['待机', '开播场景'] : ['待机']
        responseData = {
          currentProgramSceneName: '待机',
          scenes: names.map((sceneName) => ({ sceneName })),
        }
      }
      if (requestType === 'GetStreamServiceSettings') {
        responseData = {
          streamServiceSettings: {
            server: 'rtmp://fixture.example/live',
            key: obsConfiguration === 'complete' ? 'fixture-stream-secret' : '',
          },
        }
      }
      const failed = requestType === 'GetStreamServiceSettings' && obsConfiguration === 'error'
      socket.send(
        JSON.stringify({
          op: 7,
          d: {
            requestType,
            requestId,
            requestStatus: {
              result: !failed,
              code: failed ? 500 : 100,
              comment: failed ? 'fixture error' : undefined,
            },
            responseData,
          },
        }),
      )
    })
  })

  await page.goto(`${baseUrl()}/client/live-manage`)
  await expect(page.getByRole('heading', { name: '开播前检查' })).toBeVisible()
  await expect(page.getByText('请检查账号 Cookie 或重新扫码登录')).toBeVisible()
  await expect(page.getByText('尚未绑定直播间，请前往网页面板绑定')).toBeVisible()
  await expect(page.getByText('FFmpeg 不可用，请检查转写设置')).toBeVisible()
  await page.getByRole('button', { name: '连接 OBS', exact: true }).click()
  await expect(page.getByText('请在 OBS 中填写服务器与推流码')).toBeVisible()
  await expect(page.getByText('OBS 中找不到「开播场景」')).toBeVisible()

  obsConfiguration = 'error'
  await page.getByRole('button', { name: '刷新检查' }).click()
  await expect(page.getByText('OBS 推流设置或场景列表读取失败')).toBeVisible()
  await expect(page.getByText('请在 OBS 中填写服务器与推流码')).toHaveCount(0)

  obsConfiguration = 'complete'
  await page.getByRole('button', { name: '刷新检查' }).click()
  await expect(page.getByText('OBS 已填写服务器和推流码')).toBeVisible()
  await expect(page.getByText('开播时切换到「开播场景」')).toBeVisible()
  await expect(page.getByText('fixture-stream-secret')).toHaveCount(0)
  expect(requests.filter((request) => request === 'GetStreamServiceSettings')).toHaveLength(3)
  await page.screenshot({ path: info.outputPath('desktop-live-preflight.png') })

  const titleRow = page.getByRole('listitem').filter({ hasText: '直播标题' })
  await titleRow.getByRole('button', { name: '直播设置' }).click()
  await expect(page.getByRole('tab', { name: 'B 站开播推流' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await page
    .getByRole('tabpanel', { name: 'B 站开播推流' })
    .getByRole('textbox')
    .first()
    .fill('验收直播标题')
  await expect(titleRow.getByText('直播标题已填写')).toBeVisible()
  await page.getByRole('button', { name: '账号与凭据', exact: true }).click()
  await expect(page).toHaveURL(/\/client\/accounts$/)
})
