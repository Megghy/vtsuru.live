// V2 自动操作核心流引擎：统一触发过滤、正则捕获/指令解析、冷却与聚合、控制流执行与轨迹追踪

import { unref, type MaybeRef } from 'vue'

import type { EventModel } from '@/api/client-types'
import { sendCustomClientNotification } from '@/apps/client/data/notification'

import { evaluateConditionGroup, summarizeConditionGroup } from './conditionEvaluator'
import { evaluateTemplateExpressions } from './expressionEvaluator'
import { MAX_CALL_RULE_DEPTH, MAX_FLOW_DEPTH, MAX_REPEAT_INTERVAL_SECONDS, MAX_REPEAT_TIMES } from './migration'
import { getActionMeta } from './registry'
import type { ExecuteActionHandlers } from './stepExecutor'
import { executeActionStep, previewActionStep, sleepCancellable } from './stepExecutor'
import type {
  AutoActionRule,
  ExecutionContext,
  FlowStep,
  RuleExecutionResult,
  RuntimeState,
  SetVarStep,
  StepTrace,
} from './types'
import { ActionType, KeywordMatchType, Priority, TriggerType } from './types'
import { buildExecutionContext, evaluateExpression, validateLogicalExpression } from './utils'

export interface DanmakuMatchResult {
  matched: boolean
  matchGroups?: Record<string, string>
  cmd?: { name: string; args: string; arg1: string; arg2: string; list: string[] }
}

export function matchKeywordWithDetails(
  text: string,
  keyword: string,
  matchType: KeywordMatchType = KeywordMatchType.Contains,
): DanmakuMatchResult {
  switch (matchType) {
    case KeywordMatchType.Full:
      return { matched: text === keyword }
    case KeywordMatchType.Contains:
      return { matched: text.includes(keyword) }
    case KeywordMatchType.Prefix: {
      if (!keyword) return { matched: false }
      if (text === keyword) {
        return { matched: true, cmd: { name: keyword, args: '', arg1: '', arg2: '', list: [] } }
      }
      if (text.startsWith(`${keyword} `) || text.startsWith(`${keyword}\t`) || text.startsWith(keyword)) {
        const rest = text.slice(keyword.length).trim()
        const list = rest ? rest.split(/\s+/) : []
        return {
          matched: true,
          cmd: {
            name: keyword,
            args: rest,
            arg1: list[0] ?? '',
            arg2: list[1] ?? '',
            list,
          },
        }
      }
      return { matched: false }
    }
    case KeywordMatchType.Regex: {
      try {
        const regex = new RegExp(keyword)
        const m = text.match(regex)
        if (!m) return { matched: false }
        const groups: Record<string, string> = {}
        for (let i = 0; i < m.length; i++) {
          groups[String(i)] = m[i] ?? ''
        }
        if (m.groups) {
          for (const [k, v] of Object.entries(m.groups)) {
            groups[k] = v ?? ''
          }
        }
        return { matched: true, matchGroups: groups }
      } catch {
        return { matched: false }
      }
    }
    default:
      return { matched: text.includes(keyword) }
  }
}

export function matchDanmakuRule(rule: AutoActionRule, message: string): DanmakuMatchResult {
  const kws = rule.triggerConfig.keywords?.filter(Boolean) ?? []
  if (kws.length === 0) return { matched: false }

  const matchType = rule.triggerConfig.keywordMatchType || KeywordMatchType.Contains
  let matchedResult: DanmakuMatchResult | null = null
  for (const kw of kws) {
    const res = matchKeywordWithDetails(message, kw, matchType)
    if (res.matched) {
      matchedResult = res
      break
    }
  }
  if (!matchedResult) return { matched: false }

  const blockType = rule.triggerConfig.blockwordMatchType || KeywordMatchType.Contains
  const blocked = (rule.triggerConfig.blockwords ?? []).some((bw) => matchKeywordWithDetails(message, bw, blockType).matched)
  if (blocked) return { matched: false }

  return matchedResult
}

export function matchGiftRule(rule: AutoActionRule, event: EventModel): boolean {
  const giftName = event.msg
  const rawPrice = event.price || 0
  const giftValue = Math.abs(rawPrice)
  const { filterMode, filterGiftNames, minValue, maxValue } = rule.triggerConfig

  if (filterMode === 'free' && rawPrice <= 0) return false
  if (filterMode === 'blacklist' && filterGiftNames?.includes(giftName)) return false
  if (filterMode === 'whitelist' && !filterGiftNames?.includes(giftName)) return false
  if (filterMode === 'value') {
    if (minValue !== undefined && giftValue < minValue) return false
    if (maxValue !== undefined && maxValue > 0 && giftValue > maxValue) return false
  } else if (filterMode !== 'none' && minValue && giftValue < minValue) {
    return false
  }
  return true
}

export function matchEnterRule(rule: AutoActionRule, event: EventModel): boolean {
  const { filterMode, enterUserNames, filterGiftNames, enterMedalMinLevel } = rule.triggerConfig
  const nameList = enterUserNames?.length ? enterUserNames : filterGiftNames ?? []
  switch (filterMode) {
    case 'blacklist':
      return !nameList.includes(event.uname)
    case 'whitelist':
      return nameList.includes(event.uname)
    case 'guard':
      return (event.guard_level || 0) > 0
    case 'medal':
      return Boolean(event.fans_medal_wearing_status) && (event.fans_medal_level || 0) >= (enterMedalMinLevel || 0)
    default:
      return true
  }
}

