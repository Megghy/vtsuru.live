import { getTauriAppVersion, getTauriOsInfo } from '@/shared/platform'

import * as signalR from '@microsoft/signalr'
import * as msgpack from '@microsoft/signalr-protocol-msgpack'
import { encode } from '@msgpack/msgpack'
import type { ZstdCodec } from '@oneidentity/zstd-js/wasm'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { clearInterval, clearTimeout, setInterval, setTimeout } from 'worker-timers'

import { useAccount } from '@/api/account'
import { cookie } from '@/api/auth'
import { getEventType, recordEvent, streamingInfo } from '@/apps/client/data/info'
import { onDanmakuConnectionAlert, onReceivedNotification } from '@/apps/client/data/notification'
import { getHubBaseUrl, isDev, isTauri } from '@/shared/config'
import type { DirectClientAuthInfo } from '@/shared/services/DanmakuClients/DirectClient'
import { message as uiMessage } from '@/shared/utils'

import { useDanmakuClient } from './useDanmakuClient'

export const useWebFetcher = defineStore('WebFetcher', () => {
  const route = useRoute()
  const account = useAccount()
  const webfetcherType = ref<'openlive' | 'direct'>('openlive') // 弹幕客户端类型
  // --- 连接与状态 ---
  const state = ref<'disconnected' | 'connecting' | 'connected'>('disconnected') // SignalR 连接状态
  const startedAt = ref<Date>() // 本次启动时间
  const signalRClient = shallowRef<signalR.HubConnection>() // SignalR 客户端实例 (浅响应)
  const signalRId = ref<string>() // SignalR 连接 ID
  const client = useDanmakuClient()
  let timer: ReturnType<typeof setInterval> | undefined
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined
  let pendingConnection: signalR.HubConnection | undefined
  let disconnectedByServer = false
  let isFromClient = false // 是否由Tauri客户端启动

  // --- 新增: 详细状态与信息 ---
  /** 弹幕客户端内部状态 */
  const danmakuClientState = ref<'stopped' | 'connecting' | 'connected'>('stopped') // 更详细的弹幕客户端状态
  /** 弹幕服务器连接地址 */
  const danmakuServerUrl = ref<string>()
  /** SignalR 连接 ID */
  const signalRConnectionId = ref<string>()
  const serverDisconnectReason = ref<string>()
  // const heartbeatLatency = ref<number>(null); // 心跳延迟暂不实现，复杂度较高

  // --- 事件处理 ---
  const events: string[] = [] // 待发送事件队列
  const queueSize = ref(0)

  // --- 新增: 会话统计 (在 Start 时重置) ---
  /** 本次会话处理的总事件数 */
  const sessionEventCount = ref(0)
  /** 本次会话各类型事件计数 */
  const sessionEventTypeCounts = ref<{ [key: string]: number }>({})
  /** 本次会话成功上传次数 */
  const successfulUploads = ref(0)
  /** 本次会话失败上传次数 */
  const failedUploads = ref(0)
  /** 本次会话发送的总字节数 (压缩后) */
  const bytesSentSession = ref(0)
  /** 最近一次成功上传时间戳 */
  const lastUploadAt = ref<number>()
  /** 最近一次上传错误信息 */
  const lastUploadError = ref<string>()
  let zstd: ZstdCodec | undefined // Zstd 编码器实例 (如果需要压缩)

  const prefix = computed(() => (isFromClient ? '[web-fetcher-iframe] ' : '[web-fetcher] '))

  function isStopped() {
    return state.value === 'disconnected'
  }

  /**
   * 启动 WebFetcher 服务
   */
  async function Start(
    type: 'openlive' | 'direct' = 'openlive',
    directAuthInfo?: DirectClientAuthInfo,
    _isFromClient: boolean = false,
  ): Promise<{ success: boolean; message: string }> {
    if (state.value === 'connected' || state.value === 'connecting') {
      console.log(`${prefix.value}已经启动，无需重复启动`)
      return { success: true, message: '已启动' }
    }
    try {
      if (!zstd) {
        const { ZstdInit } = await import('@oneidentity/zstd-js/wasm')
        zstd = await ZstdInit()
      }
    } catch {
      console.error(`${prefix.value}当前浏览器不支持zstd压缩, 回退到原始数据传输`)
    }
    webfetcherType.value = type // 设置弹幕客户端类型
    // 重置会话统计数据
    resetSessionStats()
    startedAt.value = new Date()
    isFromClient = _isFromClient
    state.value = 'connecting' // 设置为连接中状态
    disconnectedByServer = false
    serverDisconnectReason.value = undefined

    const startExclusive = async () => {
      console.log(`${prefix.value}开始启动...`)
      while (!(await connectSignalR())) {
        if (serverDisconnectReason.value) {
          return { success: false, message: serverDisconnectReason.value }
        }
        if (isStopped()) return { success: false, message: '用户手动停止' }
        console.log(`${prefix.value}连接 SignalR 失败, 5秒后重试`)
        await new Promise((resolve) => setTimeout(resolve, 5000))
        // 如果用户手动停止，则退出重试循环
        if (isStopped()) return { success: false, message: '用户手动停止' }
      }

      let danmakuResult = await connectDanmakuClient(type, directAuthInfo)
      if (!danmakuResult?.success) {
        const reason = danmakuResult?.message || '无法连接到弹幕服务器'
        window.$notification?.create({
          title: '弹幕客户端启动失败',
          content: reason,
          type: 'error',
          duration: 5000,
        })
        if (isFromClient) {
          onDanmakuConnectionAlert('弹幕客户端启动失败', reason)
        }
      }
      while (!danmakuResult?.success) {
        if (isStopped()) return { success: false, message: serverDisconnectReason.value || '用户手动停止' }
        console.log(`${prefix.value}弹幕客户端启动失败, 5秒后重试`)
        await new Promise((resolve) => setTimeout(resolve, 5000))
        // 如果用户手动停止，则退出重试循环
        if (state.value === 'disconnected') return { success: false, message: '用户手动停止' }
        danmakuResult = await connectDanmakuClient(type, directAuthInfo)
      }

      if (isStopped()) return { success: false, message: serverDisconnectReason.value || '用户手动停止' }
      if (signalRClient.value?.state === signalR.HubConnectionState.Connected) state.value = 'connected'
      console.log(`${prefix.value}启动成功`)
      return { success: true, message: '启动成功' }
    }
    const result = navigator.locks
      ? await navigator.locks.request('webFetcherStartLock', startExclusive)
      : await startExclusive()

    // 如果启动过程中因为手动停止而失败，需要确保状态是 disconnected
    if (!result.success) {
      await Stop() // 确保清理资源
      return { success: false, message: result.message || '启动失败' }
    }

    return result
  }

  /**
   * 停止 WebFetcher 服务
   */
  async function Stop() {
    clearSignalRReconnect()
    if (state.value === 'disconnected') return

    console.log(`${prefix.value}正在停止...`)
    state.value = 'disconnected' // 立即设置状态，防止重连逻辑触发

    // 清理定时器
    if (drainTimer !== undefined) {
      clearTimeout(drainTimer)
      drainTimer = undefined
    }
    if (timer !== undefined) {
      clearInterval(timer)
      timer = undefined
    }

    // 停止弹幕客户端
    client.off('all', onGetDanmakus)
    void client.dispose()
    danmakuClientState.value = 'stopped'
    danmakuServerUrl.value = undefined

    // 停止 SignalR 连接
    const connection = signalRClient.value ?? pendingConnection
    signalRClient.value = undefined
    signalRConnectionId.value = undefined
    await connection?.stop()

    // 清理状态
    startedAt.value = undefined
    events.length = 0 // 清空事件队列
    queueSize.value = 0
    // resetSessionStats(); // 会话统计在下次 Start 时重置

    console.log(`${prefix.value}已停止`)
  }

  /** 重置会话统计数据 */
  function resetSessionStats() {
    sessionEventCount.value = 0
    sessionEventTypeCounts.value = {}
    successfulUploads.value = 0
    failedUploads.value = 0
    bytesSentSession.value = 0
    lastUploadAt.value = undefined
    lastUploadError.value = undefined
  }

  /**
   * 连接弹幕客户端
   */
  async function connectDanmakuClient(type: 'openlive' | 'direct', directConnectInfo?: DirectClientAuthInfo) {
    client.on('all', onGetDanmakus)
    if (client.state === 'waiting') {
      if (type === 'openlive') {
        await client.initOpenlive()
      } else {
        if (!directConnectInfo) return { success: false, message: '未提供弹幕客户端认证信息' }
        await client.initDirect(directConnectInfo)
      }
    }
    if (!client.connected) return { success: false, message: client.lastError || '弹幕客户端启动失败' }
    if (state.value !== 'disconnected') timer ??= setInterval(sendEvents, 1000)
    return { success: true, message: '弹幕客户端已启动' }
  }

  watch(
    [state, () => client.state, () => client.phase, () => client.danmakuClient],
    () => {
      if (state.value === 'disconnected') return
      danmakuClientState.value = client.connected ? 'connected' : client.state === 'connecting' ? 'connecting' : 'stopped'
      danmakuServerUrl.value = (client.danmakuClient as { serverUrl?: string } | undefined)?.serverUrl
      if (client.connected) timer ??= setInterval(sendEvents, 1000)
    },
  )

  function clearSignalRReconnect() {
    if (reconnectTimer === undefined) return
    clearTimeout(reconnectTimer)
    reconnectTimer = undefined
  }

  function scheduleSignalRReconnect(delay = 10_000) {
    if (reconnectTimer !== undefined || state.value === 'disconnected' || disconnectedByServer) return
    reconnectTimer = setTimeout(async () => {
      reconnectTimer = undefined
      const connected = await connectSignalR()
      if (!connected) scheduleSignalRReconnect(30_000)
      else if (signalRClient.value?.state === signalR.HubConnectionState.Connected) state.value = 'connected'
    }, delay)
  }

  let isConnectingSignalR = false
  async function disconnectByServer(reason: unknown, connection: signalR.HubConnection) {
    const message = String(reason)
    console.log(`${prefix.value}被服务器断开连接: ${message}`)
    disconnectedByServer = true
    serverDisconnectReason.value = message
    uiMessage.error(`被服务器要求断开连接: ${message}`)
    if (isFromClient) {
      onDanmakuConnectionAlert('弹幕连接被服务器断开', message)
    }
    if (signalRClient.value === connection || pendingConnection === connection) await Stop()
  }

  async function waitServerAcceptance(connection: signalR.HubConnection): Promise<void> {
    let finished!: () => void
    let timeout!: ReturnType<typeof setTimeout>
    const accepted = new Promise<void>((resolve, reject) => {
      finished = resolve
      connection.on('Finished', finished)
      connection.onclose((error) => reject(error ?? new Error('SignalR 在服务端确认前关闭')))
      timeout = setTimeout(() => reject(new Error('等待 SignalR 服务端确认超时')), 30_000)
    })
    try {
      await Promise.all([accepted, connection.start()])
    } finally {
      connection.off('Finished', finished)
      clearTimeout(timeout)
    }
  }

  /**
   * 连接 SignalR 服务器
   */
  async function connectSignalR(): Promise<boolean> {
    if (isConnectingSignalR || state.value === 'disconnected' || disconnectedByServer) {
      return false
    }
    isConnectingSignalR = true
    try {
      if (signalRClient.value && signalRClient.value.state !== signalR.HubConnectionState.Disconnected) {
        console.log(`${prefix.value}SignalR 已连接或正在连接`)
        return true
      }
      await signalRClient.value?.stop()
      signalRClient.value = undefined
      signalRConnectionId.value = undefined
      console.log(`${prefix.value}正在连接到 vtsuru 服务器...`)
      const hubUrl = new URL('web-fetcher', getHubBaseUrl())
      hubUrl.searchParams.set('token', String(route.query.token ?? account.value.token ?? ''))
      const connection = new signalR.HubConnectionBuilder()
        .withUrl(hubUrl.toString(), {
          // 使用 account.token
          headers: { Authorization: `Bearer ${cookie.value?.cookie}` },
          skipNegotiation: true,
          transport: signalR.HttpTransportType.WebSockets,
        })
        .withAutomaticReconnect({
          nextRetryDelayInMilliseconds: (retryContext) => {
            return retryContext.elapsedMilliseconds < 60 * 1000 ? 10 * 1000 : 30 * 1000
          },
        }) // 自动重连策略
        .withHubProtocol(new msgpack.MessagePackHubProtocol()) // 使用 MessagePack 协议
        .build()

      pendingConnection = connection
      connection.on('Disconnect', (reason: unknown) => {
        if (pendingConnection === connection || signalRClient.value === connection)
          void disconnectByServer(reason, connection).catch(console.error)
      })
      await waitServerAcceptance(connection)
      signalRConnectionId.value = connection.connectionId ?? undefined // 保存连接ID
      await sendSelfInfo(connection) // 发送客户端信息
      signalRId.value = signalRConnectionId.value
      await connection.send('Finished') // 通知服务器已准备好
      if (connection.state !== signalR.HubConnectionState.Connected) throw new Error('SignalR 尚未完成连接')
      signalRClient.value = connection // 保存实例

      // --- SignalR 事件监听 ---
      connection.onreconnecting((error) => {
        if (signalRClient.value !== connection) return
        console.log(`${prefix.value}与服务器断开，正在尝试重连... ${error?.message || ''}`)
        state.value = 'connecting' // 更新状态为连接中
        signalRConnectionId.value = undefined // 连接断开，ID失效
      })

      connection.onreconnected(async (connectionId) => {
        if (signalRClient.value !== connection) return
        console.log(`${prefix.value}与服务器重新连接成功! ConnectionId: ${connectionId}`)
        signalRConnectionId.value = connectionId ?? undefined
        state.value = 'connected' // 更新状态为已连接
        await sendSelfInfo(connection)
        signalRId.value = signalRConnectionId.value
        connection.send('Reconnected').catch((err) => console.error(`${prefix.value}Send Reconnected failed: ${err}`))
      })

      connection.onclose((error) => {
        if (signalRClient.value !== connection) return
        if (state.value !== 'disconnected' && !disconnectedByServer) {
          const reason = error?.message || '未知原因'
          console.error(`${prefix.value}与服务器连接关闭: ${reason}. 10秒后将自动重启`)
          if (isFromClient) {
            onDanmakuConnectionAlert('与服务端弹幕枢纽断开连接', `${reason}，将在 10 秒后自动重连`)
          }
          state.value = 'connecting'
          signalRClient.value = undefined
          signalRConnectionId.value = undefined
          scheduleSignalRReconnect()
        } else if (disconnectedByServer) {
          console.log(`${prefix.value}连接已被服务器关闭.`)
        } else {
          console.log(`${prefix.value}连接已手动关闭.`)
        }
      })
      connection.on('Request', async (url: string, method: string, body: string, useCookie: boolean) =>
        onRequest(url, method, body, useCookie),
      )
      connection.on('Notification', (type: string, data: any) => {
        onReceivedNotification(type, data)
      })

      console.log(`${prefix.value}已连接到 vtsuru 服务器, ConnectionId: ${signalRId.value}`) // 调试输出连接状态
      // state.value = 'connected'; // 状态将在 Start 函数末尾统一设置
      return true
    } catch (e) {
      console.error(`${prefix.value}无法连接到 vtsuru 服务器: ${e}`)
      signalRConnectionId.value = undefined
      signalRClient.value = undefined
      await pendingConnection?.stop().catch(console.error)
      return false
    } finally {
      pendingConnection = undefined
      isConnectingSignalR = false
    }
  }
  async function sendSelfInfo(connection: signalR.HubConnection): Promise<void> {
    if (isFromClient) {
      const [appVersion, { platform, version }] = await Promise.all([getTauriAppVersion(), getTauriOsInfo()])
      return connection.invoke<void>(
        'SetSelfInfo',
        `tauri ${platform} ${version}`,
        'tauri',
        appVersion,
        webfetcherType.value === 'direct',
      )
    }
    return connection.invoke<void>(
      'SetSelfInfo',
      navigator.userAgent,
      'web',
      '1.0.0',
      webfetcherType.value === 'direct',
    )
  }
  interface ResponseFetchRequestData {
    Message: string
    Success: boolean
    Data: string
  }
  async function onRequest(url: string, method: string, body: string, useCookie: boolean) {
    if (!isTauri()) {
      console.error(`${prefix.value}非Tauri环境下无法处理请求: ${url}`)
      return {
        Message: '非Tauri环境',
        Success: false,
        Data: '',
      }
    }
    const { QueryBiliAPI } = await import('@/apps/client/data/utils')
    const result = await QueryBiliAPI(url, method, body, useCookie)
    console.log(`${prefix.value}请求 (${method})${url}: `, result.statusText)
    if (result.ok) {
      const data = await result.text()
      return {
        Message: '请求成功',
        Success: true,
        Data: data,
      } as ResponseFetchRequestData
    } else {
      return {
        Message: `请求失败: ${result.statusText}`,
        Success: false,
        Data: '',
      } as ResponseFetchRequestData
    }
  }

  //   async function reconnect() { // withAutomaticReconnect 存在时，此函数通常不需要手动调用
  //     if (disconnectedByServer || state.value === 'disconnected') return;
  //     console.log(prefix.value + '尝试手动重连...');
  //     try {
  //       await signalRClient.value?.start();
  //       console.log(prefix.value + '手动重连成功');
  //       signalRConnectionId.value = signalRClient.value?.connectionId ?? null;
  //       state.value = 'connected';
  //       if (isFromClient) {
  //         await signalRClient.value?.send('SetAsVTsuruClient');
  //       }
  //       await signalRClient.value?.send('Reconnected');
  //     } catch (err) {
  //       console.error(prefix.value + '手动重连失败: ' + err);
  //       setTimeout(reconnect, 10000); // 失败后10秒再次尝试
  //     }
  //   }

  /**
   * 接收到弹幕事件时的处理函数
   */
  function onGetDanmakus(command: any) {
    if (isFromClient) {
      // 1. 解析事件类型
      const eventType = getEventType(command)

      // 2. 记录到每日统计 (调用 statistics 模块)
      recordEvent(eventType)

      // 3. 更新会话统计
      sessionEventCount.value++
      sessionEventTypeCounts.value[eventType] = (sessionEventTypeCounts.value[eventType] || 0) + 1
    }
    // 4. 加入待发送队列 (确保是字符串)
    const eventString = typeof command === 'string' ? command : JSON.stringify(command)
    if (isDev) {
      // console.log(prefix.value + '收到弹幕事件: ' + eventString); // 开发模式下打印所有事件 (可选)
    }
    if (events.length >= 10000) {
      events.shift() // 如果队列过长，移除最旧的事件
    }
    events.push(eventString)
    queueSize.value = events.length
  }
  let updateCount = 0
  let isSending = false
  let drainTimer: ReturnType<typeof setTimeout> | undefined

  /**
   * 将队列中的事件发送到服务器 (支持弹性批量与积压自适应快速清空)
   */
  async function sendEvents() {
    if (isSending) return
    // 确保 SignalR 已连接
    if (!signalRClient.value || signalRClient.value.state !== signalR.HubConnectionState.Connected) {
      return
    }
    // 如果没有事件，则不发送
    if (events.length === 0) {
      return
    }

    isSending = true
    try {
      updateCount++
      if (updateCount % 60 == 0) {
        // 每60次更新一次连接信息
        if (signalRClient.value) {
          await sendSelfInfo(signalRClient.value)
        }
      }

      // 弹性批量：最高单批 150 条，避免超过后端 MaxBatchEvents (200)
      const batchSize = Math.min(events.length, 150)
      const batch = events.slice(0, batchSize)

      let result: { Success: boolean; Message: string } = { Success: false, Message: '' }
      let length = 0
      const eventCharLength = batch.map((event) => event.length).reduce((a, b) => a + b, 0) // 计算字符长度
      if (zstd && eventCharLength > 100) {
        const data = zstd.ZstdSimple.compress(encode(batch), 11)
        length = data.length
        result = await signalRClient.value.invoke<{ Success: boolean; Message: string }>(
          'UploadEventsCompressedV2',
          data,
        )
      } else {
        length = new TextEncoder().encode(batch.join()).length
        result = await signalRClient.value.invoke<{ Success: boolean; Message: string }>(
          'UploadEvents',
          batch,
          webfetcherType.value === 'direct',
        )
      }

      if (result?.Success) {
        events.splice(0, batch.length) // 从队列中移除已成功发送的事件
        queueSize.value = events.length
        successfulUploads.value++
        bytesSentSession.value += length
        lastUploadAt.value = Date.now()
        lastUploadError.value = undefined

        // 若队列仍有积压事件，在 550ms（满足后端冷却）后立即继续派发下一批，避免积压排队
        if (events.length > 0 && !drainTimer) {
          drainTimer = setTimeout(() => {
            drainTimer = undefined
            void sendEvents()
          }, 550)
        }
      } else {
        failedUploads.value++
        lastUploadError.value = result?.Message || '上传返回失败'
        console.error(`${prefix.value}上传弹幕失败: ${result?.Message}`)
      }
    } catch (err) {
      failedUploads.value++
      lastUploadError.value = err instanceof Error ? err.message : String(err)
      console.error(`${prefix.value}发送事件时出错: ${err}`)
    } finally {
      isSending = false
    }
  }

  // --- 暴露给外部使用的状态和方法 ---
  return {
    Start,
    Stop,
    // restartDanmakuClient, // 如果需要重启单独的弹幕客户端，可以保留或实现

    // 状态
    state, // Overall SignalR state
    startedAt,
    isStreaming: computed(() => streamingInfo.value?.status === 'streaming'), // 从 statistics 模块获取
    webfetcherType,
    signalRId,

    // 连接详情
    danmakuClientState,
    danmakuServerUrl,
    serverDisconnectReason,
    // signalRConnectionId,
    // heartbeatLatency, // 暂不暴露

    // 会话统计与上传诊断
    queueSize,
    lastUploadAt,
    lastUploadError,
    sessionEventCount,
    sessionEventTypeCounts,
    successfulUploads,
    failedUploads,
    bytesSentSession,

    // 实例 (谨慎暴露，主要用于调试或特定场景)
    signalRClient: computed(() => signalRClient.value), // 返回计算属性以防直接修改
    client,
  }
})
