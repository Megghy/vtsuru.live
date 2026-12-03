import { getDefaultRealtimeBus } from '@vtsuru/api'

import { biliAccountStore } from '../stores/biliAccountStore'
import { desktopAuthStore } from '../stores/desktopAuthStore'
import { obsStore } from '../stores/obsStore'
import { pngtuberStore } from '../stores/pngtuberStore'
import { speechStore } from '../stores/speechStore'
import { streamClipStore } from '../stores/streamClipStore'
import { vtsStore } from '../stores/vtsStore'
import { dispatchDesktopNotification } from '../tauri/notifications'
import { renderTemplate, type ExecutionContext } from './expressionEvaluator'
import { deleteLiveDynamic, publishLiveDynamic } from './liveDynamicActions'
import { ActionType, type ActionConfig } from './types'

const RATE_LIMIT_WINDOW_MS = 60_000
const RATE_LIMIT_MAX_SENDS = 12
const danmakuSendTimestamps: number[] = []

interface ActionInput {
  cfg: ActionConfig
  ctx: ExecutionContext
  rendered: string
  roomId: number
  uid: number
  uname: string
  workflowName: string
}

type ActionHandler = (input: ActionInput) => Promise<void | string>

function requireSuccess({ ok, message }: { ok: boolean; message?: string }) {
  if (!ok) throw new Error(message || '自动化动作执行失败')
}

