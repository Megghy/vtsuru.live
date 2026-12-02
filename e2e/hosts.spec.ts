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

  if (pathname === '/obs' || pathname.startsWith('/obs/')) {
    return { filePath: path.join(distRoot, 'obs', 'index.html'), status: 200 }
  }
  if (pathname === '/client' || pathname.startsWith('/client/')) {
    return { filePath: path.join(distRoot, 'client', 'index.html'), status: 200 }
  }
  if (
    pathname.startsWith('/@') ||
    pathname.startsWith('/%40') ||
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

const hostCases = [
  { route: '/', host: 'studio', buttonText: 'Counter: 0', afterClick: 'Counter: 1' },
  { route: '/obs-store', host: 'studio', buttonText: 'Counter: 0', afterClick: 'Counter: 1' },
  { route: '/obs/scene', host: 'obs', buttonText: 'Tick: 0', afterClick: 'Tick: 1' },
  {
    route: '/@demo',
    host: 'public-page',
    buttonText: 'Interactions: 0',
    afterClick: 'Interactions: 1',
  },
  {
    route: '/%40demo',
    host: 'public-page',
    buttonText: 'Interactions: 0',
    afterClick: 'Interactions: 1',
  },
  { route: '/client', host: 'desktop', buttonText: 'Connect Fetcher', afterClick: 'Connected' },
] as const

for (const item of hostCases) {
  test(`host ${item.host} mounts cleanly at ${item.route}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(msg.text())
      }
    })

    await page.goto(`${baseUrl}${item.route}`, { waitUntil: 'networkidle' })
    await expect(page.locator(`main[data-host="${item.host}"]`)).toBeVisible()

    const btn = page.getByRole('button', { name: item.buttonText })
    await btn.click()
    await expect(page.getByRole('button', { name: item.afterClick })).toBeVisible()

    expect(errors).toEqual([])
  })
}

test('missing hashed asset returns 404 instead of index.html', async ({ request }) => {
  test.skip(Boolean(process.env.E2E_BASE_URL), 'dist-only asset 404 check')
  const res = await request.get(`${baseUrl}/_public/assets/nonexistent-hash.js`)
  expect(res.status()).toBe(404)
})
