import { once } from 'node:events'
import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'

import { expect, test, type Page } from '@playwright/test'

let server: Server | undefined
let origin = process.env.E2E_BASE_URL ?? ''

const types: Record<string, string> = {
  html: 'text/html',
  js: 'application/javascript',
  css: 'text/css',
}
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB8cAAAAASUVORK5CYII=',
  'base64',
)

test.beforeAll(async () => {
  if (origin) return
  await stat(new URL('../dist/_public/index.html', import.meta.url))
  server = createServer(async (request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
    const filename = /^\/_public\/assets\/[\w.-]+$/.test(pathname)
      ? pathname
      : '/_public/index.html'
    const asset = new URL(`../dist${filename}`, import.meta.url)
    try {
      await stat(asset)
      response.writeHead(200, {
        'Content-Type': types[filename.split('.').at(-1) ?? ''] ?? 'application/octet-stream',
      })
      createReadStream(asset).pipe(response)
    } catch {
      response.writeHead(404).end()
    }
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string')
    throw new Error('Unable to bind the public page test server')
  origin = `http://127.0.0.1:${address.port}`
})

test.afterAll(async () => {
  if (server)
    await new Promise<void>((resolve, reject) =>
      server?.close((error) => (error ? reject(error) : resolve())),
    )
})

const blocks = [
  {
    id: 'qa',
    type: 'feedback',
    props: {
      title: '会员提问',
      url: '/@compat/question-box',
      embed: true,
      defaultTag: '会员话题',
      showPublicQuestions: false,
    },
  },
  {
    id: 'safe',
    type: 'feedback',
    props: {
      title: '安全表单',
      embed: true,
      embedMode: 'iframe',
      url: 'https://docs.google.com/forms/d/e/form-id/viewform?embedded=true#ignored',
      height: 100,
    },
  },
  {
    id: 'refused',
    type: 'feedback',
    props: {
      title: '外站表单',
      embed: true,
      url: 'https://docs.google.com/forms/d/e/form-id/viewform?redirect=https://redirect.invalid',
    },
  },
  {
    id: 'unsafe',
    type: 'feedback',
    props: { title: '无效链接', embed: true, embedMode: 'iframe', url: 'javascript:alert(1)' },
  },
]

const weeks = [
  {
    year: 2026,
    week: 21,
    days: [[{ time: '20:00', title: '特刊首播', tag: '歌回' }], [], [], [], [], [], []],
  },
  {
    year: 2026,
    week: 22,
    days: [[{ time: '19:00', title: '下周电台', tag: '杂谈' }], [], [], [], [], [], []],
  },
]

interface PublicMocks {
  verifyIdentity?: boolean
  paused?: boolean
  schedule?: { weeks: typeof weeks; reserve: () => { syncEnabled: boolean; items: unknown[] } }
  submit?: (body: string, captcha: string | null) => void
  request?: (pathname: string) => void
}

async function mockPublic(page: Page, mocks: PublicMocks = {}) {
  await page.addInitScript(() => {
    Object.assign(window, {
      Cap: class {
        async solve() {
          return { token: 'test-captcha' }
        }
      },
    })
  })
  await page.route('https://docs.google.com/forms/**', (route) =>
    route.fulfill({ body: 'test form' }),
  )
  await page.route('https://fixtures.invalid/**', (route) =>
    route.fulfill({
      body: png,
      contentType: 'image/png',
      headers: { 'access-control-allow-origin': '*' },
    }),
  )
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const headers = {
      'access-control-allow-origin': request.headers().origin ?? '*',
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? '*',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    mocks.request?.(url.pathname)
    let result: { code: number; data?: unknown } = { code: 404 }
    switch (url.pathname) {
      case '/api/user/info':
        result = {
          code: 200,
          data: {
            id: 9102,
            name: '兼容性测试主播',
            extra: {
              templateTypes: { schedule: 'Magazine' },
              allowQuestionBoxUploadImage: true,
              allowQuestionBoxUnregistedUser: !mocks.verifyIdentity,
              questionBoxPaused: mocks.paused,
              questionBoxPauseMessage: '维护中，明日恢复',
              questionBoxNotice: '请先阅读提问须知。',
            },
          },
        }
        break
      case '/api/user-pages/get-user':
        result = {
          code: 200,
          data: JSON.stringify({
            version: 2,
            theme: { primaryColor: '#336699', backgroundColor: '#eef4fb' },
            home: { mode: 'block', block: { version: 1, blocks } },
          }),
        }
        break
      case '/api/qa/get-tags':
        result = { code: 200, data: ['会员话题', { name: '其他话题' }] }
        break
      case '/api/qa/get-public':
        result = {
          code: 200,
          data: [
            {
              id: 74,
              question: { message: '之前的公开提问' },
              answer: { message: '公开回答' },
              sendAt: 1760000000,
              isAnonymous: true,
            },
          ],
        }
        break
      case '/api/qa/send':
        mocks.submit?.(request.postData() ?? '', await request.headerValue('turnstile'))
        result = { code: 200, data: {} }
        break
      case '/api/schedule/get':
        result = { code: 200, data: mocks.schedule?.weeks ?? weeks }
        break
      case '/api/schedule/bili-reserve':
        if (mocks.schedule) result = { code: 200, data: mocks.schedule.reserve() }
        break
      case '/api/user-config/get-user':
        if (url.searchParams.get('name') === 'Template.Schedule.Magazine')
          result = {
            code: 200,
            data: JSON.stringify({
              heading: '主播已配置的特刊标题',
              accentColor: { r: 8, g: 92, b: 116, a: 1 },
              backgroundFile: [{ path: 'https://fixtures.invalid/background.png' }],
              portraitFile: [{ path: 'https://fixtures.invalid/cover.png' }],
            }),
          }
        break
    }
    return route.fulfill({ json: result, headers })
  })
}

async function expectNoHorizontalOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(1)
}

