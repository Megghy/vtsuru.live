import type { RemoteEntryAssetCheckResult } from '@/shared/services/frontendUpdate'

export const CLIENT_IDLE_POLL_MS = 15_000
export const CLIENT_IDLE_STABLE_MS = 10_000
export const CLIENT_USER_INACTIVE_MS = 60_000
export const CLIENT_HTML_PROBE_INTERVAL_MS = 5 * 60 * 1000

export interface ClientIdleReloadDeps {
  getPendingUpdate: () => { version: string; detectedAt: number } | null
  markUpdatePending: (version: string, now?: number) => void
  getActiveTaskReasons: () => string[]
  isWindowBackgrounded: () => Promise<boolean>
  isEditingInput: () => boolean
  getLastUserActivityAt: () => number
  checkRemoteAsset: () => Promise<RemoteEntryAssetCheckResult>
  canReload: (now: number, targetSrc?: string | null) => boolean
  markReloaded: (now: number, targetSrc?: string | null) => void
  /** 非破坏性落盘（如持久化存储 flush），中止刷新时不会影响正在运行的功能 */
  prepareReload: () => Promise<void>
  /** 真正提交刷新前的收尾（如断开 WebFetcher、通知浮窗同步刷新） */
  finalizeBeforeReload: () => Promise<void>
  reload: () => void
  now?: () => number
  onBlockersChange?: (reasons: string[]) => void
  onLog?: (message: string) => void
  idleStableMs?: number
  userInactiveMs?: number
  htmlProbeIntervalMs?: number
}

export interface ClientIdleReloadController {
  evaluate: () => Promise<boolean>
  probeHtmlAsset: () => Promise<boolean>
  reloadIfIdle: (reason?: string) => Promise<boolean>
  reloadNow: (targetSrc?: string | null) => Promise<void>
  notifyActivity: () => void
  notifyBusy: () => void
  resetIdleState: () => void
  dispose: () => void
}

