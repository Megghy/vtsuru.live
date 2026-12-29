// 统一单步动作执行器、预览渲染器、限流器与自动还原调度

import { ref } from 'vue'
import { toast } from 'vue-sonner'

import { getClientErrorMessage } from '@/apps/client/utils/clientError'

import { sendCustomClientNotification } from '@/apps/client/data/notification'
import { useVtsStore } from '@/apps/client/store/useVtsStore'
import { canUseVts, isTauri } from '@/shared/config'

import { useBiliCookie } from '../useBiliCookie'
import { evaluateTemplateExpressions } from './expressionEvaluator'
import { getActionMeta } from './registry'
import type {
  ActionStep,
  AutoActionRateLimitConfig,
  AutoActionRule,
  ExecutionContext,
  RuntimeState,
} from './types'
import { ActionType, OBS_ACTION_TYPES, VTS_ACTION_TYPES } from './types'
import { getRandomTemplate, getSequentialTemplate } from './utils'
import { logCommandHistory, logDanmakuHistory, logPrivateMsgHistory } from './utils/historyLogger'

export type SendActionResult = boolean | { ok: boolean; error?: string }

export interface ExecuteActionHandlers {
  sendLiveDanmaku?: (roomId: number, message: string, accountId?: string) => Promise<SendActionResult>
  sendPrivateMessage?: (userId: number, message: string, accountId?: string) => Promise<SendActionResult>
  resolveRuleById?: (ruleId: string) => AutoActionRule | undefined
}

function normalizeSendResult(result: SendActionResult): { ok: boolean; error?: string } {
  if (typeof result === 'boolean') return { ok: result }
  return result
}

// --- 可配置的全局弹幕速率限制器 ---
const RATE_LIMIT_WINDOW_MS = 60_000
const sendTimestamps: number[] = []
let rateLimitConfig: AutoActionRateLimitConfig = {
  enabled: true,
  maxDanmakuPerMinute: 12,
}

export function setAutoActionRateLimit(cfg: AutoActionRateLimitConfig) {
  rateLimitConfig = {
    enabled: cfg.enabled !== false,
    maxDanmakuPerMinute: Math.max(1, Math.min(120, Math.round(cfg.maxDanmakuPerMinute || 12))),
  }
}

export function getAutoActionRateLimit(): AutoActionRateLimitConfig {
  return { ...rateLimitConfig }
}

export function resetRateLimiterForTest() {
  sendTimestamps.length = 0
}

function canSendWithRateLimit(): boolean {
  if (!rateLimitConfig.enabled) return true
  const now = Date.now()
  while (sendTimestamps.length > 0 && now - sendTimestamps[0] > RATE_LIMIT_WINDOW_MS) {
    sendTimestamps.shift()
  }
  return sendTimestamps.length < rateLimitConfig.maxDanmakuPerMinute
}

const pendingDelayedCount = ref(0)
const activeTimers = new Set<ReturnType<typeof setTimeout>>()
const activeCancelCallbacks = new Set<() => void>()

export function getPendingDelayedAutoActionCount(): number {
  return pendingDelayedCount.value
}

export function clearAllPendingAutoActionTimers() {
  for (const timer of activeTimers) {
    clearTimeout(timer)
  }
  activeTimers.clear()
  // 通知所有等待中的 sleepCancellable 立刻结束，防止 Promise 永久悬挂
  const callbacks = Array.from(activeCancelCallbacks)
  activeCancelCallbacks.clear()
  for (const cb of callbacks) cb()
  pendingDelayedCount.value = 0
}

export function scheduleDelayedTask(delaySeconds: number, fn: () => unknown) {
  if (!delaySeconds || delaySeconds <= 0) {
    void fn()
    return
  }
  pendingDelayedCount.value++
  const timer = setTimeout(() => {
    activeTimers.delete(timer)
    void Promise.resolve()
      .then(() => fn())
      .catch((err) => console.error('[AutoAction] 延迟任务执行失败:', err))
      .finally(() => {
        pendingDelayedCount.value = Math.max(0, pendingDelayedCount.value - 1)
      })
  }, delaySeconds * 1000)
  activeTimers.add(timer)
}

/** 返回 true 表示正常等待结束，返回 false 表示被全局暂停或卸载提前中止 */
export function sleepCancellable(seconds: number): Promise<boolean> {
  if (!seconds || seconds <= 0) return Promise.resolve(true)
  return new Promise((resolve) => {
    pendingDelayedCount.value++
    let settled = false
    const onCancel = () => {
      if (settled) return
      settled = true
      activeCancelCallbacks.delete(onCancel)
      resolve(false)
    }
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      activeTimers.delete(timer)
      activeCancelCallbacks.delete(onCancel)
      pendingDelayedCount.value = Math.max(0, pendingDelayedCount.value - 1)
      resolve(true)
    }, seconds * 1000)
    activeTimers.add(timer)
    activeCancelCallbacks.add(onCancel)
  })
}

