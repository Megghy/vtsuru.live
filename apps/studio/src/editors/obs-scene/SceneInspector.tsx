import {
  getMaskShapePreset,
  MASK_SHAPE_PRESETS,
  type ObsLayerMaskShape,
  type ObsNativeFilterConfig,
  type ObsSceneDocument,
  type ObsSceneLayer,
  type ObsSceneTransition,
  type WidgetConfigMode,
} from '@vtsuru/scene-core/obs-scene'
import {
  Button,
  ColorPicker,
  FormField,
  NumberField,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  SimpleTooltip,
  Slider,
  Switch,
} from '@vtsuru/ui'
import { Input } from '@vtsuru/ui'
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  FolderOpen,
  FolderOutput,
  Group,
  Trash2,
} from 'lucide-react'

import {
  GroupLayerInspector,
  IframeLayerInspector,
  ImageLayerInspector,
  MarqueeLayerInspector,
  ShapeLayerInspector,
  SlideshowLayerInspector,
  TextLayerInspector,
  VideoLayerInspector,
} from './inspectors/MediaAndBasicInspector'
import { ObsSourceInspector } from './inspectors/ObsSourceInspector'
import { VfxInspector } from './inspectors/VfxInspector'
import { ObsModuleInspector, VtsuruWidgetInspector } from './inspectors/WidgetAndModuleInspector'
import { CANVAS_PRESETS, LAYER_TYPE_LABEL_MAP } from './layerFactories'
import { ObsSourceFilterPanel } from './ObsSourceFilterPanel'
import type { ObsLocalBridgeHandle } from './obsWebsocketBridge'
import { isLayerInGlobalScope } from './sceneTreeUtils'

