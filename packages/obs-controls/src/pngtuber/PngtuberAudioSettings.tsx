import {
  Button,
  CopyButton,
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
import { ExternalLink } from 'lucide-react'

import { boolVal, numVal, strVal, type WidgetPanelProps } from '../panel-utils'

export function PngtuberAudioSettings({
  state,
  patchState,
  debugObsUrl,
}: Pick<WidgetPanelProps, 'state' | 'patchState'> & { debugObsUrl: string }) {
  return (
    <TabsContent
      value="vad"
      className="space-y-4 pt-3"
    >
      <FormField label="语音输入来源">
        <Select
          value={strVal(state, 'inputMode', 'microphone')}
          onValueChange={(value) => {
            if (value) patchState({ inputMode: value })
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="microphone">浏览器源麦克风</SelectItem>
            <SelectItem value="controller">网页控制台</SelectItem>
            <SelectItem value="client">桌面客户端</SelectItem>
            <SelectItem value="obs">OBS 推送</SelectItem>
          </SelectContent>
        </Select>
      </FormField>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label={`张嘴开启阈值 (${numVal(state, 'threshold', 15)}%)`}>
          <div className="pt-2">
            <Slider
              min={1}
              max={90}
              step={1}
              value={[numVal(state, 'threshold', 15)]}
              onValueChange={(vals) => {
                const v = Array.isArray(vals) ? vals[0] : vals
                if (typeof v === 'number') patchState({ threshold: v })
              }}
            />
          </div>
        </FormField>
        <FormField label={`闭嘴迟滞阈值 (${numVal(state, 'closeThreshold', 10)}%)`}>
          <div className="pt-2">
            <Slider
              min={0}
              max={85}
              step={1}
              value={[numVal(state, 'closeThreshold', 10)]}
              onValueChange={(vals) => {
                const v = Array.isArray(vals) ? vals[0] : vals
                if (typeof v === 'number') patchState({ closeThreshold: v })
              }}
            />
          </div>
        </FormField>
        <FormField label={`高音喊叫阈值 (${numVal(state, 'shoutThreshold', 75)}%)`}>
          <div className="pt-2">
            <Slider
              min={20}
              max={100}
              step={1}
              value={[numVal(state, 'shoutThreshold', 75)]}
              onValueChange={(vals) => {
                const v = Array.isArray(vals) ? vals[0] : vals
                if (typeof v === 'number') patchState({ shoutThreshold: v })
              }}
            />
          </div>
        </FormField>
        <FormField label={`麦克风增益 (${numVal(state, 'gain', 1).toFixed(1)}x)`}>
          <div className="pt-2">
            <Slider
              min={0.2}
              max={4}
              step={0.1}
              value={[numVal(state, 'gain', 1)]}
              onValueChange={(vals) => {
                const v = Array.isArray(vals) ? vals[0] : vals
                if (typeof v === 'number') patchState({ gain: v })
              }}
            />
          </div>
        </FormField>
        <FormField label="响应防抖延时 (Attack ms)">
          <NumberField
            value={numVal(state, 'attackDelay', 40)}
            min={0}
            max={300}
            step={10}
            onValueChange={(v) => patchState({ attackDelay: v ?? 40 })}
          />
        </FormField>
        <FormField label="闭嘴保持延时 (Release ms)">
          <NumberField
            value={numVal(state, 'releaseDelay', 220)}
            min={0}
            max={1500}
            step={20}
            onValueChange={(v) => patchState({ releaseDelay: v ?? 220 })}
          />
        </FormField>
      </div>

      <SettingRow
        title="开启浏览器底层降噪 (Noise Suppression)"
        variant="compact"
      >
        <Switch
          checked={boolVal(state, 'noiseSuppression', false)}
          onCheckedChange={(v) => patchState({ noiseSuppression: v })}
        />
      </SettingRow>

      <div className="rounded-lg border border-border/70 p-3 flex flex-wrap items-center justify-between gap-2 bg-muted/20">
        <div className="text-xs text-muted-foreground">
          调试模式浏览器源链接（画面内显示音量槽与迟滞触发状态）
        </div>
        <div className="flex items-center gap-2">
          <CopyButton
            text={debugObsUrl}
            label="复制 Debug URL"
          />
          <Button
            variant="outline"
            onClick={() => window.open(debugObsUrl, '_blank', 'noopener,noreferrer')}
          >
            <ExternalLink className="w-4 h-4 mr-1" />
            打开调试视图
          </Button>
        </div>
      </div>
    </TabsContent>
  )
}
