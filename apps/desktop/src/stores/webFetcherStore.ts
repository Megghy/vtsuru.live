import * as signalR from '@microsoft/signalr'
import * as msgpack from '@microsoft/signalr-protocol-msgpack'
import { getDefaultApiEndpoints, getDefaultAuthSession } from '@vtsuru/api'
import { toast } from '@vtsuru/ui'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { biliFetchRaw } from '../api/biliHttp'
import { dispatchDesktopNotification } from '../tauri/notifications'
import { clientRuntimeStore, isTauriRuntime } from '../tauri/runtime'
import { biliAccountStore } from './biliAccountStore'
import { danmakuClientStore } from './danmakuClientStore'
import { desktopAuthStore } from './desktopAuthStore'
import { infoStore } from './infoStore'
import { settingsStore } from './settingsStore'

type WebFetcherStateStatus = 'disconnected' | 'connecting' | 'connected'

interface WebFetcherStoreState {
  state: WebFetcherStateStatus
  fetcherType: 'openlive' | 'direct'
  startedAt: number | null
  signalRId: string | null
  serverDisconnectReason: string | null
  queueSize: number
  sessionEventCount: number
  sessionEventTypeCounts: Record<string, number>
  successfulUploads: number
  failedUploads: number
  bytesSentSession: number
  lastUploadAt: number | null
  lastUploadError: string | null
  start: (type?: 'openlive' | 'direct') => Promise<{ success: boolean; message: string }>
  stop: () => Promise<void>
  restart: () => Promise<void>
  invokeHub: <T = unknown>(method: string, ...args: unknown[]) => Promise<T>
  isHubConnected: () => boolean
}

const pendingEvents: string[] = []
let hubConnection: signalR.HubConnection | null = null
let sendInterval: ReturnType<typeof setInterval> | null = null
let drainTimer: ReturnType<typeof setTimeout> | null = null
let demoTicker: ReturnType<typeof setInterval> | null = null
let unsubDanmakuRaw: (() => void) | null = null
let disconnectedByServer = false
let isSending = false
let uploadCounter = 0

type ZstdCodecInstance = {
  ZstdSimple: { compress: (data: Uint8Array, level?: number) => Uint8Array }
}
let cachedZstd: ZstdCodecInstance | null = null
let cachedMsgpackEncode: ((v: unknown) => Uint8Array) | null = null

async function ensureCompressionReady(): Promise<boolean> {
  try {
    if (!cachedZstd) {
      const mod = await import('@oneidentity/zstd-js/wasm')
      cachedZstd = (await mod.ZstdInit()) as unknown as ZstdCodecInstance
    }
    if (!cachedMsgpackEncode) {
      const mp = await import('@msgpack/msgpack')
      cachedMsgpackEncode = mp.encode
    }
    return Boolean(cachedZstd && cachedMsgpackEncode)
  } catch {
    return false
  }
}

function parseEventTypeName(raw: string): string {
  try {
    const obj = JSON.parse(raw) as { cmd?: string }
    const cmd = obj.cmd || 'UNKNOWN'
    if (cmd.startsWith('DANMU_MSG')) return 'DANMU_MSG'
    return cmd
  } catch {
    return 'UNKNOWN'
  }
}

async function sendSelfInfo(
  conn: signalR.HubConnection,
  fetcherType: 'openlive' | 'direct',
): Promise<void> {
  const runtime = clientRuntimeStore.getState()
  const isTauri = isTauriRuntime()
  const ua = isTauri ? `tauri ${runtime.os} ${runtime.arch}` : navigator.userAgent
  const platformName = isTauri ? 'tauri' : 'web'
  const version = runtime.version ?? '2.0.0'
  await conn.invoke('SetSelfInfo', ua, platformName, version, fetcherType === 'direct')
}

