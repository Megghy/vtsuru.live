import * as signalR from '@microsoft/signalr'
import type { ZstdCodec } from '@oneidentity/zstd-js/wasm'
import { defineStore } from 'pinia'
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { clearInterval, clearTimeout, setInterval, setTimeout } from 'worker-timers'

import { useAccount } from '@/api/account'
import { cookie } from '@/api/auth'
import { BiliAuthCodeStatusType } from '@/api/generated/model'
import { isTauri } from '@/shared/config'
import { usePersistedStorage } from '@/shared/storage/persist'
import { getUserErrorMessage } from '@/shared/utils/userError'

import { useDanmakuClient } from './useDanmakuClient'
import { useWebFetcher } from './useWebFetcher'
import {
  buildWebFetcherHubUrl,
  createWebFetcherHubConnection,
  loadZstdCodec,
  notifyWebFetcherClosing,
  uploadWebFetcherBatch,
  waitWebFetcherAcceptance,
} from './webFetcherUpload'

export type WebAutoRecorderStatus =
  | 'off'
  | 'idle'
  | 'follower'
  | 'standby'
  | 'connecting'
  | 'recording'
  | 'error'

const MAX_QUEUE_SIZE = 5_000
const MAX_BATCH_SIZE = 150
const FLUSH_INTERVAL_MS = 1_000
const DRAIN_DELAY_MS = 550
const RETRY_DELAY_MS = 10_000
const DISCONNECT_RETRY_MS = 30_000
const STANDBY_RETRY_MS = 30_000
const STOP_FLUSH_TIMEOUT_MS = 800

function isClientTakeoverReason(reason: string): boolean {
  const lower = reason.toLowerCase()
  return (
    reason.includes('客户端') ||
    reason.includes('接管') ||
    reason.includes('让位') ||
    lower.includes('standby') ||
    lower.includes('tauri') ||
    lower.includes('client')
  )
}

/**
 * 网页端自动弹幕录制桥接 Store：
 * 复用 useDanmakuClient 已选出的 Leader 连接，在用户停留于中控台或弹幕相关管理页时
 * 自动将直播间弹幕事件上报到 /hub/web-fetcher，无桌面客户端也能完整记录场次弹幕。
 */
