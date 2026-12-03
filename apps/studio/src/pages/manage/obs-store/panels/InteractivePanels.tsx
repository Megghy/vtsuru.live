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
import { Flame, Music, Package, Play, Plus, RotateCcw, Send, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { OBS_WIDGET_THEME_OPTIONS, WHEEL_PRESETS } from '../types'
import { arrVal, boolVal, numVal, recVal, strVal, type WidgetPanelProps } from './panel-utils'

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

export function MysteryBoxPanel({ state, patchState }: WidgetPanelProps) {
  const totalOpens = numVal(state, 'totalOpens', 0)
  const totalCost = numVal(state, 'totalCost', 0)
  const totalValue = numVal(state, 'totalValue', 0)
  const fallbackBoxPrice = numVal(state, 'fallbackBoxPrice', 15)

  const simulateBox = (dropName: string, dropValue: number) => {
    const giftStats = arrVal<{ name: string; count: number; totalValue: number }>(
      state,
      'giftStats',
    )
    const userStats = arrVal<{ user: string; opens: number; profit: number }>(state, 'userStats')
    const existingGift = giftStats.find((g) => g.name === dropName)
    const nextGifts = existingGift
      ? giftStats.map((g) =>
          g.name === dropName
            ? { ...g, count: g.count + 1, totalValue: g.totalValue + dropValue }
            : g,
        )
      : [...giftStats, { name: dropName, count: 1, totalValue: dropValue }]

    const simUser = '演示欧皇'
    const profitDelta = dropValue - fallbackBoxPrice
    const existingUser = userStats.find((u) => u.user === simUser)
    const nextUsers = existingUser
      ? userStats.map((u) =>
          u.user === simUser ? { ...u, opens: u.opens + 1, profit: u.profit + profitDelta } : u,
        )
      : [...userStats, { user: simUser, opens: 1, profit: profitDelta }]

    patchState({
      totalOpens: totalOpens + 1,
      totalCost: totalCost + fallbackBoxPrice,
      totalValue: totalValue + dropValue,
      giftStats: nextGifts,
      userStats: nextUsers,
    })
  }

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
        label="盲盒礼物关键词（逗号分隔，留空使用内置匹配）"
        description="例如：心动盲盒,星愿礼盒"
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
          onClick={() =>
            patchState({
              totalOpens: 0,
              totalCost: 0,
              totalValue: 0,
              giftStats: [],
              userStats: [],
            })
          }
        >
          <RotateCcw className="w-4 h-4 mr-1" />
          清零统计
        </Button>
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
        description="弹幕命中这些关键词时额外触发粒子喷泉与热度加成"
      >
        <Input
          value={strVal(state, 'hotWords', '草,666,哈哈哈,打call,牛')}
          onChange={(e) => patchState({ hotWords: e.target.value })}
        />
      </FormField>

      <FormField
        label="自定义图片表情 URL 列表（每行或逗号分隔）"
        description="支持透明 PNG / WebP / GIF 贴纸图"
      >
        <Textarea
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

      <div className="flex justify-end pt-2 border-t border-border/60">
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
          <Flame className="w-4 h-4 mr-1" />
          触发一次高能热浪
        </Button>
      </div>
    </div>
  )
}

export function SongPickerPanel({ state, patchState, sendAction }: WidgetPanelProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="展示模式">
          <Select
            value={strVal(state, 'mode', 'marquee')}
            onValueChange={(v) => {
              if (v) patchState({ mode: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="marquee">横屏歌单滚动条 (Marquee)</SelectItem>
              <SelectItem value="gacha">随机盲抽选歌器 (Gacha)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="标题">
          <Input
            value={strVal(state, 'title', '歌单曲库')}
            onChange={(e) => patchState({ title: e.target.value })}
          />
        </FormField>
        <FormField label="筛选语种（留空不限）">
          <Input
            value={strVal(state, 'selectedLanguage', '')}
            onChange={(e) => patchState({ selectedLanguage: e.target.value })}
            placeholder="例如：国语 / 日语 / 英语"
          />
        </FormField>
        <FormField label="筛选标签（留空不限）">
          <Input
            value={strVal(state, 'selectedTag', '')}
            onChange={(e) => patchState({ selectedTag: e.target.value })}
            placeholder="例如：古风 / 燃向"
          />
        </FormField>
        <FormField label="滚动倍率">
          <NumberField
            value={numVal(state, 'scrollSpeed', 1)}
            min={0.2}
            max={4}
            step={0.2}
            onValueChange={(v) => patchState({ scrollSpeed: v ?? 1 })}
          />
        </FormField>
        <FormField label="防重复最近曲目数">
          <NumberField
            value={numVal(state, 'avoidRecentCount', 5)}
            min={0}
            max={30}
            onValueChange={(v) => patchState({ avoidRecentCount: v ?? 5 })}
          />
        </FormField>
      </div>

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

      <div className="space-y-1 pt-2 border-t border-border/60">
        <SettingRow
          title="跳过已停唱/未开放歌曲"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'skipDisabled', true)}
            onCheckedChange={(v) => patchState({ skipDisabled: v })}
          />
        </SettingRow>
        <SettingRow
          title="歌单为空时展示演示曲库"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'useDemoSongs', true)}
            onCheckedChange={(v) => patchState({ useDemoSongs: v })}
          />
        </SettingRow>
      </div>

      <div className="flex justify-end pt-2 border-t border-border/60">
        <Button
          variant="default"
          onClick={() => sendAction({ type: 'DRAW_SONG' })}
        >
          <Music className="w-4 h-4 mr-1" />
          盲抽一首歌
        </Button>
      </div>
    </div>
  )
}

