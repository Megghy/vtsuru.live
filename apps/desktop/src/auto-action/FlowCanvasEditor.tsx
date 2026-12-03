import '@xyflow/react/dist/style.css'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  FormField,
  Input,
  NumberField,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  StatusBadge,
  Switch,
  Textarea,
} from '@vtsuru/ui'
import {
  addEdge,
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react'
import { AlertTriangle, Clock, Filter, GitBranch, Play, Plus, Trash2, Zap } from 'lucide-react'
import { useMemo, useState } from 'react'

import { ActionNodeFields } from './ActionNodeFields'
import { TRIGGER_PLACEHOLDERS } from './expressionEvaluator'
import { validateWorkflow } from './flowMapper'
import {
  ACTION_META,
  ActionType,
  TEMPLATE_EXAMPLES,
  TRIGGER_META,
  TriggerType,
  type AutoActionWorkflow,
  type FlowGraphEdge,
  type FlowGraphNode,
  type FlowNodeData,
  type FlowNodeKind,
} from './types'

type RFNode = Node<FlowNodeData>

const KIND_STYLES: Record<
  FlowNodeKind,
  { border: string; badge: 'info' | 'warning' | 'neutral' | 'success'; title: string }
> = {
  trigger: { border: 'border-brand/60 bg-card', badge: 'info', title: '触发器' },
  condition: { border: 'border-sky-500/60 bg-card', badge: 'info', title: '筛选条件' },
  delay: { border: 'border-amber-500/60 bg-card', badge: 'warning', title: '延时限流' },
  branch: { border: 'border-violet-500/60 bg-card', badge: 'neutral', title: '条件分支' },
  action: { border: 'border-emerald-500/60 bg-card', badge: 'success', title: '执行动作' },
}

function FlowKindIcon({ kind }: { kind: FlowNodeKind }) {
  switch (kind) {
    case 'trigger':
      return <Zap className="size-3.5 text-brand" />
    case 'condition':
      return <Filter className="size-3.5 text-sky-500" />
    case 'delay':
      return <Clock className="size-3.5 text-amber-500" />
    case 'branch':
      return <GitBranch className="size-3.5 text-violet-500" />
    case 'action':
      return <Play className="size-3.5 text-emerald-500" />
  }
}

function CustomFlowNode({ data, selected }: NodeProps<RFNode>) {
  const styleCfg = KIND_STYLES[data.kind]
  const subtitle =
    data.kind === 'trigger'
      ? (TRIGGER_META.find((t) => t.type === data.triggerType)?.label ?? data.triggerType)
      : data.kind === 'action'
        ? data.template ||
          ACTION_META.find((a) => a.type === data.actionType)?.label ||
          data.actionType
        : data.kind === 'condition'
          ? data.logicalExpression ||
            (data.requireCaptain ? '仅限大航海' : data.requireMedal ? '仅限粉丝牌' : '无附加过滤')
          : data.kind === 'branch'
            ? data.branchExpression || 'true'
            : `延时 ${data.delaySeconds ?? 0}s / 冷却 ${data.cooldownSeconds ?? 0}s`

  return (
    <div
      className={`min-w-[200px] max-w-[260px] rounded-md border px-3 py-2 shadow-sm transition-colors ${
        styleCfg.border
      } ${selected ? 'ring-2 ring-brand ring-offset-1' : ''}`}
    >
      {data.kind !== 'trigger' && (
        <Handle
          type="target"
          position={Position.Left}
          className="size-2.5 bg-muted-foreground"
        />
      )}

      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <FlowKindIcon kind={data.kind} />
          <span className="text-xs font-medium truncate text-foreground">{data.label}</span>
        </div>
        <StatusBadge tone={styleCfg.badge}>{styleCfg.title}</StatusBadge>
      </div>
      <div className="text-[11px] text-muted-foreground line-clamp-2 break-all">{subtitle}</div>

      {data.kind === 'branch' ? (
        <>
          <Handle
            id="true"
            type="source"
            position={Position.Right}
            className="size-2.5 bg-emerald-500 top-[35%]"
          />
          <Handle
            id="false"
            type="source"
            position={Position.Right}
            className="size-2.5 bg-rose-500 top-[72%]"
          />
          <div className="mt-1 flex justify-end gap-2 text-[10px] text-muted-foreground">
            <span className="text-emerald-500">True</span>
            <span className="text-rose-500">False</span>
          </div>
        </>
      ) : (
        <Handle
          type="source"
          position={Position.Right}
          className="size-2.5 bg-brand"
        />
      )}
    </div>
  )
}

const NODE_TYPES = {
  trigger: CustomFlowNode,
  condition: CustomFlowNode,
  delay: CustomFlowNode,
  branch: CustomFlowNode,
  action: CustomFlowNode,
}

export interface FlowCanvasEditorProps {
  workflow: AutoActionWorkflow
  onChange: (next: AutoActionWorkflow) => void
}

export default function FlowCanvasEditor({ workflow, onChange }: FlowCanvasEditorProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(workflow.nodes[0]?.id ?? null)
  const [measuredById, setMeasuredById] = useState<
    Record<string, { width?: number; height?: number }>
  >({})

  const rfNodes: RFNode[] = useMemo(
    () =>
      workflow.nodes.map((n) => ({
        id: n.id,
        type: n.type,
        position: n.position,
        data: n.data,
        selected: n.id === selectedNodeId,
        measured: measuredById[n.id],
      })),
    [workflow.nodes, selectedNodeId, measuredById],
  )

  const rfEdges: Edge[] = useMemo(
    () =>
      workflow.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle,
        label:
          e.label ??
          (e.sourceHandle === 'true' ? 'True' : e.sourceHandle === 'false' ? 'False' : undefined),
        animated: true,
      })),
    [workflow.edges],
  )

  const warnings = useMemo(() => validateWorkflow(workflow), [workflow])

  const selectedNode = useMemo(
    () => workflow.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [workflow.nodes, selectedNodeId],
  )

  const handleNodesChange: OnNodesChange<RFNode> = (changes) => {
    const dimChanges = changes.getByType('dimensions')
    if (dimChanges.length > 0) {
      const updates: Record<string, { width?: number; height?: number }> = {}
      let hasDims = false
      for (const ch of dimChanges) {
        if (ch.dimensions) {
          updates[ch.id] = ch.dimensions
          hasDims = true
        }
      }
      if (hasDims) {
        setMeasuredById((prev) => ({ ...prev, ...updates }))
      }
    }

    for (const ch of changes.getByType('select')) {
      if (ch.selected) {
        setSelectedNodeId(ch.id)
      }
    }

    const mutatesGraph = changes
      .toArray()
      .some(
        (ch) =>
          ch.type === 'position' ||
          ch.type === 'remove' ||
          ch.type === 'add' ||
          ch.type === 'replace',
      )
    if (!mutatesGraph) return

    const nextRf = changes.applyTo(rfNodes)
    const nextNodes: FlowGraphNode[] = nextRf.map((n) => ({
      id: n.id,
      type: (n.type as FlowNodeKind) ?? n.data.kind,
      position: n.position,
      data: n.data,
    }))
    onChange({ ...workflow, nodes: nextNodes })
  }

  const handleEdgesChange: OnEdgesChange<Edge> = (changes) => {
    const mutatesEdges = changes
      .toArray()
      .some((ch) => ch.type === 'remove' || ch.type === 'add' || ch.type === 'replace')
    if (!mutatesEdges) return

    const nextRf = changes.applyTo(rfEdges)
    const nextEdges: FlowGraphEdge[] = nextRf.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? undefined,
      label: typeof e.label === 'string' ? e.label : undefined,
    }))
    onChange({ ...workflow, edges: nextEdges })
  }

  const handleConnect = (connection: Connection) => {
    if (!connection.source || !connection.target) return
    const nextRf = addEdge(
      {
        ...connection,
        id: `e-${connection.source}-${connection.target}-${Date.now()}`,
        label:
          connection.sourceHandle === 'true'
            ? 'True'
            : connection.sourceHandle === 'false'
              ? 'False'
              : undefined,
      },
      rfEdges,
    )
    onChange({
      ...workflow,
      edges: nextRf.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle ?? undefined,
        label: typeof e.label === 'string' ? e.label : undefined,
      })),
    })
  }

  const addNode = (kind: Exclude<FlowNodeKind, 'trigger'>) => {
    const id = `node-${kind}-${Date.now().toString(36)}`
    const count = workflow.nodes.length
    const baseData: FlowNodeData =
      kind === 'condition'
        ? { kind: 'condition', label: '筛选条件', logicalExpression: '' }
        : kind === 'delay'
          ? { kind: 'delay', label: '延时与冷却', delaySeconds: 0, cooldownSeconds: 5 }
          : kind === 'branch'
            ? { kind: 'branch', label: '表达式分支', branchExpression: 'giftValue >= 10' }
            : {
                kind: 'action',
                label: '发送直播弹幕',
                actionType: ActionType.SEND_DANMAKU,
                template: '感谢 {{user.name}} ~',
                actionConfig: {},
              }

    const newNode: FlowGraphNode = {
      id,
      type: kind,
      position: { x: 180 + (count % 4) * 200, y: 120 + Math.floor(count / 4) * 110 },
      data: baseData,
    }

    const lastNode = workflow.nodes[workflow.nodes.length - 1]
    const newEdge: FlowGraphEdge[] = lastNode
      ? [{ id: `e-${lastNode.id}-${id}`, source: lastNode.id, target: id }]
      : []

    onChange({
      ...workflow,
      nodes: [...workflow.nodes, newNode],
      edges: [...workflow.edges, ...newEdge],
    })
    setSelectedNodeId(id)
  }

  const updateSelectedNodeData = (patch: Partial<FlowNodeData>) => {
    if (!selectedNode) return
    const nextNodes = workflow.nodes.map((n) =>
      n.id === selectedNode.id ? { ...n, data: { ...n.data, ...patch } } : n,
    )
    const nextPrimaryTrigger =
      selectedNode.type === 'trigger' && patch.triggerType
        ? patch.triggerType
        : workflow.primaryTrigger
    onChange({ ...workflow, primaryTrigger: nextPrimaryTrigger, nodes: nextNodes })
  }

  const deleteSelectedNode = () => {
    if (!selectedNode || selectedNode.type === 'trigger') return
    onChange({
      ...workflow,
      nodes: workflow.nodes.filter((n) => n.id !== selectedNode.id),
      edges: workflow.edges.filter(
        (e) => e.source !== selectedNode.id && e.target !== selectedNode.id,
      ),
    })
    setSelectedNodeId(workflow.nodes[0]?.id ?? null)
  }

  const placeholders = TRIGGER_PLACEHOLDERS[workflow.primaryTrigger] ?? []

  return (
    <div className="flex flex-col gap-3">
      {warnings.length > 0 && (
        <Alert
          variant="destructive"
          className="py-2"
        >
          <AlertTriangle className="size-4" />
          <AlertDescription className="text-xs">{warnings.join('；')}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="xs"
            variant="outline"
            onClick={() => addNode('condition')}
          >
            <Plus className="size-3.5 mr-1" />
            添加条件节点
          </Button>
          <Button
            size="xs"
            variant="outline"
            onClick={() => addNode('delay')}
          >
            <Plus className="size-3.5 mr-1" />
            添加延时/冷却
          </Button>
          <Button
            size="xs"
            variant="outline"
            onClick={() => addNode('branch')}
          >
            <Plus className="size-3.5 mr-1" />
            添加分支 (True/False)
          </Button>
          <Button
            size="xs"
            variant="outline"
            onClick={() => addNode('action')}
          >
            <Plus className="size-3.5 mr-1" />
            添加动作节点
          </Button>
        </div>

        <div className="text-xs text-muted-foreground">
          支持任意拖线串联或双路分支，点击节点在右侧检查器修改属性
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-3">
        <div className="h-[460px] rounded-md border border-border bg-muted/20 overflow-hidden">
          <ReactFlow
            nodes={rfNodes}
            edges={rfEdges}
            nodeTypes={NODE_TYPES}
            onNodesChange={handleNodesChange}
            onEdgesChange={handleEdgesChange}
            onConnect={handleConnect}
            onNodeClick={(_, node) => setSelectedNodeId(node.id)}
            fitView
            proOptions={{ hideAttribution: true }}
          >
            <Background
              gap={16}
              size={1}
            />
            <Controls />
            <MiniMap
              pannable
              zoomable
            />
          </ReactFlow>
        </div>

        <ScrollArea className="h-[460px] rounded-md border border-border bg-card p-3">
          {!selectedNode ? (
            <div className="h-full flex-center text-xs text-muted-foreground">
              点击画布中的任意节点进行配置
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-border">
                <div className="flex items-center gap-1.5">
                  <FlowKindIcon kind={selectedNode.type} />
                  <span className="text-xs font-semibold">节点属性</span>
                </div>
                {selectedNode.type !== 'trigger' && (
                  <SimpleTooltip content="删除当前节点">
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      className="text-destructive"
                      onClick={deleteSelectedNode}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </SimpleTooltip>
                )}
              </div>

              <FormField label="节点名称">
                <Input
                  value={selectedNode.data.label}
                  onChange={(e) => updateSelectedNodeData({ label: e.target.value })}
                />
              </FormField>

              {selectedNode.type === 'trigger' && (
                <>
                  <FormField label="触发类型">
                    <Select
                      value={selectedNode.data.triggerType ?? TriggerType.DANMAKU}
                      onValueChange={(val) => {
                        const t = val as TriggerType
                        updateSelectedNodeData({
                          triggerType: t,
                          label: TRIGGER_META.find((m) => m.type === t)?.label ?? t,
                        })
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TRIGGER_META.map((t) => (
                          <SelectItem
                            key={t.type}
                            value={t.type}
                          >
                            {t.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>

                  <div className="flex items-center justify-between py-1">
                    <span className="text-xs">仅在直播中触发</span>
                    <Switch
                      checked={selectedNode.data.triggerConfig?.onlyDuringLive ?? true}
                      onCheckedChange={(checked) =>
                        updateSelectedNodeData({
                          triggerConfig: {
                            ...selectedNode.data.triggerConfig,
                            onlyDuringLive: checked,
                          },
                        })
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between py-1">
                    <span className="text-xs">忽略天选时刻弹幕</span>
                    <Switch
                      checked={selectedNode.data.triggerConfig?.ignoreTianXuan ?? true}
                      onCheckedChange={(checked) =>
                        updateSelectedNodeData({
                          triggerConfig: {
                            ...selectedNode.data.triggerConfig,
                            ignoreTianXuan: checked,
                          },
                        })
                      }
                    />
                  </div>

                  <FormField label="关键词过滤（逗号分隔）">
                    <Input
                      value={(selectedNode.data.triggerConfig?.keywords ?? []).join(',')}
                      placeholder="例如: 晚安,打卡"
                      onChange={(e) =>
                        updateSelectedNodeData({
                          triggerConfig: {
                            ...selectedNode.data.triggerConfig,
                            keywords: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          },
                        })
                      }
                    />
                  </FormField>

                  {selectedNode.data.triggerType === TriggerType.SCHEDULED && (
                    <FormField label="触发间隔（秒）">
                      <NumberField
                        min={5}
                        max={86400}
                        value={selectedNode.data.triggerConfig?.intervalSeconds ?? 300}
                        onValueChange={(v) =>
                          updateSelectedNodeData({
                            triggerConfig: {
                              ...selectedNode.data.triggerConfig,
                              intervalSeconds: v ?? 300,
                            },
                          })
                        }
                      />
                    </FormField>
                  )}
                </>
              )}

              {selectedNode.type === 'condition' && (
                <>
                  <div className="flex items-center justify-between py-1">
                    <span className="text-xs">仅限佩戴粉丝牌</span>
                    <Switch
                      checked={Boolean(selectedNode.data.requireMedal)}
                      onCheckedChange={(checked) =>
                        updateSelectedNodeData({
                          userFilterEnabled: checked || Boolean(selectedNode.data.requireCaptain),
                          requireMedal: checked,
                        })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="text-xs">仅限大航海（舰长以上）</span>
                    <Switch
                      checked={Boolean(selectedNode.data.requireCaptain)}
                      onCheckedChange={(checked) =>
                        updateSelectedNodeData({
                          userFilterEnabled: checked || Boolean(selectedNode.data.requireMedal),
                          requireCaptain: checked,
                        })
                      }
                    />
                  </div>
                  <FormField
                    label="JS 逻辑表达式"
                    description="可用变量: user, giftValue, hasMedal, inDanmaku('词')"
                  >
                    <Textarea
                      rows={3}
                      value={selectedNode.data.logicalExpression ?? ''}
                      placeholder="例如: giftValue >= 10 && hasMedal"
                      onChange={(e) =>
                        updateSelectedNodeData({ logicalExpression: e.target.value })
                      }
                    />
                  </FormField>
                </>
              )}

              {selectedNode.type === 'branch' && (
                <FormField
                  label="分支条件表达式"
                  description="True 走上方绿色桩，False 走下方红色桩"
                >
                  <Textarea
                    rows={3}
                    value={selectedNode.data.branchExpression ?? ''}
                    placeholder="例如: medalLevel >= 10"
                    onChange={(e) => updateSelectedNodeData({ branchExpression: e.target.value })}
                  />
                </FormField>
              )}

              {selectedNode.type === 'delay' && (
                <>
                  <FormField label="执行前延时（秒）">
                    <NumberField
                      min={0}
                      max={3600}
                      value={selectedNode.data.delaySeconds ?? 0}
                      onValueChange={(v) => updateSelectedNodeData({ delaySeconds: v ?? 0 })}
                    />
                  </FormField>
                  <FormField label="节点冷却时间（秒）">
                    <NumberField
                      min={0}
                      max={86400}
                      value={selectedNode.data.cooldownSeconds ?? 0}
                      onValueChange={(v) => updateSelectedNodeData({ cooldownSeconds: v ?? 0 })}
                    />
                  </FormField>
                  <div className="flex items-center justify-between py-1">
                    <span className="text-xs">忽略局部冷却</span>
                    <Switch
                      checked={Boolean(selectedNode.data.ignoreCooldown)}
                      onCheckedChange={(checked) =>
                        updateSelectedNodeData({ ignoreCooldown: checked })
                      }
                    />
                  </div>
                </>
              )}

              {selectedNode.type === 'action' && (
                <>
                  <FormField label="执行动作">
                    <Select
                      value={selectedNode.data.actionType ?? ActionType.SEND_DANMAKU}
                      onValueChange={(val) => {
                        const a = val as ActionType
                        updateSelectedNodeData({
                          actionType: a,
                          label: ACTION_META.find((m) => m.type === a)?.label ?? a,
                        })
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ACTION_META.map((a) => (
                          <SelectItem
                            key={a.type}
                            value={a.type}
                          >
                            [{a.group}] {a.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>

                  <FormField
                    label="消息/执行模板"
                    description="支持多行随机轮播、{{变量}} 与 {{js:...}} 表达式"
                  >
                    <Textarea
                      rows={4}
                      value={selectedNode.data.template ?? ''}
                      placeholder="感谢 {{user.name}} !"
                      onChange={(e) => updateSelectedNodeData({ template: e.target.value })}
                    />
                  </FormField>

                  {placeholders.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {placeholders.map((p) => (
                        <Button
                          key={p.token}
                          size="xs"
                          variant="secondary"
                          className="h-5 px-1.5 text-[10px]"
                          onClick={() =>
                            updateSelectedNodeData({
                              template: `${selectedNode.data.template ?? ''}${p.token}`,
                            })
                          }
                        >
                          {p.token}
                        </Button>
                      ))}
                    </div>
                  )}

                  {selectedNode.data.actionType === ActionType.SEND_WEBHOOK && (
                    <FormField label="Webhook URL">
                      <Input
                        value={selectedNode.data.actionConfig?.webhookUrl ?? ''}
                        placeholder="https://example.com/hook"
                        onChange={(e) =>
                          updateSelectedNodeData({
                            actionConfig: {
                              ...selectedNode.data.actionConfig,
                              webhookUrl: e.target.value,
                            },
                          })
                        }
                      />
                    </FormField>
                  )}

                  {selectedNode.data.actionType === ActionType.OBS_SWITCH_SCENE && (
                    <FormField label="OBS 场景名">
                      <Input
                        value={selectedNode.data.actionConfig?.obsSceneName ?? ''}
                        placeholder="例如: 主场景"
                        onChange={(e) =>
                          updateSelectedNodeData({
                            actionConfig: {
                              ...selectedNode.data.actionConfig,
                              obsSceneName: e.target.value,
                            },
                          })
                        }
                      />
                    </FormField>
                  )}

                  {selectedNode.data.actionType === ActionType.VTS_HOTKEY && (
                    <FormField label="VTS 热键 ID / 名称">
                      <Input
                        value={selectedNode.data.actionConfig?.vtsHotkeyId ?? ''}
                        placeholder="输入 VTS 热键 ID"
                        onChange={(e) =>
                          updateSelectedNodeData({
                            actionConfig: {
                              ...selectedNode.data.actionConfig,
                              vtsHotkeyId: e.target.value,
                            },
                          })
                        }
                      />
                    </FormField>
                  )}

                  <ActionNodeFields
                    type={selectedNode.data.actionType}
                    config={selectedNode.data.actionConfig ?? {}}
                    onChange={(patch) =>
                      updateSelectedNodeData({
                        actionConfig: { ...selectedNode.data.actionConfig, ...patch },
                      })
                    }
                  />

                  <div className="pt-2 border-t border-border">
                    <div className="text-[11px] font-medium text-muted-foreground mb-1.5">
                      常用模板示例
                    </div>
                    <div className="flex flex-col gap-1">
                      {TEMPLATE_EXAMPLES.map((ex) => (
                        <Button
                          key={ex.title}
                          size="xs"
                          variant="ghost"
                          className="justify-start h-auto py-1 px-2 text-left"
                          onClick={() => updateSelectedNodeData({ template: ex.template })}
                        >
                          <Badge
                            variant="outline"
                            className="mr-1.5 shrink-0 text-[10px]"
                          >
                            套用
                          </Badge>
                          <span className="truncate text-xs">{ex.title}</span>
                        </Button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </ScrollArea>
      </div>
    </div>
  )
}
