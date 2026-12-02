import { usePlatform } from '@vtsuru/platform'
import {
  buildObsFilterPayloads,
  OBS_NATIVE_FILTER_DESCRIPTORS,
  VTSURU_OBS_FILTER_PREFIX,
  type ObsNativeFilterConfig,
  type ObsSceneLayer,
  type ObsSourceLayer,
} from '@vtsuru/scene-core/obs-scene'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  FormField,
  Input,
  NumberField,
  SettingRow,
  Slider,
  Switch,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { Plug, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'

interface ObsSourceFilterPanelProps {
  layer: ObsSourceLayer
  onUpdateLayer: (layerId: string, updater: (layer: ObsSceneLayer) => void, label?: string) => void
}

export function ObsSourceFilterPanel({ layer, onUpdateLayer }: ObsSourceFilterPanelProps) {
  const platform = usePlatform()
  const [syncing, setSyncing] = useState(false)
  const filterCfg = (layer.obsSource.filters ?? {}) as ObsNativeFilterConfig
  const payloads = buildObsFilterPayloads(filterCfg)

  const patchFilters = (updater: (cfg: ObsNativeFilterConfig) => void) => {
    onUpdateLayer(
      layer.id,
      (draft) => {
        if (draft.type !== 'obs-source') return
        const next: ObsNativeFilterConfig = structuredClone(
          (draft.obsSource.filters ?? {}) as ObsNativeFilterConfig,
        )
        updater(next)
        draft.obsSource.filters = next as Record<string, unknown>
      },
      '更新 OBS 原生滤镜',
    )
  }

  const handleSyncToObs = async () => {
    const bridge = platform.liveBridge
    if (!bridge?.obsSyncFilters) {
      toast.info('当前处于浏览器环境，请安装并连接 VTsuru 桌面客户端以同步 OBS 原生滤镜')
      return
    }
    if (!layer.obsSource.sourceName.trim()) {
      toast.warning('请先填写 OBS 源名称')
      return
    }
    setSyncing(true)
    try {
      await bridge.obsSyncFilters({
        targetSourceName: layer.obsSource.sourceName.trim(),
        filters: payloads,
      })
      toast.success(`已同步 ${payloads.length} 项 ${VTSURU_OBS_FILTER_PREFIX}原生滤镜`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '滤镜同步失败')
    } finally {
      setSyncing(false)
    }
  }

  const colorCfg = filterCfg.color ?? {
    enabled: false,
    gamma: 0,
    contrast: 0,
    brightness: 0,
    saturation: 0,
    hueShift: 0,
    opacity: 1,
  }
  const sharpCfg = filterCfg.sharpness ?? { enabled: false, sharpness: 0.1 }
  const lutCfg = filterCfg.lut ?? { enabled: false, imagePath: '', amount: 1 }
  const shaderCfg = filterCfg.shader ?? { enabled: false, shaderText: '', expandSize: 0 }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/25 p-3">
      <div className="flex-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <SlidersHorizontal className="size-3.5 text-[var(--brand)] shrink-0" />
          <span className="text-xs font-semibold truncate">{VTSURU_OBS_FILTER_PREFIX}原生滤镜</span>
        </div>
        <Button
          variant="brand"
          size="xs"
          disabled={syncing}
          onClick={() => void handleSyncToObs()}
        >
          <Plug className="size-3" />
          {syncing ? '同步中...' : '同步到 OBS'}
        </Button>
      </div>

      {!platform.liveBridge?.obsSyncFilters ? (
        <Alert className="py-2 px-2.5">
          <AlertTitle className="text-[11px] font-medium">需要桌面客户端桥接</AlertTitle>
          <AlertDescription className="text-[11px]">
            滤镜配置会随场景保存；连接桌面客户端后可幂等写入带有 {VTSURU_OBS_FILTER_PREFIX}
            前缀的 OBS 原生滤镜。
          </AlertDescription>
        </Alert>
      ) : null}

      {/* 色彩校正 */}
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
              patchFilters((cfg) => {
                cfg.color = { ...colorCfg, enabled: checked }
              })
            }
          />
        </SettingRow>
        {colorCfg.enabled ? (
          <div className="grid grid-cols-2 gap-2 pt-1">
            <FormField
              label="对比度"
              extra={colorCfg.contrast.toFixed(2)}
            >
              <Slider
                min={-2}
                max={2}
                step={0.05}
                value={[colorCfg.contrast]}
                onValueChange={(v) => {
                  const num = Array.isArray(v) ? (v[0] ?? 0) : v
                  patchFilters((cfg) => {
                    cfg.color = { ...colorCfg, contrast: num }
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
                step={0.05}
                value={[colorCfg.saturation]}
                onValueChange={(v) => {
                  const num = Array.isArray(v) ? (v[0] ?? 0) : v
                  patchFilters((cfg) => {
                    cfg.color = { ...colorCfg, saturation: num }
                  })
                }}
              />
            </FormField>
            <FormField
              label="亮度"
              extra={colorCfg.brightness.toFixed(2)}
            >
              <Slider
                min={-1}
                max={1}
                step={0.05}
                value={[colorCfg.brightness]}
                onValueChange={(v) => {
                  const num = Array.isArray(v) ? (v[0] ?? 0) : v
                  patchFilters((cfg) => {
                    cfg.color = { ...colorCfg, brightness: num }
                  })
                }}
              />
            </FormField>
            <FormField
              label="Gamma"
              extra={colorCfg.gamma.toFixed(2)}
            >
              <Slider
                min={-3}
                max={3}
                step={0.05}
                value={[colorCfg.gamma]}
                onValueChange={(v) => {
                  const num = Array.isArray(v) ? (v[0] ?? 0) : v
                  patchFilters((cfg) => {
                    cfg.color = { ...colorCfg, gamma: num }
                  })
                }}
              />
            </FormField>
          </div>
        ) : null}
      </div>

      {/* 画面锐化 */}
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
              patchFilters((cfg) => {
                cfg.sharpness = { ...sharpCfg, enabled: checked }
              })
            }
          />
        </SettingRow>
        {sharpCfg.enabled ? (
          <FormField
            label="锐化强度"
            extra={sharpCfg.sharpness.toFixed(2)}
          >
            <Slider
              min={0}
              max={1}
              step={0.02}
              value={[sharpCfg.sharpness]}
              onValueChange={(v) => {
                const num = Array.isArray(v) ? (v[0] ?? 0) : v
                patchFilters((cfg) => {
                  cfg.sharpness = { ...sharpCfg, sharpness: num }
                })
              }}
            />
          </FormField>
        ) : null}
      </div>

      {/* LUT 调色 */}
      <div className="space-y-2 rounded-md border border-border/70 bg-card p-2.5">
        <SettingRow
          variant="none"
          title={OBS_NATIVE_FILTER_DESCRIPTORS.lut.obsFilterName}
          description={OBS_NATIVE_FILTER_DESCRIPTORS.lut.obsFilterKind}
        >
          <Switch
            size="sm"
            checked={lutCfg.enabled}
            onCheckedChange={(checked) =>
              patchFilters((cfg) => {
                cfg.lut = { ...lutCfg, enabled: checked }
              })
            }
          />
        </SettingRow>
        {lutCfg.enabled ? (
          <div className="space-y-2">
            <FormField label="LUT 文件路径">
              <Input
                value={lutCfg.imagePath}
                placeholder="C:/OBS/luts/cinematic.png"
                onChange={(e) =>
                  patchFilters((cfg) => {
                    cfg.lut = { ...lutCfg, imagePath: e.target.value }
                  })
                }
              />
            </FormField>
            <FormField
              label="应用强度"
              extra={`${Math.round(lutCfg.amount * 100)}%`}
            >
              <Slider
                min={0}
                max={1}
                step={0.05}
                value={[lutCfg.amount]}
                onValueChange={(v) => {
                  const num = Array.isArray(v) ? (v[0] ?? 1) : v
                  patchFilters((cfg) => {
                    cfg.lut = { ...lutCfg, amount: num }
                  })
                }}
              />
            </FormField>
          </div>
        ) : null}
      </div>

      {/* Shader 滤镜 */}
      <div className="space-y-2 rounded-md border border-border/70 bg-card p-2.5">
        <SettingRow
          variant="none"
          title={OBS_NATIVE_FILTER_DESCRIPTORS.shader.obsFilterName}
          description={OBS_NATIVE_FILTER_DESCRIPTORS.shader.obsFilterKind}
        >
          <Switch
            size="sm"
            checked={shaderCfg.enabled}
            onCheckedChange={(checked) =>
              patchFilters((cfg) => {
                cfg.shader = { ...shaderCfg, enabled: checked }
              })
            }
          />
        </SettingRow>
        {shaderCfg.enabled ? (
          <div className="space-y-2">
            <FormField label="扩展像素">
              <NumberField
                min={0}
                max={256}
                value={shaderCfg.expandSize ?? 0}
                onValueChange={(val) => {
                  if (typeof val === 'number') {
                    patchFilters((cfg) => {
                      cfg.shader = { ...shaderCfg, expandSize: val }
                    })
                  }
                }}
              />
            </FormField>
            <FormField label="Effect Shader 代码">
              <Textarea
                rows={4}
                className="font-mono text-xs"
                value={shaderCfg.shaderText}
                placeholder="float4 mainImage(VertData v_in) : TARGET { ... }"
                onChange={(e) =>
                  patchFilters((cfg) => {
                    cfg.shader = { ...shaderCfg, shaderText: e.target.value }
                  })
                }
              />
            </FormField>
          </div>
        ) : null}
      </div>

      {/* 幂等负载预览 */}
      <div className="space-y-1">
        <div className="flex-between text-[11px] text-muted-foreground">
          <span>幂等同步负载（buildObsFilterPayloads）</span>
          <Badge variant="outline">{payloads.length} 项</Badge>
        </div>
        <pre className="max-h-28 overflow-auto scrollbar-thin rounded-md bg-muted/60 p-2 font-mono text-[10px] text-muted-foreground">
          {payloads.length > 0 ? JSON.stringify(payloads, null, 2) : '[]'}
        </pre>
      </div>
    </div>
  )
}
