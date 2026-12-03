import { normalizePngtuberSpeakingAnimation } from '@vtsuru/shared'
import {
  ColorPicker,
  FormField,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Slider,
  Switch,
  TabsContent,
} from '@vtsuru/ui'

import { boolVal, numVal, strVal, type WidgetPanelProps } from '../panel-utils'
import { SPEAKING_ANIMS, IDLE_ANIMS } from './animation-options'

export function PngtuberMotionSettings({
  state,
  patchState,
}: Pick<WidgetPanelProps, 'state' | 'patchState'>) {
  return (
    <TabsContent
      value="motion"
      className="space-y-4 pt-3"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="说话主动画">
          <Select
            value={normalizePngtuberSpeakingAnimation(strVal(state, 'speakingAnimation', 'bounce'))}
            onValueChange={(v) => {
              if (v) patchState({ speakingAnimation: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SPEAKING_ANIMS.map((a) => (
                <SelectItem
                  key={a.value}
                  value={a.value}
                >
                  {a.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="待机循环动画">
          <Select
            value={strVal(state, 'idleAnimation', 'breathe')}
            onValueChange={(v) => {
              if (v) patchState({ idleAnimation: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {IDLE_ANIMS.map((a) => (
                <SelectItem
                  key={a.value}
                  value={a.value}
                >
                  {a.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="动作幅度">
          <Select
            value={strVal(state, 'intensity', 'normal')}
            onValueChange={(v) => {
              if (v) patchState({ intensity: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="subtle">轻柔 (Subtle)</SelectItem>
              <SelectItem value="normal">标准 (Normal)</SelectItem>
              <SelectItem value="lively">元气强烈 (Lively)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="说话动作循环方式">
          <Select
            value={strVal(state, 'motionMode', 'loop')}
            onValueChange={(v) => {
              if (v) patchState({ motionMode: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="loop">说话期间持续循环</SelectItem>
              <SelectItem value="once">每次开口弹跳一次</SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField label={`整体缩放 (${numVal(state, 'scale', 1).toFixed(2)}x)`}>
          <div className="pt-2">
            <Slider
              min={0.4}
              max={2}
              step={0.05}
              value={[numVal(state, 'scale', 1)]}
              onValueChange={(vals) => {
                const v = Array.isArray(vals) ? vals[0] : vals
                if (typeof v === 'number') patchState({ scale: v })
              }}
            />
          </div>
        </FormField>
        <FormField label="说话高光外发光颜色">
          <ColorPicker
            value={strVal(state, 'glowColor', '#38bdf8')}
            onChange={(v) => patchState({ glowColor: v })}
          />
        </FormField>
        <FormField label="切图过渡 (ms)">
          <NumberField
            value={numVal(state, 'transitionMs', 0)}
            min={0}
            max={1000}
            step={10}
            onValueChange={(value) => patchState({ transitionMs: value ?? 0 })}
          />
        </FormField>
        <FormField label="画布参考宽度 (px)">
          <NumberField
            value={numVal(state, 'canvasWidth', 400)}
            min={160}
            max={1920}
            step={20}
            onValueChange={(v) => patchState({ canvasWidth: v ?? 400 })}
          />
        </FormField>
        <FormField label="画布参考高度 (px)">
          <NumberField
            value={numVal(state, 'canvasHeight', 500)}
            min={160}
            max={1920}
            step={20}
            onValueChange={(v) => patchState({ canvasHeight: v ?? 500 })}
          />
        </FormField>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-border/60">
        <FormField label="眨眼最短间隔 (ms)">
          <NumberField
            value={numVal(state, 'blinkMin', 3000)}
            min={500}
            max={15000}
            step={200}
            onValueChange={(v) => patchState({ blinkMin: v ?? 3000 })}
          />
        </FormField>
        <FormField label="眨眼最长间隔 (ms)">
          <NumberField
            value={numVal(state, 'blinkMax', 6000)}
            min={800}
            max={20000}
            step={200}
            onValueChange={(v) => patchState({ blinkMax: v ?? 6000 })}
          />
        </FormField>
        <FormField label="闭眼持续时间 (ms)">
          <NumberField
            value={numVal(state, 'blinkDuration', 130)}
            min={60}
            max={500}
            step={10}
            onValueChange={(v) => patchState({ blinkDuration: v ?? 130 })}
          />
        </FormField>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 pt-2 border-t border-border/60">
        <SettingRow
          title="启用自动眨眼"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'blinkEnabled', true)}
            onCheckedChange={(v) => patchState({ blinkEnabled: v })}
          />
        </SettingRow>
        <SettingRow
          title="水平镜像翻转立绘"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'flipH', false)}
            onCheckedChange={(v) => patchState({ flipH: v })}
          />
        </SettingRow>
        <SettingRow
          title="说话时开启边缘发光"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showGlow', true)}
            onCheckedChange={(v) => patchState({ showGlow: v })}
          />
        </SettingRow>
        <SettingRow
          title="未说话时微弱压暗立绘"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'idleDim', false)}
            onCheckedChange={(v) => patchState({ idleDim: v })}
          />
        </SettingRow>
        <SettingRow
          title="启用立绘底部投影"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'shadow', true)}
            onCheckedChange={(v) => patchState({ shadow: v })}
          />
        </SettingRow>
        <SettingRow
          title="像素风最近邻抗锯齿关闭"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'pixelated', false)}
            onCheckedChange={(v) => patchState({ pixelated: v })}
          />
        </SettingRow>
      </div>
    </TabsContent>
  )
}
