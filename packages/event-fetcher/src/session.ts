import { createApiSelector } from './api'
import { requestBilibili } from './bilibili'
import type { CookieCloudConfig } from './config'
import { createLiveState, restartLive, stopLive, watchCookie } from './live'
import type { LiveState } from './live'
import { createUploader, shouldUpload } from './uploader'
import { ErrorCodes, FETCHER_VERSION } from './version'

export interface EventHub {
  readonly state: 'connected' | 'disconnected'
  start: () => Promise<void>
  stop: () => Promise<void>
  on: (method: string, handler: (...args: unknown[]) => unknown) => void
  onClose?: (handler: (error?: Error) => void) => void
  onReconnecting?: (handler: (error?: Error) => void) => void
  onReconnected?: (handler: () => void) => void
  send: (method: string, ...args: unknown[]) => Promise<void>
  invoke: (method: string, ...args: unknown[]) => Promise<unknown>
}

export interface LiveSession {
  onRaw: (listener: (raw: string) => void) => () => void
  onLost?: (listener: (reason: string) => void) => () => void
  start: (signal?: AbortSignal) => Promise<{ success: boolean; message: string }>
  stop: () => void
}

export interface FetcherRuntimeSettings {
  token: string
  cookie?: string
  cookieCloud?: CookieCloudConfig
  apiBaseUrl?: string
  failoverBaseUrl?: string
}

export interface FetcherDeps {
  fetch?: typeof fetch
  connectHub: (url: string) => EventHub
  connectLive?: (auth: import('@vtsuru/danmaku').DanmakuAuth) => LiveSession
  sleep?: (ms: number) => Promise<void>
  schedule?: (ms: number, fn: () => void) => () => void
  osInfo?: string
  version?: string
  log?: (message: string) => void
}

function defaultSchedule(ms: number, fn: () => void) {
  const timer = setInterval(fn, ms)
  return () => clearInterval(timer)
}

export function startFetcher(settings: FetcherRuntimeSettings, deps: FetcherDeps) {
  const controller = new AbortController()
  const done = runFetcher(settings, deps, controller.signal)
  return {
    done,
    stop: async () => {
      controller.abort()
      await done
    },
  }
}

async function runFetcher(settings: FetcherRuntimeSettings, deps: FetcherDeps, signal: AbortSignal) {
  const errors = new Map<string, string>()
  const queue: string[] = []
  const fetchImpl = deps.fetch ?? fetch
  const schedule = deps.schedule ?? defaultSchedule
  const version = deps.version ?? FETCHER_VERSION
  const log = deps.log ?? (() => undefined)
  let cookie = settings.cookie ?? ''
  const sleep = async (ms: number) => {
    if (signal.aborted) return
    await (deps.sleep ?? ((delay: number) => new Promise((resolve) => setTimeout(resolve, delay))))(ms)
  }
  const live = createLiveState(
    {
      signal,
      token: settings.token,
      cookieCloud: settings.cookieCloud,
      cookieEnabled: Boolean(settings.cookie || settings.cookieCloud),
      getCookie: () => cookie,
      setCookie: (value) => {
        cookie = value
      },
      queue,
      errors,
      api: createApiSelector(settings.apiBaseUrl, settings.failoverBaseUrl),
      fetch: fetchImpl,
      schedule,
      sleep,
      log,
    },
    deps.connectLive,
  )
  const runtime: FetcherRuntime = {
    hub: undefined,
    connecting: false,
    reconnectRequested: false,
    uploadStop: () => undefined,
    lastUpload: 0,
    live,
    queue,
    schedule,
    sleep,
    version,
    deps,
    uploader: undefined as never,
  }
  runtime.uploader = createUploader({
    queue,
    errors,
    osInfo: deps.osInfo ?? 'unknown',
    version,
    sleep,
    log,
    useCookie: () => live.cookieEnabled,
    onRoomChange: () => {
      void restartLive(live, '房间号改变，重新连接')
    },
    invoke: (bytes) => invokeUpload(runtime.hub, bytes),
  })
  const cookieStop = watchCookie(live)
  signal.addEventListener(
    'abort',
    () => {
      live.generation += 1
      runtime.uploadStop()
      cookieStop()
      stopLive(live)
      const hub = runtime.hub
      runtime.hub = undefined
      void hub?.stop()
    },
    { once: true },
  )

  await connectHub(runtime)
  await untilAborted(signal)
}

async function invokeUpload(hub: EventHub | undefined, bytes: Uint8Array) {
  if (!hub || hub.state !== 'connected') throw new Error('hub disconnected')
  return (await hub.invoke('UploadEvents', bytes)) as { Success: boolean; Message: string; Version?: string }
}

function untilAborted(signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal.aborted) resolve()
    else signal.addEventListener('abort', () => resolve(), { once: true })
  })
}

interface FetcherRuntime {
  hub?: EventHub
  connecting: boolean
  reconnectRequested: boolean
  uploadStop: () => void
  lastUpload: number
  live: LiveState
  queue: string[]
  schedule: NonNullable<FetcherDeps['schedule']>
  sleep: (ms: number) => Promise<void>
  version: string
  deps: FetcherDeps
  uploader: { flush: () => Promise<boolean> }
}

