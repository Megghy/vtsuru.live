import {
  ActionType,
  ACTION_META,
  LIFECYCLE_TRIGGER_TYPES,
  TriggerType,
  TRIGGER_META,
  type AutoActionItem,
  type AutoActionWorkflow,
  type FlowGraphEdge,
  type FlowGraphNode,
} from './types'

export function createDefaultAutoActionItem(
  triggerType: TriggerType = TriggerType.DANMAKU,
  actionType: ActionType = ActionType.SEND_DANMAKU,
): AutoActionItem {
  const isLifecycle = LIFECYCLE_TRIGGER_TYPES.has(triggerType)
  return {
    id: `aa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${TRIGGER_META.find((t) => t.type === triggerType)?.label ?? triggerType}规则`,
    description: '',
    enabled: true,
    triggerType,
    actionType,
    priority: 2,
    template: '',
    logicalExpression: '',
    ignoreCooldown: false,
    triggerConfig: {
      onlyDuringLive: !isLifecycle,
      ignoreTianXuan: !isLifecycle,
      intervalSeconds: triggerType === TriggerType.SCHEDULED ? 300 : undefined,
      useGlobalTimer: triggerType === TriggerType.SCHEDULED ? true : undefined,
      schedulingMode: triggerType === TriggerType.SCHEDULED ? 'random' : undefined,
    },
    actionConfig: {
      cooldownSeconds: isLifecycle ? 15 : 5,
      delaySeconds: 0,
    },
  }
}

export function ruleToFlow(rule: AutoActionItem): AutoActionWorkflow {
  const triggerLabel =
    TRIGGER_META.find((t) => t.type === rule.triggerType)?.label ?? rule.triggerType
  const actionLabel = ACTION_META.find((a) => a.type === rule.actionType)?.label ?? rule.actionType

  const nodes: FlowGraphNode[] = []
  const edges: FlowGraphEdge[] = []

  const triggerId = `${rule.id}-trigger`
  nodes.push({
    id: triggerId,
    type: 'trigger',
    position: { x: 40, y: 120 },
    data: {
      kind: 'trigger',
      label: triggerLabel,
      triggerType: rule.triggerType,
      triggerConfig: { ...rule.triggerConfig },
    },
  })

  let prevId = triggerId
  let nextX = 320

  const hasCondition =
    Boolean(rule.triggerConfig.userFilterEnabled) ||
    Boolean(rule.triggerConfig.requireMedal) ||
    Boolean(rule.triggerConfig.requireCaptain) ||
    Boolean(rule.logicalExpression?.trim())

  if (hasCondition) {
    const condId = `${rule.id}-condition`
    nodes.push({
      id: condId,
      type: 'condition',
      position: { x: nextX, y: 120 },
      data: {
        kind: 'condition',
        label: '用户与表达式筛选',
        userFilterEnabled: rule.triggerConfig.userFilterEnabled,
        requireMedal: rule.triggerConfig.requireMedal,
        requireCaptain: rule.triggerConfig.requireCaptain,
        logicalExpression: rule.logicalExpression,
      },
    })
    edges.push({ id: `e-${prevId}-${condId}`, source: prevId, target: condId })
    prevId = condId
    nextX += 280
  }

  const hasDelay =
    (rule.actionConfig.delaySeconds ?? 0) > 0 ||
    (rule.actionConfig.cooldownSeconds ?? 0) > 0 ||
    rule.ignoreCooldown

  if (hasDelay) {
    const delayId = `${rule.id}-delay`
    nodes.push({
      id: delayId,
      type: 'delay',
      position: { x: nextX, y: 120 },
      data: {
        kind: 'delay',
        label: '限流与延时',
        delaySeconds: rule.actionConfig.delaySeconds ?? 0,
        cooldownSeconds: rule.actionConfig.cooldownSeconds ?? 0,
        ignoreCooldown: rule.ignoreCooldown,
        priority: rule.priority,
      },
    })
    edges.push({ id: `e-${prevId}-${delayId}`, source: prevId, target: delayId })
    prevId = delayId
    nextX += 260
  }

  const actionId = `${rule.id}-action`
  nodes.push({
    id: actionId,
    type: 'action',
    position: { x: nextX, y: 120 },
    data: {
      kind: 'action',
      label: actionLabel,
      actionType: rule.actionType,
      template: rule.template,
      actionConfig: { ...rule.actionConfig },
    },
  })
  edges.push({ id: `e-${prevId}-${actionId}`, source: prevId, target: actionId })

  return {
    schemaVersion: 2,
    id: rule.id,
    name: rule.name,
    description: rule.description,
    enabled: rule.enabled,
    primaryTrigger: rule.triggerType,
    nodes,
    edges,
    legacyRule: rule,
  }
}

export function flowToRule(workflow: AutoActionWorkflow): AutoActionItem | null {
  const triggerNode = workflow.nodes.find((n) => n.type === 'trigger')
  const actionNodes = workflow.nodes.filter((n) => n.type === 'action')
  const branchNodes = workflow.nodes.filter((n) => n.type === 'branch')

  // 含多动作分支/串联的复杂工作流保留原 DAG，不强制降级
  if (!triggerNode || actionNodes.length !== 1 || branchNodes.length > 0) {
    return null
  }

  const condNode = workflow.nodes.find((n) => n.type === 'condition')
  const delayNode = workflow.nodes.find((n) => n.type === 'delay')
  const actionNode = actionNodes[0]!

  return {
    id: workflow.id,
    name: workflow.name,
    description: workflow.description,
    enabled: workflow.enabled,
    triggerType: triggerNode.data.triggerType ?? workflow.primaryTrigger,
    actionType: actionNode.data.actionType ?? ActionType.SEND_DANMAKU,
    priority: delayNode?.data.priority ?? workflow.legacyRule?.priority ?? 2,
    template: actionNode.data.template ?? '',
    logicalExpression: condNode?.data.logicalExpression ?? '',
    ignoreCooldown: Boolean(delayNode?.data.ignoreCooldown),
    triggerConfig: {
      ...triggerNode.data.triggerConfig,
      ...(condNode
        ? {
            userFilterEnabled: condNode.data.userFilterEnabled,
            requireMedal: condNode.data.requireMedal,
            requireCaptain: condNode.data.requireCaptain,
          }
        : undefined),
    },
    actionConfig: {
      ...actionNode.data.actionConfig,
      ...(delayNode
        ? {
            delaySeconds: delayNode.data.delaySeconds,
            cooldownSeconds: delayNode.data.cooldownSeconds,
          }
        : undefined),
    },
  }
}

export function validateWorkflow(workflow: AutoActionWorkflow): string[] {
  const warnings: string[] = []
  const triggers = workflow.nodes.filter((n) => n.type === 'trigger')
  const actions = workflow.nodes.filter((n) => n.type === 'action')
  if (triggers.length === 0) warnings.push('缺少触发器节点')
  if (actions.length === 0) warnings.push('缺少执行动作节点')

  for (const act of actions) {
    const t = act.data.actionType
    if (
      (t === ActionType.SEND_DANMAKU ||
        t === ActionType.SEND_PRIVATE_MSG ||
        t === ActionType.SPEAK_TTS) &&
      !act.data.template?.trim()
    ) {
      warnings.push(`节点「${act.data.label}」未填写模板内容`)
    }
    if (t === ActionType.SEND_WEBHOOK && !act.data.actionConfig?.webhookUrl?.trim()) {
      warnings.push(`节点「${act.data.label}」未配置 Webhook URL`)
    }
  }
  return warnings
}