interface VoiceMemberItem {
  id: string
  name: string
  avatarUrl: string
  accentColor: string
  bindMic: boolean
}

export function VoiceAvatarsPanel({ state, patchState }: WidgetPanelProps) {
  const members = arrVal<VoiceMemberItem>(state, 'members')

  const updateMember = (idx: number, patch: Partial<VoiceMemberItem>) => {
    patchState({
      members: members.map((m, i) => (i === idx ? { ...m, ...patch } : m)),
    })
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label="排列方式">
          <Select
            value={strVal(state, 'layout', 'row')}
            onValueChange={(v) => {
              if (v) patchState({ layout: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="row">横向一行 (Row)</SelectItem>
              <SelectItem value="column">纵向一列 (Column)</SelectItem>
              <SelectItem value="grid">网格排列 (Grid)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="头像裁切形状">
          <Select
            value={strVal(state, 'shape', 'circle')}
            onValueChange={(v) => {
              if (v) patchState({ shape: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="circle">正圆 (Circle)</SelectItem>
              <SelectItem value="rounded">圆角方框 (Rounded)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="字体">
          <GoogleFontPicker
            value={strVal(state, 'fontFamily', '')}
            onChange={(v) => patchState({ fontFamily: v })}
          />
        </FormField>
        <FormField label="头像尺寸 (px)">
          <NumberField
            value={numVal(state, 'avatarSize', 78)}
            min={32}
            max={180}
            step={2}
            onValueChange={(v) => patchState({ avatarSize: v ?? 78 })}
          />
        </FormField>
        <FormField label="成员间距 (px)">
          <NumberField
            value={numVal(state, 'gap', 20)}
            min={4}
            max={64}
            step={2}
            onValueChange={(v) => patchState({ gap: v ?? 20 })}
          />
        </FormField>
        <FormField label="麦克风亮灯阈值">
          <NumberField
            value={numVal(state, 'vadThreshold', 12)}
            min={1}
            max={80}
            onValueChange={(v) => patchState({ vadThreshold: v ?? 12 })}
          />
        </FormField>
      </div>

      <div className="space-y-1 pt-2 border-t border-border/60">
        <SettingRow
          title="显示成员昵称"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showName', true)}
            onCheckedChange={(v) => patchState({ showName: v })}
          />
        </SettingRow>
        <SettingRow
          title="未说话时降低透明度"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'hideMuted', false)}
            onCheckedChange={(v) => patchState({ hideMuted: v })}
          />
        </SettingRow>
      </div>

      <div className="pt-2 border-t border-border/60 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">
            连麦成员配置 ({members.length}/8)
          </span>
          <Button
            variant="outline"
            disabled={members.length >= 8}
            onClick={() =>
              patchState({
                members: [
                  ...members,
                  {
                    id: `member-${Date.now()}`,
                    name: `嘉宾 ${members.length + 1}`,
                    avatarUrl: '',
                    accentColor: '#38bdf8',
                    bindMic: false,
                  },
                ],
              })
            }
          >
            <Plus className="w-4 h-4 mr-1" />
            添加成员
          </Button>
        </div>

        <div className="space-y-2">
          {members.map((member, idx) => (
            <div
              key={member.id}
              className="rounded-lg border border-border/70 p-2.5 space-y-2"
            >
              <div className="flex items-center gap-2">
                <Input
                  className="flex-1"
                  value={member.name}
                  placeholder="昵称"
                  onChange={(e) => updateMember(idx, { name: e.target.value })}
                />
                <ColorPicker
                  value={member.accentColor || '#38bdf8'}
                  onChange={(v) => updateMember(idx, { accentColor: v })}
                />
                <div className="flex items-center gap-1.5 px-1">
                  <Switch
                    checked={Boolean(member.bindMic)}
                    onCheckedChange={(v) => updateMember(idx, { bindMic: v })}
                  />
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    绑定本地麦
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={members.length <= 1}
                  onClick={() => patchState({ members: members.filter((_, i) => i !== idx) })}
                >
                  <Trash2 className="w-4 h-4 text-destructive" />
                </Button>
              </div>
              <Input
                value={member.avatarUrl}
                placeholder="头像图片 URL（留空显示首字头像）"
                onChange={(e) => updateMember(idx, { avatarUrl: e.target.value })}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

interface WheelSegment {
  id: string
  label: string
  color: string
  weight: number
}

export function WheelPanel({ state, patchState, sendAction }: WidgetPanelProps) {
  const segments = arrVal<WheelSegment>(state, 'segments')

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
            onClick={() => sendAction({ type: 'SPIN' })}
          >
            <Play className="w-4 h-4 mr-1" />
            开始抽奖
          </Button>
          <Button
            variant="outline"
            onClick={() => sendAction({ type: 'RESET_ROTATION' })}
          >
            <RotateCcw className="w-4 h-4 mr-1" />
            重置角度
          </Button>
        </div>
      </div>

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
            checked={boolVal(state, 'proportionalAngles', true)}
            onCheckedChange={(v) => patchState({ proportionalAngles: v })}
          />
        </SettingRow>
        <SettingRow
          title="旋转经过格子时播放滴答音效"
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
                disabled={segments.length <= 2}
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
