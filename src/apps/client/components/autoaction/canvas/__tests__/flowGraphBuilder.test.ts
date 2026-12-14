import { describe, expect, it } from 'vitest'

import {
  createActionStep,
  createConditionStep,
  createDefaultRule,
  createRandomBranch,
  createRandomStep,
  createRepeatStep,
  createStopStep,
  createWaitStep,
} from '@/apps/client/store/autoAction/migration'
import { ActionType, TriggerType } from '@/apps/client/store/autoAction/types'

import {
  buildRuleFlowGraph,
  findStepLocationById,
  flattenStepTraces,
  TRIGGER_NODE_ID,
} from '../flowGraphBuilder'

describe('flowGraphBuilder', () => {
  it('compiles a branching rule into Dagre-laid-out nodes and labeled edges', () => {
    const rule = createDefaultRule(TriggerType.GIFT)
    const cond = createConditionStep('gift.totalPrice')
    const vipStep = createActionStep(ActionType.SEND_DANMAKU, TriggerType.GIFT)
    vipStep.template = '老板大气'
    const elseStep = createActionStep(ActionType.SPEAK_TTS, TriggerType.GIFT)
    elseStep.template = '谢谢礼物'
    cond.branches[0].label = '≥ 50元'
    cond.branches[0].steps = [vipStep]
    cond.elseSteps = [elseStep]
    rule.steps = [cond, createWaitStep(3)]

    const { nodes, edges } = buildRuleFlowGraph({
      rule,
      selectedNodeId: vipStep.id,
      direction: 'TB',
    })

    const triggerNode = nodes.find((n) => n.id === TRIGGER_NODE_ID)
    const condNode = nodes.find((n) => n.id === cond.id)
    const vipNode = nodes.find((n) => n.id === vipStep.id)
    const elseNode = nodes.find((n) => n.id === elseStep.id)

    expect(triggerNode).toBeDefined()
    expect(condNode).toBeDefined()
    expect(vipNode).toBeDefined()
    expect(elseNode).toBeDefined()
    expect(vipNode?.data?.kind === 'step' && vipNode.data.selected).toBe(true)

    // Dagre 纵向布局：trigger 在 cond 之上，cond 在分支节点之上
    expect(triggerNode!.position.y).toBeLessThan(condNode!.position.y)
    expect(condNode!.position.y).toBeLessThan(vipNode!.position.y)
    expect(vipNode!.position.x).not.toBe(elseNode!.position.x)

    const vipEdge = edges.find((e) => e.source === cond.id && e.target === vipStep.id)
    const elseEdge = edges.find((e) => e.source === cond.id && e.target === elseStep.id)
    expect(vipEdge?.type).toBe('branch')
    expect(vipEdge?.data?.kind).toBe('condition_branch')
    expect(vipEdge?.label).toBe('≥ 50元')
    expect(elseEdge?.type).toBe('branch')
    expect(elseEdge?.data?.kind).toBe('condition_else')
    expect(elseEdge?.label).toBe('否则 (Else)')
  })

  it('highlights executed sandbox trace paths and omits trailing add node after StopStep', () => {
    const rule = createDefaultRule(TriggerType.DANMAKU)
    const rnd = createRandomStep()
    const a = createActionStep(ActionType.SEND_DANMAKU, TriggerType.DANMAKU)
    const stop = createStopStep()
    rnd.branches = [
      { ...createRandomBranch('A', 75), steps: [a] },
      { ...createRandomBranch('B', 25), steps: [stop] },
    ]
    rule.steps = [rnd]

    const { nodes, edges } = buildRuleFlowGraph({
      rule,
      selectedNodeId: null,
      direction: 'LR',
      testResult: {
        ruleId: rule.id,
        ruleName: rule.name,
        matched: true,
        executed: false,
        stoppedPropagation: false,
        traces: [
          {
            stepId: rnd.id,
            kind: 'random',
            label: '随机',
            status: 'branch_matched',
            children: [
              {
                stepId: a.id,
                kind: 'action',
                label: '发弹幕',
                status: 'preview',
                detail: '命中 A',
              },
            ],
          },
        ],
      },
    })

    // stop 分支后面不会再挂尾随 add 节点
    const stopOutEdges = edges.filter((e) => e.source === stop.id)
    expect(stopOutEdges).toHaveLength(0)

    const hitEdge = edges.find((e) => e.source === rnd.id && e.target === a.id)
    expect(hitEdge?.animated).toBe(true)
    expect(hitEdge?.label).toContain('75%')

    const hitNode = nodes.find((n) => n.id === a.id)
    expect(hitNode?.data?.kind === 'step' && hitNode.data.trace?.detail).toBe('命中 A')

    const map = flattenStepTraces([
      {
        stepId: 'root',
        kind: 'condition',
        label: 'cond',
        status: 'branch_matched',
        children: [{ stepId: 'leaf', kind: 'action', label: 'act', status: 'executed' }],
      },
    ])
    expect(map.get('leaf')?.status).toBe('executed')
  })

  it('locates deeply nested steps by id for property inspector editing', () => {
    const rule = createDefaultRule(TriggerType.GIFT)
    const cond = createConditionStep('gift.totalPrice')
    const nested = createActionStep(ActionType.PLAY_AUDIO, TriggerType.GIFT)
    cond.elseSteps = [nested]
    rule.steps = [cond]

    const loc = findStepLocationById(rule.steps, nested.id)
    expect(loc).not.toBeNull()
    expect(loc?.step.id).toBe(nested.id)
    expect(loc?.depth).toBe(1)
    expect(loc?.index).toBe(0)
  })

  it('preserves downstream connections when StopStep or ConditionStep is disabled', () => {
    const rule = createDefaultRule(TriggerType.GIFT)
    const disabledStop = createStopStep()
    disabledStop.enabled = false
    const disabledCond = createConditionStep('gift.totalPrice')
    disabledCond.enabled = false
    disabledCond.branches[0].steps = [createStopStep()]
    disabledCond.elseSteps = [createStopStep()]
    const tailAction = createActionStep(ActionType.SEND_DANMAKU, TriggerType.GIFT)
    rule.steps = [disabledStop, disabledCond, tailAction]

    const { nodes, edges } = buildRuleFlowGraph({
      rule,
      selectedNodeId: null,
      direction: 'TB',
    })

    // 停用的 stop 不会截断后续链
    expect(edges.some((e) => e.source === disabledStop.id && e.target === disabledCond.id)).toBe(true)
    // 停用的 condition 会直连到后续步骤，即使子分支内有 stop
    expect(edges.some((e) => e.source === disabledCond.id && e.target === tailAction.id)).toBe(true)
    // 末尾动作节点仍保留尾随 + 添加步骤 节点
    const tailAddEdge = edges.find((e) => e.source === tailAction.id)
    expect(tailAddEdge).toBeDefined()
    expect(nodes.find((n) => n.id === tailAddEdge?.target)?.data?.kind).toBe('add')
  })

  it('compiles RepeatStep with repeat_body branch edge and locates nested child steps', () => {
    const rule = createDefaultRule(TriggerType.GIFT)
    const repeat = createRepeatStep(4, 1)
    const inner = createActionStep(ActionType.SEND_DANMAKU, TriggerType.GIFT)
    inner.template = '第 {{vars.loopIndex}} 次'
    repeat.steps = [inner]
    const after = createActionStep(ActionType.PLAY_AUDIO, TriggerType.GIFT)
    rule.steps = [repeat, after]

    const { nodes, edges } = buildRuleFlowGraph({
      rule,
      selectedNodeId: inner.id,
      direction: 'TB',
    })

    const repEdge = edges.find((e) => e.source === repeat.id && e.target === inner.id)
    expect(repEdge).toBeDefined()
    expect(repEdge?.type).toBe('branch')
    expect(repEdge?.data?.kind).toBe('repeat_body')
    expect(nodes.some((n) => n.id === after.id)).toBe(true)

    const loc = findStepLocationById(rule.steps, inner.id)
    expect(loc?.step.id).toBe(inner.id)
    expect(loc?.depth).toBe(1)
  })
})
