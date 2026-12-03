import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { toast } from '@vtsuru/ui'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { subscribeCookieInvalid } from '../stores/biliAccountStore'
import { danmakuClientStore } from '../stores/danmakuClientStore'
import { desktopAuthStore } from '../stores/desktopAuthStore'
import { infoStore, subscribeLiveEdgeChange } from '../stores/infoStore'
import { desktopKvGet, desktopKvSet, readPreviousDesktopKv } from '../tauri/storage'
import {
  watchQueueEvents,
  watchSongRequestEvents,
  type EmitAutoActionEvent,
} from './autoActionQueueEvents'
import { watchCheckInResults, watchPointOrders } from './autoActionUserEvents'
import { executeConfiguredAction } from './executeConfiguredAction'
import {
  buildExecutionContext,
  evaluateExpression,
  renderTemplate,
  type ExecutionContext,
} from './expressionEvaluator'
import { createDefaultAutoActionItem, flowToRule, ruleToFlow } from './flowMapper'
import { pickGuardCode, sequenceGuardCode } from './guardGiftCodes'
import {
  defaultCheckInConfig,
  migrateCheckInConfig,
  migrateActionHistory,
  type StoredActionHistory,
  type StoredCheckInConfig,
} from './migrateAutomation'
import { isTianxuanDanmaku } from './tianxuanTracking'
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
  dispose: () => void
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
  } else if (trigger === TriggerType.POINT_REDEEM) {
    const order = event.pointOrder as
      | { goodsId: number; goodsName: string; isFree: boolean }
      | undefined
    if (!order) return false
    if (cfg.pointIncludeFree === false && order.isFree) return false
    if (cfg.pointGoodsIds?.length && !cfg.pointGoodsIds.includes(order.goodsId)) return false
    const name = order.goodsName.toLowerCase()
    if (
      cfg.pointGoodsNameKeywords?.length &&
      !cfg.pointGoodsNameKeywords.some((keyword) => name.includes(keyword.toLowerCase()))
    )
      return false
  } else if (trigger === TriggerType.ENTER) {
    if (cfg.filterMode === 'guard' && guardLevel <= 0) return false
    if (cfg.filterMode === 'medal' && medalLevel < (cfg.enterMedalMinLevel ?? 1)) return false
    if (cfg.filterMode === 'whitelist' && !cfg.filterGiftNames?.includes(uname)) return false
    if (cfg.filterMode === 'blacklist' && cfg.filterGiftNames?.includes(uname)) return false
  }

  return true
}

function executeGuardPrivateMessage(
  workflow: AutoActionWorkflow,
  node: FlowGraphNode,
  context: ExecutionContext,
  sequential: boolean,
) {
  const readWorkflow = () =>
    autoActionStore.getState().workflows.find(({ id }) => id === workflow.id)
  const run = async () => {
    const current = readWorkflow() ?? workflow
    const trigger = current.nodes.find(({ type }) => type === 'trigger')
    const config = trigger?.data.triggerConfig ?? {}
    const level = Number(context.event?.guardLevel ?? 0)
    const simulated = context.dryRun || desktopAuthStore.getState().isDemoMode
    const code = simulated
      ? config.giftCodes?.some(({ codes }) => codes.length)
        ? { level, code: 'GUARD-DEMO' }
        : undefined
      : level > 0
        ? pickGuardCode(config, level)
        : undefined
    const gift = context.variables.gift as Record<string, unknown>
    const ctx = {
      ...context,
      variables: {
        ...context.variables,
        gift: { ...gift, code: code?.code ?? '' },
        guard: {
          ...(context.variables.guard as Record<string, unknown>),
          giftCode: code?.code ?? '',
        },
      },
    }
    return executeActionNode(workflow, node, ctx, sequential, {
      missingGuardCode: !code,
      async onDelivered(rendered) {
        if (simulated || !config.consumeGiftCode || !code || !rendered.includes(code.code)) return
        const latest = readWorkflow()
        if (!latest) return
        const nodes = latest.nodes.map((entry) => {
          const cfg = entry.data.triggerConfig
          if (entry.id !== trigger?.id || !cfg?.giftCodes) return entry
          const giftCodes = cfg.giftCodes.map((group) => ({
            ...group,
            codes:
              group.level === code.level
                ? group.codes.filter((value) => value !== code.code)
                : group.codes,
          }))
          return { ...entry, data: { ...entry.data, triggerConfig: { ...cfg, giftCodes } } }
        })
        await autoActionStore.getState().saveWorkflow({ ...latest, nodes })
      },
    })
  }
  return context.dryRun ? run() : sequenceGuardCode(workflow.id, run)
}