export function renderStepTemplate(
  rawTemplate: string | undefined,
  stepKey: string,
  context: ExecutionContext,
  options?: {
    mode?: 'random' | 'sequential'
    runtimeState?: RuntimeState
    defaultValue?: string
    preserveMultiline?: boolean
  },
): string | null {
  if (!rawTemplate || rawTemplate.trim() === '') {
    return options?.defaultValue ?? null
  }
  try {
    let pickedLine: string
    if (options?.preserveMultiline) {
      pickedLine = rawTemplate
    } else if (options?.mode === 'sequential') {
      const state = options.runtimeState
      const currentIdx = state?.sequentialLineIndex?.[stepKey] ?? 0
      const picked = getSequentialTemplate(rawTemplate, currentIdx)
      if (!picked) return options?.defaultValue ?? null
      if (state) {
        state.sequentialLineIndex ??= {}
        state.sequentialLineIndex[stepKey] = picked.nextIndex
      }
      pickedLine = picked.line
    } else {
      const picked = getRandomTemplate(rawTemplate)
      if (!picked) return options?.defaultValue ?? null
      pickedLine = picked
    }
    return evaluateTemplateExpressions(pickedLine, context)
  } catch (error) {
    console.error(`[AutoAction] 模板渲染失败 (${stepKey}):`, error)
    return options?.defaultValue ?? null
  }
}

/**
 * 预览单个 ActionStep 的渲染文本与前置配置校验（零副作用）
 */
export function previewActionStep(
  rule: AutoActionRule,
  step: ActionStep,
  context: ExecutionContext,
): { ok: boolean; preview: string; reason?: string } {
  const cfg = step.config
  const meta = getActionMeta(step.actionType)

  switch (step.actionType) {
    case ActionType.SEND_DANMAKU: {
      const text = renderStepTemplate(step.template, step.id, context, { mode: 'random' })?.trim()
      if (!text) return { ok: false, preview: '', reason: '弹幕模板为空' }
      return { ok: true, preview: text }
    }
    case ActionType.SEND_PRIVATE_MSG: {
      let templateToUse = step.template
      if (
        rule.triggerType === 'guard' &&
        !context.variables.guard?.hasGiftCode &&
        rule.triggerConfig.giftCodeFallbackTemplate?.trim() &&
        step.template?.includes('guard.giftCode')
      ) {
        templateToUse = rule.triggerConfig.giftCodeFallbackTemplate
      }
      const text = renderStepTemplate(templateToUse, step.id, context, { mode: 'random' })?.trim()
      if (!text) return { ok: false, preview: '', reason: '私信模板为空' }
      return { ok: true, preview: text }
    }
    case ActionType.SEND_NOTIFICATION: {
      const rawTitle = cfg.notificationTitle?.trim()
      const title = rawTitle ? evaluateTemplateExpressions(rawTitle, context).trim() : rule.name || '自动提醒'
      const body = renderStepTemplate(step.template, step.id, context, { defaultValue: '' })?.trim() ?? ''
      if (!title && !body) return { ok: false, preview: '', reason: '通知标题与正文不能同时为空' }
      return { ok: true, preview: `[${title}] ${body}`.trim() }
    }
    case ActionType.OBS_NOTIFY: {
      const body = renderStepTemplate(step.template, step.id, context)?.trim()
      if (!body) return { ok: false, preview: '', reason: 'OBS 浮窗通知内容为空' }
      const rawTitle = cfg.obsNotifyTitle?.trim()
      const title = rawTitle ? evaluateTemplateExpressions(rawTitle, context).trim() : rule.name || '直播提醒'
      return { ok: true, preview: `[OBS 浮窗] ${title}: ${body}` }
    }
    case ActionType.SPEAK_TTS: {
      const text = renderStepTemplate(step.template, step.id, context)?.trim()
      if (!text) return { ok: false, preview: '', reason: 'TTS 播报文本为空' }
      return { ok: true, preview: `朗读：${text}` }
    }
    case ActionType.SEND_WEBHOOK: {
      const rawUrl = cfg.webhookUrl?.trim()
      if (!rawUrl) return { ok: false, preview: '', reason: '尚未配置 Webhook URL' }
      const url = evaluateTemplateExpressions(rawUrl, context).trim()
      return { ok: true, preview: `${cfg.webhookMethod ?? 'POST'} ${url}` }
    }
    case ActionType.PLAY_AUDIO: {
      if (!cfg.audioSource?.trim()) return { ok: false, preview: '', reason: '尚未配置音效文件路径或 URL' }
      return { ok: true, preview: `播放音效：${cfg.audioSource}` }
    }
    case ActionType.PNGTUBER_EXPRESSION: {
      if (!cfg.pngtuberExpressionId?.trim()) return { ok: false, preview: '', reason: '尚未选择 PNGTuber 表情' }
      return {
        ok: true,
        preview: `切换 PNGTuber 表情 ${cfg.pngtuberExpressionId} (${cfg.pngtuberDurationMs ?? 5000}ms)`,
      }
    }
    case ActionType.OBS_WIDGET_ACTION: {
      if (!cfg.obsWidgetActionId?.trim()) return { ok: false, preview: '', reason: '尚未选择 OBS 组件动作' }
      const ch = cfg.obsWidgetChannel?.trim() || 'default'
      return {
        ok: true,
        preview: `OBS 组件动作 ${cfg.obsWidgetActionId} [${ch}]`,
      }
    }
    case ActionType.OBS_SET_TEXT: {
      if (!cfg.obsTextSourceName?.trim()) return { ok: false, preview: '', reason: '尚未配置 OBS 文本源名称' }
      const text = renderStepTemplate(step.template, step.id, context, { preserveMultiline: true, defaultValue: '' }) ?? ''
      return { ok: true, preview: `设置文本源「${cfg.obsTextSourceName}」为：${text}` }
    }
    case ActionType.OBS_SET_MUTE: {
      if (!cfg.obsInputName?.trim()) return { ok: false, preview: '', reason: '尚未配置 OBS 音频源名称' }
      const modeText = cfg.obsMuteMode === 'mute' ? '静音' : cfg.obsMuteMode === 'unmute' ? '取消静音' : '切换静音'
      return { ok: true, preview: `${modeText}「${cfg.obsInputName}」` }
    }
    case ActionType.OBS_SET_VOLUME: {
      if (!cfg.obsInputName?.trim()) return { ok: false, preview: '', reason: '尚未配置 OBS 音频源名称' }
      return { ok: true, preview: `设置「${cfg.obsInputName}」音量为 ${cfg.obsVolumePercent ?? 80}%` }
    }
    case ActionType.BAN_USER: {
      const hours = cfg.banHours ?? 1
      const label = hours === -1 ? '永久' : hours === 0 ? '本场' : `${hours}小时`
      return { ok: true, preview: `禁言触发用户 (${label}${cfg.banSkipGuard !== false ? '，跳过大航海' : ''})` }
    }
    case ActionType.PUBLISH_DYNAMIC: {
      const text = renderStepTemplate(step.template, step.id, context, { preserveMultiline: true })?.trim()
      if (!text) return { ok: false, preview: '', reason: '动态正文模板为空' }
      return { ok: true, preview: `发布动态：${text.slice(0, 60)}${text.length > 60 ? '...' : ''}` }
    }
    case ActionType.DELETE_LIVE_DYNAMIC: {
      return { ok: true, preview: '删除本次开播自动发布的动态' }
    }
    case ActionType.SAVE_STREAM_CLIP: {
      return {
        ok: true,
        preview: `保存直播流高光切片 (${cfg.clipDurationSeconds ?? 30}s${cfg.clipLabel ? ` · ${cfg.clipLabel}` : ''})`,
      }
    }
    case ActionType.CALL_RULE: {
      if (!cfg.targetRuleId?.trim()) return { ok: false, preview: '', reason: '尚未选择目标规则' }
      return { ok: true, preview: `调用规则 (${cfg.targetRuleId})` }
    }
    default: {
      if (VTS_ACTION_TYPES.has(step.actionType)) {
        const revertSuffix = step.autoRevertSeconds ? `（${step.autoRevertSeconds}s 后自动还原）` : ''
        return { ok: true, preview: `${meta.label}${revertSuffix}` }
      }
      if (OBS_ACTION_TYPES.has(step.actionType)) {
        const revertSuffix = step.autoRevertSeconds ? `（${step.autoRevertSeconds}s 后自动还原）` : ''
        return { ok: true, preview: `${meta.label}${revertSuffix}` }
      }
      return { ok: true, preview: meta.label }
    }
  }
}

