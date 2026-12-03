import {
  buildSceneCompositionPlan,
  documentRequiresAuthToken,
  type ObsSceneDocument,
} from '@vtsuru/scene-core/obs-scene'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SimpleTooltip,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import {
  CheckCircle2,
  ExternalLink,
  Layers,
  Link2,
  Plug,
  Rocket,
  Send,
  Sparkles,
  Unplug,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { ObsModelCaptureGuide } from './ObsModelCaptureGuide'
import { buildObsSceneLayoutRequest, buildSceneSlotSources } from './obsSceneLayout'
import type { ObsLocalBridgeHandle } from './obsWebsocketBridge'

export type ObsSetupTab = 'layout' | 'capture' | 'connection'

interface ObsCompositionModalProps {
  tab: ObsSetupTab | null
  onTabChange: (tab: ObsSetupTab | null) => void
  doc: ObsSceneDocument
  shareKey: string
  projectName: string
  rawAuthToken?: string
  obsBridge: ObsLocalBridgeHandle
  hasPublished: boolean
  hasUnpublishedChanges: boolean
  publishing: boolean
  onPublish: () => void
}

export function ObsCompositionModal({
  tab,
  onTabChange,
  doc,
  shareKey,
  projectName,
  rawAuthToken,
  obsBridge,
  hasPublished,
  hasUnpublishedChanges,
  publishing,
  onPublish,
}: ObsCompositionModalProps) {
  const [targetObsScene, setTargetObsScene] = useState('')
  const [pushingSlotKey, setPushingSlotKey] = useState<string | null>(null)
  const [syncWarnings, setSyncWarnings] = useState<string[]>([])

  const plan = useMemo(() => buildSceneCompositionPlan(doc), [doc])
  const requiresToken = useMemo(() => documentRequiresAuthToken(doc), [doc])
  const authToken = requiresToken ? rawAuthToken : undefined
  const stackTopToBottom = useMemo(() => plan.activeStack.toReversed(), [plan.activeStack])

  const effectiveTargetScene = obsBridge.scenes.includes(targetObsScene)
    ? targetObsScene
    : obsBridge.currentScene || obsBridge.scenes[0] || ''
  const slotSources = buildSceneSlotSources({
    plan,
    canvas: doc.canvas,
    projectName,
    shareKey,
    authToken,
  })
  const canPush = Boolean(
    obsBridge.connected &&
    effectiveTargetScene &&
    shareKey &&
    hasPublished &&
    !hasUnpublishedChanges &&
    (!requiresToken || authToken) &&
    pushingSlotKey === null,
  )

  const handleConnectDirect = async () => {
    const ok = await obsBridge.connectDirect()
    if (ok) {
      toast.success('已直连本地 OBS WebSocket')
    } else {
      toast.error(obsBridge.error || '直连 OBS WebSocket 失败')
    }
  }

  const handleTestBridge = async () => {
    const ok = await obsBridge.testDesktopBridge()
    if (ok) {
      toast.success('桌面端 OBS 桥接已就绪')
    } else {
      toast.warning('未检测到桌面客户端桥接，请在下方直连 OBS WebSocket')
    }
  }

  const handlePushSlotToObs = async (slotKey: string) => {
    const source = slotSources.get(slotKey)
    if (!canPush || !source) return
    setPushingSlotKey(slotKey)
    try {
      const res = await obsBridge.pushBrowserSource({ sceneName: effectiveTargetScene, ...source })
      if (res.ok) toast.success(res.message || '已写入 OBS 浏览器源')
      else toast.error(res.message || '写入 OBS 失败')
    } finally {
      setPushingSlotKey(null)
    }
  }

  async function handleSyncLayout() {
    if (!canPush) return
    setPushingSlotKey('layout')
    setSyncWarnings([])
    try {
      const result = await obsBridge.syncSceneLayout(
        buildObsSceneLayoutRequest(plan, doc.canvas, effectiveTargetScene, slotSources),
      )
      setSyncWarnings(result.warnings ?? [])
      if (!result.ok) toast.error(result.message || '同步 OBS 布局失败')
      else if (result.warnings?.length) toast.warning(result.message || '部分 OBS 来源待处理')
      else toast.success(result.message || '已同步 OBS 分层布局')
    } finally {
      setPushingSlotKey(null)
    }
  }

  return (
    <Dialog
      open={tab !== null}
      onOpenChange={(open) => {
        if (!open) onTabChange(null)
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="size-4 text-[var(--brand)]" />
            <span>OBS 浏览器源槽位与分层接入</span>
          </DialogTitle>
          <DialogDescription>
            {plan.mode === 'sliced'
              ? '按画布层级将网页图层和本地采集来源组合到 OBS 场景。'
              : '当前场景使用一个浏览器源，包含全部网页图层。'}
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={tab ?? 'layout'}
          onValueChange={(value) => onTabChange(value as ObsSetupTab)}
        >
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="layout">分层布局</TabsTrigger>
            <TabsTrigger value="capture">模型捕获</TabsTrigger>
            <TabsTrigger value="connection">OBS 连接</TabsTrigger>
          </TabsList>
          <TabsContent
            value="layout"
            className="max-h-[58dvh] space-y-4 overflow-y-auto scrollbar-thin pr-1"
          >
            {!hasPublished || hasUnpublishedChanges ? (
              <Alert>
                <Rocket />
                <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {hasPublished
                      ? '发布画布修改后，OBS 浏览器源会更新。'
                      : '请先发布当前场景，再将浏览器源添加到 OBS。'}
                  </span>
                  <Button
                    disabled={publishing}
                    onClick={onPublish}
                  >
                    {publishing ? '发布中…' : '发布场景'}
                  </Button>
                </AlertDescription>
              </Alert>
            ) : null}
            {requiresToken ? (
              <Alert>
                <AlertDescription className="text-xs">
                  场景包含弹幕机等鉴权模块，链接已自动附带账号 Token，请妥善保管勿公开泄露。
                </AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  variant="outline"
                  onClick={() => onTabChange('connection')}
                >
                  <Plug />
                  {obsBridge.connected
                    ? `OBS 场景 ${effectiveTargetScene || '未选择'}`
                    : '连接本地 OBS'}
                </Button>
                <Button
                  variant="brand"
                  disabled={!canPush}
                  onClick={() => void handleSyncLayout()}
                >
                  <Send />
                  {pushingSlotKey === 'layout' ? '同步中…' : '一键同步分层布局到 OBS'}
                </Button>
              </div>
              {syncWarnings.length > 0 && (
                <Alert>
                  <AlertDescription>
                    <ul className="list-disc pl-4">
                      {syncWarnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}
            </div>
            <p className="text-sm">
              浏览器源尺寸 {doc.canvas.width} × {doc.canvas.height}
            </p>
            <div className="space-y-2.5">
              {plan.slots.map((slot) => {
                const { url } = slotSources.get(slot.key)!
                const isPrimary = slot.key === plan.primaryDriverSlotKey
                const isUnused = plan.unusedSlotKeys.includes(slot.key)
                return (
                  <div
                    key={slot.key}
                    className="rounded-lg border border-border bg-muted/25 p-3 space-y-2"
                  >
                    <div className="flex-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-semibold text-foreground">{slot.label}</span>
                        <Badge variant="outline">slot={slot.slotParam ?? 'main'}</Badge>
                        {isPrimary ? <Badge variant="secondary">主控槽位</Badge> : null}
                        {isUnused ? <Badge variant="outline">当前子场景空置</Badge> : null}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <CopyButton
                          text={url}
                          label="复制链接"
                          toastMessage={`已复制 ${slot.label} 链接`}
                        />
                        {obsBridge.connected ? (
                          <Button
                            variant="secondary"
                            size="xs"
                            disabled={!canPush}
                            onClick={() => void handlePushSlotToObs(slot.key)}
                          >
                            <Send className="size-3" />
                            <span>{pushingSlotKey === slot.key ? '写入中...' : '推入 OBS'}</span>
                          </Button>
                        ) : null}
                        <SimpleTooltip content="在新标签页预览该槽位">
                          <Button
                            variant="outline"
                            size="icon-sm"
                            onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
                            aria-label="打开槽位预览"
                          >
                            <ExternalLink className="size-3.5" />
                          </Button>
                        </SimpleTooltip>
                      </div>
                    </div>
                    <Input
                      readOnly
                      value={url}
                      className="font-mono text-xs"
                    />
                  </div>
                )
              })}
            </div>

            {/* Z 轴合成顺序图（自顶向下） */}
            {stackTopToBottom.length > 0 ? (
              <div className="rounded-lg border border-border p-3 space-y-2">
                <div className="flex-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Layers className="size-3.5 text-[var(--brand)]" />
                    <span>OBS 来源顺序（从上到下）</span>
                  </div>
                  <Badge variant="secondary">{stackTopToBottom.length} 项</Badge>
                </div>
                <div className="space-y-1">
                  {stackTopToBottom.map((entry, idx) => (
                    <div
                      key={
                        entry.kind === 'obs-source'
                          ? `obs-${entry.layerId}`
                          : `slot-${entry.slotKey}-${idx}`
                      }
                      className={`flex-between text-xs rounded-md border px-2.5 py-1.5 ${
                        entry.kind === 'obs-source'
                          ? 'border-amber-400/40 bg-amber-500/10 text-foreground'
                          : 'border-border bg-muted/40 text-muted-foreground'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        {entry.kind === 'obs-source' ? (
                          <Sparkles className="size-3.5 text-amber-400 shrink-0" />
                        ) : (
                          <Layers className="size-3.5 text-sky-400 shrink-0" />
                        )}
                        <span>
                          {idx + 1}.{' '}
                          {entry.kind === 'obs-source'
                            ? `OBS 原生源：${entry.layer.obsSource.sourceName || entry.layer.name}`
                            : `浏览器槽位：${entry.label}（${entry.layerIds.length} 个图层）`}
                        </span>
                      </span>
                      <Badge variant={entry.kind === 'obs-source' ? 'outline' : 'secondary'}>
                        {entry.kind === 'obs-source' ? 'OBS 源' : entry.slotKey}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <Separator />
          </TabsContent>
          <TabsContent
            value="capture"
            className="max-h-[58dvh] overflow-y-auto scrollbar-thin pr-1"
          >
            <ObsModelCaptureGuide />
          </TabsContent>
          <TabsContent
            value="connection"
            className="max-h-[58dvh] overflow-y-auto scrollbar-thin pr-1"
          >
            {/* OBS WebSocket 直连与桌面桥接调试助手 */}
            <div className="rounded-lg border border-border bg-muted/25 p-3 space-y-3">
              <div className="flex-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    本地 OBS WebSocket 调试连接
                  </span>
                  <StatusBadge tone={obsBridge.hasBridge ? 'success' : 'neutral'}>
                    {obsBridge.transport === 'client-rpc'
                      ? '桌面桥接'
                      : obsBridge.connected
                        ? 'WebSocket 已连'
                        : '未连接'}
                  </StatusBadge>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={obsBridge.connecting}
                    onClick={() => void handleTestBridge()}
                  >
                    <Plug className="size-3" />
                    <span>探测桌面桥接</span>
                  </Button>
                  {obsBridge.connected ? (
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => void obsBridge.disconnect()}
                    >
                      <Unplug className="size-3" />
                      <span>断开</span>
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-[1fr_130px_auto] gap-2 items-end">
                <FormField label="OBS WebSocket 地址">
                  <Input
                    value={obsBridge.directAddress}
                    placeholder="ws://127.0.0.1:4455"
                    onChange={(e) => obsBridge.setDirectAddress(e.target.value)}
                  />
                </FormField>
                <FormField label="连接密码">
                  <Input
                    type="password"
                    value={obsBridge.directPassword}
                    placeholder="可选"
                    onChange={(e) => obsBridge.setDirectPassword(e.target.value)}
                  />
                </FormField>
                <Button
                  variant="brand"
                  disabled={obsBridge.connecting}
                  onClick={() => void handleConnectDirect()}
                >
                  {obsBridge.connecting ? '连接中...' : '直连测试'}
                </Button>
              </div>

              {obsBridge.error ? (
                <p className="text-xs text-destructive">{obsBridge.error}</p>
              ) : null}

              {obsBridge.connected ? (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-1.5 text-xs text-emerald-500">
                    <CheckCircle2 className="size-3.5" />
                    <span>
                      当前 OBS 场景：{obsBridge.currentScene || '-'}（{obsBridge.baseWidth}×
                      {obsBridge.baseHeight}）
                    </span>
                  </div>
                  {obsBridge.scenes.length > 0 ? (
                    <div className="flex items-end gap-2">
                      <FormField
                        label="目标 OBS 场景"
                        className="flex-1 min-w-0"
                      >
                        <Select
                          value={effectiveTargetScene}
                          onValueChange={(v) => {
                            if (v) setTargetObsScene(v)
                          }}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="选择 OBS 场景" />
                          </SelectTrigger>
                          <SelectContent>
                            {obsBridge.scenes.map((s) => (
                              <SelectItem
                                key={s}
                                value={s}
                              >
                                {s}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormField>
                      <Button
                        variant="outline"
                        onClick={async () => {
                          if (!effectiveTargetScene) return
                          const res = await obsBridge.switchObsScene(effectiveTargetScene)
                          if (res.ok) toast.success(`已切换 OBS 到「${effectiveTargetScene}」`)
                          else toast.error(res.message || '切换 OBS 场景失败')
                        }}
                      >
                        测试切场
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}