async function executeActionNode(
  workflow: AutoActionWorkflow,
  node: FlowGraphNode,
  ctx: ExecutionContext,
  sequential: boolean,
  delivery?: { missingGuardCode: boolean; onDelivered: (rendered: string) => Promise<void> },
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
    if (
      delivery?.missingGuardCode &&
      /\{\{\s*(?:guard\.giftCode|gift\.code)\s*\}\}/.test(pickedLine)
    ) {
      throw new Error('当前大航海等级无可用礼品码')
    }
    const result =
      (await executeConfiguredAction(actionType, {
        cfg,
        ctx,
        rendered,
        roomId,
        uid,
        uname,
        workflowName: workflow.name,
      })) ?? rendered
    await delivery?.onDelivered(rendered)

    await appendHistoryRecord({
      category: resolveHistoryCategory(actionType),
      workflowId: workflow.id,
      workflowName: workflow.name,
      triggerType: workflow.primaryTrigger,
      actionType,
      targetUser: uname || undefined,
      renderedContent: result,
      success: true,
    })
    return { rendered: result, ok: true }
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

  return [sampleGift, sampleSc, sampleLive].map((rule) => ruleToFlow({ ...rule, enabled: false }))
}

function stopSchedulers() {
  for (const t of independentTimers.values()) clearInterval(t)
  independentTimers.clear()
  if (globalScheduleTimer) {
    clearInterval(globalScheduleTimer)
    globalScheduleTimer = null
  }
}

