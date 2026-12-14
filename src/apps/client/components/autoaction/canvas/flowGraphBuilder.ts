import { graphlib, layout } from '@dagrejs/dagre'
import type { Edge, Node } from '@xyflow/vue'
import { MarkerType, Position } from '@xyflow/vue'

import { MAX_FLOW_DEPTH } from '@/apps/client/store/autoAction/migration'
import { getActionMeta, getTriggerMeta } from '@/apps/client/store/autoAction/registry'
import type {
  AutoActionRule,
  ConditionBranch,
  FlowStep,
  RandomBranch,
  RandomStep,
  RepeatStep,
  RuleExecutionResult,
  StepTrace,
  StepTraceStatus,
  TriggerType,
} from '@/apps/client/store/autoAction/types'
import { ActionType } from '@/apps/client/store/autoAction/types'

export type FlowLayoutDirection = 'TB' | 'LR'

export type TriggerNodeData = {
  kind: 'trigger'
  rule: AutoActionRule
  triggerType: TriggerType
  title: string
  subtitle: string
  badges: string[]
  selected: boolean
  matched?: boolean
}

export type StepNodeData = {
  kind: 'step'
  step: FlowStep
  triggerType: TriggerType
  parentList: FlowStep[]
  index: number
  depth: number
  title: string
  subtitle: string
  badge?: string
  selected: boolean
  trace?: StepTrace
}

export type AddNodeData = {
  kind: 'add'
  targetList: FlowStep[]
  depth: number
  label: string
  triggerType: TriggerType
}

export type CanvasNodeData = TriggerNodeData | StepNodeData | AddNodeData

export type BranchEdgeData =
  | {
      kind: 'condition_branch'
      parentStepId: string
      branch: ConditionBranch
      branchIndex: number
      triggerType: TriggerType
      traceMatched?: boolean
    }
  | {
      kind: 'condition_else'
      parentStepId: string
      traceMatched?: boolean
    }
  | {
      kind: 'random_branch'
      parentStepId: string
      parentStep: RandomStep
      branch: RandomBranch
      branchIndex: number
      traceMatched?: boolean
    }
  | {
      kind: 'repeat_body'
      parentStepId: string
      step: RepeatStep
      traceMatched?: boolean
    }

export type FlowCanvasNode = Node<CanvasNodeData>
export type FlowCanvasEdge = Edge<BranchEdgeData>

export const TRIGGER_NODE_ID = '__trigger__'

const CARD_WIDTH = 272

function getNodeDimensions(data?: CanvasNodeData): { width: number; height: number } {
  if (!data) return { width: CARD_WIDTH, height: 108 }
  // 分支内的空占位节点在 Dagre 中预留与分支胶囊匹配的横向宽度，防止相邻条件胶囊重叠
  if (data.kind === 'add') return { width: data.depth > 0 ? 228 : 136, height: 34 }
  if (data.kind === 'trigger') return { width: CARD_WIDTH, height: 118 }

  const step = data.step
  const traceExtra = data.trace?.detail ? 26 : 0

  if (step.kind === 'action') {
    const meta = getActionMeta(step.actionType)
    if (meta.needsTemplate) {
      return { width: CARD_WIDTH, height: 138 + traceExtra }
    }
    if (
      step.actionType === ActionType.BAN_USER ||
      step.actionType === ActionType.PLAY_AUDIO ||
      step.actionType === ActionType.OBS_SWITCH_SCENE ||
      step.actionType === ActionType.CALL_RULE
    ) {
      return { width: CARD_WIDTH, height: 112 + traceExtra }
    }
    return { width: CARD_WIDTH, height: 92 + traceExtra }
  }
  if (step.kind === 'wait') return { width: CARD_WIDTH, height: 100 + traceExtra }
  if (step.kind === 'stop') return { width: CARD_WIDTH, height: 96 + traceExtra }
  if (step.kind === 'set_var') return { width: CARD_WIDTH, height: 120 + traceExtra }
  // 条件分支 / 随机分支的条件与权重均挂在连线上，卡片自身保持轻巧
  return { width: CARD_WIDTH, height: 90 + traceExtra }
}