interface SceneInspectorProps {
  doc: ObsSceneDocument
  selectedLayerIds: string[]
  selectedParentGroup: ObsSceneLayer | null
  canGroupSelected: boolean
  lockAspect: boolean
  obsBridge: ObsLocalBridgeHandle
  onToggleLockAspect: (locked: boolean) => void
  onUpdateLayer: (layerId: string, updater: (layer: ObsSceneLayer) => void, label?: string) => void
  onDeleteSelected: () => void
  onGroupSelected: () => void
  onAlignSelected: (mode: 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom') => void
  onSelectLayers: (ids: string[]) => void
  onSetEditingGroupId: (id: string | null) => void
  onMoveOutOfGroup: (layerId: string) => void
  onMoveLayerScope: (layerId: string, scope: 'scene' | 'global') => void
  onEnterGroup: (groupId: string) => void
  onFitGroupBounds: (groupId: string) => void
  onSetWidgetConfigMode: (
    layerId: string,
    mode: WidgetConfigMode,
    sharedChannel?: string,
  ) => Promise<void>
  onOpenWidgetConfig: (layerId: string) => void
  onOpenObsLink: () => void
  onOpenCaptureGuide: () => void
  onUpdateCanvas: (patch: { width?: number; height?: number; background?: string }) => void
  onUpdateActiveSceneMeta: (patch: {
    name?: string
    transition?: ObsSceneTransition
    obsSceneBinding?: string
    obsFilters?: Record<string, unknown>
  }) => void
}

function MaskShapePicker({
  maskShape,
  borderRadius,
  maxLayerSide,
  onSelectShape,
  onChangeRadius,
}: {
  maskShape: ObsLayerMaskShape
  borderRadius: number
  maxLayerSide: number
  onSelectShape: (shape: ObsLayerMaskShape, defaultRadius?: number) => void
  onChangeRadius: (radius: number) => void
}) {
  const activePreset = getMaskShapePreset(maskShape)
  const sliderMax = Math.min(240, Math.max(40, Math.floor(maxLayerSide / 2)))

  return (
    <div className="space-y-3">
      <FormField
        label="形状遮罩"
        extra={activePreset.label}
      >
        <div className="grid grid-cols-5 gap-1">
          {MASK_SHAPE_PRESETS.map((preset) => {
            const active = activePreset.id === preset.id
            return (
              <SimpleTooltip
                key={preset.id}
                content={preset.label}
              >
                <Button
                  variant={active ? 'secondary' : 'outline'}
                  size="icon-sm"
                  className={
                    active
                      ? 'w-full border-[var(--brand)] text-[var(--brand)]'
                      : 'w-full text-muted-foreground'
                  }
                  aria-label={preset.label}
                  aria-pressed={active}
                  onClick={() => onSelectShape(preset.id, preset.defaultRadius)}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-4 shrink-0"
                    fill="currentColor"
                    fillOpacity="0.22"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinejoin="round"
                  >
                    <path d={preset.previewPath} />
                  </svg>
                </Button>
              </SimpleTooltip>
            )
          })}
        </div>
      </FormField>

      {activePreset.supportsRadius ? (
        <FormField label={activePreset.radiusLabel || '圆角大小 (px)'}>
          <div className="flex items-center gap-2">
            <Slider
              className="flex-1 min-w-0"
              min={0}
              max={sliderMax}
              step={1}
              value={[Math.min(sliderMax, Math.max(0, borderRadius))]}
              onValueChange={(v) => {
                const num = Array.isArray(v) ? (v[0] ?? 0) : v
                onChangeRadius(Math.max(0, Math.round(num)))
              }}
            />
            <NumberField
              className="w-24 shrink-0"
              min={0}
              max={500}
              value={borderRadius}
              onValueChange={(v) => {
                if (typeof v === 'number') {
                  onChangeRadius(Math.max(0, Math.min(500, Math.round(v))))
                }
              }}
            />
          </div>
        </FormField>
      ) : null}
    </div>
  )
}

export function SceneInspector({
  doc,
  selectedLayerIds,
  selectedParentGroup,
  canGroupSelected,
  lockAspect,
  obsBridge,
  onToggleLockAspect,
  onUpdateLayer,
  onDeleteSelected,
  onGroupSelected,
  onAlignSelected,
  onSelectLayers,
  onSetEditingGroupId,
  onMoveOutOfGroup,
  onMoveLayerScope,
  onEnterGroup,
  onFitGroupBounds,
  onSetWidgetConfigMode,
  onOpenWidgetConfig,
  onOpenObsLink,
  onOpenCaptureGuide,
  onUpdateCanvas,
  onUpdateActiveSceneMeta,
}: SceneInspectorProps) {
  const activeScene = doc.scenes[doc.activeSceneId]
  const selectedLayer =
    selectedLayerIds.length === 1 ? (doc.layers[selectedLayerIds[0]!] ?? null) : null

  if (selectedLayerIds.length > 1) {
    return (
      <aside className="w-80 shrink-0 border-l border-border bg-card flex flex-col overflow-hidden">
        <div className="p-3 border-b border-border flex-between">
          <span className="text-xs font-semibold">多选图层 ({selectedLayerIds.length})</span>
          <Button
            variant="destructive"
            size="xs"
            onClick={onDeleteSelected}
          >
            <Trash2 className="size-3" />
            批量删除
          </Button>
        </div>
        <div className="p-3 space-y-3 text-xs text-muted-foreground">
          {canGroupSelected ? (
            <Button
              variant="brand"
              size="xs"
              className="w-full"
              onClick={onGroupSelected}
            >
              <Group className="size-3.5" />
              <span>合并为组 (Ctrl+G)</span>
            </Button>
          ) : null}
          <div className="grid grid-cols-6 gap-1">
            <SimpleTooltip content="左对齐">
              <Button
                variant="outline"
                size="icon-xs"
                className="w-full"
                aria-label="左对齐"
                onClick={() => onAlignSelected('left')}
              >
                <AlignStartVertical className="size-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="水平居中">
              <Button
                variant="outline"
                size="icon-xs"
                className="w-full"
                aria-label="水平居中"
                onClick={() => onAlignSelected('center-x')}
              >
                <AlignCenterVertical className="size-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="右对齐">
              <Button
                variant="outline"
                size="icon-xs"
                className="w-full"
                aria-label="右对齐"
                onClick={() => onAlignSelected('right')}
              >
                <AlignEndVertical className="size-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="顶对齐">
              <Button
                variant="outline"
                size="icon-xs"
                className="w-full"
                aria-label="顶对齐"
                onClick={() => onAlignSelected('top')}
              >
                <AlignStartHorizontal className="size-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="垂直居中">
              <Button
                variant="outline"
                size="icon-xs"
                className="w-full"
                aria-label="垂直居中"
                onClick={() => onAlignSelected('center-y')}
              >
                <AlignCenterHorizontal className="size-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="底对齐">
              <Button
                variant="outline"
                size="icon-xs"
                className="w-full"
                aria-label="底对齐"
                onClick={() => onAlignSelected('bottom')}
              >
                <AlignEndHorizontal className="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>
          <div className="space-y-1">
            {selectedLayerIds.map((id) => {
              const item = doc.layers[id]
              if (!item) return null
              return (
                <div
                  key={id}
                  className="rounded-md bg-muted/50 px-2.5 py-1.5 text-foreground truncate"
                >
                  {item.name}
                </div>
              )
            })}
          </div>
        </div>
      </aside>
    )
  }

  if (!selectedLayer) {
    const presetVal = `${doc.canvas.width}x${doc.canvas.height}`
    const hasPreset = CANVAS_PRESETS.some((p) => `${p.width}x${p.height}` === presetVal)
    return (
      <aside className="w-80 shrink-0 border-l border-border bg-card flex flex-col overflow-hidden">
        <div className="p-3 border-b border-border">
          <span className="text-xs font-semibold">画布与子场景设置</span>
        </div>
        <ScrollArea className="flex-1 min-h-0">
          <div className="p-3 space-y-4">
            <div className="space-y-3">
              <FormField label="画布分辨率预设">
                <Select
                  value={hasPreset ? presetVal : '__custom__'}
                  onValueChange={(val) => {
                    if (!val || val === '__custom__') return
                    const [w, h] = val.split('x').map(Number)
                    if (w && h) onUpdateCanvas({ width: w, height: h })
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="自定义分辨率" />
                  </SelectTrigger>
                  <SelectContent>
                    {!hasPreset ? <SelectItem value="__custom__">自定义</SelectItem> : null}
                    {CANVAS_PRESETS.map((p) => (
                      <SelectItem
                        key={`${p.width}x${p.height}`}
                        value={`${p.width}x${p.height}`}
                      >
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <div className="grid grid-cols-2 gap-2">
                <FormField label="宽度 (px)">
                  <NumberField
                    min={320}
                    max={3840}
                    step={10}
                    value={doc.canvas.width}
                    onValueChange={(v) => {
                      if (typeof v === 'number') onUpdateCanvas({ width: v })
                    }}
                  />
                </FormField>
                <FormField label="高度 (px)">
                  <NumberField
                    min={240}
                    max={2160}
                    step={10}
                    value={doc.canvas.height}
                    onValueChange={(v) => {
                      if (typeof v === 'number') onUpdateCanvas({ height: v })
                    }}
                  />
                </FormField>
              </div>
              <FormField label="预览底色">
                <ColorPicker
                  value={doc.canvas.background ?? '#0b1120'}
                  onChange={(color) => onUpdateCanvas({ background: color })}
                />
              </FormField>
            </div>

            {activeScene ? (
              <>
                <Separator />
                <div className="space-y-3">
                  <div className="text-[11px] font-medium text-muted-foreground">当前子场景</div>
                  <FormField label="子场景名称">
                    <Input
                      value={activeScene.name}
                      onChange={(e) => onUpdateActiveSceneMeta({ name: e.target.value })}
                    />
                  </FormField>
                  <FormField label="切场转场">
                    <Select
                      value={activeScene.transition}
                      onValueChange={(val) => {
                        if (val) onUpdateActiveSceneMeta({ transition: val as ObsSceneTransition })
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">无转场</SelectItem>
                        <SelectItem value="fade">淡入淡出</SelectItem>
                        <SelectItem value="slide-up">上滑切入</SelectItem>
                        <SelectItem value="scale">缩放切入</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField
                    label="绑定 OBS 场景名称"
                    description="切场时自动联动切换对应本地 OBS 场景"
                  >
                    <Input
                      value={activeScene.obsSceneBinding ?? ''}
                      placeholder="例如：直播-游戏场景"
                      onChange={(e) => onUpdateActiveSceneMeta({ obsSceneBinding: e.target.value })}
                    />
                  </FormField>
                </div>

                <Separator />

                <ObsSourceFilterPanel
                  scope="scene"
                  targetName={activeScene.obsSceneBinding || undefined}
                  config={activeScene.obsFilters as ObsNativeFilterConfig | undefined}
                  obsBridge={obsBridge}
                  onChange={(next) =>
                    onUpdateActiveSceneMeta({ obsFilters: next as Record<string, unknown> })
                  }
                  onOpenObsLink={onOpenObsLink}
                />
              </>
            ) : null}
          </div>
        </ScrollArea>
      </aside>
    )
  }

  const isGlobalLayer = isLayerInGlobalScope(doc, selectedLayer.id)
  const supportsShadowToggle =
    selectedLayer.type === 'vtsuru-widget' ||
    selectedLayer.type === 'obs-module' ||
    selectedLayer.type === 'text' ||
    selectedLayer.type === 'marquee'

  return (
    <aside className="w-80 shrink-0 border-l border-border bg-card flex flex-col overflow-hidden">
      <div className="p-3 border-b border-border flex-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold truncate">{selectedLayer.name}</div>
          <div className="text-[11px] text-muted-foreground">
            {LAYER_TYPE_LABEL_MAP[selectedLayer.type]}
          </div>
        </div>
        <Button
          variant="destructive"
          size="xs"
          onClick={onDeleteSelected}
        >
          <Trash2 className="size-3" />
          删除
        </Button>
      </div>

      <ScrollArea className="flex-1 min-h-0">
        <div className="p-3 space-y-4">
          <div className="space-y-3">
            <FormField label="图层名称">
              <Input
                value={selectedLayer.name}
                onChange={(e) =>
                  onUpdateLayer(selectedLayer.id, (d) => {
                    d.name = e.target.value
                  })
                }
              />
            </FormField>

            {selectedParentGroup ? (
              <div className="flex-between gap-1.5 rounded-md border border-border bg-muted/30 px-2 py-1 text-xs">
                <Button
                  variant="ghost"
                  size="xs"
                  className="min-w-0 justify-start px-1 text-muted-foreground"
                  onClick={() => {
                    onSelectLayers([selectedParentGroup.id])
                    onSetEditingGroupId(null)
                  }}
                >
                  <FolderOpen className="size-3.5 shrink-0 text-amber-500" />
                  <span className="truncate">{selectedParentGroup.name}</span>
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  className="shrink-0"
                  onClick={() => onMoveOutOfGroup(selectedLayer.id)}
                >
                  <FolderOutput className="size-3" />
                  <span>移出组</span>
                </Button>
              </div>
            ) : selectedLayer.type !== 'obs-source' ? (
              <SettingRow
                variant="compact"
                title="全局常驻层"
                description="跨所有子场景始终置顶且切场不卸载"
              >
                <Switch
                  size="sm"
                  checked={isGlobalLayer}
                  onCheckedChange={(checked) =>
                    onMoveLayerScope(selectedLayer.id, checked ? 'global' : 'scene')
                  }
                />
              </SettingRow>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              <FormField label="X">
                <NumberField
                  value={Math.round(selectedLayer.x)}
                  onValueChange={(v) => {
                    if (typeof v === 'number') {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        d.x = v
                      })
                    }
                  }}
                />
              </FormField>
              <FormField label="Y">
                <NumberField
                  value={Math.round(selectedLayer.y)}
                  onValueChange={(v) => {
                    if (typeof v === 'number') {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        d.y = v
                      })
                    }
                  }}
                />
              </FormField>
              <FormField label="宽度">
                <NumberField
                  min={24}
                  value={Math.round(selectedLayer.width)}
                  onValueChange={(v) => {
                    if (typeof v === 'number') {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        d.width = Math.max(24, v)
                      })
                    }
                  }}
                />
              </FormField>
              <FormField label="高度">
                <NumberField
                  min={24}
                  value={Math.round(selectedLayer.height)}
                  onValueChange={(v) => {
                    if (typeof v === 'number') {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        d.height = Math.max(24, v)
                      })
                    }
                  }}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <FormField label="旋转 (°)">
                <NumberField
                  min={-360}
                  max={360}
                  value={Math.round(selectedLayer.rotation)}
                  onValueChange={(v) => {
                    if (typeof v === 'number') {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        d.rotation = v
                      })
                    }
                  }}
                />
              </FormField>
              <FormField
                label="不透明度"
                extra={`${Math.round(selectedLayer.opacity * 100)}%`}
              >
                <div className="pt-2">
                  <Slider
                    min={0}
                    max={1}
                    step={0.02}
                    value={[selectedLayer.opacity]}
                    onValueChange={(v) => {
                      const num = Array.isArray(v) ? (v[0] ?? 1) : v
                      onUpdateLayer(selectedLayer.id, (d) => {
                        d.opacity = num
                      })
                    }}
                  />
                </div>
              </FormField>
            </div>

            <MaskShapePicker
              maskShape={selectedLayer.maskShape ?? 'none'}
              borderRadius={selectedLayer.borderRadius ?? 0}
              maxLayerSide={Math.min(selectedLayer.width, selectedLayer.height)}
              onSelectShape={(shape, defaultRadius) =>
                onUpdateLayer(selectedLayer.id, (d) => {
                  d.maskShape = shape
                  if (defaultRadius && (!d.borderRadius || d.borderRadius <= 0)) {
                    d.borderRadius = defaultRadius
                  }
                })
              }
              onChangeRadius={(radius) =>
                onUpdateLayer(selectedLayer.id, (d) => {
                  d.borderRadius = radius
                })
              }
            />

            <SettingRow
              variant="compact"
              title="锁定缩放宽高比"
            >
              <Switch
                size="sm"
                checked={lockAspect}
                onCheckedChange={onToggleLockAspect}
              />
            </SettingRow>

            {supportsShadowToggle ? (
              <SettingRow
                variant="compact"
                title="禁用文字 / 卡片阴影"
              >
                <Switch
                  size="sm"
                  checked={Boolean(selectedLayer.disableShadow)}
                  onCheckedChange={(checked) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      d.disableShadow = checked
                    })
                  }
                />
              </SettingRow>
            ) : null}
          </div>

          <Separator />

          {selectedLayer.type === 'obs-source' ? (
            <ObsSourceInspector
              layer={selectedLayer}
              canvasWidth={doc.canvas.width}
              canvasHeight={doc.canvas.height}
              obsBridge={obsBridge}
              onUpdateLayer={onUpdateLayer}
              onOpenObsLink={onOpenObsLink}
              onOpenCaptureGuide={onOpenCaptureGuide}
            />
          ) : null}

          {selectedLayer.type === 'obs-module' ? (
            <ObsModuleInspector
              layer={selectedLayer}
              onUpdateLayer={onUpdateLayer}
            />
          ) : null}

          {selectedLayer.type === 'vtsuru-widget' ? (
            <VtsuruWidgetInspector
              layer={selectedLayer}
              onUpdateLayer={onUpdateLayer}
              onSetWidgetConfigMode={onSetWidgetConfigMode}
              onOpenWidgetConfig={onOpenWidgetConfig}
            />
          ) : null}

          {selectedLayer.type === 'vfx' ? (
            <VfxInspector
              layer={selectedLayer}
              canvasWidth={doc.canvas.width}
              canvasHeight={doc.canvas.height}
              onUpdateLayer={onUpdateLayer}
            />
          ) : null}

          {selectedLayer.type === 'text' ? (
            <TextLayerInspector
              layer={selectedLayer}
              onUpdateLayer={onUpdateLayer}
            />
          ) : null}

          {selectedLayer.type === 'shape' ? (
            <ShapeLayerInspector
              layer={selectedLayer}
              onUpdateLayer={onUpdateLayer}
            />
          ) : null}

          {selectedLayer.type === 'image' ? (
            <ImageLayerInspector
              layer={selectedLayer}
              canvasWidth={doc.canvas.width}
              canvasHeight={doc.canvas.height}
              onUpdateLayer={onUpdateLayer}
            />
          ) : null}

          {selectedLayer.type === 'video' ? (
            <VideoLayerInspector
              layer={selectedLayer}
              onUpdateLayer={onUpdateLayer}
            />
          ) : null}

          {selectedLayer.type === 'marquee' ? (
            <MarqueeLayerInspector
              layer={selectedLayer}
              onUpdateLayer={onUpdateLayer}
            />
          ) : null}

          {selectedLayer.type === 'slideshow' ? (
            <SlideshowLayerInspector
              layer={selectedLayer}
              onUpdateLayer={onUpdateLayer}
            />
          ) : null}

          {selectedLayer.type === 'iframe' ? (
            <IframeLayerInspector
              layer={selectedLayer}
              onUpdateLayer={onUpdateLayer}
            />
          ) : null}

          {selectedLayer.type === 'group' ? (
            <GroupLayerInspector
              layer={selectedLayer}
              onUpdateLayer={onUpdateLayer}
              onEnterGroup={onEnterGroup}
              onFitGroupBounds={onFitGroupBounds}
            />
          ) : null}
        </div>
      </ScrollArea>
    </aside>
  )
}
