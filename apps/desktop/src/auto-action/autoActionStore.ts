import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { toast } from '@vtsuru/ui'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { publishBiliTextDynamic } from '../api/biliLiveApi'
import { biliAccountStore, subscribeCookieInvalid } from '../stores/biliAccountStore'
import { danmakuClientStore } from '../stores/danmakuClientStore'
import { desktopAuthStore } from '../stores/desktopAuthStore'
import { infoStore, subscribeLiveEdgeChange } from '../stores/infoStore'
import { obsStore } from '../stores/obsStore'
import { pngtuberStore, speechStore } from '../stores/speechAndMediaStore'
import { streamClipStore } from '../stores/streamClipStore'
import { vtsStore } from '../stores/vtsStore'
import { dispatchDesktopNotification } from '../tauri/notifications'
import { desktopKvGet, desktopKvSet } from '../tauri/storage'
import {
  buildExecutionContext,
  evaluateExpression,
  renderTemplate,
  type ExecutionContext,
} from './expressionEvaluator'
import { createDefaultAutoActionItem, flowToRule, ruleToFlow } from './flowMapper'
import {
  ActionType,
  TriggerType,
  type ActionHistoryRecord,
  type AutoActionItem,
  type AutoActionWorkflow,
  type CheckInConfig,
  type FlowGraphNode,
  type TriggerConfig,
} from './types'

const WORKFLOWS_KEY = 'autoAction.workflows.v2'
const LEGACY_RULES_KEY = 'autoAction.actions'
const ENABLED_TRIGGERS_KEY = 'autoAction.enabledTriggers'
const GLOBAL_SCHEDULE_KEY = 'autoAction.globalSchedule'
const CHECKIN_KEY = 'autoAction.checkin.config'

const HISTORY_KEYS: Record<'danmaku' | 'privateMsg' | 'command', string> = {
  danmaku: 'autoAction_history_danmaku',
  privateMsg: 'autoAction_history_privateMsg',
  command: 'autoAction_history_command',
}

const RATE_LIMIT_WINDOW_MS = 60_000
const RATE_LIMIT_MAX_SENDS = 12

interface AutoActionState {
  workflows: AutoActionWorkflow[]
  enabledTriggerTypes: Record<string, boolean>
  globalInterval: number
  globalMode: 'random' | 'sequential'
  checkInConfig: CheckInConfig
  history: {
    danmaku: ActionHistoryRecord[]
    privateMsg: ActionHistoryRecord[]
    command: ActionHistoryRecord[]
  }
  loaded: boolean
  init: () => Promise<void>
  saveWorkflow: (workflow: AutoActionWorkflow) => Promise<void>
  createFromRule: (rule: AutoActionItem) => Promise<AutoActionWorkflow>
  deleteWorkflow: (id: string) => Promise<void>
  toggleWorkflowEnabled: (id: string, enabled?: boolean) => Promise<void>
  toggleTriggerCategory: (trigger: TriggerType, enabled: boolean) => Promise<void>
  updateGlobalSchedule: (interval: number, mode: 'random' | 'sequential') => Promise<void>
  updateCheckInConfig: (patch: Partial<CheckInConfig>) => Promise<void>
  exportCategoryJson: (trigger: TriggerType) => string
  importCategoryJson: (jsonText: string, trigger: TriggerType) => Promise<number>
  runTrigger: (
    trigger: TriggerType,
    event?: Record<string, unknown>,
    options?: { dryRun?: boolean; workflowId?: string },
  ) => Promise<
    Array<{ workflowId: string; nodeId: string; rendered: string; ok: boolean; error?: string }>
  >
  clearHistory: (category: 'danmaku' | 'privateMsg' | 'command') => Promise<void>
}

const lastExecAt = new Map<string, number>()
const sentUsersMap = new Map<string, Set<string>>()
const seqLineIdx = new Map<string, number>()
const danmakuSendTimestamps: number[] = []
const independentTimers = new Map<string, ReturnType<typeof setInterval>>()
let globalScheduleTimer: ReturnType<typeof setInterval> | null = null
let globalScheduleIdx = 0
let unsubEvents: Array<() => void> = []

const historyWriteQueue = new Map<'danmaku' | 'privateMsg' | 'command', Promise<void>>()

