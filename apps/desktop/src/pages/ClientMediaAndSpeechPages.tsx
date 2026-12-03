import { Link, useLocation } from '@tanstack/react-router'
import { resolveObsSyncChannel } from '@vtsuru/danmaku/engines'
import {
  Badge,
  Button,
  buttonVariants,
  FormField,
  Input,
  NumberField,
  PageHeader,
  Progress,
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
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  Download,
  History,
  Mic,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Zap,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import { SectionCard } from '../components/SectionCard'
import { TranscriptionProfileFields } from '../components/TranscriptionProfileFields'
import { useObsStore } from '../stores/obsStore'
import { usePngtuberStore, useSpeechStore } from '../stores/speechAndMediaStore'
import { useTranscriptionStore } from '../stores/transcriptionStore'
import { useVtsStore, type VtsMacro, type VtsPreset } from '../stores/vtsStore'
import { createProfile } from '../transcription/settings'

export function ClientVtsPage() {
  const connected = useVtsStore((s) => s.connected)
  const connecting = useVtsStore((s) => s.connecting)
  const faceFound = useVtsStore((s) => s.faceFound)
  const fps = useVtsStore((s) => s.fps)
  const currentModelName = useVtsStore((s) => s.currentModelName)
  const currentModelTransform = useVtsStore((s) => s.currentModelTransform)
  const availableModels = useVtsStore((s) => s.availableModels)
  const hotkeys = useVtsStore((s) => s.hotkeys)
  const expressions = useVtsStore((s) => s.expressions)
  const items = useVtsStore((s) => s.items)
  const inputParameters = useVtsStore((s) => s.inputParameters)
  const presets = useVtsStore((s) => s.presets)
  const macros = useVtsStore((s) => s.macros)
  const deckTiles = useVtsStore((s) => s.deckTiles)
  const runningMacroId = useVtsStore((s) => s.runningMacroId)
  const macroProgress = useVtsStore((s) => s.macroProgress)
  const history = useVtsStore((s) => s.history)
  const instances = useVtsStore((s) => s.instances)
  const activeInstanceId = useVtsStore((s) => s.activeInstanceId)
  const panic = useVtsStore((s) => s.panic)
  const obsLink = useVtsStore((s) => s.obsLink)

  const connect = useVtsStore((s) => s.connect)
  const disconnect = useVtsStore((s) => s.disconnect)
  const refreshMetadata = useVtsStore((s) => s.refreshMetadata)
  const loadModel = useVtsStore((s) => s.loadModel)
  const triggerHotkey = useVtsStore((s) => s.triggerHotkey)
  const setExpression = useVtsStore((s) => s.setExpression)
  const clearExpressions = useVtsStore((s) => s.clearExpressions)
  const moveModel = useVtsStore((s) => s.moveModel)
  const savePreset = useVtsStore((s) => s.savePreset)
  const applyPreset = useVtsStore((s) => s.applyPreset)
  const deletePreset = useVtsStore((s) => s.deletePreset)
  const saveMacro = useVtsStore((s) => s.saveMacro)
  const runMacro = useVtsStore((s) => s.runMacro)
  const stopMacro = useVtsStore((s) => s.stopMacro)
  const deleteMacro = useVtsStore((s) => s.deleteMacro)
  const saveDeckTiles = useVtsStore((s) => s.saveDeckTiles)
  const runDeckTile = useVtsStore((s) => s.runDeckTile)
  const tintModel = useVtsStore((s) => s.tintModel)
  const dropItem = useVtsStore((s) => s.dropItem)
  const injectParameters = useVtsStore((s) => s.injectParameters)
  const toggleParamHold = useVtsStore((s) => s.toggleParamHold)
  const heldParams = useVtsStore((s) => s.heldParams)
  const updatePanic = useVtsStore((s) => s.updatePanic)
  const panicCalibrate = useVtsStore((s) => s.panicCalibrate)
  const panicResetPhysics = useVtsStore((s) => s.panicResetPhysics)
  const updateObsLink = useVtsStore((s) => s.updateObsLink)
  const saveInstances = useVtsStore((s) => s.saveInstances)

  const [presetName, setPresetName] = useState('')
  const [macroName, setMacroName] = useState('')
  const [dropFile, setDropFile] = useState('')
  const [tintHex, setTintHex] = useState('#ff88cc')
  const [injectParamId, setInjectParamId] = useState('')
  const [injectValue, setInjectValue] = useState(1)
  const [tileTitle, setTileTitle] = useState('')
  const [tileHotkey, setTileHotkey] = useState('')
  const obsScenes = useObsStore((s) => s.scenes)

  const handleSaveCurrentPreset = async () => {
    const p: VtsPreset = {
      id: `vtp-${Date.now().toString(36)}`,
      name: presetName.trim() || `机位 ${presets.length + 1}`,
      positionX: currentModelTransform.positionX,
      positionY: currentModelTransform.positionY,
      size: currentModelTransform.size,
      rotation: currentModelTransform.rotation,
      timeInSeconds: 0.4,
    }
    await savePreset(p)
    setPresetName('')
    toast.success(`已保存模型机位「${p.name}」`)
  }

  const handleCreateQuickMacro = async () => {
    const hotkeyId = hotkeys[0]?.hotkeyID
    const m: VtsMacro = {
      id: `vtm-${Date.now().toString(36)}`,
      name: macroName.trim() || `动作宏 ${macros.length + 1}`,
      steps: [
        ...(hotkeyId ? [{ id: 's1', type: 'hotkey' as const, hotkeyId }] : []),
        { id: 's2', type: 'wait' as const, waitMs: 800 },
        { id: 's3', type: 'colorTint' as const, colorHex: '#ffffff' },
      ],
    }
    await saveMacro(m)
    setMacroName('')
    toast.success(`已创建宏「${m.name}」`)
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="VTube Studio 控制台"
        description="支持多实例连接、VTS Deck 快捷面板、16:9 机位预设、多步宏编排、道具掉落与 OBS 场景联动"
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge tone={connected ? 'success' : 'neutral'}>
              {connected
                ? `已连接 · ${currentModelName || '无模型'} · ${fps} FPS · ${faceFound ? '面部追踪正常' : '未检测到人脸'}`
                : '未连接 VTS'}
            </StatusBadge>
            <Button
              size="xs"
              variant="outline"
              onClick={() => void panicCalibrate()}
            >
              紧急校准
            </Button>
            <Button
              size="xs"
              variant="outline"
              onClick={() => void panicResetPhysics()}
            >
              重置物理
            </Button>
            {connected ? (
              <>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => void refreshMetadata()}
                >
                  <RefreshCw className="size-3.5 mr-1" />
                  刷新模型数据
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={disconnect}
                >
                  断开 VTS
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                disabled={connecting}
                onClick={() => void connect()}
              >
                {connecting ? '连接中...' : '连接 VTS'}
              </Button>
            )}
          </div>
        }
      />

      <Tabs defaultValue="deck">
        <TabsList>
          <TabsTrigger value="deck">VTS Deck 快捷面板</TabsTrigger>
          <TabsTrigger value="control">模型机位 / 宏 / 热键</TabsTrigger>
          <TabsTrigger value="fx">染色 / 道具掉落 / 参数注入</TabsTrigger>
          <TabsTrigger value="settings">连接配置与 OBS 联动</TabsTrigger>
        </TabsList>

        <TabsContent
          value="deck"
          className="mt-4 flex flex-col gap-4"
        >
          <SectionCard title="添加 Deck 快捷磁贴">
            <div className="flex flex-wrap items-end gap-2">
              <FormField
                label="磁贴名称"
                className="w-[180px]"
              >
                <Input
                  value={tileTitle}
                  placeholder="例如: 眨眼比心"
                  onChange={(e) => setTileTitle(e.target.value)}
                />
              </FormField>
              <FormField
                label="绑定热键"
                className="w-[220px]"
              >
                <Select
                  value={tileHotkey}
                  onValueChange={(v) => setTileHotkey(v ?? '')}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="选择 VTS 热键" />
                  </SelectTrigger>
                  <SelectContent>
                    {hotkeys.map((h) => (
                      <SelectItem
                        key={h.hotkeyID}
                        value={h.hotkeyID}
                      >
                        {h.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <Button
                size="sm"
                disabled={!tileHotkey}
                onClick={() => {
                  void saveDeckTiles([
                    ...deckTiles,
                    {
                      id: `tile-${Date.now().toString(36)}`,
                      group: '常用',
                      title:
                        tileTitle.trim() ||
                        hotkeys.find((h) => h.hotkeyID === tileHotkey)?.name ||
                        '热键动作',
                      action: { hotkeyId: tileHotkey },
                    },
                  ])
                  setTileTitle('')
                }}
              >
                <Plus className="size-3.5 mr-1" />
                添加到面板
              </Button>
            </div>
          </SectionCard>

          <SectionCard title="常用一键动作">
            {deckTiles.length === 0 && hotkeys.length === 0 ? (
              <div className="text-xs text-muted-foreground py-6 text-center">
                连接 VTS 后将自动读取热键与表情列表
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                {deckTiles.map((tile) => (
                  <div
                    key={tile.id}
                    className="rounded-md border border-border p-2.5 flex flex-col justify-between gap-2 bg-card"
                  >
                    <Button
                      size="sm"
                      variant="secondary"
                      className="justify-start truncate"
                      onClick={() => void runDeckTile(tile.id)}
                    >
                      <Zap className="size-3.5 mr-1.5 text-brand shrink-0" />
                      <span className="truncate">{tile.title}</span>
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      className="text-muted-foreground self-end h-5 px-1"
                      onClick={() => void saveDeckTiles(deckTiles.filter((t) => t.id !== tile.id))}
                    >
                      移除
                    </Button>
                  </div>
                ))}

                {hotkeys.map((h) => (
                  <Button
                    key={h.hotkeyID}
                    size="sm"
                    variant="outline"
                    className="justify-start truncate"
                    onClick={() => void triggerHotkey(h.hotkeyID)}
                  >
                    <Sparkles className="size-3.5 mr-1.5 shrink-0" />
                    <span className="truncate">{h.name}</span>
                  </Button>
                ))}
              </div>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent
          value="control"
          className="mt-4 flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard
              title="模型变换与机位预设"
              actions={
                availableModels.length > 0 && (
                  <Select
                    onValueChange={(id) => {
                      if (typeof id === 'string' && id) void loadModel(id)
                    }}
                  >
                    <SelectTrigger className="w-[180px]">
                      <SelectValue placeholder="切换当前模型" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableModels.map((m) => (
                        <SelectItem
                          key={m.modelID}
                          value={m.modelID}
                        >
                          {m.modelName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )
              }
            >
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="水平 X (-1 ~ 1)">
                    <NumberField
                      step={0.05}
                      min={-1}
                      max={1}
                      value={Number(currentModelTransform.positionX.toFixed(2))}
                      onValueChange={(v) => void moveModel({ positionX: v ?? 0 })}
                    />
                  </FormField>
                  <FormField label="垂直 Y (-1 ~ 1)">
                    <NumberField
                      step={0.05}
                      min={-1}
                      max={1}
                      value={Number(currentModelTransform.positionY.toFixed(2))}
                      onValueChange={(v) => void moveModel({ positionY: v ?? 0 })}
                    />
                  </FormField>
                  <FormField label="缩放 Size (-100 ~ 100)">
                    <NumberField
                      step={2}
                      min={-100}
                      max={100}
                      value={Math.round(currentModelTransform.size)}
                      onValueChange={(v) => void moveModel({ size: v ?? 0 })}
                    />
                  </FormField>
                  <FormField label="旋转 (°)">
                    <NumberField
                      step={5}
                      min={-180}
                      max={180}
                      value={Math.round(currentModelTransform.rotation)}
                      onValueChange={(v) => void moveModel({ rotation: v ?? 0 })}
                    />
                  </FormField>
                </div>

                <div className="flex gap-2">
                  <Input
                    value={presetName}
                    placeholder="机位名称，例如: 右下角谈天"
                    onChange={(e) => setPresetName(e.target.value)}
                  />
                  <Button
                    size="sm"
                    onClick={() => void handleSaveCurrentPreset()}
                  >
                    保存当前机位
                  </Button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {presets.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center rounded border border-border bg-card"
                    >
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => void applyPreset(p.id)}
                      >
                        {p.name}
                      </Button>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => void deletePreset(p.id)}
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </SectionCard>

            <div className="flex flex-col gap-4">
              <SectionCard
                title="表情开关"
                actions={
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => void clearExpressions()}
                  >
                    重置所有表情
                  </Button>
                }
              >
                <div className="flex flex-wrap gap-2">
                  {expressions.map((exp) => (
                    <Button
                      key={exp.file}
                      size="xs"
                      variant={exp.active ? 'default' : 'outline'}
                      onClick={() => void setExpression(exp.file, !exp.active)}
                    >
                      {exp.name}
                    </Button>
                  ))}
                </div>
              </SectionCard>

              <SectionCard title="多步骤动作宏 (Macro)">
                <div className="flex gap-2 mb-3">
                  <Input
                    value={macroName}
                    placeholder="新宏名称"
                    onChange={(e) => setMacroName(e.target.value)}
                  />
                  <Button
                    size="sm"
                    onClick={() => void handleCreateQuickMacro()}
                  >
                    <Plus className="size-3.5 mr-1" />
                    新建宏
                  </Button>
                </div>

                {runningMacroId && (
                  <div className="mb-3 flex items-center gap-2">
                    <Progress
                      value={macroProgress}
                      className="flex-1"
                    />
                    <Button
                      size="xs"
                      variant="destructive"
                      onClick={stopMacro}
                    >
                      中断
                    </Button>
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  {macros.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded border border-border px-2.5 py-1.5 text-xs"
                    >
                      <span>
                        {m.name} ({m.steps.length} 步)
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() => void runMacro(m.id)}
                        >
                          <Play className="size-3 mr-1" />
                          执行
                        </Button>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          onClick={() => void deleteMacro(m.id)}
                        >
                          <Trash2 className="size-3 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </SectionCard>
            </div>
          </div>
        </TabsContent>

        <TabsContent
          value="fx"
          className="mt-4"
        >
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SectionCard title="模型材质染色">
              <div className="flex flex-col gap-3">
                <FormField label="目标染色色值">
                  <Input
                    value={tintHex}
                    onChange={(e) => setTintHex(e.target.value)}
                  />
                </FormField>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="xs"
                    onClick={() => void tintModel({ colorHex: tintHex })}
                  >
                    <Palette className="size-3.5 mr-1" />
                    应用染色
                  </Button>
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => void tintModel({ rainbow: true })}
                  >
                    随机彩虹色
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => void tintModel({ reset: true })}
                  >
                    恢复原色
                  </Button>
                </div>
              </div>
            </SectionCard>

            <SectionCard title="道具物理掉落">
              <div className="flex flex-col gap-3">
                <FormField label="道具文件名 (Items 目录)">
                  <Input
                    value={dropFile}
                    placeholder="例如: heart.png"
                    onChange={(e) => setDropFile(e.target.value)}
                  />
                </FormField>
                {items.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {items.slice(0, 8).map((it) => (
                      <Button
                        key={it.fileName}
                        size="xs"
                        variant="ghost"
                        onClick={() => setDropFile(it.fileName)}
                      >
                        {it.fileName}
                      </Button>
                    ))}
                  </div>
                )}
                <Button
                  size="sm"
                  disabled={!dropFile.trim()}
                  onClick={() => void dropItem({ fileName: dropFile.trim(), randomX: true })}
                >
                  随机位置空投道具
                </Button>
              </div>
            </SectionCard>

            <SectionCard title="自定义参数注入与锁定 (Hold)">
              <div className="flex flex-col gap-3">
                <FormField label="参数 ID">
                  <Select
                    value={injectParamId}
                    onValueChange={(v) => setInjectParamId(v ?? '')}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="选择 Live2D 参数" />
                    </SelectTrigger>
                    <SelectContent>
                      {inputParameters.map((p) => (
                        <SelectItem
                          key={p.name}
                          value={p.name}
                        >
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField label="目标数值">
                  <NumberField
                    step={0.1}
                    value={injectValue}
                    onValueChange={(v) => setInjectValue(v ?? 0)}
                  />
                </FormField>
                <div className="flex gap-2">
                  <Button
                    size="xs"
                    disabled={!injectParamId}
                    onClick={() =>
                      void injectParameters([{ id: injectParamId, value: injectValue }], 'set')
                    }
                  >
                    单次注入
                  </Button>
                  <Button
                    size="xs"
                    variant={heldParams[injectParamId] ? 'destructive' : 'outline'}
                    disabled={!injectParamId}
                    onClick={() => toggleParamHold(injectParamId, injectValue)}
                  >
                    {heldParams[injectParamId] ? '解除 Hold' : '持续 Hold'}
                  </Button>
                </div>
              </div>
            </SectionCard>
          </div>
        </TabsContent>

        <TabsContent
          value="settings"
          className="mt-4"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="VTS 实例与紧急复位配置">
              <div className="flex flex-col gap-3">
                {instances.map((inst) => (
                  <div
                    key={inst.id}
                    className="rounded border border-border p-3 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span>{inst.name}</span>
                      <Badge variant={inst.id === activeInstanceId ? 'default' : 'outline'}>
                        {inst.id === activeInstanceId ? '当前实例' : '备用'}
                      </Badge>
                    </div>
                    <div className="flex gap-2">
                      <Input
                        value={inst.wsUrl}
                        onChange={(e) =>
                          void saveInstances(
                            instances.map((i) =>
                              i.id === inst.id ? { ...i, wsUrl: e.target.value } : i,
                            ),
                          )
                        }
                      />
                      <Button
                        size="xs"
                        variant="secondary"
                        onClick={() => void connect(inst.id)}
                      >
                        连接
                      </Button>
                    </div>
                  </div>
                ))}

                <FormField label="校准热键 ID">
                  <Input
                    value={panic.calibrateHotkeyId}
                    onChange={(e) => void updatePanic({ calibrateHotkeyId: e.target.value })}
                  />
                </FormField>
                <FormField label="物理重置热键 ID">
                  <Input
                    value={panic.resetPhysicsHotkeyId}
                    onChange={(e) => void updatePanic({ resetPhysicsHotkeyId: e.target.value })}
                  />
                </FormField>
              </div>
            </SectionCard>

            <SectionCard title="OBS 切场自动切换 VTS 机位 & 操作审计">
              <div className="flex flex-col gap-3">
                <SettingRow title="启用 OBS 场景联动 VTS 机位">
                  <Switch
                    checked={obsLink.enabled}
                    onCheckedChange={(v) => void updateObsLink({ enabled: v })}
                  />
                </SettingRow>
                <FormField label="防抖延时 (ms)">
                  <NumberField
                    min={0}
                    max={5000}
                    step={100}
                    value={obsLink.debounceMs}
                    onValueChange={(v) => void updateObsLink({ debounceMs: v ?? 250 })}
                  />
                </FormField>

                {obsScenes.slice(0, 6).map((scene) => (
                  <div
                    key={scene}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate w-[140px]">{scene}</span>
                    <Select
                      value={obsLink.sceneToPresetId[scene] ?? ''}
                      onValueChange={(presetId) =>
                        void updateObsLink({
                          sceneToPresetId: {
                            ...obsLink.sceneToPresetId,
                            [scene]: presetId ?? '',
                          },
                        })
                      }
                    >
                      <SelectTrigger className="flex-1">
                        <SelectValue placeholder="不联动" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="">不联动</SelectItem>
                        {presets.map((p) => (
                          <SelectItem
                            key={p.id}
                            value={p.id}
                          >
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}

                <div className="pt-2 border-t border-border">
                  <div className="text-xs font-medium mb-2 flex items-center gap-1.5">
                    <History className="size-3.5" />
                    最近操作日志 ({history.length})
                  </div>
                  <div className="max-h-36 overflow-y-auto flex flex-col gap-1 text-[11px] text-muted-foreground">
                    {history.slice(0, 10).map((h) => (
                      <div
                        key={h.id}
                        className="flex justify-between gap-2"
                      >
                        <span className="truncate">{h.detail}</span>
                        <StatusBadge tone={h.ok ? 'success' : 'danger'}>
                          {h.ok ? '成功' : '失败'}
                        </StatusBadge>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </SectionCard>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}

export function ClientPngtuberPage() {
  const routeChannel = useLocation({
    select: ({ search }) => (typeof search.channel === 'string' ? search.channel : undefined),
  })
  const channel = usePngtuberStore((s) => s.channel)
  const audioMode = usePngtuberStore((s) => s.audioMode)
  const running = usePngtuberStore((s) => s.running)
  const volume = usePngtuberStore((s) => s.volume)
  const speaking = usePngtuberStore((s) => s.speaking)
  const muted = usePngtuberStore((s) => s.muted)
  const activeExpression = usePngtuberStore((s) => s.activeExpression)
  const expressions = usePngtuberStore((s) => s.expressions)
  const init = usePngtuberStore((s) => s.init)
  const setConfig = usePngtuberStore((s) => s.setConfig)
  const start = usePngtuberStore((s) => s.start)
  const stop = usePngtuberStore((s) => s.stop)
  const toggleMute = usePngtuberStore((s) => s.toggleMute)
  const switchExpression = usePngtuberStore((s) => s.switchExpression)

  useEffect(() => {
    if (typeof routeChannel === 'string')
      setConfig({ channel: resolveObsSyncChannel(routeChannel) })
    void init()
  }, [init, routeChannel, setConfig])

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="PNGtuber 音频实时驱动"
        description="采集本地麦克风或 OBS 音频电平并实时推送口型、音量电平与表情状态到 OBS 浏览器源"
        actions={
          <div className="flex items-center gap-2">
            <Link
              to="/pngtuber/model"
              search={{ channel: resolveObsSyncChannel(channel) }}
              className={buttonVariants({ variant: 'outline' })}
            >
              模型设置
            </Link>
            <StatusBadge tone={running ? 'success' : 'neutral'}>
              {running ? (speaking ? '说话中' : '监听中') : '未启动'}
            </StatusBadge>
            <Button
              size="sm"
              variant="outline"
              onClick={toggleMute}
            >
              {muted ? '取消静音' : '一键闭麦'}
            </Button>
            {running ? (
              <Button
                size="sm"
                variant="destructive"
                onClick={stop}
              >
                <Square className="size-3.5 mr-1" />
                停止驱动
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => void start()}
              >
                <Mic className="size-3.5 mr-1" />
                启动驱动
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <SectionCard title="采集输入配置">
          <div className="flex flex-col gap-3">
            <FormField
              label="同步通道名"
              htmlFor="desktop-pngtuber-channel"
            >
              <Input
                id="desktop-pngtuber-channel"
                value={channel}
                onChange={(e) => setConfig({ channel: e.target.value })}
              />
            </FormField>
            <FormField label="音频来源">
              <Select
                value={audioMode}
                onValueChange={(v) => setConfig({ audioMode: v as 'microphone' | 'obs' })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="microphone">系统麦克风 (WebAudio)</SelectItem>
                  <SelectItem value="obs">OBS 指定音轨电平 (InputVolumeMeters)</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label={`实时音量电平 (${Math.round(volume * 100)}%)`}>
              <Progress value={Math.min(100, Math.round(volume * 100))} />
            </FormField>
          </div>
        </SectionCard>

        <SectionCard title="表情状态切换">
          <div className="grid grid-cols-2 gap-2">
            {expressions.map((exp) => (
              <Button
                key={exp.id}
                size="sm"
                variant={activeExpression === exp.id ? 'default' : 'outline'}
                onClick={() => void switchExpression(exp.id)}
              >
                {exp.name}
              </Button>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  )
}

export function ClientReadDanmakuPage() {
  const canSpeech = useSpeechStore((s) => s.canSpeech)
  const isPaused = useSpeechStore((s) => s.isPaused)
  const isSpeaking = useSpeechStore((s) => s.isSpeaking)
  const speakingText = useSpeechStore((s) => s.speakingText)
  const voices = useSpeechStore((s) => s.voices)
  const queue = useSpeechStore((s) => s.queue)
  const history = useSpeechStore((s) => s.history)
  const settings = useSpeechStore((s) => s.settings)

  const updateSettings = useSpeechStore((s) => s.updateSettings)
  const speakText = useSpeechStore((s) => s.speakText)
  const skipCurrent = useSpeechStore((s) => s.skipCurrent)
  const togglePause = useSpeechStore((s) => s.togglePause)
  const stopAndClear = useSpeechStore((s) => s.stopAndClear)

  const [testLine, setTestLine] = useState('欢迎来到 VTsuru 桌面客户端语音测试')

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="弹幕语音朗读 (TTS)"
        description="支持系统 SpeechSynthesis 与外部 TTS API 音频流，支持声卡设备定向输出与屏蔽词过滤"
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge tone={settings.enabled ? 'success' : 'neutral'}>
              {isSpeaking ? `正在朗读: ${speakingText.slice(0, 14)}` : `排队 ${queue.length} 条`}
            </StatusBadge>
            <Button
              size="xs"
              variant="outline"
              onClick={togglePause}
            >
              <Pause className="size-3.5 mr-1" />
              {isPaused ? '恢复' : '暂停'}
            </Button>
            <Button
              size="xs"
              variant="outline"
              onClick={skipCurrent}
            >
              <SkipForward className="size-3.5 mr-1" />
              跳过当前
            </Button>
            <Button
              size="xs"
              variant="destructive"
              onClick={stopAndClear}
            >
              <Square className="size-3.5 mr-1" />
              清空停播
            </Button>
            <Switch
              checked={settings.enabled}
              onCheckedChange={(v) => void updateSettings({ enabled: v })}
            />
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="引擎与声线设置">
          <div className="flex flex-col gap-3">
            <FormField label="朗读引擎">
              <Select
                value={settings.provider}
                onValueChange={(v) =>
                  void updateSettings({ provider: v as 'browser' | 'custom-api' })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="browser">
                    系统语音库 ({canSpeech ? `${voices.length} 个可用音色` : '不可用'})
                  </SelectItem>
                  <SelectItem value="custom-api">外部自定义 HTTP 音频接口</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            {settings.provider === 'browser' ? (
              <FormField label="系统语音音色">
                <Select
                  value={settings.voiceName}
                  onValueChange={(v) => void updateSettings({ voiceName: v ?? '' })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="默认中文语音" />
                  </SelectTrigger>
                  <SelectContent>
                    {voices.map((v) => (
                      <SelectItem
                        key={v.name}
                        value={v.name}
                      >
                        {v.name} ({v.lang})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            ) : (
              <FormField label="HTTP API URL 模板 (含 {text})">
                <Input
                  value={settings.customApiUrl}
                  placeholder="http://127.0.0.1:9880/?text={text}"
                  onChange={(e) => void updateSettings({ customApiUrl: e.target.value })}
                />
              </FormField>
            )}

            <div className="grid grid-cols-3 gap-3">
              <FormField label="语速">
                <NumberField
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={settings.rate}
                  onValueChange={(v) => void updateSettings({ rate: v ?? 1 })}
                />
              </FormField>
              <FormField label="音调">
                <NumberField
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={settings.pitch}
                  onValueChange={(v) => void updateSettings({ pitch: v ?? 1 })}
                />
              </FormField>
              <FormField label="音量">
                <NumberField
                  min={0}
                  max={1}
                  step={0.1}
                  value={settings.volume}
                  onValueChange={(v) => void updateSettings({ volume: v ?? 0.9 })}
                />
              </FormField>
            </div>

            <div className="flex gap-2 pt-1">
              <Input
                value={testLine}
                onChange={(e) => setTestLine(e.target.value)}
              />
              <Button
                size="sm"
                onClick={() => speakText(testLine)}
              >
                试听朗读
              </Button>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="触发过滤与模板">
          <div className="flex flex-col gap-3">
            <SettingRow title="朗读普通弹幕">
              <Switch
                checked={settings.readDanmaku}
                onCheckedChange={(v) => void updateSettings({ readDanmaku: v })}
              />
            </SettingRow>
            <SettingRow title="朗读礼物投喂">
              <Switch
                checked={settings.readGift}
                onCheckedChange={(v) => void updateSettings({ readGift: v })}
              />
            </SettingRow>
            <SettingRow title="朗读醒目留言 SC">
              <Switch
                checked={settings.readSc}
                onCheckedChange={(v) => void updateSettings({ readSc: v })}
              />
            </SettingRow>
            <SettingRow title="朗读开通大航海">
              <Switch
                checked={settings.readGuard}
                onCheckedChange={(v) => void updateSettings({ readGuard: v })}
              />
            </SettingRow>
            <FormField label="屏蔽关键词（逗号分隔）">
              <Textarea
                rows={2}
                value={settings.blockWords.join(',')}
                onChange={(e) =>
                  void updateSettings({
                    blockWords: e.target.value
                      .split(',')
                      .map((w) => w.trim())
                      .filter(Boolean),
                  })
                }
              />
            </FormField>
            <div className="text-xs text-muted-foreground">最近已播报记录：{history.length} 条</div>
          </div>
        </SectionCard>
      </div>
    </div>
  )
}

export function ClientTranscriptionPage() {
  const running = useTranscriptionStore((s) => s.running)
  const phase = useTranscriptionStore((s) => s.phase)
  const ffmpegAvailable = useTranscriptionStore((s) => s.ffmpegAvailable)
  const ffmpegDownloading = useTranscriptionStore((s) => s.ffmpegDownloading)
  const ffmpegDownloadPct = useTranscriptionStore((s) => s.ffmpegDownloadPct)
  const settings = useTranscriptionStore((s) => s.settings)
  const partialText = useTranscriptionStore((s) => s.partialText)
  const lines = useTranscriptionStore((s) => s.lines)
  const runtimeError = useTranscriptionStore((s) => s.runtimeError)
  const archiveError = useTranscriptionStore((s) => s.archiveError)
  const obsError = useTranscriptionStore((s) => s.obsError)
  const archivePending = useTranscriptionStore((s) => s.archivePending)
  const archivedCount = useTranscriptionStore((s) => s.archivedCount)

  const checkFfmpeg = useTranscriptionStore((s) => s.checkFfmpeg)
  const downloadFfmpeg = useTranscriptionStore((s) => s.downloadFfmpeg)
  const updateSettings = useTranscriptionStore((s) => s.updateSettings)
  const start = useTranscriptionStore((s) => s.start)
  const stop = useTranscriptionStore((s) => s.stop)
  const setCustomFfmpegPath = useTranscriptionStore((s) => s.setCustomFfmpegPath)
  const [ffmpegDraft, setFfmpegDraft] = useState<string>()
  const profile = settings.profiles.find(({ id }) => id === settings.activeProfileId)!

  function saveSettings(patch: Parameters<typeof updateSettings>[0]) {
    void updateSettings(patch).catch((error: unknown) => toast.error(String(error)))
  }

  function addProfile(provider: 'tencent' | 'openai') {
    const next = createProfile(provider)
    saveSettings({ profiles: [...settings.profiles, next], activeProfileId: next.id })
  }

  useEffect(() => {
    void checkFfmpeg().catch((error: unknown) => toast.error(String(error)))
  }, [checkFfmpeg])

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="直播语音实时转写 (ASR)"
        description="基于 FFmpeg PCM 音频流直出接入腾讯云 / OpenAI Realtime，支持 OBS 字幕同步与场次存档"
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge tone={ffmpegAvailable ? 'success' : 'warning'}>
              {ffmpegAvailable ? 'FFmpeg 就绪' : '缺少 FFmpeg'}
            </StatusBadge>
            {!ffmpegAvailable && (
              <Button
                size="xs"
                variant="outline"
                disabled={ffmpegDownloading}
                onClick={() => void downloadFfmpeg()}
              >
                <Download className="size-3.5 mr-1" />
                {ffmpegDownloading ? `下载中 ${ffmpegDownloadPct}%` : '自动下载 FFmpeg'}
              </Button>
            )}
            {running ? (
              <Button
                size="sm"
                variant="destructive"
                disabled={phase === 'stopping'}
                onClick={() => void stop()}
              >
                <Square className="size-3.5 mr-1" />
                停止转写
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => void (archivePending ? stop() : start())}
              >
                <Play className="size-3.5 mr-1" />
                {archivePending ? '重试归档' : '启动转写'}
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="转写引擎配置">
          <div className="flex flex-col gap-3">
            <FormField label="识别配置方案">
              <Select
                disabled={running}
                value={settings.activeProfileId}
                onValueChange={(value) => {
                  if (value) saveSettings({ activeProfileId: value })
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {settings.profiles.map((p) => (
                    <SelectItem
                      key={p.id}
                      value={p.id}
                    >
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={running}
                onClick={() => addProfile('tencent')}
              >
                <Plus />
                新增腾讯云配置
              </Button>
              <Button
                variant="outline"
                disabled={running}
                onClick={() => addProfile('openai')}
              >
                <Plus />
                新增 OpenAI 配置
              </Button>
            </div>
            <TranscriptionProfileFields
              key={profile.id}
              profile={profile}
              disabled={running}
              onSave={(next) =>
                updateSettings({
                  profiles: settings.profiles.map((item) => (item.id === next.id ? next : item)),
                })
              }
            />

            <SettingRow title="同步实时字幕到 OBS 浏览器源">
              <Switch
                checked={settings.syncObsSubtitle}
                onCheckedChange={(v) => void updateSettings({ syncObsSubtitle: v })}
              />
            </SettingRow>

            {settings.syncObsSubtitle && (
              <FormField label="OBS 字幕通道">
                <Input
                  value={settings.obsSubtitleChannel}
                  onChange={(event) =>
                    void updateSettings({ obsSubtitleChannel: event.target.value })
                  }
                />
              </FormField>
            )}

            <FormField
              label="自定义 FFmpeg 路径"
              htmlFor="transcription-ffmpeg-path"
            >
              <div className="flex gap-2">
                <Input
                  id="transcription-ffmpeg-path"
                  value={ffmpegDraft ?? settings.customFfmpegPath}
                  onChange={(event) => setFfmpegDraft(event.target.value)}
                  disabled={running}
                />
                <Button
                  variant="outline"
                  disabled={running || ffmpegDraft === undefined}
                  onClick={() => {
                    if (ffmpegDraft !== undefined) void setCustomFfmpegPath(ffmpegDraft.trim())
                  }}
                >
                  应用路径
                </Button>
              </div>
            </FormField>

            {runtimeError && <div className="text-xs text-destructive">{runtimeError}</div>}
            {archiveError && <div className="text-destructive">归档：{archiveError}</div>}
            {obsError && <div className="text-destructive">OBS 字幕：{obsError}</div>}
          </div>
        </SectionCard>

        <SectionCard title="实时识别结果流">
          <div className="mb-2 text-muted-foreground">已归档 {archivedCount} 条</div>
          {partialText && (
            <div className="mb-2 rounded border border-brand/40 bg-brand/5 px-3 py-2 text-xs text-brand">
              正在识别: {partialText}
            </div>
          )}
          <div className="flex flex-col gap-1.5 max-h-[340px] overflow-y-auto">
            {lines.length === 0 ? (
              <div className="text-xs text-muted-foreground py-8 text-center">
                点击右上角「启动转写」开始实时字幕流
              </div>
            ) : (
              lines.map((line) => (
                <div
                  key={line.id}
                  className="rounded border border-border px-2.5 py-1.5 text-xs flex items-start justify-between gap-2"
                >
                  <span>{line.text}</span>
                  <Badge
                    variant="outline"
                    className="text-[10px] shrink-0"
                  >
                    {new Date(line.endedAt).toLocaleTimeString()}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </SectionCard>
      </div>
    </div>
  )
}
