import { createReadStream, existsSync, statSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import type { Page, test as playwrightTest } from '@playwright/test'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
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

export function serveBuiltHosts(test: typeof playwrightTest): () => string {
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

  return () => baseUrl
}

export function mockRealtimeGateway(
  page: Page,
  onInvocation: (target: string, args: unknown[]) => unknown[] | undefined,
  handshake = Promise.resolve(),
) {
  const delimiter = '\x1e'
  return page.routeWebSocket(/\/hub\/realtime(?:\?|$)/, (socket) => {
    socket.onMessage((message) => {
      for (const text of message.toString().split(delimiter).filter(Boolean)) {
        const frame: {
          protocol?: string
          invocationId?: string
          target?: string
          arguments?: unknown[]
        } = JSON.parse(text)
        if (frame.protocol) {
          void (async () => {
            await handshake
            socket.send(`{}${delimiter}`)
          })()
        }
        if (frame.invocationId === undefined || !frame.target) continue
        socket.send(`${JSON.stringify({ type: 3, invocationId: frame.invocationId })}${delimiter}`)
        const event = onInvocation(frame.target, frame.arguments ?? [])
        if (event) {
          socket.send(
            `${JSON.stringify({ type: 1, target: 'Event', arguments: event })}${delimiter}`,
          )
        }
      }
    })
  })
}