function rebuildSchedulers() {
  stopSchedulers()
  const st = autoActionStore.getState()
  if (!st.loaded || !st.enabledTriggerTypes[TriggerType.SCHEDULED]) return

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

function createActionContext(event?: Record<string, unknown>, dryRun = false) {
  return buildExecutionContext(
    event,
    {
      room: { title: infoStore.getState().roomInfo?.title || '直播间' },
      reason: event?.reason,
      account: event?.account,
      song: event?.song,
      queue: event?.queue,
      pointOrder: event?.pointOrder,
      point: event?.pointOrder,
      checkin: event?.checkin,
    },
    dryRun,
  )
}

function bindWebsiteEvents(emit: EmitAutoActionEvent, onError: (error: unknown) => void) {
  const { account, isDemoMode } = desktopAuthStore.getState()
  if (!account || isDemoMode) return () => {}
  const owner = account.id
  const sources = [
    {
      triggers: [TriggerType.SONG_REQUEST, TriggerType.SONG_START],
      watch: () => watchSongRequestEvents(owner, emit, onError),
    },
    {
      triggers: [TriggerType.QUEUE_JOIN, TriggerType.QUEUE_NEXT_BATCH],
      watch: () => watchQueueEvents(owner, emit, onError),
    },
    { triggers: [TriggerType.POINT_REDEEM], watch: () => watchPointOrders(owner, emit) },
    {
      triggers: [],
      watch: () =>
        watchCheckInResults(
          owner,
          () => {
            const info = infoStore.getState()
            return {
              config: autoActionStore.getState().checkInConfig,
              liveStartedAt: info.isLiveStreaming ? info.streamingInfo.liveStartTimeMs : null,
            }
          },
          (action, event) => {
            const workflow = ruleToFlow(action)
            const node = workflow.nodes.find(({ type }) => type === 'action')!
            void executeActionNode(workflow, node, createActionContext(event), false).catch(onError)
          },
        ),
    },
  ]
  const active = new Map<(typeof sources)[number], () => void>()
  function sync(state: AutoActionState) {
    for (const source of sources) {
      const enabled = source.triggers.length
        ? state.workflows.some(
            (rule) =>
              rule.enabled &&
              state.enabledTriggerTypes[rule.primaryTrigger] &&
              source.triggers.includes(rule.primaryTrigger),
          )
        : state.checkInConfig.enabled && state.checkInConfig.sendReply
      const unsubscribe = active.get(source)
      if (enabled && !unsubscribe) active.set(source, source.watch())
      if (!enabled && unsubscribe) {
        unsubscribe()
        active.delete(source)
      }
    }
  }
  sync(autoActionStore.getState())
  const unsubscribe = autoActionStore.subscribe((state, previous) => {
    if (
      state.workflows !== previous.workflows ||
      state.enabledTriggerTypes !== previous.enabledTriggerTypes ||
      state.checkInConfig !== previous.checkInConfig
    )
      sync(state)
  })
  return () => {
    unsubscribe()
    for (const dispose of active.values()) dispose()
  }
}

const defaultEnabledTriggers = Object.fromEntries(
  Object.values(TriggerType).map((type) => [type, true]),
)

async function loadGlobalSchedule() {
  const value = await desktopKvGet<{ interval: number; mode: 'random' | 'sequential' }>(
    GLOBAL_SCHEDULE_KEY,
  )
  if (value) return value
  const [interval, mode] = await Promise.all([
    readPreviousDesktopKv<number>('autoAction.globalInterval'),
    readPreviousDesktopKv<'random' | 'sequential'>('autoAction.globalMode'),
  ])
  return { interval: interval ?? 300, mode: mode ?? 'random' }
}

export const autoActionStore = createStore<AutoActionState>((set, get) => ({
  workflows: [],
  enabledTriggerTypes: defaultEnabledTriggers,
  globalInterval: 300,
  globalMode: 'random',
  checkInConfig: defaultCheckInConfig,
  history: {
    danmaku: [],
    privateMsg: [],
    command: [],
  },
  loaded: false,

  async init() {
    if (get().loaded) return
    const [wfList, enabledMap, globalCfg, checkinCfg, histDm, histPm, histCmd] = await Promise.all([
      desktopKvGet<AutoActionWorkflow[]>(WORKFLOWS_KEY),
      readPreviousDesktopKv<Record<string, boolean>>(ENABLED_TRIGGERS_KEY),
      loadGlobalSchedule(),
      readPreviousDesktopKv<StoredCheckInConfig>(CHECKIN_KEY),
      readPreviousDesktopKv<StoredActionHistory>(HISTORY_KEYS.danmaku),
      readPreviousDesktopKv<StoredActionHistory>(HISTORY_KEYS.privateMsg),
      readPreviousDesktopKv<StoredActionHistory>(HISTORY_KEYS.command),
    ])

    const enabledTriggerTypes = { ...defaultEnabledTriggers, ...enabledMap }
    const checkInConfig = migrateCheckInConfig(checkinCfg)
    const history = {
      danmaku: migrateActionHistory(histDm ?? [], 'danmaku'),
      privateMsg: migrateActionHistory(histPm ?? [], 'privateMsg'),
      command: migrateActionHistory(histCmd ?? [], 'command'),
    }
    let workflows = wfList
    if (!Array.isArray(workflows)) {
      const legacy =
        (await readPreviousDesktopKv<AutoActionItem[]>('autoAction.items')) ??
        (await readPreviousDesktopKv<AutoActionItem[]>(LEGACY_RULES_KEY))
      workflows = Array.isArray(legacy) ? legacy.map(ruleToFlow) : createStarterWorkflows()
      await Promise.all([
        desktopKvSet(ENABLED_TRIGGERS_KEY, enabledTriggerTypes),
        desktopKvSet(GLOBAL_SCHEDULE_KEY, globalCfg),
        desktopKvSet(CHECKIN_KEY, checkInConfig),
        desktopKvSet(HISTORY_KEYS.danmaku, history.danmaku),
        desktopKvSet(HISTORY_KEYS.privateMsg, history.privateMsg),
        desktopKvSet(HISTORY_KEYS.command, history.command),
      ])
      await desktopKvSet(WORKFLOWS_KEY, workflows)
    }
    const loadedWorkflows = workflows

    set({
      workflows: loadedWorkflows,
      enabledTriggerTypes,
      globalInterval: globalCfg.interval,
      globalMode: globalCfg.mode,
      checkInConfig,
      history,
      loaded: true,
    })

    let lastDisconnectAt = -Infinity
    const reportError = (error: unknown) => {
      toast.error('自动操作执行失败', { description: String(error) })
    }
    const runEvent: EmitAutoActionEvent = (trigger, event) => {
      void get().runTrigger(trigger, event).catch(reportError)
    }
    unsubEvents = [
      bindWebsiteEvents(runEvent, reportError),
      danmakuClientStore.getState().onEvent((ev: DanmakuEventModel) => {
        const triggerMap: Partial<Record<DanmakuEventModel['kind'], TriggerType>> = {
          danmaku: TriggerType.DANMAKU,
          gift: TriggerType.GIFT,
          guard: TriggerType.GUARD,
          enter: TriggerType.ENTER,
          follow: TriggerType.FOLLOW,
          sc: TriggerType.SUPER_CHAT,
        }
        const t = triggerMap[ev.kind]
        if (t) runEvent(t, { ...ev })
      }),
      danmakuClientStore.subscribe((current, previous) => {
        if (previous.phase !== 'connected' || current.phase !== 'connecting') return
        const now = Date.now()
        if (now - lastDisconnectAt < 15_000) return
        lastDisconnectAt = now
        runEvent(TriggerType.DANMAKU_DISCONNECTED, {
          reason: current.error,
          roomId: current.roomId,
        })
      }),
      subscribeLiveEdgeChange((isLive) => {
        sentUsersMap.clear()
        runEvent(isLive ? TriggerType.LIVE_START : TriggerType.LIVE_END, {
          title: infoStore.getState().roomInfo?.title ?? '',
          reason: isLive ? '直播间已开播' : '直播间已下播',
        })
      }),
      subscribeCookieInvalid((account) => {
        runEvent(TriggerType.COOKIE_INVALID, {
          account: { name: account.alias || account.name },
        })
      }),
    ]
    rebuildSchedulers()
  },

  dispose() {
    stopSchedulers()
    for (const unsubscribe of unsubEvents) unsubscribe()
    unsubEvents = []
    lastExecAt.clear()
    sentUsersMap.clear()
    seqLineIdx.clear()
    globalScheduleIdx = 0
    set({ loaded: false })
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

    const roomId = Number(event?.roomId ?? desktopAuthStore.getState().account?.biliRoomId ?? 0)
    let matchesTianxuan: Promise<boolean> | undefined
    const ctx = createActionContext(event, dryRun)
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
        if (
          trigger === TriggerType.DANMAKU &&
          trigCfg.ignoreTianXuan !== false &&
          event &&
          !desktopAuthStore.getState().isDemoMode
        ) {
          matchesTianxuan ??= isTianxuanDanmaku(event, roomId)
          if (await matchesTianxuan) continue
        }
        if (trigCfg.preventRepeat && event) {
          const userKey = String(event.uid || event.openId || event.uname || '')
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
          const sequential = trigCfg.schedulingMode === 'sequential'
          const guardPrivate =
            trigger === TriggerType.GUARD && node.data.actionType === ActionType.SEND_PRIVATE_MSG
          const res = await (guardPrivate
            ? executeGuardPrivateMessage(wf, node, ctx, sequential)
            : executeActionNode(wf, node, ctx, sequential))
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