export function flattenStepTraces(traces: StepTrace[], out = new Map<string, StepTrace>()): Map<string, StepTrace> {
  for (const trace of traces) {
    out.set(trace.stepId, trace)
    if (trace.children?.length) {
      flattenStepTraces(trace.children, out)
    }
  }
  return out
}

function summarizeTrigger(rule: AutoActionRule): { subtitle: string; badges: string[] } {
  const meta = getTriggerMeta(rule.triggerType)
  const cfg = rule.triggerConfig
  let subtitle = meta.description

  if (rule.triggerType === 'danmaku') {
    const kws = cfg.keywords ?? []
    subtitle = kws.length > 0 ? `关键词：${kws.slice(0, 3).join(' / ')}` : '未设置关键词'
  } else if (rule.triggerType === 'gift') {
    if (cfg.filterMode === 'free') subtitle = '仅付费礼物'
    else if (cfg.filterMode === 'value') subtitle = `≥ ¥${cfg.minValue ?? 0}`
    else subtitle = '全部礼物'
  } else if (rule.triggerType === 'scheduled') {
    subtitle = cfg.useGlobalTimer ? '全局共享定时' : `每 ${cfg.intervalSeconds ?? 300}s`
  }

  const badges: string[] = []
  if (rule.policy.batching?.enabled) badges.push(`合并 ${Math.round((rule.policy.batching.windowMs || 3000) / 1000)}s`)
  if (rule.policy.userFilter?.enabled) badges.push('观众门槛')
  if (rule.policy.stopPropagation) badges.push('阻断低优')

  return { subtitle, badges }
}

function summarizeStep(step: FlowStep): { title: string; subtitle: string; badge?: string } {
  if (step.kind === 'action') {
    const meta = getActionMeta(step.actionType)
    const firstLine = step.template?.trim().split('\n')[0]
    const subtitle = firstLine ? firstLine.slice(0, 42) : meta.shortLabel
    const badge =
      step.autoRevertSeconds && step.autoRevertSeconds > 0 ? `${step.autoRevertSeconds}s 还原` : undefined
    return { title: meta.label, subtitle, badge }
  }
  if (step.kind === 'condition') {
    return {
      title: step.label?.trim() || '条件分流',
      subtitle: `${step.branches.length} 条件 + 否则`,
      badge: `${step.branches.length + 1} 路`,
    }
  }
  if (step.kind === 'random') {
    return {
      title: step.label?.trim() || '权重随机',
      subtitle: `${step.branches.length} 路随机选一`,
      badge: `${step.branches.length} 路`,
    }
  }
  if (step.kind === 'repeat') {
    return {
      title: step.label?.trim() || '有限重复',
      subtitle: step.intervalSeconds > 0 ? `间隔 ${step.intervalSeconds}s` : '连续重复执行',
      badge: `${step.times} 次`,
    }
  }
  if (step.kind === 'wait') {
    return {
      title: '等待延迟',
      subtitle: `延迟 ${step.seconds} 秒后继续`,
      badge: `${step.seconds}s`,
    }
  }
  if (step.kind === 'set_var') {
    return {
      title: '读写变量',
      subtitle: `${step.scope === 'persistent' ? '持久' : '临时'} · ${step.operation}`,
    }
  }
  return {
    title: '提前终止',
    subtitle: step.stopPropagation ? '停止并阻断低优规则' : '仅停止当前规则',
  }
}

function getEdgeStyleForTrace(status?: StepTraceStatus): { stroke?: string; animated: boolean; strokeWidth: number } {
  if (!status) return { animated: false, strokeWidth: 1.5 }
  if (status === 'failed') return { stroke: '#ef4444', animated: false, strokeWidth: 2.2 }
  if (status === 'executed') return { stroke: '#10b981', animated: true, strokeWidth: 2.2 }
  if (status === 'preview') return { stroke: '#0ea5e9', animated: true, strokeWidth: 2.2 }
  if (status === 'branch_matched') return { stroke: '#8b5cf6', animated: true, strokeWidth: 2.2 }
  if (status === 'stopped') return { stroke: '#f59e0b', animated: false, strokeWidth: 2 }
  return { animated: false, strokeWidth: 1.5 }
}