export function matchGuardRule(rule: AutoActionRule, event: { guard_level?: number } | null): boolean {
  const levels = rule.triggerConfig.guardLevels
  if (!levels || levels.length === 0) return true
  const level = event?.guard_level
  return level !== undefined && levels.includes(level)
}

export function matchSuperChatRule(rule: AutoActionRule, event: EventModel): boolean {
  if (rule.triggerConfig.scFilterMode !== 'price') return true
  const price = event.price || 0
  const minPrice = rule.triggerConfig.scMinPrice ?? 0
  const maxPrice = rule.triggerConfig.scMaxPrice
  if (price < minPrice) return false
  if (maxPrice !== undefined && maxPrice > 0 && price > maxPrice) return false
  return true
}

export function matchPointRedeemRule(
  rule: AutoActionRule,
  order: { goodsId: number; goodsName: string; isFree: boolean },
): boolean {
  const cfg = rule.triggerConfig
  if (cfg.pointIncludeFree === false && order.isFree) return false
  if (cfg.pointGoodsIds?.length && !cfg.pointGoodsIds.includes(order.goodsId)) return false
  if (cfg.pointGoodsNameKeywords?.length) {
    const lowerName = order.goodsName.toLowerCase()
    const hit = cfg.pointGoodsNameKeywords.some((kw) => kw.trim() && lowerName.includes(kw.trim().toLowerCase()))
    if (!hit) return false
  }
  return true
}

export function pickGuardGiftCodeFromRule(
  rule: AutoActionRule,
  guardLevel: number | undefined,
): { code: string; level: number; remaining: number } | null {
  const giftCodes = rule.triggerConfig.giftCodes
  if (!giftCodes || giftCodes.length === 0 || guardLevel === undefined) return null

  const entry = giftCodes.find((gc) => gc.level === guardLevel && gc.codes.length > 0) ?? giftCodes.find((gc) => gc.level === 0 && gc.codes.length > 0)
  if (!entry || entry.codes.length === 0) return null

  const idx = Math.floor(Math.random() * entry.codes.length)
  return { code: entry.codes[idx], level: entry.level, remaining: entry.codes.length }
}

export function consumeGuardGiftCode(rule: AutoActionRule, context: ExecutionContext) {
  if (!rule.triggerConfig.consumeGiftCode) return
  const selected = context.variables.guard?.selectedGiftCode as { code: string; level: number } | undefined
  if (!selected || !Array.isArray(rule.triggerConfig.giftCodes)) return

  const entry = rule.triggerConfig.giftCodes.find((gc) => gc.level === selected.level)
  if (!entry) return
  const idx = entry.codes.indexOf(selected.code)
  if (idx === -1) return

  entry.codes.splice(idx, 1)
  const remaining = entry.codes.length
  const threshold = rule.triggerConfig.giftCodeLowStockThreshold ?? 3
  if (threshold > 0 && remaining <= threshold) {
    void sendCustomClientNotification({
      title: '上舰礼品码库存预警',
      body: `规则「${rule.name || '未命名'}」剩余礼品码仅 ${remaining} 个，请及时补充。`,
      showDesktop: true,
      showToast: true,
      toastLevel: remaining === 0 ? 'error' : 'warning',
      playSound: true,
      soundPreset: 'alert',
    })
  }
}

export function checkRuleUserFilter(rule: AutoActionRule, event: EventModel): boolean {
  const uf = rule.policy.userFilter
  if (!uf?.enabled) return true
  if (uf.requireMedal) {
    if (!event.fans_medal_wearing_status) return false
    if ((uf.minMedalLevel ?? 0) > 0 && (event.fans_medal_level ?? 0) < uf.minMedalLevel) return false
  }
  if (uf.requireGuard && !(event.guard_level && event.guard_level > 0)) return false
  return true
}

export function getUserKey(event: EventModel | null | undefined): string {
  if (!event) return ''
  if (event.uid) return String(event.uid)
  return event.ouid || event.uname || ''
}

export function checkRuleCooldown(rule: AutoActionRule, event: EventModel | null, runtimeState: RuntimeState): boolean {
  const { cooldownMode, cooldownSeconds } = rule.policy
  if (cooldownMode === 'none' || !cooldownSeconds || cooldownSeconds <= 0) return true
  const now = Date.now()
  const cooldownMs = cooldownSeconds * 1000

  if (cooldownMode === 'user') {
    const key = getUserKey(event)
    if (!key) return true
    const last = runtimeState.lastUserExecutionTime[rule.id]?.[key] ?? 0
    return now - last >= cooldownMs
  }

  const last = runtimeState.lastExecutionTime[rule.id] ?? 0
  return now - last >= cooldownMs
}

export function recordRuleExecutionCooldown(rule: AutoActionRule, event: EventModel | null, runtimeState: RuntimeState) {
  const now = Date.now()
  runtimeState.lastExecutionTime[rule.id] = now
  if (rule.policy.cooldownMode === 'user') {
    const key = getUserKey(event)
    if (key) {
      const userMap = (runtimeState.lastUserExecutionTime[rule.id] ??= {})
      userMap[key] = now
      const keys = Object.keys(userMap)
      if (keys.length > 200) {
        const expireMs = Math.max(1000, (rule.policy.cooldownSeconds || 0) * 1000)
        for (const k of keys) {
          if (now - userMap[k] >= expireMs) {
            delete userMap[k]
          }
        }
      }
    }
  }
  runtimeState.sessionHitCounts[rule.id] = (runtimeState.sessionHitCounts[rule.id] ?? 0) + 1
}

