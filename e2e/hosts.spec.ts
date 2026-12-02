import { createReadStream, existsSync, statSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { expect, test } from '@playwright/test'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distRoot = path.join(repoRoot, 'dist')

const mimeTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

function resolveDistFile(pathname: string): { filePath: string; status: number } {
  const isAssetPath =
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/obs/assets/') ||
    pathname.startsWith('/_public/assets/') ||
    pathname.startsWith('/client/assets/')

  const directPath = path.join(distRoot, pathname.replace(/^\/+/, ''))
  if (existsSync(directPath) && statSync(directPath).isFile()) {
    return { filePath: directPath, status: 200 }
  }

  if (isAssetPath) {
    return { filePath: '', status: 404 }
  }

  if (
    pathname === '/obs' ||
    pathname.startsWith('/obs/') ||
    /^\/obs-store\/(?!.*-manage\/?$)[^/]+\/?$/.test(pathname)
  ) {
    return { filePath: path.join(distRoot, 'obs', 'index.html'), status: 200 }
  }
  if (pathname === '/client' || pathname.startsWith('/client/')) {
    return { filePath: path.join(distRoot, 'client', 'index.html'), status: 200 }
  }
  if (
    pathname.startsWith('/@') ||
    pathname.startsWith('/%40') ||
    pathname.startsWith('/user/') ||
    pathname === '/_public' ||
    pathname.startsWith('/_public/')
  ) {
    return { filePath: path.join(distRoot, '_public', 'index.html'), status: 200 }
  }

  return { filePath: path.join(distRoot, 'index.html'), status: 200 }
}

let server: http.Server | null = null
let baseUrl = process.env.E2E_BASE_URL ?? ''

test.beforeAll(async () => {
  if (baseUrl) return
  server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
    const resolved = resolveDistFile(reqUrl.pathname)
    if (resolved.status === 404 || !resolved.filePath || !existsSync(resolved.filePath)) {
      res.writeHead(404)
      res.end('Not Found')
      return
    }
    const ext = path.extname(resolved.filePath)
    res.writeHead(200, { 'content-type': mimeTypes[ext] ?? 'application/octet-stream' })
    createReadStream(resolved.filePath).pipe(res)
  })

  await new Promise<void>((resolve) => {
    server?.listen(0, '127.0.0.1', () => {
      const addr = server?.address()
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`
      }
      resolve()
    })
  })
})

test.afterAll(async () => {
  if (!server) return
  await new Promise<void>((resolve) => server?.close(() => resolve()))
})

function trackRuntimeErrors(page: import('@playwright/test').Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text()
      // 忽略本地无真实后端/外网镜像时预期的网络请求失败日志
      if (
        /Failed to load resource|ERR_CONNECTION|ERR_NAME_NOT_RESOLVED|api\.vtsuru|font\.webcache/.test(
          text,
        )
      ) {
        return
      }
      errors.push(text)
    }
  })
  return errors
}

test('studio & desktop route boundaries stay intact', async ({ page }) => {
  const errors = trackRuntimeErrors(page)

  for (const route of [
    '/',
    '/docs',
    '/docs/getting-started/quick-start',
    '/live',
    '/bili-auth',
    '/obs-store',
    '/obs-store/clock-manage',
  ]) {
    await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('main[data-host="studio"]')).toBeVisible()
  }

  await page.goto(`${baseUrl}/client`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="desktop"]')).toBeVisible()

  expect(errors).toEqual([])
})

test('apps/studio auth gate, manage pages, live-dashboard, obs-scene editor and user-page builder work cleanly', async ({
  page,
}) => {
  const errors = trackRuntimeErrors(page)

  // 1. 未登录访问 /manage 时显示鉴权门禁，点击演示模式进入工作台
  await page.goto(`${baseUrl}/manage`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('button', { name: '使用演示账号体验工作台' })).toBeVisible()
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await expect(page.getByText('VTSURU CENTER')).toBeVisible()

  // 2. 遍历核心主播管理页、观众中心与组织页
  for (const route of [
    '/manage/song-list',
    '/manage/live-request',
    '/manage/music-request',
    '/manage/danmuji',
    '/manage/schedule',
    '/manage/question-box',
    '/manage/point',
    '/manage/queue',
    '/manage/lottery',
    '/manage/live-lottery',
    '/manage/vote',
    '/manage/video-collect',
    '/manage/video-collect/demo-vc-1',
    '/manage/history',
    '/manage/live',
    '/manage/live/demo-live-1',
    '/manage/analyze',
    '/manage/event',
    '/manage/fans',
    '/manage/forum',
    '/manage/speech',
    '/manage/qq-bot',
    '/manage/tools',
    '/manage/tools/qrcode',
    '/manage/obs-store',
    '/manage/user/points',
    '/manage/user/grants',
    '/manage/user/orders',
    '/manage/user/history',
    '/manage/user/qa',
    '/manage/user/video-collect',
    '/manage/user/requests',
    '/manage/user/forum',
    '/manage/user/fan-card',
    '/manage/user/settings',
    '/org',
    '/org/1',
  ]) {
    await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('main[data-host="studio"]')).toBeVisible()
    await expect(page.locator('header h1').first()).toBeVisible()
  }

  // 邀请加入页 & 开放直播免登录控制台与工具箱
  await page.goto(`${baseUrl}/join?type=member&token=demo-token`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  await page.goto(`${baseUrl}/open-live`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()
  await expect(page.getByText('幻星').or(page.getByText('开放直播')).first()).toBeVisible()

  await page.goto(`${baseUrl}/open-live/lottery`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  await page.goto(`${baseUrl}/open-live/tools`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  // 独立提问箱投屏控制台 + 视频征集公开投稿/鉴赏舞台
  await page.goto(`${baseUrl}/question-display`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  await page.goto(`${baseUrl}/video-collect/demo-vc-1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  await page.goto(`${baseUrl}/video-collect/list/demo-vc-1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()

  expect(errors).toEqual([])
})

test('Batch 5 workbenches: live-dashboard, obs-scene-editor and user-page-builder work cleanly', async ({
  page,
}) => {
  const errors = trackRuntimeErrors(page)

  await page.goto(`${baseUrl}/manage`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: '使用演示账号体验工作台' }).click()
  await expect(page.getByText('VTSURU CENTER')).toBeVisible()

  // 1. 实时播控台（跨宿主包 @vtsuru/live-dashboard：ResizableSplitpanes + 13 工具面板）
  await page.goto(`${baseUrl}/live-dashboard`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="studio"]')).toBeVisible()
  await expect(page.locator('[data-slot="resizable-panel-group"]').first()).toBeVisible()
  await expect(page.getByText('Web 只读监控模式')).toBeVisible()
  const reminderBtn = page.getByRole('button', { name: '开始直播' })
  if (await reminderBtn.isVisible().catch(() => false)) {
    await reminderBtn.click()
  }
  await page.getByRole('button', { name: '打点', exact: true }).first().click()
  const markDialog = page.getByRole('dialog', { name: '记录高光打点' })
  await expect(markDialog).toBeVisible()
  await markDialog.getByRole('button', { name: '保存打点' }).click()

  // 2. OBS 场景编辑器（分组钻入 + 15 种遮罩 + OBS 槽位输出弹窗）
  await page.goto(`${baseUrl}/manage/obs-scene-editor`, { waitUntil: 'domcontentloaded' })
  const slotBtn = page.getByRole('button', { name: /OBS 槽位输出/ })
  await expect(slotBtn).toBeVisible()
  await slotBtn.click()
  const slotDialog = page.getByRole('dialog', { name: /OBS 浏览器源槽位/ })
  await expect(slotDialog).toBeVisible()
  await expect(slotDialog.getByRole('textbox').first()).toHaveValue(/\/obs\/scene\?/)
  await page.keyboard.press('Escape')

  // 3. 个人主页可视化构建器（7 套模板 + 智能取色 + 全量 46 类 Block）
  await page.goto(`${baseUrl}/manage/user-page-builder`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('区块编排')).toBeVisible()
  const themeBtn = page.getByRole('button', { name: '模板与主题' })
  await expect(themeBtn).toBeVisible()
  await themeBtn.click()
  await expect(
    page.getByRole('tabpanel', { name: '整站模板 (7)' }).getByText('信号控制台'),
  ).toBeVisible()

  expect(errors).toEqual([])
})

test('apps/obs mounts transparent scene player, danmuji demo and legacy /obs-store widget', async ({
  page,
}) => {
  const errors = trackRuntimeErrors(page)

  await page.goto(`${baseUrl}/obs/scene?demo=1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(bg).toBe('rgba(0, 0, 0, 0)')

  // 验证槽位过滤参数不报错
  await page.goto(`${baseUrl}/obs/scene?demo=1&slot=global`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()

  // 弹幕机演示流
  await page.goto(`${baseUrl}/obs/danmuji?demo=1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()

  // 线上旧链接 /obs-store/clock 与新增高阶挂件路由到 apps/obs
  await page.goto(`${baseUrl}/obs-store/clock?demo=1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()

  await page.goto(`${baseUrl}/obs-store/gamepad?type=xbox&demo=1`, {
    waitUntil: 'domcontentloaded',
  })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()

  await page.goto(`${baseUrl}/obs-store/wheel?demo=1`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="obs"]')).toBeVisible()

  expect(errors).toEqual([])
})

test('apps/public-page mounts /@demo, /%40demo, /user/demo and 4 site shell templates', async ({
  page,
}) => {
  const errors = trackRuntimeErrors(page)

  await page.goto(`${baseUrl}/%40demo`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible()
  await expect(page).toHaveURL(/\/@demo/)

  await page.goto(`${baseUrl}/user/demo`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible()

  for (const tpl of ['broadcast-hud', 'liquid-prism', 'acid-desktop', 'raw-brutalist']) {
    await page.goto(`${baseUrl}/@demo?template=${tpl}`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator(`[data-site-template="${tpl}"]`)).toBeVisible()
  }

  // 验证内置子页路由
  await page.goto(`${baseUrl}/@demo/song-list`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible()

  await page.goto(`${baseUrl}/@demo/schedule`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible()

  await page.goto(`${baseUrl}/@demo/qa`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('heading', { name: /提问箱/ })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('未找到页面')).toHaveCount(0)

  expect(errors).toEqual([])
})

test('apps/public-page has zero horizontal overflow at 360px mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  for (const route of [
    '/@demo',
    '/@demo/song-list',
    '/@demo/schedule',
    '/@demo/qa',
    '/@demo/goods',
  ]) {
    await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('main[data-host="public-page"]')).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)
  }
})

test('apps/public-page renders isolated .tsx sandbox iframe in custom mode', async ({ page }) => {
  const errors = trackRuntimeErrors(page)
  await page.goto(`${baseUrl}/@demo?mode=custom`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main[data-host="public-page"]')).toBeVisible()
  const iframe = page.locator('iframe[sandbox*="allow-scripts"]').first()
  await expect(iframe).toBeVisible({ timeout: 10_000 })
  const frame = page.frameLocator('iframe[sandbox*="allow-scripts"]').first()
  await expect(frame.getByText('TSX SANDBOX LIVE')).toBeVisible({ timeout: 10_000 })
  expect(errors).toEqual([])
})

test('missing hashed asset returns 404 instead of HTML fallback', async ({ request }) => {
  test.skip(
    Boolean(process.env.E2E_BASE_URL),
    'Static asset 404 check runs against built dist server',
  )
  const res = await request.get(`${baseUrl}/assets/does-not-exist.js`)
  expect(res.status()).toBe(404)
})