const handlers: Record<Exclude<ActionType, ActionType.EXECUTE_COMMAND>, ActionHandler> = {
  [ActionType.SEND_DANMAKU]: async ({ rendered, roomId }) => {
    if (!rendered.trim()) throw new Error('弹幕内容不能为空')
    const now = Date.now()
    while (danmakuSendTimestamps[0] && now - danmakuSendTimestamps[0] > RATE_LIMIT_WINDOW_MS) {
      danmakuSendTimestamps.shift()
    }
    if (danmakuSendTimestamps.length >= RATE_LIMIT_MAX_SENDS) {
      throw new Error('触发 60 秒 12 条弹幕发送速率保护阈值')
    }
    danmakuSendTimestamps.push(now)
    await biliAccountStore.getState().sendLiveDanmaku(roomId, rendered)
  },
  [ActionType.SEND_PRIVATE_MSG]: async ({ rendered, uid }) => {
    if (!uid) throw new Error('事件中缺少接收方 UID')
    if (!rendered.trim()) throw new Error('私信内容不能为空')
    await biliAccountStore.getState().sendPrivateMessage(uid, rendered)
  },
  [ActionType.SEND_NOTIFICATION]: async ({ cfg, ctx, rendered, workflowName }) => {
    const title = cfg.notificationTitle ? await renderTemplate(cfg.notificationTitle, ctx) : ''
    await dispatchDesktopNotification({
      title: title.trim() || workflowName,
      body: rendered || workflowName,
      level: cfg.notificationToastLevel ?? 'info',
      showDesktop: cfg.notificationShowDesktop !== false,
      showToast: cfg.notificationShowToast !== false,
      playSound: Boolean(cfg.notificationPlaySound),
      soundPreset: cfg.notificationSoundPreset ?? 'chime',
    })
  },
  [ActionType.OBS_NOTIFY]: async ({ cfg, ctx, rendered, uname, workflowName }) => {
    const ownerId = desktopAuthStore.getState().account?.id
    if (!ownerId) throw new Error('发送 OBS 通知需要登录 VTsuru')
    if (!rendered.trim()) throw new Error('OBS 浮窗通知内容不能为空')
    const title = cfg.obsNotifyTitle?.trim()
      ? (await renderTemplate(cfg.obsNotifyTitle, ctx)).trim()
      : workflowName
    await getDefaultRealtimeBus().publish(`obs:notify:${ownerId}`, 'PublishObsNotification', {
      Type: cfg.obsNotifyType ?? 'success',
      Title: title,
      Message: rendered.trim(),
      Source: cfg.obsNotifySource?.trim() || 'auto-action',
      UserName: uname || null,
      Timestamp: Date.now(),
    })
  },
  [ActionType.SPEAK_TTS]: async ({ rendered }) => {
    speechStore.getState().speakText(rendered)
  },
  [ActionType.SEND_WEBHOOK]: async ({ cfg, ctx, rendered, workflowName }) => {
    if (!cfg.webhookUrl?.trim()) throw new Error('未配置 Webhook URL')
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(cfg.webhookHeadersJson ? JSON.parse(cfg.webhookHeadersJson) : {}),
    }
    const body = cfg.webhookBodyTemplate
      ? await renderTemplate(cfg.webhookBodyTemplate, ctx)
      : JSON.stringify({ workflow: workflowName, message: rendered, event: ctx.event })
    const response = await fetch(cfg.webhookUrl.trim(), {
      method: cfg.webhookMethod ?? 'POST',
      headers,
      body,
    })
    if (!response.ok) throw new Error(`Webhook 请求失败（HTTP ${response.status}）`)
  },
  [ActionType.PLAY_AUDIO]: async ({ cfg }) => {
    if (!cfg.audioSource) throw new Error('未选择音频源')
    const audio = new Audio(cfg.audioSource)
    audio.volume = Math.max(0, Math.min(1, cfg.audioVolume ?? 0.8))
    if (!cfg.audioWaitForEnd) {
      await audio.play()
      return
    }
    const controller = new AbortController()
    try {
      await new Promise<void>((resolve, reject) => {
        const options = { once: true, signal: controller.signal }
        audio.addEventListener('ended', () => resolve(), options)
        audio.addEventListener('error', () => reject(new Error('音频播放中断')), options)
        void audio.play().catch(reject)
      })
    } finally {
      controller.abort()
    }
  },
  [ActionType.PNGTUBER_EXPRESSION]: async ({ cfg }) => {
    if (!cfg.pngtuberExpressionId) throw new Error('请选择 PNGtuber 表情')
    await pngtuberStore
      .getState()
      .switchExpression(cfg.pngtuberExpressionId, cfg.pngtuberDurationMs ?? 5000)
  },
  [ActionType.VTS_HOTKEY]: async ({ cfg }) => {
    if (!cfg.vtsHotkeyId) throw new Error('请选择 VTS 热键')
    requireSuccess(await vtsStore.getState().triggerHotkey(cfg.vtsHotkeyId))
  },
  [ActionType.VTS_EXPRESSION]: async ({ cfg }) => {
    if (!cfg.vtsExpressionFile) throw new Error('请选择 VTS 表情')
    requireSuccess(
      await vtsStore
        .getState()
        .setExpression(cfg.vtsExpressionFile, cfg.vtsExpressionActive !== false),
    )
  },
  [ActionType.VTS_PRESET]: async ({ cfg }) => {
    if (!cfg.vtsPresetId) throw new Error('请选择 VTS 预设')
    requireSuccess(await vtsStore.getState().applyPreset(cfg.vtsPresetId))
  },
  [ActionType.VTS_MACRO]: async ({ cfg }) => {
    if (!cfg.vtsMacroId) throw new Error('请选择 VTS 宏')
    requireSuccess(await vtsStore.getState().runMacro(cfg.vtsMacroId))
  },
  [ActionType.VTS_DROP_ITEM]: async ({ cfg }) => {
    if (!cfg.vtsItemFileName) throw new Error('请选择 VTS 道具')
    requireSuccess(
      await vtsStore.getState().dropItem({
        fileName: cfg.vtsItemFileName,
        x: cfg.vtsItemDropX,
        size: cfg.vtsItemDropSize,
        randomX: cfg.vtsItemRandomX,
      }),
    )
  },
  [ActionType.VTS_PARAM_ADD]: async ({ cfg }) => {
    if (!cfg.vtsParamId) throw new Error('请选择 VTS 参数')
    requireSuccess(
      await vtsStore
        .getState()
        .injectParameters(
          [{ id: cfg.vtsParamId, value: cfg.vtsParamValue ?? 1, weight: cfg.vtsParamWeight ?? 1 }],
          cfg.vtsParamMode ?? 'add',
        ),
    )
  },
  [ActionType.VTS_ACCESSORY]: async ({ cfg }) => {
    const id = cfg.vtsAccessoryId?.trim()
    if (!id) throw new Error('请选择 VTS 配饰')
    await vtsStore.getState().setAccessoryVisible(id, cfg.vtsAccessoryVisible !== false)
    return id
  },
  [ActionType.VTS_POST_PROCESSING]: async ({ cfg }) => {
    await vtsStore
      .getState()
      .setPostProcessing(
        cfg.vtsPostProcessingEnabled !== false,
        cfg.vtsPostProcessingPreset?.trim() || undefined,
        cfg.vtsPostProcessingFadeTime,
      )
    return cfg.vtsPostProcessingEnabled === false
      ? '关闭滤镜'
      : cfg.vtsPostProcessingPreset || '开启滤镜'
  },
  [ActionType.VTS_COLOR_TINT]: async ({ cfg }) => {
    requireSuccess(
      await vtsStore.getState().tintModel({
        colorHex: cfg.vtsTintColor,
        rainbow: cfg.vtsTintRainbow,
        reset: cfg.vtsTintReset,
      }),
    )
  },
  [ActionType.OBS_SWITCH_SCENE]: async ({ cfg }) => {
    if (!cfg.obsSceneName) throw new Error('请输入 OBS 场景名')
    requireSuccess(await obsStore.getState().switchScene(cfg.obsSceneName))
  },
  [ActionType.OBS_SCENE_SWITCH]: async ({ cfg }) => {
    if (!cfg.obsSceneProjectId || !cfg.obsSubSceneId) throw new Error('请选择云端场景')
    await obsStore.getState().switchCloudSubScene(cfg.obsSceneProjectId, cfg.obsSubSceneId)
  },
  [ActionType.OBS_SOURCE_VISIBLE]: async ({ cfg }) => {
    const scene = cfg.obsSceneName?.trim() || obsStore.getState().currentScene
    if (!scene || !cfg.obsSourceName) throw new Error('请指定 OBS 场景与源名称')
    requireSuccess(
      await obsStore
        .getState()
        .setSourceVisible(scene, cfg.obsSourceName, cfg.obsSourceVisible !== false),
    )
  },
  [ActionType.OBS_FILTER_ENABLED]: async ({ cfg }) => {
    const source = cfg.obsSourceName?.trim()
    const filter = cfg.obsFilterName?.trim()
    if (!source || !filter) throw new Error('请输入 OBS 源名称与滤镜名称')
    await obsStore.getState().setSourceFilterEnabled(source, filter, cfg.obsFilterEnabled !== false)
    return `${source} / ${filter}`
  },
  [ActionType.OBS_SAVE_REPLAY]: async () => {
    const result = await obsStore.getState().saveReplayBuffer()
    requireSuccess(result)
    return result.message
  },
  [ActionType.BAN_USER]: async ({ cfg, ctx, roomId, uid }) => {
    if (!uid) throw new Error('缺少目标用户 UID')
    const guard = Number(ctx.event?.guardLevel ?? 0)
    if (cfg.banSkipGuard !== false && guard > 0) {
      throw new Error('命中舰长保护跳过禁言')
    }
    await biliAccountStore.getState().banLiveUser(roomId, uid, cfg.banHours ?? 1)
  },
  [ActionType.PUBLISH_DYNAMIC]: async ({ cfg, rendered }) => {
    return `已发布动态 ${await publishLiveDynamic(rendered, cfg)}`
  },
  [ActionType.DELETE_LIVE_DYNAMIC]: async () => {
    return `已删除开播动态 ${await deleteLiveDynamic()}`
  },
  [ActionType.SAVE_STREAM_CLIP]: async ({ cfg, workflowName }) => {
    await streamClipStore
      .getState()
      .saveStreamClip(cfg.clipLabel || workflowName, cfg.clipDurationSeconds)
  },
}

export function executeConfiguredAction(
  action: Exclude<ActionType, ActionType.EXECUTE_COMMAND>,
  input: ActionInput,
): Promise<void | string> {
  if (!Object.hasOwn(handlers, action)) throw new Error(`不支持的自动化动作：${action}`)
  return handlers[action](input)
}