export function checkAndMarkRepeat(rule: AutoActionRule, event: EventModel | null, runtimeState: RuntimeState, mark: boolean): boolean {
  if (!rule.policy.preventRepeat) return true
  const key = getUserKey(event)
  if (!key) return true
  if (runtimeState.sentActionUsers[rule.id]?.has(key)) return false
  if (mark) {
    runtimeState.sentActionUsers[rule.id] ??= new Set()
    runtimeState.sentActionUsers[rule.id].add(key)
  }
  return true
}

export function filterActiveRules(
  rules: AutoActionRule[],
  triggerType: TriggerType,
  options: {
    isLive: MaybeRef<boolean>
    isTianXuanActive?: MaybeRef<boolean>
    enabledTriggerTypes?: MaybeRef<Record<TriggerType, boolean>>
    activeProfileId?: MaybeRef<string | null>
    globalPaused?: MaybeRef<boolean>
    isTest?: boolean
  },
): AutoActionRule[] {
  if (!options.isTest && unref(options.globalPaused)) return []
  const enabledMap = unref(options.enabledTriggerTypes)
  if (!options.isTest && enabledMap && enabledMap[triggerType] === false) {
    return []
  }

  const isLiveVal = Boolean(unref(options.isLive))
  const isTianXuanVal = Boolean(unref(options.isTianXuanActive))
  const profileId = unref(options.activeProfileId) || 'all'
  return rules
    .filter((rule) => {
      if (rule.triggerType !== triggerType || !rule.enabled) return false
      if (!options.isTest && profileId !== 'all' && rule.profileId && rule.profileId !== 'all' && rule.profileId !== profileId) {
        return false
      }
      if (options.isTest) return true
      if (rule.policy.onlyDuringLive && !isLiveVal) return false
      if (isTianXuanVal && rule.policy.pauseInTianXuan) return false
      return true
    })
    .toSorted((a, b) => Number(a.policy.priority ?? Priority.NORMAL) - Number(b.policy.priority ?? Priority.NORMAL))
}

async function executeSetVarStep(step: SetVarStep, context: ExecutionContext): Promise<string> {
  const key = step.key.trim()
  if (!key) throw new Error('变量名不能为空')

  if (step.operation === 'delete') {
    if (step.scope === 'persistent') await context.removeStorageData(key)
    else context.removeData(key)
    return `删除${step.scope === 'persistent' ? '持久' : '临时'}变量 ${key}`
  }

  if (step.operation === 'increment') {
    const delta = Number(step.value ?? 1) || 1
    const current =
      step.scope === 'persistent'
        ? Number((await context.getStorageData(key, 0)) ?? 0)
        : Number(context.getData(key, 0) ?? 0)
    const next = (Number.isFinite(current) ? current : 0) + delta
    if (step.scope === 'persistent') await context.setStorageData(key, next)
    else context.setData(key, next)
    return `${key} = ${next} (${delta >= 0 ? `+${delta}` : delta})`
  }

  let nextVal: unknown = step.value
  if (step.valueType === 'number') {
    nextVal = Number(step.value ?? 0) || 0
  } else if (step.valueType === 'boolean') {
    nextVal = step.value === true || step.value === 'true'
  } else if (step.valueType === 'template') {
    nextVal = evaluateTemplateExpressions(String(step.value ?? ''), context)
  } else {
    nextVal = String(step.value ?? '')
  }

  if (step.scope === 'persistent') await context.setStorageData(key, nextVal)
  else context.setData(key, nextVal)
  return `${key} = ${JSON.stringify(nextVal)}`
}

const MAX_TOTAL_EXECUTION_STEPS = 200

interface FlowExecutionBudget {
  executedSteps: number
  cancelled: boolean
  budgetExceeded: boolean
}

interface FlowExecutionState {
  stopped: boolean
  stoppedPropagation: boolean
  renderedText?: string
  hasError?: string
}