async function executeVtsStep(step: ActionStep): Promise<string> {
  if (!canUseVts()) throw new Error('非桌面客户端环境，跳过 VTS 动作')
  const vts = useVtsStore()
  if (!vts.connected) throw new Error('VTS 未连接')

  const cfg = step.config
  const revertSec = step.autoRevertSeconds ?? 0

  switch (step.actionType) {
    case ActionType.VTS_HOTKEY: {
      if (!cfg.vtsHotkeyId) throw new Error('缺少 VTS 热键 ID')
      await vts.triggerHotkey(cfg.vtsHotkeyId)
      return `VTS_HOTKEY ${cfg.vtsHotkeyId}`
    }
    case ActionType.VTS_EXPRESSION: {
      const file = cfg.vtsExpressionFile
      const active = cfg.vtsExpressionActive !== false
      if (!file) throw new Error('缺少 VTS 表情文件')
      await vts.setExpression(file, active)
      if (revertSec > 0) {
        scheduleDelayedTask(revertSec, async () => {
          if (vts.connected) await vts.setExpression(file, !active)
        })
      }
      return `VTS_EXPRESSION ${file} (${active ? 'on' : 'off'})${revertSec > 0 ? ` [${revertSec}s还原]` : ''}`
    }
    case ActionType.VTS_PRESET: {
      if (!cfg.vtsPresetId) throw new Error('缺少 VTS 机位预设')
      await vts.applyPreset(cfg.vtsPresetId)
      return `VTS_PRESET ${cfg.vtsPresetId}`
    }
    case ActionType.VTS_DROP_ITEM: {
      if (!cfg.vtsItemFileName) throw new Error('缺少 VTS 道具文件')
      await vts.dropItem(cfg.vtsItemFileName, {
        x: cfg.vtsItemDropX,
        size: cfg.vtsItemDropSize,
        randomX: Boolean(cfg.vtsItemRandomX),
      })
      return `VTS_DROP_ITEM ${cfg.vtsItemFileName}`
    }
    case ActionType.VTS_PARAM_ADD: {
      if (!cfg.vtsParamId || cfg.vtsParamValue === undefined) {
        throw new Error('缺少 VTS 参数 ID 或数值')
      }
      const mode = cfg.vtsParamMode ?? 'add'
      await vts.injectParameters([{ id: cfg.vtsParamId, value: cfg.vtsParamValue, weight: cfg.vtsParamWeight }], {
        mode,
      })
      return `VTS_PARAM_ADD ${cfg.vtsParamId}=${cfg.vtsParamValue} (${mode})`
    }
    case ActionType.VTS_MACRO: {
      if (!cfg.vtsMacroId) throw new Error('缺少 VTS 宏 ID')
      await vts.runMacro(cfg.vtsMacroId)
      return `VTS_MACRO ${cfg.vtsMacroId}`
    }
    case ActionType.VTS_ACCESSORY: {
      if (!cfg.vtsAccessoryId) throw new Error('缺少 VTS 配饰 ID')
      const visible = cfg.vtsAccessoryVisible !== false
      await vts.toggleAccessory(cfg.vtsAccessoryId, visible)
      if (revertSec > 0) {
        const id = cfg.vtsAccessoryId
        scheduleDelayedTask(revertSec, async () => {
          if (vts.connected) await vts.toggleAccessory(id, !visible)
        })
      }
      return `VTS_ACCESSORY ${cfg.vtsAccessoryId} (${visible ? 'show' : 'hide'})${revertSec > 0 ? ` [${revertSec}s还原]` : ''}`
    }
    case ActionType.VTS_COLOR_TINT: {
      const reset = Boolean(cfg.vtsTintReset)
      const rainbow = Boolean(cfg.vtsTintRainbow)
      const colorHex = cfg.vtsTintColor || '#ffffff'
      await vts.tintModel({ colorHex, rainbow, reset })
      if (!reset && revertSec > 0) {
        scheduleDelayedTask(revertSec, async () => {
          if (vts.connected) await vts.tintModel({ colorHex: '#ffffff', rainbow: false, reset: true })
        })
      }
      return `VTS_COLOR_TINT ${reset ? 'reset' : rainbow ? 'rainbow' : colorHex}${!reset && revertSec > 0 ? ` [${revertSec}s还原]` : ''}`
    }
    case ActionType.VTS_POST_PROCESSING: {
      const enabled = cfg.vtsPostProcessingEnabled !== false
      await vts.updatePostProcessing({
        enabled,
        preset: cfg.vtsPostProcessingPreset,
        fadeTime: cfg.vtsPostProcessingFadeTime,
      })
      if (enabled && revertSec > 0) {
        scheduleDelayedTask(revertSec, async () => {
          if (vts.connected) await vts.updatePostProcessing({ enabled: false, fadeTime: cfg.vtsPostProcessingFadeTime })
        })
      }
      return `VTS_POST_PROCESSING ${enabled ? cfg.vtsPostProcessingPreset || 'on' : 'off'}${enabled && revertSec > 0 ? ` [${revertSec}s还原]` : ''}`
    }
    default:
      throw new Error(`未知 VTS 动作: ${step.actionType}`)
  }
}

