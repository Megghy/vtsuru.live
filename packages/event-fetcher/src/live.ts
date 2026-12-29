import { connectDanmaku } from '@vtsuru/danmaku'

import { fetchAccount } from './account'
import type { createApiSelector } from './api'
import type { CookieCloudConfig } from './config'
import { fetchCookieCloud } from './cookieCloud'
import { resolveDirectAuth } from './direct'
import { openLiveHeartbeat, resolveOpenLiveAuth } from './openLive'
import type { FetcherDeps, LiveSession } from './session'
import { ErrorCodes } from './version'

type ApiSelector = ReturnType<typeof createApiSelector>

const MAX_QUEUE_EVENTS = 10_000

export interface LiveState {
  signal: AbortSignal
  token: string
  cookieCloud?: CookieCloudConfig
  cookieEnabled: boolean
  getCookie: () => string
  setCookie: (cookie: string) => void
  queue: string[]
  errors: Map<string, string>
  api: ApiSelector
  fetch: typeof fetch
  connectLive: NonNullable<FetcherDeps['connectLive']>
  schedule: NonNullable<FetcherDeps['schedule']>
  sleep: (ms: number) => Promise<void>
  log: (message: string) => void
  live?: LiveSession
  active: boolean
  generation: number
  heartbeatStop: () => void
}

export function stopLive(state: LiveState) {
  state.active = false
  state.heartbeatStop()
  state.heartbeatStop = () => undefined
  state.live?.stop()
  state.live = undefined
}

export function rememberLiveError(state: LiveState, error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  if (error instanceof Error && error.name === ErrorCodes.ACCOUNT_NOT_BIND) {
    state.errors.set(ErrorCodes.ACCOUNT_NOT_BIND, message)
    state.log(message)
    return
  }
  if (error instanceof Error && error.name === ErrorCodes.COOKIE_CLIENT_UNABLE_GET_USER_INFO) {
    state.errors.set(ErrorCodes.COOKIE_CLIENT_UNABLE_GET_USER_INFO, message)
    state.log(message)
    return
  }
  if (message.includes('Cookie')) state.errors.set(ErrorCodes.COOKIE_CLIENT_UNABLE_GET_COOKIE, message)
  else if (state.cookieEnabled) state.errors.set(ErrorCodes.ACCOUNT_UNABLE_GET_INFO, message)
  else state.errors.set(ErrorCodes.OPEN_LIVE_UNABLE_START_GAME, `[OpenLive] 无法开启场次: ${message}`)
  state.log(message)
}

export async function refreshCookie(state: LiveState) {
  if (!state.cookieCloud) return
  state.setCookie(await fetchCookieCloud({ ...state.cookieCloud, fetch: state.fetch }))
  state.errors.delete(ErrorCodes.COOKIE_CLIENT_UNABLE_GET_COOKIE)
}

async function fetchAccountWithFailover(state: LiveState, base: string) {
  try {
    return await fetchAccount(base, state.token, state.fetch)
  } catch (error) {
    if (!(error instanceof Error && error.name === ErrorCodes.ACCOUNT_NOT_BIND)) state.api.fail()
    throw error
  }
}

async function resolveOpenLiveWithFailover(state: LiveState, base: string) {
  try {
    return await resolveOpenLiveAuth(base, state.token, state.fetch)
  } catch (error) {
    state.api.fail()
    throw error
  }
}

async function startLive(state: LiveState, generation: number) {
  const base = state.api.current()
  const account = await fetchAccountWithFailover(state, base)
  state.errors.delete(ErrorCodes.ACCOUNT_NOT_BIND)
  state.errors.delete(ErrorCodes.ACCOUNT_UNABLE_GET_INFO)
  const resolved = state.cookieEnabled
    ? await resolveDirectAuth({
        roomId: account.roomId,
        cookie: state.getCookie(),
        fetch: state.fetch,
      })
    : await resolveOpenLiveWithFailover(state, base)
  if (state.signal.aborted || generation !== state.generation) return

  const { addresses, ...baseAuth } = resolved
  const candidates = addresses.length > 0 ? addresses : resolved.address ? [resolved.address] : []
  let lastMessage = '无法连接弹幕服务器'

  for (let index = 0; index < candidates.length; index++) {
    if (state.signal.aborted || generation !== state.generation) return
    const address = candidates[index]
    const session = state.connectLive({ ...baseAuth, address })
    session.onRaw((raw) => {
      if (!raw) return
      if (state.queue.length >= MAX_QUEUE_EVENTS) state.queue.shift()
      state.queue.push(raw)
    })
    const started = await session.start(state.signal)
    if (state.signal.aborted || generation !== state.generation) {
      session.stop()
      return
    }
    if (!started.success) {
      session.stop()
      lastMessage = started.message
      if (index + 1 < candidates.length) {
        state.log(`节点 ${address} 连接失败(${started.message})，尝试备用节点`)
      }
      continue
    }

    state.live = session
    state.errors.delete(ErrorCodes.CLIENT_DISCONNECTED)
    state.errors.delete(ErrorCodes.OPEN_LIVE_UNABLE_START_GAME)
    state.errors.delete(ErrorCodes.COOKIE_CLIENT_UNABLE_GET_USER_INFO)
    const modeLabel = state.cookieEnabled ? 'Cookie' : 'OpenLive'
    state.log(`[${modeLabel}] 已连接直播间: ${resolved.roomId}`)

    session.onLost?.((reason) => {
      if (state.signal.aborted || generation !== state.generation || state.live !== session) return
      state.errors.set(ErrorCodes.CLIENT_DISCONNECTED, `${modeLabel} 弹幕客户端已断开连接: ${reason}`)
      void restartLive(state, `[${modeLabel}] 弹幕连接断开(${reason})，重新连接`)
    })

    if (state.cookieEnabled) return
    state.heartbeatStop = state.schedule(20_000, () => {
      void openLiveHeartbeat(base, state.token, state.fetch).then(
        (ok) => {
          if (state.signal.aborted || generation !== state.generation) return
          if (!ok) void restartLive(state, '直播场认证信息已过期')
        },
        () => {
          if (state.signal.aborted || generation !== state.generation) return
          state.api.fail()
          void restartLive(state, '直播场心跳失败')
        },
      )
    })
    return
  }

  throw new Error(lastMessage)
}

export async function restartLive(state: LiveState, reason: string) {
  state.generation += 1
  const generation = state.generation
  stopLive(state)
  state.active = true
  state.log(reason)
  while (!state.signal.aborted && generation === state.generation && !state.live) {
    try {
      if (state.cookieCloud) await refreshCookie(state)
      await startLive(state, generation)
    } catch (error) {
      rememberLiveError(state, error)
      await state.sleep(10_000)
    }
  }
}

export function watchCookie(state: LiveState) {
  if (!state.cookieCloud) return () => undefined
  return state.schedule(600_000, () => void refreshCookie(state).catch((error) => rememberLiveError(state, error)))
}

export function createLiveState(
  input: Omit<LiveState, 'live' | 'active' | 'generation' | 'heartbeatStop' | 'connectLive'>,
  connectLive: FetcherDeps['connectLive'],
): LiveState {
  return {
    ...input,
    connectLive: connectLive ?? connectDanmaku,
    active: false,
    generation: 0,
    heartbeatStop: () => undefined,
  }
}
