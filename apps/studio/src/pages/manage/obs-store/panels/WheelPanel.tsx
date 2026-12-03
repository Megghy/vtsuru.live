import {
  arrVal,
  boolVal,
  numVal,
  strVal,
  type WidgetPanelProps,
} from '@vtsuru/obs-controls/panel-utils'
import { drawWheel, readWheelSpin, type WheelSegment, type WheelSpin } from '@vtsuru/shared'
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
  Switch,
} from '@vtsuru/ui'
import { Play, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { WHEEL_PRESETS } from '../types'

export function WheelPanel({ state, patchState, pushPatch, sendAction }: WidgetPanelProps) {
  const segments = arrVal<WheelSegment>(state, 'segments')
  const lastSpin = readWheelSpin(state.lastSpin)
  const proportionalAngles = boolVal(state, 'proportionalAngles', true)
  const [history, setHistory] = useState<WheelSpin[]>([])

  function spinWheel() {
    const startedAt = Date.now()
    if (lastSpin && startedAt < lastSpin.startedAt + lastSpin.durationMs) return
    const result = drawWheel(segments, proportionalAngles, lastSpin?.targetAngleDeg ?? 0)
    if (!result) return
    const spin = {
      ...result,
      spinId: crypto.randomUUID(),
      startedAt,
      durationMs: Math.max(1500, numVal(state, 'durationMs', 4500)),
    }
    void pushPatch({ lastSpin: spin, segments, proportionalAngles }, true)
    sendAction({ type: 'SPIN', spin })
    setHistory((previous) => [spin, ...previous].slice(0, 6))
  }

  const updateSegment = (idx: number, patch: Partial<WheelSegment>) => {
    patchState({
      segments: segments.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/60">
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(WHEEL_PRESETS).map(([key, preset]) => (
            <Button
              key={key}
              variant="outline"
              onClick={() => patchState({ title: preset.title, segments: preset.segments })}
            >
              预设：{preset.title}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="default"
            disabled={segments.length === 0}
            onClick={spinWheel}
          >
            <Play className="w-4 h-4 mr-1" />
            开始抽奖
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              void pushPatch({ lastSpin: null }, true)
              sendAction({ type: 'RESET_ROTATION' })
            }}
          >
            <RotateCcw className="w-4 h-4 mr-1" />
            重置角度
          </Button>
        </div>
      </div>

      {history.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1.5"
          aria-label="抽奖历史"
        >
          <span className="text-muted-foreground">最近结果</span>
          {history.map((spin) => (
            <Badge
              key={spin.spinId}
              variant="secondary"
            >
              {spin.winnerLabel}
            </Badge>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label="转盘标题">
          <Input
            value={strVal(state, 'title', '整活大转盘')}
            onChange={(e) => patchState({ title: e.target.value })}
          />
        </FormField>
        <FormField label="主题风格">
          <Select
            value={strVal(state, 'theme', 'classic')}
            onValueChange={(v) => {
              if (v) patchState({ theme: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="classic">经典撞色 (Classic)</SelectItem>
              <SelectItem value="neon">霓虹暗夜 (Neon)</SelectItem>
              <SelectItem value="pastel">马卡龙粉彩 (Pastel)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="指针颜色">
          <ColorPicker
            value={strVal(state, 'pointerColor', '#f43f5e')}
            onChange={(v) => patchState({ pointerColor: v })}
          />
        </FormField>
        <FormField label="旋转耗时 (ms)">
          <NumberField
            value={numVal(state, 'durationMs', 4500)}
            min={1000}
            max={15000}
            step={500}
            onValueChange={(v) => patchState({ durationMs: v ?? 4500 })}
          />
        </FormField>
        <FormField label="转盘直径 (px)">
          <NumberField
            value={numVal(state, 'sizePx', 340)}
            min={200}
            max={640}
            step={10}
            onValueChange={(v) => patchState({ sizePx: v ?? 340 })}
          />
        </FormField>
        <FormField label="字体">
          <GoogleFontPicker
            value={strVal(state, 'fontFamily', '')}
            onChange={(v) => patchState({ fontFamily: v })}
          />
        </FormField>
      </div>

      <div className="space-y-1">
        <SettingRow
          title="按权重比例切分扇区面积"
          variant="compact"
        >
          <Switch
            checked={proportionalAngles}
            onCheckedChange={(v) => patchState({ proportionalAngles: v })}
          />
        </SettingRow>
        <SettingRow
          title="抽奖结束时播放提示音"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'soundEnabled', true)}
            onCheckedChange={(v) => patchState({ soundEnabled: v })}
          />
        </SettingRow>
      </div>

      <div className="pt-2 border-t border-border/60 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">
            扇区列表 ({segments.length})
          </span>
          <Button
            variant="outline"
            onClick={() =>
              patchState({
                segments: [
                  ...segments,
                  {
                    id: `seg-${Date.now()}`,
                    label: `新选项 ${segments.length + 1}`,
                    color: '#38bdf8',
                    weight: 10,
                  },
                ],
              })
            }
          >
            <Plus className="w-4 h-4 mr-1" />
            添加扇区
          </Button>
        </div>

        <div className="space-y-2">
          {segments.map((seg, idx) => (
            <div
              key={seg.id}
              className="flex items-center gap-2"
            >
              <ColorPicker
                value={seg.color}
                onChange={(v) => updateSegment(idx, { color: v })}
              />
              <Input
                className="flex-1"
                value={seg.label}
                onChange={(e) => updateSegment(idx, { label: e.target.value })}
              />
              <div className="w-24">
                <NumberField
                  value={seg.weight}
                  min={1}
                  max={1000}
                  onValueChange={(v) => updateSegment(idx, { weight: v ?? 1 })}
                />
              </div>
              <Button
                variant="ghost"
                size="icon"
                disabled={segments.length <= 1}
                aria-label={`删除扇区 ${seg.label}`}
                onClick={() => patchState({ segments: segments.filter((_, i) => i !== idx) })}
              >
                <Trash2 className="w-4 h-4 text-destructive" />
              </Button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