async function executeObsStep(step: ActionStep, context: ExecutionContext): Promise<string> {
  const cfg = step.config
  const revertSec = step.autoRevertSeconds ?? 0

  if (step.actionType === ActionType.OBS_SCENE_SWITCH) {
    const projectId = cfg.obsSceneProjectId
    const sceneId = cfg.obsSubSceneId?.trim()
    if (!projectId || !sceneId) throw new Error('缺少 VTsuru 场景项目或子场景')
    const { useObsSceneControl } = await import('@/apps/client/store/useObsSceneControl')
    await useObsSceneControl().switchSubScene(projectId, sceneId, { silent: true })
    return `OBS_SCENE_SWITCH ${projectId}:${sceneId}`
  }

  const { useOBSStore } = await import('@/apps/client/store/useOBSStore')
  const obs = useOBSStore()
  if (!obs.obsConnected) throw new Error('OBS 未连接')

  switch (step.actionType) {
    case ActionType.OBS_SWITCH_SCENE: {
      const sceneName = cfg.obsSceneName?.trim()
      if (!sceneName) throw new Error('缺少 OBS 场景名')
      await obs.switchToScene(sceneName)
      return `OBS_SWITCH_SCENE ${sceneName}`
    }
    case ActionType.OBS_SOURCE_VISIBLE: {
      const sourceName = cfg.obsSourceName?.trim()
      if (!sourceName) throw new Error('缺少 OBS 源名称')
      const visible = cfg.obsSourceVisible !== false
      const sceneName = cfg.obsSceneName?.trim() || undefined
      await obs.setSceneItemEnabledByName(sourceName, visible, sceneName)
      if (revertSec > 0) {
        scheduleDelayedTask(revertSec, async () => {
          if (obs.obsConnected) await obs.setSceneItemEnabledByName(sourceName, !visible, sceneName)
        })
      }
      return `OBS_SOURCE_VISIBLE ${sourceName} (${visible ? 'show' : 'hide'})${revertSec > 0 ? ` [${revertSec}s还原]` : ''}`
    }
    case ActionType.OBS_FILTER_ENABLED: {
      const sourceName = cfg.obsSourceName?.trim()
      const filterName = cfg.obsFilterName?.trim()
      if (!sourceName || !filterName) throw new Error('缺少 OBS 源名称或滤镜名称')
      const enabled = cfg.obsFilterEnabled !== false
      await obs.setSourceFilterEnabled(sourceName, filterName, enabled)
      if (revertSec > 0) {
        scheduleDelayedTask(revertSec, async () => {
          if (obs.obsConnected) await obs.setSourceFilterEnabled(sourceName, filterName, !enabled)
        })
      }
      return `OBS_FILTER_ENABLED ${sourceName}/${filterName} (${enabled ? 'on' : 'off'})${revertSec > 0 ? ` [${revertSec}s还原]` : ''}`
    }
    case ActionType.OBS_SET_MUTE: {
      const inputName = cfg.obsInputName?.trim()
      if (!inputName) throw new Error('缺少 OBS 音频源名称')
      const mode = cfg.obsMuteMode ?? 'toggle'
      let nextMuted: boolean
      if (mode === 'toggle') {
        nextMuted = await obs.toggleInputMute(inputName)
      } else {
        nextMuted = mode === 'mute'
        await obs.setInputMute(inputName, nextMuted)
      }
      if (revertSec > 0) {
        scheduleDelayedTask(revertSec, async () => {
          if (obs.obsConnected) await obs.setInputMute(inputName, !nextMuted)
        })
      }
      return `OBS_SET_MUTE ${inputName} (${nextMuted ? 'muted' : 'unmuted'})${revertSec > 0 ? ` [${revertSec}s还原]` : ''}`
    }
    case ActionType.OBS_SET_VOLUME: {
      const inputName = cfg.obsInputName?.trim()
      if (!inputName) throw new Error('缺少 OBS 音频源名称')
      const percent = Math.max(0, Math.min(100, Number(cfg.obsVolumePercent ?? 80)))
      await obs.setInputVolume(inputName, percent / 100)
      return `OBS_SET_VOLUME ${inputName} ${percent}%`
    }
    case ActionType.OBS_SET_TEXT: {
      const sourceName = cfg.obsTextSourceName?.trim()
      if (!sourceName) throw new Error('缺少 OBS 文本源名称')
      const text = renderStepTemplate(step.template, step.id, context, { preserveMultiline: true, defaultValue: '' }) ?? ''
      await obs.setTextSourceText(sourceName, text)
      return `OBS_SET_TEXT ${sourceName}: ${text}`
    }
    case ActionType.OBS_SAVE_REPLAY: {
      const res = await obs.saveReplayBuffer()
      if (!res.ok) throw new Error(res.message)
      return `OBS_SAVE_REPLAY ${res.savedPath || 'ok'}`
    }
    default:
      throw new Error(`未知 OBS 动作: ${step.actionType}`)
  }
}

