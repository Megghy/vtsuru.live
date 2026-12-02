import {
  OBS_MODULE_LIST,
  type ObsLayerMaskShape,
  type ObsModuleId,
  type ObsSceneDocument,
  type ObsSceneLayer,
  type ObsSceneTransition,
  type ObsSourceRole,
  type VfxBlendMode,
  type VfxLayerMode,
  type VfxPresetId,
} from '@vtsuru/scene-core/obs-scene'
import {
  Button,
  ColorPicker,
  FormField,
  GoogleFontPicker,
  Input,
  NumberField,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  Slider,
  Switch,
  Textarea,
} from '@vtsuru/ui'
import { Plus, Trash2 } from 'lucide-react'

import {
  LAYER_TYPE_LABEL_MAP,
  MASK_SHAPE_OPTIONS,
  OBS_SOURCE_ROLES,
  VFX_PRESET_OPTIONS,
  WIDGET_COMPONENT_OPTIONS,
} from './layerFactories'
import { ObsSourceFilterPanel } from './ObsSourceFilterPanel'

interface SceneInspectorProps {
  doc: ObsSceneDocument
  selectedLayerIds: string[]
  lockAspect: boolean
  onToggleLockAspect: (locked: boolean) => void
  onUpdateLayer: (layerId: string, updater: (layer: ObsSceneLayer) => void, label?: string) => void
  onDeleteSelected: () => void
  onUpdateCanvas: (patch: { width?: number; height?: number; background?: string }) => void
  onUpdateActiveSceneMeta: (patch: {
    name?: string
    transition?: ObsSceneTransition
    obsSceneBinding?: string
  }) => void
}

