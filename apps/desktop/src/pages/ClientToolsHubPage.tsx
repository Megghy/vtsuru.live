import {
  Badge,
  Button,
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
  StatusBadge,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import { FolderOpen, Keyboard, Play, Plus, RefreshCw, Square, Trash2, Wrench } from 'lucide-react'
import { useEffect, useState } from 'react'

import { SectionCard } from '../components/SectionCard'
import {
  SHORTCUT_ACTION_META,
  reportShortcutError,
  useOpsStore,
  type ShortcutActionId,
} from '../stores/opsStore'
import { useRpcServerStore } from '../stores/rpcServerStore'
import { CLIENT_FEATURES, useClientRuntime } from '../tauri/runtime'

export function ClientToolsHubPage() {
  const toolsSnapshot = useOpsStore((s) => s.toolsSnapshot)
  const shortcuts = useOpsStore((s) => s.shortcuts)
  const routineConfig = useOpsStore((s) => s.routineConfig)
  const refreshManagedTools = useOpsStore((s) => s.refreshManagedTools)
  const launchTool = useOpsStore((s) => s.launchTool)
  const stopTool = useOpsStore((s) => s.stopTool)
  const openToolDir = useOpsStore((s) => s.openToolDir)
  const configureObsWs = useOpsStore((s) => s.configureObsWs)
  const saveShortcuts = useOpsStore((s) => s.saveShortcuts)
  const executeShortcutAction = useOpsStore((s) => s.executeShortcutAction)
  const updateRoutineConfig = useOpsStore((s) => s.updateRoutineConfig)

  const runtimeVersion = useClientRuntime((s) => s.version)
  const checkFeature = useClientRuntime((s) => s.checkFeature)
  const rpcConnections = useRpcServerStore((s) => s.connections)
  const disconnectClient = useRpcServerStore((s) => s.disconnectClient)

  const [wsPort, setWsPort] = useState(4455)
  const [wsPassword, setWsPassword] = useState('')
  const [newKeyCombo, setNewKeyCombo] = useState('CommandOrControl+Alt+1')
  const [newAction, setNewAction] = useState<ShortcutActionId>('obs_switch_scene')
  const [newParam, setNewParam] = useState('')

  useEffect(() => {
    void refreshManagedTools()
  }, [refreshManagedTools])

  const addShortcut = async () => {
    if (!newKeyCombo.trim()) return
    await saveShortcuts([
      ...shortcuts,
      {
        id: `sc-${Date.now()}`,
        accelerator: newKeyCombo.trim(),
        action: newAction,
        param: newParam.trim() || undefined,
        enabled: true,
      },
    ])
    setNewParam('')
    toast.success('已添加并注册全局快捷键')
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="工具中心与系统桥接"
        description="管理本地 OBS / VTS 进程与目录、一键开播流程、22 项全局快捷键及原生 RPC 服务"
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => void refreshManagedTools()}
          >
            <RefreshCw className="size-3.5 mr-1.5" />
            刷新本地工具状态
          </Button>
        }
      />

      <Tabs defaultValue="tools">
        <TabsList>
          <TabsTrigger value="tools">托管应用 (OBS / VTS)</TabsTrigger>
          <TabsTrigger value="routine">开播流水线配置</TabsTrigger>
          <TabsTrigger value="shortcuts">全局快捷键 ({shortcuts.length})</TabsTrigger>
          <TabsTrigger value="rpc">原生能力与 RPC</TabsTrigger>
        </TabsList>

        <TabsContent
          value="tools"
          className="mt-4 flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <SectionCard
              title="OBS Studio"
              description={toolsSnapshot.obs?.executablePath || '自动探测常见安装路径'}
              actions={
                <StatusBadge tone={toolsSnapshot.obs?.running ? 'success' : 'neutral'}>
                  {toolsSnapshot.obs?.running ? '运行中' : '未运行'}
                </StatusBadge>
              }
            >
              <div className="flex flex-wrap gap-2">
                <Button
                  size="xs"
                  onClick={() => void launchTool('obs')}
                >
                  <Play className="size-3.5 mr-1" />
                  启动 OBS
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => void stopTool('obs')}
                >
                  <Square className="size-3.5 mr-1" />
                  关闭 OBS
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => void openToolDir('obs_config')}
                >
                  <FolderOpen className="size-3.5 mr-1" />
                  配置目录
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => void openToolDir('obs_plugins')}
                >
                  <FolderOpen className="size-3.5 mr-1" />
                  插件目录
                </Button>
              </div>
            </SectionCard>

            <SectionCard
              title="VTube Studio"
              description={toolsSnapshot.vts?.executablePath || '自动探测 Steam / 本地路径'}
              actions={
                <StatusBadge tone={toolsSnapshot.vts?.running ? 'success' : 'neutral'}>
                  {toolsSnapshot.vts?.running ? '运行中' : '未运行'}
                </StatusBadge>
              }
            >
              <div className="flex flex-wrap gap-2">
                <Button
                  size="xs"
                  onClick={() => void launchTool('vts')}
                >
                  <Play className="size-3.5 mr-1" />
                  启动 VTS
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => void stopTool('vts')}
                >
                  <Square className="size-3.5 mr-1" />
                  关闭 VTS
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => void openToolDir('vts_models')}
                >
                  <FolderOpen className="size-3.5 mr-1" />
                  模型目录
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => void openToolDir('vts_items')}
                >
                  <FolderOpen className="size-3.5 mr-1" />
                  道具目录
                </Button>
              </div>
            </SectionCard>
          </div>

          <SectionCard
            title="一键注入 OBS WebSocket v5 服务端配置"
            description="直接修改本地 obs-websocket global.ini 并生成一致的连接凭据"
          >
            <div className="flex flex-wrap items-end gap-3">
              <FormField
                label="端口"
                className="w-[140px]"
              >
                <NumberField
                  min={1024}
                  max={65535}
                  value={wsPort}
                  onValueChange={(v) => setWsPort(v ?? 4455)}
                />
              </FormField>
              <FormField
                label="连接密码（可选）"
                className="flex-1 min-w-[200px]"
              >
                <Input
                  type="password"
                  value={wsPassword}
                  onChange={(e) => setWsPassword(e.target.value)}
                />
              </FormField>
              <Button
                size="sm"
                onClick={() => void configureObsWs(wsPort, wsPassword)}
              >
                <Wrench className="size-3.5 mr-1.5" />
                写入 OBS 配置
              </Button>
            </div>
          </SectionCard>
        </TabsContent>

        <TabsContent
          value="routine"
          className="mt-4"
        >
          <SectionCard title="一键开播 / 下播默认编排">
            <div className="flex flex-col gap-3">
              <SettingRow title="开播自动拉起 VTube Studio">
                <Switch
                  checked={routineConfig.launchVts}
                  onCheckedChange={(v) => void updateRoutineConfig({ launchVts: v })}
                />
              </SettingRow>
              <SettingRow title="开播自动拉起 OBS Studio">
                <Switch
                  checked={routineConfig.launchObs}
                  onCheckedChange={(v) => void updateRoutineConfig({ launchObs: v })}
                />
              </SettingRow>
              <SettingRow title="开播自动开启 OBS 回放缓存">
                <Switch
                  checked={routineConfig.obsEnableReplayBuffer}
                  onCheckedChange={(v) => void updateRoutineConfig({ obsEnableReplayBuffer: v })}
                />
              </SettingRow>
              <SettingRow title="下播自动停止 OBS 推流">
                <Switch
                  checked={routineConfig.obsStopStreamOnEnd}
                  onCheckedChange={(v) => void updateRoutineConfig({ obsStopStreamOnEnd: v })}
                />
              </SettingRow>
              <SettingRow title="开播同时打开弹幕透明浮窗">
                <Switch
                  checked={routineConfig.openDanmakuWindow}
                  onCheckedChange={(v) => void updateRoutineConfig({ openDanmakuWindow: v })}
                />
              </SettingRow>
              <SettingRow title="开播同时开启实时语音转写">
                <Switch
                  checked={routineConfig.startTranscription}
                  onCheckedChange={(v) => void updateRoutineConfig({ startTranscription: v })}
                />
              </SettingRow>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                <FormField label="开播切换 OBS 场景名">
                  <Input
                    value={routineConfig.obsStartScene}
                    placeholder="例如: 直播主场景"
                    onChange={(e) => void updateRoutineConfig({ obsStartScene: e.target.value })}
                  />
                </FormField>
                <FormField label="下播切换 OBS 场景名">
                  <Input
                    value={routineConfig.obsStopScene}
                    placeholder="例如: 下播片尾"
                    onChange={(e) => void updateRoutineConfig({ obsStopScene: e.target.value })}
                  />
                </FormField>
              </div>
            </div>
          </SectionCard>
        </TabsContent>

        <TabsContent
          value="shortcuts"
          className="mt-4 flex flex-col gap-4"
        >
          <SectionCard title="新增系统全局热键（22 种桌面动作）">
            <div className="flex flex-wrap items-end gap-2">
              <FormField
                label="热键组合"
                className="w-[200px]"
              >
                <Input
                  value={newKeyCombo}
                  placeholder="CommandOrControl+Shift+1"
                  onChange={(e) => setNewKeyCombo(e.target.value)}
                />
              </FormField>
              <FormField
                label="触发动作"
                className="w-[240px]"
              >
                <Select
                  value={newAction}
                  onValueChange={(v) => setNewAction(v as ShortcutActionId)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SHORTCUT_ACTION_META.map((m) => (
                      <SelectItem
                        key={m.action}
                        value={m.action}
                      >
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField
                label="附加参数（场景名/Preset/ID）"
                className="flex-1 min-w-[180px]"
              >
                <Input
                  value={newParam}
                  onChange={(e) => setNewParam(e.target.value)}
                />
              </FormField>
              <Button
                size="sm"
                onClick={() => void addShortcut()}
              >
                <Plus className="size-3.5 mr-1" />
                注册热键
              </Button>
            </div>
          </SectionCard>

          <SectionCard title="已配置热键列表">
            <div className="flex flex-col gap-2">
              {shortcuts.length === 0 ? (
                <div className="text-xs text-muted-foreground py-4 text-center">
                  尚未注册全局热键
                </div>
              ) : (
                shortcuts.map((item) => {
                  const meta = SHORTCUT_ACTION_META.find((m) => m.action === item.action)
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded border border-border px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Keyboard className="size-3.5 text-brand shrink-0" />
                        <Badge
                          variant="outline"
                          className="font-mono"
                        >
                          {item.accelerator}
                        </Badge>
                        <span className="font-medium truncate">{meta?.label ?? item.action}</span>
                        {item.param && (
                          <span className="text-muted-foreground truncate">({item.param})</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={() =>
                            void executeShortcutAction(item.action, item.param).catch(
                              reportShortcutError,
                            )
                          }
                        >
                          测试触发
                        </Button>
                        <Switch
                          checked={item.enabled}
                          onCheckedChange={(checked) =>
                            void saveShortcuts(
                              shortcuts.map((s) =>
                                s.id === item.id ? { ...s, enabled: checked } : s,
                              ),
                            )
                          }
                        />
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() =>
                            void saveShortcuts(shortcuts.filter((s) => s.id !== item.id))
                          }
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </SectionCard>
        </TabsContent>

        <TabsContent
          value="rpc"
          className="mt-4 flex flex-col gap-4"
        >
          <SectionCard
            title={`Tauri 原生能力版本矩阵（当前宿主 v${runtimeVersion ?? 'Web'}）`}
            description="基于 CLIENT_FEATURES 自动检查 44 项原生命令最低版本号可用性"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {CLIENT_FEATURES.map((f) => {
                const status = checkFeature(f.key)
                return (
                  <div
                    key={f.key}
                    className="flex items-center justify-between gap-2 rounded border border-border px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium">{f.label}</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        最低要求 v{f.minVersion}
                        {f.requiredCapability ? ` · 需要能力 ${f.requiredCapability}` : ''}
                      </div>
                    </div>
                    <StatusBadge tone={status.supported ? 'success' : 'warning'}>
                      {status.supported ? '可用' : '需客户端'}
                    </StatusBadge>
                  </div>
                )
              })}
            </div>
          </SectionCard>

          <SectionCard
            title="本地 RPC 总线活动连接（ws://127.0.0.1:29304）"
            description="主站浏览器与第三方扩展可通过双工 RPC 调用桌面 OBS/VTS/FS/代理请求能力"
          >
            {rpcConnections.length === 0 ? (
              <div className="text-xs text-muted-foreground py-3">当前无外部网页端连接</div>
            ) : (
              <div className="flex flex-col gap-2">
                {rpcConnections.map((c) => (
                  <div
                    key={c.connId}
                    className="flex items-center justify-between rounded border border-border px-3 py-2 text-xs"
                  >
                    <div className="font-mono">
                      #{c.connId} · {c.origin || 'Browser Client'}
                    </div>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => void disconnectClient(c.connId)}
                    >
                      断开会话
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </TabsContent>
      </Tabs>
    </div>
  )
}
