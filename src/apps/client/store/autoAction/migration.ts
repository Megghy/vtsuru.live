// V1 -> V2 无损迁移、规范化与步骤工厂

import { nanoid } from 'nanoid'

import { getTriggerMeta } from './registry'
import type {
  ActionStep,
  ActionStepConfig,
  AutoActionRule,
  ConditionBranch,
  ConditionGroup,
  ConditionPredicate,
  ConditionStep,
  FlowStep,
  RandomBranch,
  RandomStep,
  RepeatStep,
  RulePolicy,
  SetVarStep,
  StopStep,
  TriggerConfig,
  WaitStep,
} from './types'
import { ActionType, KeywordMatchType, LIFECYCLE_TRIGGER_TYPES, Priority, TriggerType } from './types'

export const MAX_FLOW_DEPTH = 2
export const MAX_REPEAT_TIMES = 10
export const MAX_REPEAT_INTERVAL_SECONDS = 60
export const MAX_CALL_RULE_DEPTH = 3

export function makeId(prefix: string): string {
  return `${prefix}_${nanoid(8)}`
}

export function createDefaultConditionPredicate(field = 'user.guardLevel'): ConditionPredicate {
  return {
    id: makeId('pred'),
    field,
    operator: 'gt',
    value: 0,
  }
}

export function createDefaultConditionGroup(field = 'user.guardLevel'): ConditionGroup {
  return {
    mode: 'visual',
    combinator: 'and',
    rules: [createDefaultConditionPredicate(field)],
    expression: '',
  }
}

export function createActionStep(actionType: ActionType, triggerType?: TriggerType): ActionStep {
  const triggerMeta = triggerType ? getTriggerMeta(triggerType) : undefined
  const isLifecycle = triggerType ? LIFECYCLE_TRIGGER_TYPES.has(triggerType) : false
  const config: ActionStepConfig = {}

  if (actionType === ActionType.PLAY_AUDIO) {
    config.audioVolume = 0.8
    config.audioWaitForEnd = false
  } else if (actionType === ActionType.SEND_NOTIFICATION) {
    config.notificationShowDesktop = true
    config.notificationShowToast = true
    config.notificationPlaySound = true
    config.notificationToastLevel =
      isLifecycle && triggerType !== TriggerType.LIVE_START && triggerType !== TriggerType.LIVE_END ? 'warning' : 'info'
    config.notificationSoundPreset =
      triggerType === TriggerType.DANMAKU_DISCONNECTED || triggerType === TriggerType.COOKIE_INVALID ? 'alert' : 'chime'
  } else if (actionType === ActionType.OBS_NOTIFY) {
    config.obsNotifyType = 'success'
    config.obsNotifySource = 'auto-action'
  } else if (actionType === ActionType.SEND_WEBHOOK) {
    config.webhookMethod = 'POST'
  } else if (actionType === ActionType.BAN_USER) {
    config.banHours = 1
    config.banSkipGuard = true
  } else if (actionType === ActionType.PUBLISH_DYNAMIC) {
    config.dynamicPinOnPublish = false
    config.dynamicRecordAsLivePost = true
  } else if (actionType === ActionType.SAVE_STREAM_CLIP) {
    config.clipDurationSeconds = 30
  } else if (actionType === ActionType.OBS_SOURCE_VISIBLE) {
    config.obsSourceVisible = true
  } else if (actionType === ActionType.OBS_FILTER_ENABLED) {
    config.obsFilterEnabled = true
  } else if (actionType === ActionType.OBS_SET_MUTE) {
    config.obsMuteMode = 'toggle'
  } else if (actionType === ActionType.OBS_SET_VOLUME) {
    config.obsVolumePercent = 80
  } else if (actionType === ActionType.PNGTUBER_EXPRESSION) {
    config.pngtuberDurationMs = 5000
  } else if (actionType === ActionType.OBS_WIDGET_ACTION) {
    config.obsWidgetComponent = 'counter'
    config.obsWidgetActionId = 'counter:increment'
    config.obsWidgetChannel = 'default'
    config.obsWidgetAmount = 1
  } else if (actionType === ActionType.VTS_EXPRESSION) {
    config.vtsExpressionActive = true
  } else if (actionType === ActionType.VTS_ACCESSORY) {
    config.vtsAccessoryVisible = true
  } else if (actionType === ActionType.VTS_POST_PROCESSING) {
    config.vtsPostProcessingEnabled = true
    config.vtsPostProcessingFadeTime = 0.3
  } else if (actionType === ActionType.VTS_PARAM_ADD) {
    config.vtsParamMode = 'add'
    config.vtsParamValue = 0
    config.vtsParamWeight = 1
  }

  return {
    id: makeId('step'),
    kind: 'action',
    enabled: true,
    actionType,
    template: triggerMeta?.defaultTemplate ?? '',
    accountId: 'global',
    config,
  }
}

