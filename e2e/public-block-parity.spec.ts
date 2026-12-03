import { createReadStream, existsSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import path from 'node:path'

import { expect, test, type Page } from '@playwright/test'

const distDir = process.env.E2E_PUBLIC_DIST_DIR ?? path.resolve('dist/_public')
const assetTypes: Record<string, string> = {
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.html': 'text/html',
}
let baseUrl = process.env.E2E_BASE_URL ?? ''
let server: Server | undefined

const IMAGE_URL = 'https://fixture.example.test/cover.svg'
const AVATAR_URL = 'https://fixture.example.test/avatar.svg'

const legacySettings = {
  version: 2,
  home: {
    mode: 'block',
    block: {
      version: 2,
      blocks: [
        {
          id: 'profile',
          type: 'profile',
          props: { displayName: '公开页资料', bio: '第一行\n第二行' },
        },
        {
          id: 'bili',
          type: 'biliInfo',
          props: {
            variant: 'compact',
            spaceUrl: 'https://space.bilibili.com/4321',
            showLiveRoom: false,
          },
        },
        {
          id: 'live',
          type: 'liveStatus',
          props: {
            variant: 'compact',
            showTitle: false,
            showArea: true,
            showCover: true,
            showButtons: false,
          },
        },
        {
          id: 'cover',
          type: 'image',
          props: {
            imageFile: { path: IMAGE_URL },
            alt: '上传图片',
            maxWidth: '300px',
            maxHeight: '120px',
            shape: 'square',
          },
        },
        {
          id: 'gallery',
          type: 'imageGallery',
          props: {
            layout: 'carousel',
            maxHeight: '300px',
            showArrow: true,
            showDots: true,
            fit: 'contain',
            items: [
              { imageFile: { path: IMAGE_URL }, alt: '轮播封面' },
              { url: AVATAR_URL, alt: '轮播头像' },
            ],
          },
        },
        {
          id: 'actions',
          type: 'buttons',
          props: {
            items: [
              { label: '查看子页', page: 'test' },
              { label: '返回主页', page: 'home' },
            ],
            direction: 'vertical',
            gap: 10,
            fullWidth: true,
            variant: 'secondary',
          },
        },
        {
          id: 'rainbow',
          type: 'button',
          props: {
            label: '彩虹外链',
            url: 'https://example.test/',
            size: 'lg',
            radius: 'pill',
            effect: 'rainbow',
            align: 'center',
          },
        },
        {
          id: 'list',
          type: 'streamSchedule',
          props: {
            layout: 'list',
            weeksCount: 1,
            showIcs: false,
            showTag: true,
            highlightToday: true,
          },
        },
      ],
    },
  },
  pages: {
    test: {
      mode: 'block',
      title: '测试子页',
      block: {
        version: 2,
        blocks: [
          {
            id: 'back',
            type: 'button',
            props: { label: '返回上一页', back: true, effect: 'wiggle' },
          },
          {
            id: 'bili-card',
            type: 'biliInfo',
            props: {
              variant: 'card',
              showName: false,
              showStats: false,
              showAvatar: false,
              showSign: false,
              showButtons: false,
            },
          },
          {
            id: 'table',
            type: 'streamSchedule',
            props: {
              layout: 'table',
              weeksCount: 2,
              showIcs: true,
              showTag: false,
              highlightToday: false,
            },
          },
        ],
      },
    },
  },
}

const weeks = [
  {
    year: 2026,
    week: 38,
    days: [[{ title: '周一节目', tag: '歌回', tagColor: '#b05788', time: '20:00' }]],
  },
  { year: 2026, week: 39, days: [[{ title: '第二周节目', tag: '闲聊', time: '21:00' }]] },
]

test.beforeAll(async () => {
  if (baseUrl) return
  server = createServer((req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost')
    const file = /^\/(?:@|%40)/i.test(pathname)
      ? path.join(distDir, 'index.html')
      : path.join(distDir, pathname.replace(/^\/_public\//, ''))
    const mimeType = assetTypes[path.extname(file)]
    if (!mimeType || !existsSync(file)) {
      res.writeHead(404).end()
      return
    }
    res.setHeader('content-type', mimeType)
    createReadStream(file).pipe(res)
  })
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (typeof address === 'object' && address) baseUrl = `http://127.0.0.1:${address.port}`
})

test.afterAll(async () => {
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()))
})

async function openLegacyFixture(page: Page) {
  await page.clock.setFixedTime(new Date(2026, 8, 14, 12))
  await page.route('https://fixture.example.test/*.svg', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="#834774"/></svg>',
    }),
  )
  await page.route('**/api/**', async (route) => {
    const { pathname } = new URL(route.request().url())
    switch (pathname) {
      case '/api/user/info':
        return route.fulfill({
          json: {
            code: 200,
            data: {
              id: 123,
              name: 'compatibility',
              biliId: 1234,
              biliRoomId: 8123,
              streamerInfo: {
                name: '主播名',
                faceUrl: AVATAR_URL,
                frameUrl: IMAGE_URL,
                title: '隐藏的直播标题',
                isStreaming: true,
                area: '单机游戏',
                parentArea: '游戏',
              },
            },
          },
        })
      case '/api/user-pages/get-user':
        return route.fulfill({ json: { code: 200, data: JSON.stringify(legacySettings) } })
      case '/api/vtsuru/bili-user-info/1234':
        return route.fulfill({
          json: {
            code: 0,
            data: {
              card: {
                name: 'B站昵称',
                face: AVATAR_URL,
                sign: 'B站签名',
                fans: 986,
                attention: 22,
                archive_count: 31,
              },
            },
          },
        })
      case '/api/schedule/get':
        return route.fulfill({ json: { code: 200, data: weeks } })
      default:
        return route.fulfill({ json: { code: 200, data: null } })
    }
  })
  await page.goto(`${baseUrl}/@compatibility?as=managed-owner`)
}