async function runStepsRecursive(
  steps: FlowStep[],
  params: {
    rule: AutoActionRule
    context: ExecutionContext
    roomId: number
    runtimeState: RuntimeState
    handlers: ExecuteActionHandlers
    dryRun: boolean
    isTest: boolean
    depth: number
    callDepth: number
    visitedRuleIds: Set<string>
    state: FlowExecutionState
    budget: FlowExecutionBudget
  },
): Promise<StepTrace[]> {
  const traces: StepTrace[] = []
  const { rule, context, roomId, runtimeState, handlers, dryRun, isTest, depth, callDepth, visitedRuleIds, state, budget } = params

  for (const step of steps) {
    if (state.stopped || budget.cancelled) {
      state.stopped = true
      break
    }
    if (!step.enabled) {
      traces.push({
        stepId: step.id,
        kind: step.kind,
        label: step.label || step.kind,
        status: 'skipped',
        detail: '步骤已禁用',
      })
      continue
    }

    if (budget.executedSteps >= MAX_TOTAL_EXECUTION_STEPS) {
      if (!budget.budgetExceeded) {
        budget.budgetExceeded = true
        const err = `超过单次触发最大总步骤预算 (${MAX_TOTAL_EXECUTION_STEPS})，已中止执行以防死循环`
        if (!state.hasError) state.hasError = err
        traces.push({
          stepId: step.id,
          kind: step.kind,
          label: step.label || step.kind,
          status: 'failed',
          error: err,
        })
      }
      budget.cancelled = true
      state.stopped = true
      break
    }
    budget.executedSteps++

    const startedAt = Date.now()

    if (step.kind === 'wait') {
      const sec = Math.max(0, Number(step.seconds) || 0)
      if (!dryRun && sec > 0) {
        const completed = await sleepCancellable(sec)
        if (!completed) {
          budget.cancelled = true
          state.stopped = true
          traces.push({
            stepId: step.id,
            kind: 'wait',
            label: step.label || `等待 ${sec} 秒`,
            status: 'stopped',
            detail: '等待已被中止',
            durationMs: Date.now() - startedAt,
          })
          break
        }
      }
      traces.push({
        stepId: step.id,
        kind: 'wait',
        label: step.label || `等待 ${sec} 秒`,
        status: dryRun ? 'preview' : 'executed',
        detail: dryRun ? `模拟跳过 ${sec}s 等待` : `已等待 ${sec}s`,
        durationMs: Date.now() - startedAt,
      })
      continue
    }

    if (step.kind === 'set_var') {
      try {
        const detail = await executeSetVarStep(step, context)
        traces.push({
          stepId: step.id,
          kind: 'set_var',
          label: step.label || `变量 ${step.key}`,
          status: dryRun ? 'preview' : 'executed',
          detail,
          durationMs: Date.now() - startedAt,
        })
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        traces.push({
          stepId: step.id,
          kind: 'set_var',
          label: step.label || `变量 ${step.key}`,
          status: 'failed',
          error: msg,
        })
      }
      continue
    }

    if (step.kind === 'stop') {
      state.stopped = true
      if (step.stopPropagation) state.stoppedPropagation = true
      traces.push({
        stepId: step.id,
        kind: 'stop',
        label: step.label || '终止执行',
        status: 'stopped',
        detail: step.stopPropagation ? '终止本规则并阻断后续低优先级规则' : '终止当前规则剩余步骤',
      })
      break
    }

    if (step.kind === 'condition') {
      if (depth >= MAX_FLOW_DEPTH) {
        traces.push({
          stepId: step.id,
          kind: 'condition',
          label: step.label || '条件分支',
          status: 'skipped',
          detail: `超过最大嵌套深度 (${MAX_FLOW_DEPTH})`,
        })
        continue
      }

      let matchedBranchLabel: string | null = null
      let matchedBranchId: string | undefined
      let childTraces: StepTrace[] = []
      for (const br of step.branches) {
        const ok = await evaluateConditionGroup(br.condition, context)
        if (ok) {
          matchedBranchLabel = `${br.label || '条件分支'}（${summarizeConditionGroup(br.condition)}）`
          matchedBranchId = br.id
          childTraces = await runStepsRecursive(br.steps, { ...params, depth: depth + 1 })
          break
        }
      }

      if (matchedBranchLabel === null) {
        if (step.elseSteps.length > 0) {
          matchedBranchLabel = '否则（Else）'
          matchedBranchId = '__else__'
          childTraces = await runStepsRecursive(step.elseSteps, { ...params, depth: depth + 1 })
        } else {
          matchedBranchLabel = '所有分支均未命中'
        }
      }

      traces.push({
        stepId: step.id,
        kind: 'condition',
        label: step.label || '条件分支',
        status: matchedBranchLabel === '所有分支均未命中' ? 'skipped' : 'branch_matched',
        detail: matchedBranchLabel,
        matchedBranchId,
        children: childTraces,
        durationMs: Date.now() - startedAt,
      })
      continue
    }

    if (step.kind === 'random') {
      if (depth >= MAX_FLOW_DEPTH || step.branches.length === 0) {
        traces.push({
          stepId: step.id,
          kind: 'random',
          label: step.label || '随机分支',
          status: 'skipped',
          detail: step.branches.length === 0 ? '无可用分支' : `超过最大嵌套深度 (${MAX_FLOW_DEPTH})`,
        })
        continue
      }
      const totalWeight = step.branches.reduce((sum, b) => sum + Math.max(1, Number(b.weight) || 1), 0)
      let roll = Math.random() * totalWeight
      let picked = step.branches[0]
      for (const br of step.branches) {
        roll -= Math.max(1, Number(br.weight) || 1)
        if (roll <= 0) {
          picked = br
          break
        }
      }
      const prob = Math.round(((Math.max(1, Number(picked.weight) || 1)) / totalWeight) * 100)
      const childTraces = await runStepsRecursive(picked.steps, { ...params, depth: depth + 1 })
      traces.push({
        stepId: step.id,
        kind: 'random',
        label: step.label || '权重随机分支',
        status: 'branch_matched',
        detail: `命中「${picked.label || '分支'}」（权重 ${prob}%）`,
        matchedBranchId: picked.id,
        children: childTraces,
        durationMs: Date.now() - startedAt,
      })
      continue
    }

    if (step.kind === 'repeat') {
      if (depth >= MAX_FLOW_DEPTH) {
        traces.push({
          stepId: step.id,
          kind: 'repeat',
          label: step.label || '有限重复',
          status: 'skipped',
          detail: `超过最大嵌套深度 (${MAX_FLOW_DEPTH})`,
        })
        continue
      }

      const times = Math.min(MAX_REPEAT_TIMES, Math.max(1, Math.round(Number(step.times) || 1)))
      const intervalSec = Math.min(MAX_REPEAT_INTERVAL_SECONDS, Math.max(0, Number(step.intervalSeconds) || 0))
      const allChildren: StepTrace[] = []
      const prevLoopIndex = context.getData('loopIndex')
      const prevLoopCount = context.getData('loopCount')
      let executedIterations = 0
      let cancelledByWait = false

      try {
        for (let i = 1; i <= times; i++) {
          if (state.stopped || budget.cancelled) {
            state.stopped = true
            break
          }
          context.setData('loopIndex', i)
          context.setData('loopCount', times)
          executedIterations = i
          const iterTraces = await runStepsRecursive(step.steps, { ...params, depth: depth + 1 })
          allChildren.push(...iterTraces)
          if (state.stopped || budget.cancelled) {
            state.stopped = true
            break
          }
          if (i < times && intervalSec > 0 && !dryRun) {
            const completed = await sleepCancellable(intervalSec)
            if (!completed) {
              budget.cancelled = true
              state.stopped = true
              cancelledByWait = true
              break
            }
          }
        }
      } finally {
        if (prevLoopIndex === undefined) context.removeData('loopIndex')
        else context.setData('loopIndex', prevLoopIndex)
        if (prevLoopCount === undefined) context.removeData('loopCount')
        else context.setData('loopCount', prevLoopCount)
      }

      traces.push({
        stepId: step.id,
        kind: 'repeat',
        label: step.label || `重复 ${times} 次`,
        status: state.stopped ? 'stopped' : dryRun ? 'preview' : 'executed',
        detail: cancelledByWait
          ? `已执行 ${executedIterations}/${times} 次（间隔等待已中止）`
          : state.stopped
            ? `已执行 ${executedIterations}/${times} 次（提前终止）`
            : intervalSec > 0
              ? `重复 ${executedIterations}/${times} 次（间隔 ${intervalSec}s）`
              : `重复 ${executedIterations}/${times} 次`,
        children: allChildren,
        durationMs: Date.now() - startedAt,
      })
      continue
    }

    // --- 具体动作节点 ---
    const meta = getActionMeta(step.actionType)

    // 跨规则子流程调用（含循环检测、最大深度与共享步数预算/全局取消传播）
    if (step.actionType === ActionType.CALL_RULE) {
      const recordCallRuleFailure = (err: string) => {
        if (!state.hasError) state.hasError = err
        traces.push({
          stepId: step.id,
          kind: 'action',
          actionType: ActionType.CALL_RULE,
          label: step.label || meta.label,
          status: 'failed',
          error: err,
          durationMs: Date.now() - startedAt,
        })
      }

      const targetId = step.config.targetRuleId?.trim()
      if (!targetId) {
        recordCallRuleFailure('未选择要调用的目标规则')
        continue
      }
      if (callDepth >= MAX_CALL_RULE_DEPTH) {
        recordCallRuleFailure(`超过最大规则嵌套调用深度 (${MAX_CALL_RULE_DEPTH})`)
        continue
      }
      if (visitedRuleIds.has(targetId)) {
        recordCallRuleFailure('检测到循环调用规则，已拦截以防止死循环')
        continue
      }

      const targetRule = handlers.resolveRuleById?.(targetId)
      if (!targetRule) {
        recordCallRuleFailure(`目标规则不存在或已被删除 (${targetId})`)
        continue
      }

      if (!targetRule.enabled && step.config.callRuleRespectEnabled !== false) {
        traces.push({
          stepId: step.id,
          kind: 'action',
          actionType: ActionType.CALL_RULE,
          label: step.label || `调用：${targetRule.name}`,
          status: 'skipped',
          detail: `目标规则「${targetRule.name}」已停用`,
          durationMs: Date.now() - startedAt,
        })
        continue
      }

      const childState: FlowExecutionState = {
        stopped: false,
        stoppedPropagation: false,
      }
      const nextVisited = new Set(visitedRuleIds)
      nextVisited.add(targetRule.id)

      const childTraces = await runStepsRecursive(targetRule.steps, {
        ...params,
        rule: targetRule,
        depth: 0,
        callDepth: callDepth + 1,
        visitedRuleIds: nextVisited,
        state: childState,
      })

      if (childState.renderedText && !state.renderedText) state.renderedText = childState.renderedText
      if (childState.hasError && !state.hasError) state.hasError = childState.hasError
      if (childState.stoppedPropagation) state.stoppedPropagation = true
      if (budget.cancelled) state.stopped = true

      traces.push({
        stepId: step.id,
        kind: 'action',
        actionType: ActionType.CALL_RULE,
        label: step.label || `调用：${targetRule.name}`,
        status: childState.hasError
          ? 'failed'
          : budget.cancelled
            ? 'stopped'
            : dryRun
              ? 'preview'
              : 'executed',
        detail: budget.cancelled && !childState.hasError
          ? `调用「${targetRule.name}」已被中止`
          : `已调用「${targetRule.name}」（${childTraces.length} 步）`,
        error: childState.hasError,
        children: childTraces,
        durationMs: Date.now() - startedAt,
      })
      if (budget.cancelled) break
      continue
    }
    if (dryRun) {
      const preview = previewActionStep(rule, step, context)
      if (preview.ok && preview.preview && !state.renderedText) {
        state.renderedText = preview.preview
      }
      traces.push({
        stepId: step.id,
        kind: 'action',
        actionType: step.actionType,
        label: step.label || meta.label,
        status: preview.ok ? 'preview' : 'failed',
        detail: preview.preview,
        error: preview.reason,
      })
      if (!preview.ok && !state.hasError) state.hasError = preview.reason
    } else {
      const res = await executeActionStep({
        rule,
        step,
        context,
        roomId,
        runtimeState,
        handlers,
        isTest,
        onGuardPrivateMsgSent: (r, ctx) => consumeGuardGiftCode(r, ctx),
      })
      if (res.summary && !state.renderedText) state.renderedText = res.summary
      if (!res.ok && res.error && !state.hasError) state.hasError = res.error
      traces.push({
        stepId: step.id,
        kind: 'action',
        actionType: step.actionType,
        label: step.label || meta.label,
        status: res.ok ? 'executed' : 'failed',
        detail: res.summary,
        error: res.error,
        durationMs: Date.now() - startedAt,
      })
    }
  }

  return traces
}

