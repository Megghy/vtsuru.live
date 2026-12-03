import { expect, test } from '@playwright/test'

import { serveBuiltHosts } from './fixtures/hosts'

const baseUrl = serveBuiltHosts(test)

interface RenewalFixture {
  mode: 'no-refresh' | 'partial' | 'refresh'
  requests: { pathname: string; cookie: string; body: string }[]
  account: { cookie: string; refreshToken: string }[]
  savedWhenConfirmed: boolean[]
}

interface RenewalWindow extends Window {
  renewalFixture: RenewalFixture
}

test('native Bili renewal saves response cookies before confirmation and rejects incomplete credentials', async ({
  page,
}, info) => {
  await page.clock.install({ time: new Date('2026-12-03T09:00:00Z') })
  await page.addInitScript(() => {
    localStorage.setItem(
      'vtsuru:cookie',
      JSON.stringify({ cookie: 'fixture-vtsuru-token', refreshDate: Date.now() }),
    )
    sessionStorage.setItem('vtsuru.devAutoLoginSuppressed', '1')
    const account = [
      {
        id: 'bili-42',
        mid: 42,
        name: '验收账号',
        cookie: 'DedeUserID=42; SESSDATA=original; bili_jct=original-csrf',
        refreshToken: 'original-refresh',
        face: '',
        isValid: true,
        addedAt: Date.now(),
      },
    ]
    const entries = new Map<string, unknown>([
      ['settings', { autoStartFetcher: false, dev_disableDanmakuClient: true }],
      ['user.bilibili.accounts_pool', account],
    ])
    const fixture: RenewalFixture = {
      mode: 'no-refresh',
      requests: [],
      account,
      savedWhenConfirmed: [],
    }
    let flushedToken: string | null = null
    let refreshes = 0
    let nextRid = 0
    const requests = new Map<number, { url: string; headers: [string, string][]; body: string }>()
    const responses = new Map<number, Uint8Array>()
    const encoder = new TextEncoder()

    Object.assign(window, {
      isTauri: true,
      renewalFixture: fixture,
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
            case 'plugin:store|keys':
              return [...entries.keys()]
            case 'plugin:store|get':
              return [entries.get(String(args.key)), entries.has(String(args.key))]
            case 'plugin:store|set':
              entries.set(String(args.key), args.value)
              if (args.key === 'user.bilibili.accounts_pool')
                fixture.account = args.value as RenewalFixture['account']
              return null
            case 'plugin:store|save':
              flushedToken = fixture.account[0]?.refreshToken ?? null
              return null
            case 'plugin:http|fetch': {
              const config = JSON.parse(decodeURIComponent(options?.headers['client-config'] ?? ''))
              requests.set(++nextRid, {
                ...config,
                body: new TextDecoder().decode(args as unknown as Uint8Array),
              })
              return nextRid
            }
            case 'plugin:http|fetch_send': {
              const request = requests.get(Number(args.rid))!
              const { pathname } = new URL(request.url)
              const headers = new Headers(request.headers)
              fixture.requests.push({
                pathname,
                cookie: headers.get('cookie') ?? '',
                body: request.body,
              })
              let body = JSON.stringify({ code: 0, data: null })
              const responseHeaders: [string, string][] = []
              if (pathname.endsWith('/cookie/info')) {
                body = JSON.stringify({
                  code: 0,
                  data: { refresh: fixture.mode === 'refresh', timestamp: Date.now() },
                })
              }
              if (pathname.startsWith('/correspond/1/'))
                body = '<div id="1-name">fixture-correspond</div>'
              if (pathname.endsWith('/cookie/refresh')) {
                refreshes += 1
                body = JSON.stringify({ code: 0, data: { refresh_token: `refresh-${refreshes}` } })
                responseHeaders.push([
                  'set-cookie',
                  `SESSDATA=session-${refreshes}; Secure; HttpOnly`,
                ])
                if (fixture.mode !== 'partial')
                  responseHeaders.push(['set-cookie', `bili_jct=csrf-${refreshes}; Path=/`])
              }
              if (pathname.endsWith('/confirm/refresh'))
                fixture.savedWhenConfirmed.push(flushedToken === `refresh-${refreshes}`)
              if (pathname === '/x/space/myinfo')
                body = JSON.stringify({ code: 0, data: { mid: 42, name: '验收账号' } })
              responses.set(Number(args.rid), encoder.encode(body))
              return {
                status: 200,
                statusText: 'OK',
                url: request.url,
                headers: responseHeaders,
                rid: args.rid,
              }
            }
            case 'plugin:http|fetch_read_body': {
              const bytes = responses.get(Number(args.rid))
              responses.delete(Number(args.rid))
              return bytes ? [...bytes, 0] : [1]
            }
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

  await page.goto(`${baseUrl()}/client/accounts`)
  const readFixture = () => page.evaluate(() => (window as unknown as RenewalWindow).renewalFixture)
  const fullCheck = page.getByRole('button', { name: '全量验活' })
  const renew = page.getByRole('button', { name: '手动续期' })
  await expect(renew).toBeVisible()
  await page.screenshot({ path: info.outputPath('desktop-cookie-renewal.png') })
  await fullCheck.click()
  await expect
    .poll(async () => (await readFixture()).requests.map(({ pathname }) => pathname))
    .toEqual(expect.arrayContaining(['/x/passport-login/web/cookie/info', '/x/space/myinfo']))
  expect((await readFixture()).savedWhenConfirmed).toEqual([])

  await page.evaluate(() => {
    ;(window as unknown as RenewalWindow).renewalFixture.mode = 'partial'
  })
  await renew.click()
  await expect(page.getByText('Cookie 续期失败：刷新接口未返回完整的新 Cookie')).toBeVisible()
  expect((await readFixture()).account[0]?.refreshToken).toBe('original-refresh')
  expect((await readFixture()).savedWhenConfirmed).toEqual([])

  await page.evaluate(() => {
    ;(window as unknown as RenewalWindow).renewalFixture.mode = 'no-refresh'
  })
  await renew.click()
  await expect(page.getByText('B 站 Cookie 已续期')).toBeVisible()
  const afterManual = await readFixture()
  const exchange = afterManual.requests
    .filter(({ pathname }) => pathname.endsWith('/cookie/refresh'))
    .at(-1)
  expect(Object.fromEntries(new URLSearchParams(exchange?.body))).toEqual({
    csrf: 'original-csrf',
    refresh_csrf: 'fixture-correspond',
    source: 'main_web',
    refresh_token: 'original-refresh',
  })
  const confirmation = afterManual.requests.find(({ pathname }) =>
    pathname.endsWith('/confirm/refresh'),
  )
  expect(confirmation?.cookie).toContain('SESSDATA=session-2')
  expect(new URLSearchParams(confirmation?.body).get('refresh_token')).toBe('original-refresh')
  expect(afterManual.savedWhenConfirmed).toEqual([true])

  await page.evaluate(() => {
    ;(window as unknown as RenewalWindow).renewalFixture.mode = 'refresh'
  })
  await page.clock.fastForward(60_000)
  await expect.poll(async () => (await readFixture()).savedWhenConfirmed).toEqual([true, true])
  expect((await readFixture()).account[0]).toMatchObject({
    id: 'bili-42',
    cookie: 'DedeUserID=42; SESSDATA=session-3; bili_jct=csrf-3',
    refreshToken: 'refresh-3',
  })
})