export async function executeActionStep(params: {
  rule: AutoActionRule
  step: ActionStep
  context: ExecutionContext
  roomId: number
  runtimeState: RuntimeState
  handlers: ExecuteActionHandlers
  isTest?: boolean
  onGuardPrivateMsgSent?: (rule: AutoActionRule, context: ExecutionContext) => void
}): Promise<{ ok: boolean; summary: string; error?: string }> {
  const { rule, step, context, roomId, runtimeState, handlers, isTest, onGuardPrivateMsgSent } = params
  const cfg = step.config
  const accountOverride = step.accountId && step.accountId !== 'global' ? step.accountId : undefined
  const templateMode = cfg.templateMode ?? (rule.triggerConfig.schedulingMode === 'sequential' ? 'sequential' : 'random')

  const checkBiliCredential = (): string | null => {
    if (accountOverride) return null
    const biliCookie = useBiliCookie()
    return biliCookie.danmakuCredentialIssue !== undefined
      ? biliCookie.danmakuCredentialIssue
      : biliCookie.isCookieValid
        ? null
        : 'Cookie 未就绪或无效'
  }

  try {
    switch (step.actionType) {
      case ActionType.SEND_DANMAKU: {
        const message = renderStepTemplate(step.template, `${rule.id}:${step.id}`, context, {
          mode: templateMode,
          runtimeState,
        })?.trim()
        if (!message) {
          return { ok: false, summary: '', error: '弹幕模板为空' }
        }
        const credErr = checkBiliCredential()
        if (credErr) {
          void logDanmakuHistory(rule.id, rule.name || '未命名规则', message, roomId, false, credErr, rule.triggerType)
          return { ok: false, summary: message, error: credErr }
        }
        if (!handlers.sendLiveDanmaku) {
          const err = '未提供弹幕发送处理器'
          void logDanmakuHistory(rule.id, rule.name || '未命名规则', message, roomId, false, err, rule.triggerType)
          return { ok: false, summary: message, error: err }
        }
        if (!canSendWithRateLimit()) {
          const err = `已达每分钟 ${rateLimitConfig.maxDanmakuPerMinute} 条弹幕限流上限`
          void logDanmakuHistory(rule.id, rule.name || '未命名规则', message, roomId, false, err, rule.triggerType)
          return { ok: false, summary: message, error: err }
        }
        sendTimestamps.push(Date.now())
        const res = normalizeSendResult(await handlers.sendLiveDanmaku(roomId, message, accountOverride))
        void logDanmakuHistory(
          rule.id,
          rule.name || '未命名规则',
          message,
          roomId,
          res.ok,
          res.ok ? undefined : res.error || '发送失败',
          rule.triggerType,
        )
        if (!res.ok) {
          const safeErr = res.error ? getClientErrorMessage(res.error, '发送失败', 'bili') : ''
          toast.error('自动弹幕发送失败', { description: safeErr ? `${safeErr}｜${message}` : message, duration: 5000 })
        }
        return { ok: res.ok, summary: message, error: res.ok ? undefined : res.error || '发送失败' }
      }

      case ActionType.SEND_PRIVATE_MSG: {
        let rawTemplate = step.template
        if (
          rule.triggerType === 'guard' &&
          !context.variables.guard?.hasGiftCode &&
          rule.triggerConfig.giftCodeFallbackTemplate?.trim() &&
          step.template?.includes('guard.giftCode')
        ) {
          rawTemplate = rule.triggerConfig.giftCodeFallbackTemplate
        }
        const message = renderStepTemplate(rawTemplate, `${rule.id}:${step.id}`, context, {
          mode: templateMode,
          runtimeState,
        })?.trim()
        const targetUid = context.event?.uid ?? 0
        if (!message) return { ok: false, summary: '', error: '私信模板为空' }
        const credErr = checkBiliCredential()
        if (credErr) {
          void logPrivateMsgHistory(rule.id, rule.name || '未命名规则', message, targetUid, false, credErr, rule.triggerType)
          return { ok: false, summary: message, error: credErr }
        }
        if (!handlers.sendPrivateMessage || !targetUid) {
          const err = '未提供私信发送处理器或缺少目标 UID'
          void logPrivateMsgHistory(rule.id, rule.name || '未命名规则', message, targetUid, false, err, rule.triggerType)
          return { ok: false, summary: message, error: err }
        }
        const res = normalizeSendResult(await handlers.sendPrivateMessage(targetUid, message, accountOverride))
        void logPrivateMsgHistory(
          rule.id,
          rule.name || '未命名规则',
          message,
          targetUid,
          res.ok,
          res.ok ? undefined : res.error || '发送失败',
          rule.triggerType,
        )
        if (res.ok && !isTest) {
          onGuardPrivateMsgSent?.(rule, context)
        } else if (!res.ok) {
          const safeErr = res.error ? getClientErrorMessage(res.error, '发送失败', 'bili') : ''
          toast.error('自动私信发送失败', { description: safeErr ? `${safeErr}｜${message}` : message, duration: 5000 })
        }
        return { ok: res.ok, summary: message, error: res.ok ? undefined : res.error || '发送失败' }
      }

      case ActionType.PLAY_AUDIO: {
        const { executePlayAudioConfig } = await import('./modules/audioPlayer')
        const source = await executePlayAudioConfig(cfg)
        const summary = `播放音效：${source}`
        void logCommandHistory(rule.id, rule.name || '播放音效', summary, true, undefined, step.actionType, rule.triggerType)
        return { ok: true, summary }
      }

      case ActionType.PNGTUBER_EXPRESSION: {
        const { executePngtuberConfig } = await import('./modules/pngtuber')
        await executePngtuberConfig(cfg)
        const summary = `PNGTuber ${cfg.pngtuberChannel || 'default'} / ${cfg.pngtuberExpressionId || ''} (${cfg.pngtuberDurationMs ?? 5000}ms)`
        void logCommandHistory(rule.id, rule.name || 'PNGTuber 表情', summary, true, undefined, step.actionType, rule.triggerType)
        return { ok: true, summary }
      }

      case ActionType.OBS_WIDGET_ACTION: {
        const { executeObsWidgetAutoAction } = await import('./modules/obsWidget')
        const res = await executeObsWidgetAutoAction(cfg, (raw) => evaluateTemplateExpressions(raw, context))
        const summary = res.summary
        void logCommandHistory(rule.id, rule.name || 'OBS 组件动作', summary, true, undefined, step.actionType, rule.triggerType)
        return { ok: true, summary }
      }

      case ActionType.SEND_NOTIFICATION: {
        const rawTitle = cfg.notificationTitle?.trim()
        const title = rawTitle ? evaluateTemplateExpressions(rawTitle, context).trim() : rule.name || '自动提醒'
        const body =
          renderStepTemplate(step.template, `${rule.id}:${step.id}`, context, {
            mode: templateMode,
            runtimeState,
            defaultValue: '',
          })?.trim() ?? ''
        if (!title && !body) throw new Error('通知标题与正文不能同时为空')
        await sendCustomClientNotification({
          title,
          body,
          showDesktop: cfg.notificationShowDesktop ?? true,
          showToast: cfg.notificationShowToast ?? true,
          toastLevel: cfg.notificationToastLevel ?? 'info',
          playSound: cfg.notificationPlaySound ?? true,
          soundPreset: cfg.notificationSoundPreset ?? 'chime',
          bypassGlobalSwitch: cfg.notificationBypassGlobalSwitch,
          extra: { type: 'auto-action', actionId: rule.id },
        })
        const summary = `[${title}] ${body}`.trim()
        void logCommandHistory(rule.id, rule.name || '发送通知', summary, true, undefined, step.actionType, rule.triggerType)
        return { ok: true, summary }
      }

      case ActionType.OBS_NOTIFY: {
        const message = renderStepTemplate(step.template, `${rule.id}:${step.id}`, context, {
          mode: templateMode,
          runtimeState,
        })?.trim()
        if (!message) throw new Error('OBS 浮窗通知内容不能为空')
        const rawTitle = cfg.obsNotifyTitle?.trim()
        const title = rawTitle ? evaluateTemplateExpressions(rawTitle, context).trim() : rule.name || '直播提醒'
        const userName = typeof context.variables?.user?.name === 'string' ? context.variables.user.name : null
        const { useOBSNotification } = await import('@/domains/danmaku/useOBSNotification')
        await useOBSNotification().publish({
          Type: cfg.obsNotifyType ?? 'success',
          Title: title,
          Message: message,
          Source: cfg.obsNotifySource?.trim() || 'auto-action',
          UserName: userName,
        })
        const summary = `[OBS ${cfg.obsNotifyType ?? 'success'}] ${title}: ${message}`
        void logCommandHistory(rule.id, rule.name || 'OBS 浮窗通知', summary, true, undefined, step.actionType, rule.triggerType)
        return { ok: true, summary }
      }

      case ActionType.SPEAK_TTS: {
        const text = renderStepTemplate(step.template, `${rule.id}:${step.id}`, context, {
          mode: templateMode,
          runtimeState,
        })?.trim()
        if (!text) throw new Error('语音播报内容不能为空')
        const { useSpeechService } = await import('@/domains/danmaku/useSpeechService')
        await useSpeechService().speakText(text)
        const summary = `TTS: ${text}`
        void logCommandHistory(rule.id, rule.name || 'TTS 语音播报', summary, true, undefined, step.actionType, rule.triggerType)
        return { ok: true, summary }
      }

      case ActionType.SEND_WEBHOOK: {
        const rawUrl = cfg.webhookUrl?.trim()
        if (!rawUrl) throw new Error('Webhook URL 不能为空')
        const targetUrl = evaluateTemplateExpressions(rawUrl, context).trim()
        let parsedUrl: URL
        try {
          parsedUrl = new URL(targetUrl)
        } catch {
          throw new Error(`无效的 Webhook URL: ${targetUrl}`)
        }
        if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
          throw new Error('Webhook 仅支持 http/https 协议')
        }
        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        if (cfg.webhookHeadersJson?.trim()) {
          const customHeaders = JSON.parse(cfg.webhookHeadersJson)
          if (!customHeaders || typeof customHeaders !== 'object' || Array.isArray(customHeaders)) {
            throw new Error('Webhook 自定义请求头必须为键值对象')
          }
          for (const [k, v] of Object.entries(customHeaders)) {
            if (v !== undefined && v !== null) headers[k] = String(v)
          }
        }
        const body = cfg.webhookBodyTemplate?.trim()
          ? evaluateTemplateExpressions(cfg.webhookBodyTemplate, context)
          : JSON.stringify({
              source: 'vtsuru-auto-action',
              ruleId: rule.id,
              ruleName: rule.name,
              triggerType: rule.triggerType,
              roomId: context.roomId ?? null,
              timestamp: context.timestamp,
              message: renderStepTemplate(step.template, `${rule.id}:${step.id}`, context, { defaultValue: '' }) ?? '',
              user: context.variables?.user ?? null,
              live: context.variables?.live ?? null,
              system: context.variables?.system ?? null,
            })
        const method = cfg.webhookMethod ?? 'POST'
        const fetchFn = isTauri() ? (await import('@tauri-apps/plugin-http')).fetch : globalThis.fetch
        const resp = await fetchFn(parsedUrl.toString(), {
          method,
          headers,
          body,
          signal: AbortSignal.timeout(10_000),
        })
        if (!resp.ok) {
          const snippet = await resp.text().catch(() => '')
          throw new Error(`Webhook HTTP ${resp.status}${snippet ? `: ${snippet.slice(0, 120)}` : ''}`)
        }
        const summary = `${method} ${parsedUrl.origin}${parsedUrl.pathname} -> ${resp.status}`
        void logCommandHistory(rule.id, rule.name || 'Webhook 请求', summary, true, undefined, step.actionType, rule.triggerType)
        return { ok: true, summary }
      }

      case ActionType.BAN_USER: {
        const ev = context.event
        if (!ev || !ev.uid || ev.uid <= 0) {
          throw new Error('触发事件缺少有效 UID，无法执行禁言')
        }
        if (cfg.banSkipGuard !== false && (ev.guard_level ?? 0) > 0) {
          const summary = `已跳过大航海用户 ${ev.uname} (${ev.uid})`
          void logCommandHistory(rule.id, rule.name || '直播间禁言', summary, true, undefined, step.actionType, rule.triggerType)
          return { ok: true, summary }
        }
        const { banLiveRoomUser } = await import('@/apps/client/api/room-control')
        const hours = cfg.banHours ?? 1
        await banLiveRoomUser(roomId, ev.uid, hours, ev.msg || '')
        const label = hours === -1 ? '永久' : hours === 0 ? '本场' : `${hours}小时`
        const summary = `已禁言 ${ev.uname || ev.uid} (${label})`
        void logCommandHistory(rule.id, rule.name || '直播间禁言', summary, true, undefined, step.actionType, rule.triggerType)
        return { ok: true, summary }
      }

      case ActionType.PUBLISH_DYNAMIC: {
        const text = renderStepTemplate(step.template, `${rule.id}:${step.id}`, context, { preserveMultiline: true })?.trim()
        if (!text) throw new Error('动态正文不能为空')
        const { useBiliDynamicAutomation } = await import('@/apps/client/store/useBiliDynamicAutomation')
        const dynStore = useBiliDynamicAutomation()
        const dynId = await dynStore.publishLiveDynamic(text, {
          pin: cfg.dynamicPinOnPublish,
          recordAsLivePost: cfg.dynamicRecordAsLivePost !== false,
          roomId,
        })
        const summary = `已发布动态 ${dynId}`
        void logCommandHistory(rule.id, rule.name || '发布动态', summary, true, undefined, step.actionType, rule.triggerType)
        return { ok: true, summary }
      }

      case ActionType.DELETE_LIVE_DYNAMIC: {
        const { useBiliDynamicAutomation } = await import('@/apps/client/store/useBiliDynamicAutomation')
        const dynStore = useBiliDynamicAutomation()
        const res = await dynStore.cleanupLastLiveDynamic()
        const summary = res.deleted ? `已删除开播动态 ${res.dynId}` : '无待清理开播动态'
        void logCommandHistory(rule.id, rule.name || '删除开播动态', summary, true, undefined, step.actionType, rule.triggerType)
        return { ok: true, summary }
      }

      case ActionType.SAVE_STREAM_CLIP: {
        const { useStreamClipRecorder } = await import('@/apps/client/store/useStreamClipRecorder')
        const recorder = useStreamClipRecorder()
        const label = cfg.clipLabel?.trim() || rule.name || '自动高光切片'
        const clip = await recorder.saveClip(label, cfg.clipDurationSeconds)
        const summary = `已保存切片 ${clip.filePath}`
        void logCommandHistory(rule.id, rule.name || '保存高光切片', summary, true, undefined, step.actionType, rule.triggerType)
        return { ok: true, summary }
      }

      default: {
        if (VTS_ACTION_TYPES.has(step.actionType)) {
          const summary = await executeVtsStep(step)
          void logCommandHistory(rule.id, rule.name || step.actionType, summary, true, undefined, step.actionType, rule.triggerType)
          return { ok: true, summary }
        }
        if (OBS_ACTION_TYPES.has(step.actionType)) {
          const summary = await executeObsStep(step, context)
          void logCommandHistory(rule.id, rule.name || step.actionType, summary, true, undefined, step.actionType, rule.triggerType)
          return { ok: true, summary }
        }
        throw new Error(`未支持的动作类型: ${step.actionType}`)
      }
    }
  } catch (cause) {
    const domain = VTS_ACTION_TYPES.has(step.actionType)
      ? 'vts'
      : OBS_ACTION_TYPES.has(step.actionType)
        ? 'obs'
        : 'generic'
    const errMsg = getClientErrorMessage(cause, '执行动作失败', domain)
    console.error(`[AutoAction] 动作 ${step.actionType} 执行失败:`, cause)
    void logCommandHistory(rule.id, rule.name || getActionMeta(step.actionType).label, getActionMeta(step.actionType).label, false, errMsg, step.actionType, rule.triggerType)
    if (isTest) toast.error(errMsg)
    return { ok: false, summary: getActionMeta(step.actionType).label, error: errMsg }
  }
}