/**
 * 构建连击/多人聚合上下文变量（batch + 合并后的 gift 计数）
 */
function buildBatchContextVars(
  triggerType: TriggerType,
  events: EventModel[],
  maxUsers: number,
  maxItems: number,
): Record<string, unknown> {
  const uniqueNames = Array.from(new Set(events.map((e) => e.uname).filter(Boolean)))
  const shownNames = uniqueNames.slice(0, maxUsers)
  const userNamesStr =
    uniqueNames.length > maxUsers ? `${shownNames.join('、')} 等 ${uniqueNames.length} 人` : shownNames.join('、')

  const result: Record<string, unknown> = {
    batch: {
      userNames: userNamesStr,
      userCount: uniqueNames.length,
      eventCount: events.length,
      summary: userNamesStr,
    },
  }

  if (triggerType === TriggerType.GIFT) {
    const giftMap = new Map<string, { count: number; totalPrice: number }>()
    let grandTotalPrice = 0
    let grandCount = 0
    for (const ev of events) {
      const name = ev.msg || '礼物'
      const cnt = ev.num || 1
      const price = ev.price || 0
      const entry = giftMap.get(name) ?? { count: 0, totalPrice: 0 }
      entry.count += cnt
      entry.totalPrice += price
      giftMap.set(name, entry)
      grandTotalPrice += price
      grandCount += cnt
    }
    const items = Array.from(giftMap.entries())
    const shownItems = items.slice(0, maxItems).map(([name, info]) => `${info.count}个${name}`)
    const summaryStr = items.length > maxItems ? `${shownItems.join('、')} 等` : shownItems.join('、')
    ;(result.batch as Record<string, unknown>).summary = summaryStr
    const lastEv = events[events.length - 1]
    result.gift = {
      name: lastEv?.msg || '礼物',
      count: grandCount,
      price: grandCount > 0 ? grandTotalPrice / grandCount : grandTotalPrice,
      totalPrice: grandTotalPrice,
      summary: summaryStr,
    }
  }

  return result
}

