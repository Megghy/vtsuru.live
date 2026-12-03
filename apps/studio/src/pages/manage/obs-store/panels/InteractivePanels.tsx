import {
  boolVal,
  numVal,
  recVal,
  strVal,
  type WidgetPanelProps,
} from '@vtsuru/obs-controls/panel-utils'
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
  Textarea,
} from '@vtsuru/ui'
import { Flame, RotateCcw, Send, Sparkles } from 'lucide-react'
import { useState } from 'react'

import { hypeSampleParticles } from '../hypeEvents'
import { OBS_WIDGET_THEME_OPTIONS } from '../types'

const ALERT_EVENT_DEFS: Array<{
  key: 'guard' | 'sc' | 'gift' | 'point_redeem' | 'checkin' | 'follow'
  label: string
  sample: Record<string, unknown>
}> = [
  {
    key: 'guard',
    label: '大航海登船',
    sample: { user: '测试舰长', item: '舰长', count: 1, price: 198, extra: '感谢登船支持！' },
  },
  {
    key: 'sc',
    label: '醒目留言 (SC)',
    sample: {
      user: '醒目粉丝',
      item: '醒目留言',
      count: 1,
      price: 50,
      extra: '主播今天状态超好！',
    },
  },
  {
    key: 'gift',
    label: '礼物投喂',
    sample: { user: '投喂小伙伴', item: '摩天大楼', count: 1, price: 45, extra: '' },
  },
  {
    key: 'point_redeem',
    label: '积分兑换',
    sample: { user: '积分玩家', item: '指定点歌券', count: 1, price: 300, extra: '希望唱一首晴天' },
  },
  {
    key: 'checkin',
    label: '弹幕签到',
    sample: { user: '每日签到君', item: '连续签到', count: 1, price: 25, extra: '连续 7 天' },
  },
  {
    key: 'follow',
    label: '新关注提醒',
    sample: { user: '路过新粉', item: '关注直播间', count: 1, price: 0, extra: '欢迎加入！' },
  },
]

