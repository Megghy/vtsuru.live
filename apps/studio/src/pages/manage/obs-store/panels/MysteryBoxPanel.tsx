import { boolVal, numVal, strVal, type WidgetPanelProps } from '@vtsuru/obs-controls/panel-utils'
import { applyMysteryBoxPull, readMysteryBoxStats } from '@vtsuru/shared'
import {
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
import { Package, RotateCcw } from 'lucide-react'
import { useState } from 'react'

import { OBS_WIDGET_THEME_OPTIONS } from '../types'

export function MysteryBoxPanel({ state, patchState, sendAction }: WidgetPanelProps) {
  const fallbackBoxPrice = numVal(state, 'fallbackBoxPrice', 15)

  const [manual, setManual] = useState({
    uname: '热心观众',
    boxName: '心动盲盒',
    giftName: '告白气球',
    num: 1,
    unitCost: 15,
    value: 52,
  })
  function recordPull(input: typeof manual) {
    const { patch, pull } = applyMysteryBoxPull(readMysteryBoxStats(state), {
      ...input,
      userKey: input.uname.trim(),
      cost: input.unitCost * input.num,
    })
    patchState(patch)
    sendAction({ type: 'PULL_FLASH', pull })
  }

  const simulateBox = (giftName: string, value: number) =>
    recordPull({
      uname: '演示欧皇',
      boxName: '心动盲盒',
      giftName,
      num: 1,
      unitCost: fallbackBoxPrice,
      value,
    })

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="标题">
          <Input
            value={strVal(state, 'title', '盲盒盈亏统计')}
            onChange={(e) => patchState({ title: e.target.value })}
          />
        </FormField>
        <FormField label="展示模式">
          <Select
            value={strVal(state, 'viewMode', 'full')}
            onValueChange={(v) => {
              if (v) patchState({ viewMode: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="full">完整榜单与掉落统计 (Full)</SelectItem>
              <SelectItem value="compact">精简盈亏角标 (Compact)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="盲盒单价兜底 (元)">
          <NumberField
            value={fallbackBoxPrice}
            min={0.1}
            step={1}
            onValueChange={(v) => patchState({ fallbackBoxPrice: v ?? 15 })}
          />
        </FormField>
        <FormField label="视觉主题">
          <Select
            value={strVal(state, 'theme', 'card')}
            onValueChange={(v) => {
              if (v) patchState({ theme: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {OBS_WIDGET_THEME_OPTIONS.map((opt) => (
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
      </div>

      <FormField
        label="盲盒关键词（逗号分隔）"
        description="留空时记录所有带盲盒名称的礼物。"
      >
        <Input
          value={strVal(state, 'boxKeywords', '')}
          onChange={(e) => patchState({ boxKeywords: e.target.value })}
        />
      </FormField>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="强调色">
          <ColorPicker
            value={strVal(state, 'accentColor', '#f59e0b')}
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

      <div className="space-y-1 pt-2 border-t border-border/60">
        <SettingRow
          title="显示开盒欧皇排行"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showRankings', true)}
            onCheckedChange={(v) => patchState({ showRankings: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示掉落礼物分布"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showGiftStats', true)}
            onCheckedChange={(v) => patchState({ showGiftStats: v })}
          />
        </SettingRow>
      </div>

      <section className="space-y-3 border-t border-border pt-3">
        <h3 className="text-sm font-medium">手动记一笔</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(
            [
              { key: 'uname', label: '观众' },
              { key: 'boxName', label: '盲盒名称' },
              { key: 'giftName', label: '掉落礼物' },
            ] as const
          ).map(({ key, label }) => (
            <FormField
              key={key}
              label={label}
              htmlFor={`mystery-${key}`}
            >
              <Input
                id={`mystery-${key}`}
                value={manual[key]}
                onChange={(event) => setManual({ ...manual, [key]: event.target.value })}
              />
            </FormField>
          ))}
          {(
            [
              { key: 'num', label: '数量', min: 1, step: 1 },
              { key: 'unitCost', label: '单盒成本（元）', min: 0, step: 0.01 },
              { key: 'value', label: '礼物总值（元）', min: 0, step: 0.01 },
            ] as const
          ).map(({ key, label, min, step }) => (
            <FormField
              key={key}
              label={label}
              htmlFor={`mystery-${key}`}
            >
              <NumberField
                id={`mystery-${key}`}
                min={min}
                step={step}
                value={manual[key]}
                onValueChange={(value) => {
                  if (value !== null) setManual({ ...manual, [key]: value })
                }}
              />
            </FormField>
          ))}
        </div>
        <Button onClick={() => recordPull(manual)}>记录开盒</Button>
      </section>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => simulateBox('星愿礼盒 · 高能掉落', 52)}
          >
            <Package className="w-4 h-4 mr-1" />
            模拟开出大件 (+￥52)
          </Button>
          <Button
            variant="outline"
            onClick={() => simulateBox('心动盲盒 · 保底道具', 5)}
          >
            模拟开出保底 (+￥5)
          </Button>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            patchState({
              totalOpens: 0,
              totalCost: 0,
              totalValue: 0,
              giftStats: [],
              userStats: [],
              lastPull: null,
            })
            sendAction({ type: 'RESET' })
          }}
        >
          <RotateCcw className="w-4 h-4 mr-1" />
          清零统计
        </Button>
      </div>
    </div>
  )
}