async function connectHub(runtime: FetcherRuntime) {
  if (runtime.live.signal.aborted || runtime.hub) return
  if (runtime.connecting) {
    runtime.reconnectRequested = true
    return
  }
  runtime.connecting = true
  runtime.reconnectRequested = false
  try {
    while (!runtime.live.signal.aborted) {
      const connection = runtime.deps.connectHub(
        `${runtime.live.api.current()}hub/event-fetcher?token=${encodeURIComponent(runtime.live.token)}`,
      )
      const hubState = bindHub(connection, runtime)
      try {
        await connection.start()
        if (hubState.disconnectedByServer || runtime.live.signal.aborted) {
          await connection.stop().catch(() => undefined)
          return
        }
        await connection.send('ConnectFinished', runtime.version, runtime.live.cookieEnabled)
        if (hubState.disconnectedByServer || runtime.live.signal.aborted) {
          await connection.stop().catch(() => undefined)
          return
        }
        runtime.hub = connection
        runtime.live.errors.delete(ErrorCodes.UNABLE_CONNECTTOHUB)
        runtime.live.log('已连接至 VTsuru 服务器')
        runtime.uploadStop()
        runtime.uploadStop = runtime.schedule(1_000, () => {
          if (!shouldUpload(runtime.queue.length, Date.now() - runtime.lastUpload)) return
          runtime.lastUpload = Date.now()
          void runtime.uploader.flush()
        })
        if (!runtime.live.active) void restartLive(runtime.live, '连接弹幕')
        return
      } catch (error) {
        if (runtime.hub === connection) runtime.hub = undefined
        if (hubState.disconnectedByServer || runtime.live.signal.aborted) {
          await connection.stop().catch(() => undefined)
          return
        }
        const message = error instanceof Error ? error.message : String(error)
        runtime.live.errors.set(ErrorCodes.UNABLE_CONNECTTOHUB, `无法连接至 VTsuru 服务器: ${message}`)
        runtime.live.api.fail()
        runtime.live.log(`无法连接至 VTsuru 服务器: ${message}`)
        await connection.stop().catch(() => undefined)
        await runtime.sleep(5_000)
      }
    }
  } finally {
    runtime.connecting = false
    if (runtime.reconnectRequested && !runtime.hub && !runtime.live.signal.aborted) {
      runtime.reconnectRequested = false
      void connectHub(runtime)
    }
  }
}

function bindHub(connection: EventHub, runtime: FetcherRuntime) {
  const state = { disconnectedByServer: false }
  connection.on('Finished', () => undefined)
  connection.on('ConnectClient', () => undefined)
  connection.on('Standby', (...args) => {
    if (state.disconnectedByServer || runtime.live.signal.aborted || (runtime.hub && runtime.hub !== connection)) return
    const message = String(args[0] ?? '')
    runtime.live.log(message ? `当前实例已让位: ${message}` : '当前实例已让位')
  })
  connection.on('Disconnect', async (...args) => {
    if (state.disconnectedByServer || (runtime.hub && runtime.hub !== connection)) return
    state.disconnectedByServer = true
    const message = String(args[0] ?? '')
    const retryMs = message.includes('Token') || message.includes('未认证') ? 30_000 : 5_000
    runtime.live.log(`被服务端断开连接: ${message}，将于 ${retryMs / 1_000}s 后重连`)
    stopLive(runtime.live)
    runtime.uploadStop()
    if (runtime.hub === connection) runtime.hub = undefined
    await connection.stop().catch(() => undefined)
    await runtime.sleep(retryMs)
    if (!runtime.live.signal.aborted) void connectHub(runtime)
  })
  connection.on('Request', async (...args) => {
    const url = String(args[0] ?? '')
    const method = String(args[1] || 'GET')
    const result = await requestBilibili({
      url,
      method,
      body: typeof args[2] === 'string' ? args[2] : null,
      useCookie: Boolean(args[3]),
      cookieEnabled: runtime.live.cookieEnabled,
      cookie: runtime.live.getCookie(),
      fetch: runtime.live.fetch,
    })
    if (!result.Success) runtime.live.log(`[Request] ${method} ${url} 失败: ${result.Message}`)
    return result
  })
  connection.onReconnecting?.((error) => {
    if (state.disconnectedByServer || runtime.live.signal.aborted || runtime.hub !== connection) return
    const detail = error?.message ? `: ${error.message}` : ''
    runtime.live.log(`与 VTsuru 服务器连接中断，正在自动重连${detail}`)
  })
  connection.onReconnected?.(() => {
    if (state.disconnectedByServer || runtime.live.signal.aborted || runtime.hub !== connection) return
    runtime.live.errors.delete(ErrorCodes.UNABLE_CONNECTTOHUB)
    runtime.live.log('已重新连接至 VTsuru 服务器')
    void connection.send('ConnectFinished', runtime.version, runtime.live.cookieEnabled).catch((error) => {
      runtime.live.log(`重连后同步状态失败: ${error instanceof Error ? error.message : String(error)}`)
    })
  })
  connection.onClose?.((error) => {
    if (state.disconnectedByServer || runtime.live.signal.aborted || runtime.hub !== connection) return
    runtime.hub = undefined
    runtime.uploadStop()
    runtime.live.api.fail()
    const detail = error?.message ? `: ${error.message}` : ''
    runtime.live.errors.set(ErrorCodes.UNABLE_CONNECTTOHUB, `无法连接至 VTsuru 服务器${detail}`)
    runtime.live.log(`与 VTsuru 服务器连接断开，准备重连${detail}`)
    void reconnectAfterClose(runtime)
  })
  return state
}

async function reconnectAfterClose(runtime: FetcherRuntime) {
  await runtime.sleep(5_000)
  if (!runtime.live.signal.aborted) await connectHub(runtime)
}
