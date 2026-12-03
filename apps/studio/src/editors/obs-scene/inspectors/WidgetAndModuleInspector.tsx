import {
  OBS_MODULE_LIST,
  type ObsModuleId,
  type ObsModuleLayer,
  type ObsSceneLayer,
  type VtsuruWidgetLayer,
  type WidgetConfigMode,
} from '@vtsuru/scene-core/obs-scene'
import {
  Badge,
  Button,
  ColorPicker,
  FormField,
  GoogleFontPicker,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SettingRow,
  Slider,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import { ExternalLink, Maximize2, Settings2 } from 'lucide-react'
import { useState } from 'react'

import { GAMEPAD_BODY_OPTIONS } from '../../../pages/manage/obs-store/types'
import { isBridgeWidget, WIDGET_COMPONENT_OPTIONS } from '../layerFactories'
import { SceneDanmujiConfig } from '../SceneDanmujiConfig'
import { SceneQuestionDisplayConfig } from '../SceneQuestionDisplayConfig'

interface WidgetInspectorProps {
  layer: VtsuruWidgetLayer
  onUpdateLayer: (layerId: string, updater: (layer: ObsSceneLayer) => void, label?: string) => void
  onSetWidgetConfigMode: (
    layerId: string,
    mode: WidgetConfigMode,
    sharedChannel?: string,
  ) => Promise<void>
  onOpenWidgetConfig: (layerId: string) => void
}

export function VtsuruWidgetInspector({
  layer,
  onUpdateLayer,
  onSetWidgetConfigMode,
  onOpenWidgetConfig,
}: WidgetInspectorProps) {
  const [switchingMode, setSwitchingMode] = useState(false)
  const componentId = layer.widget.componentId
  const bridgeSupported = isBridgeWidget(componentId)
  const gpParams = layer.widget.gamepadParams
  const gpType = gpParams?.type ?? 'xbox'
  const gpBodies = GAMEPAD_BODY_OPTIONS.filter((b) => b.type === gpType)
  const activeBodyId = gpBodies.some((b) => b.id === gpParams?.bodyId)
    ? gpParams!.bodyId
    : (gpBodies[0]?.id ?? '')

  const handleModeChange = async (mode: WidgetConfigMode) => {
    if (mode === layer.widget.configMode) return
    setSwitchingMode(true)
    try {
      await onSetWidgetConfigMode(layer.id, mode, layer.widget.channelId)
    } finally {
      setSwitchingMode(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex-between gap-2">
        <span className="text-xs font-semibold text-foreground">互动小组件</span>
        <Badge variant="outline">{componentId}</Badge>
      </div>

      <FormField label="小组件类型">
        <Select
          value={componentId}
          onValueChange={(val) => {
            if (!val) return
            onUpdateLayer(layer.id, (d) => {
              if (d.type !== 'vtsuru-widget') return
              d.widget.componentId = val
              if (val === 'gamepad' && !d.widget.gamepadParams) {
                d.widget.gamepadParams = {
                  type: 'xbox',
                  bodyId: 'xsx-black',
                  pressedColor: '#23ade5',
                  stickSensitivity: 15,
                }
              }
            })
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

      <FormField label="缩放适配方式">
        <ToggleGroup
          value={[layer.widget.scaleMode]}
          onValueChange={(vals) => {
            const v = vals[0]
            if (v === 'fit' || v === 'native') {
              onUpdateLayer(layer.id, (d) => {
                if (d.type === 'vtsuru-widget') d.widget.scaleMode = v
              })
            }
          }}
          className="w-full grid grid-cols-2"
        >
          <ToggleGroupItem value="fit">等比自适应</ToggleGroupItem>
          <ToggleGroupItem value="native">原始像素</ToggleGroupItem>
        </ToggleGroup>
      </FormField>

      {bridgeSupported ? (
        <>
          <FormField
            label="配置存储模式"
            description="复用通道与组件库共享；独立保存则隔离到当前场景图层"
          >
            <ToggleGroup
              value={[layer.widget.configMode]}
              disabled={switchingMode}
              onValueChange={(vals) => {
                const v = vals[0]
                if (v === 'shared' || v === 'isolated') {
                  void handleModeChange(v)
                }
              }}
              className="w-full grid grid-cols-2"
            >
              <ToggleGroupItem value="shared">复用通道</ToggleGroupItem>
              <ToggleGroupItem value="isolated">独立保存</ToggleGroupItem>
            </ToggleGroup>
          </FormField>

          {layer.widget.configMode === 'shared' ? (
            <FormField label="复用通道标识 (Channel)">
              <Input
                value={layer.widget.channelId}
                placeholder="default"
                onChange={(e) => {
                  const val = e.target.value
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'vtsuru-widget') d.widget.channelId = val
                  })
                }}
              />
            </FormField>
          ) : (
            <FormField label="独立隔离通道">
              <Input
                readOnly
                value={layer.widget.channelId}
                className="font-mono text-xs text-muted-foreground"
              />
            </FormField>
          )}

          <Button
            variant="secondary"
            className="w-full"
            onClick={() => onOpenWidgetConfig(layer.id)}
          >
            <Settings2 className="size-3.5" />
            <span>配置组件外观/规则</span>
          </Button>
        </>
      ) : null}

      {componentId === 'gamepad' && gpParams ? (
        <div className="space-y-3 pt-1">
          <Separator />
          <FormField label="手柄类型">
            <Select
              value={gpParams.type}
              onValueChange={(val) => {
                if (!val) return
                const nextType = val === 'ps' || val === 'nintendo' ? val : 'xbox'
                const firstBody = GAMEPAD_BODY_OPTIONS.find((b) => b.type === nextType)?.id ?? ''
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'vtsuru-widget' && d.widget.gamepadParams) {
                    d.widget.gamepadParams.type = nextType
                    d.widget.gamepadParams.bodyId = firstBody
                    d.widget.gamepadParams.viewBox = ''
                  }
                })
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="xbox">Xbox Series / One</SelectItem>
                <SelectItem value="ps">PlayStation (PS5/PS4)</SelectItem>
                <SelectItem value="nintendo">Nintendo Switch Pro</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          {gpBodies.length > 0 ? (
            <FormField label="手柄外观">
              <Select
                value={activeBodyId}
                onValueChange={(val) => {
                  if (!val) return
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'vtsuru-widget' && d.widget.gamepadParams) {
                      d.widget.gamepadParams.bodyId = val
                      d.widget.gamepadParams.viewBox = ''
                    }
                  })
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {gpBodies.map((b) => (
                    <SelectItem
                      key={b.id}
                      value={b.id}
                    >
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          ) : null}
          <FormField label="按键高亮色">
            <ColorPicker
              value={gpParams.pressedColor}
              onChange={(c) =>
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'vtsuru-widget' && d.widget.gamepadParams) {
                    d.widget.gamepadParams.pressedColor = c
                  }
                })
              }
            />
          </FormField>
          <FormField
            label="摇杆推杆幅度"
            extra={String(gpParams.stickSensitivity)}
          >
            <Slider
              min={5}
              max={50}
              step={1}
              value={[gpParams.stickSensitivity]}
              onValueChange={(v) => {
                const num = Array.isArray(v) ? (v[0] ?? 15) : v
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'vtsuru-widget' && d.widget.gamepadParams) {
                    d.widget.gamepadParams.stickSensitivity = num
                  }
                })
              }}
            />
          </FormField>
        </div>
      ) : null}
    </div>
  )
}

