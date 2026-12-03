import {
  Badge,
  Button,
  confirm,
  Empty,
  FormField,
  Input,
  NumberField,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Spin,
  StatusBadge,
  SurfaceCard,
  Switch,
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  CalendarCheck,
  Database,
  Download,
  History,
  List,
  Play,
  Plus,
  Trash2,
  Upload,
  Workflow,
} from 'lucide-react'
import { lazy, Suspense, useMemo, useRef, useState } from 'react'

import { ActionHistoryPanel, AutoActionDataManager } from '../auto-action/ActionHistoryAndData'
import { useAutoActionStore } from '../auto-action/autoActionStore'
import { createDefaultAutoActionItem, flowToRule } from '../auto-action/flowMapper'
import { RuleTestDialog } from '../auto-action/RuleTestDialog'
import {
  ACTION_META,
  TRIGGER_META,
  TriggerType,
  type AutoActionWorkflow,
} from '../auto-action/types'
import { SectionCard } from '../components/SectionCard'

const LazyFlowCanvasEditor = lazy(() => import('../auto-action/FlowCanvasEditor'))

type ActiveSection =
  | { kind: 'trigger'; trigger: TriggerType }
  | { kind: 'checkin' }
  | { kind: 'history' }
  | { kind: 'data' }

export function ClientAutoActionPage() {
  const workflows = useAutoActionStore((s) => s.workflows)
  const enabledTriggerTypes = useAutoActionStore((s) => s.enabledTriggerTypes)
  const globalInterval = useAutoActionStore((s) => s.globalInterval)
  const globalMode = useAutoActionStore((s) => s.globalMode)
  const checkInConfig = useAutoActionStore((s) => s.checkInConfig)
  const loaded = useAutoActionStore((s) => s.loaded)
  const createFromRule = useAutoActionStore((s) => s.createFromRule)
  const saveWorkflow = useAutoActionStore((s) => s.saveWorkflow)
  const deleteWorkflow = useAutoActionStore((s) => s.deleteWorkflow)
  const toggleWorkflowEnabled = useAutoActionStore((s) => s.toggleWorkflowEnabled)
  const toggleTriggerCategory = useAutoActionStore((s) => s.toggleTriggerCategory)
  const updateGlobalSchedule = useAutoActionStore((s) => s.updateGlobalSchedule)
  const updateCheckInConfig = useAutoActionStore((s) => s.updateCheckInConfig)
  const exportCategoryJson = useAutoActionStore((s) => s.exportCategoryJson)
  const importCategoryJson = useAutoActionStore((s) => s.importCategoryJson)

  const [section, setSection] = useState<ActiveSection>({
    kind: 'trigger',
    trigger: TriggerType.DANMAKU,
  })
  const [viewMode, setViewMode] = useState<'list' | 'flow'>('list')
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string | null>(null)
  const [testingWorkflow, setTestingWorkflow] = useState<AutoActionWorkflow | null>(null)
  const importInputRef = useRef<HTMLInputElement>(null)

  const activeTrigger = section.kind === 'trigger' ? section.trigger : TriggerType.DANMAKU
  const currentTriggerMeta = useMemo(
    () => TRIGGER_META.find((t) => t.type === activeTrigger) ?? TRIGGER_META[0]!,
    [activeTrigger],
  )

  const categoryWorkflows = useMemo(
    () => workflows.filter((w) => w.primaryTrigger === activeTrigger),
    [workflows, activeTrigger],
  )

  const editingWorkflow = useMemo(
    () =>
      categoryWorkflows.find((w) => w.id === selectedWorkflowId) ?? categoryWorkflows[0] ?? null,
    [categoryWorkflows, selectedWorkflowId],
  )

  if (!loaded) return <Spin label="正在加载自动操作规则..." />

  const handleCreateRule = async () => {
    const rule = createDefaultAutoActionItem(activeTrigger)
    const wf = await createFromRule(rule)
    setSelectedWorkflowId(wf.id)
    setViewMode('flow')
    toast.success(`已创建「${wf.name}」`)
  }

  const handleExportCategory = () => {
    const raw = exportCategoryJson(activeTrigger)
    const blob = new Blob([raw], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `vtsuru-autoaction-${activeTrigger}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('已导出当前分类规则 JSON')
  }

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return
    const text = await file.text()
    try {
      const count = await importCategoryJson(text, activeTrigger)
      toast.success(`已导入 ${count} 条规则`)
    } catch (err) {
      toast.error(`导入失败: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="自动操作 (AutoAction)"
        description="基于事件驱动与 @xyflow/react 有向图编排直播间弹幕、礼物、OBS、VTS 与场控联动规则"
        actions={
          section.kind === 'trigger' && (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant={viewMode === 'list' ? 'secondary' : 'outline'}
                onClick={() => setViewMode('list')}
              >
                <List className="size-3.5 mr-1" />
                列表模式
              </Button>
              <Button
                size="sm"
                variant={viewMode === 'flow' ? 'secondary' : 'outline'}
                onClick={() => setViewMode('flow')}
              >
                <Workflow className="size-3.5 mr-1" />
                节点画布
              </Button>
              <Button
                size="sm"
                onClick={() => void handleCreateRule()}
              >
                <Plus className="size-3.5 mr-1" />
                新建规则
              </Button>
            </div>
          )
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-[240px_1fr] gap-4 items-start">
        <SurfaceCard className="p-2">
          <div className="flex flex-col gap-3">
            {(['互动事件', '直播玩法', '系统生命周期'] as const).map((grp) => (
              <div
                key={grp}
                className="flex flex-col gap-1"
              >
                <div className="px-2 text-[11px] font-medium text-muted-foreground">{grp}</div>
                {TRIGGER_META.filter((t) => t.group === grp).map((t) => {
                  const active = section.kind === 'trigger' && section.trigger === t.type
                  const count = workflows.filter((w) => w.primaryTrigger === t.type).length
                  const isEnabled = enabledTriggerTypes[t.type] !== false
                  return (
                    <Button
                      key={t.type}
                      size="sm"
                      variant={active ? 'secondary' : 'ghost'}
                      className="justify-between px-2"
                      onClick={() => {
                        setSection({ kind: 'trigger', trigger: t.type })
                        setSelectedWorkflowId(null)
                      }}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <span
                          className={`size-1.5 rounded-full ${
                            isEnabled ? 'bg-emerald-500' : 'bg-muted-foreground/40'
                          }`}
                        />
                        <span className="truncate">{t.label}</span>
                      </span>
                      {count > 0 && (
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1.5 h-4"
                        >
                          {count}
                        </Badge>
                      )}
                    </Button>
                  )
                })}
              </div>
            ))}

            <div className="pt-2 border-t border-border flex flex-col gap-1">
              <div className="px-2 text-[11px] font-medium text-muted-foreground">扩展工具</div>
              <Button
                size="sm"
                variant={section.kind === 'checkin' ? 'secondary' : 'ghost'}
                className="justify-start px-2"
                onClick={() => setSection({ kind: 'checkin' })}
              >
                <CalendarCheck className="size-3.5 mr-1.5" />
                弹幕签到配置
              </Button>
              <Button
                size="sm"
                variant={section.kind === 'history' ? 'secondary' : 'ghost'}
                className="justify-start px-2"
                onClick={() => setSection({ kind: 'history' })}
              >
                <History className="size-3.5 mr-1.5" />
                执行历史记录
              </Button>
              <Button
                size="sm"
                variant={section.kind === 'data' ? 'secondary' : 'ghost'}
                className="justify-start px-2"
                onClick={() => setSection({ kind: 'data' })}
              >
                <Database className="size-3.5 mr-1.5" />
                脚本变量管理器
              </Button>
            </div>
          </div>
        </SurfaceCard>

        <div className="flex flex-col gap-4 min-w-0">
          {section.kind === 'trigger' && (
            <SectionCard
              title={`${currentTriggerMeta.label} 触发器配置`}
              description="分类总开关关闭后，该事件下的所有规则均暂停执行"
              actions={
                <div className="flex items-center gap-2">
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={handleExportCategory}
                  >
                    <Download className="size-3.5 mr-1" />
                    导出 JSON
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => importInputRef.current?.click()}
                  >
                    <Upload className="size-3.5 mr-1" />
                    导入 JSON
                  </Button>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="sr-only"
                    onChange={(e) => {
                      void handleImportFile(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                  <Switch
                    checked={enabledTriggerTypes[activeTrigger] !== false}
                    onCheckedChange={(checked) =>
                      void toggleTriggerCategory(activeTrigger, checked)
                    }
                  />
                </div>
              }
            >
              {activeTrigger === TriggerType.SCHEDULED && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pb-3 mb-3 border-b border-border">
                  <FormField label="全局定时器间隔（秒）">
                    <NumberField
                      min={5}
                      max={86400}
                      value={globalInterval}
                      onValueChange={(v) => void updateGlobalSchedule(v ?? 300, globalMode)}
                    />
                  </FormField>
                  <FormField label="共享全局定时器调度策略">
                    <Select
                      value={globalMode}
                      onValueChange={(v) =>
                        void updateGlobalSchedule(globalInterval, v as 'random' | 'sequential')
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="random">随机轮播一条规则</SelectItem>
                        <SelectItem value="sequential">按顺序轮流执行规则</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>
              )}

              {categoryWorkflows.length === 0 ? (
                <Empty
                  description={`当前「${currentTriggerMeta.label}」尚无规则`}
                  action={
                    <Button
                      size="sm"
                      onClick={() => void handleCreateRule()}
                    >
                      <Plus className="size-3.5 mr-1" />
                      新建第一条规则
                    </Button>
                  }
                />
              ) : viewMode === 'list' ? (
                <div className="flex flex-col gap-2">
                  {categoryWorkflows.map((wf) => {
                    const simpleRule = flowToRule(wf)
                    const actionLabel = simpleRule
                      ? (ACTION_META.find((a) => a.type === simpleRule.actionType)?.label ??
                        simpleRule.actionType)
                      : `多节点工作流 (${wf.nodes.length} 节点)`

                    return (
                      <div
                        key={wf.id}
                        className="rounded-md border border-border px-3 py-2.5 flex items-center justify-between gap-3 bg-card/50"
                      >
                        <div className="min-w-0 flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium truncate">{wf.name}</span>
                            <StatusBadge tone={wf.enabled ? 'success' : 'neutral'}>
                              {wf.enabled ? '启用中' : '已停用'}
                            </StatusBadge>
                            <Badge
                              variant="outline"
                              className="text-[11px]"
                            >
                              {actionLabel}
                            </Badge>
                          </div>
                          <div className="text-xs text-muted-foreground truncate">
                            {simpleRule?.template || wf.description || '点击「画布编辑」配置详情'}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() => setTestingWorkflow(wf)}
                          >
                            <Play className="size-3.5 mr-1" />
                            测试
                          </Button>
                          <Button
                            size="xs"
                            variant="secondary"
                            onClick={() => {
                              setSelectedWorkflowId(wf.id)
                              setViewMode('flow')
                            }}
                          >
                            <Workflow className="size-3.5 mr-1" />
                            画布编辑
                          </Button>
                          <Switch
                            checked={wf.enabled}
                            onCheckedChange={(checked) =>
                              void toggleWorkflowEnabled(wf.id, checked)
                            }
                          />
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => {
                              void confirm({
                                title: '删除自动操作规则',
                                description: `确定要删除「${wf.name}」吗？`,
                                confirmText: '删除',
                              }).then((ok) => {
                                if (ok) void deleteWorkflow(wf.id)
                              })
                            }}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border">
                    <div className="flex items-center gap-2">
                      <Select
                        value={editingWorkflow?.id ?? ''}
                        onValueChange={(id) => setSelectedWorkflowId(id)}
                      >
                        <SelectTrigger className="w-[240px]">
                          <SelectValue placeholder="选择要编排的规则" />
                        </SelectTrigger>
                        <SelectContent>
                          {categoryWorkflows.map((wf) => (
                            <SelectItem
                              key={wf.id}
                              value={wf.id}
                            >
                              {wf.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      {editingWorkflow && (
                        <Input
                          className="w-[220px]"
                          value={editingWorkflow.name}
                          onChange={(e) =>
                            void saveWorkflow({ ...editingWorkflow, name: e.target.value })
                          }
                        />
                      )}
                    </div>

                    {editingWorkflow && (
                      <div className="flex items-center gap-2">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => setTestingWorkflow(editingWorkflow)}
                        >
                          <Play className="size-3.5 mr-1" />
                          试跑测试
                        </Button>
                        <Switch
                          checked={editingWorkflow.enabled}
                          onCheckedChange={(checked) =>
                            void toggleWorkflowEnabled(editingWorkflow.id, checked)
                          }
                        />
                      </div>
                    )}
                  </div>

                  {editingWorkflow && (
                    <Suspense
                      fallback={
                        <div className="h-[460px] flex-center border border-border rounded-md">
                          <Spin label="正在加载节点编排画布..." />
                        </div>
                      }
                    >
                      <LazyFlowCanvasEditor
                        workflow={editingWorkflow}
                        onChange={(next) => void saveWorkflow(next)}
                      />
                    </Suspense>
                  )}
                </div>
              )}
            </SectionCard>
          )}

          {section.kind === 'checkin' && (
            <SectionCard
              title="弹幕每日签到自动回复"
              description="当观众触发网页端积分签到时，使用已登录直播间账号自动发送弹幕回执"
            >
              <div className="flex flex-col gap-4">
                <SettingRow
                  title="启用自动签到回复"
                  description="需确保已连接弹幕采集并配置主发信账号"
                >
                  <Switch
                    checked={checkInConfig.enabled}
                    onCheckedChange={(v) => void updateCheckInConfig({ enabled: v })}
                  />
                </SettingRow>
                <SettingRow title="发送常规回复弹幕">
                  <Switch
                    checked={checkInConfig.sendReply}
                    onCheckedChange={(v) => void updateCheckInConfig({ sendReply: v })}
                  />
                </SettingRow>
                <FormField label="签到成功回复模板">
                  <Textarea
                    rows={2}
                    value={checkInConfig.successAction.template}
                    onChange={(e) =>
                      void updateCheckInConfig({
                        successAction: { ...checkInConfig.successAction, template: e.target.value },
                      })
                    }
                  />
                </FormField>
                <FormField label="重复签到提示模板">
                  <Textarea
                    rows={2}
                    value={checkInConfig.cooldownAction.template}
                    onChange={(e) =>
                      void updateCheckInConfig({
                        cooldownAction: {
                          ...checkInConfig.cooldownAction,
                          template: e.target.value,
                        },
                      })
                    }
                  />
                </FormField>
                <SettingRow title="启用早鸟签到特别回复">
                  <Switch
                    checked={checkInConfig.earlyBird.enabled}
                    onCheckedChange={(v) =>
                      void updateCheckInConfig({
                        earlyBird: { ...checkInConfig.earlyBird, enabled: v },
                      })
                    }
                  />
                </SettingRow>
                <FormField label="早鸟签到回复模板">
                  <Textarea
                    rows={2}
                    value={checkInConfig.earlyBird.successAction.template}
                    onChange={(e) =>
                      void updateCheckInConfig({
                        earlyBird: {
                          ...checkInConfig.earlyBird,
                          successAction: {
                            ...checkInConfig.earlyBird.successAction,
                            template: e.target.value,
                          },
                        },
                      })
                    }
                  />
                </FormField>
              </div>
            </SectionCard>
          )}

          {section.kind === 'history' && <ActionHistoryPanel />}
          {section.kind === 'data' && <AutoActionDataManager />}
        </div>
      </div>

      <RuleTestDialog
        workflow={testingWorkflow}
        open={Boolean(testingWorkflow)}
        onOpenChange={(open) => {
          if (!open) setTestingWorkflow(null)
        }}
      />
    </div>
  )
}