export function createConditionBranch(label = '条件分支', defaultField = 'user.guardLevel'): ConditionBranch {
  return {
    id: makeId('br'),
    label,
    condition: createDefaultConditionGroup(defaultField),
    steps: [],
  }
}

export function createConditionStep(defaultField = 'user.guardLevel'): ConditionStep {
  return {
    id: makeId('cond'),
    kind: 'condition',
    enabled: true,
    label: '条件分支',
    branches: [createConditionBranch('如果满足', defaultField)],
    elseSteps: [],
  }
}

export function createWaitStep(seconds = 3): WaitStep {
  return {
    id: makeId('wait'),
    kind: 'wait',
    enabled: true,
    seconds,
  }
}

export function createRandomBranch(label = '选项', weight = 1): RandomBranch {
  return {
    id: makeId('rbr'),
    label,
    weight,
    steps: [],
  }
}

export function createRandomStep(): RandomStep {
  return {
    id: makeId('rand'),
    kind: 'random',
    enabled: true,
    label: '权重随机分支',
    branches: [createRandomBranch('选项 A', 70), createRandomBranch('选项 B', 30)],
  }
}

export function createSetVarStep(): SetVarStep {
  return {
    id: makeId('var'),
    kind: 'set_var',
    enabled: true,
    scope: 'runtime',
    key: 'counter',
    operation: 'increment',
    valueType: 'number',
    value: 1,
  }
}

export function createStopStep(): StopStep {
  return {
    id: makeId('stop'),
    kind: 'stop',
    enabled: true,
    stopPropagation: false,
  }
}

export function createRepeatStep(times = 3, intervalSeconds = 0): RepeatStep {
  return {
    id: makeId('rep'),
    kind: 'repeat',
    enabled: true,
    label: '有限重复',
    times: Math.min(MAX_REPEAT_TIMES, Math.max(1, Math.round(times || 1))),
    intervalSeconds: Math.min(MAX_REPEAT_INTERVAL_SECONDS, Math.max(0, Number(intervalSeconds) || 0)),
    steps: [],
  }
}

export function createDefaultPolicy(triggerType: TriggerType): RulePolicy {
  const meta = getTriggerMeta(triggerType)
  const isLifecycle = LIFECYCLE_TRIGGER_TYPES.has(triggerType)
  return {
    onlyDuringLive: meta.defaultOnlyDuringLive,
    pauseInTianXuan: meta.defaultPauseInTianXuan,
    priority: Priority.NORMAL,
    stopPropagation: false,
    cooldownMode: isLifecycle ? 'rule' : 'rule',
    cooldownSeconds: isLifecycle ? 15 : 5,
    preventRepeat: triggerType === TriggerType.GUARD,
    batching: meta.supportsBatching
      ? {
          enabled: false,
          windowMs: 3000,
          maxUsers: 5,
          maxItems: 3,
        }
      : undefined,
    userFilter: meta.hasUser
      ? {
          enabled: false,
          requireMedal: false,
          minMedalLevel: 0,
          requireGuard: false,
        }
      : undefined,
    logicalExpression: '',
  }
}