export function AlertBoxPanel({ state, patchState, sendAction }: WidgetPanelProps) {
  const rules = recVal(state, 'rules')
  const [selectedRuleKey, setSelectedRuleKey] = useState<string>('guard')

  const updateRule = (key: string, patch: Record<string, unknown>) => {
    const prevRule = recVal(rules, key)
    patchState({
      rules: {
        ...rules,
        [key]: { ...prevRule, ...patch },
      },
    })
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
        <FormField label="弹窗动画">
          <Select
            value={strVal(state, 'animation', 'pop')}
            onValueChange={(v) => {
              if (v) patchState({ animation: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pop">弹跳放大 (Pop)</SelectItem>
              <SelectItem value="slide">侧滑入场 (Slide)</SelectItem>
              <SelectItem value="scale">平滑缩放 (Scale)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="字体">
          <GoogleFontPicker
            value={strVal(state, 'fontFamily', '')}
            onChange={(v) => patchState({ fontFamily: v })}
          />
        </FormField>
        <FormField label="停留时长 (ms)">
          <NumberField
            value={numVal(state, 'durationMs', 4500)}
            min={1000}
            max={20000}
            step={500}
            onValueChange={(v) => patchState({ durationMs: v ?? 4500 })}
          />
        </FormField>
        <FormField label="礼物播报门槛 (元)">
          <NumberField
            value={numVal(state, 'minGiftYuan', 10)}
            min={0}
            step={1}
            onValueChange={(v) => patchState({ minGiftYuan: v ?? 10 })}
          />
        </FormField>
        <FormField label={`提示音量 (${numVal(state, 'soundVolume', 45)}%)`}>
          <div className="pt-2">
            <Slider
              min={0}
              max={100}
              step={1}
              value={[numVal(state, 'soundVolume', 45)]}
              onValueChange={(vals) => {
                const v = Array.isArray(vals) ? vals[0] : vals
                if (typeof v === 'number') patchState({ soundVolume: v })
              }}
            />
          </div>
        </FormField>
      </div>

      <div className="space-y-1 pt-2 border-t border-border/60">
        <SettingRow
          title="启用提示音"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'playSound', true)}
            onCheckedChange={(v) => patchState({ playSound: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示触发用户头像"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showAvatar', true)}
            onCheckedChange={(v) => patchState({ showAvatar: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示停留倒计时条"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showProgressBar', true)}
            onCheckedChange={(v) => patchState({ showProgressBar: v })}
          />
        </SettingRow>
      </div>

      <div className="flex justify-end">
        <Button
          variant="outline"
          onClick={() => sendAction({ type: 'CLEAR_QUEUE' })}
        >
          <RotateCcw className="size-4" />
          清空播报队列
        </Button>
      </div>

      <div className="pt-2 border-t border-border/60 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">事件规则与测试推送</span>
          <div className="flex flex-wrap gap-1.5">
            {ALERT_EVENT_DEFS.map((def) => (
              <Button
                key={def.key}
                variant={selectedRuleKey === def.key ? 'default' : 'outline'}
                onClick={() => setSelectedRuleKey(def.key)}
              >
                {def.label}
              </Button>
            ))}
          </div>
        </div>

        {ALERT_EVENT_DEFS.filter((d) => d.key === selectedRuleKey).map((def) => {
          const rule = recVal(rules, def.key)
          return (
            <div
              key={def.key}
              className="rounded-lg border border-border/70 p-3 bg-muted/20 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{def.label}</Badge>
                  <Switch
                    checked={rule.enabled !== false}
                    onCheckedChange={(v) => updateRule(def.key, { enabled: v })}
                  />
                  <span className="text-xs text-muted-foreground">
                    {rule.enabled !== false ? '已启用' : '已禁用'}
                  </span>
                </div>
                <Button
                  variant="default"
                  onClick={() =>
                    sendAction({
                      type: 'TRIGGER_ALERT',
                      payload: {
                        ...def.sample,
                        id: crypto.randomUUID(),
                        kind: def.key,
                        timestamp: Date.now(),
                      },
                    })
                  }
                >
                  <Send className="w-4 h-4 mr-1" />
                  测试推送
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="播报标题">
                  <Input
                    value={typeof rule.title === 'string' ? rule.title : ''}
                    onChange={(e) => updateRule(def.key, { title: e.target.value })}
                  />
                </FormField>
                <FormField label="主题强调色">
                  <ColorPicker
                    value={typeof rule.accentColor === 'string' ? rule.accentColor : '#38bdf8'}
                    onChange={(v) => updateRule(def.key, { accentColor: v })}
                  />
                </FormField>
                <div className="sm:col-span-2">
                  <FormField
                    label="文案模板"
                    description="支持占位符：{user}、{item}、{count}、{price}、{extra}"
                  >
                    <Input
                      value={typeof rule.template === 'string' ? rule.template : ''}
                      onChange={(e) => updateRule(def.key, { template: e.target.value })}
                    />
                  </FormField>
                </div>
                <div className="sm:col-span-2">
                  <FormField
                    label="自定义配图 / GIF URL（可选）"
                    htmlFor={`alert-media-${def.key}`}
                  >
                    <Input
                      id={`alert-media-${def.key}`}
                      value={typeof rule.mediaUrl === 'string' ? rule.mediaUrl : ''}
                      onChange={(e) => updateRule(def.key, { mediaUrl: e.target.value })}
                      placeholder="https://..."
                    />
                  </FormField>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function EmoteHypePanel({ state, patchState, sendAction }: WidgetPanelProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="标题">
          <Input
            value={strVal(state, 'title', '直播间氛围热度')}
            onChange={(e) => patchState({ title: e.target.value })}
          />
        </FormField>
        <FormField label="展现模式">
          <Select
            value={strVal(state, 'mode', 'combo')}
            onValueChange={(v) => {
              if (v) patchState({ mode: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="combo">热度槽 + 喷泉粒子 (Combo)</SelectItem>
              <SelectItem value="meter">仅氛围热度条 (Meter)</SelectItem>
              <SelectItem value="fountain">仅表情喷泉粒子 (Fountain)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="视觉主题">
          <Select
            value={strVal(state, 'theme', 'neon')}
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
        <FormField label="满槽提示文案">
          <Input
            value={strVal(state, 'feverText', 'FEVER 高能满槽')}
            onChange={(e) => patchState({ feverText: e.target.value })}
          />
        </FormField>
      </div>

      <FormField
        label="热词触发列表（逗号分隔）"
        htmlFor="obs-hype-keywords"
        description="弹幕命中这些关键词时额外触发粒子喷泉与热度加成"
      >
        <Input
          id="obs-hype-keywords"
          value={strVal(state, 'hotWords', '草,666,哈哈哈,打call,牛')}
          onChange={(e) => patchState({ hotWords: e.target.value })}
        />
      </FormField>

      <FormField
        label="自定义图片表情 URL 列表（每行或逗号分隔）"
        htmlFor="obs-hype-images"
        description="支持透明 PNG / WebP / GIF 贴纸图"
      >
        <Textarea
          id="obs-hype-images"
          rows={3}
          value={strVal(state, 'customEmoteUrls', '')}
          onChange={(e) => patchState({ customEmoteUrls: e.target.value })}
          placeholder="https://..."
        />
      </FormField>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <FormField label="单条弹幕热度 +">
          <NumberField
            value={numVal(state, 'danmakuGain', 4)}
            min={1}
            max={50}
            onValueChange={(v) => patchState({ danmakuGain: v ?? 4 })}
          />
        </FormField>
        <FormField label="单次礼物热度 +">
          <NumberField
            value={numVal(state, 'giftGain', 18)}
            min={1}
            max={100}
            onValueChange={(v) => patchState({ giftGain: v ?? 18 })}
          />
        </FormField>
        <FormField label="每秒冷却衰减">
          <NumberField
            value={numVal(state, 'decayPerSec', 3.5)}
            min={0.5}
            max={30}
            step={0.5}
            onValueChange={(v) => patchState({ decayPerSec: v ?? 3.5 })}
          />
        </FormField>
        <FormField label="最大同屏粒子数">
          <NumberField
            value={numVal(state, 'maxParticles', 64)}
            min={10}
            max={200}
            onValueChange={(v) => patchState({ maxParticles: v ?? 64 })}
          />
        </FormField>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label={`粒子缩放 (${numVal(state, 'particleScale', 1).toFixed(1)}x)`}>
          <div className="pt-2">
            <Slider
              min={0.5}
              max={2}
              step={0.1}
              value={[numVal(state, 'particleScale', 1)]}
              onValueChange={(vals) => {
                const v = Array.isArray(vals) ? vals[0] : vals
                if (typeof v === 'number') patchState({ particleScale: v })
              }}
            />
          </div>
        </FormField>
        <FormField label="强调色">
          <ColorPicker
            value={strVal(state, 'accentColor', '#f43f5e')}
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

      <div className="flex flex-wrap justify-end gap-2 border-t border-border/60 pt-2">
        <Button
          variant="outline"
          onClick={() => sendAction({ type: 'RESET_HYPE' })}
        >
          <RotateCcw className="size-4" />
          重置热度
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            sendAction({ type: 'FOUNTAIN_BURST', particles: hypeSampleParticles(state, 4) })
          }
        >
          <Sparkles className="size-4" />
          触发表情喷泉
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            sendAction({ type: 'TRIGGER_FEVER', particles: hypeSampleParticles(state, 6) })
          }
        >
          <Flame className="size-4" />
          触发满槽
        </Button>
        <Button
          variant="default"
          onClick={() =>
            sendAction({
              type: 'HYPE_ADD',
              delta: 35,
              particles: [{ kind: 'text', content: '666' }],
            })
          }
        >
          <Flame className="size-4" />
          触发一次高能热浪
        </Button>
      </div>
    </div>
  )
}
