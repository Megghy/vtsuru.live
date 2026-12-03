import type {
  ObsSceneLayer,
  VfxBlendMode,
  VfxLayer,
  VfxLayerConfig,
  VfxLayerMode,
  VfxPresetId,
} from '@vtsuru/scene-core/obs-scene'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  ColorPicker,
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  SimpleTooltip,
  Slider,
  Switch,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import { Code2, Maximize2, RotateCcw, Sparkles, Upload } from 'lucide-react'
import { useRef, useState } from 'react'

import { useAccountDemoMode } from '../../../auth/useAccount'
import {
  detectVfxMediaFormat,
  getVfxPresetMeta,
  getVfxShaderTemplate,
  VFX_BLEND_MODE_OPTIONS,
  VFX_PRESET_LIST,
  VFX_SHADER_TEMPLATES,
  type VfxPresetControlKey,
} from '../layerFactories'
import { uploadObsSceneAsset, uploadObsSceneVfxAsset } from '../obsSceneApi'

interface VfxInspectorProps {
  layer: VfxLayer
  canvasWidth: number
  canvasHeight: number
  onUpdateLayer: (layerId: string, updater: (layer: ObsSceneLayer) => void, label?: string) => void
}

export function VfxInspector({
  layer,
  canvasWidth,
  canvasHeight,
  onUpdateLayer,
}: VfxInspectorProps) {
  const isDemoMode = useAccountDemoMode()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState(false)
  const [shaderDialogOpen, setShaderDialogOpen] = useState(false)
  const [shaderCodeDraft, setShaderCodeDraft] = useState('')
  const [dragOver, setDragOver] = useState(false)

  const vfx = layer.vfx
  const presetMeta = getVfxPresetMeta(vfx.preset.id)
  const shaderTemplate = getVfxShaderTemplate(vfx.shader.templateId)
  const resolvedMediaFormat = detectVfxMediaFormat(vfx.media.url, vfx.media.format)

  const overlayPresets = VFX_PRESET_LIST.filter((p) => p.category === 'overlay')
  const particlePresets = VFX_PRESET_LIST.filter((p) => p.category === 'particles')
  const backdropPresets = VFX_PRESET_LIST.filter((p) => p.category === 'backdrop')

  const hasControl = (key: VfxPresetControlKey) => presetMeta.controls.includes(key)

  const mutateVfx = (updater: (v: VfxLayerConfig) => void, label = '更新 VFX 属性') => {
    onUpdateLayer(
      layer.id,
      (draft) => {
        if (draft.type === 'vfx') updater(draft.vfx)
      },
      label,
    )
  }

  const uploadMediaFile = async (file: File) => {
    setUploading(true)
    try {
      const lower = file.name.toLowerCase()
      const isImage = /\.(png|apng|webp|gif|jpe?g)$/.test(lower)
      let uploadedUrl = ''
      try {
        const res = await uploadObsSceneVfxAsset(file, isDemoMode)
        uploadedUrl = res.url
      } catch (err) {
        if (isImage) {
          const imgRes = await uploadObsSceneAsset(file, isDemoMode)
          uploadedUrl = imgRes.url
        } else {
          throw err
        }
      }
      mutateVfx((v) => {
        v.media.url = uploadedUrl
        if (lower.endsWith('.mp4') || lower.endsWith('.mov')) {
          v.media.alphaMode = 'luma-key'
        } else if (lower.endsWith('.webm')) {
          v.media.alphaMode = 'native'
        }
      }, '上传 VFX 素材')
      toast.success(`已上传 VFX 素材：${file.name}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '上传 VFX 素材失败')
    } finally {
      setUploading(false)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) void uploadMediaFile(file)
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) {
      void uploadMediaFile(file)
      return
    }
    const text = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain')
    if (text?.trim()) {
      mutateVfx((v) => {
        v.media.url = text.trim()
      }, '设置 VFX 素材地址')
    }
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const file = e.clipboardData.files?.[0]
    if (file) {
      e.preventDefault()
      void uploadMediaFile(file)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="size-3.5 text-[var(--brand)] shrink-0" />
          <span className="text-xs font-semibold truncate">画面滤镜与 VFX</span>
        </div>
        <Button
          variant="outline"
          size="xs"
          onClick={() =>
            onUpdateLayer(
              layer.id,
              (d) => {
                d.x = 0
                d.y = 0
                d.width = canvasWidth
                d.height = canvasHeight
                d.rotation = 0
              },
              'VFX 铺满画布',
            )
          }
        >
          <Maximize2 className="size-3" />
          <span>铺满画布</span>
        </Button>
      </div>

      <FormField label="滤镜 / 特效模式">
        <ToggleGroup
          value={[vfx.mode]}
          onValueChange={(vals) => {
            const val = vals[0]
            if (val === 'preset' || val === 'shader' || val === 'media') {
              mutateVfx((v) => {
                v.mode = val as VfxLayerMode
              })
            }
          }}
          className="w-full grid grid-cols-3"
        >
          <ToggleGroupItem value="preset">预置滤镜</ToggleGroupItem>
          <ToggleGroupItem value="shader">Shader</ToggleGroupItem>
          <ToggleGroupItem value="media">VFX 素材</ToggleGroupItem>
        </ToggleGroup>
      </FormField>

      <FormField label="图层混合模式">
        <Select
          value={vfx.blendMode}
          onValueChange={(val) => {
            if (val) {
              mutateVfx((v) => {
                v.blendMode = val as VfxBlendMode
              })
            }
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VFX_BLEND_MODE_OPTIONS.map((opt) => (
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

      <Separator />

      {vfx.mode === 'preset' ? (
        <div className="space-y-3">
          <FormField
            label="选择预置效果"
            description={presetMeta.description}
          >
            <Select
              value={vfx.preset.id}
              onValueChange={(val) => {
                if (!val) return
                const meta = getVfxPresetMeta(val as VfxPresetId)
                onUpdateLayer(layer.id, (d) => {
                  if (d.type !== 'vfx') return
                  d.vfx.preset.id = meta.id
                  Object.assign(d.vfx.preset, meta.defaults)
                  d.vfx.blendMode = meta.recommendedBlendMode
                  if (
                    d.name.startsWith('氛围特效') ||
                    VFX_PRESET_LIST.some((p) => p.label === d.name)
                  ) {
                    d.name = meta.label
                  }
                })
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectLabel>画面质感滤镜</SelectLabel>
                  {overlayPresets.map((p) => (
                    <SelectItem
                      key={p.id}
                      value={p.id}
                    >
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
                <SelectGroup>
                  <SelectLabel>动态氛围粒子</SelectLabel>
                  {particlePresets.map((p) => (
                    <SelectItem
                      key={p.id}
                      value={p.id}
                    >
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
                <SelectGroup>
                  <SelectLabel>同槽位 Web 局部后处理</SelectLabel>
                  {backdropPresets.map((p) => (
                    <SelectItem
                      key={p.id}
                      value={p.id}
                    >
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </FormField>

          {hasControl('intensity') ? (
            <FormField
              label="滤镜强度"
              extra={`${Math.round(vfx.preset.intensity * 100)}%`}
            >
              <Slider
                min={0}
                max={1}
                step={0.02}
                value={[vfx.preset.intensity]}
                onValueChange={(val) => {
                  const num = Array.isArray(val) ? (val[0] ?? 0.5) : val
                  mutateVfx((v) => {
                    v.preset.intensity = num
                  })
                }}
              />
            </FormField>
          ) : null}

          {hasControl('speed') ? (
            <FormField
              label="动态速度"
              extra={`${vfx.preset.speed.toFixed(2)}x`}
            >
              <Slider
                min={0}
                max={3}
                step={0.05}
                value={[vfx.preset.speed]}
                onValueChange={(val) => {
                  const num = Array.isArray(val) ? (val[0] ?? 1) : val
                  mutateVfx((v) => {
                    v.preset.speed = num
                  })
                }}
              />
            </FormField>
          ) : null}

          {hasControl('density') ? (
            <FormField
              label="密度 / 数量"
              extra={`${Math.round(vfx.preset.density * 100)}%`}
            >
              <Slider
                min={0.1}
                max={2}
                step={0.05}
                value={[vfx.preset.density]}
                onValueChange={(val) => {
                  const num = Array.isArray(val) ? (val[0] ?? 1) : val
                  mutateVfx((v) => {
                    v.preset.density = num
                  })
                }}
              />
            </FormField>
          ) : null}

          {hasControl('size') ? (
            <FormField
              label="尺寸 / 范围"
              extra={`${vfx.preset.size.toFixed(2)}x`}
            >
              <Slider
                min={0.2}
                max={3}
                step={0.05}
                value={[vfx.preset.size]}
                onValueChange={(val) => {
                  const num = Array.isArray(val) ? (val[0] ?? 1) : val
                  mutateVfx((v) => {
                    v.preset.size = num
                  })
                }}
              />
            </FormField>
          ) : null}

          {hasControl('angle') ? (
            <FormField
              label="方向角度"
              extra={`${Math.round(vfx.preset.angle)}°`}
            >
              <Slider
                min={0}
                max={360}
                step={1}
                value={[vfx.preset.angle]}
                onValueChange={(val) => {
                  const num = Array.isArray(val) ? (val[0] ?? 0) : val
                  mutateVfx((v) => {
                    v.preset.angle = num
                  })
                }}
              />
            </FormField>
          ) : null}

          {hasControl('color1') || hasControl('color2') ? (
            <div className="grid grid-cols-2 gap-2">
              {hasControl('color1') ? (
                <FormField label="主色调">
                  <ColorPicker
                    value={vfx.preset.color1}
                    onChange={(c) =>
                      mutateVfx((v) => {
                        v.preset.color1 = c
                      })
                    }
                  />
                </FormField>
              ) : null}
              {hasControl('color2') ? (
                <FormField label="辅助色调">
                  <ColorPicker
                    value={vfx.preset.color2}
                    onChange={(c) =>
                      mutateVfx((v) => {
                        v.preset.color2 = c
                      })
                    }
                  />
                </FormField>
              ) : null}
            </div>
          ) : null}

          {hasControl('backdrop') ? (
            <div className="space-y-2.5">
              <Alert>
                <AlertDescription className="text-[11px]">
                  仅作用于同浏览器源槽位内位于本层下方的 Web 图层；原生画面调色请在 OBS
                  原生滤镜配置。
                </AlertDescription>
              </Alert>
              <FormField
                label="背景模糊"
                extra={`${vfx.preset.backdropBlur}px`}
              >
                <Slider
                  min={0}
                  max={64}
                  step={1}
                  value={[vfx.preset.backdropBlur]}
                  onValueChange={(val) => {
                    const num = Array.isArray(val) ? (val[0] ?? 0) : val
                    mutateVfx((v) => {
                      v.preset.backdropBlur = num
                    })
                  }}
                />
              </FormField>
              <FormField
                label="亮度"
                extra={`${Math.round(vfx.preset.backdropBrightness)}%`}
              >
                <Slider
                  min={20}
                  max={200}
                  step={2}
                  value={[vfx.preset.backdropBrightness]}
                  onValueChange={(val) => {
                    const num = Array.isArray(val) ? (val[0] ?? 100) : val
                    mutateVfx((v) => {
                      v.preset.backdropBrightness = num
                    })
                  }}
                />
              </FormField>
              <FormField
                label="对比度"
                extra={`${Math.round(vfx.preset.backdropContrast)}%`}
              >
                <Slider
                  min={20}
                  max={200}
                  step={2}
                  value={[vfx.preset.backdropContrast]}
                  onValueChange={(val) => {
                    const num = Array.isArray(val) ? (val[0] ?? 100) : val
                    mutateVfx((v) => {
                      v.preset.backdropContrast = num
                    })
                  }}
                />
              </FormField>
              <FormField
                label="饱和度"
                extra={`${Math.round(vfx.preset.backdropSaturate)}%`}
              >
                <Slider
                  min={0}
                  max={300}
                  step={5}
                  value={[vfx.preset.backdropSaturate]}
                  onValueChange={(val) => {
                    const num = Array.isArray(val) ? (val[0] ?? 100) : val
                    mutateVfx((v) => {
                      v.preset.backdropSaturate = num
                    })
                  }}
                />
              </FormField>
              <FormField
                label="色相偏移"
                extra={`${Math.round(vfx.preset.backdropHueRotate)}°`}
              >
                <Slider
                  min={-180}
                  max={180}
                  step={2}
                  value={[vfx.preset.backdropHueRotate]}
                  onValueChange={(val) => {
                    const num = Array.isArray(val) ? (val[0] ?? 0) : val
                    mutateVfx((v) => {
                      v.preset.backdropHueRotate = num
                    })
                  }}
                />
              </FormField>
              <div className="grid grid-cols-2 gap-2">
                <FormField
                  label="灰度"
                  extra={`${Math.round(vfx.preset.backdropGrayscale)}%`}
                >
                  <Slider
                    min={0}
                    max={100}
                    step={2}
                    value={[vfx.preset.backdropGrayscale]}
                    onValueChange={(val) => {
                      const num = Array.isArray(val) ? (val[0] ?? 0) : val
                      mutateVfx((v) => {
                        v.preset.backdropGrayscale = num
                      })
                    }}
                  />
                </FormField>
                <FormField
                  label="复古棕褐"
                  extra={`${Math.round(vfx.preset.backdropSepia)}%`}
                >
                  <Slider
                    min={0}
                    max={100}
                    step={2}
                    value={[vfx.preset.backdropSepia]}
                    onValueChange={(val) => {
                      const num = Array.isArray(val) ? (val[0] ?? 0) : val
                      mutateVfx((v) => {
                        v.preset.backdropSepia = num
                      })
                    }}
                  />
                </FormField>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {vfx.mode === 'shader' ? (
        <div className="space-y-3">
          <FormField
            label="内置 Shader 模板"
            description={shaderTemplate.description}
          >
            <Select
              value={vfx.shader.templateId}
              onValueChange={(val) => {
                if (!val) return
                const tpl = getVfxShaderTemplate(val)
                mutateVfx((v) => {
                  v.shader.templateId = tpl.id
                  v.shader.fragmentCode = tpl.code
                  v.shader.color1 = tpl.color1
                  v.shader.color2 = tpl.color2
                  v.shader.params = [0.5, 0.5, 0.5, 0.5]
                })
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VFX_SHADER_TEMPLATES.map((tpl) => (
                  <SelectItem
                    key={tpl.id}
                    value={tpl.id}
                  >
                    {tpl.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="xs"
              className="flex-1"
              onClick={() => {
                setShaderCodeDraft(vfx.shader.fragmentCode || shaderTemplate.code)
                setShaderDialogOpen(true)
              }}
            >
              <Code2 className="size-3.5" />
              <span>编辑 GLSL 代码</span>
            </Button>
            <SimpleTooltip content="重置为模板默认代码">
              <Button
                variant="outline"
                size="icon-xs"
                aria-label="重置着色器代码"
                onClick={() => {
                  const tpl = getVfxShaderTemplate(vfx.shader.templateId)
                  mutateVfx((v) => {
                    v.shader.fragmentCode = tpl.code
                  })
                  toast.success('已重置为模板默认代码')
                }}
              >
                <RotateCcw className="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>

          <FormField
            label="效果强度"
            extra={`${Math.round(vfx.shader.intensity * 100)}%`}
          >
            <Slider
              min={0}
              max={1}
              step={0.02}
              value={[vfx.shader.intensity]}
              onValueChange={(val) => {
                const num = Array.isArray(val) ? (val[0] ?? 0.8) : val
                mutateVfx((v) => {
                  v.shader.intensity = num
                })
              }}
            />
          </FormField>
          <FormField
            label="播放速度"
            extra={`${vfx.shader.speed.toFixed(2)}x`}
          >
            <Slider
              min={0}
              max={3}
              step={0.05}
              value={[vfx.shader.speed]}
              onValueChange={(val) => {
                const num = Array.isArray(val) ? (val[0] ?? 1) : val
                mutateVfx((v) => {
                  v.shader.speed = num
                })
              }}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="主色 (uColor1)">
              <ColorPicker
                value={vfx.shader.color1}
                onChange={(c) =>
                  mutateVfx((v) => {
                    v.shader.color1 = c
                  })
                }
              />
            </FormField>
            <FormField label="辅色 (uColor2)">
              <ColorPicker
                value={vfx.shader.color2}
                onChange={(c) =>
                  mutateVfx((v) => {
                    v.shader.color2 = c
                  })
                }
              />
            </FormField>
          </div>
          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-medium text-muted-foreground">
              自定义 Uniform 参数 (uParam1 ~ uParam4)
            </div>
            {shaderTemplate.paramLabels.map((label, idx) => (
              <FormField
                key={`${shaderTemplate.id}-${label}`}
                label={`uParam${idx + 1} · ${label}`}
                extra={(vfx.shader.params[idx] ?? 0.5).toFixed(2)}
              >
                <Slider
                  min={0}
                  max={1}
                  step={0.02}
                  value={[vfx.shader.params[idx] ?? 0.5]}
                  onValueChange={(val) => {
                    const num = Array.isArray(val) ? (val[0] ?? 0.5) : val
                    mutateVfx((v) => {
                      const next: [number, number, number, number] = [...v.shader.params]
                      next[idx] = num
                      v.shader.params = next
                    })
                  }}
                />
              </FormField>
            ))}
          </div>
        </div>
      ) : null}

      {vfx.mode === 'media' ? (
        <div
          className={`space-y-3 rounded-md transition-colors ${
            dragOver ? 'ring-1 ring-[var(--brand)] bg-[var(--brand-soft)]/30 p-1.5' : ''
          }`}
          onDragOver={(e) => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".webm,.mp4,.mov,.gif,.webp,.png,.apng,.json,.lottie,.riv,.svga,.pag"
            className="sr-only"
            onChange={handleFileChange}
          />
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="xs"
              className="flex-1"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="size-3.5" />
              <span>{uploading ? '上传中...' : '上传 / 拖拽 VFX 素材'}</span>
            </Button>
            <Badge
              variant="outline"
              className="uppercase shrink-0"
            >
              {resolvedMediaFormat}
            </Badge>
          </div>
          <FormField
            label="素材地址 (URL)"
            description="支持 WebM / 黑底 MP4 / APNG / Lottie / Rive / SVGA / PAG（支持直接粘贴文件）"
          >
            <Input
              value={vfx.media.url}
              placeholder="https://... (.webm / .mp4 / .lottie / .riv / .svga / .pag)"
              onPaste={handlePaste}
              onChange={(e) =>
                mutateVfx((v) => {
                  v.media.url = e.target.value
                })
              }
            />
          </FormField>

          <FormField label="素材格式">
            <Select
              value={vfx.media.format}
              onValueChange={(val) => {
                if (val) {
                  mutateVfx((v) => {
                    v.media.format = val as VfxLayerConfig['media']['format']
                  })
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">自动识别扩展名</SelectItem>
                <SelectItem value="video">视频 (WebM Alpha / MP4 / MOV)</SelectItem>
                <SelectItem value="image">动图 (APNG / WebP / GIF)</SelectItem>
                <SelectItem value="lottie">Lottie 矢量动画 (.json / .lottie)</SelectItem>
                <SelectItem value="rive">Rive 交互动画 (.riv)</SelectItem>
                <SelectItem value="svga">SVGA 直播特效 (.svga)</SelectItem>
                <SelectItem value="pag">腾讯 PAG 特效 (.pag)</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          {resolvedMediaFormat === 'video' ? (
            <div className="space-y-2.5">
              <FormField label="视频透明处理">
                <ToggleGroup
                  value={[vfx.media.alphaMode]}
                  onValueChange={(vals) => {
                    const val = vals[0]
                    if (val === 'native' || val === 'luma-key' || val === 'chroma-key') {
                      mutateVfx((v) => {
                        v.media.alphaMode = val
                      })
                    }
                  }}
                  className="w-full grid grid-cols-3"
                >
                  <ToggleGroupItem value="native">原生透明</ToggleGroupItem>
                  <ToggleGroupItem value="luma-key">黑底去黑</ToggleGroupItem>
                  <ToggleGroupItem value="chroma-key">色键抠底</ToggleGroupItem>
                </ToggleGroup>
              </FormField>
              {vfx.media.alphaMode !== 'native' ? (
                <div className="space-y-2">
                  {vfx.media.alphaMode === 'chroma-key' ? (
                    <FormField label="抠除底色">
                      <ColorPicker
                        value={vfx.media.keyColor}
                        onChange={(c) =>
                          mutateVfx((v) => {
                            v.media.keyColor = c
                          })
                        }
                      />
                    </FormField>
                  ) : null}
                  <FormField
                    label="去底阈值"
                    extra={`${Math.round(vfx.media.keyThreshold * 100)}%`}
                  >
                    <Slider
                      min={0}
                      max={0.8}
                      step={0.01}
                      value={[vfx.media.keyThreshold]}
                      onValueChange={(val) => {
                        const num = Array.isArray(val) ? (val[0] ?? 0.14) : val
                        mutateVfx((v) => {
                          v.media.keyThreshold = num
                        })
                      }}
                    />
                  </FormField>
                  <FormField
                    label="边缘柔化"
                    extra={`${Math.round(vfx.media.keySmoothness * 100)}%`}
                  >
                    <Slider
                      min={0.01}
                      max={0.5}
                      step={0.01}
                      value={[vfx.media.keySmoothness]}
                      onValueChange={(val) => {
                        const num = Array.isArray(val) ? (val[0] ?? 0.12) : val
                        mutateVfx((v) => {
                          v.media.keySmoothness = num
                        })
                      }}
                    />
                  </FormField>
                  <div className="grid grid-cols-2 gap-2">
                    <FormField label="光效染色">
                      <ColorPicker
                        value={vfx.media.tintColor}
                        onChange={(c) =>
                          mutateVfx((v) => {
                            v.media.tintColor = c
                          })
                        }
                      />
                    </FormField>
                    <FormField
                      label="染色强度"
                      extra={`${Math.round(vfx.media.tintStrength * 100)}%`}
                    >
                      <Slider
                        min={0}
                        max={1}
                        step={0.05}
                        value={[vfx.media.tintStrength]}
                        onValueChange={(val) => {
                          const num = Array.isArray(val) ? (val[0] ?? 0) : val
                          mutateVfx((v) => {
                            v.media.tintStrength = num
                          })
                        }}
                      />
                    </FormField>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {resolvedMediaFormat === 'rive' ? (
            <div className="grid grid-cols-2 gap-2">
              <FormField label="Artboard">
                <Input
                  value={vfx.media.riveArtboard ?? ''}
                  placeholder="默认主画板"
                  onChange={(e) =>
                    mutateVfx((v) => {
                      v.media.riveArtboard = e.target.value.trim() || undefined
                    })
                  }
                />
              </FormField>
              <FormField label="State Machine">
                <Input
                  value={vfx.media.riveStateMachine ?? ''}
                  placeholder="可选状态机"
                  onChange={(e) =>
                    mutateVfx((v) => {
                      v.media.riveStateMachine = e.target.value.trim() || undefined
                    })
                  }
                />
              </FormField>
            </div>
          ) : null}

          <FormField label="填充方式">
            <ToggleGroup
              value={[vfx.media.objectFit]}
              onValueChange={(vals) => {
                const val = vals[0]
                if (val === 'contain' || val === 'cover' || val === 'fill') {
                  mutateVfx((v) => {
                    v.media.objectFit = val
                  })
                }
              }}
              className="w-full grid grid-cols-3"
            >
              <ToggleGroupItem value="contain">适应</ToggleGroupItem>
              <ToggleGroupItem value="cover">铺满</ToggleGroupItem>
              <ToggleGroupItem value="fill">拉伸</ToggleGroupItem>
            </ToggleGroup>
          </FormField>

          {resolvedMediaFormat === 'video' || resolvedMediaFormat === 'lottie' ? (
            <FormField
              label="播放倍速"
              extra={`${vfx.media.playbackRate.toFixed(2)}x`}
            >
              <Slider
                min={0.25}
                max={3}
                step={0.05}
                value={[vfx.media.playbackRate]}
                onValueChange={(val) => {
                  const num = Array.isArray(val) ? (val[0] ?? 1) : val
                  mutateVfx((v) => {
                    v.media.playbackRate = num
                  })
                }}
              />
            </FormField>
          ) : null}

          <SettingRow
            variant="compact"
            title="循环播放"
          >
            <Switch
              size="sm"
              checked={vfx.media.loop}
              onCheckedChange={(checked) =>
                mutateVfx((v) => {
                  v.media.loop = checked
                })
              }
            />
          </SettingRow>
          {resolvedMediaFormat === 'video' ? (
            <SettingRow
              variant="compact"
              title="静音播放"
            >
              <Switch
                size="sm"
                checked={vfx.media.muted}
                onCheckedChange={(checked) =>
                  mutateVfx((v) => {
                    v.media.muted = checked
                  })
                }
              />
            </SettingRow>
          ) : null}
        </div>
      ) : null}

      <Dialog
        open={shaderDialogOpen}
        onOpenChange={setShaderDialogOpen}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>编辑自定义 GLSL Fragment Shader</DialogTitle>
            <DialogDescription>
              支持 Shadertoy 约定函数 mainImage(out vec4 fragColor, in vec2 fragCoord)，可用变量
              iTime、iResolution、uIntensity、uSpeed、uColor1、uColor2、uParam1~uParam4。
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={14}
            className="font-mono text-xs leading-relaxed"
            value={shaderCodeDraft}
            onChange={(e) => setShaderCodeDraft(e.target.value)}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                const tpl = getVfxShaderTemplate(vfx.shader.templateId)
                setShaderCodeDraft(tpl.code)
              }}
            >
              恢复模板
            </Button>
            <Button
              variant="outline"
              onClick={() => setShaderDialogOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              onClick={() => {
                mutateVfx((v) => {
                  v.shader.fragmentCode = shaderCodeDraft
                }, '应用自定义 Shader')
                setShaderDialogOpen(false)
                toast.success('已应用自定义 GLSL 着色器')
              }}
            >
              应用着色器
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
