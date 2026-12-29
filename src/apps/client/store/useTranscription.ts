import { invoke } from '@tauri-apps/api/core'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

import { useAccount } from '@/api/account'
import { getApiLiveCurrent } from '@/api/generated/live/live'
import { getObsSyncState, ObsSyncConflict, updateObsSyncState } from '@/api/obs-store'
import { isLiveStreaming, roomInfo } from '@/apps/client/data/info'
import { DEFAULT_SUBTITLE_STATE, type SubtitleState } from '@/apps/obs-store/components/subtitle/types'
import { AudioFrameBuffer, calcPcm16Level, pcmFrameSize } from '@/apps/client/services/transcription/audio'
import { resolveBilibiliStream } from '@/apps/client/services/transcription/bilibili'
import {
  startAudioExtraction,
  stopStaleTranscriptionJobs,
  type FfmpegAudioJob,
} from '@/apps/client/services/transcription/ffmpeg'
import {
  isMicrophoneSupported,
  startMicrophoneCapture,
  type MicrophoneAudioJob,
} from '@/apps/client/services/transcription/microphone'
import { createProvider } from '@/apps/client/services/transcription/providers'
import type { ProviderTranscript, TranscriptionProviderClient } from '@/apps/client/services/transcription/types'
import { isTauri } from '@/shared/config'
import { clientSupportsTranscription, TRANSCRIPTION_MIN_CLIENT_VERSION } from '@/shared/config/clientVersion'
import {
  resolveVtsuruModelForLanguage,
  type TranscriptSegment,
  type TranscriptionInputSource,
  type TranscriptionProfile,
  type TranscriptionStatus,
} from '@/shared/models/transcription'
import { useWebFetcher } from '@/domains/danmaku/useWebFetcher'
import { getClientErrorMessage } from '@/apps/client/utils/clientError'

import { isTranscriptionProfileConfigured, useTranscriptionSettings } from './useTranscriptionSettings'

const UPLOAD_INTERVAL_MS = 2_000
const UPLOAD_BATCH_SIZE = 100
const MAX_PENDING_SEGMENTS = 10_000
const MAX_VISIBLE_LINES = 200
const MAX_RECONNECTS = 3
const RECONNECT_DELAY_MS = 2_000
const AUTO_START_RETRY_FAST_DELAY_MS = 5_000
const AUTO_START_RETRY_SLOW_DELAY_MS = 15_000
const AUTO_START_FAST_ATTEMPTS = 6
const AUTO_START_MAX_ATTEMPTS = 16

interface HubResult {
  Success: boolean
  Message: string
}

interface StartSessionResult extends HubResult {
  SessionId: string
  LiveId?: string
  StartedAt?: number
  NextSequence?: number
  TimeOffsetMs?: number
  Resumed?: boolean
}

function isHubMethodMissingError(error: unknown, methodName: string): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return (
    message.includes(`'${methodName}' does not exist`) ||
    message.includes('Method does not exist') ||
    (message.includes(methodName) && message.includes('not exist'))
  )
}

interface IssueBuiltinTokenResult extends HubResult {
  WsUrl: string
  Token: string
  ExpiresAt: number
}

interface TranscriptCorrectionItem {
  Sequence?: number
  Text?: string
  sequence?: number
  text?: string
}

interface TranscriptSegmentsCorrectedPayload {
  SessionId?: string
  Segments?: TranscriptCorrectionItem[]
  sessionId?: string
  segments?: TranscriptCorrectionItem[]
}

export interface TranscriptLine {
  sequence?: number
  text: string
  originalText?: string
  startMs: number
}

