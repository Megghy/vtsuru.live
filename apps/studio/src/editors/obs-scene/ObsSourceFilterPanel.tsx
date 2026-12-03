import {
  buildObsFilterPayloads,
  createDefaultObsNativeFilterConfig,
  generateBuiltinCubeLut,
  getObsColorPreset,
  getObsShaderFilterPreset,
  OBS_BUILTIN_LUT_PRESETS,
  OBS_COLOR_PRESETS,
  OBS_NATIVE_FILTER_DESCRIPTORS,
  OBS_SHADER_FILTER_PRESETS,
  VTSURU_OBS_FILTER_PREFIX,
  type ObsColorPresetId,
  type ObsNativeFilterConfig,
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
  NumberField,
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
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  CheckCircle2,
  Code2,
  Download,
  FileUp,
  Link2,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import { useRef, useState } from 'react'

import { useAccountDemoMode } from '../../auth/useAccount'
import { uploadObsSceneVfxAsset } from './obsSceneApi'
import type { ObsLocalBridgeHandle } from './obsWebsocketBridge'

interface ObsSourceFilterPanelProps {
  scope: 'scene' | 'source'
  targetName?: string
  config?: ObsNativeFilterConfig
  obsBridge: ObsLocalBridgeHandle
  onChange: (next: ObsNativeFilterConfig) => void
  onOpenObsLink?: () => void
}

function normalizeFilterConfig(raw?: ObsNativeFilterConfig): ObsNativeFilterConfig {
  const base = createDefaultObsNativeFilterConfig()
  if (!raw) return base
  return {
    enabled: Boolean(raw.enabled),
    colorPreset: raw.colorPreset ?? base.colorPreset,
    color: { ...base.color!, ...raw.color },
    sharpness: {
      enabled: Boolean(raw.sharpness?.enabled),
      sharpness: raw.sharpness?.amount ?? raw.sharpness?.sharpness ?? 0.2,
      amount: raw.sharpness?.amount ?? raw.sharpness?.sharpness ?? 0.2,
    },
    lut: { ...base.lut!, ...raw.lut },
    shaderFilter: {
      ...base.shaderFilter!,
      ...raw.shader,
      ...raw.shaderFilter,
    },
  }
}

export function ObsSourceFilterPanel({
  scope,
  targetName,
  config,
  obsBridge,
  onChange,
  onOpenObsLink,
}: ObsSourceFilterPanelProps) {
  const isDemoMode = useAccountDemoMode()
  const lutFileInputRef = useRef<HTMLInputElement | null>(null)
  const shaderFileInputRef = useRef<HTMLInputElement | null>(null)

  const [syncing, setSyncing] = useState(false)
  const [uploadingLut, setUploadingLut] = useState(false)
  const [hlslDialogOpen, setHlslDialogOpen] = useState(false)
  const [hlslCodeDraft, setHlslCodeDraft] = useState('')

  const cfg = normalizeFilterConfig(config)
  const colorCfg = cfg.color!
  const sharpCfg = cfg.sharpness!
  const lutCfg = cfg.lut!
  const shaderCfg = cfg.shaderFilter!

  const activeShaderPreset = getObsShaderFilterPreset(shaderCfg.presetId ?? 'rgb-split')
  const payloads = buildObsFilterPayloads(cfg)

  const mutate = (updater: (draft: ObsNativeFilterConfig) => void) => {
    const next = structuredClone(cfg)
    updater(next)
    onChange(next)
  }

  const handleToggleMaster = (enabled: boolean) => {
    mutate((d) => {
      d.enabled = enabled
      if (
        enabled &&
        !d.color?.enabled &&
        !d.sharpness?.enabled &&
        !d.lut?.enabled &&
        !d.shaderFilter?.enabled
      ) {
        d.color!.enabled = true
      }
    })
  }

  const handleSelectColorPreset = (val: string) => {
    const id = val as ObsColorPresetId
    mutate((d) => {
      d.enabled = true
      d.colorPreset = id
      if (id === 'none') {
        d.color!.enabled = false
        const zero = getObsColorPreset('none')
        if (zero) Object.assign(d.color!, zero.values)
      } else if (id !== 'custom') {
        const preset = getObsColorPreset(id)
        if (preset) {
          d.color!.enabled = true
          Object.assign(d.color!, preset.values)
        }
      } else {
        d.color!.enabled = true
      }
    })
  }

  const handleLutFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const lower = file.name.toLowerCase()
    setUploadingLut(true)
    try {
      if (lower.endsWith('.cube') && file.size <= 180 * 1024) {
        const text = await file.text()
        mutate((d) => {
          d.enabled = true
          d.lut!.enabled = true
          d.lut!.presetId = 'custom'
          d.lut!.inlineCubeText = text
          d.lut!.customUrl = undefined
          d.lut!.customPath = undefined
          d.lut!.customName = file.name
        })
        toast.success(`已导入 3D LUT：${file.name}`)
        return
      }
      const uploaded = await uploadObsSceneVfxAsset(file, isDemoMode)
      mutate((d) => {
        d.enabled = true
        d.lut!.enabled = true
        d.lut!.presetId = 'custom'
        d.lut!.customUrl = uploaded.url
        d.lut!.inlineCubeText = undefined
        d.lut!.customName = file.name
      })
      toast.success(`已上传 LUT 文件：${file.name}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导入 LUT 失败（也可手动填写本机路径）')
    } finally {
      setUploadingLut(false)
    }
  }

  const handleDownloadBuiltinCube = () => {
    const presetId = lutCfg.presetId || 'teal-orange'
    const cubeText = generateBuiltinCubeLut(presetId)
    const blob = new Blob([cubeText], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `vtsuru-${presetId}.cube`
    a.click()
    URL.revokeObjectURL(url)
    toast.success(`已导出 vtsuru-${presetId}.cube`)
  }

  const handleShaderFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 128 * 1024) {
      toast.error('着色器源码文件不能超过 128 KB')
      return
    }
    const text = await file.text()
    mutate((d) => {
      d.enabled = true
      d.shaderFilter!.enabled = true
      d.shaderFilter!.presetId = 'custom'
      d.shaderFilter!.customCode = text
      d.shaderFilter!.shaderText = text
      d.shaderFilter!.customName = file.name
    })
    toast.success(`已载入着色器：${file.name}`)
  }

  const handleOpenHlslDialog = () => {
    const code =
      shaderCfg.presetId === 'custom' && (shaderCfg.customCode || shaderCfg.shaderText)
        ? (shaderCfg.customCode ?? shaderCfg.shaderText ?? '')
        : activeShaderPreset.hlslCode
    setHlslCodeDraft(code)
    setHlslDialogOpen(true)
  }

  const handleSaveHlslDialog = () => {
    mutate((d) => {
      d.enabled = true
      d.shaderFilter!.enabled = true
      d.shaderFilter!.presetId = 'custom'
      d.shaderFilter!.customCode = hlslCodeDraft
      d.shaderFilter!.shaderText = hlslCodeDraft
      d.shaderFilter!.customName = d.shaderFilter!.customName || 'custom.shader'
    })
    setHlslDialogOpen(false)
    toast.success('已保存自定义 OBS Shader 源码')
  }

  const handleSyncToObs = async () => {
    const resolvedTarget = targetName?.trim() || obsBridge.currentScene
    if (!resolvedTarget) {
      toast.warning(scope === 'scene' ? '请先绑定或连接 OBS 场景' : '请先填写 OBS 源名称')
      return
    }
    setSyncing(true)
    try {
      const res = await obsBridge.syncNativeFilters(resolvedTarget, cfg)
      if (res.ok) {
        toast.success(
          `已同步 ${res.appliedCount} 项 ${VTSURU_OBS_FILTER_PREFIX}原生滤镜到「${resolvedTarget}」`,
        )
        if (res.warnings.length > 0) {
          toast.warning(res.warnings.join('；'))
        }
      } else {
        toast.error(res.message || '同步滤镜失败')
      }
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/25 p-3">
      <div className="flex-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <SlidersHorizontal className="size-3.5 text-[var(--brand)] shrink-0" />
          <span className="text-xs font-semibold truncate">
            {scope === 'scene' ? 'OBS 场景原生画面滤镜' : `${VTSURU_OBS_FILTER_PREFIX}原生滤镜`}
          </span>
        </div>
        {cfg.enabled ? (
          <Badge
            variant="secondary"
            className="shrink-0"
          >
            已启用
          </Badge>
        ) : null}
      </div>

      <SettingRow
        variant="compact"
        title={scope === 'scene' ? '启用场景原生滤镜' : '启用该源原生滤镜'}
        description="幂等写入 [VTsuru] 前缀滤镜，不干扰手动滤镜"
      >
        <Switch
          size="sm"
          checked={Boolean(cfg.enabled)}
          onCheckedChange={handleToggleMaster}
        />
      </SettingRow>

      {cfg.enabled ? (
        <div className="space-y-2.5">
          {/* 1. 色彩校正 */}
          <div className="space-y-2 rounded-md border border-border/70 bg-card p-2.5">
            <SettingRow
              variant="none"
              title={OBS_NATIVE_FILTER_DESCRIPTORS.color.obsFilterName}
              description={OBS_NATIVE_FILTER_DESCRIPTORS.color.obsFilterKind}
            >
              <Switch
                size="sm"
                checked={colorCfg.enabled}
                onCheckedChange={(checked) =>
                  mutate((d) => {
                    d.color!.enabled = checked
                  })
                }
              />
            </SettingRow>
            {colorCfg.enabled ? (
              <div className="space-y-2 pt-1">
                <FormField label="预置调色风格">
                  <Select
                    value={cfg.colorPreset ?? 'none'}
                    onValueChange={(v) => {
                      if (v) handleSelectColorPreset(v)
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {OBS_COLOR_PRESETS.map((p) => (
                        <SelectItem
                          key={p.id}
                          value={p.id}
                        >
                          {p.label}
                        </SelectItem>
                      ))}
                      <SelectItem value="custom">自定义参数</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <div className="grid grid-cols-2 gap-2">
                  <FormField
                    label="Gamma"
                    extra={colorCfg.gamma.toFixed(2)}
                  >
                    <Slider
                      min={-2}
                      max={2}
                      step={0.02}
                      value={[colorCfg.gamma]}
                      onValueChange={(v) => {
                        const num = Array.isArray(v) ? (v[0] ?? 0) : v
                        mutate((d) => {
                          d.colorPreset = 'custom'
                          d.color!.gamma = num
                        })
                      }}
                    />
                  </FormField>
                  <FormField
                    label="对比度"
                    extra={colorCfg.contrast.toFixed(2)}
                  >
                    <Slider
                      min={-1}
                      max={1.5}
                      step={0.02}
                      value={[colorCfg.contrast]}
                      onValueChange={(v) => {
                        const num = Array.isArray(v) ? (v[0] ?? 0) : v
                        mutate((d) => {
                          d.colorPreset = 'custom'
                          d.color!.contrast = num
                        })
                      }}
                    />
                  </FormField>
                  <FormField
                    label="亮度"
                    extra={colorCfg.brightness.toFixed(2)}
                  >
                    <Slider
                      min={-0.8}
                      max={0.8}
                      step={0.01}
                      value={[colorCfg.brightness]}
                      onValueChange={(v) => {
                        const num = Array.isArray(v) ? (v[0] ?? 0) : v
                        mutate((d) => {
                          d.colorPreset = 'custom'
                          d.color!.brightness = num
                        })
                      }}
                    />
                  </FormField>
                  <FormField
                    label="饱和度"
                    extra={colorCfg.saturation.toFixed(2)}
                  >
                    <Slider
                      min={-1}
                      max={2}
                      step={0.02}
                      value={[colorCfg.saturation]}
                      onValueChange={(v) => {
                        const num = Array.isArray(v) ? (v[0] ?? 0) : v
                        mutate((d) => {
                          d.colorPreset = 'custom'
                          d.color!.saturation = num
                        })
                      }}
                    />
                  </FormField>
                </div>

                <FormField
                  label="色相偏移"
                  extra={`${Math.round(colorCfg.hueShift)}°`}
                >
                  <Slider
                    min={-180}
                    max={180}
                    step={1}
                    value={[colorCfg.hueShift]}
                    onValueChange={(v) => {
                      const num = Array.isArray(v) ? (v[0] ?? 0) : v
                      mutate((d) => {
                        d.colorPreset = 'custom'
                        d.color!.hueShift = num
                      })
                    }}
                  />
                </FormField>

                <div className="grid grid-cols-2 gap-2">
                  <FormField label="色罩乘色">
                    <ColorPicker
                      value={colorCfg.colorMultiply ?? '#ffffff'}
                      onChange={(c) =>
                        mutate((d) => {
                          d.colorPreset = 'custom'
                          d.color!.colorMultiply = c
                        })
                      }
                    />
                  </FormField>
                  <FormField label="暗部补色">
                    <ColorPicker
                      value={colorCfg.colorAdd ?? '#000000'}
                      onChange={(c) =>
                        mutate((d) => {
                          d.colorPreset = 'custom'
                          d.color!.colorAdd = c
                        })
                      }
                    />
                  </FormField>
                </div>
              </div>
            ) : null}
          </div>

          {/* 2. 画面锐化 */}
          <div className="space-y-2 rounded-md border border-border/70 bg-card p-2.5">
            <SettingRow
              variant="none"
              title={OBS_NATIVE_FILTER_DESCRIPTORS.sharpness.obsFilterName}
              description={OBS_NATIVE_FILTER_DESCRIPTORS.sharpness.obsFilterKind}
            >
              <Switch
                size="sm"
                checked={sharpCfg.enabled}
                onCheckedChange={(checked) =>
                  mutate((d) => {
                    d.sharpness!.enabled = checked
                  })
                }
              />
            </SettingRow>
            {sharpCfg.enabled ? (
              <FormField
                label="锐化强度"
                extra={`${Math.round((sharpCfg.amount ?? sharpCfg.sharpness ?? 0.2) * 100)}%`}
              >
                <Slider
                  min={0}
                  max={1}
                  step={0.02}
                  value={[sharpCfg.amount ?? sharpCfg.sharpness ?? 0.2]}
                  onValueChange={(v) => {
                    const num = Array.isArray(v) ? (v[0] ?? 0.2) : v
                    mutate((d) => {
                      d.sharpness!.amount = num
                      d.sharpness!.sharpness = num
                    })
                  }}
                />
              </FormField>
            ) : null}
          </div>

          {/* 3. 3D LUT 调色 */}
          <div className="space-y-2 rounded-md border border-border/70 bg-card p-2.5">
            <SettingRow
              variant="none"
              title={OBS_NATIVE_FILTER_DESCRIPTORS.lut.obsFilterName}
              description="内置 5 套电影 LUT 或上传 .cube / .png"
            >
              <Switch
                size="sm"
                checked={lutCfg.enabled}
                onCheckedChange={(checked) =>
                  mutate((d) => {
                    d.lut!.enabled = checked
                  })
                }
              />
            </SettingRow>
            {lutCfg.enabled ? (
              <div className="space-y-2">
                <input
                  ref={lutFileInputRef}
                  type="file"
                  accept=".cube,.png"
                  className="sr-only"
                  onChange={(e) => void handleLutFileSelected(e)}
                />
                <FormField label="LUT 方案">
                  <Select
                    value={lutCfg.presetId ?? 'teal-orange'}
                    onValueChange={(val) => {
                      if (val) {
                        mutate((d) => {
                          d.enabled = true
                          d.lut!.enabled = true
                          d.lut!.presetId = val
                        })
                      }
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {OBS_BUILTIN_LUT_PRESETS.map((l) => (
                        <SelectItem
                          key={l.id}
                          value={l.id}
                        >
                          {l.label}
                        </SelectItem>
                      ))}
                      <SelectItem value="custom">自定义 .cube / .png LUT</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                {lutCfg.presetId === 'custom' ? (
                  <div className="space-y-2">
                    <Button
                      variant="secondary"
                      size="xs"
                      className="w-full"
                      disabled={uploadingLut}
                      onClick={() => lutFileInputRef.current?.click()}
                    >
                      <FileUp className="size-3.5" />
                      <span>
                        {uploadingLut
                          ? '导入中...'
                          : lutCfg.customName
                            ? `已载入: ${lutCfg.customName}`
                            : '导入 .cube / .png'}
                      </span>
                    </Button>
                    {lutCfg.inlineCubeText ? (
                      <Badge variant="outline">
                        已内联 .cube ({Math.round(lutCfg.inlineCubeText.length / 1024)} KB)
                      </Badge>
                    ) : null}
                    <FormField label="本机绝对路径（可选）">
                      <Input
                        value={lutCfg.customPath ?? lutCfg.imagePath ?? ''}
                        placeholder="C:/OBS/luts/cinematic.cube"
                        onChange={(e) =>
                          mutate((d) => {
                            const val = e.target.value
                            d.lut!.customPath = val || undefined
                            d.lut!.imagePath = val
                          })
                        }
                      />
                    </FormField>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    size="xs"
                    className="w-full"
                    onClick={handleDownloadBuiltinCube}
                  >
                    <Download className="size-3.5" />
                    <span>下载此预置 .cube 文件</span>
                  </Button>
                )}

                <FormField
                  label="LUT 混合强度"
                  extra={`${Math.round(lutCfg.amount * 100)}%`}
                >
                  <Slider
                    min={0}
                    max={1}
                    step={0.02}
                    value={[lutCfg.amount]}
                    onValueChange={(v) => {
                      const num = Array.isArray(v) ? (v[0] ?? 1) : v
                      mutate((d) => {
                        d.lut!.amount = num
                      })
                    }}
                  />
                </FormField>
              </div>
            ) : null}
          </div>

          {/* 4. obs-shaderfilter 后处理 */}
          <div className="space-y-2 rounded-md border border-border/70 bg-card p-2.5">
            <div className="flex-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Sparkles className="size-3.5 text-violet-500 shrink-0" />
                <span className="text-xs font-medium truncate">obs-shaderfilter</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {obsBridge.filterCapabilities.hasShaderFilter ? (
                  <Badge
                    variant="secondary"
                    className="text-emerald-600 dark:text-emerald-400"
                  >
                    <CheckCircle2 className="size-3 mr-0.5" />
                    已安装
                  </Badge>
                ) : (
                  <Badge variant="outline">未检测到插件</Badge>
                )}
                <Switch
                  size="sm"
                  checked={shaderCfg.enabled}
                  onCheckedChange={(checked) =>
                    mutate((d) => {
                      d.shaderFilter!.enabled = checked
                    })
                  }
                />
              </div>
            </div>

            {obsBridge.hasBridge && !obsBridge.filterCapabilities.hasShaderFilter ? (
              <Alert>
                <AlertDescription className="text-[11px] flex-between gap-2">
                  <span>需在 OBS 安装 obs-shaderfilter 插件以启用像素后处理。</span>
                  <SimpleTooltip content="重新探测 OBS 滤镜插件">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="刷新滤镜能力"
                      onClick={() => void obsBridge.refreshFilterCapabilities()}
                    >
                      <RefreshCw className="size-3" />
                    </Button>
                  </SimpleTooltip>
                </AlertDescription>
              </Alert>
            ) : null}

            {shaderCfg.enabled ? (
              <div className="space-y-2">
                <input
                  ref={shaderFileInputRef}
                  type="file"
                  accept=".shader,.effect,.hlsl"
                  className="sr-only"
                  onChange={(e) => void handleShaderFileSelected(e)}
                />
                <FormField
                  label="HLSL 着色器预设"
                  description={
                    shaderCfg.presetId === 'custom'
                      ? '自定义 obs-shaderfilter HLSL 源码'
                      : activeShaderPreset.description
                  }
                >
                  <Select
                    value={shaderCfg.presetId ?? 'rgb-split'}
                    onValueChange={(val) => {
                      if (!val) return
                      mutate((d) => {
                        d.enabled = true
                        d.shaderFilter!.enabled = true
                        d.shaderFilter!.presetId = val
                        if (val !== 'custom') {
                          const tpl = getObsShaderFilterPreset(val)
                          d.shaderFilter!.shaderText = tpl.hlslCode
                        }
                      })
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {OBS_SHADER_FILTER_PRESETS.map((sp) => (
                        <SelectItem
                          key={sp.id}
                          value={sp.id}
                        >
                          {sp.label}
                        </SelectItem>
                      ))}
                      <SelectItem value="custom">自定义 .shader / .effect</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <div className="flex items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="xs"
                    className="flex-1"
                    onClick={handleOpenHlslDialog}
                  >
                    <Code2 className="size-3.5" />
                    <span>编辑 HLSL 源码</span>
                  </Button>
                  <SimpleTooltip content="导入本地 .shader / .effect 文件">
                    <Button
                      variant="outline"
                      size="icon-xs"
                      aria-label="导入着色器文件"
                      onClick={() => shaderFileInputRef.current?.click()}
                    >
                      <FileUp className="size-3.5" />
                    </Button>
                  </SimpleTooltip>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <FormField
                    label="强度"
                    extra={`${Math.round((shaderCfg.intensity ?? 0.5) * 100)}%`}
                  >
                    <Slider
                      min={0}
                      max={1}
                      step={0.02}
                      value={[shaderCfg.intensity ?? 0.5]}
                      onValueChange={(v) => {
                        const num = Array.isArray(v) ? (v[0] ?? 0.5) : v
                        mutate((d) => {
                          d.shaderFilter!.intensity = num
                        })
                      }}
                    />
                  </FormField>
                  <FormField
                    label="速度"
                    extra={`${(shaderCfg.speed ?? 1).toFixed(2)}x`}
                  >
                    <Slider
                      min={0}
                      max={3}
                      step={0.05}
                      value={[shaderCfg.speed ?? 1]}
                      onValueChange={(v) => {
                        const num = Array.isArray(v) ? (v[0] ?? 1) : v
                        mutate((d) => {
                          d.shaderFilter!.speed = num
                        })
                      }}
                    />
                  </FormField>
                  <FormField
                    label={activeShaderPreset.param1Label}
                    extra={(shaderCfg.param1 ?? 0.5).toFixed(2)}
                  >
                    <Slider
                      min={0}
                      max={1}
                      step={0.02}
                      value={[shaderCfg.param1 ?? 0.5]}
                      onValueChange={(v) => {
                        const num = Array.isArray(v) ? (v[0] ?? 0.5) : v
                        mutate((d) => {
                          d.shaderFilter!.param1 = num
                        })
                      }}
                    />
                  </FormField>
                  <FormField
                    label={activeShaderPreset.param2Label}
                    extra={(shaderCfg.param2 ?? 0.5).toFixed(2)}
                  >
                    <Slider
                      min={0}
                      max={1}
                      step={0.02}
                      value={[shaderCfg.param2 ?? 0.5]}
                      onValueChange={(v) => {
                        const num = Array.isArray(v) ? (v[0] ?? 0.5) : v
                        mutate((d) => {
                          d.shaderFilter!.param2 = num
                        })
                      }}
                    />
                  </FormField>
                </div>

                <FormField label="扩展像素">
                  <NumberField
                    min={0}
                    max={256}
                    value={shaderCfg.expandSize ?? 0}
                    onValueChange={(val) => {
                      if (typeof val === 'number') {
                        mutate((d) => {
                          d.shaderFilter!.expandSize = val
                        })
                      }
                    }}
                  />
                </FormField>
              </div>
            ) : null}
          </div>

          <Separator />

          {obsBridge.hasBridge ? (
            <Button
              variant="brand"
              size="xs"
              className="w-full"
              disabled={syncing}
              onClick={() => void handleSyncToObs()}
            >
              <Send className="size-3.5" />
              <span>
                {syncing
                  ? '同步中...'
                  : `同步 ${payloads.length} 项滤镜到 OBS${targetName ? `（${targetName}）` : ''}`}
              </span>
            </Button>
          ) : (
            <Button
              variant="outline"
              size="xs"
              className="w-full"
              onClick={onOpenObsLink}
            >
              <Link2 className="size-3.5" />
              <span>连接本地 OBS / 桌面端后同步滤镜</span>
            </Button>
          )}
        </div>
      ) : null}

      <Dialog
        open={hlslDialogOpen}
        onOpenChange={setHlslDialogOpen}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>编辑 obs-shaderfilter HLSL 源码</DialogTitle>
            <DialogDescription>
              支持标准 OBS .shader / .effect 语法；定义 intensity、speed、param1、param2 Uniform
              可与滑块自动绑定。
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={14}
            className="font-mono text-xs leading-relaxed"
            value={hlslCodeDraft}
            onChange={(e) => setHlslCodeDraft(e.target.value)}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setHlslDialogOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              onClick={handleSaveHlslDialog}
            >
              保存源码
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