export function createClientIdleReloadController(deps: ClientIdleReloadDeps): ClientIdleReloadController {
  const nowFn = deps.now ?? (() => Date.now())
  const idleStableMs = deps.idleStableMs ?? CLIENT_IDLE_STABLE_MS
  const userInactiveMs = deps.userInactiveMs ?? CLIENT_USER_INACTIVE_MS
  const htmlProbeIntervalMs = deps.htmlProbeIntervalMs ?? CLIENT_HTML_PROBE_INTERVAL_MS

  let idleSince: number | null = null
  let activityEpoch = 0
  let isEvaluating = false
  let isProbing = false
  let isReloading = false
  let disposed = false
  let lastHtmlProbeAt = 0

  function setBlockers(reasons: string[]) {
    if (disposed) return
    deps.onBlockersChange?.(reasons)
  }

  function resetIdleState() {
    idleSince = null
    setBlockers([])
  }

  function notifyActivity() {
    idleSince = null
    activityEpoch++
  }

  function notifyBusy() {
    idleSince = null
    activityEpoch++
  }

  function dispose() {
    disposed = true
    idleSince = null
    activityEpoch++
  }

  async function evaluateCurrentBlockers(): Promise<string[]> {
    const taskBlockers = deps.getActiveTaskReasons()
    if (taskBlockers.length > 0) return taskBlockers

    const backgrounded = await deps.isWindowBackgrounded()

    // 异步窗口状态查询返回后再同步复核任务列表，避免窗口查询期间新任务启动
    const postWindowTasks = deps.getActiveTaskReasons()
    if (postWindowTasks.length > 0) return postWindowTasks

    if (!backgrounded) {
      if (deps.isEditingInput()) return ['正在输入内容']
      if (nowFn() - deps.getLastUserActivityAt() < userInactiveMs) return ['界面近期有交互']
    }

    return []
  }

  async function commitReload(reason: string, targetSrc?: string | null) {
    if (isReloading || disposed) return
    isReloading = true
    try {
      deps.markReloaded(nowFn(), targetSrc)
      deps.onLog?.(reason)
      // 一旦进入 finalizeBeforeReload（已触发断连/浮窗通知），即进入不可回退的提交阶段，必须完成 reload
      await deps.finalizeBeforeReload()
      deps.reload()
    } catch (err) {
      isReloading = false
      throw err
    }
  }

  async function probeHtmlAsset(): Promise<boolean> {
    if (disposed || isProbing || isReloading || deps.getPendingUpdate()) return false
    const now = nowFn()
    if (lastHtmlProbeAt > 0 && now - lastHtmlProbeAt < htmlProbeIntervalMs) return false
    isProbing = true
    lastHtmlProbeAt = now
    try {
      const result = await deps.checkRemoteAsset()
      if (disposed || isReloading || deps.getPendingUpdate()) return false
      if (result.status === 'changed' && deps.canReload(nowFn(), result.remoteSrc)) {
        deps.markUpdatePending(`asset:${result.remoteSrc}`, nowFn())
        deps.onLog?.('[frontend-reload] 检测到远端入口脚本已更新，等待客户端空闲后自动刷新')
        return true
      }
      return false
    } finally {
      isProbing = false
    }
  }

  async function evaluate(): Promise<boolean> {
    if (disposed || isEvaluating || isReloading) return false
    const pending = deps.getPendingUpdate()
    if (!pending) {
      resetIdleState()
      return false
    }

    isEvaluating = true
    try {
      const epochBeforeCheck = activityEpoch
      const initialBlockers = await evaluateCurrentBlockers()
      if (disposed) return false
      if (initialBlockers.length > 0 || activityEpoch !== epochBeforeCheck) {
        idleSince = null
        setBlockers(initialBlockers)
        return false
      }

      setBlockers([])

      const now = nowFn()
      if (!deps.canReload(now)) {
        idleSince = null
        return false
      }

      if (idleSince === null) {
        idleSince = now
        if (idleStableMs > 0) {
          return false
        }
      }

      if (now - idleSince < idleStableMs) {
        return false
      }

      const epochBeforeFetch = activityEpoch
      const assetCheck = await deps.checkRemoteAsset()
      if (disposed) return false
      if (activityEpoch !== epochBeforeFetch) {
        idleSince = null
        return false
      }
      if (assetCheck.status === 'unavailable' || (assetCheck.status === 'unchanged' && pending.version !== 'stale-chunk')) {
        // CDN 尚未同步或服务端暂时不可达，绝不贸然刷新导致白屏/刷回旧包；已明确发生旧分包缺失时只要站点可达即可恢复
        idleSince = null
        return false
      }

      const targetSrc = assetCheck.status === 'changed' ? assetCheck.remoteSrc : undefined
      if (!deps.canReload(nowFn(), targetSrc)) {
        idleSince = null
        return false
      }

      const postFetchBlockers = await evaluateCurrentBlockers()
      if (disposed) return false
      if (postFetchBlockers.length > 0 || activityEpoch !== epochBeforeFetch) {
        idleSince = null
        setBlockers(postFetchBlockers)
        return false
      }

      // 先执行非破坏性存储落盘，落盘后最后复核一次空闲状态与 epoch 再提交刷新
      const epochBeforePrepare = activityEpoch
      await deps.prepareReload()
      if (disposed) return false

      const preCommitBlockers = await evaluateCurrentBlockers()
      if (disposed) return false
      if (preCommitBlockers.length > 0 || activityEpoch !== epochBeforePrepare) {
        idleSince = null
        setBlockers(preCommitBlockers)
        return false
      }

      await commitReload(
        `[frontend-reload] 客户端空闲且无运行中任务，自动刷新至新版前端 (${pending.version})`,
        targetSrc,
      )
      return true
    } finally {
      isEvaluating = false
    }
  }

  /** 用于旧分包加载失败后的受保护恢复：落盘前与落盘后均复查活跃任务，有新任务立即中止并转入待刷新队列 */
  async function reloadIfIdle(reason = '[frontend-reload] 旧分包加载失败，客户端空闲执行受保护刷新'): Promise<boolean> {
    if (disposed || isEvaluating || isReloading) return false
    if (!deps.canReload(nowFn())) return false

    isEvaluating = true
    try {
      const startEpoch = activityEpoch
      const initialTasks = deps.getActiveTaskReasons()
      if (initialTasks.length > 0) {
        setBlockers(initialTasks)
        return false
      }
      if (deps.isEditingInput()) {
        setBlockers(['正在输入内容'])
        return false
      }

      await deps.prepareReload()
      if (disposed) return false

      const postPrepareTasks = deps.getActiveTaskReasons()
      if (postPrepareTasks.length > 0 || activityEpoch !== startEpoch) {
        idleSince = null
        setBlockers(postPrepareTasks)
        return false
      }
      if (deps.isEditingInput()) {
        idleSince = null
        setBlockers(['正在输入内容'])
        return false
      }

      await commitReload(reason)
      return true
    } finally {
      isEvaluating = false
    }
  }

  async function reloadNow(targetSrc?: string | null): Promise<void> {
    if (isReloading || disposed) return
    await deps.prepareReload()
    if (disposed) return
    await commitReload('[frontend-reload] 用户触发立即刷新前端', targetSrc)
  }

  return {
    evaluate,
    probeHtmlAsset,
    reloadIfIdle,
    reloadNow,
    notifyActivity,
    notifyBusy,
    resetIdleState,
    dispose,
  }
}