export interface RunSingleRuleOptions {
  event: EventModel | null
  roomId: number
  runtimeState: RuntimeState
  handlers: ExecuteActionHandlers
  extraVars?: Record<string, unknown>
  dryRun?: boolean
  isTest?: boolean
  skipTriggerCheck?: boolean
  skipPolicyCheck?: boolean
  skipUserFilters?: boolean
}

/**
 * 执行单条 V2 规则（既用于真实触发，也用于沙盒 Dry-Run 测试）
 */
export async function executeSingleRule(
  rule: AutoActionRule,
  options: RunSingleRuleOptions,
): Promise<RuleExecutionResult> {
  const { event, roomId, runtimeState, handlers, dryRun = false, isTest = false } = options
  const mergedExtraVars: Record<string, unknown> = { ...options.extraVars }

  // 1. 触发专属条件过滤
  if (!options.skipTriggerCheck && event) {
    if (rule.triggerType === TriggerType.DANMAKU) {
      const m = matchDanmakuRule(rule, event.msg || '')
      if (!m.matched) {
        return {
          ruleId: rule.id,
          ruleName: rule.name,
          matched: false,
          executed: false,
          stoppedPropagation: false,
          reason: '弹幕未命中关键词或命中了屏蔽词',
          traces: [],
        }
      }
      if (m.matchGroups) mergedExtraVars.match = m.matchGroups
      if (m.cmd) mergedExtraVars.cmd = m.cmd
    } else if (rule.triggerType === TriggerType.GIFT && !matchGiftRule(rule, event)) {
      return {
        ruleId: rule.id,
        ruleName: rule.name,
        matched: false,
        executed: false,
        stoppedPropagation: false,
        reason: '礼物被过滤条件拦截',
        traces: [],
      }
    } else if (rule.triggerType === TriggerType.ENTER && !matchEnterRule(rule, event)) {
      return {
        ruleId: rule.id,
        ruleName: rule.name,
        matched: false,
        executed: false,
        stoppedPropagation: false,
        reason: '入场用户未满足筛选条件',
        traces: [],
      }
    } else if (rule.triggerType === TriggerType.GUARD && !matchGuardRule(rule, event)) {
      return {
        ruleId: rule.id,
        ruleName: rule.name,
        matched: false,
        executed: false,
        stoppedPropagation: false,
        reason: '大航海等级不在目标范围内',
        traces: [],
      }
    } else if (rule.triggerType === TriggerType.SUPER_CHAT && !matchSuperChatRule(rule, event)) {
      return {
        ruleId: rule.id,
        ruleName: rule.name,
        matched: false,
        executed: false,
        stoppedPropagation: false,
        reason: 'SC 金额不在价格区间内',
        traces: [],
      }
    } else if (rule.triggerType === TriggerType.POINT_REDEEM && mergedExtraVars.pointOrder) {
      const po = mergedExtraVars.pointOrder as { goodsId: number; goodsName: string; isFree: boolean }
      if (!matchPointRedeemRule(rule, po)) {
        return {
          ruleId: rule.id,
          ruleName: rule.name,
          matched: false,
          executed: false,
          stoppedPropagation: false,
          reason: '兑换商品未满足过滤条件',
          traces: [],
        }
      }
    }
  }

  // 2. 用户通用筛选
  if (!options.skipPolicyCheck && !options.skipUserFilters && event && !checkRuleUserFilter(rule, event)) {
    return {
      ruleId: rule.id,
      ruleName: rule.name,
      matched: false,
      executed: false,
      stoppedPropagation: false,
      reason: '用户未满足通用筛选条件（粉丝勋章或大航海要求）',
      traces: [],
    }
  }

  // 3. 构建上下文（含上舰礼品码抽取）
  const context = buildExecutionContext(event, roomId, rule.triggerType, mergedExtraVars, { dryRun })
  if (rule.triggerType === TriggerType.GUARD && event && context.variables.guard) {
    const picked = pickGuardGiftCodeFromRule(rule, event.guard_level)
    if (picked) {
      context.variables.guard.giftCode = picked.code
      context.variables.guard.hasGiftCode = true
      context.variables.guard.giftCodeRemaining = picked.remaining
      context.variables.guard.selectedGiftCode = picked
    } else {
      context.variables.guard.giftCode = ''
      context.variables.guard.hasGiftCode = false
      context.variables.guard.giftCodeRemaining = 0
    }
  }

  // 4. 入口逻辑表达式求值（无 event 触发器同样生效！）
  if (rule.policy.logicalExpression?.trim()) {
    const syntaxErr = validateLogicalExpression(rule.policy.logicalExpression)
    if (syntaxErr) {
      return {
        ruleId: rule.id,
        ruleName: rule.name,
        matched: false,
        executed: false,
        stoppedPropagation: false,
        reason: `入口逻辑表达式语法错误：${syntaxErr}`,
        error: syntaxErr,
        traces: [],
      }
    }
    if (!evaluateExpression(rule.policy.logicalExpression, context)) {
      return {
        ruleId: rule.id,
        ruleName: rule.name,
        matched: false,
        executed: false,
        stoppedPropagation: false,
        reason: '入口逻辑表达式求值为 false',
        traces: [],
      }
    }
  }

  // 5. 冷却与防重复（仅真实运行生效）
  if (!dryRun && !isTest && !options.skipPolicyCheck) {
    if (!checkRuleCooldown(rule, event, runtimeState)) {
      return {
        ruleId: rule.id,
        ruleName: rule.name,
        matched: false,
        executed: false,
        stoppedPropagation: false,
        reason: '冷却时间内跳过',
        traces: [],
      }
    }
    if (!checkAndMarkRepeat(rule, event, runtimeState, true)) {
      return {
        ruleId: rule.id,
        ruleName: rule.name,
        matched: false,
        executed: false,
        stoppedPropagation: false,
        reason: '防重复已拦截',
        traces: [],
      }
    }
    recordRuleExecutionCooldown(rule, event, runtimeState)
  }

  // 6. 执行控制流步骤
  const flowState: FlowExecutionState = {
    stopped: false,
    stoppedPropagation: Boolean(rule.policy.stopPropagation),
  }
  const budget: FlowExecutionBudget = {
    executedSteps: 0,
    cancelled: false,
    budgetExceeded: false,
  }

  const traces = await runStepsRecursive(rule.steps, {
    rule,
    context,
    roomId,
    runtimeState,
    handlers,
    dryRun,
    isTest,
    depth: 0,
    callDepth: 0,
    visitedRuleIds: new Set([rule.id]),
    state: flowState,
    budget,
  })

  return {
    ruleId: rule.id,
    ruleName: rule.name,
    matched: true,
    executed: !dryRun,
    stoppedPropagation: flowState.stoppedPropagation,
    renderedText: flowState.renderedText,
    error: flowState.hasError,
    traces,
  }
}