export function createDefaultRule(triggerType: TriggerType): AutoActionRule {
  const meta = getTriggerMeta(triggerType)
  const triggerConfig: TriggerConfig = {}

  if (triggerType === TriggerType.DANMAKU) {
    triggerConfig.keywords = []
    triggerConfig.keywordMatchType = KeywordMatchType.Contains
    triggerConfig.blockwords = []
    triggerConfig.blockwordMatchType = KeywordMatchType.Contains
  } else if (triggerType === TriggerType.GIFT) {
    triggerConfig.filterMode = 'none'
  } else if (triggerType === TriggerType.ENTER) {
    triggerConfig.filterMode = 'none'
    triggerConfig.enterUserNames = []
  } else if (triggerType === TriggerType.SUPER_CHAT) {
    triggerConfig.scFilterMode = 'none'
  } else if (triggerType === TriggerType.SCHEDULED) {
    triggerConfig.useGlobalTimer = false
    triggerConfig.intervalSeconds = 300
    triggerConfig.schedulingMode = 'random'
  } else if (triggerType === TriggerType.GUARD) {
    triggerConfig.consumeGiftCode = true
    triggerConfig.giftCodeLowStockThreshold = 3
  } else if (triggerType === TriggerType.POINT_REDEEM) {
    triggerConfig.pointIncludeFree = true
  }

  return {
    schemaVersion: 2,
    id: makeId('rule'),
    name: meta.defaultName,
    description: '',
    enabled: true,
    profileId: 'all',
    tags: [],
    triggerType,
    triggerConfig,
    policy: createDefaultPolicy(triggerType),
    steps: [createActionStep(meta.defaultActionType, triggerType)],
  }
}

export function isV2Rule(raw: unknown): raw is AutoActionRule {
  return Boolean(
    raw &&
      typeof raw === 'object' &&
      (raw as Record<string, unknown>).schemaVersion === 2 &&
      Array.isArray((raw as Record<string, unknown>).steps) &&
      typeof (raw as Record<string, unknown>).policy === 'object',
  )
}

function normalizeTriggerType(rawType: unknown): TriggerType {
  if (typeof rawType === 'string' && Object.values(TriggerType).includes(rawType as TriggerType)) {
    return rawType as TriggerType
  }
  return TriggerType.DANMAKU
}

function normalizeActionType(rawType: unknown): ActionType | null {
  if (typeof rawType === 'string' && Object.values(ActionType).includes(rawType as ActionType)) {
    return rawType as ActionType
  }
  return null
}