async function appendHistoryRecord(record: Omit<ActionHistoryRecord, 'id' | 'timestamp'>) {
  const full: ActionHistoryRecord = {
    ...record,
    id: `ah-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
  }
  const cat = full.category
  const prev = historyWriteQueue.get(cat) ?? Promise.resolve()
  const task = prev.then(async () => {
    const current = autoActionStore.getState().history[cat]
    const next = [full, ...current].slice(0, 1000)
    autoActionStore.setState((s) => ({
      history: { ...s.history, [cat]: next },
    }))
    await desktopKvSet(HISTORY_KEYS[cat], next)
  })
  historyWriteQueue.set(cat, task)
  await task
}

function resolveHistoryCategory(actionType: ActionType): 'danmaku' | 'privateMsg' | 'command' {
  if (actionType === ActionType.SEND_DANMAKU) return 'danmaku'
  if (actionType === ActionType.SEND_PRIVATE_MSG) return 'privateMsg'
  return 'command'
}

function pickTemplateLine(template: string, nodeId: string, sequential: boolean): string {
  const lines = template
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 0) return ''
  if (lines.length === 1) return lines[0]!
  if (sequential) {
    const idx = seqLineIdx.get(nodeId) ?? 0
    seqLineIdx.set(nodeId, (idx + 1) % lines.length)
    return lines[idx % lines.length]!
  }
  return lines[Math.floor(Math.random() * lines.length)] ?? lines[0]!
}

function matchTriggerConfig(
  trigger: TriggerType,
  cfg: TriggerConfig,
  event: Record<string, unknown> | undefined,
): boolean {
  if (!event) return true
  const msg = String(event.msg ?? event.message ?? '')
  const giftName = String(event.giftName ?? '')
  const uname = String(event.uname ?? event.username ?? '')
  const price = Number(event.price ?? 0)
  const guardLevel = Number(event.guardLevel ?? 0)
  const medalLevel = Number(event.fansMedalLevel ?? 0)

  if (cfg.userFilterEnabled) {
    if (cfg.requireMedal && !event.fansMedalWearing && medalLevel <= 0) return false
    if (cfg.requireCaptain && guardLevel <= 0) return false
  }

  if (trigger === TriggerType.DANMAKU) {
    if (cfg.blockwords?.length) {
      const hitBlock = cfg.blockwords.some((w) => {
        if (!w) return false
        if (cfg.blockwordMatchType === 'full') return msg === w
        if (cfg.blockwordMatchType === 'regex') {
          try {
            return new RegExp(w, 'i').test(msg)
          } catch {
            return false
          }
        }
        return msg.includes(w)
      })
      if (hitBlock) return false
    }
    if (cfg.keywords?.length) {
      const hitKw = cfg.keywords.some((w) => {
        if (!w) return false
        if (cfg.keywordMatchType === 'full') return msg === w
        if (cfg.keywordMatchType === 'regex') {
          try {
            return new RegExp(w, 'i').test(msg)
          } catch {
            return false
          }
        }
        return msg.includes(w)
      })
      if (!hitKw) return false
    }
  } else if (trigger === TriggerType.GIFT) {
    if (cfg.filterMode === 'free' && price > 0) return false
    if (cfg.filterMode === 'value' && price < (cfg.minValue ?? 0)) return false
    if (cfg.filterMode === 'whitelist' && !cfg.filterGiftNames?.includes(giftName)) return false
    if (cfg.filterMode === 'blacklist' && cfg.filterGiftNames?.includes(giftName)) return false
  } else if (trigger === TriggerType.GUARD) {
    if (cfg.guardLevels?.length && !cfg.guardLevels.includes(guardLevel as 1 | 2 | 3)) return false
  } else if (trigger === TriggerType.SUPER_CHAT) {
    if (cfg.scFilterMode === 'price') {
      if (cfg.scMinPrice !== undefined && price < cfg.scMinPrice) return false
      if (cfg.scMaxPrice !== undefined && price > cfg.scMaxPrice) return false
    }
  } else if (trigger === TriggerType.ENTER) {
    if (cfg.filterMode === 'guard' && guardLevel <= 0) return false
    if (cfg.filterMode === 'medal' && medalLevel < (cfg.enterMedalMinLevel ?? 1)) return false
    if (cfg.filterMode === 'whitelist' && !cfg.filterGiftNames?.includes(uname)) return false
    if (cfg.filterMode === 'blacklist' && cfg.filterGiftNames?.includes(uname)) return false
  }

  return true
}

async function executeActionNode(
  workflow: AutoActionWorkflow,
  node: FlowGraphNode,
  ctx: ExecutionContext,
  sequential: boolean,
): Promise<{ rendered: string; ok: boolean; error?: string }> {
  const actionType = node.data.actionType ?? ActionType.SEND_DANMAKU
  const cfg = node.data.actionConfig ?? {}
  const roomId = desktopAuthStore.getState().account?.biliRoomId ?? 0
  const uid = Number(ctx.event?.uid ?? 0)
  const uname = String(ctx.event?.uname ?? ctx.event?.username ?? '')

  if (actionType === ActionType.EXECUTE_COMMAND) {
    return {
      rendered: '',
      ok: false,
      error: '出于安全考虑，当前版本暂不支持执行自定义命令',
    }
  }

  const pickedLine = pickTemplateLine(node.data.template ?? '', node.id, sequential)
  const rendered = pickedLine ? await renderTemplate(pickedLine, ctx) : ''

  if (ctx.dryRun) {
    return { rendered, ok: true }
  }

  try {
    switch (actionType) {
      case ActionType.SEND_DANMAKU: {
        const now = Date.now()
        while (danmakuSendTimestamps[0] && now - danmakuSendTimestamps[0] > RATE_LIMIT_WINDOW_MS) {
          danmakuSendTimestamps.shift()
        }
        if (danmakuSendTimestamps.length >= RATE_LIMIT_MAX_SENDS) {
          throw new Error('触发 60 秒 12 条弹幕发送速率保护阈值')
        }
        danmakuSendTimestamps.push(now)
        await biliAccountStore.getState().sendLiveDanmaku(roomId, rendered)
        break
      }
      case ActionType.SEND_PRIVATE_MSG:
        if (!uid) throw new Error('事件中缺少接收方 UID')
        await biliAccountStore.getState().sendPrivateMessage(uid, rendered)
        break
      case ActionType.SEND_NOTIFICATION:
        await dispatchDesktopNotification({
          title: cfg.notificationTitle || workflow.name,
          body: rendered || workflow.name,
          level: cfg.notificationToastLevel ?? 'info',
          showDesktop: cfg.notificationShowDesktop !== false,
          showToast: cfg.notificationShowToast !== false,
          playSound: Boolean(cfg.notificationPlaySound),
          soundPreset: cfg.notificationSoundPreset ?? 'chime',
        })
        break
      case ActionType.SPEAK_TTS:
        speechStore.getState().speakText(rendered)
        break
      case ActionType.SEND_WEBHOOK: {
        if (!cfg.webhookUrl?.trim()) throw new Error('未配置 Webhook URL')
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          ...(cfg.webhookHeadersJson ? JSON.parse(cfg.webhookHeadersJson) : {}),
        }
        const body = cfg.webhookBodyTemplate
          ? await renderTemplate(cfg.webhookBodyTemplate, ctx)
          : JSON.stringify({ workflow: workflow.name, message: rendered, event: ctx.event })
        await fetch(cfg.webhookUrl.trim(), {
          method: cfg.webhookMethod ?? 'POST',
          headers,
          body,
        })
        break
      }
      case ActionType.PLAY_AUDIO: {
        if (!cfg.audioSource) throw new Error('未选择音频源')
        const audio = new Audio(cfg.audioSource)
        audio.volume = cfg.audioVolume ?? 0.8
        await audio.play()
        break
      }
      case ActionType.PNGTUBER_EXPRESSION:
        if (cfg.pngtuberExpressionId) {
          await pngtuberStore.getState().switchExpression(cfg.pngtuberExpressionId)
          if ((cfg.pngtuberDurationMs ?? 5000) > 0) {
            setTimeout(() => {
              void pngtuberStore.getState().switchExpression('idle')
            }, cfg.pngtuberDurationMs ?? 5000)
          }
        }
        break
      case ActionType.VTS_HOTKEY:
        if (cfg.vtsHotkeyId) await vtsStore.getState().triggerHotkey(cfg.vtsHotkeyId)
        break
      case ActionType.VTS_EXPRESSION:
        if (cfg.vtsExpressionFile) {
          await vtsStore
            .getState()
            .setExpression(cfg.vtsExpressionFile, cfg.vtsExpressionActive !== false)
        }
        break
      case ActionType.VTS_PRESET:
        if (cfg.vtsPresetId) await vtsStore.getState().applyPreset(cfg.vtsPresetId)
        break
      case ActionType.VTS_MACRO:
        if (cfg.vtsMacroId) await vtsStore.getState().runMacro(cfg.vtsMacroId)
        break
      case ActionType.VTS_DROP_ITEM:
        if (cfg.vtsItemFileName) {
          await vtsStore.getState().dropItem({
            fileName: cfg.vtsItemFileName,
            x: cfg.vtsItemDropX,
            size: cfg.vtsItemDropSize,
            randomX: cfg.vtsItemRandomX,
          })
        }
        break
      case ActionType.VTS_PARAM_ADD:
        if (cfg.vtsParamId) {
          await vtsStore.getState().injectParameters(
            [
              {
                id: cfg.vtsParamId,
                value: cfg.vtsParamValue ?? 1,
                weight: cfg.vtsParamWeight ?? 1,
              },
            ],
            cfg.vtsParamMode ?? 'add',
          )
        }
        break
      case ActionType.VTS_COLOR_TINT:
        await vtsStore.getState().tintModel({
          colorHex: cfg.vtsTintColor,
          rainbow: cfg.vtsTintRainbow,
          reset: cfg.vtsTintReset,
        })
        break
      case ActionType.OBS_SWITCH_SCENE:
        if (cfg.obsSceneName) await obsStore.getState().switchScene(cfg.obsSceneName)
        break
      case ActionType.OBS_SCENE_SWITCH:
        if (cfg.obsSceneProjectId && cfg.obsSubSceneId) {
          await obsStore.getState().switchCloudSubScene(cfg.obsSceneProjectId, cfg.obsSubSceneId)
        }
        break
      case ActionType.OBS_SOURCE_VISIBLE:
        if (cfg.obsSceneName && cfg.obsSourceName) {
          await obsStore
            .getState()
            .setSourceVisible(cfg.obsSceneName, cfg.obsSourceName, cfg.obsSourceVisible !== false)
        }
        break
      case ActionType.OBS_SAVE_REPLAY:
        await obsStore.getState().saveReplayBuffer()
        break
      case ActionType.BAN_USER: {
        if (!uid) throw new Error('缺少目标用户 UID')
        const guard = Number(ctx.event?.guardLevel ?? 0)
        if (cfg.banSkipGuard !== false && guard > 0) {
          throw new Error('命中舰长保护跳过禁言')
        }
        await biliAccountStore.getState().banLiveUser(roomId, uid, cfg.banHours ?? 1)
        break
      }
      case ActionType.PUBLISH_DYNAMIC: {
        const main = biliAccountStore.getState().getMainAccount()
        if (!main?.isValid) throw new Error('发布动态需要有效主号 Cookie')
        await publishBiliTextDynamic(main.cookie, rendered)
        break
      }
      case ActionType.SAVE_STREAM_CLIP:
        await streamClipStore
          .getState()
          .saveStreamClip(cfg.clipLabel || workflow.name, cfg.clipDurationSeconds)
        break
      default:
        break
    }

    await appendHistoryRecord({
      category: resolveHistoryCategory(actionType),
      workflowId: workflow.id,
      workflowName: workflow.name,
      triggerType: workflow.primaryTrigger,
      actionType,
      targetUser: uname || undefined,
      renderedContent: rendered,
      success: true,
    })
    return { rendered, ok: true }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    await appendHistoryRecord({
      category: resolveHistoryCategory(actionType),
      workflowId: workflow.id,
      workflowName: workflow.name,
      triggerType: workflow.primaryTrigger,
      actionType,
      targetUser: uname || undefined,
      renderedContent: rendered,
      success: false,
      error: errorMsg,
    })
    return { rendered, ok: false, error: errorMsg }
  }
}

function createStarterWorkflows(): AutoActionWorkflow[] {
  const sampleGift = createDefaultAutoActionItem(TriggerType.GIFT, ActionType.SEND_DANMAKU)
  sampleGift.name = '收到付费礼物自动答谢'
  sampleGift.template = '感谢 {{user.name}} 赠送的 {{gift.count}} 个 {{gift.name}}~'
  sampleGift.triggerConfig = { ...sampleGift.triggerConfig, filterMode: 'value', minValue: 5 }

  const sampleSc = createDefaultAutoActionItem(TriggerType.SUPER_CHAT, ActionType.SPEAK_TTS)
  sampleSc.name = '醒目留言 TTS 自动朗读'
  sampleSc.template = '{{user.name}} 发送 {{gift.price}} 元醒目留言：{{danmaku.msg}}'

  const sampleLive = createDefaultAutoActionItem(
    TriggerType.LIVE_START,
    ActionType.SEND_NOTIFICATION,
  )
  sampleLive.name = '开播系统提醒'
  sampleLive.template = '直播间「{{room.title}}」已顺利开播，注意检查麦克风状态！'

  return [ruleToFlow(sampleGift), ruleToFlow(sampleSc), ruleToFlow(sampleLive)]
}

function rebuildSchedulers() {
  for (const t of independentTimers.values()) clearInterval(t)
  independentTimers.clear()
  if (globalScheduleTimer) {
    clearInterval(globalScheduleTimer)
    globalScheduleTimer = null
  }

  const st = autoActionStore.getState()
  if (!st.enabledTriggerTypes[TriggerType.SCHEDULED]) return

  const scheduled = st.workflows.filter(
    (w) => w.enabled && w.primaryTrigger === TriggerType.SCHEDULED,
  )
  const globalPool = scheduled.filter(
    (w) => w.nodes.find((n) => n.type === 'trigger')?.data.triggerConfig?.useGlobalTimer !== false,
  )
  const indivPool = scheduled.filter(
    (w) => w.nodes.find((n) => n.type === 'trigger')?.data.triggerConfig?.useGlobalTimer === false,
  )

  if (globalPool.length > 0) {
    globalScheduleTimer = setInterval(
      () => {
        const target =
          st.globalMode === 'sequential'
            ? globalPool[globalScheduleIdx++ % globalPool.length]
            : globalPool[Math.floor(Math.random() * globalPool.length)]
        if (target) {
          void autoActionStore.getState().runTrigger(TriggerType.SCHEDULED, undefined, {
            workflowId: target.id,
          })
        }
      },
      Math.max(15, st.globalInterval) * 1000,
    )
  }

  for (const wf of indivPool) {
    const sec = Math.max(
      10,
      wf.nodes.find((n) => n.type === 'trigger')?.data.triggerConfig?.intervalSeconds ?? 300,
    )
    const timer = setInterval(() => {
      void autoActionStore.getState().runTrigger(TriggerType.SCHEDULED, undefined, {
        workflowId: wf.id,
      })
    }, sec * 1000)
    independentTimers.set(wf.id, timer)
  }
}

const autoActionStore = createStore<AutoActionState>((set, get) => ({
  workflows: [],
  enabledTriggerTypes: Object.fromEntries(Object.values(TriggerType).map((t) => [t, true])),
  globalInterval: 300,
  globalMode: 'random',
  checkInConfig: {
    enabled: false,
    sendReply: true,
    successAction: '签到成功！今天也是元气满满的一天~',
    cooldownAction: '你今天已经签到过啦，明天再来吧！',
    earlyBird: {
      enabled: false,
      successAction: '早鸟签到成功！开播前 30 分钟打卡双倍快乐！',
    },
  },
  history: {
    danmaku: [],
    privateMsg: [],
    command: [],
  },
  loaded: false,

  async init() {
    if (get().loaded) return
    const [wfList, legacyList, enabledMap, globalCfg, checkinCfg, histDm, histPm, histCmd] =
      await Promise.all([
        desktopKvGet<AutoActionWorkflow[]>(WORKFLOWS_KEY),
        desktopKvGet<AutoActionItem[]>(LEGACY_RULES_KEY),
        desktopKvGet<Record<string, boolean>>(ENABLED_TRIGGERS_KEY),
        desktopKvGet<{ interval: number; mode: 'random' | 'sequential' }>(GLOBAL_SCHEDULE_KEY),
        desktopKvGet<CheckInConfig>(CHECKIN_KEY),
        desktopKvGet<ActionHistoryRecord[]>(HISTORY_KEYS.danmaku),
        desktopKvGet<ActionHistoryRecord[]>(HISTORY_KEYS.privateMsg),
        desktopKvGet<ActionHistoryRecord[]>(HISTORY_KEYS.command),
      ])

    let workflows = Array.isArray(wfList) ? wfList : []
    if (workflows.length === 0 && Array.isArray(legacyList) && legacyList.length > 0) {
      workflows = legacyList.map(ruleToFlow)
      await desktopKvSet(WORKFLOWS_KEY, workflows)
    } else if (workflows.length === 0) {
      workflows = createStarterWorkflows()
      await desktopKvSet(WORKFLOWS_KEY, workflows)
    }

    set((s) => ({
      workflows,
      enabledTriggerTypes: enabledMap ?? s.enabledTriggerTypes,
      globalInterval: globalCfg?.interval ?? s.globalInterval,
      globalMode: globalCfg?.mode ?? s.globalMode,
      checkInConfig: checkinCfg ?? s.checkInConfig,
      history: {
        danmaku: histDm ?? [],
        privateMsg: histPm ?? [],
        command: histCmd ?? [],
      },
      loaded: true,
    }))

    for (const u of unsubEvents) u()
    unsubEvents = [
      danmakuClientStore.getState().onEvent((ev: DanmakuEventModel) => {
        const triggerMap: Partial<Record<DanmakuEventModel['kind'], TriggerType>> = {
          danmaku: TriggerType.DANMAKU,
          gift: TriggerType.GIFT,
          guard: TriggerType.GUARD,
          enter: TriggerType.ENTER,
          sc: TriggerType.SUPER_CHAT,
        }
        const t = triggerMap[ev.kind]
        if (t) void get().runTrigger(t, ev as unknown as Record<string, unknown>)
      }),
      subscribeLiveEdgeChange((isLive) => {
        void get().runTrigger(isLive ? TriggerType.LIVE_START : TriggerType.LIVE_END, {
          title: infoStore.getState().roomInfo?.title ?? '',
        })
      }),
      subscribeCookieInvalid((account) => {
        void get().runTrigger(TriggerType.COOKIE_INVALID, {
          account: { name: account.alias || account.name },
        })
      }),
    ]
    rebuildSchedulers()
  },

  async saveWorkflow(workflow) {
    const exists = get().workflows.some((w) => w.id === workflow.id)
    const nextWf: AutoActionWorkflow = {
      ...workflow,
      legacyRule: flowToRule(workflow) ?? workflow.legacyRule,
    }
    const next = exists
      ? get().workflows.map((w) => (w.id === workflow.id ? nextWf : w))
      : [...get().workflows, nextWf]
    set({ workflows: next })
    await desktopKvSet(WORKFLOWS_KEY, next)
    rebuildSchedulers()
  },

  async createFromRule(rule) {
    const wf = ruleToFlow(rule)
    await get().saveWorkflow(wf)
    return wf
  },

  async deleteWorkflow(id) {
    const next = get().workflows.filter((w) => w.id !== id)
    set({ workflows: next })
    await desktopKvSet(WORKFLOWS_KEY, next)
    rebuildSchedulers()
  },

  async toggleWorkflowEnabled(id, enabled) {
    const target = get().workflows.find((w) => w.id === id)
    if (!target) return
    await get().saveWorkflow({ ...target, enabled: enabled ?? !target.enabled })
  },

  async toggleTriggerCategory(trigger, enabled) {
    const next = { ...get().enabledTriggerTypes, [trigger]: enabled }
    set({ enabledTriggerTypes: next })
    await desktopKvSet(ENABLED_TRIGGERS_KEY, next)
    rebuildSchedulers()
  },

  async updateGlobalSchedule(interval, mode) {
    set({ globalInterval: interval, globalMode: mode })
    await desktopKvSet(GLOBAL_SCHEDULE_KEY, { interval, mode })
    rebuildSchedulers()
  },

  async updateCheckInConfig(patch) {
    const next = { ...get().checkInConfig, ...patch }
    set({ checkInConfig: next })
    await desktopKvSet(CHECKIN_KEY, next)
  },

  exportCategoryJson(trigger) {
    const items = get()
      .workflows.filter((w) => w.primaryTrigger === trigger)
      .map((w) => flowToRule(w) ?? w)
    return JSON.stringify(items, null, 2)
  },

  async importCategoryJson(jsonText, trigger) {
    const raw = JSON.parse(jsonText) as Array<AutoActionWorkflow | AutoActionItem>
    if (!Array.isArray(raw)) throw new Error('JSON 必须是数组格式')
    let count = 0
    for (const item of raw) {
      if ('schemaVersion' in item && item.schemaVersion === 2) {
        await get().saveWorkflow({
          ...item,
          id: `aa-${Date.now()}-${count}`,
          primaryTrigger: trigger,
        })
      } else {
        const legacy = item as AutoActionItem
        await get().createFromRule({
          ...legacy,
          id: `aa-${Date.now()}-${count}`,
          triggerType: trigger,
        })
      }
      count += 1
    }
    toast.success(`已导入 ${count} 条自动化规则`)
    return count
  },

  async runTrigger(trigger, event, options = {}) {
    const st = get()
    const dryRun = Boolean(options.dryRun)
    if (!dryRun && !st.enabledTriggerTypes[trigger]) return []

    const isLive = infoStore.getState().isLiveStreaming || trigger === TriggerType.GUARD
    const candidates = st.workflows.filter((w) => {
      if (options.workflowId && w.id !== options.workflowId) return false
      if (!dryRun && !w.enabled) return false
      return w.primaryTrigger === trigger
    })

    const ctx = buildExecutionContext(
      event,
      { room: { title: infoStore.getState().roomInfo?.title || '直播间' } },
      dryRun,
    )
    const results: Array<{
      workflowId: string
      nodeId: string
      rendered: string
      ok: boolean
      error?: string
    }> = []

    for (const wf of candidates) {
      const triggerNode = wf.nodes.find((n) => n.type === 'trigger')
      if (!triggerNode) continue
      const trigCfg = triggerNode.data.triggerConfig ?? {}

      if (!dryRun) {
        if (trigCfg.onlyDuringLive && !isLive) continue
        if (!matchTriggerConfig(trigger, trigCfg, event)) continue
        if (trigCfg.preventRepeat && event) {
          const userKey = String(event.uid || event.uname || '')
          if (userKey) {
            const seen = sentUsersMap.get(wf.id) ?? new Set()
            if (seen.has(userKey)) continue
            seen.add(userKey)
            sentUsersMap.set(wf.id, seen)
          }
        }
      }

      // 沿着 DAG 执行（支持 Trigger -> Condition / Branch -> Delay -> Action(s)）
      const visited = new Set<string>()
      const walk = async (nodeId: string): Promise<void> => {
        if (visited.has(nodeId)) return
        visited.add(nodeId)
        const node = wf.nodes.find((n) => n.id === nodeId)
        if (!node) return

        if (node.type === 'condition') {
          if (!dryRun) {
            if (
              !matchTriggerConfig(
                trigger,
                {
                  userFilterEnabled: node.data.userFilterEnabled,
                  requireMedal: node.data.requireMedal,
                  requireCaptain: node.data.requireCaptain,
                },
                event,
              )
            ) {
              return
            }
            if (
              node.data.logicalExpression &&
              !evaluateExpression(node.data.logicalExpression, ctx)
            ) {
              return
            }
          }
        } else if (node.type === 'delay') {
          if (!dryRun) {
            const cdMs = (node.data.cooldownSeconds ?? 0) * 1000
            const last = lastExecAt.get(wf.id) ?? 0
            if (!node.data.ignoreCooldown && cdMs > 0 && Date.now() - last < cdMs) {
              return
            }
            lastExecAt.set(wf.id, Date.now())
            const delayMs = (node.data.delaySeconds ?? 0) * 1000
            if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs))
          }
        } else if (node.type === 'branch') {
          const pass = node.data.branchExpression
            ? evaluateExpression(node.data.branchExpression, ctx)
            : true
          const outEdges = wf.edges.filter(
            (e) =>
              e.source === node.id &&
              (!e.sourceHandle || e.sourceHandle === (pass ? 'true' : 'false')),
          )
          for (const edge of outEdges) {
            await walk(edge.target)
          }
          return
        } else if (node.type === 'action') {
          const res = await executeActionNode(
            wf,
            node,
            ctx,
            trigCfg.schedulingMode === 'sequential',
          )
          results.push({ workflowId: wf.id, nodeId: node.id, ...res })
        }

        const nextEdges = wf.edges.filter((e) => e.source === node.id)
        for (const edge of nextEdges) {
          await walk(edge.target)
        }
      }

      await walk(triggerNode.id)
    }

    return results
  },

  async clearHistory(category) {
    set((s) => ({ history: { ...s.history, [category]: [] } }))
    await desktopKvSet(HISTORY_KEYS[category], [])
  },
}))

export function useAutoActionStore<T>(selector: (state: AutoActionState) => T): T {
  return useStore(autoActionStore, selector)
}