export const webFetcherStore = createStore<WebFetcherStoreState>((set, get) => ({
  state: 'disconnected',
  fetcherType: 'openlive',
  startedAt: null,
  signalRId: null,
  serverDisconnectReason: null,
  queueSize: 0,
  sessionEventCount: 0,
  sessionEventTypeCounts: {},
  successfulUploads: 0,
  failedUploads: 0,
  bytesSentSession: 0,
  lastUploadAt: null,
  lastUploadError: null,

  isHubConnected() {
    return hubConnection?.state === signalR.HubConnectionState.Connected
  },

  async invokeHub<T = unknown>(method: string, ...args: unknown[]): Promise<T> {
    if (!hubConnection || hubConnection.state !== signalR.HubConnectionState.Connected) {
      throw new Error('WebFetcher SignalR 未连接')
    }
    return hubConnection.invoke<T>(method, ...args)
  },

  async start(preferredType) {
    const type = preferredType ?? settingsStore.getState().settings.fetcherType
    if (get().state === 'connected' || get().state === 'connecting') {
      return { success: true, message: '采集器已启动' }
    }

    const auth = desktopAuthStore.getState()
    if (!auth.account) {
      return { success: false, message: '请先登录 VTsuru 账号' }
    }

    disconnectedByServer = false
    set({
      fetcherType: type,
      state: 'connecting',
      startedAt: Date.now(),
      serverDisconnectReason: null,
      sessionEventCount: 0,
      sessionEventTypeCounts: {},
      successfulUploads: 0,
      failedUploads: 0,
      bytesSentSession: 0,
      lastUploadAt: null,
      lastUploadError: null,
    })

    const enqueueRawEvent = (rawText: string) => {
      const eventType = parseEventTypeName(rawText)
      infoStore.getState().recordEvent(eventType)
      if (pendingEvents.length >= 10_000) {
        pendingEvents.shift()
      }
      pendingEvents.push(rawText)
      set((s) => ({
        queueSize: pendingEvents.length,
        sessionEventCount: s.sessionEventCount + 1,
        sessionEventTypeCounts: {
          ...s.sessionEventTypeCounts,
          [eventType]: (s.sessionEventTypeCounts[eventType] ?? 0) + 1,
        },
      }))
    }

    if (auth.isDemoMode) {
      const dmRes = await danmakuClientStore.getState().start(type)
      if (!dmRes.success) {
        set({ state: 'disconnected' })
        return dmRes
      }
      unsubDanmakuRaw = danmakuClientStore.getState().onRawPacket(enqueueRawEvent)
      demoTicker = setInterval(() => {
        if (pendingEvents.length === 0) return
        const batchCount = Math.min(pendingEvents.length, 50)
        const batch = pendingEvents.splice(0, batchCount)
        const bytes = new TextEncoder().encode(batch.join('')).length
        set((s) => ({
          queueSize: pendingEvents.length,
          successfulUploads: s.successfulUploads + 1,
          bytesSentSession: s.bytesSentSession + bytes,
          lastUploadAt: Date.now(),
        }))
      }, 1500)
      set({
        state: 'connected',
        signalRId: `demo-sr-${Date.now().toString(36)}`,
      })
      return { success: true, message: '演示采集流已启动' }
    }

    void ensureCompressionReady()

    const endpoints = getDefaultApiEndpoints()
    const hubUrl = new URL('hub/web-fetcher', endpoints.origin)
    hubUrl.searchParams.set('token', auth.account.token)
    const bearer = getDefaultAuthSession().token ?? auth.account.token

    const conn = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl.toString(), {
        headers: { Authorization: `Bearer ${bearer}` },
        skipNegotiation: true,
        transport: signalR.HttpTransportType.WebSockets,
      })
      .withAutomaticReconnect({
        nextRetryDelayInMilliseconds: (ctx) => (ctx.elapsedMilliseconds < 60_000 ? 10_000 : 30_000),
      })
      .withHubProtocol(new msgpack.MessagePackHubProtocol())
      .build()

    conn.on('Disconnect', (reason: unknown) => {
      const msg = String(reason || '服务端断开')
      disconnectedByServer = true
      set({ state: 'disconnected', serverDisconnectReason: msg, signalRId: null })
      toast.error(`WebFetcher 已被服务器断开: ${msg}`)
      void get().stop()
    })

    conn.on('Request', async (url: string, method: string, body: string, useCookie: boolean) => {
      if (!isTauriRuntime()) {
        return { Message: '非桌面端环境', Success: false, Data: '' }
      }
      try {
        const cookie = useCookie ? biliAccountStore.getState().getMainAccount()?.cookie : undefined
        const res = await biliFetchRaw(url, {
          method: method || 'GET',
          cookie,
          bodyText: body || undefined,
          timeoutMs: 12_000,
        })
        return {
          Message: res.ok ? '请求成功' : `HTTP ${res.status}`,
          Success: res.ok,
          Data: res.text,
        }
      } catch (err) {
        return {
          Message: err instanceof Error ? err.message : '请求失败',
          Success: false,
          Data: '',
        }
      }
    })

    conn.on('Notification', (notifyType: string, rawJson: string) => {
      const cfg = settingsStore.getState().settings.notification
      if (!cfg.enableNotification) return
      if (notifyType === 'question-box' && !cfg.questionBox) return
      if (notifyType === 'goods-buy' && !cfg.goodsBuy) return
      void dispatchDesktopNotification({
        title: notifyType === 'goods-buy' ? '新积分商城兑换' : '新棉花糖提问',
        body: rawJson ? String(rawJson).slice(0, 120) : '请前往管理台查看详情',
        playSound: cfg.enableSound,
        soundPreset: cfg.soundPreset,
        soundVolume: cfg.soundVolume,
      })
    })

    conn.onreconnecting(() => {
      set({ state: 'connecting', signalRId: null })
    })

    conn.onreconnected(async (connectionId) => {
      set({ state: 'connected', signalRId: connectionId ?? null })
      await sendSelfInfo(conn, get().fetcherType).catch(() => {})
      await conn.send('Reconnected').catch(() => {})
    })

    conn.onclose(() => {
      if (get().state !== 'disconnected' && !disconnectedByServer) {
        set({ state: 'connecting', signalRId: null })
      }
    })

    try {
      const accepted = new Promise<void>((resolve, reject) => {
        conn.on('Finished', () => resolve())
        conn.on('Disconnect', (r: unknown) => reject(new Error(String(r))))
      })

      await conn.start()
      await accepted
      await sendSelfInfo(conn, type)
      await conn.send('Finished')

      hubConnection = conn
      set({ signalRId: conn.connectionId ?? null })

      const dmRes = await danmakuClientStore.getState().start(type)
      if (!dmRes.success) {
        throw new Error(dmRes.message)
      }

      unsubDanmakuRaw = danmakuClientStore.getState().onRawPacket(enqueueRawEvent)

      const flushBatch = async () => {
        if (
          isSending ||
          !hubConnection ||
          hubConnection.state !== signalR.HubConnectionState.Connected
        ) {
          return
        }
        if (pendingEvents.length === 0) return
        isSending = true
        try {
          uploadCounter += 1
          if (uploadCounter % 60 === 0) {
            await sendSelfInfo(hubConnection, get().fetcherType).catch(() => {})
          }
          const batchSize = Math.min(pendingEvents.length, 150)
          const batch = pendingEvents.slice(0, batchSize)
          const charLen = batch.reduce((sum, item) => sum + item.length, 0)

          let length = 0
          let result: { Success: boolean; Message: string }
          if (cachedZstd && cachedMsgpackEncode && charLen > 100) {
            const compressed = cachedZstd.ZstdSimple.compress(cachedMsgpackEncode(batch), 11)
            length = compressed.length
            result = await hubConnection.invoke('UploadEventsCompressedV2', compressed)
          } else {
            length = new TextEncoder().encode(batch.join('')).length
            result = await hubConnection.invoke(
              'UploadEvents',
              batch,
              get().fetcherType === 'direct',
            )
          }

          if (result?.Success) {
            pendingEvents.splice(0, batch.length)
            set((s) => ({
              queueSize: pendingEvents.length,
              successfulUploads: s.successfulUploads + 1,
              bytesSentSession: s.bytesSentSession + length,
              lastUploadAt: Date.now(),
              lastUploadError: null,
            }))
            if (pendingEvents.length > 0 && !drainTimer) {
              drainTimer = setTimeout(() => {
                drainTimer = null
                void flushBatch()
              }, 550)
            }
          } else {
            set((s) => ({
              failedUploads: s.failedUploads + 1,
              lastUploadError: result?.Message || '上传失败',
            }))
          }
        } catch (err) {
          set((s) => ({
            failedUploads: s.failedUploads + 1,
            lastUploadError: err instanceof Error ? err.message : '发送事件失败',
          }))
        } finally {
          isSending = false
        }
      }

      sendInterval = setInterval(() => {
        void flushBatch()
      }, 1000)

      set({ state: 'connected' })
      return { success: true, message: 'EventFetcher 启动成功' }
    } catch (err) {
      await get().stop()
      const msg = err instanceof Error ? err.message : '启动 EventFetcher 失败'
      set({ lastUploadError: msg })
      return { success: false, message: msg }
    }
  },

  async stop() {
    if (drainTimer) {
      clearTimeout(drainTimer)
      drainTimer = null
    }
    if (sendInterval) {
      clearInterval(sendInterval)
      sendInterval = null
    }
    if (demoTicker) {
      clearInterval(demoTicker)
      demoTicker = null
    }
    if (unsubDanmakuRaw) {
      unsubDanmakuRaw()
      unsubDanmakuRaw = null
    }

    set({ state: 'disconnected', signalRId: null })
    danmakuClientStore.getState().stop()

    const conn = hubConnection
    hubConnection = null
    if (conn) {
      await conn.stop().catch(() => {})
    }
    pendingEvents.length = 0
    set({ queueSize: 0, startedAt: null })
  },

  async restart() {
    const t = get().fetcherType
    await get().stop()
    await get().start(t)
  },
}))

export function useWebFetcherStore<T>(selector: (state: WebFetcherStoreState) => T): T {
  return useStore(webFetcherStore, selector)
}