function sanitizeStepsDepth(steps: FlowStep[], depth = 0): FlowStep[] {
  const out: FlowStep[] = []
  for (const raw of steps) {
    if (!raw || typeof raw !== 'object') continue
    const step = { ...raw, id: raw.id || makeId('step'), enabled: raw.enabled !== false } as FlowStep
    if (step.kind === 'action') {
      const validAction = normalizeActionType(step.actionType)
      if (!validAction) continue
      out.push({
        ...step,
        actionType: validAction,
        accountId: step.accountId || 'global',
        config: { ...step.config },
      })
    } else if (step.kind === 'wait') {
      out.push({ ...step, seconds: Math.max(0, Number(step.seconds) || 0) })
    } else if (step.kind === 'set_var') {
      out.push({
        ...step,
        scope: step.scope === 'persistent' ? 'persistent' : 'runtime',
        key: String(step.key ?? ''),
        operation: step.operation ?? 'set',
        valueType: step.valueType ?? 'string',
      })
    } else if (step.kind === 'stop') {
      out.push({ ...step, stopPropagation: Boolean(step.stopPropagation) })
    } else if (step.kind === 'condition') {
      if (depth >= MAX_FLOW_DEPTH) continue
      out.push({
        ...step,
        branches: (Array.isArray(step.branches) ? step.branches : []).map((br) => ({
          id: br.id || makeId('br'),
          label: br.label || '条件分支',
          condition: br.condition ?? createDefaultConditionGroup(),
          steps: sanitizeStepsDepth(Array.isArray(br.steps) ? br.steps : [], depth + 1),
        })),
        elseSteps: sanitizeStepsDepth(Array.isArray(step.elseSteps) ? step.elseSteps : [], depth + 1),
      })
    } else if (step.kind === 'random') {
      if (depth >= MAX_FLOW_DEPTH) continue
      out.push({
        ...step,
        branches: (Array.isArray(step.branches) ? step.branches : []).map((br) => ({
          id: br.id || makeId('rbr'),
          label: br.label || '选项',
          weight: Math.max(1, Number(br.weight) || 1),
          steps: sanitizeStepsDepth(Array.isArray(br.steps) ? br.steps : [], depth + 1),
        })),
      })
    } else if (step.kind === 'repeat') {
      if (depth >= MAX_FLOW_DEPTH) continue
      out.push({
        ...step,
        times: Math.min(MAX_REPEAT_TIMES, Math.max(1, Math.round(Number(step.times) || 1))),
        intervalSeconds: Math.min(MAX_REPEAT_INTERVAL_SECONDS, Math.max(0, Number(step.intervalSeconds) || 0)),
        steps: sanitizeStepsDepth(Array.isArray(step.steps) ? step.steps : [], depth + 1),
      })
    }
  }
  return out
}

/**
 * 将任意 V1 或不完整的 V2 规则对象无损规范化为 V2 AutoActionRule。
 * 供本地持久化加载、JSON 导入以及 AI 助手草稿导入复用。
 */