/**
 * 按优先级依次分发事件给匹配的规则，支持：
 * - 命中互斥（stopPropagation）
 * - 防抖聚合窗口（batching，如连击礼物、多人入场合并）
 */
export async function dispatchRulesForEvent(params: {
  rules: AutoActionRule[]
  triggerType: TriggerType
  event: EventModel | null
  roomId: number
  runtimeState: RuntimeState
  handlers: ExecuteActionHandlers
  isLive: MaybeRef<boolean>
  isTianXuanActive?: MaybeRef<boolean>
  enabledTriggerTypes?: MaybeRef<Record<TriggerType, boolean>>
  activeProfileId?: MaybeRef<string | null>
  globalPaused?: MaybeRef<boolean>
  extraVars?: Record<string, unknown>
  isTest?: boolean
  skipUserFilters?: boolean
}): Promise<RuleExecutionResult[]> {
  const validRules = filterActiveRules(params.rules, params.triggerType, {
    isLive: params.isLive,
    isTianXuanActive: params.isTianXuanActive,
    enabledTriggerTypes: params.enabledTriggerTypes,
    activeProfileId: params.activeProfileId,
    globalPaused: params.globalPaused,
    isTest: params.isTest,
  })

  const effectiveHandlers: ExecuteActionHandlers = {
    ...params.handlers,
    resolveRuleById: params.handlers.resolveRuleById ?? ((id) => params.rules.find((r) => r.id === id)),
  }

  const results: RuleExecutionResult[] = []

  for (const rule of validRules) {
    // 若规则启用防抖合并且为真实事件触发
    const batchCfg = rule.policy.batching
    if (!params.isTest && params.event && batchCfg?.enabled && batchCfg.windowMs > 0) {
      // 前置轻量条件与用户冷却/防重过滤，不命中的事件不进合并桶
      let passPreFilter = true
      if (rule.triggerType === TriggerType.GIFT && !matchGiftRule(rule, params.event)) passPreFilter = false
      if (rule.triggerType === TriggerType.ENTER && !matchEnterRule(rule, params.event)) passPreFilter = false
      if (passPreFilter && !params.skipUserFilters && !checkRuleUserFilter(rule, params.event)) passPreFilter = false
      if (passPreFilter && rule.policy.cooldownMode === 'user' && !checkRuleCooldown(rule, params.event, params.runtimeState)) {
        passPreFilter = false
      }
      if (passPreFilter && !checkAndMarkRepeat(rule, params.event, params.runtimeState, false)) {
        passPreFilter = false
      }
      if (!passPreFilter) continue

      const MAX_BATCH_EVENTS = 50
      const now = Date.now()
      const existing = params.runtimeState.batchBuffers[rule.id]
      if (existing) {
        clearTimeout(existing.timer)
        existing.events.push(params.event)
        existing.extraVarsList.push(params.extraVars)
      }
      const eventsBucket = existing ? existing.events : [params.event]
      const extraBucket = existing ? existing.extraVarsList : [params.extraVars]
      const firstEventAt = existing ? existing.firstEventAt : now

      const flushBucket = () => {
        delete params.runtimeState.batchBuffers[rule.id]
        // 冲刷前重新校验规则仍处于生效状态（避免被禁用、全局暂停或切换方案后误执行）
        const stillValid = filterActiveRules([rule], params.triggerType, {
          isLive: params.isLive,
          isTianXuanActive: params.isTianXuanActive,
          enabledTriggerTypes: params.enabledTriggerTypes,
          activeProfileId: params.activeProfileId,
          globalPaused: params.globalPaused,
        })
        if (stillValid.length === 0) return

        // 对桶内除末尾外的每个事件也补记按用户冷却与防重标记
        for (let i = 0; i < eventsBucket.length - 1; i++) {
          const ev = eventsBucket[i]
          checkAndMarkRepeat(rule, ev, params.runtimeState, true)
          if (rule.policy.cooldownMode === 'user') {
            const key = getUserKey(ev)
            if (key) {
              params.runtimeState.lastUserExecutionTime[rule.id] ??= {}
              params.runtimeState.lastUserExecutionTime[rule.id][key] = Date.now()
            }
          }
        }

        const lastEv = eventsBucket[eventsBucket.length - 1]
        const batchVars = buildBatchContextVars(
          rule.triggerType,
          eventsBucket,
          batchCfg.maxUsers || 5,
          batchCfg.maxItems || 3,
        )
        void executeSingleRule(rule, {
          event: lastEv,
          roomId: params.roomId,
          runtimeState: params.runtimeState,
          handlers: effectiveHandlers,
          extraVars: { ...extraBucket[extraBucket.length - 1], ...batchVars },
          skipTriggerCheck: true,
          skipUserFilters: true,
        })
      }

      const maxDeadline = firstEventAt + batchCfg.windowMs * 3
      const remainingDeadline = maxDeadline - now
      if (eventsBucket.length >= MAX_BATCH_EVENTS || remainingDeadline <= 0) {
        flushBucket()
        continue
      }

      const delay = Math.min(batchCfg.windowMs, remainingDeadline)
      const timer = setTimeout(flushBucket, delay)

      params.runtimeState.batchBuffers[rule.id] = {
        timer,
        firstEventAt,
        events: eventsBucket,
        extraVarsList: extraBucket,
      }
      continue
    }

    const res = await executeSingleRule(rule, {
      event: params.event,
      roomId: params.roomId,
      runtimeState: params.runtimeState,
      handlers: effectiveHandlers,
      extraVars: params.extraVars,
      isTest: params.isTest,
      skipUserFilters: params.skipUserFilters,
    })
    results.push(res)

    if (res.matched && res.stoppedPropagation) {
      break
    }
  }

  return results
}

export function clearAllBatchBuffers(runtimeState: RuntimeState) {
  for (const [ruleId, entry] of Object.entries(runtimeState.batchBuffers)) {
    clearTimeout(entry.timer)
    delete runtimeState.batchBuffers[ruleId]
  }
}
