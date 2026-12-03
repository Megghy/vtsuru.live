import {
  boolVal,
  numVal,
  recVal,
  strVal,
  type WidgetPanelProps,
} from '@vtsuru/obs-controls/panel-utils'
import { normalizeStoredGamepadViewBox, resolveGamepadBody } from '@vtsuru/scene-core/obs-scene'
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
  SettingRow,
  Slider,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import {
  Copy,
  Download,
  Gamepad2,
  Heart,
  Keyboard,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react'
import { type ChangeEvent, useEffect, useRef, useState } from 'react'

import {
  GAMEPAD_BODY_OPTIONS,
  TYPING_CAT_COATS,
  TYPING_CAT_DESK_THEMES,
  TYPING_CAT_SHAPE_SPECS,
} from '../types'

export function GamepadPanel({ state, patchState, sendAction }: WidgetPanelProps) {
  const controllerType = strVal(state, 'type', 'xbox') as 'xbox' | 'ps' | 'nintendo'
  const bodyId = strVal(state, 'bodyId', 'xsx-black')
  const selectedBody = resolveGamepadBody(controllerType, bodyId)
  const viewBox = normalizeStoredGamepadViewBox(selectedBody, strVal(state, 'viewBox', ''))
  const [connectedName, setConnectedName] = useState<string>('')

  const skinsForType = GAMEPAD_BODY_OPTIONS.filter((s) => s.type === controllerType)

  useEffect(() => {
    const checkGamepads = () => {
      if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return
      const pads = navigator.getGamepads()
      const active = Array.from(pads).find((p) => p && p.connected)
      setConnectedName(active ? active.id : '')
    }
    const timer = window.setInterval(checkGamepads, 1000)
    window.addEventListener('gamepadconnected', checkGamepads)
    window.addEventListener('gamepaddisconnected', checkGamepads)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('gamepadconnected', checkGamepads)
      window.removeEventListener('gamepaddisconnected', checkGamepads)
    }
  }, [])

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border/70 p-3 bg-muted/20 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <Gamepad2 className="w-4 h-4 text-primary" />
          <span className="font-medium">
            {connectedName
              ? `已检测到手柄：${connectedName}`
              : '未检测到物理手柄（请按下任意按键激活）'}
          </span>
        </div>
        <Button
          variant="outline"
          onClick={() => sendAction({ type: 'SIMULATE_PRESS' })}
        >
          模拟按键高光测试
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="手柄系列">
          <Select
            value={controllerType}
            onValueChange={(v) => {
              if (!v) return
              const nextType = v as 'xbox' | 'ps' | 'nintendo'
              const firstSkin = GAMEPAD_BODY_OPTIONS.find((s) => s.type === nextType)
              patchState({
                type: nextType,
                bodyId: firstSkin?.id ?? bodyId,
                viewBox: firstSkin?.defaultViewBox ?? '0 0 320 200',
              })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="xbox">Xbox 系列 (XSX / Xbox One)</SelectItem>
              <SelectItem value="ps">PlayStation 系列 (PS5 / PS4)</SelectItem>
              <SelectItem value="nintendo">Nintendo Switch Pro</SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField label={`皮肤款式 (${GAMEPAD_BODY_OPTIONS.length} 款可选)`}>
          <Select
            value={bodyId}
            onValueChange={(v) => {
              if (!v) return
              const skin = GAMEPAD_BODY_OPTIONS.find((s) => s.id === v)
              patchState({
                bodyId: v,
                type: skin?.type ?? controllerType,
                viewBox: skin?.defaultViewBox ?? strVal(state, 'viewBox', '0 0 320 200'),
              })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {skinsForType.map((skin) => (
                <SelectItem
                  key={skin.id}
                  value={skin.id}
                >
                  {skin.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="按键按下高光颜色">
          <ColorPicker
            value={strVal(state, 'pressedColor', '#38bdf8')}
            onChange={(v) => patchState({ pressedColor: v })}
          />
        </FormField>
        <FormField label="SVG ViewBox">
          <Input
            value={viewBox}
            placeholder={selectedBody.defaultViewBox}
            onChange={(e) => patchState({ viewBox: e.target.value })}
          />
        </FormField>

        <FormField label={`摇杆灵敏度 (${numVal(state, 'stickSensitivity', 1).toFixed(2)}x)`}>
          <div className="pt-2">
            <Slider
              min={0.5}
              max={2.5}
              step={0.05}
              value={[numVal(state, 'stickSensitivity', 1)]}
              onValueChange={(vals) => {
                const v = Array.isArray(vals) ? vals[0] : vals
                if (typeof v === 'number') patchState({ stickSensitivity: v })
              }}
            />
          </div>
        </FormField>
        <FormField label={`摇杆死区 (${numVal(state, 'deadzone', 0.08).toFixed(2)})`}>
          <div className="pt-2">
            <Slider
              min={0}
              max={0.35}
              step={0.01}
              value={[numVal(state, 'deadzone', 0.08)]}
              onValueChange={(vals) => {
                const v = Array.isArray(vals) ? vals[0] : vals
                if (typeof v === 'number') patchState({ deadzone: v })
              }}
            />
          </div>
        </FormField>
      </div>
    </div>
  )
}

export function KeycastPanel({ state, patchState, sendAction }: WidgetPanelProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/60">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Keyboard className="w-4 h-4" />
          <span>支持外设全键监听、APM 统计与按压光效</span>
        </div>
        <Button
          variant="outline"
          onClick={() =>
            sendAction({ type: 'KEY_PRESS', payload: { code: 'Space', label: 'Space' } })
          }
        >
          模拟按键触发
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label="呈现方式">
          <Select
            value={strVal(state, 'displayMode', 'overlay')}
            onValueChange={(v) => {
              if (v) patchState({ displayMode: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="overlay">实体键盘矩阵 (Overlay)</SelectItem>
              <SelectItem value="stream">流动按键气泡 (Stream)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="键盘布局">
          <Select
            value={strVal(state, 'keyboardLayout', 'wasd')}
            onValueChange={(v) => {
              if (v) patchState({ keyboardLayout: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="wasd">FPS / WASD 精简区</SelectItem>
              <SelectItem value="moba">MOBA / QWER 技能区</SelectItem>
              <SelectItem value="compact">60% 紧凑键盘</SelectItem>
              <SelectItem value="full">全尺寸常用区</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="视觉主题">
          <Select
            value={strVal(state, 'theme', 'mechanical')}
            onValueChange={(v) => {
              if (v) patchState({ theme: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="mechanical">机械轴体 (Mechanical)</SelectItem>
              <SelectItem value="minimal">极简扁平 (Minimal)</SelectItem>
              <SelectItem value="neon">霓虹赛博 (Neon)</SelectItem>
              <SelectItem value="retro">复古键帽 (Retro)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="按压特效">
          <Select
            value={strVal(state, 'pressEffect', 'ripple')}
            onValueChange={(v) => {
              if (v) patchState({ pressEffect: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ripple">水波扩散 (Ripple)</SelectItem>
              <SelectItem value="spark">星火粒子 (Spark)</SelectItem>
              <SelectItem value="glow">霓虹辉光 (Glow)</SelectItem>
              <SelectItem value="none">无额外光效</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="色彩模式">
          <Select
            value={strVal(state, 'colorMode', 'solid')}
            onValueChange={(v) => {
              if (v) patchState({ colorMode: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="solid">单色高光 (Solid)</SelectItem>
              <SelectItem value="rainbow">彩虹流光 (Rainbow)</SelectItem>
              <SelectItem value="gradient">渐变主题 (Gradient)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="按键流方向">
          <Select
            value={strVal(state, 'direction', 'row')}
            onValueChange={(v) => {
              if (v) patchState({ direction: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="row">横向排列 (Row)</SelectItem>
              <SelectItem value="column">纵向排列 (Column)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <FormField label="最大气泡条数">
          <NumberField
            value={numVal(state, 'maxKeys', 6)}
            min={1}
            max={20}
            onValueChange={(v) => patchState({ maxKeys: v ?? 6 })}
          />
        </FormField>
        <FormField label="余晖延时 (ms)">
          <NumberField
            value={numVal(state, 'afterglowMs', 340)}
            min={0}
            max={2000}
            step={20}
            onValueChange={(v) => patchState({ afterglowMs: v ?? 340 })}
          />
        </FormField>
        <FormField label="气泡消失 (ms)">
          <NumberField
            value={numVal(state, 'fadeDelayMs', 2200)}
            min={400}
            max={10000}
            step={200}
            onValueChange={(v) => patchState({ fadeDelayMs: v ?? 2200 })}
          />
        </FormField>
        <FormField label="字号 (px)">
          <NumberField
            value={numVal(state, 'fontSize', 15)}
            min={10}
            max={36}
            onValueChange={(v) => patchState({ fontSize: v ?? 15 })}
          />
        </FormField>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label={`整体不透明度 (${numVal(state, 'opacity', 100)}%)`}>
          <div className="pt-2">
            <Slider
              min={20}
              max={100}
              step={5}
              value={[numVal(state, 'opacity', 100)]}
              onValueChange={(vals) => {
                const v = Array.isArray(vals) ? vals[0] : vals
                if (typeof v === 'number') patchState({ opacity: v })
              }}
            />
          </div>
        </FormField>
        <FormField label="强调色">
          <ColorPicker
            value={strVal(state, 'accentColor', '#38bdf8')}
            onChange={(v) => patchState({ accentColor: v })}
          />
        </FormField>
        <FormField label="字体">
          <GoogleFontPicker
            value={strVal(state, 'fontFamily', '')}
            onChange={(v) => patchState({ fontFamily: v })}
          />
        </FormField>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 pt-2 border-t border-border/60">
        <SettingRow
          title="显示鼠标同步模块"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showMouse', true)}
            onCheckedChange={(v) => patchState({ showMouse: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示实时 APM / KPM"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showApm', true)}
            onCheckedChange={(v) => patchState({ showApm: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示连招 / 组合键高亮"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showCombos', true)}
            onCheckedChange={(v) => patchState({ showCombos: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示鼠标轨迹拖尾"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'enableMouseTrail', true)}
            onCheckedChange={(v) => patchState({ enableMouseTrail: v })}
          />
        </SettingRow>
        <SettingRow
          title="启用按键热力图累计"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'enableHeatmap', false)}
            onCheckedChange={(v) => patchState({ enableHeatmap: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示每个按键累计次数"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showKeyCount', false)}
            onCheckedChange={(v) => patchState({ showKeyCount: v })}
          />
        </SettingRow>
      </div>
    </div>
  )
}

const CAT_COLOR_FIELDS: Array<{ key: string; label: string; fallback: string }> = [
  { key: 'body', label: '毛色主色', fallback: '#1f2937' },
  { key: 'spot', label: '花纹/斑块', fallback: '#111827' },
  { key: 'muzzle', label: '嘴套/胸口', fallback: '#f8fafc' },
  { key: 'paw', label: '爪垫/手脚', fallback: '#f1f5f9' },
  { key: 'earInner', label: '耳廓内侧', fallback: '#fda4af' },
  { key: 'eye', label: '瞳孔高光', fallback: '#facc15' },
  { key: 'nose', label: '鼻头颜色', fallback: '#fb7185' },
  { key: 'deskTop', label: '桌面台板', fallback: '#e2e8f0' },
  { key: 'keycap', label: '键帽主色', fallback: '#f8fafc' },
  { key: 'mouseBody', label: '鼠标机身', fallback: '#ffffff' },
]

export function TypingCatPanel({ state, patchState, sendAction }: WidgetPanelProps) {
  const accessories = recVal(state, 'accessories')
  const liveReactions = recVal(state, 'liveReactions')
  const colors = recVal(state, 'colors')
  const shape = recVal(state, 'shape')
  const importInputRef = useRef<HTMLInputElement | null>(null)
  const [tab, setTab] = useState('style')

  const handleExportJson = () => {
    const json = JSON.stringify(state, null, 2)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `typing-cat-${strVal(state, 'coat', 'tuxedo')}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('已导出打字猫配置 JSON')
  }

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(state, null, 2))
      toast.success('已复制配置 JSON 到剪贴板')
    } catch {
      toast.error('剪贴板复制失败')
    }
  }

  const handleImportJson = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const parsed: unknown = JSON.parse(text)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        toast.error('JSON 格式无效')
        return
      }
      patchState(parsed as Record<string, unknown>)
      toast.success('已导入打字猫预设配置')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导入 JSON 失败')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/60">
        <div className="flex flex-wrap gap-1.5">
          <Button
            variant="outline"
            onClick={() => sendAction({ type: 'PET' })}
          >
            <Heart className="w-4 h-4 mr-1 text-rose-500" />
            摸摸猫头
          </Button>
          <Button
            variant="outline"
            onClick={() => sendAction({ type: 'POUNCE' })}
          >
            <Sparkles className="w-4 h-4 mr-1 text-amber-500" />
            开心飞扑
          </Button>
          <Button
            variant="outline"
            onClick={() => sendAction({ type: 'BURST' })}
          >
            暴风打字演示
          </Button>
          <Button
            variant="outline"
            onClick={() => sendAction({ type: 'SLEEP' })}
          >
            <Moon className="w-4 h-4 mr-1" />
            打盹
          </Button>
          <Button
            variant="outline"
            onClick={() => sendAction({ type: 'WAKE' })}
          >
            <Sun className="mr-1 size-4" />
            唤醒
          </Button>
          {[
            { type: 'STRETCH', label: '伸懒腰' },
            { type: 'YAWN', label: '打哈欠' },
            { type: 'LICK', label: '舔爪' },
            { type: 'LOAF', label: '猫咪趴下' },
          ].map(({ type, label }) => (
            <Button
              key={type}
              variant="outline"
              onClick={() => sendAction({ type })}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            variant="outline"
            onClick={() => void handleCopyJson()}
          >
            <Copy className="w-4 h-4 mr-1" />
            复制 JSON
          </Button>
          <Button
            variant="outline"
            onClick={handleExportJson}
          >
            <Download className="w-4 h-4 mr-1" />
            导出
          </Button>
          <Button
            variant="outline"
            onClick={() => importInputRef.current?.click()}
          >
            <Upload className="w-4 h-4 mr-1" />
            导入
          </Button>
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(e) => void handleImportJson(e)}
          />
        </div>
      </div>

      <Tabs
        value={tab}
        onValueChange={setTab}
      >
        <TabsList>
          <TabsTrigger value="style">外观与配饰</TabsTrigger>
          <TabsTrigger value="colors">自定义配色</TabsTrigger>
          <TabsTrigger value="shape">骨骼塑形 ({TYPING_CAT_SHAPE_SPECS.length})</TabsTrigger>
          <TabsTrigger value="behavior">行为与直播联动</TabsTrigger>
        </TabsList>

        <TabsContent
          value="style"
          className="space-y-4 pt-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="猫咪花色">
              <Select
                value={strVal(state, 'coat', 'tuxedo')}
                onValueChange={(v) => {
                  if (v) patchState({ coat: v, colors: {} })
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TYPING_CAT_COATS.map((c) => (
                    <SelectItem
                      key={c.id}
                      value={c.id}
                    >
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="桌面主题">
              <Select
                value={strVal(state, 'deskTheme', 'classic')}
                onValueChange={(v) => {
                  if (v) patchState({ deskTheme: v })
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TYPING_CAT_DESK_THEMES.map((t) => (
                    <SelectItem
                      key={t.id}
                      value={t.id}
                    >
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label={`视角偏航角 (${numVal(state, 'cameraYaw', 0)}°)`}>
              <div className="pt-2">
                <Slider
                  min={-45}
                  max={45}
                  step={1}
                  value={[numVal(state, 'cameraYaw', 0)]}
                  onValueChange={(vals) => {
                    const v = Array.isArray(vals) ? vals[0] : vals
                    if (typeof v === 'number') patchState({ cameraYaw: v })
                  }}
                />
              </div>
            </FormField>
            <FormField label={`整体缩放 (${numVal(state, 'scale', 100)}%)`}>
              <div className="pt-2">
                <Slider
                  min={50}
                  max={160}
                  step={5}
                  value={[numVal(state, 'scale', 100)]}
                  onValueChange={(vals) => {
                    const v = Array.isArray(vals) ? vals[0] : vals
                    if (typeof v === 'number') patchState({ scale: v })
                  }}
                />
              </div>
            </FormField>
          </div>

          <div className="pt-2 border-t border-border/60 space-y-1">
            <div className="text-xs font-medium text-muted-foreground mb-1">穿戴配饰</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
              {[
                { key: 'headphones', label: '头戴式耳机' },
                { key: 'collar', label: '铃铛项圈' },
                { key: 'glasses', label: '圆框眼镜' },
                { key: 'crown', label: '小皇冠' },
              ].map((acc) => (
                <SettingRow
                  key={acc.key}
                  title={acc.label}
                  variant="compact"
                >
                  <Switch
                    checked={Boolean(accessories[acc.key])}
                    onCheckedChange={(v) =>
                      patchState({
                        accessories: { ...accessories, [acc.key]: v },
                      })
                    }
                  />
                </SettingRow>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-border/60 grid grid-cols-1 sm:grid-cols-2 gap-x-4">
            <SettingRow
              title="显示桌前机械键盘"
              variant="compact"
            >
              <Switch
                checked={boolVal(state, 'showKeyboard', true)}
                onCheckedChange={(v) => patchState({ showKeyboard: v })}
              />
            </SettingRow>
            <SettingRow
              title="显示鼠标与小猫右手联动"
              variant="compact"
            >
              <Switch
                checked={boolVal(state, 'showMouse', true)}
                onCheckedChange={(v) => patchState({ showMouse: v })}
              />
            </SettingRow>
            <SettingRow
              title="左手握持鼠标模式"
              variant="compact"
            >
              <Switch
                checked={boolVal(state, 'leftMouse', false)}
                onCheckedChange={(v) => patchState({ leftMouse: v })}
              />
            </SettingRow>
            <SettingRow
              title="水平镜像翻转画面"
              variant="compact"
            >
              <Switch
                checked={boolVal(state, 'mirror', false)}
                onCheckedChange={(v) => patchState({ mirror: v })}
              />
            </SettingRow>
            <SettingRow
              title="渲染二次元外轮廓描边"
              variant="compact"
            >
              <Switch
                checked={boolVal(state, 'showOutline', true)}
                onCheckedChange={(v) => patchState({ showOutline: v })}
              />
            </SettingRow>
            <SettingRow
              title="显示按键标签"
              variant="compact"
            >
              <Switch
                aria-label="显示按键标签"
                checked={boolVal(state, 'showKeyChips', true)}
                onCheckedChange={(v) => patchState({ showKeyChips: v })}
              />
            </SettingRow>
            <SettingRow
              title="显示每分钟按键数"
              variant="compact"
            >
              <Switch
                aria-label="显示每分钟按键数"
                checked={boolVal(state, 'showSpeedBadge', false)}
                onCheckedChange={(v) => patchState({ showSpeedBadge: v })}
              />
            </SettingRow>
          </div>
        </TabsContent>

        <TabsContent
          value="colors"
          className="space-y-4 pt-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              留空或重置即可恢复当前花色与桌面主题默认色板
            </span>
            <Button
              variant="outline"
              onClick={() => patchState({ colors: {} })}
            >
              <RotateCcw className="w-4 h-4 mr-1" />
              重置自定义色板
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {CAT_COLOR_FIELDS.map((field) => (
              <FormField
                key={field.key}
                label={field.label}
              >
                <ColorPicker
                  value={
                    typeof colors[field.key] === 'string'
                      ? (colors[field.key] as string)
                      : field.fallback
                  }
                  onChange={(v) =>
                    patchState({
                      colors: { ...colors, [field.key]: v },
                    })
                  }
                />
              </FormField>
            ))}
          </div>
        </TabsContent>

        <TabsContent
          value="shape"
          className="space-y-4 pt-3"
        >
          <div className="flex items-center justify-between">
            <Badge variant="outline">实时 3D 比例微调</Badge>
            <Button
              variant="outline"
              onClick={() => patchState({ shape: {} })}
            >
              <RotateCcw className="w-4 h-4 mr-1" />
              重置全部体型参数
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {TYPING_CAT_SHAPE_SPECS.map((spec) => {
              const val =
                typeof shape[spec.key] === 'number'
                  ? (shape[spec.key] as number)
                  : spec.defaultValue
              return (
                <FormField
                  key={spec.key}
                  label={`${spec.label} (${val.toFixed(2)})`}
                >
                  <div className="pt-2">
                    <Slider
                      min={spec.min}
                      max={spec.max}
                      step={0.01}
                      value={[val]}
                      onValueChange={(vals) => {
                        const v = Array.isArray(vals) ? vals[0] : vals
                        if (typeof v === 'number') {
                          patchState({ shape: { ...shape, [spec.key]: v } })
                        }
                      }}
                    />
                  </div>
                </FormField>
              )
            })}
          </div>
        </TabsContent>

        <TabsContent
          value="behavior"
          className="space-y-4 pt-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="无输入自动打字演练">
              <Select
                value={strVal(state, 'autoTyping', 'off')}
                onValueChange={(v) => {
                  if (v) patchState({ autoTyping: v })
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="off">仅响应真实键盘</SelectItem>
                  <SelectItem value="gentle">轻柔模拟敲击</SelectItem>
                  <SelectItem value="normal">常规演示节奏</SelectItem>
                  <SelectItem value="fast">高速狂敲演示</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="闲置活跃度">
              <Select
                value={strVal(state, 'idleActivity', 'normal')}
                onValueChange={(v) => {
                  if (v) patchState({ idleActivity: v })
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="off">关闭闲置动作</SelectItem>
                  <SelectItem value="calm">安静乖巧</SelectItem>
                  <SelectItem value="normal">正常东张西望</SelectItem>
                  <SelectItem value="lively">活泼好动</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="自动打盹超时 (分钟)">
              <NumberField
                value={numVal(state, 'sleepMinutes', 5)}
                min={0}
                max={60}
                onValueChange={(v) => patchState({ sleepMinutes: v ?? 5 })}
              />
            </FormField>
          </div>

          <div className="space-y-1 pt-2 border-t border-border/60">
            <SettingRow
              title="双手跟随按键区定位"
              variant="compact"
            >
              <Switch
                aria-label="双手跟随按键区定位"
                checked={boolVal(state, 'followKeys', true)}
                onCheckedChange={(v) => patchState({ followKeys: v })}
              />
            </SettingRow>
            <SettingRow
              title="休息时趴成猫猫面包条"
              variant="compact"
            >
              <Switch
                checked={boolVal(state, 'loafOnIdle', true)}
                onCheckedChange={(v) => patchState({ loafOnIdle: v })}
              />
            </SettingRow>
            <SettingRow
              title="允许预览画布点击抚摸互动"
              variant="compact"
            >
              <Switch
                checked={boolVal(state, 'allowPetting', true)}
                onCheckedChange={(v) => patchState({ allowPetting: v })}
              />
            </SettingRow>
            <SettingRow
              title="高速连击时开启涡轮摇尾"
              variant="compact"
            >
              <Switch
                checked={boolVal(state, 'turboTailTyping', true)}
                onCheckedChange={(v) => patchState({ turboTailTyping: v })}
              />
            </SettingRow>
            {boolVal(state, 'turboTailTyping', true) && (
              <SettingRow
                title="涡轮摇尾灵敏度"
                variant="compact"
              >
                <Select
                  value={strVal(state, 'turboSensitivity', 'normal')}
                  onValueChange={(value) => {
                    if (value) patchState({ turboSensitivity: value })
                  }}
                >
                  <SelectTrigger aria-label="涡轮摇尾灵敏度">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="easy">高</SelectItem>
                    <SelectItem value="normal">中</SelectItem>
                    <SelectItem value="hard">低</SelectItem>
                  </SelectContent>
                </Select>
              </SettingRow>
            )}
          </div>

          <div className="pt-2 border-t border-border/60 space-y-1">
            <div className="text-xs font-medium text-muted-foreground mb-1">直播间事件响应</div>
            <SettingRow
              title="开启直播事件联动动作"
              variant="compact"
            >
              <Switch
                aria-label="开启直播事件联动动作"
                checked={Boolean(liveReactions.enabled)}
                onCheckedChange={(v) =>
                  patchState({ liveReactions: { ...liveReactions, enabled: v } })
                }
              />
            </SettingRow>
            <SettingRow
              title="收到弹幕时小幅度兴奋抬头"
              variant="compact"
            >
              <Switch
                checked={liveReactions.onDanmaku !== false}
                onCheckedChange={(v) =>
                  patchState({ liveReactions: { ...liveReactions, onDanmaku: v } })
                }
              />
            </SettingRow>
            <SettingRow
              title="收到礼物时触发开心跳跃"
              variant="compact"
            >
              <Switch
                checked={liveReactions.onGift !== false}
                onCheckedChange={(v) =>
                  patchState({ liveReactions: { ...liveReactions, onGift: v } })
                }
              />
            </SettingRow>
            <SettingRow
              title="收到大航海 / SC 时全特效庆祝"
              variant="compact"
            >
              <Switch
                checked={liveReactions.onGuardOrSc !== false}
                onCheckedChange={(v) =>
                  patchState({ liveReactions: { ...liveReactions, onGuardOrSc: v } })
                }
              />
            </SettingRow>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