export function migrateRuleToV2(raw: unknown): AutoActionRule {
  if (!raw || typeof raw !== 'object') {
    return createDefaultRule(TriggerType.DANMAKU)
  }

  const obj = raw as Record<string, any>
  const triggerType = normalizeTriggerType(obj.triggerType)
  const defaultRule = createDefaultRule(triggerType)

  if (isV2Rule(obj)) {
    const triggerConfig: TriggerConfig = {
      ...defaultRule.triggerConfig,
      ...obj.triggerConfig,
    }
    if (triggerType === TriggerType.ENTER && !triggerConfig.enterUserNames?.length && triggerConfig.filterGiftNames?.length) {
      triggerConfig.enterUserNames = [...triggerConfig.filterGiftNames]
    }

    const policy: RulePolicy = {
      ...defaultRule.policy,
      ...obj.policy,
      priority: Number(obj.policy?.priority ?? Priority.NORMAL) as Priority,
      batching: obj.policy?.batching
        ? { ...defaultRule.policy.batching, ...obj.policy.batching }
        : defaultRule.policy.batching,
      userFilter: obj.policy?.userFilter
        ? { ...defaultRule.policy.userFilter, ...obj.policy.userFilter }
        : defaultRule.policy.userFilter,
    }

    return {
      schemaVersion: 2,
      id: typeof obj.id === 'string' && obj.id ? obj.id : makeId('rule'),
      name: typeof obj.name === 'string' ? obj.name : defaultRule.name,
      description: typeof obj.description === 'string' ? obj.description : '',
      enabled: obj.enabled !== false,
      profileId: typeof obj.profileId === 'string' && obj.profileId ? obj.profileId : 'all',
      tags: Array.isArray(obj.tags) ? obj.tags.map(String) : [],
      triggerType,
      triggerConfig,
      policy,
      steps: sanitizeStepsDepth(obj.steps),
    }
  }

  // --- V1 迁移分支 ---
  const legacyTriggerConfig = (obj.triggerConfig ?? {}) as Record<string, any>
  const legacyActionConfig = (obj.actionConfig ?? {}) as Record<string, any>

  const triggerConfig: TriggerConfig = {
    ...defaultRule.triggerConfig,
    keywords: Array.isArray(legacyTriggerConfig.keywords) ? [...legacyTriggerConfig.keywords] : defaultRule.triggerConfig.keywords,
    keywordMatchType: legacyTriggerConfig.keywordMatchType ?? defaultRule.triggerConfig.keywordMatchType,
    blockwords: Array.isArray(legacyTriggerConfig.blockwords) ? [...legacyTriggerConfig.blockwords] : defaultRule.triggerConfig.blockwords,
    blockwordMatchType: legacyTriggerConfig.blockwordMatchType ?? defaultRule.triggerConfig.blockwordMatchType,
    filterMode: legacyTriggerConfig.filterMode ?? defaultRule.triggerConfig.filterMode,
    filterGiftNames:
      triggerType === TriggerType.GIFT && Array.isArray(legacyTriggerConfig.filterGiftNames)
        ? [...legacyTriggerConfig.filterGiftNames]
        : undefined,
    enterUserNames:
      triggerType === TriggerType.ENTER
        ? Array.isArray(legacyTriggerConfig.enterUserNames)
          ? [...legacyTriggerConfig.enterUserNames]
          : Array.isArray(legacyTriggerConfig.filterGiftNames)
            ? [...legacyTriggerConfig.filterGiftNames]
            : []
        : undefined,
    enterMedalMinLevel: legacyTriggerConfig.enterMedalMinLevel,
    minValue: legacyTriggerConfig.minValue,
    scFilterMode: legacyTriggerConfig.scFilterMode ?? defaultRule.triggerConfig.scFilterMode,
    scMinPrice: legacyTriggerConfig.scMinPrice,
    scMaxPrice: legacyTriggerConfig.scMaxPrice,
    useGlobalTimer: legacyTriggerConfig.useGlobalTimer ?? defaultRule.triggerConfig.useGlobalTimer,
    intervalSeconds: legacyTriggerConfig.intervalSeconds ?? defaultRule.triggerConfig.intervalSeconds,
    schedulingMode: legacyTriggerConfig.schedulingMode ?? defaultRule.triggerConfig.schedulingMode,
    guardLevels: Array.isArray(legacyTriggerConfig.guardLevels) ? [...legacyTriggerConfig.guardLevels] : undefined,
    giftCodes: Array.isArray(legacyTriggerConfig.giftCodes)
      ? legacyTriggerConfig.giftCodes.map((g: any) => ({ level: Number(g.level) || 0, codes: Array.isArray(g.codes) ? [...g.codes] : [] }))
      : undefined,
    consumeGiftCode: legacyTriggerConfig.consumeGiftCode ?? defaultRule.triggerConfig.consumeGiftCode,
    giftCodeLowStockThreshold: defaultRule.triggerConfig.giftCodeLowStockThreshold,
    pointGoodsIds: Array.isArray(legacyTriggerConfig.pointGoodsIds) ? [...legacyTriggerConfig.pointGoodsIds] : undefined,
    pointGoodsNameKeywords: Array.isArray(legacyTriggerConfig.pointGoodsNameKeywords)
      ? [...legacyTriggerConfig.pointGoodsNameKeywords]
      : undefined,
    pointIncludeFree: legacyTriggerConfig.pointIncludeFree ?? defaultRule.triggerConfig.pointIncludeFree,
  }

  const ignoreCooldown = Boolean(obj.ignoreCooldown)
  const cooldownSeconds = Number(legacyActionConfig.cooldownSeconds ?? defaultRule.policy.cooldownSeconds) || 0
  const policy: RulePolicy = {
    ...defaultRule.policy,
    onlyDuringLive:
      legacyTriggerConfig.onlyDuringLive !== undefined
        ? Boolean(legacyTriggerConfig.onlyDuringLive)
        : defaultRule.policy.onlyDuringLive,
    pauseInTianXuan:
      legacyTriggerConfig.ignoreTianXuan !== undefined
        ? Boolean(legacyTriggerConfig.ignoreTianXuan)
        : defaultRule.policy.pauseInTianXuan,
    priority: Number(obj.priority ?? Priority.NORMAL) as Priority,
    stopPropagation: false,
    cooldownMode: ignoreCooldown || cooldownSeconds <= 0 ? 'none' : 'rule',
    cooldownSeconds: ignoreCooldown ? 0 : cooldownSeconds,
    preventRepeat:
      legacyTriggerConfig.preventRepeat !== undefined
        ? Boolean(legacyTriggerConfig.preventRepeat)
        : legacyActionConfig.preventRepeat !== undefined
          ? Boolean(legacyActionConfig.preventRepeat)
          : defaultRule.policy.preventRepeat,
    userFilter: defaultRule.policy.userFilter
      ? {
          enabled: Boolean(legacyTriggerConfig.userFilterEnabled),
          requireMedal: Boolean(legacyTriggerConfig.requireMedal),
          minMedalLevel: 0,
          requireGuard: Boolean(legacyTriggerConfig.requireCaptain),
        }
      : undefined,
    logicalExpression: typeof obj.logicalExpression === 'string' ? obj.logicalExpression : '',
  }

  const steps: FlowStep[] = []
  const delaySeconds = Number(legacyActionConfig.delaySeconds ?? 0) || 0
  if (delaySeconds > 0) {
    steps.push(createWaitStep(delaySeconds))
  }

  const actionType =
    obj.actionType === undefined && typeof obj.template === 'string'
      ? ActionType.SEND_DANMAKU
      : normalizeActionType(obj.actionType)
  if (actionType) {
    const cleanConfig: ActionStepConfig = { ...legacyActionConfig }
    delete (cleanConfig as Record<string, unknown>).delaySeconds
    delete (cleanConfig as Record<string, unknown>).cooldownSeconds
    delete (cleanConfig as Record<string, unknown>).maxUsersPerMsg
    delete (cleanConfig as Record<string, unknown>).maxItemsPerUser

    if (triggerType === TriggerType.SCHEDULED && triggerConfig.schedulingMode) {
      cleanConfig.templateMode = triggerConfig.schedulingMode
    }

    steps.push({
      id: makeId('step'),
      kind: 'action',
      enabled: true,
      actionType,
      template: typeof obj.template === 'string' ? obj.template : '',
      accountId: 'global',
      config: cleanConfig,
    })
  }

  return {
    schemaVersion: 2,
    id: typeof obj.id === 'string' && obj.id ? obj.id : makeId('rule'),
    name: typeof obj.name === 'string' ? obj.name : defaultRule.name,
    description: typeof obj.description === 'string' ? obj.description : '',
    enabled: obj.enabled !== false,
    profileId: 'all',
    tags: [],
    triggerType,
    triggerConfig,
    policy,
    steps,
  }
}

