import type {
  ObsNativeFilterConfig,
  ObsSceneLayer,
  ObsSourceLayer,
  ObsSourcePositionMode,
  ObsSourceRole,
} from '@vtsuru/scene-core/obs-scene'
import {
  Badge,
  Button,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  SimpleTooltip,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import { BookOpen, Maximize2, RefreshCw, Upload } from 'lucide-react'
import { useRef, useState } from 'react'

import { useAccountDemoMode } from '../../../auth/useAccount'
import { OBS_SOURCE_ROLE_PRESETS } from '../layerFactories'
import { uploadObsSceneAsset } from '../obsSceneApi'
import { ObsSourceFilterPanel } from '../ObsSourceFilterPanel'
import type { ObsLocalBridgeHandle } from '../obsWebsocketBridge'

interface ObsSourceInspectorProps {
  layer: ObsSourceLayer
  canvasWidth: number
  canvasHeight: number
  obsBridge: ObsLocalBridgeHandle
  onUpdateLayer: (layerId: string, updater: (layer: ObsSceneLayer) => void, label?: string) => void
  onOpenObsLink: () => void
  onOpenCaptureGuide: () => void
}

export function ObsSourceInspector({
  layer,
  canvasWidth,
  canvasHeight,
  obsBridge,
  onUpdateLayer,
  onOpenObsLink,
  onOpenCaptureGuide,
}: ObsSourceInspectorProps) {
  const isDemoMode = useAccountDemoMode()
  const refInputRef = useRef<HTMLInputElement | null>(null)
  const [uploadingRef, setUploadingRef] = useState(false)

  const src = layer.obsSource
  const vtsCtrl = src.controller.type === 'vts' ? src.controller : null
  const isVtsPresetMode = vtsCtrl?.positionMode === 'vts-preset'

  const nonBrowserItems = obsBridge.sceneItems.filter((i) => i.inputKind !== 'browser_source')
  const selectedSourceVal = nonBrowserItems.some((i) => i.sourceName === src.sourceName.trim())
    ? src.sourceName.trim()
    : '__custom__'

  const handleUploadRefImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadingRef(true)
    try {
      const asset = await uploadObsSceneAsset(file, isDemoMode)
      onUpdateLayer(layer.id, (d) => {
        if (d.type === 'obs-source') d.obsSource.referenceImageUrl = asset.url
      })
      toast.success('已上传编辑态参考立绘')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '上传参考图失败')
    } finally {
      setUploadingRef(false)
    }
  }

  const applyObsSourceBounds = () => {
    const matched = obsBridge.sceneItems.find((i) => i.sourceName === src.sourceName.trim())
    if (!matched) {
      toast.warning('当前 OBS 场景中未找到该源，请先刷新列表')
      return
    }
    onUpdateLayer(
      layer.id,
      (d) => {
        d.x = matched.x
        d.y = matched.y
        d.width = Math.max(48, matched.width)
        d.height = Math.max(48, matched.height)
        d.rotation = matched.rotation
      },
      '读取 OBS 源位置',
    )
    toast.success(`已同步「${matched.sourceName}」在 OBS 中的位置与尺寸`)
  }

  return (
    <div className="space-y-3">
      <div className="flex-between gap-2">
        <span className="text-xs font-semibold text-foreground">OBS 本地源代理</span>
        <Badge variant="secondary">参与 Z 轴分层</Badge>
      </div>

      <FormField label="源角色">
        <Select
          value={src.role}
          onValueChange={(val) => {
            if (!val) return
            onUpdateLayer(layer.id, (d) => {
              if (d.type !== 'obs-source') return
              d.obsSource.role = val as ObsSourceRole
              if (val === 'vts' && d.obsSource.controller.type !== 'vts') {
                d.obsSource.controller = {
                  type: 'vts',
                  positionMode: 'obs-transform',
                  expressionActive: true,
                }
              }
            })
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {OBS_SOURCE_ROLE_PRESETS.map((r) => (
              <SelectItem
                key={r.role}
                value={r.role}
              >
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <Button
        variant="outline"
        className="w-full"
        onClick={onOpenCaptureGuide}
      >
        <BookOpen />
        查看模型捕获指引
      </Button>

      <FormField label="绑定本地 OBS 源名称">
        <div className="space-y-1.5">
          {obsBridge.connected && nonBrowserItems.length > 0 ? (
            <div className="flex items-center gap-1.5">
              <Select
                value={selectedSourceVal}
                onValueChange={(val) => {
                  if (!val || val === '__custom__') return
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'obs-source') d.obsSource.sourceName = val
                  })
                }}
              >
                <SelectTrigger className="flex-1 min-w-0">
                  <SelectValue placeholder="从 OBS 选择源" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__custom__">手动输入源名称</SelectItem>
                  {nonBrowserItems.map((item) => (
                    <SelectItem
                      key={item.sceneItemId}
                      value={item.sourceName}
                    >
                      {item.sourceName} ({item.inputKind})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <SimpleTooltip content="刷新 OBS 源列表">
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="刷新 OBS 源列表"
                  onClick={() => void obsBridge.refreshSceneItems()}
                >
                  <RefreshCw className="size-3.5" />
                </Button>
              </SimpleTooltip>
            </div>
          ) : null}
          <Input
            value={src.sourceName}
            placeholder="例如：VTube Studio / 游戏捕获"
            onChange={(e) =>
              onUpdateLayer(layer.id, (d) => {
                if (d.type === 'obs-source') d.obsSource.sourceName = e.target.value
              })
            }
          />
        </div>
      </FormField>

      {obsBridge.connected ? (
        <Button
          variant="outline"
          size="xs"
          className="w-full"
          disabled={!src.sourceName.trim()}
          onClick={applyObsSourceBounds}
        >
          <Maximize2 className="size-3.5" />
          <span>读取 OBS 源当前坐标与尺寸</span>
        </Button>
      ) : null}

      <FormField label="编辑态离线参考图（可选）">
        <div className="flex items-center gap-1.5">
          <input
            ref={refInputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => void handleUploadRefImage(e)}
          />
          <Input
            value={src.referenceImageUrl ?? ''}
            placeholder="https://... 或上传参考图"
            onChange={(e) =>
              onUpdateLayer(layer.id, (d) => {
                if (d.type === 'obs-source') {
                  d.obsSource.referenceImageUrl = e.target.value.trim() || undefined
                }
              })
            }
          />
          <SimpleTooltip content="上传参考图片">
            <Button
              variant="outline"
              size="icon-sm"
              disabled={uploadingRef}
              aria-label="上传参考图片"
              onClick={() => refInputRef.current?.click()}
            >
              <Upload className="size-3.5" />
            </Button>
          </SimpleTooltip>
        </div>
      </FormField>

      <Separator />

      <FormField label="软件控制联动">
        <Select
          value={src.controller.type}
          onValueChange={(val) => {
            onUpdateLayer(layer.id, (d) => {
              if (d.type !== 'obs-source') return
              d.obsSource.controller =
                val === 'vts'
                  ? { type: 'vts', positionMode: 'obs-transform', expressionActive: true }
                  : { type: 'none' }
            })
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">无（通用 OBS 源）</SelectItem>
            <SelectItem value="vts">VTube Studio 联动</SelectItem>
          </SelectContent>
        </Select>
      </FormField>

      {vtsCtrl ? (
        <div className="space-y-2.5">
          <FormField label="位置控制方式">
            <ToggleGroup
              value={[vtsCtrl.positionMode]}
              onValueChange={(vals) => {
                const mode = vals[0] as ObsSourcePositionMode | undefined
                if (mode !== 'obs-transform' && mode !== 'vts-preset') return
                onUpdateLayer(layer.id, (d) => {
                  if (d.type !== 'obs-source' || d.obsSource.controller.type !== 'vts') return
                  d.obsSource.controller.positionMode = mode
                  if (mode === 'vts-preset') {
                    d.x = 0
                    d.y = 0
                    d.width = canvasWidth
                    d.height = canvasHeight
                    d.rotation = 0
                  }
                })
              }}
              className="w-full grid grid-cols-2"
            >
              <ToggleGroupItem value="obs-transform">OBS 排版</ToggleGroupItem>
              <ToggleGroupItem value="vts-preset">VTS 机位</ToggleGroupItem>
            </ToggleGroup>
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="机位预设 ID">
              <Input
                value={vtsCtrl.presetId ?? ''}
                placeholder="例如 default-corner"
                onChange={(e) =>
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'obs-source' && d.obsSource.controller.type === 'vts') {
                      d.obsSource.controller.presetId = e.target.value.trim() || undefined
                    }
                  })
                }
              />
            </FormField>
            <FormField label="表情文件名">
              <Input
                value={vtsCtrl.expressionFile ?? ''}
                placeholder="smile.exp3.json"
                onChange={(e) =>
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'obs-source' && d.obsSource.controller.type === 'vts') {
                      d.obsSource.controller.expressionFile = e.target.value.trim() || undefined
                    }
                  })
                }
              />
            </FormField>
            <FormField label="热键 ID">
              <Input
                value={vtsCtrl.hotkeyId ?? ''}
                placeholder="可选热键 ID"
                onChange={(e) =>
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'obs-source' && d.obsSource.controller.type === 'vts') {
                      d.obsSource.controller.hotkeyId = e.target.value.trim() || undefined
                    }
                  })
                }
              />
            </FormField>
            <FormField label="动作宏 ID">
              <Input
                value={vtsCtrl.macroId ?? ''}
                placeholder="可选宏 ID"
                onChange={(e) =>
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'obs-source' && d.obsSource.controller.type === 'vts') {
                      d.obsSource.controller.macroId = e.target.value.trim() || undefined
                    }
                  })
                }
              />
            </FormField>
          </div>
        </div>
      ) : null}

      {!isVtsPresetMode ? (
        <>
          <SettingRow
            variant="compact"
            title="同步裁切框"
            description="将位置与四边裁切同步写入 OBS 变换"
          >
            <Switch
              size="sm"
              checked={Boolean(src.syncCrop)}
              onCheckedChange={(checked) =>
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'obs-source') d.obsSource.syncCrop = checked
                })
              }
            />
          </SettingRow>
          {src.syncCrop ? (
            <div className="grid grid-cols-2 gap-2">
              {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
                <FormField
                  key={side}
                  label={
                    side === 'top'
                      ? '上裁切 (px)'
                      : side === 'bottom'
                        ? '下裁切 (px)'
                        : side === 'left'
                          ? '左裁切 (px)'
                          : '右裁切 (px)'
                  }
                >
                  <NumberField
                    min={0}
                    value={layer.crop?.[side] ?? 0}
                    onValueChange={(v) => {
                      if (typeof v === 'number') {
                        onUpdateLayer(layer.id, (d) => {
                          d.crop = {
                            top: d.crop?.top ?? 0,
                            right: d.crop?.right ?? 0,
                            bottom: d.crop?.bottom ?? 0,
                            left: d.crop?.left ?? 0,
                            [side]: Math.max(0, Math.round(v)),
                          }
                        })
                      }
                    }}
                  />
                </FormField>
              ))}
            </div>
          ) : null}
        </>
      ) : null}

      <ObsSourceFilterPanel
        scope="source"
        targetName={src.sourceName || undefined}
        config={src.filters as ObsNativeFilterConfig | undefined}
        obsBridge={obsBridge}
        onChange={(next) =>
          onUpdateLayer(
            layer.id,
            (d) => {
              if (d.type === 'obs-source') d.obsSource.filters = next as Record<string, unknown>
            },
            '更新源原生滤镜',
          )
        }
        onOpenObsLink={onOpenObsLink}
      />
    </div>
  )
}