export function SceneInspector({
  doc,
  selectedLayerIds,
  lockAspect,
  onToggleLockAspect,
  onUpdateLayer,
  onDeleteSelected,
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
        <div className="p-3 space-y-2 text-xs text-muted-foreground">
          <p>
            已在画布中选中 {selectedLayerIds.length} 个图层，可直接拖拽整体移动或使用方向键微调。
          </p>
          <div className="space-y-1">
            {selectedLayerIds.map((id) => {
              const item = doc.layers[id]
              if (!item) return null
              return (
                <div
                  key={id}
                  className="rounded-md bg-muted/50 px-2.5 py-1.5 text-foreground"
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
    return (
      <aside className="w-80 shrink-0 border-l border-border bg-card flex flex-col overflow-hidden">
        <div className="p-3 border-b border-border">
          <span className="text-xs font-semibold">画布与子场景设置</span>
        </div>
        <ScrollArea className="flex-1 min-h-0">
          <div className="p-3 space-y-4">
            <div className="space-y-3">
              <div className="text-[11px] font-medium text-muted-foreground">画布分辨率</div>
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
                    description="连接桌面客户端后，切场时自动联动切换对应 OBS 场景"
                  >
                    <Input
                      value={activeScene.obsSceneBinding ?? ''}
                      placeholder="例如：直播-游戏场景"
                      onChange={(e) => onUpdateActiveSceneMeta({ obsSceneBinding: e.target.value })}
                    />
                  </FormField>
                </div>
              </>
            ) : null}
          </div>
        </ScrollArea>
      </aside>
    )
  }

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
          {/* 通用变换与遮罩 */}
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
              <FormField label="圆角 (px)">
                <NumberField
                  min={0}
                  max={400}
                  value={selectedLayer.borderRadius ?? 0}
                  onValueChange={(v) => {
                    if (typeof v === 'number') {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        d.borderRadius = Math.max(0, v)
                      })
                    }
                  }}
                />
              </FormField>
            </div>

            <FormField
              label="不透明度"
              extra={`${Math.round(selectedLayer.opacity * 100)}%`}
            >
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
            </FormField>

            <FormField label="遮罩形状">
              <Select
                value={selectedLayer.maskShape ?? 'none'}
                onValueChange={(val) => {
                  if (val) {
                    onUpdateLayer(selectedLayer.id, (d) => {
                      d.maskShape = val as ObsLayerMaskShape
                    })
                  }
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MASK_SHAPE_OPTIONS.map((opt) => (
                    <SelectItem
                      key={opt.value}
                      value={opt.value}
                    >
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <SettingRow
              title="锁定缩放宽高比"
              variant="compact"
            >
              <Switch
                size="sm"
                checked={lockAspect}
                onCheckedChange={onToggleLockAspect}
              />
            </SettingRow>
          </div>

          <Separator />

          {/* 12 种图层专用属性 */}
          {selectedLayer.type === 'obs-source' ? (
            <div className="space-y-3">
              <FormField label="源角色">
                <Select
                  value={selectedLayer.obsSource.role}
                  onValueChange={(val) => {
                    if (val) {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'obs-source') d.obsSource.role = val as ObsSourceRole
                      })
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {OBS_SOURCE_ROLES.map((r) => (
                      <SelectItem
                        key={r.value}
                        value={r.value}
                      >
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="OBS 源名称">
                <Input
                  value={selectedLayer.obsSource.sourceName}
                  placeholder="填写 OBS 中的源名称"
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'obs-source') d.obsSource.sourceName = e.target.value
                    })
                  }
                />
              </FormField>
              <SettingRow
                variant="compact"
                title="同步裁切框"
                description="将图层位置与裁切同步写入 OBS 变换"
              >
                <Switch
                  size="sm"
                  checked={Boolean(selectedLayer.obsSource.syncCrop)}
                  onCheckedChange={(checked) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'obs-source') d.obsSource.syncCrop = checked
                    })
                  }
                />
              </SettingRow>
              <ObsSourceFilterPanel
                layer={selectedLayer}
                onUpdateLayer={onUpdateLayer}
              />
            </div>
          ) : null}

          {selectedLayer.type === 'obs-module' ? (
            <div className="space-y-3">
              <FormField label="直播模块">
                <Select
                  value={selectedLayer.module.moduleId}
                  onValueChange={(val) => {
                    if (val) {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'obs-module') d.module.moduleId = val as ObsModuleId
                      })
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {OBS_MODULE_LIST.map((m) => (
                      <SelectItem
                        key={m.id}
                        value={m.id}
                      >
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="外观风格">
                <Select
                  value={selectedLayer.module.style ?? 'glass'}
                  onValueChange={(val) => {
                    if (val) {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'obs-module') d.module.style = val
                      })
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="classic">经典</SelectItem>
                    <SelectItem value="fresh">清新</SelectItem>
                    <SelectItem value="minimal">极简</SelectItem>
                    <SelectItem value="glass">磨砂玻璃</SelectItem>
                    <SelectItem value="transparent">纯透明</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="最大显示条数">
                <NumberField
                  min={1}
                  max={100}
                  value={selectedLayer.module.maxDisplay ?? 20}
                  onValueChange={(v) => {
                    if (typeof v === 'number') {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'obs-module') d.module.maxDisplay = v
                      })
                    }
                  }}
                />
              </FormField>
              {selectedLayer.module.moduleId === 'danmuji' ? (
                <FormField label="弹幕字号 (px)">
                  <NumberField
                    min={12}
                    max={48}
                    value={selectedLayer.module.danmujiFontSize ?? 18}
                    onValueChange={(v) => {
                      if (typeof v === 'number') {
                        onUpdateLayer(selectedLayer.id, (d) => {
                          if (d.type === 'obs-module') d.module.danmujiFontSize = v
                        })
                      }
                    }}
                  />
                </FormField>
              ) : null}
            </div>
          ) : null}

          {selectedLayer.type === 'vtsuru-widget' ? (
            <div className="space-y-3">
              <FormField label="小组件类型">
                <Select
                  value={selectedLayer.widget.componentId}
                  onValueChange={(val) => {
                    if (val) {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'vtsuru-widget') d.widget.componentId = val
                      })
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WIDGET_COMPONENT_OPTIONS.map((w) => (
                      <SelectItem
                        key={w.id}
                        value={w.id}
                      >
                        {w.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="频道标识">
                <Input
                  value={selectedLayer.widget.channelId}
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'vtsuru-widget') d.widget.channelId = e.target.value
                    })
                  }
                />
              </FormField>
              <FormField label="缩放适配">
                <Select
                  value={selectedLayer.widget.scaleMode}
                  onValueChange={(val) => {
                    if (val === 'fit' || val === 'native') {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'vtsuru-widget') d.widget.scaleMode = val
                      })
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fit">等比自适应</SelectItem>
                    <SelectItem value="native">原生像素比例</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>
          ) : null}

          {selectedLayer.type === 'vfx' ? (
            <div className="space-y-3">
              <FormField label="特效模式">
                <Select
                  value={selectedLayer.vfx.mode}
                  onValueChange={(val) => {
                    if (val) {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'vfx') d.vfx.mode = val as VfxLayerMode
                      })
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="preset">内置 14 种预设</SelectItem>
                    <SelectItem value="shader">自定义 Shader</SelectItem>
                    <SelectItem value="media">透明通道媒体</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="混合模式">
                <Select
                  value={selectedLayer.vfx.blendMode}
                  onValueChange={(val) => {
                    if (val) {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'vfx') d.vfx.blendMode = val as VfxBlendMode
                      })
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="normal">正常 (normal)</SelectItem>
                    <SelectItem value="screen">滤色 (screen)</SelectItem>
                    <SelectItem value="overlay">叠加 (overlay)</SelectItem>
                    <SelectItem value="soft-light">柔光 (soft-light)</SelectItem>
                    <SelectItem value="multiply">正片叠底 (multiply)</SelectItem>
                    <SelectItem value="lighten">变亮 (lighten)</SelectItem>
                    <SelectItem value="color-dodge">颜色减淡 (color-dodge)</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              {selectedLayer.vfx.mode === 'preset' ? (
                <>
                  <FormField label="VFX 预设">
                    <Select
                      value={selectedLayer.vfx.preset.id}
                      onValueChange={(val) => {
                        if (val) {
                          onUpdateLayer(selectedLayer.id, (d) => {
                            if (d.type === 'vfx') d.vfx.preset.id = val as VfxPresetId
                          })
                        }
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {VFX_PRESET_OPTIONS.map((p) => (
                          <SelectItem
                            key={p.value}
                            value={p.value}
                          >
                            {p.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField
                    label="特效强度"
                    extra={`${Math.round(selectedLayer.vfx.preset.intensity * 100)}%`}
                  >
                    <Slider
                      min={0}
                      max={1}
                      step={0.05}
                      value={[selectedLayer.vfx.preset.intensity]}
                      onValueChange={(v) => {
                        const num = Array.isArray(v) ? (v[0] ?? 0.5) : v
                        onUpdateLayer(selectedLayer.id, (d) => {
                          if (d.type === 'vfx') d.vfx.preset.intensity = num
                        })
                      }}
                    />
                  </FormField>
                  <div className="grid grid-cols-2 gap-2">
                    <FormField label="主色">
                      <ColorPicker
                        value={selectedLayer.vfx.preset.color1}
                        onChange={(c) =>
                          onUpdateLayer(selectedLayer.id, (d) => {
                            if (d.type === 'vfx') d.vfx.preset.color1 = c
                          })
                        }
                      />
                    </FormField>
                    <FormField label="辅色">
                      <ColorPicker
                        value={selectedLayer.vfx.preset.color2}
                        onChange={(c) =>
                          onUpdateLayer(selectedLayer.id, (d) => {
                            if (d.type === 'vfx') d.vfx.preset.color2 = c
                          })
                        }
                      />
                    </FormField>
                  </div>
                </>
              ) : null}
              {selectedLayer.vfx.mode === 'shader' ? (
                <FormField label="Fragment Shader">
                  <Textarea
                    rows={5}
                    className="font-mono text-xs"
                    value={selectedLayer.vfx.shader.fragmentCode}
                    placeholder="precision mediump float; ..."
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'vfx') d.vfx.shader.fragmentCode = e.target.value
                      })
                    }
                  />
                </FormField>
              ) : null}
              {selectedLayer.vfx.mode === 'media' ? (
                <FormField label="特效媒体地址">
                  <Input
                    value={selectedLayer.vfx.media.url}
                    placeholder="支持 WebM / Lottie / SVGA / 图片 URL"
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'vfx') d.vfx.media.url = e.target.value
                      })
                    }
                  />
                </FormField>
              ) : null}
            </div>
          ) : null}

          {selectedLayer.type === 'text' ? (
            <div className="space-y-3">
              <FormField label="文字内容">
                <Textarea
                  rows={3}
                  value={selectedLayer.text.content}
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'text') d.text.content = e.target.value
                    })
                  }
                />
              </FormField>
              <FormField label="字体">
                <GoogleFontPicker
                  value={selectedLayer.text.fontFamily}
                  onChange={(font) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'text') d.text.fontFamily = font
                    })
                  }
                />
              </FormField>
              <div className="grid grid-cols-2 gap-2">
                <FormField label="字号">
                  <NumberField
                    min={10}
                    max={200}
                    value={selectedLayer.text.fontSize}
                    onValueChange={(v) => {
                      if (typeof v === 'number') {
                        onUpdateLayer(selectedLayer.id, (d) => {
                          if (d.type === 'text') d.text.fontSize = v
                        })
                      }
                    }}
                  />
                </FormField>
                <FormField label="字重">
                  <NumberField
                    min={100}
                    max={900}
                    step={100}
                    value={selectedLayer.text.fontWeight}
                    onValueChange={(v) => {
                      if (typeof v === 'number') {
                        onUpdateLayer(selectedLayer.id, (d) => {
                          if (d.type === 'text') d.text.fontWeight = v
                        })
                      }
                    }}
                  />
                </FormField>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <FormField label="文字颜色">
                  <ColorPicker
                    value={selectedLayer.text.color}
                    onChange={(c) =>
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'text') d.text.color = c
                      })
                    }
                  />
                </FormField>
                <FormField label="背景颜色">
                  <ColorPicker
                    value={selectedLayer.text.backgroundColor}
                    onChange={(c) =>
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'text') d.text.backgroundColor = c
                      })
                    }
                  />
                </FormField>
              </div>
              <FormField label="对齐方式">
                <Select
                  value={selectedLayer.text.align}
                  onValueChange={(val) => {
                    if (val === 'left' || val === 'center' || val === 'right') {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'text') d.text.align = val
                      })
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="left">左对齐</SelectItem>
                    <SelectItem value="center">居中</SelectItem>
                    <SelectItem value="right">右对齐</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>
          ) : null}

          {selectedLayer.type === 'shape' ? (
            <div className="space-y-3">
              <FormField label="填充颜色">
                <ColorPicker
                  value={selectedLayer.shape.fill}
                  onChange={(c) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'shape') d.shape.fill = c
                    })
                  }
                />
              </FormField>
              <FormField label="边框颜色">
                <ColorPicker
                  value={selectedLayer.shape.borderColor}
                  onChange={(c) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'shape') d.shape.borderColor = c
                    })
                  }
                />
              </FormField>
              <div className="grid grid-cols-2 gap-2">
                <FormField label="边框宽度">
                  <NumberField
                    min={0}
                    max={32}
                    value={selectedLayer.shape.borderWidth}
                    onValueChange={(v) => {
                      if (typeof v === 'number') {
                        onUpdateLayer(selectedLayer.id, (d) => {
                          if (d.type === 'shape') d.shape.borderWidth = v
                        })
                      }
                    }}
                  />
                </FormField>
                <FormField label="背景模糊">
                  <NumberField
                    min={0}
                    max={64}
                    value={selectedLayer.shape.backdropBlur}
                    onValueChange={(v) => {
                      if (typeof v === 'number') {
                        onUpdateLayer(selectedLayer.id, (d) => {
                          if (d.type === 'shape') d.shape.backdropBlur = v
                        })
                      }
                    }}
                  />
                </FormField>
              </div>
            </div>
          ) : null}

          {selectedLayer.type === 'image' ? (
            <div className="space-y-3">
              <FormField label="图片 URL">
                <Input
                  value={selectedLayer.image.url}
                  placeholder="https://..."
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'image') d.image.url = e.target.value
                    })
                  }
                />
              </FormField>
              <FormField label="填充方式">
                <Select
                  value={selectedLayer.image.objectFit}
                  onValueChange={(val) => {
                    if (val === 'contain' || val === 'cover' || val === 'fill') {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'image') d.image.objectFit = val
                      })
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="contain">完整适应 (contain)</SelectItem>
                    <SelectItem value="cover">裁切铺满 (cover)</SelectItem>
                    <SelectItem value="fill">拉伸填满 (fill)</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>
          ) : null}

          {selectedLayer.type === 'video' ? (
            <div className="space-y-3">
              <FormField label="视频 URL">
                <Input
                  value={selectedLayer.video.url}
                  placeholder="https://.../bg.webm"
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'video') d.video.url = e.target.value
                    })
                  }
                />
              </FormField>
              <SettingRow
                variant="compact"
                title="循环播放"
              >
                <Switch
                  size="sm"
                  checked={selectedLayer.video.loop}
                  onCheckedChange={(checked) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'video') d.video.loop = checked
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                variant="compact"
                title="静音播放"
              >
                <Switch
                  size="sm"
                  checked={selectedLayer.video.muted}
                  onCheckedChange={(checked) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'video') d.video.muted = checked
                    })
                  }
                />
              </SettingRow>
            </div>
          ) : null}

          {selectedLayer.type === 'marquee' ? (
            <div className="space-y-3">
              <FormField label="滚动内容（每行一条）">
                <Textarea
                  rows={4}
                  value={selectedLayer.marquee.items.join('\n')}
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'marquee') {
                        d.marquee.items = e.target.value
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean)
                      }
                    })
                  }
                />
              </FormField>
              <FormField label="字体">
                <GoogleFontPicker
                  value={selectedLayer.marquee.fontFamily}
                  onChange={(font) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'marquee') d.marquee.fontFamily = font
                    })
                  }
                />
              </FormField>
              <div className="grid grid-cols-2 gap-2">
                <FormField label="滚动速度 (px/s)">
                  <NumberField
                    min={10}
                    max={300}
                    value={selectedLayer.marquee.speed}
                    onValueChange={(v) => {
                      if (typeof v === 'number') {
                        onUpdateLayer(selectedLayer.id, (d) => {
                          if (d.type === 'marquee') d.marquee.speed = v
                        })
                      }
                    }}
                  />
                </FormField>
                <FormField label="字号">
                  <NumberField
                    min={12}
                    max={96}
                    value={selectedLayer.marquee.fontSize}
                    onValueChange={(v) => {
                      if (typeof v === 'number') {
                        onUpdateLayer(selectedLayer.id, (d) => {
                          if (d.type === 'marquee') d.marquee.fontSize = v
                        })
                      }
                    }}
                  />
                </FormField>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <FormField label="文字色">
                  <ColorPicker
                    value={selectedLayer.marquee.color}
                    onChange={(c) =>
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'marquee') d.marquee.color = c
                      })
                    }
                  />
                </FormField>
                <FormField label="背景色">
                  <ColorPicker
                    value={selectedLayer.marquee.backgroundColor}
                    onChange={(c) =>
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'marquee') d.marquee.backgroundColor = c
                      })
                    }
                  />
                </FormField>
              </div>
            </div>
          ) : null}

          {selectedLayer.type === 'slideshow' ? (
            <div className="space-y-3">
              <FormField label="轮播间隔 (秒)">
                <NumberField
                  min={1}
                  max={60}
                  value={selectedLayer.slideshow.intervalSec}
                  onValueChange={(v) => {
                    if (typeof v === 'number') {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'slideshow') d.slideshow.intervalSec = v
                      })
                    }
                  }}
                />
              </FormField>
              <FormField label="切换动画">
                <Select
                  value={selectedLayer.slideshow.transition}
                  onValueChange={(val) => {
                    if (val === 'fade' || val === 'slide' || val === 'none') {
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'slideshow') d.slideshow.transition = val
                      })
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fade">淡入淡出</SelectItem>
                    <SelectItem value="slide">滑动</SelectItem>
                    <SelectItem value="none">无动画</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <div className="space-y-1.5">
                <div className="flex-between">
                  <span className="text-xs font-medium">图片列表</span>
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() =>
                      onUpdateLayer(selectedLayer.id, (d) => {
                        if (d.type === 'slideshow') {
                          d.slideshow.images.push({
                            id: `slide_${Date.now().toString(36)}`,
                            url: '',
                          })
                        }
                      })
                    }
                  >
                    <Plus className="size-3" />
                    添加图片
                  </Button>
                </div>
                {selectedLayer.slideshow.images.map((img, idx) => (
                  <div
                    key={img.id}
                    className="flex items-center gap-1.5"
                  >
                    <Input
                      value={img.url}
                      placeholder="https://..."
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, (d) => {
                          if (d.type === 'slideshow' && d.slideshow.images[idx]) {
                            d.slideshow.images[idx].url = e.target.value
                          }
                        })
                      }
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() =>
                        onUpdateLayer(selectedLayer.id, (d) => {
                          if (d.type === 'slideshow') d.slideshow.images.splice(idx, 1)
                        })
                      }
                      aria-label="删除轮播图"
                    >
                      <Trash2 className="size-3.5 text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {selectedLayer.type === 'iframe' ? (
            <div className="space-y-3">
              <FormField label="网页地址">
                <Input
                  value={selectedLayer.iframe.url}
                  placeholder="https://..."
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'iframe') d.iframe.url = e.target.value
                    })
                  }
                />
              </FormField>
              <SettingRow
                variant="compact"
                title="允许鼠标交互"
              >
                <Switch
                  size="sm"
                  checked={selectedLayer.iframe.interactable}
                  onCheckedChange={(checked) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'iframe') d.iframe.interactable = checked
                    })
                  }
                />
              </SettingRow>
            </div>
          ) : null}

          {selectedLayer.type === 'group' ? (
            <div className="space-y-3">
              <SettingRow
                variant="compact"
                title="裁切溢出内容"
              >
                <Switch
                  size="sm"
                  checked={Boolean(selectedLayer.group.clipContent)}
                  onCheckedChange={(checked) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'group') d.group.clipContent = checked
                    })
                  }
                />
              </SettingRow>
              <SettingRow
                variant="compact"
                title="随组等比缩放子图层"
              >
                <Switch
                  size="sm"
                  checked={Boolean(selectedLayer.group.scaleChildren)}
                  onCheckedChange={(checked) =>
                    onUpdateLayer(selectedLayer.id, (d) => {
                      if (d.type === 'group') d.group.scaleChildren = checked
                    })
                  }
                />
              </SettingRow>
            </div>
          ) : null}
        </div>
      </ScrollArea>
    </aside>
  )
}
