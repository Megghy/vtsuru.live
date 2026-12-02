import {
  buildObsScenePlayerUrl,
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
  toast,
} from '@vtsuru/ui'
import {
  CheckCircle2,
  ExternalLink,
  Layers,
  Link2,
  Plug,
  Send,
  Sparkles,
  Unplug,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import type { ObsLocalBridgeHandle } from './obsWebsocketBridge'

interface ObsCompositionModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  doc: ObsSceneDocument
  shareKey: string
  projectName: string
  rawAuthToken?: string
  obsBridge: ObsLocalBridgeHandle
}

export function ObsCompositionModal({
  open,
  onOpenChange,
  doc,
  shareKey,
  projectName,
  rawAuthToken,
  obsBridge,
}: ObsCompositionModalProps) {
  const [targetObsScene, setTargetObsScene] = useState('')
  const [pushingSlotKey, setPushingSlotKey] = useState<string | null>(null)

  const plan = useMemo(() => buildSceneCompositionPlan(doc), [doc])
  const requiresToken = useMemo(() => documentRequiresAuthToken(doc), [doc])
  const authToken = requiresToken ? rawAuthToken : undefined
  const stackTopToBottom = useMemo(() => plan.activeStack.toReversed(), [plan.activeStack])

  const unusedSlotDefs = useMemo(
    () =>
      plan.unusedSlotKeys.map((key) => ({
        key,
        label: `备用槽位 ${key}`,
        url: buildObsScenePlayerUrl(shareKey, undefined, authToken, key),
      })),
    [authToken, plan.unusedSlotKeys, shareKey],
  )

  const effectiveTargetScene = targetObsScene || obsBridge.currentScene || obsBridge.scenes[0] || ''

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

  const handlePushSlotToObs = async (slotKey: string, label: string, url: string) => {
    if (!effectiveTargetScene) {
      toast.warning('请先选择目标 OBS 场景')
      return
    }
    setPushingSlotKey(slotKey)
    try {
      const sourceName =
        plan.mode === 'single' ? `VTsuru - ${projectName}` : `VTsuru - ${projectName} [${label}]`
      const res = await obsBridge.pushBrowserSource({
        sceneName: effectiveTargetScene,
        sourceName,
        url,
        width: doc.canvas.width,
        height: doc.canvas.height,
      })
      if (res.ok) toast.success(res.message || '已写入 OBS 浏览器源')
      else toast.error(res.message || '写入 OBS 失败')
    } finally {
      setPushingSlotKey(null)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="size-4 text-[var(--brand)]" />
            <span>OBS 浏览器源槽位与合成编排</span>
          </DialogTitle>
          <DialogDescription>
            {plan.mode === 'sliced'
              ? '当前场景包含 OBS 原生源占位，系统已按层级顺序自动切分为多个浏览器源槽位，请按从底到顶顺序添加到 OBS。'
              : '当前场景不含 OBS 原生源占位，仅需添加一个全量浏览器源即可。'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 max-h-[65vh] overflow-y-auto scrollbar-thin pr-1">
          {requiresToken ? (
            <Alert>
              <AlertDescription className="text-xs">
                场景包含弹幕机等鉴权模块，链接已自动附带账号 Token，请妥善保管勿公开泄露。
              </AlertDescription>
            </Alert>
          ) : null}

          {/* 使用中的槽位 URL */}
          <div className="space-y-2.5">
            {plan.slots.map((slot) => {
              const url = buildObsScenePlayerUrl(shareKey, undefined, authToken, slot.slotParam)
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
                          disabled={pushingSlotKey === slot.key}
                          onClick={() => void handlePushSlotToObs(slot.key, slot.label, url)}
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

          {/* 备用/空置槽位列表 */}
          {unusedSlotDefs.length > 0 ? (
            <div className="rounded-lg border border-dashed border-border p-3 space-y-2">
              <div className="text-xs font-medium text-muted-foreground">
                其他子场景使用的备用槽位（建议一并添加到 OBS 保持切换连贯）
              </div>
              {unusedSlotDefs.map((slot) => (
                <div
                  key={slot.key}
                  className="flex items-center gap-2"
                >
                  <Badge variant="outline">slot={slot.key}</Badge>
                  <Input
                    readOnly
                    value={slot.url}
                    className="font-mono text-xs flex-1"
                  />
                  <CopyButton
                    text={slot.url}
                    label="复制"
                    toastMessage={`已复制槽位 ${slot.key}`}
                  />
                </div>
              ))}
            </div>
          ) : null}

          {/* Z 轴合成顺序图（自顶向下） */}
          {stackTopToBottom.length > 0 ? (
            <div className="rounded-lg border border-border p-3 space-y-2">
              <div className="flex-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Layers className="size-3.5 text-[var(--brand)]" />
                  <span>当前子场景合成堆叠顺序（自顶向下，对应 OBS 列表顺序）</span>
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

            {obsBridge.error ? <p className="text-xs text-destructive">{obsBridge.error}</p> : null}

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
        </div>

        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}
