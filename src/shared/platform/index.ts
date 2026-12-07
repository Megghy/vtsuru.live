import type { InvokeArgs } from '@tauri-apps/api/core'
import type { EventCallback, EventName, Options } from '@tauri-apps/api/event'
import type { StoreOptions } from '@tauri-apps/plugin-store'

export function isTauri(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI__' in window || '__TAURI_INTERNAL__' in window || '__TAURI_INTERNALS__' in window)
  )
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauri()) {
    const { openUrl } = await import('@tauri-apps/plugin-opener')
    await openUrl(url)
  } else {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}

export async function invokeTauri<T>(command: string, args?: InvokeArgs): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(command, args)
}

export async function listenTauri<T>(event: EventName, handler: EventCallback<T>, options?: Options) {
  const { listen } = await import('@tauri-apps/api/event')
  return listen(event, handler, options)
}

export async function tauriLog(level: 'info' | 'warn', message: string): Promise<void> {
  const logger = await import('@tauri-apps/plugin-log')
  return logger[level](message)
}

export async function getTauriAppVersion(): Promise<string> {
  const { getVersion } = await import('@tauri-apps/api/app')
  return getVersion()
}

export async function getTauriOsInfo() {
  const { platform, version } = await import('@tauri-apps/plugin-os')
  return { platform: platform(), version: version() }
}

export async function getTauriWindowLabel(): Promise<string> {
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  return getCurrentWindow().label
}

export async function tauriFetch(...args: Parameters<typeof import('@tauri-apps/plugin-http').fetch>) {
  const { fetch } = await import('@tauri-apps/plugin-http')
  return fetch(...args)
}

export async function createTauriLazyStore(path: string, options?: StoreOptions) {
  const { LazyStore } = await import('@tauri-apps/plugin-store')
  return new LazyStore(path, options)
}
