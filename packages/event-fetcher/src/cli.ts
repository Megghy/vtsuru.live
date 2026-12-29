import { existsSync } from 'node:fs'
import { platform, version } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { loadFetcherSettings, readConfigFile } from './config'
import { startHealthServer } from './health'
import { createSignalRHub } from './hub'
import { startFetcher } from './session'
import { FETCHER_VERSION } from './version'

function configPath() {
  return [join(process.cwd(), 'config.json'), join(dirname(fileURLToPath(import.meta.url)), 'config.json')].find(
    (path) => existsSync(path),
  )
}

function maskToken(token: string) {
  return `${token.slice(0, Math.min(4, token.length))}***`
}

const settings = loadFetcherSettings(process.env, readConfigFile(configPath()))
const mode = settings.cookieCloud ? 'CookieCloud' : settings.cookie ? 'Cookie 直连' : '开放平台 (OpenLive)'
console.log(
  `[event-fetcher] 启动 v${FETCHER_VERSION} | 模式: ${mode} | 实例数: ${settings.tokens.length} (${settings.tokens.map(maskToken).join(', ')})`,
)

const port = Number(process.env.PORT || 0)
const health = port > 0 ? await startHealthServer(port) : undefined
if (health) console.log(`[event-fetcher] 健康检查监听 0.0.0.0:${health.port}`)

const running: Array<ReturnType<typeof startFetcher>> = []

for (const [index, token] of settings.tokens.entries()) {
  if (index > 0) await new Promise((resolve) => setTimeout(resolve, 2_000))
  running.push(
    startFetcher(
      {
        token,
        cookie: settings.cookie,
        cookieCloud: settings.cookieCloud,
        apiBaseUrl: settings.apiBaseUrl,
        failoverBaseUrl: settings.failoverBaseUrl,
      },
      {
        connectHub: createSignalRHub,
        osInfo: `${platform()} ${version()}`,
        log: (message) => console.log(`[event-fetcher:${index}] ${message}`),
      },
    ),
  )
}

async function shutdown() {
  await Promise.all(running.map((fetcher) => fetcher.stop()))
  await health?.close()
}

process.on('SIGINT', () => void shutdown().finally(() => process.exit(0)))
process.on('SIGTERM', () => void shutdown().finally(() => process.exit(0)))