interface IncomingEndpoint {
  id: string
  label?: string
  branchData?: BranchEdgeData
  branchTraceStatus?: StepTraceStatus
}

/**
 * 将 V2 AutoActionRule 结构化编译为 @xyflow/vue 节点与边，并用 Dagre 自动计算无重叠坐标。
 */
export function buildRuleFlowGraph(params: {
  rule: AutoActionRule
  selectedNodeId: string | null
  direction: FlowLayoutDirection
  testResult?: RuleExecutionResult | null
  manualPositions?: Record<string, { x: number; y: number }>
}): { nodes: FlowCanvasNode[]; edges: FlowCanvasEdge[] } {
  const { rule, selectedNodeId, direction, testResult, manualPositions } = params
  const traceMap = testResult ? flattenStepTraces(testResult.traces) : new Map<string, StepTrace>()
  const nodes: FlowCanvasNode[] = []
  const edges: FlowCanvasEdge[] = []
  let hasBranchEdges = false

  const isHorizontal = direction === 'LR'
  const sourcePos = isHorizontal ? Position.Right : Position.Bottom
  const targetPos = isHorizontal ? Position.Left : Position.Top

  const triggerMeta = getTriggerMeta(rule.triggerType)
  const triggerSummary = summarizeTrigger(rule)

  nodes.push({
    id: TRIGGER_NODE_ID,
    type: 'step',
    position: { x: 0, y: 0 },
    sourcePosition: sourcePos,
    targetPosition: targetPos,
    data: {
      kind: 'trigger',
      rule,
      triggerType: rule.triggerType,
      title: triggerMeta.label,
      subtitle: triggerSummary.subtitle,
      badges: triggerSummary.badges,
      selected: selectedNodeId === TRIGGER_NODE_ID,
      matched: testResult ? testResult.matched : undefined,
    },
  })

  function connect(
    source: string,
    target: string,
    opts?: { label?: string; traceStatus?: StepTraceStatus; dashed?: boolean; branchData?: BranchEdgeData },
  ) {
    const edgeVisual = getEdgeStyleForTrace(opts?.traceStatus)
    const isHit = Boolean(opts?.traceStatus && opts.traceStatus !== 'skipped')
    const branchData = opts?.branchData
      ? { ...opts.branchData, traceMatched: isHit }
      : undefined

    if (branchData) hasBranchEdges = true

    edges.push({
      id: `e_${source}__${target}`,
      source,
      target,
      type: branchData ? 'branch' : 'smoothstep',
      label: opts?.label,
      data: branchData,
      animated: edgeVisual.animated,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 16,
        height: 16,
        color: edgeVisual.stroke,
      },
      style: {
        strokeWidth: edgeVisual.strokeWidth,
        ...(edgeVisual.stroke ? { stroke: edgeVisual.stroke } : {}),
        ...(opts?.dashed ? { strokeDasharray: '5 4' } : {}),
      },
      labelBgPadding: [6, 3],
      labelBgBorderRadius: 4,
    })
  }

  /**
   * 递归构建步骤链，返回该链末端所有叶节点 ID（用于连接到后续步骤或添加占位节点）
   */
  function buildChain(
    list: FlowStep[],
    incomingIds: IncomingEndpoint[],
    depth: number,
    scopeId: string,
    addLabel: string,
  ): string[] {
    if (list.length === 0) {
      const addId = `__add__${scopeId}`
      nodes.push({
        id: addId,
        type: 'add',
        position: { x: 0, y: 0 },
        sourcePosition: sourcePos,
        targetPosition: targetPos,
        data: {
          kind: 'add',
          targetList: list,
          depth,
          label: addLabel,
          triggerType: rule.triggerType,
        },
      })
      for (const inc of incomingIds) {
        connect(inc.id, addId, {
          label: inc.label,
          branchData: inc.branchData,
          traceStatus: inc.branchTraceStatus,
          dashed: true,
        })
      }
      return [addId]
    }

    let prevEndpoints: IncomingEndpoint[] = incomingIds

    for (let idx = 0; idx < list.length; idx++) {
      const step = list[idx]
      const summary = summarizeStep(step)
      const trace = traceMap.get(step.id)

      nodes.push({
        id: step.id,
        type: 'step',
        position: { x: 0, y: 0 },
        sourcePosition: sourcePos,
        targetPosition: targetPos,
        data: {
          kind: 'step',
          step,
          triggerType: rule.triggerType,
          parentList: list,
          index: idx,
          depth,
          title: summary.title,
          subtitle: summary.subtitle,
          badge: summary.badge,
          selected: selectedNodeId === step.id,
          trace,
        },
      })

      for (const prev of prevEndpoints) {
        connect(prev.id, step.id, {
          label: prev.label,
          branchData: prev.branchData,
          traceStatus: prev.branchTraceStatus ?? trace?.status,
        })
      }

      if (step.kind === 'condition') {
        const branchLeaves: string[] = []
        step.branches.forEach((br, bIdx) => {
          const brLabel = br.label?.trim() || (bIdx === 0 ? '如果' : `否则如果 ${bIdx}`)
          const brMatched = trace?.matchedBranchId === br.id
          const leaves = buildChain(
            br.steps,
            [
              {
                id: step.id,
                label: brLabel,
                branchTraceStatus: brMatched ? 'branch_matched' : undefined,
                branchData: {
                  kind: 'condition_branch',
                  parentStepId: step.id,
                  branch: br,
                  branchIndex: bIdx,
                  triggerType: rule.triggerType,
                },
              },
            ],
            depth + 1,
            `${step.id}_br_${br.id}`,
            '添加步骤',
          )
          branchLeaves.push(...leaves)
        })
        const elseMatched = trace?.matchedBranchId === '__else__'
        const elseLeaves = buildChain(
          step.elseSteps,
          [
            {
              id: step.id,
              label: '否则 (Else)',
              branchTraceStatus: elseMatched ? 'branch_matched' : undefined,
              branchData: {
                kind: 'condition_else',
                parentStepId: step.id,
              },
            },
          ],
          depth + 1,
          `${step.id}_else`,
          'Else 步骤',
        )
        branchLeaves.push(...elseLeaves)
        prevEndpoints = step.enabled
          ? branchLeaves.map((id) => ({ id }))
          : [{ id: step.id }]
      } else if (step.kind === 'random') {
        const totalWeight = step.branches.reduce((sum, b) => sum + Math.max(0, Number(b.weight) || 0), 0)
        const branchLeaves: string[] = []
        step.branches.forEach((br, bIdx) => {
          const pct = totalWeight > 0 ? Math.round((Math.max(0, Number(br.weight) || 0) / totalWeight) * 100) : 0
          const brLabel = `${pct}% · ${br.label?.trim() || `分支 ${bIdx + 1}`}`
          const brMatched = trace?.matchedBranchId === br.id
          const leaves = buildChain(
            br.steps,
            [
              {
                id: step.id,
                label: brLabel,
                branchTraceStatus: brMatched ? 'branch_matched' : undefined,
                branchData: {
                  kind: 'random_branch',
                  parentStepId: step.id,
                  parentStep: step,
                  branch: br,
                  branchIndex: bIdx,
                },
              },
            ],
            depth + 1,
            `${step.id}_rbr_${br.id}`,
            '添加步骤',
          )
          branchLeaves.push(...leaves)
        })
        prevEndpoints = step.enabled
          ? branchLeaves.map((id) => ({ id }))
          : [{ id: step.id }]
      } else if (step.kind === 'repeat') {
        const repeatLeaves = buildChain(
          step.steps,
          [
            {
              id: step.id,
              label: `重复 ${step.times} 次`,
              branchTraceStatus: trace?.status,
              branchData: {
                kind: 'repeat_body',
                parentStepId: step.id,
                step,
              },
            },
          ],
          depth + 1,
          `${step.id}_rep`,
          '循环内步骤',
        )
        prevEndpoints = step.enabled
          ? repeatLeaves.map((id) => ({ id }))
          : [{ id: step.id }]
      } else if (step.kind === 'stop' && step.enabled) {
        prevEndpoints = []
      } else {
        prevEndpoints = [{ id: step.id }]
      }
    }

    // 链尾追加一个 "+ 添加步骤" 节点（若前一步不是已启用的 stop 且未超嵌套层）
    if (prevEndpoints.length > 0 && depth <= MAX_FLOW_DEPTH) {
      const tailAddId = `__add__${scopeId}_tail`
      nodes.push({
        id: tailAddId,
        type: 'add',
        position: { x: 0, y: 0 },
        sourcePosition: sourcePos,
        targetPosition: targetPos,
        data: {
          kind: 'add',
          targetList: list,
          depth,
          label: addLabel,
          triggerType: rule.triggerType,
        },
      })
      for (const prev of prevEndpoints) {
        connect(prev.id, tailAddId, { dashed: true })
      }
      return [tailAddId]
    }

    return prevEndpoints.map((p) => p.id)
  }

  buildChain(rule.steps, [{ id: TRIGGER_NODE_ID }], 0, 'root', '添加步骤')

  // 使用 Dagre 自动布局（含分支连线胶囊时加大层级间距避免碰撞）
  const g = new graphlib.Graph()
  g.setDefaultEdgeLabel(() => ({}))
  g.setGraph({
    rankdir: direction,
    nodesep: isHorizontal ? (hasBranchEdges ? 68 : 44) : hasBranchEdges ? 88 : 52,
    ranksep: isHorizontal ? (hasBranchEdges ? 280 : 96) : hasBranchEdges ? 124 : 72,
    marginx: 28,
    marginy: 28,
  })

  for (const node of nodes) {
    const dim = getNodeDimensions(node.data)
    g.setNode(node.id, { width: dim.width, height: dim.height })
  }
  for (const edge of edges) {
    if (edge.data) {
      g.setEdge(edge.source, edge.target, { width: 204, height: 34, labelpos: 'c' })
    } else {
      g.setEdge(edge.source, edge.target)
    }
  }

  layout(g)

  for (const node of nodes) {
    const manual = manualPositions?.[node.id]
    if (manual) {
      node.position = { x: Math.round(manual.x), y: Math.round(manual.y) }
      continue
    }
    const pos = g.node(node.id)
    const dim = getNodeDimensions(node.data)
    if (pos) {
      node.position = {
        x: Math.round(pos.x - dim.width / 2),
        y: Math.round(pos.y - dim.height / 2),
      }
    }
  }

  return { nodes, edges }
}

/**
 * 按节点 ID 在规则树中查找对应步骤及其父容器引用，供右侧属性面板编辑。
 */
export function findStepLocationById(
  steps: FlowStep[],
  targetId: string,
  depth = 0,
): { step: FlowStep; parentList: FlowStep[]; index: number; depth: number } | null {
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i]
    if (step.id === targetId) {
      return { step, parentList: steps, index: i, depth }
    }
    if (step.kind === 'condition') {
      for (const br of step.branches) {
        const hit = findStepLocationById(br.steps, targetId, depth + 1)
        if (hit) return hit
      }
      const hitElse = findStepLocationById(step.elseSteps, targetId, depth + 1)
      if (hitElse) return hitElse
    } else if (step.kind === 'random') {
      for (const br of step.branches) {
        const hit = findStepLocationById(br.steps, targetId, depth + 1)
        if (hit) return hit
      }
    } else if (step.kind === 'repeat') {
      const hit = findStepLocationById(step.steps, targetId, depth + 1)
      if (hit) return hit
    }
  }
  return null
}