export function migrateRulesList(rawList: unknown[]): { rules: AutoActionRule[]; migrated: boolean } {
  let migrated = false
  const rules = (Array.isArray(rawList) ? rawList : []).map((item) => {
    if (!isV2Rule(item)) migrated = true
    return migrateRuleToV2(item)
  })
  return { rules, migrated }
}

/**
 * 将旧版 CheckInConfig（含早鸟与重复签到回复）迁移为标准 V2 规则：
 * - 1 条 CHECK_IN_SUCCESS 规则（若开启早鸟则自动生成 live.elapsedMinutes <= 30 条件分支）
 * - 1 条 CHECK_IN_DUPLICATE 规则
 */
export function migrateLegacyCheckInToRules(legacyConfig: {
  sendReply?: boolean
  successAction?: unknown
  cooldownAction?: unknown
  earlyBird?: { enabled?: boolean; successAction?: unknown }
}): AutoActionRule[] {
  const sendReply = legacyConfig.sendReply !== false
  const migratedSuccess = legacyConfig.successAction ? migrateRuleToV2(legacyConfig.successAction) : null
  const migratedEarly = legacyConfig.earlyBird?.successAction ? migrateRuleToV2(legacyConfig.earlyBird.successAction) : null
  const migratedDup = legacyConfig.cooldownAction ? migrateRuleToV2(legacyConfig.cooldownAction) : null

  const successRule = createDefaultRule(TriggerType.CHECK_IN_SUCCESS)
  successRule.name = '签到成功回复'
  successRule.enabled = sendReply
  if (legacyConfig.earlyBird?.enabled && migratedEarly?.steps.length) {
    const condStep = createConditionStep('live.elapsedMinutes')
    condStep.label = '开播 30 分钟内早鸟分支'
    condStep.branches = [
      {
        id: makeId('br'),
        label: '早鸟签到（开播 30 分钟内）',
        condition: {
          mode: 'visual',
          combinator: 'and',
          rules: [
            { id: makeId('pred'), field: 'live.isLive', operator: 'is_true' },
            { id: makeId('pred'), field: 'live.elapsedMinutes', operator: 'lte', value: 30 },
          ],
        },
        steps: migratedEarly.steps,
      },
    ]
    condStep.elseSteps = migratedSuccess?.steps.length ? migratedSuccess.steps : successRule.steps
    successRule.steps = [condStep]
  } else if (migratedSuccess?.steps.length) {
    successRule.steps = migratedSuccess.steps
  }

  const dupRule = createDefaultRule(TriggerType.CHECK_IN_DUPLICATE)
  dupRule.name = '重复签到提醒'
  dupRule.enabled = sendReply
  if (migratedDup?.steps.length) {
    dupRule.steps = migratedDup.steps
  }

  return [successRule, dupRule]
}