test('legacy feedback reuses question submission, drafts, attachments and visibility', async ({
  page,
}) => {
  const writes: { body: string; captcha: string | null }[] = []
  const requests: string[] = []
  await mockPublic(page, {
    request: (pathname) => requests.push(pathname),
    submit: (body, captcha) => writes.push({ body, captcha }),
  })
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${origin}/@compat`)
  await expect(page.getByRole('heading', { name: '会员提问' })).toBeVisible()
  await expect(page.getByRole('button', { name: '会员话题', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByText('请先阅读提问须知。')).toBeVisible()
  expect(requests).not.toContain('/api/qa/get-public')
  await expectNoHorizontalOverflow(page)

  const content = page.getByRole('textbox', { name: /^提问内容/ })
  await content.fill('请问下一次会员歌回是什么时间？')
  await page.getByRole('checkbox', { name: '允许主播在公开列表展示这条问答' }).uncheck()
  await page.reload()
  await expect(content).toHaveValue('请问下一次会员歌回是什么时间？')
  await expect(
    page.getByRole('checkbox', { name: '允许主播在公开列表展示这条问答' }),
  ).not.toBeChecked()
  const attachments = page.locator('input[type=file]')
  await attachments.setInputFiles({ name: 'first.png', mimeType: 'image/png', buffer: png })
  await attachments.setInputFiles({ name: 'second.png', mimeType: 'image/png', buffer: png })
  const previews = page.getByRole('img', { name: /待上传附图/ })
  await expect(previews).toHaveCount(2)
  await expect
    .poll(() => previews.first().evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  await page.getByRole('button', { name: '投递提问' }).click()
  await expect(page.getByText('提问已送达主播提问箱')).toBeVisible()
  expect(writes).toHaveLength(1)
  expect(writes[0]?.captcha).toBe('test-captcha')
  expect(writes[0]?.body).toContain('"tag":"会员话题"')
  expect(writes[0]?.body).toContain('"allowPublic":false')
  expect(writes[0]?.body).toContain('filename="first.png"')
  expect(writes[0]?.body).toContain('filename="second.png"')
  await page.goto(`${origin}/@compat/qa`)
  await expect(page.getByText('之前的公开提问')).toBeVisible()
  await expect(page.getByRole('button', { name: /本地投递记录 \(1\)/ })).toBeVisible()
})

test('feedback retains guest restrictions and allowlists external forms', async ({ page }) => {
  await mockPublic(page, { verifyIdentity: true })
  await page.goto(`${origin}/@compat`)
  await expect(page.getByText('需要身份认证')).toBeVisible()
  await expect(page.getByRole('button', { name: '投递提问' })).toBeDisabled()
  await page.getByRole('button', { name: '立即认证 B站账号' }).click()
  await expect(page.getByRole('dialog', { name: '观众身份认证' })).toBeVisible()
  await page.keyboard.press('Escape')
  const iframe = page.locator('iframe[title="外部留言表单"]')
  await expect(iframe).toHaveCount(1)
  await expect(iframe).toHaveAttribute(
    'src',
    'https://docs.google.com/forms/d/e/form-id/viewform?embedded=true',
  )
  await expect(iframe).toHaveAttribute(
    'sandbox',
    'allow-scripts allow-same-origin allow-forms allow-popups',
  )
  await expect(iframe).toHaveAttribute('referrerpolicy', 'no-referrer')
  await expect(iframe).toHaveAttribute('height', '200')
  await expect(page.getByText('该来源暂不支持安全内嵌，请使用上方按钮访问')).toBeVisible()
  await expect(page.getByText('留言链接无效')).toBeVisible()
  await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0)
})

test('schedule honors saved template config, switches week and downloads a real PNG', async ({
  page,
}) => {
  await mockPublic(page)
  await page.goto(`${origin}/@compat/schedule`)
  const poster = page.locator('[data-schedule-template="magazine"]')
  await expect(poster.getByRole('heading', { name: '主播已配置的特刊标题' })).toBeVisible()
  await expect(poster).toHaveCSS('--schedule-accent', 'rgba(8, 92, 116, 1)')
  await expect(poster).toHaveCSS('background-image', /background\.png/)
  await expect(poster.getByRole('img', { name: '兼容性测试主播的封面' })).toHaveAttribute(
    'src',
    /cover\.png/,
  )
  await expect(poster.getByText('特刊首播')).toBeVisible()
  await page.getByRole('button', { name: '下一周' }).click()
  await expect(poster.getByText('下周电台')).toBeVisible()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '保存图片' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toContain('2026-22')
  const image = await readFile((await download.path())!)
  expect(image.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect(image.readUInt32BE(16)).toBeGreaterThan(700)
  await poster.screenshot({ path: test.info().outputPath('magazine-desktop.png') })
  await page.setViewportSize({ width: 360, height: 800 })
  await expectNoHorizontalOverflow(page)
  await poster.screenshot({ path: test.info().outputPath('magazine-mobile.png') })
})

test('schedule previews all legacy template keys and falls back to the default list', async ({
  page,
}) => {
  await mockPublic(page)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.emulateMedia({ colorScheme: 'dark' })
  for (const template of [
    'pinky',
    'kawaii',
    'neon',
    'liveposter',
    'prismstage',
    'kinari',
    'retrodesktop',
    'timegrid',
    'default',
  ]) {
    await page.goto(`${origin}/@compat/schedule?template=${template}`)
    await expect(
      page.locator(`[data-schedule-template="${template}"]`).getByText('特刊首播').first(),
    ).toBeVisible()
    await expectNoHorizontalOverflow(page)
  }
  await page.goto(`${origin}/@compat/schedule?template=unknown`)
  await expect(
    page.locator('[data-schedule-template="default"]').getByText('下周电台').first(),
  ).toBeVisible()
})

test('schedule sync renders Bilibili reservations with the existing tag and no duplicates', async ({
  page,
}) => {
  const start = new Date('2026-05-18T20:00:00+08:00').getTime() / 1000
  await page.clock.setFixedTime(new Date('2026-05-18T17:00:00+08:00'))
  let syncEnabled = true
  await mockPublic(page, {
    schedule: {
      weeks: [
        {
          year: 2026,
          week: 21,
          days: [[{ title: '已有预约', time: '20:00', tag: '预约' }], [], [], [], [], [], []],
        },
      ],
      reserve: () => ({
        syncEnabled,
        items: [
          {
            sid: 1,
            title: '已有预约',
            time: '20:00',
            planStart: start,
            year: 2026,
            week: 21,
            dayOfWeek: 0,
          },
          {
            sid: 2,
            title: '同步直播',
            time: '21:00',
            planStart: start + 3600,
            year: 2026,
            week: 21,
            dayOfWeek: 0,
          },
          {
            sid: 3,
            title: '已过期预约',
            time: '14:00',
            planStart: start - 21600,
            year: 2026,
            week: 21,
            dayOfWeek: 0,
          },
        ],
      }),
    },
  })
  await page.goto(`${origin}/@compat/schedule`)
  const poster = page.locator('[data-schedule-template="magazine"]')
  const synced = poster.locator('.schedule-poster-event').filter({ hasText: '同步直播' })
  await expect(synced.getByText('预约', { exact: true })).toBeVisible()
  await expect(synced.locator('span[aria-hidden="true"]')).toHaveCSS(
    'background-color',
    'rgb(251, 114, 153)',
  )
  await expect(poster.getByText('已有预约', { exact: true })).toHaveCount(1)
  await expect(poster.getByText('已过期预约', { exact: true })).toHaveCount(0)

  syncEnabled = false
  await page.reload()
  await expect(poster.getByText('已有预约', { exact: true })).toBeVisible()
  await expect(synced).toHaveCount(0)
})