interface ObsModuleInspectorProps {
  layer: ObsModuleLayer
  onUpdateLayer: (layerId: string, updater: (layer: ObsSceneLayer) => void, label?: string) => void
}

const LOTTERY_RECOMMENDED_SIZES: Record<string, { width: number; height: number; label: string }> =
  {
    card: { width: 260, height: 420, label: '260×420' },
    banner: { width: 680, height: 54, label: '680×54' },
    compact: { width: 220, height: 64, label: '220×64' },
    grid: { width: 380, height: 280, label: '380×280' },
  }

export function ObsModuleInspector({ layer, onUpdateLayer }: ObsModuleInspectorProps) {
  const mod = layer.module
  const moduleMeta = OBS_MODULE_LIST.find((m) => m.id === mod.moduleId)
  const isScrollList =
    mod.moduleId === 'music-request' ||
    mod.moduleId === 'live-request' ||
    mod.moduleId === 'live-request-today' ||
    mod.moduleId === 'queue'
  const lotteryRec =
    LOTTERY_RECOMMENDED_SIZES[mod.lotteryMode || 'card'] ?? LOTTERY_RECOMMENDED_SIZES.card!

  return (
    <div className="space-y-3">
      <div className="flex-between gap-2">
        <span className="text-xs font-semibold text-foreground">VTsuru 直播模块</span>
        <Badge variant="outline">{moduleMeta?.name ?? mod.moduleId}</Badge>
      </div>

      <FormField label="直播模块">
        <Select
          value={mod.moduleId}
          onValueChange={(val) => {
            if (val) {
              onUpdateLayer(layer.id, (d) => {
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

      {mod.moduleId === 'question-display' && (
        <SceneQuestionDisplayConfig
          layer={layer}
          onSaveRadius={(radius) => {
            if (radius === layer.borderRadius) return
            onUpdateLayer(
              layer.id,
              (next) => {
                next.borderRadius = radius
              },
              '同步提问箱投屏圆角',
            )
          }}
        />
      )}

      {mod.moduleId === 'danmuji' ? (
        <>
          <SceneDanmujiConfig
            key={layer.id}
            layer={layer}
            onSaveLayer={(patch) =>
              onUpdateLayer(
                layer.id,
                (target) => {
                  if (target.type === 'obs-module' && target.module.moduleId === 'danmuji') {
                    Object.assign(target.module, patch)
                  }
                },
                '更新弹幕机样式',
              )
            }
          />
          <FormField label="预设样式">
            <Select
              value={mod.danmujiPreset ?? 'classic'}
              onValueChange={(val) => {
                if (val === 'classic' || val === 'bubble' || val === 'minimal') {
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'obs-module') d.module.danmujiPreset = val
                  })
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="classic">经典样式 (Classic)</SelectItem>
                <SelectItem value="bubble">气泡卡片 (Bubble)</SelectItem>
                <SelectItem value="minimal">极简无头像 (Minimal)</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="弹幕字号 (px)">
            <NumberField
              min={10}
              max={72}
              value={mod.danmujiFontSize ?? 18}
              onValueChange={(v) => {
                if (typeof v === 'number') {
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'obs-module') d.module.danmujiFontSize = v
                  })
                }
              }}
            />
          </FormField>
          <FormField
            label="弹幕不透明度"
            extra={`${Math.round((mod.danmujiOpacity ?? 1) * 100)}%`}
          >
            <Slider
              min={0.1}
              max={1}
              step={0.05}
              value={[mod.danmujiOpacity ?? 1]}
              onValueChange={(v) => {
                const num = Array.isArray(v) ? (v[0] ?? 1) : v
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'obs-module') d.module.danmujiOpacity = num
                })
              }}
            />
          </FormField>
          <SettingRow
            variant="compact"
            title="最新弹幕置底"
          >
            <Switch
              size="sm"
              checked={mod.danmujiReverse !== false}
              onCheckedChange={(checked) =>
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'obs-module') d.module.danmujiReverse = checked
                })
              }
            />
          </SettingRow>
          <SettingRow
            variant="compact"
            title="顶部固定 SC 条"
          >
            <Switch
              size="sm"
              checked={Boolean(mod.danmujiPinned)}
              onCheckedChange={(checked) =>
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'obs-module') d.module.danmujiPinned = checked
                })
              }
            />
          </SettingRow>
        </>
      ) : null}

      {isScrollList ? (
        <>
          <FormField label="外观风格">
            <Select
              value={mod.style ?? 'glass'}
              onValueChange={(val) => {
                if (val) {
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'obs-module') d.module.style = val
                  })
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="classic">经典 (Classic)</SelectItem>
                <SelectItem value="glass">磨砂玻璃 (Glass)</SelectItem>
                <SelectItem value="fresh">清新 (Fresh)</SelectItem>
                <SelectItem value="minimal">极简 (Minimal)</SelectItem>
                <SelectItem value="transparent">全透明 (Transparent)</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="最大显示条数">
              <NumberField
                min={1}
                max={100}
                value={mod.maxDisplay ?? 20}
                onValueChange={(v) => {
                  if (typeof v === 'number') {
                    onUpdateLayer(layer.id, (d) => {
                      if (d.type === 'obs-module') d.module.maxDisplay = v
                    })
                  }
                }}
              />
            </FormField>
            <FormField label="滚动倍率">
              <NumberField
                min={0.2}
                max={5}
                step={0.2}
                value={mod.speedMultiplier ?? 1}
                onValueChange={(v) => {
                  if (typeof v === 'number') {
                    onUpdateLayer(layer.id, (d) => {
                      if (d.type === 'obs-module') d.module.speedMultiplier = v
                    })
                  }
                }}
              />
            </FormField>
          </div>
        </>
      ) : null}

      {mod.moduleId === 'live-lottery' ? (
        <>
          <FormField label="展示布局">
            <Select
              value={mod.lotteryMode ?? 'card'}
              onValueChange={(val) => {
                if (val === 'card' || val === 'banner' || val === 'compact' || val === 'grid') {
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'obs-module') d.module.lotteryMode = val
                  })
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="card">标准卡片 (侧边栏)</SelectItem>
                <SelectItem value="banner">横向长条 (顶底栏)</SelectItem>
                <SelectItem value="compact">悬浮胶囊 (小挂件)</SelectItem>
                <SelectItem value="grid">舞台网格 (多列墙)</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="配色风格">
            <Select
              value={mod.style ?? 'slate'}
              onValueChange={(val) => {
                if (val) {
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'obs-module') d.module.style = val
                  })
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="slate">现代深邃 (Slate)</SelectItem>
                <SelectItem value="transparent">纯粹悬浮 (透明底)</SelectItem>
                <SelectItem value="champagne">温润香槟 (Champagne)</SelectItem>
                <SelectItem value="classic">经典暗色 (Classic)</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <Button
            variant="secondary"
            size="xs"
            className="w-full"
            onClick={() => {
              onUpdateLayer(layer.id, (d) => {
                d.width = lotteryRec.width
                d.height = lotteryRec.height
              })
              toast.success(`已调整为推荐尺寸 ${lotteryRec.label}`)
            }}
          >
            <Maximize2 className="size-3.5" />
            <span>适配推荐尺寸 ({lotteryRec.label})</span>
          </Button>
        </>
      ) : null}

      {mod.moduleId === 'danmaku-vote' ? (
        <>
          <FormField label="卡片主题风格">
            <Select
              value={mod.style ?? 'glass'}
              onValueChange={(val) => {
                if (val) {
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'obs-module') d.module.style = val
                  })
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="glass">毛玻璃 (Glass)</SelectItem>
                <SelectItem value="duel">红蓝对决 (Duel)</SelectItem>
                <SelectItem value="minimal">极简深色 (Minimal)</SelectItem>
                <SelectItem value="light">浅色通透 (Light)</SelectItem>
                <SelectItem value="transparent">透明无底 (Transparent)</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          {(mod.style ?? 'glass') === 'duel' ? (
            <FormField label="对决布局形态">
              <ToggleGroup
                value={[mod.voteLayout ?? 'auto']}
                onValueChange={(vals) => {
                  const v = vals[0]
                  if (v === 'auto' || v === 'card' || v === 'banner') {
                    onUpdateLayer(layer.id, (d) => {
                      if (d.type === 'obs-module') d.module.voteLayout = v
                    })
                  }
                }}
                className="w-full grid grid-cols-3"
              >
                <ToggleGroupItem value="auto">自动</ToggleGroupItem>
                <ToggleGroupItem value="card">卡片</ToggleGroupItem>
                <ToggleGroupItem value="banner">横幅</ToggleGroupItem>
              </ToggleGroup>
            </FormField>
          ) : null}
          <FormField label="最多显示选项数">
            <NumberField
              min={2}
              max={20}
              value={mod.maxDisplay ?? 6}
              onValueChange={(v) => {
                if (typeof v === 'number') {
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'obs-module') d.module.maxDisplay = v
                  })
                }
              }}
            />
          </FormField>
          <FormField label="图层字体（可选）">
            <GoogleFontPicker
              value={mod.voteFontFamily ?? ''}
              placeholder="沿用全局字体"
              onChange={(font) =>
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'obs-module') d.module.voteFontFamily = font
                })
              }
            />
          </FormField>
          <SettingRow
            variant="compact"
            title="本图层显示实时票数"
          >
            <Switch
              size="sm"
              checked={mod.voteShowResults !== false}
              onCheckedChange={(checked) =>
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'obs-module') d.module.voteShowResults = checked
                })
              }
            />
          </SettingRow>
        </>
      ) : null}

      {moduleMeta?.managePath ? (
        <Button
          variant="outline"
          size="xs"
          className="w-full"
          onClick={() => window.open(moduleMeta.managePath, '_blank', 'noopener,noreferrer')}
        >
          <ExternalLink className="size-3.5" />
          <span>前往业务管理页</span>
        </Button>
      ) : null}
    </div>
  )
}
