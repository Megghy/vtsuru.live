import { fetch as tauriFetch } from '@tauri-apps/plugin-http'
import {
  debug as tauriDebug,
  error as tauriError,
  info as tauriInfo,
  warn as tauriWarn,
} from '@tauri-apps/plugin-log'
import { openUrl as tauriOpenUrl } from '@tauri-apps/plugin-opener'

import { isTauri } from '@/shared/config'

export class DesktopOnlyClientError extends Error {
  constructor(message = '该功能仅支持在桌面客户端中使用') {
    super(message)
    this.name = 'DesktopOnlyClientError'
  }
}

function invokeLog(
  tauriFn: (message: string) => Promise<void>,
  fallbackFn: (message: string) => void,
  message: string,
): void {
  if (!isTauri()) {
    fallbackFn(message)
    return
  }
  try {
    void Promise.resolve(tauriFn(message)).catch(() => {
      fallbackFn(message)
    })
  } catch {
    fallbackFn(message)
  }
}

export const safeTauriLog = {
  debug(message: string) {
    invokeLog(tauriDebug, console.debug, message)
  },
  info(message: string) {
    invokeLog(tauriInfo, console.info, message)
  },
  warn(message: string) {
    invokeLog(tauriWarn, console.warn, message)
  },
  error(message: string) {
    invokeLog(tauriError, console.error, message)
  },
}

/**
 * 桌面客户端直连请求统一入口：
 * 在非 Tauri Web 环境下直接抛出明确的业务异常，避免 @tauri-apps/plugin-http 内部访问
 * undefined.__TAURI_INTERNALS__.invoke 产生未捕获类型错误。
 */
export async function tauriHttpFetch(
  input: Parameters<typeof tauriFetch>[0],
  init?: Parameters<typeof tauriFetch>[1],
): Promise<Response> {
  if (!isTauri()) {
    throw new DesktopOnlyClientError('B 站本地凭据与直连请求仅支持在桌面客户端中使用')
  }
  return tauriFetch(input, init)
}

export async function safeOpenExternalUrl(url: string): Promise<void> {
  if (isTauri()) {
    await tauriOpenUrl(url)
    return
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}