export const useWebAutoRecorder = defineStore('WebAutoRecorder', () => {
  const account = useAccount()
  const danmakuClient = useDanmakuClient()
  const webFetcher = useWebFetcher()

  const enabled = usePersistedStorage<boolean>(
    () => `vtsuru:web-auto-recorder:enabled:${account.value.id || 'guest'}`,
    true,
  )

  const consumerIds = ref<string[]>([])
  const hubState = ref<'disconnected' | 'connecting' | 'connected' | 'standby' | 'error'>('disconnected')
  const standbyReason = ref('')
  const lastError = ref('')
  const uploadedEventCount = ref(0)
  const lastUploadAt = ref<number>()
  const queueSize = ref(0)

  const connectionRef = shallowRef<signalR.HubConnection>()
  const eventQueue: string[] = []
  let zstd: ZstdCodec | undefined
  let lifecycle = 0
  let isUploading = false
  let uploadBatchCount = 0
  let flushTimer: ReturnType<typeof setInterval> | undefined
  let drainTimer: ReturnType<typeof setTimeout> | undefined
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let isListeningRaw = false
  let pageHandlersBound = false
  const notifiedClosingConnections = new WeakSet<signalR.HubConnection>()

  const hasConsumer = computed(() => consumerIds.value.length > 0)
  const isAccountReady = computed(
    () =>
      Boolean(account.value?.id && account.value.token) &&
      Boolean(account.value.isBiliVerified) &&
      account.value.biliAuthCodeStatus !== BiliAuthCodeStatusType.Inactive,
  )

  const activeClientType = computed(() => danmakuClient.danmakuClient?.type)
  const shouldRecord = computed(
    () =>
      !isTauri() &&
      enabled.value &&
      hasConsumer.value &&
      isAccountReady.value &&
      danmakuClient.connected &&
      activeClientType.value === 'openlive' &&
      webFetcher.state === 'disconnected',
  )

  const status = computed<WebAutoRecorderStatus>(() => {
    if (isTauri()) return 'standby'
    if (!enabled.value) return 'off'
    if (!hasConsumer.value || !isAccountReady.value || !danmakuClient.connected) return 'idle'
    if (activeClientType.value === 'broadcast') return 'follower'
    if (activeClientType.value === 'local' || webFetcher.state !== 'disconnected') return 'standby'
    if (hubState.value === 'connected') return 'recording'
    if (hubState.value === 'standby') return 'standby'
    if (hubState.value === 'connecting') return 'connecting'
    if (hubState.value === 'error') return 'error'
    return 'idle'
  })

  const statusText = computed(() => {
    switch (status.value) {
      case 'recording':
        return '网页录制中'
      case 'connecting':
        return '连接录制中'
      case 'standby':
        return '桌面客户端已接管'
      case 'follower':
        return '主标签页录制中'
      case 'error':
        return '网页录制异常'
      case 'off':
        return '网页录制已关闭'
      default:
        return '网页录制待机'
    }
  })

  const statusDetail = computed(() => {
    switch (status.value) {
      case 'recording':
        return uploadedEventCount.value > 0
          ? `当前页面正在自动记录直播弹幕到场次（已记录 ${uploadedEventCount.value} 条）。关闭页面将标记录制中断。`
          : '当前页面已连接录制服务，开播后将自动记录直播间弹幕到场次。'
      case 'connecting':
        return '正在连接弹幕录制服务。'
      case 'standby':
        return standbyReason.value || '检测到桌面客户端在线，网页端已自动让位，避免重复记录。'
      case 'follower':
        return '当前浏览器已由其他标签页负责弹幕连接与录制，无需重复开启。'
      case 'error':
        return getUserErrorMessage(lastError.value, '连接弹幕录制服务失败，将自动重试。')
      case 'off':
        return '已关闭网页自动记录弹幕，仅在运行桌面客户端或 OBS 采集页时记录直播场次弹幕。'
      default:
        return '弹幕源就绪后将自动开启网页录制，无需额外启动桌面客户端。'
    }
  })

  function acquireConsumer(id: string) {
    if (!consumerIds.value.includes(id)) {
      consumerIds.value = [...consumerIds.value, id]
    }
  }

  function releaseConsumer(id: string) {
    if (consumerIds.value.includes(id)) {
      consumerIds.value = consumerIds.value.filter((item) => item !== id)
    }
  }

  function setEnabled(value: boolean) {
    enabled.value = value
  }

  function onRawDanmaku(command: unknown) {
    if (hubState.value !== 'connected' && hubState.value !== 'connecting') return
    const serialized = typeof command === 'string' ? command : JSON.stringify(command)
    if (!serialized) return
    if (eventQueue.length >= MAX_QUEUE_SIZE) {
      eventQueue.shift()
    }
    eventQueue.push(serialized)
    queueSize.value = eventQueue.length
  }

  function attachRawListener() {
    if (isListeningRaw) return
    danmakuClient.on('all', onRawDanmaku)
    isListeningRaw = true
  }

  function detachRawListener() {
    if (!isListeningRaw) return
    danmakuClient.off('all', onRawDanmaku)
    isListeningRaw = false
  }

  async function notifyClosingOnce(
    connection: signalR.HubConnection | undefined,
    reason: 'page_closed' | 'user_stopped',
  ) {
    if (!connection || notifiedClosingConnections.has(connection)) return
    notifiedClosingConnections.add(connection)
    await notifyWebFetcherClosing(connection, reason)
  }

  function handlePageHide(event: PageTransitionEvent) {
    void notifyClosingOnce(connectionRef.value, 'page_closed')
    if (event.persisted) {
      void stop('none')
    }
  }

  function handlePageShow(event: PageTransitionEvent) {
    if (!event.persisted) return
    if (shouldRecord.value && !connectionRef.value) {
      const nextLifecycle = ++lifecycle
      void connect(nextLifecycle)
    }
  }

  function bindPageHandlers() {
    if (pageHandlersBound || typeof window === 'undefined') return
    window.addEventListener('pagehide', handlePageHide)
    window.addEventListener('pageshow', handlePageShow)
    pageHandlersBound = true
  }

  function unbindPageHandlers() {
    if (!pageHandlersBound || typeof window === 'undefined') return
    window.removeEventListener('pagehide', handlePageHide)
    window.removeEventListener('pageshow', handlePageShow)
    pageHandlersBound = false
  }

  function clearTimers() {
    if (flushTimer !== undefined) {
      clearInterval(flushTimer)
      flushTimer = undefined
    }
    if (drainTimer !== undefined) {
      clearTimeout(drainTimer)
      drainTimer = undefined
    }
    if (retryTimer !== undefined) {
      clearTimeout(retryTimer)
      retryTimer = undefined
    }
  }

  function scheduleRetry(delayMs: number, expectedLifecycle: number) {
    if (retryTimer !== undefined) return
    retryTimer = setTimeout(() => {
      retryTimer = undefined
      if (lifecycle === expectedLifecycle && shouldRecord.value) {
        void connect(expectedLifecycle)
      }
    }, delayMs)
  }

  function requeueBatch(batch: string[]) {
    if (batch.length === 0) return
    const available = Math.max(0, MAX_QUEUE_SIZE - eventQueue.length)
    if (available === 0) return
    const toRestore = batch.length <= available ? batch : batch.slice(batch.length - available)
    eventQueue.unshift(...toRestore)
    queueSize.value = eventQueue.length
  }

  async function sendSelfInfo(connection: signalR.HubConnection) {
    const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : 'web'
    await connection.invoke('SetSelfInfo', userAgent, 'web', '1.0.0', false)
  }

  function enterStandby(reason: string, activeLifecycle: number, connectionToClose?: signalR.HubConnection) {
    if (lifecycle !== activeLifecycle) return
    const target = connectionToClose ?? connectionRef.value
    if (target && connectionRef.value === target) {
      connectionRef.value = undefined
    }
    clearTimers()
    standbyReason.value = reason
    lastError.value = ''
    hubState.value = 'standby'
    eventQueue.length = 0
    queueSize.value = 0
    if (target) {
      void target.stop().catch(() => undefined)
    }
    if (shouldRecord.value) {
      scheduleRetry(STANDBY_RETRY_MS, activeLifecycle)
    }
  }

  async function flushQueue() {
    if (isUploading) return
    const connection = connectionRef.value
    const activeLifecycle = lifecycle
    if (!connection || connection.state !== signalR.HubConnectionState.Connected) return
    if (hubState.value !== 'connected' || eventQueue.length === 0) return

    // 先从队列中取出待确认批次，避免等待回执期间队列满载 shift() 误删未上传事件
    const batch = eventQueue.splice(0, Math.min(eventQueue.length, MAX_BATCH_SIZE))
    queueSize.value = eventQueue.length
    isUploading = true
    try {
      uploadBatchCount++
      if (uploadBatchCount % 60 === 0) {
        await sendSelfInfo(connection)
      }

      const result = await uploadWebFetcherBatch(connection, batch, { zstd, useDirect: false })
      if (lifecycle !== activeLifecycle || connectionRef.value !== connection) {
        return
      }

      if (result.standby) {
        enterStandby('桌面客户端在线，网页端已自动让位', activeLifecycle, connection)
        return
      }

      if (result.success) {
        uploadedEventCount.value += batch.length
        lastUploadAt.value = Date.now()
        lastError.value = ''

        if (eventQueue.length > 0 && drainTimer === undefined) {
          drainTimer = setTimeout(() => {
            drainTimer = undefined
            void flushQueue()
          }, DRAIN_DELAY_MS)
        }
      } else {
        requeueBatch(batch)
        lastError.value = result.message || '弹幕上报失败'
      }
    } catch (error) {
      if (lifecycle === activeLifecycle && connectionRef.value === connection) {
        requeueBatch(batch)
        lastError.value = error instanceof Error ? error.message : String(error)
      }
    } finally {
      isUploading = false
    }
  }

  async function flushBeforeStop(connection: signalR.HubConnection, pendingBatch: string[]) {
    if (pendingBatch.length === 0 || connection.state !== signalR.HubConnectionState.Connected) return
    let timeoutId: ReturnType<typeof setTimeout> | undefined
    try {
      const uploadTask = uploadWebFetcherBatch(connection, pendingBatch, { zstd, useDirect: false })
      const timeoutTask = new Promise<void>((resolve) => {
        timeoutId = setTimeout(resolve, STOP_FLUSH_TIMEOUT_MS)
      })
      const outcome = await Promise.race([uploadTask, timeoutTask])
      if (outcome && outcome.success && !outcome.standby) {
        uploadedEventCount.value += pendingBatch.length
        lastUploadAt.value = Date.now()
      }
    } catch {
      // 退出收尾尽力上报，失败静默忽略
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId)
    }
  }

  async function connect(expectedLifecycle: number) {
    if (lifecycle !== expectedLifecycle || !shouldRecord.value) return

    clearTimers()
    hubState.value = 'connecting'
    lastError.value = ''
    standbyReason.value = ''
    attachRawListener()
    bindPageHandlers()

    if (!zstd) {
      zstd = await loadZstdCodec()
    }
    if (lifecycle !== expectedLifecycle || !shouldRecord.value) return

    const url = buildWebFetcherHubUrl(account.value.token, 'web-auto')
    const connection = createWebFetcherHubConnection(url, cookie.value?.cookie)
    connectionRef.value = connection

    let serverDisconnected = false
    let serverStandby = false

    connection.on('Standby', (reason?: unknown) => {
      if (connectionRef.value !== connection || lifecycle !== expectedLifecycle) return
      serverStandby = true
      enterStandby(
        typeof reason === 'string' && reason ? reason : '桌面客户端已在线，网页端自动让位',
        expectedLifecycle,
        connection,
      )
    })

    connection.on('Disconnect', (reason?: unknown) => {
      if (connectionRef.value !== connection || lifecycle !== expectedLifecycle) return
      serverDisconnected = true
      const text = typeof reason === 'string' && reason ? reason : '服务端断开录制连接'
      if (isClientTakeoverReason(text)) {
        enterStandby(text, expectedLifecycle, connection)
        return
      }
      connectionRef.value = undefined
      clearTimers()
      eventQueue.length = 0
      queueSize.value = 0
      void connection.stop().catch(() => undefined)
      lastError.value = text
      hubState.value = 'error'
      if (shouldRecord.value) {
        scheduleRetry(DISCONNECT_RETRY_MS, expectedLifecycle)
      }
    })

    connection.onreconnecting(() => {
      if (connectionRef.value !== connection || lifecycle !== expectedLifecycle) return
      hubState.value = 'connecting'
    })

    connection.onreconnected(async () => {
      if (connectionRef.value !== connection || lifecycle !== expectedLifecycle) return
      serverStandby = false
      try {
        await sendSelfInfo(connection)
        if (lifecycle !== expectedLifecycle || connectionRef.value !== connection || serverStandby) return
        await connection.send('Reconnected')
        if (lifecycle === expectedLifecycle && connectionRef.value === connection && !serverStandby) {
          hubState.value = 'connected'
          standbyReason.value = ''
          lastError.value = ''
        }
      } catch (error) {
        if (lifecycle === expectedLifecycle && connectionRef.value === connection && !serverStandby) {
          lastError.value = error instanceof Error ? error.message : String(error)
        }
      }
    })

    connection.onclose((error) => {
      if (connectionRef.value !== connection || lifecycle !== expectedLifecycle) return
      connectionRef.value = undefined
      clearTimers()
      if (serverDisconnected || serverStandby) return
      if (shouldRecord.value) {
        lastError.value = error?.message || '与录制服务断开连接'
        hubState.value = 'error'
        scheduleRetry(RETRY_DELAY_MS, expectedLifecycle)
      } else {
        hubState.value = 'disconnected'
      }
    })

    try {
      await waitWebFetcherAcceptance(connection)
      if (lifecycle !== expectedLifecycle || !shouldRecord.value || serverStandby || serverDisconnected) {
        await connection.stop().catch(() => undefined)
        return
      }
      await sendSelfInfo(connection)
      if (lifecycle !== expectedLifecycle || connectionRef.value !== connection || serverStandby || serverDisconnected) {
        if (connection.state !== signalR.HubConnectionState.Disconnected) {
          await connection.stop().catch(() => undefined)
        }
        return
      }
      await connection.send('Finished')
      if (lifecycle !== expectedLifecycle || connectionRef.value !== connection || serverStandby || serverDisconnected) {
        if (connection.state !== signalR.HubConnectionState.Disconnected) {
          await connection.stop().catch(() => undefined)
        }
        return
      }
      hubState.value = 'connected'
      flushTimer = setInterval(() => {
        void flushQueue()
      }, FLUSH_INTERVAL_MS)
    } catch (error) {
      if (connectionRef.value === connection) {
        connectionRef.value = undefined
      }
      await connection.stop().catch(() => undefined)
      if (lifecycle !== expectedLifecycle || !shouldRecord.value || serverDisconnected || serverStandby) return
      lastError.value = error instanceof Error ? error.message : String(error)
      hubState.value = 'error'
      scheduleRetry(RETRY_DELAY_MS, expectedLifecycle)
    }
  }

  async function stop(reason: 'user_stopped' | 'page_closed' | 'none') {
    ++lifecycle
    clearTimers()
    detachRawListener()

    const connection = connectionRef.value
    const wasConnected = hubState.value === 'connected'
    const pendingBatch = wasConnected && eventQueue.length > 0 ? eventQueue.splice(0, MAX_BATCH_SIZE) : []
    connectionRef.value = undefined
    hubState.value = 'disconnected'
    standbyReason.value = ''
    lastError.value = ''
    eventQueue.length = 0
    queueSize.value = 0

    if (connection) {
      if (pendingBatch.length > 0) {
        await flushBeforeStop(connection, pendingBatch)
      }
      if (reason !== 'none') {
        await notifyClosingOnce(connection, reason)
      }
      await connection.stop().catch(() => undefined)
    }
  }

  watch(
    shouldRecord,
    (active, previous) => {
      if (active) {
        const nextLifecycle = ++lifecycle
        void connect(nextLifecycle)
        return
      }
      if (previous) {
        const closeReason = !enabled.value ? 'user_stopped' : !hasConsumer.value ? 'page_closed' : 'none'
        void stop(closeReason)
      } else if (connectionRef.value) {
        void stop('none')
      }
    },
    { immediate: true },
  )

  onScopeDispose(() => {
    unbindPageHandlers()
    void stop('page_closed')
  })

  return {
    enabled,
    status,
    statusText,
    statusDetail,
    standbyReason,
    lastError,
    uploadedEventCount,
    lastUploadAt,
    queueSize,
    acquireConsumer,
    releaseConsumer,
    setEnabled,
    stop,
  }
})
