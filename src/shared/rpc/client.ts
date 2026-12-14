// RPC Client (外部网页侧)
//
// 探测本地 eventfetcher 是否可用, 可用则通过 WebSocket 连上其开放接口,
// 拿到一个强类型的 ServerFunctions 代理 (rpc.danmakuSend(...) 全程有类型提示)。
import type { BirpcReturn } from 'birpc'
import { createBirpc } from 'birpc'

import { compareVersion, RPC_MIN_CLIENT_VERSION } from '@/shared/config/clientVersion'

import type { ClientFunctions, ServerFunctions } from './contract'
import { getRpcHealthUrl, getRpcWsUrl, RPC_PORTS } from './contract'

export interface RpcHealth {
  name: string
  version: string
  rpc: boolean
  apiLevel?: number
  features?: string[]
  /** 实际命中的本地监听端口 (19304 或旧版 29304) */
  port?: number
}

// 更高优先级端口尚在等待响应时，允许低优先级端口回退前短暂等待，防止新旧客户端并存时误选旧端口
const PREFERRED_PORT_GRACE_MS = 150
// 单端口 WebSocket 握手超时，防止半开/挂起连接阻塞向兼容端口回退
const DEFAULT_CONNECT_TIMEOUT_MS = 3000

// 记录最近一次探活或建连成功的端口；使用操作代次防止较早发起的慢探测覆盖较新结果
let activeRpcPort: number | null = null
let operationEpoch = 0
let committedEpoch = 0

function commitActiveRpcPort(port: number | null, epoch: number) {
  if (epoch < committedEpoch) return
  committedEpoch = epoch
  activeRpcPort = port
}

async function probeSinglePort(port: number, signal: AbortSignal): Promise<RpcHealth | null> {
  try {
    const resp = await fetch(getRpcHealthUrl(port), { signal })
    if (!resp.ok) return null
    const health = (await resp.json()) as RpcHealth
    if (!health.rpc) return null
    // 版本门禁: 老 client 即便应答也可能缺少所需接口能力, 视为不可用
    if (compareVersion(health.version, RPC_MIN_CLIENT_VERSION) < 0) {
      console.warn(`[RPC] 本地 eventfetcher (:${port}) 版本 ${health.version} 过旧 (需 ${RPC_MIN_CLIENT_VERSION}+), 忽略`)
      return null
    }
    return { ...health, port }
  } catch (err) {
    // 未运行本地 eventfetcher 时连接拒绝或超时属正常探测失败，仅记录调试日志
    console.debug(`[RPC] 探测本地 eventfetcher (:${port}) 未就绪:`, err)
    return null
  }
}

/** 探测本地是否安装并运行了 eventfetcher（优先新端口，兼容回退旧端口）。超时或失败返回 null */
export async function probeLocalFetcher(timeoutMs = 800): Promise<RpcHealth | null> {
  const epoch = ++operationEpoch
  const ports = RPC_PORTS
  const controllers = ports.map(() => new AbortController())
  const results = Array.from<RpcHealth | null>({ length: ports.length }).fill(null)
  const finished = Array.from<boolean>({ length: ports.length }).fill(false)

  return new Promise((resolve) => {
    let settled = false
    let graceTimer: ReturnType<typeof setTimeout> | undefined

    const finish = (health: RpcHealth | null) => {
      if (settled) return
      settled = true
      clearTimeout(timeoutTimer)
      if (graceTimer !== undefined) clearTimeout(graceTimer)
      for (const ctrl of controllers) ctrl.abort()
      commitActiveRpcPort(health?.port ?? null, epoch)
      resolve(health)
    }

    const pickBestAvailable = (): RpcHealth | null => {
      for (const item of results) {
        if (item) return item
      }
      return null
    }

    const evaluate = () => {
      if (settled) return
      // 按优先级从高到低检查：首个仍有希望的端口若已成功则直接胜出；若仍在 pending 则暂缓选择低优先级端口
      for (let i = 0; i < ports.length; i++) {
        if (results[i]) {
          finish(results[i])
          return
        }
        if (!finished[i]) {
          if (pickBestAvailable() && graceTimer === undefined) {
            graceTimer = setTimeout(() => {
              finish(pickBestAvailable())
            }, Math.min(PREFERRED_PORT_GRACE_MS, timeoutMs))
          }
          return
        }
      }
      finish(null)
    }

    const timeoutTimer = setTimeout(() => {
      finish(pickBestAvailable())
    }, timeoutMs)

    ports.forEach((port, idx) => {
      void probeSinglePort(port, controllers[idx].signal).then((health) => {
        results[idx] = health
        finished[idx] = true
        evaluate()
      })
    })
  })
}