function profileModel(profile: TranscriptionProfile) {
  if (profile.provider === 'vtsuru') return resolveVtsuruModelForLanguage(profile.language)
  return profile.provider === 'tencent' ? profile.engineModelType : profile.model
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export const useTranscription = defineStore('transcription', () => {
  const account = useAccount()
  const settingsStore = useTranscriptionSettings()
  const webFetcher = useWebFetcher()
  const status = ref<TranscriptionStatus>({ running: false, phase: 'idle' })
  const partialText = ref('')
  const lastFinalText = ref('')
  const lines = ref<TranscriptLine[]>([])
  const archivedCount = ref(0)
  const pendingCount = ref(0)
  const sessionId = ref<string>()
  const uploadError = ref<string>()
  const runtimeError = ref<string>()
  const stderrLine = ref('')
  const archivePaused = ref(false)
  const inputLevel = ref(0)
  const pendingSegments: TranscriptSegment[] = []
  const finalizedIds = new Set<string>()
  let initialized = false
  let provider: TranscriptionProviderClient | undefined
  let ffmpegJob: FfmpegAudioJob | undefined
  let micJob: MicrophoneAudioJob | undefined
  let frameBuffer: AudioFrameBuffer | undefined
  let uploadTimer: ReturnType<typeof setInterval> | undefined
  let flushTask: Promise<void> | undefined
  let finishTask: Promise<void> | undefined
  let startTask: Promise<void> | undefined
  let stopTask: Promise<void> | undefined
  let reconnectTask: Promise<void> | undefined
  let obsPushTimer: ReturnType<typeof setTimeout> | undefined
  let obsLastHash = ''
  let obsCachedBase: SubtitleState | undefined
  let obsPushing = false
  let obsDirty = false
  let levelDecayTimer: ReturnType<typeof setTimeout> | undefined
  let lastLevelAt = -Infinity
  let stopping = false
  let pipelineClosing = false
  let pipelineEpoch = 0
  let reconnects = 0
  let sessionForcedStream = false
  let sessionFallbackMessage: string | undefined

  async function flushObsSubtitle() {
    if (!settingsStore.settings.syncObsSubtitle || !account.value.id) return
    if (obsPushing) {
      obsDirty = true
      return
    }
    obsPushing = true
    const channel = settingsStore.settings.obsSubtitleChannel || 'default'
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (!obsCachedBase) {
          const snap = await getObsSyncState('subtitle', channel, undefined, account.value.id)
          obsLastHash = snap.hash
          obsCachedBase = snap.data ? { ...DEFAULT_SUBTITLE_STATE, ...JSON.parse(snap.data) } : { ...DEFAULT_SUBTITLE_STATE }
        }
        const nextState: SubtitleState = {
          ...obsCachedBase,
          lines: lines.value.slice(-6).map((item) => ({ text: item.text, ts: item.startMs })),
          partialText: partialText.value.trim(),
          updatedAt: Date.now(),
        }
        try {
          const updated = await updateObsSyncState('subtitle', channel, JSON.stringify(nextState), obsLastHash)
          obsLastHash = updated.hash
          obsCachedBase = nextState
          break
        } catch (error) {
          if (error instanceof ObsSyncConflict) {
            obsLastHash = error.snapshot.hash
            obsCachedBase = error.snapshot.data
              ? { ...DEFAULT_SUBTITLE_STATE, ...JSON.parse(error.snapshot.data) }
              : { ...DEFAULT_SUBTITLE_STATE }
            continue
          }
          break
        }
      }
    } catch {
      // 忽略网络瞬断，避免阻塞本地语音转写归档
    } finally {
      obsPushing = false
      if (obsDirty) {
        obsDirty = false
        scheduleObsSubtitlePush(150)
      }
    }
  }

  function scheduleObsSubtitlePush(delayMs = 250) {
    if (!settingsStore.settings.syncObsSubtitle) return
    if (obsPushTimer) clearTimeout(obsPushTimer)
    obsPushTimer = setTimeout(() => {
      obsPushTimer = undefined
      void flushObsSubtitle()
    }, delayMs)
  }
  let pipelineFault: unknown
  let sequence = 0
  let lastEndMs = 0
  let sessionStartedAtMs = 0
  let pipelineTimeOffsetMs = 0
  let stopAutoLifecycleWatch: (() => void) | undefined
  let stopCorrectionHubWatch: (() => void) | undefined
  let boundCorrectionClient: { on?: (m: string, h: (...args: any[]) => void) => void; off?: (m: string, h: (...args: any[]) => void) => void } | undefined
  let activeCorrectionSessionId: string | undefined
  let autoStartRetryTimer: ReturnType<typeof setTimeout> | undefined
  let autoStartAttempt = 0
  let autoStartGeneration = 0
  let autoStarting = false
  let manuallyStoppedCurrentLive = false
  let autoStartBlockedForCurrentLive = false

  function clearAutoStartRetry() {
    if (autoStartRetryTimer) {
      clearTimeout(autoStartRetryTimer)
      autoStartRetryTimer = undefined
    }
  }

  function isAutoStartEnabled() {
    return settingsStore.settings.autoStartOnLive !== false
  }

  function currentInputSource(): TranscriptionInputSource {
    return settingsStore.settings.inputSource === 'stream' ? 'stream' : 'microphone'
  }

  function isDeterministicAutoStartError(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error)
    return (
      message.includes('麦克风访问权限') ||
      message.includes('未检测到可用的本地麦克风') ||
      message.includes('不支持本地麦克风') ||
      message.includes('音频上下文未能启动') ||
      message.includes('未找到 FFmpeg') ||
      message.includes('不支持直播流音频转写') ||
      message.includes('未绑定 Bilibili 直播间') ||
      message.includes('请填写完整的腾讯云凭据') ||
      message.includes('请填写 OpenAI API Key')
    )
  }

  async function isFfmpegAvailable(): Promise<boolean> {
    if (!isTauri()) return false
    const ffmpeg = await invoke<{ available?: boolean }>('get_ffmpeg_status').catch(() => undefined)
    return ffmpeg?.available === true
  }

  function scheduleAutoStartRetry(gen: number) {
    if (
      gen !== autoStartGeneration ||
      !isLiveStreaming.value ||
      manuallyStoppedCurrentLive ||
      autoStartBlockedForCurrentLive ||
      !isAutoStartEnabled()
    ) {
      return
    }
    if (autoStartAttempt >= AUTO_START_MAX_ATTEMPTS) {
      autoStartBlockedForCurrentLive = true
      return
    }
    const retryDelay = autoStartAttempt < AUTO_START_FAST_ATTEMPTS ? AUTO_START_RETRY_FAST_DELAY_MS : AUTO_START_RETRY_SLOW_DELAY_MS
    autoStartAttempt++
    autoStartRetryTimer = setTimeout(() => void tryAutoStart(), retryDelay)
  }

  async function tryAutoStart() {
    const sourceMode = currentInputSource()
    if (
      autoStarting ||
      startTask ||
      manuallyStoppedCurrentLive ||
      autoStartBlockedForCurrentLive ||
      status.value.running ||
      !isAutoStartEnabled() ||
      !isTauri() ||
      !isLiveStreaming.value ||
      webFetcher.state !== 'connected' ||
      !isTranscriptionProfileConfigured(settingsStore.activeProfile)
    ) {
      return
    }
    if (sourceMode === 'stream' && (!clientSupportsTranscription() || !account.value.biliRoomId)) {
      return
    }
    const needImmediateStreamFallback = sourceMode === 'microphone' && !isMicrophoneSupported()
    if (needImmediateStreamFallback && !canFallbackToStream()) {
      return
    }

    const gen = autoStartGeneration
    autoStarting = true
    clearAutoStartRetry()
    try {
      if (sourceMode === 'stream' || needImmediateStreamFallback) {
        const available = await isFfmpegAvailable()
        if (!available || gen !== autoStartGeneration) {
          if (!available && gen === autoStartGeneration) {
            autoStartBlockedForCurrentLive = true
          }
          return
        }
      }

      const current = await getApiLiveCurrent().catch(() => null)
      if (gen !== autoStartGeneration) return
      const live = current?.code === 200 ? current.data?.live : undefined
      if (!live || live.isFinish) {
        scheduleAutoStartRetry(gen)
        return
      }

      if (
        gen !== autoStartGeneration ||
        startTask ||
        manuallyStoppedCurrentLive ||
        autoStartBlockedForCurrentLive ||
        status.value.running ||
        !isAutoStartEnabled() ||
        !isLiveStreaming.value
      ) {
        return
      }
      await start({ auto: true })
      autoStartAttempt = 0
      autoStartBlockedForCurrentLive = false
    } catch (error) {
      console.warn('[Transcription] 开播自动启动语音转写失败:', error)
      if (isDeterministicAutoStartError(error)) {
        // 权限拒绝、无设备、未安装 FFmpeg 等属确定性失败，本场次熔断不再自动重试
        autoStartBlockedForCurrentLive = true
      } else {
        scheduleAutoStartRetry(gen)
      }
    } finally {
      autoStarting = false
    }
  }

  function setupAutoLifecycle() {
    stopAutoLifecycleWatch?.()
    if (!isTauri()) return

    // 用 computed 隔绝 roomInfo.value 每 15s 对象引用刷新，仅在布尔值真正翻转时触发
    const hasRoomInfoRef = computed(() => Boolean(roomInfo.value))

    stopAutoLifecycleWatch = watch(
      () =>
        [
          isAutoStartEnabled(),
          hasRoomInfoRef.value,
          isLiveStreaming.value,
          webFetcher.state === 'connected',
          settingsStore.activeProfile?.id,
          currentInputSource(),
        ] as const,
      (next, prev) => {
        if (prev && next.every((val, idx) => val === prev[idx])) {
          return
        }
        const [autoEnabled, hasRoomInfo, live, fetcherConnected, profileId, inputSource] = next
        const wasLive = prev?.[2] ?? false
        if (!live) {
          // 仅在房间信息有效时确认已下播，避免短暂信息未就绪/重置误停正在运行的转写
          if (!hasRoomInfo) return
          manuallyStoppedCurrentLive = false
          autoStartBlockedForCurrentLive = false
          autoStartAttempt = 0
          autoStartGeneration++
          clearAutoStartRetry()
          if (wasLive && status.value.running) {
            void stop({ manual: false }).catch((error) => console.warn('[Transcription] 下播自动停止转写失败:', error))
          }
          return
        }

        // 用户主动切换转写配置、音源或重新打开自动启动开关时，解除本场次失败熔断
        const settingsChanged = Boolean(
          prev && (prev[0] !== autoEnabled || prev[4] !== profileId || prev[5] !== inputSource),
        )
        if (settingsChanged) {
          autoStartBlockedForCurrentLive = false
          autoStartAttempt = 0
        }

        if (
          autoEnabled &&
          fetcherConnected &&
          !status.value.running &&
          !startTask &&
          !manuallyStoppedCurrentLive &&
          !autoStartBlockedForCurrentLive
        ) {
          void tryAutoStart()
        }
      },
      { immediate: true },
    )
  }

  function handleTranscriptSegmentsCorrected(payload: TranscriptSegmentsCorrectedPayload | undefined) {
    if (!payload) return
    const targetSessionId = payload.SessionId ?? payload.sessionId
    const expectedSessionId = sessionId.value ?? activeCorrectionSessionId
    if (!targetSessionId || !expectedSessionId || targetSessionId.toLowerCase() !== expectedSessionId.toLowerCase()) {
      return
    }
    const items = payload.Segments ?? payload.segments
    if (!Array.isArray(items) || !items.length) return

    const updates = new Map<number, string>()
    for (const item of items) {
      const seq = item.Sequence ?? item.sequence
      const text = (item.Text ?? item.text ?? '').trim()
      if (typeof seq === 'number' && text) {
        updates.set(seq, text)
      }
    }
    if (!updates.size) return

    let changed = false
    let obsWindowChanged = false
    const total = lines.value.length
    const obsStartIdx = Math.max(0, total - 6)
    for (let i = 0; i < total; i++) {
      const line = lines.value[i]
      if (line.sequence === undefined) continue
      const nextText = updates.get(line.sequence)
      if (!nextText || nextText === line.text) continue
      if (!line.originalText) line.originalText = line.text
      line.text = nextText
      changed = true
      if (i >= obsStartIdx) obsWindowChanged = true
      if (i === total - 1) lastFinalText.value = nextText
    }
    if (changed && obsWindowChanged) {
      scheduleObsSubtitlePush(50)
    }
  }

  function setupCorrectionSubscription() {
    if (stopCorrectionHubWatch) return
    stopCorrectionHubWatch = watch(
      () => webFetcher.signalRClient,
      (nextClient) => {
        if (boundCorrectionClient && typeof boundCorrectionClient.off === 'function') {
          boundCorrectionClient.off('TranscriptSegmentsCorrected', handleTranscriptSegmentsCorrected)
        }
        boundCorrectionClient = nextClient as typeof boundCorrectionClient
        if (boundCorrectionClient && typeof boundCorrectionClient.on === 'function') {
          boundCorrectionClient.on('TranscriptSegmentsCorrected', handleTranscriptSegmentsCorrected)
        }
      },
      { immediate: true },
    )
  }

  function teardownCorrectionSubscription() {
    if (boundCorrectionClient && typeof boundCorrectionClient.off === 'function') {
      boundCorrectionClient.off('TranscriptSegmentsCorrected', handleTranscriptSegmentsCorrected)
    }
    boundCorrectionClient = undefined
    stopCorrectionHubWatch?.()
    stopCorrectionHubWatch = undefined
  }

  async function init() {
    if (initialized) return
    initialized = true
    await settingsStore.init()
    if (clientSupportsTranscription()) {
      await stopStaleTranscriptionJobs().catch((error) => console.warn(`清理遗留 FFmpeg 任务失败: ${error}`))
    }
    setupCorrectionSubscription()
    setupAutoLifecycle()
  }

  function canFallbackToStream() {
    return clientSupportsTranscription() && Boolean(account.value.biliRoomId)
  }

  function assertStartReady() {
    const sourceMode = currentInputSource()
    if (sourceMode === 'stream') {
      if (!clientSupportsTranscription()) {
        throw new Error(`当前 Client 不支持直播流音频转写，请升级到 ${TRANSCRIPTION_MIN_CLIENT_VERSION} 或更高版本`)
      }
      if (!account.value.biliRoomId) throw new Error('当前账户未绑定 Bilibili 直播间')
    } else if (!isMicrophoneSupported() && !canFallbackToStream()) {
      throw new Error('当前环境不支持本地麦克风采集')
    }
    const profile = settingsStore.activeProfile
    if (!profile) throw new Error('请选择转写配置')
    if (webFetcher.state !== 'connected' || !webFetcher.signalRClient) {
      throw new Error('事件采集未连接，无法创建转写归档会话')
    }
    if (profile.provider === 'tencent' && (!profile.appId || !profile.secretId || !profile.secretKey)) {
      throw new Error('请填写完整的腾讯云凭据')
    }
    if (profile.provider === 'openai' && !profile.apiKey) throw new Error('请填写 OpenAI API Key')
    return profile
  }

  async function start(options?: { auto?: boolean }) {
    if (startTask) return startTask
    if (status.value.running) return
    const profile = assertStartReady()
    if (!options?.auto) {
      manuallyStoppedCurrentLive = false
      autoStartBlockedForCurrentLive = false
      autoStartAttempt = 0
      autoStartGeneration++
      clearAutoStartRetry()
    }
    const task = runStart(profile).finally(() => {
      startTask = undefined
    })
    startTask = task
    return task
  }

  async function ensureArchiveSession(profile: TranscriptionProfile, epoch: number) {
    if (stale(epoch)) throw new Error('转写已停止')
    if (sessionId.value) return
    const connection = webFetcher.signalRClient
    if (!connection) throw new Error('事件采集未连接，无法创建转写归档会话')
    status.value = { ...status.value, message: '正在创建转写归档会话' }
    const args = [profile.provider, profileModel(profile), profile.language, profile.hotwords ?? []] as const
    let startResult: StartSessionResult
    try {
      startResult = await connection.invoke<StartSessionResult>('StartOrResumeTranscriptSession', ...args)
    } catch (error) {
      if (!isHubMethodMissingError(error, 'StartOrResumeTranscriptSession')) throw error
      startResult = await connection.invoke<StartSessionResult>('StartTranscriptSession', ...args)
    }
    if (stale(epoch)) {
      if (startResult.Success && startResult.SessionId && !startResult.Resumed) {
        await connection.invoke('EndTranscriptSession', startResult.SessionId).catch(() => undefined)
      }
      throw new Error('转写已停止')
    }
    if (!startResult.Success) throw new Error(startResult.Message)
    sessionId.value = startResult.SessionId
    activeCorrectionSessionId = startResult.SessionId
    const nextSeq = Math.max(0, Math.floor(startResult.NextSequence ?? 0))
    const serverOffsetMs = Math.max(0, Math.floor(startResult.TimeOffsetMs ?? 0))
    sequence = nextSeq
    sessionStartedAtMs = startResult.StartedAt && startResult.StartedAt > 0 ? startResult.StartedAt : Date.now()
    pipelineTimeOffsetMs = serverOffsetMs
    lastEndMs = serverOffsetMs
  }

  async function runStart(profile: TranscriptionProfile) {
    if (sessionId.value) await finishSession()
    resetRuntime(profile)
    const epoch = ++pipelineEpoch

    try {
      setupCorrectionSubscription()
      if (!webFetcher.signalRClient) throw new Error('事件采集未连接，无法创建转写归档会话')
      // 先完成音频源就绪，再在 openPipeline 内建档并连接识别服务，避免音频源失败产生 0s 空会话
      await openPipeline(profile, epoch)
      startUploadTimer()
    } catch (error) {
      stopping = true
      pipelineEpoch++
      await closePipeline()
      await closeArchiveSession().catch(() => undefined)
      stopping = false
      const safeError = getClientErrorMessage(error, '语音转写启动失败，请检查音频源与识别配置', 'transcription')
      status.value = { running: false, phase: 'error', message: safeError }
      runtimeError.value = safeError
      throw error
    }
  }

  function resetInputLevel() {
    if (levelDecayTimer) {
      clearTimeout(levelDecayTimer)
      levelDecayTimer = undefined
    }
    lastLevelAt = -Infinity
    inputLevel.value = 0
  }

  function updateInputLevel(chunk: Uint8Array) {
    const now = performance.now()
    if (now - lastLevelAt < 50) return
    lastLevelAt = now
    const raw = calcPcm16Level(chunk)
    // 快速起音、平滑回落，便于肉眼确认是否拾音
    const prev = inputLevel.value
    inputLevel.value = raw >= prev ? Math.round(prev + (raw - prev) * 0.7) : Math.round(prev + (raw - prev) * 0.35)
    if (levelDecayTimer) clearTimeout(levelDecayTimer)
    levelDecayTimer = setTimeout(() => {
      inputLevel.value = 0
      levelDecayTimer = undefined
    }, 500)
  }

  function resetRuntime(profile: TranscriptionProfile) {
    const sourceMode = currentInputSource()
    stopping = false
    reconnects = 0
    sequence = 0
    lastEndMs = 0
    sessionStartedAtMs = 0
    pipelineTimeOffsetMs = 0
    sessionForcedStream = false
    sessionFallbackMessage = undefined
    archivedCount.value = 0
    pendingSegments.length = 0
    pendingCount.value = 0
    finalizedIds.clear()
    lines.value = []
    partialText.value = ''
    lastFinalText.value = ''
    uploadError.value = undefined
    runtimeError.value = undefined
    stderrLine.value = ''
    archivePaused.value = false
    resetInputLevel()
    status.value = {
      running: true,
      phase: sourceMode === 'microphone' ? 'starting_microphone' : 'resolving_stream',
      provider: profile.provider,
      inputSource: sourceMode,
      roomId: account.value.biliRoomId ? Number(account.value.biliRoomId) : undefined,
      message: sourceMode === 'microphone' ? '正在打开本地麦克风' : '正在准备直播流音频',
    }
  }

  function advancePipelineOffsetForReconnect() {
    const elapsedMs = sessionStartedAtMs > 0 ? Math.max(0, Date.now() - sessionStartedAtMs) : 0
    pipelineTimeOffsetMs = Math.max(lastEndMs, elapsedMs)
    lastEndMs = pipelineTimeOffsetMs
    // 重连后腾讯云等服务商的 slice index 会归零，清空旧去重集合避免丢弃新终稿
    finalizedIds.clear()
  }

  async function openPipeline(profile: TranscriptionProfile, epoch: number, isReconnect = false) {
    pipelineFault = undefined
    let effectiveSource: TranscriptionInputSource = sessionForcedStream ? 'stream' : currentInputSource()
    const next = createProvider(
      profile,
      {
        onPartial: (result) => {
          if (epoch === pipelineEpoch) {
            partialText.value = result.text
            scheduleObsSubtitlePush(260)
          }
        },
        onFinal: (result) => {
          if (epoch === pipelineEpoch) enqueueFinal(result)
        },
        onError: (error) => pipelineLost(epoch, error),
      },
      {
        resolveBuiltinConnection:
          profile.provider === 'vtsuru'
            ? async () => {
                // 短暂断网同时断开 SignalR 与转写 WS 时，等待 EventFetcher 完成自动重连（最长 15s）
                const deadline = Date.now() + 15_000
                while ((webFetcher.state !== 'connected' || !webFetcher.signalRClient) && Date.now() < deadline) {
                  if (stale(epoch)) throw new Error('转写已停止')
                  await delay(250)
                }
                const connection = webFetcher.signalRClient
                if (webFetcher.state !== 'connected' || !connection || !sessionId.value) {
                  throw new Error('事件采集未连接或归档会话未就绪，无法获取转写令牌')
                }
                const issued = await connection.invoke<IssueBuiltinTokenResult>(
                  'IssueBuiltinTranscriptToken',
                  sessionId.value,
                )
                if (!issued.Success || !issued.WsUrl || !issued.Token) {
                  throw new Error(issued.Message || '签发本站转写令牌失败')
                }
                return {
                  wsUrl: issued.WsUrl,
                  token: issued.Token,
                  model: profileModel(profile),
                }
              }
            : undefined,
      },
    )

    let job: FfmpegAudioJob | undefined
    let mic: MicrophoneAudioJob | undefined
    let audioStreaming = false
    let ffmpegVerified = false
    try {
      let fellBackThisAttempt = false
      if (effectiveSource === 'microphone') {
        if (!isMicrophoneSupported()) {
          if (canFallbackToStream()) {
            sessionForcedStream = true
            sessionFallbackMessage = '当前环境不支持本地麦克风，已自动回退到直播间音频流'
            fellBackThisAttempt = true
            effectiveSource = 'stream'
          } else {
            throw new Error('当前环境不支持本地麦克风采集')
          }
        } else {
          // 先打开本地麦克风再建档与连转写服务，避免授权等待或无设备时产生 0s 空会话
          status.value = {
            ...status.value,
            inputSource: 'microphone',
            phase: 'starting_microphone',
            message: '正在打开本地麦克风',
          }
          try {
            mic = await startMicrophoneCapture({
              deviceId: settingsStore.settings.microphoneDeviceId,
              sampleRate: next.sampleRate,
              onAudio: (chunk) => {
                if (audioStreaming && epoch === pipelineEpoch) {
                  updateInputLevel(chunk)
                  frameBuffer?.append(chunk)
                }
              },
              onError: (error) => pipelineLost(epoch, error),
              onFallbackToDefault: () => {
                settingsStore.settings.microphoneDeviceId = 'default'
                void settingsStore.save()
              },
            })
          } catch (micError) {
            if (stale(epoch)) return
            if (!canFallbackToStream()) throw micError
            const ffmpegReady = await isFfmpegAvailable()
            if (stale(epoch)) return
            if (!ffmpegReady) {
              const reason = getClientErrorMessage(micError, '无法启动麦克风采集', 'transcription')
              throw new Error(`本地麦克风不可用（${reason}），且未找到 FFmpeg 无法回退到直播间音频流`, {
                cause: micError,
              })
            }
            ffmpegVerified = true
            const reason = getClientErrorMessage(micError, '无法启动麦克风采集', 'transcription')
            sessionForcedStream = true
            sessionFallbackMessage = `本地麦克风不可用（${reason}），已自动回退到直播间音频流`
            fellBackThisAttempt = true
            effectiveSource = 'stream'
            console.warn('[Transcription]', sessionFallbackMessage)
          }
        }
      }

      if (effectiveSource === 'microphone' && mic) {
        if (pipelineFault) throw pipelineFault
        if (stale(epoch)) return

        await ensureArchiveSession(profile, epoch)
        if (pipelineFault) throw pipelineFault
        if (stale(epoch)) return
        if (isReconnect) advancePipelineOffsetForReconnect()

        status.value = {
          ...status.value,
          microphoneLabel: mic.deviceLabel,
          phase: 'connecting_provider',
          message: '正在连接识别服务',
        }
        await next.connect()
        if (pipelineFault) throw pipelineFault
        if (stale(epoch)) return
        provider = next
        frameBuffer = new AudioFrameBuffer(pcmFrameSize(next.sampleRate), (frame) => {
          if (epoch !== pipelineEpoch) return
          try {
            provider?.sendAudio(frame)
          } catch (error) {
            pipelineLost(epoch, error)
          }
        })
        if (!stale(epoch)) {
          micJob = mic
          mic = undefined
          audioStreaming = true
        }
      } else {
        try {
          if (isTauri() && !ffmpegVerified) {
            const ffmpegReady = await isFfmpegAvailable()
            if (stale(epoch)) return
            if (!ffmpegReady) {
              throw new Error('未找到 FFmpeg，请在客户端内下载或指定本地 FFmpeg 路径')
            }
            ffmpegVerified = true
          }

          status.value = {
            ...status.value,
            inputSource: 'stream',
            microphoneLabel: undefined,
            phase: 'resolving_stream',
            message: sessionFallbackMessage || '正在获取 Bilibili 播放流',
          }
          const source = await resolveBilibiliStream(Number(account.value.biliRoomId))
          if (stale(epoch)) return

          // 先启动并确认 FFmpeg 音频管道正常运行，再建档并连接转写 WS，杜绝 0s 空会话与令牌浪费
          status.value = {
            ...status.value,
            canonicalRoomId: source.canonicalRoomId,
            sourceProtocol: source.protocol,
            sourceFormat: source.format,
            phase: 'starting_ffmpeg',
            message: sessionFallbackMessage || '正在启动 FFmpeg 音频提取',
          }
          stderrLine.value = ''
          job = await startAudioExtraction(
            source,
            next.sampleRate,
            (chunk) => {
              if (audioStreaming && epoch === pipelineEpoch) {
                updateInputLevel(chunk)
                frameBuffer?.append(chunk)
              }
            },
            (line) => {
              const text = line.trim()
              if (text) stderrLine.value = text
            },
            () => pipelineLost(epoch, new Error(stderrLine.value || 'FFmpeg 音频提取进程已结束')),
          )
          if (pipelineFault) throw pipelineFault
          if (stale(epoch)) return

          await ensureArchiveSession(profile, epoch)
          if (pipelineFault) throw pipelineFault
          if (stale(epoch)) return
          if (isReconnect) advancePipelineOffsetForReconnect()

          status.value = {
            ...status.value,
            phase: 'connecting_provider',
            message: sessionFallbackMessage || '正在连接识别服务',
          }
          await next.connect()
          if (pipelineFault) throw pipelineFault
          if (stale(epoch)) return
          provider = next

          frameBuffer = new AudioFrameBuffer(pcmFrameSize(next.sampleRate), (frame) => {
            if (epoch !== pipelineEpoch) return
            try {
              provider?.sendAudio(frame)
            } catch (error) {
              pipelineLost(epoch, error)
            }
          })
          if (!stale(epoch)) {
            ffmpegJob = job
            job = undefined
            audioStreaming = true
          }
        } catch (streamError) {
          if (fellBackThisAttempt && sessionFallbackMessage) {
            const detail = streamError instanceof Error ? streamError.message : String(streamError)
            throw new Error(`${sessionFallbackMessage}，但直播流启动失败：${detail}`, { cause: streamError })
          }
          throw streamError
        }
      }

      if (pipelineFault) throw pipelineFault
      if (stale(epoch)) return
      status.value = { ...status.value, phase: 'running', message: sessionFallbackMessage }
      runtimeError.value = undefined
      reconnects = 0
    } finally {
      if (job) await stopJob(job)
      if (mic) await mic.stop().catch(() => undefined)
      const shouldSkipCleanup = provider === next && !stale(epoch)
      if (!shouldSkipCleanup) {
        if (provider === next) provider = undefined
        if (ffmpegJob && stale(epoch)) {
          const owned = ffmpegJob
          ffmpegJob = undefined
          await stopJob(owned)
        }
        if (micJob && stale(epoch)) {
          const ownedMic = micJob
          micJob = undefined
          await ownedMic.stop().catch(() => undefined)
        }
        await next.finish().catch(() => undefined)
      }
    }
  }

  function stale(epoch: number) {
    return epoch !== pipelineEpoch || stopping
  }

  function pipelineLost(epoch: number, error: unknown) {
    if (pipelineClosing || epoch !== pipelineEpoch || stopping || status.value.phase === 'stopping') return
    if (status.value.phase !== 'running') {
      pipelineFault = error
      return
    }
    void reconnectPipeline(error)
  }

  function reconnectPipeline(cause: unknown) {
    if (reconnectTask) return reconnectTask
    const epoch = ++pipelineEpoch
    const task = runReconnect(epoch, cause).finally(() => {
      reconnectTask = undefined
    })
    reconnectTask = task
    return reconnectTask
  }

  async function runReconnect(epoch: number, error: unknown) {
    if (stopping) return
    if (reconnects >= MAX_RECONNECTS) {
      await failRuntime(error)
      return
    }
    reconnects++
    runtimeError.value = getClientErrorMessage(error, '语音转写连接中断，正在重试', 'transcription')
    status.value = {
      ...status.value,
      running: true,
      phase: 'reconnecting',
      message: `连接中断，正在重试（${reconnects}/${MAX_RECONNECTS}）`,
    }
    await closePipeline()
    await delay(RECONNECT_DELAY_MS)
    if (stopping || epoch !== pipelineEpoch) return
    const profile = settingsStore.activeProfile
    if (!profile) {
      await failRuntime(new Error('转写配置已丢失'))
      return
    }
    try {
      await openPipeline(profile, epoch, true)
    } catch (cause) {
      if (stopping || epoch !== pipelineEpoch) return
      await runReconnect(epoch, cause)
    }
  }

  function enqueueFinal(result: ProviderTranscript) {
    const text = result.text.trim()
    if (!text || finalizedIds.has(result.id)) return
    finalizedIds.add(result.id)
    partialText.value = ''
    lastFinalText.value = text
    const rawStartMs = result.startMs !== undefined ? Math.max(0, Math.round(result.startMs)) : undefined
    const rawEndMs = result.endMs !== undefined ? Math.max(0, Math.round(result.endMs)) : undefined
    const startMs = rawStartMs !== undefined ? pipelineTimeOffsetMs + rawStartMs : lastEndMs
    const endMs = rawEndMs !== undefined ? Math.max(startMs, pipelineTimeOffsetMs + rawEndMs) : startMs
    lastEndMs = Math.max(lastEndMs, endMs)
    if (pendingSegments.length >= MAX_PENDING_SEGMENTS) {
      lines.value.push({ text, startMs })
      if (lines.value.length > MAX_VISIBLE_LINES) {
        lines.value.splice(0, lines.value.length - MAX_VISIBLE_LINES)
      }
      scheduleObsSubtitlePush(50)
      pauseArchive('待上传字幕已满，归档暂停，转写仍在继续')
      return
    }
    const segSequence = sequence++
    lines.value.push({ sequence: segSequence, text, startMs })
    if (lines.value.length > MAX_VISIBLE_LINES) {
      lines.value.splice(0, lines.value.length - MAX_VISIBLE_LINES)
    }
    scheduleObsSubtitlePush(50)
    pendingSegments.push({
      sequence: segSequence,
      startMs,
      endMs,
      text,
      speaker: result.speaker,
    })
    pendingCount.value = pendingSegments.length
  }

  function pauseArchive(message: string) {
    archivePaused.value = true
    uploadError.value = message
  }

  async function stop(options?: { manual?: boolean }) {
    if (options?.manual !== false) {
      manuallyStoppedCurrentLive = true
      autoStartGeneration++
      clearAutoStartRetry()
    }
    if (stopTask) return stopTask
    if (!status.value.running && !sessionId.value) return
    stopTask = runStop(false)
    return stopTask
  }

  async function failRuntime(error: unknown) {
    if (stopping) return
    runtimeError.value = getClientErrorMessage(error, '语音转写运行异常', 'transcription')
    if (stopTask) return stopTask
    stopTask = runStop(true, error)
    return stopTask
  }

  async function runStop(preserveError: boolean, error?: unknown) {
    try {
      await stopRuntime(preserveError, error)
    } finally {
      stopTask = undefined
    }
  }

  async function stopRuntime(preserveError: boolean, originalError?: unknown) {
    stopping = true
    pipelineEpoch++
    status.value = { ...status.value, phase: 'stopping', message: '正在停止直播转写' }
    let error = originalError
    try {
      await closePipeline()
    } catch (cleanupError) {
      error ??= cleanupError
    }
    try {
      await finishSession()
    } catch (archiveError) {
      error ??= archiveError
    }
    stopping = false
    if (error || preserveError) {
      const message = String(error ?? runtimeError.value)
      runtimeError.value = message
      status.value = { running: false, phase: 'error', message }
      if (!preserveError) throw error
      return
    }
    status.value = { running: false, phase: 'idle' }
  }

  async function closePipeline() {
    pipelineClosing = true
    try {
      resetInputLevel()
      frameBuffer?.clear()
      frameBuffer = undefined
      const ownedMic = micJob
      micJob = undefined
      if (ownedMic) await ownedMic.stop().catch(() => undefined)
      const job = ffmpegJob
      ffmpegJob = undefined
      if (job) await stopJob(job)
      const currentProvider = provider
      provider = undefined
      if (currentProvider) await currentProvider.finish().catch(() => undefined)
    } finally {
      pipelineClosing = false
    }
  }

  async function stopJob(job: FfmpegAudioJob) {
    job.stdout?.close()
    job.stderr?.close()
    await job.stop().catch(() => undefined)
  }

  function startUploadTimer() {
    stopUploadTimer()
    uploadTimer = setInterval(() => void flush(), UPLOAD_INTERVAL_MS)
  }

  function stopUploadTimer() {
    if (!uploadTimer) return
    clearInterval(uploadTimer)
    uploadTimer = undefined
  }

  async function flush(all = false) {
    if (flushTask) return flushTask
    if (!sessionId.value || pendingSegments.length === 0) return
    const connection = webFetcher.signalRClient
    if (!connection) {
      pauseArchive('事件采集已断开，归档暂停，转写仍在继续')
      return
    }

    const batch = pendingSegments.slice(0, UPLOAD_BATCH_SIZE)
    const hubBatch = batch.map((segment) => ({
      Sequence: segment.sequence,
      StartMs: segment.startMs,
      EndMs: segment.endMs,
      Text: segment.text,
      Speaker: segment.speaker ?? null,
    }))
    let uploaded = false
    flushTask = connection
      .invoke<HubResult>('UploadTranscriptSegments', sessionId.value, hubBatch)
      .then((result) => {
        if (!result.Success) throw new Error(result.Message)
        pendingSegments.splice(0, batch.length)
        pendingCount.value = pendingSegments.length
        archivedCount.value += batch.length
        uploadError.value = undefined
        archivePaused.value = false
        uploaded = true
      })
      .catch((error) => {
        pauseArchive(getClientErrorMessage(error, '字幕归档上传失败，稍后将重试', 'transcription'))
        console.error(`上传转写字幕失败: ${error}`)
      })
      .finally(() => (flushTask = undefined))
    await flushTask
    if (all && uploaded && pendingSegments.length) await flush(true)
  }

  async function finishSession() {
    if (finishTask) return finishTask
    if (!sessionId.value) return
    finishTask = closeArchiveSession().finally(() => (finishTask = undefined))
    return finishTask
  }

  async function closeArchiveSession() {
    const currentSessionId = sessionId.value
    if (!currentSessionId) return
    stopUploadTimer()
    await flush(true)
    if (pendingSegments.length) throw new Error(uploadError.value || '仍有字幕未完成归档')
    const connection = webFetcher.signalRClient
    if (!connection) throw new Error('事件采集已断开，无法结束转写归档会话')
    const result = await connection.invoke<HubResult>('EndTranscriptSession', currentSessionId)
    if (!result.Success) throw new Error(result.Message)
    sessionId.value = undefined
  }

  async function dispose() {
    stopAutoLifecycleWatch?.()
    stopAutoLifecycleWatch = undefined
    teardownCorrectionSubscription()
    activeCorrectionSessionId = undefined
    autoStartGeneration++
    clearAutoStartRetry()
    stopUploadTimer()
    if (status.value.running || sessionId.value) {
      await stop({ manual: false }).catch((error) => console.error(`停止转写失败: ${error}`))
    }
    initialized = false
  }

  return {
    status,
    partialText,
    lastFinalText,
    lines,
    archivedCount,
    pendingCount,
    sessionId,
    uploadError,
    runtimeError,
    stderrLine,
    archivePaused,
    inputLevel,
    init,
    start,
    stop,
    flush,
    dispose,
  }
})

if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useTranscription, import.meta.hot))