/** 深度克隆一条规则并重写全部节点 ID */
export function cloneRule(source: AutoActionRule, suffix = ' (副本)'): AutoActionRule {
  const copy = JSON.parse(JSON.stringify(source)) as AutoActionRule
  copy.id = makeId('rule')
  copy.name = `${source.name || '未命名规则'}${suffix}`
  copy.enabled = false

  const reid = (steps: FlowStep[]) => {
    for (const step of steps) {
      step.id = makeId(step.kind)
      if (step.kind === 'condition') {
        for (const br of step.branches) {
          br.id = makeId('br')
          for (const pred of br.condition.rules) pred.id = makeId('pred')
          reid(br.steps)
        }
        reid(step.elseSteps)
      } else if (step.kind === 'random') {
        for (const br of step.branches) {
          br.id = makeId('rbr')
          reid(br.steps)
        }
      } else if (step.kind === 'repeat') {
        reid(step.steps)
      }
    }
  }
  reid(copy.steps)
  return copy
}

/** 批量合并导入规则时，同步重映射包内 CALL_RULE 的 targetRuleId 引用 */
export function remapCallRuleTargets(steps: FlowStep[], ruleIdMap: ReadonlyMap<string, string>) {
  for (const step of steps) {
    if (step.kind === 'action' && step.actionType === ActionType.CALL_RULE) {
      const oldId = step.config.targetRuleId?.trim()
      if (oldId && ruleIdMap.has(oldId)) {
        step.config.targetRuleId = ruleIdMap.get(oldId)
      }
    } else if (step.kind === 'condition') {
      for (const br of step.branches) remapCallRuleTargets(br.steps, ruleIdMap)
      remapCallRuleTargets(step.elseSteps, ruleIdMap)
    } else if (step.kind === 'random') {
      for (const br of step.branches) remapCallRuleTargets(br.steps, ruleIdMap)
    } else if (step.kind === 'repeat') {
      remapCallRuleTargets(step.steps, ruleIdMap)
    }
  }
}
