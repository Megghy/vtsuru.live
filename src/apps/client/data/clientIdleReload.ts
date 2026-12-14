import { emit } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { info, warn } from '@tauri-apps/plugin-log'
import { readonly, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { useSpeechService } from '@/domains/danmaku/useSpeechService'
import { useWebFetcher } from '@/domains/danmaku/useWebFetcher'
import { useMusicRequestProvider } from '@/domains/music/useMusicRequest'
import { isDev, isTauri } from '@/shared/config'
import { getTauriWindowLabel } from '@/shared/platform'
import {
  canPerformFrontendReload,
  checkRemoteEntryScript,
  FRONTEND_OVERLAY_RELOAD_EVENT,
  FRONTEND_RELOAD_COOLDOWN_KEY,
  FRONTEND_RELOAD_TARGET_KEY,
  getCurrentEntryScriptSrc,
  markFrontendUpdatePending,
  pendingFrontendUpdate,
  recordFrontendReload,
} from '@/shared/services/frontendUpdate'
import { setStaleChunkReloadGuard } from '@/shared/services/staleChunkReload'
import { persistedFlush } from '@/shared/storage/persist'

import { getPendingDelayedAutoActionCount } from '../store/autoAction/stepExecutor'
import { useBatchPrivateMessageQueue } from '../store/useBatchPrivateMessageQueue'
import { useClientBackup } from '../store/useClientBackup'
import { useLiveRoutine } from '../store/useLiveRoutine'
import { useManagedTools } from '../store/useManagedTools'
import { useOBSStore } from '../store/useOBSStore'
import { usePngtuberDriver } from '../store/usePngtuberDriver'
import { useStreamClipRecorder } from '../store/useStreamClipRecorder'
import { useTranscription } from '../store/useTranscription'
import { useVtsStore } from '../store/useVtsStore'
import {
  CLIENT_IDLE_POLL_MS,
  createClientIdleReloadController,
  type ClientIdleReloadController,
} from './clientIdleReloadController'
import { isLiveStreaming } from './info'

export {
  CLIENT_HTML_PROBE_INTERVAL_MS,
  CLIENT_IDLE_POLL_MS,
  CLIENT_IDLE_STABLE_MS,
  CLIENT_USER_INACTIVE_MS,
  createClientIdleReloadController,
  type ClientIdleReloadController,
  type ClientIdleReloadDeps,
} from './clientIdleReloadController'

const PREPARE_RELOAD_TIMEOUT_MS = 1500
const FINALIZE_RELOAD_TIMEOUT_MS = 1500
const STALE_CHUNK_TOAST_ID = 'client-stale-chunk-deferred'

const pendingReloadBlockersState = ref<string[]>([])
export const pendingReloadBlockerReasons = readonly(pendingReloadBlockersState)

export interface StartClientIdleReloadOptions {
  isClientInited?: () => boolean
  isClientBooting?: () => boolean
  isClientUpdating?: () => boolean
}

let pollTimer: ReturnType<typeof setInterval> | null = null
let pendingWatchStop: (() => void) | null = null
let activeTasksWatchStop: (() => void) | null = null
let activityCleanup: (() => void) | null = null
let activeController: ClientIdleReloadController | null = null
let lastUserActivityAt = Date.now()
let startGeneration = 0

function isEditableElementFocused(): boolean {
  if (typeof document === 'undefined') return false
  const el = document.activeElement
  if (!el || !(el instanceof HTMLElement)) return false
  if (el.isContentEditable) return true
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

function attachUserActivityListeners(onActivity: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const touch = () => {
    lastUserActivityAt = Date.now()
    onActivity()
  }
  const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'wheel', 'input']
  for (const ev of events) {
    window.addEventListener(ev, touch, { passive: true, capture: true })
  }
  return () => {
    for (const ev of events) {
      window.removeEventListener(ev, touch, { capture: true })
    }
  }
}

export function collectClientActiveTaskReasons(options: StartClientIdleReloadOptions = {}): string[] {
  const reasons: string[] = []

  if (options.isClientUpdating?.()) {
    reasons.push('客户端更新处理中')
  }

  if (options.isClientBooting?.()) {
    reasons.push('客户端初始化中')
  }

  // 登录页尚未初始化客户端各业务 Store，避免提前实例化 Store
  if (options.isClientInited && !options.isClientInited()) {
    return reasons
  }

  if (isLiveStreaming.value) {
    reasons.push('正在直播')
  }

  const obs = useOBSStore()
  if (obs.obsStreamActive || obs.obsStreamReconnecting || obs.isTogglingObsStream) {
    reasons.push('OBS 推流中')
  }

  const transcription = useTranscription()
  if (
    transcription.status.running ||
    (transcription.status.phase !== 'idle' && transcription.status.phase !== 'error') ||
    transcription.pendingCount > 0
  ) {
    reasons.push('语音转写运行中')
  }

  const clipRecorder = useStreamClipRecorder()
  if (clipRecorder.isBuffering || clipRecorder.isStarting || clipRecorder.isSavingClip) {
    reasons.push('直播切片录制中')
  }

  const liveRoutine = useLiveRoutine()
  if (liveRoutine.runningMode !== null) {
    reasons.push('开播/下播流程执行中')
  }

  const batchPm = useBatchPrivateMessageQueue()
  if (batchPm.running) {
    reasons.push('批量私信发送中')
  }

  const backup = useClientBackup()
  if (backup.busy) {
    reasons.push('配置备份/恢复中')
  }

  const managedTools = useManagedTools()
  if (managedTools.launchingTool !== null) {
    reasons.push('托管工具启动中')
  }

  const pngtuber = usePngtuberDriver()
  if (pngtuber.running || pngtuber.starting) {
    reasons.push('PNGTuber 驱动运行中')
  }

  const vts = useVtsStore()
  if (vts.macroRunning !== null) {
    reasons.push('VTS 宏执行中')
  }

  if (getPendingDelayedAutoActionCount() > 0) {
    reasons.push('延迟自动操作待执行')
  }

  const webFetcher = useWebFetcher()
  if (webFetcher.queueSize > 0) {
    reasons.push('弹幕事件上传中')
  }

  const musicRequest = useMusicRequestProvider()
  if (musicRequest.isPlaying) {
    reasons.push('点歌机播放中')
  }

  const speech = useSpeechService()
  if (speech.speechState.isSpeaking || speech.speechState.isApiAudioLoading || speech.speakQueue.value.length > 0) {
    reasons.push('读弹幕播报中')
  }

  return reasons
}

async function withTimeout(task: Promise<unknown>, ms: number, label: string) {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      task,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, ms)
      }),
    ])
  } catch (err) {
    warn(`[frontend-reload] ${label}失败: ${err}`)
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

async function prepareFrontendReload() {
  await withTimeout(persistedFlush(), PREPARE_RELOAD_TIMEOUT_MS, '存储落盘')
}

async function finalizeFrontendReload() {
  await withTimeout(
    Promise.allSettled([useWebFetcher().Stop(), emit(FRONTEND_OVERLAY_RELOAD_EVENT)]),
    FINALIZE_RELOAD_TIMEOUT_MS,
    '刷新前断连与浮窗同步',
  )
}

function readReloadGuardStorage() {
  if (typeof sessionStorage === 'undefined') {
    return { lastAt: null, lastTarget: null }
  }
  return {
    lastAt: sessionStorage.getItem(FRONTEND_RELOAD_COOLDOWN_KEY),
    lastTarget: sessionStorage.getItem(FRONTEND_RELOAD_TARGET_KEY),
  }
}

export async function startClientIdleReload(options: StartClientIdleReloadOptions = {}): Promise<void> {
  if (!isTauri() || isDev) return
  if (activeController) return

  const gen = ++startGeneration
  if ((await getTauriWindowLabel()) !== 'main') return
  if (gen !== startGeneration || activeController) return

  lastUserActivityAt = Date.now()

  const initialEntryScriptSrc = getCurrentEntryScriptSrc()
  const appWindow = getCurrentWindow()

  const controller = createClientIdleReloadController({
    getPendingUpdate: () => pendingFrontendUpdate.value,
    markUpdatePending: (version, now) => markFrontendUpdatePending(version, now),
    getActiveTaskReasons: () => collectClientActiveTaskReasons(options),
    isWindowBackgrounded: async () => {
      if (typeof document !== 'undefined' && document.hidden) return true
      const [visible, minimized] = await Promise.all([
        appWindow.isVisible().catch(() => true),
        appWindow.isMinimized().catch(() => false),
      ])
      return !visible || minimized
    },
    isEditingInput: isEditableElementFocused,
    getLastUserActivityAt: () => lastUserActivityAt,
    checkRemoteAsset: () => checkRemoteEntryScript(initialEntryScriptSrc),
    canReload: (now, targetSrc) => {
      const { lastAt, lastTarget } = readReloadGuardStorage()
      return canPerformFrontendReload(now, lastAt, targetSrc, lastTarget)
    },
    markReloaded: (now, targetSrc) => recordFrontendReload(undefined, now, targetSrc),
    prepareReload: prepareFrontendReload,
    finalizeBeforeReload: finalizeFrontendReload,
    reload: () => window.location.reload(),
    onBlockersChange: (reasons) => {
      pendingReloadBlockersState.value = reasons
    },
    onLog: (message) => {
      void info(message)
    },
  })

  activeController = controller
  activityCleanup = attachUserActivityListeners(() => {
    controller.notifyActivity()
  })

  // 接管 Tauri 主窗口的旧分包加载失败刷新：有任务时转入空闲刷新队列，空闲时走落盘后复查的受保护刷新
  setStaleChunkReloadGuard(() => {
    const reasons = collectClientActiveTaskReasons(options)
    if (reasons.length > 0 || isEditableElementFocused()) {
      markFrontendUpdatePending('stale-chunk')
      toast.info('页面资源已更新，空闲后将自动刷新', {
        id: STALE_CHUNK_TOAST_ID,
        description: reasons.length > 0 ? `当前：${reasons.join('、')}` : '当前正在输入内容',
        duration: 8000,
        action: {
          label: '立即刷新',
          onClick: () => void triggerImmediateFrontendReload(),
        },
      })
      return false
    }
    void controller.reloadIfIdle().then((reloaded) => {
      if (!reloaded) {
        markFrontendUpdatePending('stale-chunk')
      }
    })
    return false
  })

  activeTasksWatchStop = watch(
    () => collectClientActiveTaskReasons(options).length,
    (count) => {
      if (count > 0) {
        controller.notifyBusy()
      }
    },
    { flush: 'sync' },
  )

  pendingWatchStop = watch(
    () => pendingFrontendUpdate.value?.version ?? null,
    (version) => {
      if (version) {
        void controller.evaluate()
      } else {
        controller.resetIdleState()
      }
    },
    { immediate: true },
  )

  pollTimer = setInterval(() => {
    void (async () => {
      if (pendingFrontendUpdate.value) {
        await controller.evaluate()
      } else {
        await controller.probeHtmlAsset()
      }
    })().catch((err) => {
      warn(`[frontend-reload] 空闲检测异常: ${err}`)
    })
  }, CLIENT_IDLE_POLL_MS)

  void info(`[frontend-reload] 客户端空闲自动刷新监控已启动 (entry=${initialEntryScriptSrc ?? 'unknown'})`)
}

export function stopClientIdleReload() {
  startGeneration++
  setStaleChunkReloadGuard(null)
  if (pollTimer !== null) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  pendingWatchStop?.()
  pendingWatchStop = null
  activeTasksWatchStop?.()
  activeTasksWatchStop = null
  activityCleanup?.()
  activityCleanup = null
  activeController?.dispose()
  activeController = null
  pendingReloadBlockersState.value = []
}

export async function triggerImmediateFrontendReload(): Promise<void> {
  if (activeController) {
    await activeController.reloadNow()
    return
  }
  await prepareFrontendReload()
  recordFrontendReload()
  await finalizeFrontendReload()
  window.location.reload()
}

import.meta.hot?.dispose(stopClientIdleReload)