export interface RpcClient {
  rpc: BirpcReturn<ServerFunctions, ClientFunctions>
  port: number
  close: () => void
}

export interface ConnectLocalFetcherOptions {
  port?: number
  timeoutMs?: number
}

function connectSinglePort(
  port: number,
  clientFunctions: Partial<ClientFunctions>,
  onClose?: () => void,
  timeoutMs = DEFAULT_CONNECT_TIMEOUT_MS,
): Promise<RpcClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(getRpcWsUrl(port))
    let onMessage: (data: string) => void = () => {}
    let opened = false
    let settled = false

    const rejectOnce = (reason = `无法连接本地 eventfetcher (:${port})`) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(new Error(reason))
    }

    const timer = setTimeout(() => {
      if (settled) return
      rejectOnce(`连接本地 eventfetcher (:${port}) 超时`)
      ws.close()
    }, timeoutMs)

    ws.addEventListener('message', (ev) => {
      if (opened) onMessage(ev.data)
    })
    ws.addEventListener('error', () => {
      if (!opened) rejectOnce()
    })
    ws.addEventListener('close', () => {
      if (opened) onClose?.()
      else rejectOnce()
    })
    ws.addEventListener('open', () => {
      if (settled) {
        // 握手超时后再完成的延迟连接立即关闭，避免泄漏孤立 socket
        ws.close()
        return
      }
      opened = true
      settled = true
      clearTimeout(timer)
      const rpc = createBirpc<ServerFunctions, ClientFunctions>(clientFunctions as ClientFunctions, {
        post: (data) => ws.readyState === WebSocket.OPEN && ws.send(data),
        on: (fn) => {
          onMessage = fn
        },
        serialize: (v) => JSON.stringify(v),
        deserialize: (v) => JSON.parse(v),
      })
      resolve({ rpc, port, close: () => ws.close() })
    })
  })
}

/**
 * 连接本地 eventfetcher 的开放 RPC 接口（自动优先新端口并兼容回退旧端口）。
 * @param clientFunctions 本端实现 (接收弹幕推送等), 默认空实现
 * @param onClose 连接断开回调 (本地 fetcher 关闭时触发, 供上层降级)
 * @param options 可选配置（如指定 probe 命中的首选端口与单次握手超时）
 */
export async function connectLocalFetcher(
  clientFunctions: Partial<ClientFunctions> = {},
  onClose?: () => void,
  options?: ConnectLocalFetcherOptions,
): Promise<RpcClient> {
  const epoch = ++operationEpoch
  const preferredPort = options?.port ?? activeRpcPort
  const candidatePorts: number[] =
    preferredPort != null ? [preferredPort, ...RPC_PORTS.filter((p) => p !== preferredPort)] : [...RPC_PORTS]

  for (const port of candidatePorts) {
    try {
      const client = await connectSinglePort(port, clientFunctions, onClose, options?.timeoutMs)
      commitActiveRpcPort(port, epoch)
      return client
    } catch {
      if (activeRpcPort === port) {
        commitActiveRpcPort(null, epoch)
      }
    }
  }
  commitActiveRpcPort(null, epoch)
  throw new Error('无法连接本地 eventfetcher')
}