for (const dimensions of [
  { width: 1280, height: 800 },
  { width: 360, height: 800 },
]) {
  test(`renders persisted public blocks at ${dimensions.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(dimensions)
    await page.emulateMedia({ colorScheme: dimensions.width === 360 ? 'dark' : 'light' })
    await openLegacyFixture(page)

    const profile = page.locator('#profile')
    await expect(profile.getByRole('heading', { name: '公开页资料' })).toHaveCSS(
      'font-size',
      '32px',
    )
    await expect(profile.getByRole('img', { name: '公开页资料' })).toHaveJSProperty(
      'naturalWidth',
      600,
    )
    await expect(profile.getByText('第一行 第二行')).toHaveCSS('white-space', 'pre-wrap')
    const bili = page.locator('#bili')
    await expect(bili.getByRole('img', { name: 'B站昵称' })).toBeVisible()
    await expect(bili.getByText('B站签名')).toBeVisible()
    await expect(bili.locator('dd')).toHaveText(['986', '22', '31'])
    await expect(bili.getByRole('link')).toHaveAttribute('href', 'https://space.bilibili.com/4321')
    const live = page.locator('#live')
    await expect(live.locator(`img[src="${IMAGE_URL}"]`)).toBeVisible()
    await expect(live.getByText('游戏 / 单机游戏')).toBeVisible()
    await expect(live.getByText('隐藏的直播标题')).toHaveCount(0)
    await expect(live.getByRole('link')).toHaveCount(0)

    const image = page.getByRole('img', { name: '上传图片' })
    await image.scrollIntoViewIfNeeded()
    await expect(image).toHaveJSProperty('naturalWidth', 600)
    await expect(image).toHaveCSS('height', '120px')
    await expect(image).toHaveCSS('width', '240px')
    await expect(image).toHaveCSS('border-radius', '0px')
    const gallery = page.locator('#gallery')
    const firstSlide = gallery.getByRole('img', { name: '轮播封面' })
    await expect(firstSlide).toHaveCSS('height', '300px')
    await expect(firstSlide).toHaveCSS('object-fit', 'contain')
    await gallery.getByRole('button', { name: '下一张' }).click()
    await expect(gallery.getByRole('img', { name: '轮播头像' })).toBeVisible()
    await expect(gallery.getByRole('button', { name: '切换到第 2 张图片' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    const actions = page.locator('#actions')
    const open = actions.getByRole('link', { name: '查看子页' })
    const home = actions.getByRole('link', { name: '返回主页' })
    await expect(open.locator('..')).toHaveCSS('flex-direction', 'column')
    expect((await home.boundingBox())?.y).toBeGreaterThan((await open.boundingBox())!.y)
    await expect(page.getByRole('link', { name: '彩虹外链' })).toHaveClass(
      /vtsuru-btn--effect-rainbow/,
    )
    const list = page.locator('#list')
    await expect(list.getByRole('listitem')).toHaveCount(1)
    await expect(list.getByText('今天')).toBeVisible()
    await expect(list.getByText('#歌回')).toHaveCSS('color', 'rgb(176, 87, 136)')
    await expect(list.getByLabel('订阅直播日程')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      dimensions.width,
    )
    await page.screenshot({
      path: testInfo.outputPath(`legacy-blocks-${dimensions.width}.png`),
      fullPage: true,
      animations: 'disabled',
    })

    await open.click()
    await expect(page).toHaveURL(/\/@compatibility\/test\?as=managed-owner$/)
    await expect(page.locator('#bili-card').getByText(/Bilibili/)).toBeVisible()
    await expect(page.locator('#bili-card').getByText('B站昵称')).toHaveCount(0)
    await expect(page.locator('#bili-card').getByRole('img')).toHaveCount(0)
    await expect(page.locator('#bili-card').getByRole('link')).toHaveCount(0)
    const schedule = page.getByRole('table', { name: '直播日程表' })
    await expect(schedule.getByRole('row')).toHaveCount(3)
    await expect(schedule.getByText('今天')).toHaveCount(0)
    await expect(schedule.getByText('#歌回')).toHaveCount(0)
    await expect(page.getByRole('link', { name: '打开日历' })).toHaveAttribute(
      'href',
      /^webcal:\/\/.*\/api\/schedule\/123\.ics/,
    )
    await page.getByRole('button', { name: '返回上一页' }).press('Enter')
    await expect(page).toHaveURL(/\/@compatibility\?as=managed-owner$/)
  })
}
