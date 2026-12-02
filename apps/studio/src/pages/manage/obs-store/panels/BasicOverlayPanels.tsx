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
  toast,
} from '@vtsuru/ui'
import { Mic, MicOff, Pause, Play, Plus, RotateCcw, Send, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { CHECKLIST_TEMPLATES, CLOCK_THEME_PRESETS, OBS_WIDGET_THEME_OPTIONS } from '../types'
import { arrVal, boolVal, numVal, strVal, type WidgetPanelProps } from './panel-utils'

function ThemeAndFontFields({
  state,
  patchState,
}: {
  state: Record<string, unknown>
  patchState: (p: Record<string, unknown>) => void
}) {
  return (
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
  )
}

export function GoalPanel({ state, patchState, sendAction }: WidgetPanelProps) {
  const mode = strVal(state, 'mode', 'combo')
  const metric = strVal(state, 'metric', 'guard')
  const milestones = arrVal<{ id: string; target: number; label: string }>(state, 'milestones')
  const paused = boolVal(state, 'countdownPaused', true)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="运行模式">
          <Select
            value={mode}
            onValueChange={(v) => {
              if (v) patchState({ mode: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="goal">仅进度条 (Goal)</SelectItem>
              <SelectItem value="subathon">仅耐久加钟 (Subathon)</SelectItem>
              <SelectItem value="combo">组合模式 (进度条 + 耐久)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="统计指标">
          <Select
            value={metric}
            onValueChange={(v) => {
              if (v) patchState({ metric: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="guard">大航海数量</SelectItem>
              <SelectItem value="amount">累计投喂金额 (元)</SelectItem>
              <SelectItem value="gift_count">指定礼物数量</SelectItem>
              <SelectItem value="fans">新增粉丝数</SelectItem>
              <SelectItem value="likes">点赞数</SelectItem>
              <SelectItem value="manual">手动控制</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="主标题">
          <Input
            value={strVal(state, 'title')}
            onChange={(e) => patchState({ title: e.target.value })}
          />
        </FormField>
        <FormField label="副标题">
          <Input
            value={strVal(state, 'subtitle')}
            onChange={(e) => patchState({ subtitle: e.target.value })}
          />
        </FormField>
        <FormField label="当前数值">
          <NumberField
            value={numVal(state, 'current', 0)}
            min={0}
            max={1_000_000}
            onValueChange={(v) => {
              if (v !== null) patchState({ current: v })
            }}
          />
        </FormField>
        <FormField label="目标数值">
          <NumberField
            value={numVal(state, 'target', 30)}
            min={1}
            max={1_000_000}
            onValueChange={(v) => {
              if (v !== null) patchState({ target: v })
            }}
          />
        </FormField>
        <FormField label="单位">
          <Input
            value={strVal(state, 'unit', '舰')}
            onChange={(e) => patchState({ unit: e.target.value })}
          />
        </FormField>
        {metric === 'gift_count' && (
          <FormField label="目标礼物名称关键词">
            <Input
              value={strVal(state, 'targetGiftName')}
              onChange={(e) => patchState({ targetGiftName: e.target.value })}
              placeholder="留空则统计全部礼物"
            />
          </FormField>
        )}
      </div>

      <ThemeAndFontFields
        state={state}
        patchState={patchState}
      />

      <SettingRow
        title="允许超出 100%"
        description="达成目标后继续累加数值"
        variant="compact"
      >
        <Switch
          checked={boolVal(state, 'allowOverflow', true)}
          onCheckedChange={(v) => patchState({ allowOverflow: v })}
        />
      </SettingRow>

      {(mode === 'subathon' || mode === 'combo') && (
        <div className="space-y-3 rounded-lg border border-border/60 p-3">
          <div className="flex-between flex-wrap gap-2">
            <span className="text-xs font-semibold">耐久加钟规则与控制</span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                onClick={() => {
                  const nextPaused = !paused
                  patchState({
                    countdownPaused: nextPaused,
                    countdownEndAt: nextPaused
                      ? 0
                      : Date.now() + numVal(state, 'pausedRemainingMs', 3600_000),
                  })
                }}
              >
                {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
                {paused ? '开始倒计时' : '暂停倒计时'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => sendAction({ type: 'DELTA_TIME', seconds: 300, label: '+5 分钟' })}
              >
                +5 分钟
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  patchState({
                    countdownPaused: true,
                    pausedRemainingMs: 3600_000,
                    countdownEndAt: 0,
                  })
                  sendAction({ type: 'RESET' })
                }}
              >
                <RotateCcw className="size-3.5" />
                重置
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <FormField label="每 1 元加秒">
              <NumberField
                value={numVal(state, 'secondsPerYuan', 15)}
                min={0}
                max={3600}
                onValueChange={(v) => {
                  if (v !== null) patchState({ secondsPerYuan: v })
                }}
              />
            </FormField>
            <FormField label="舰长加秒">
              <NumberField
                value={numVal(state, 'secondsPerJianzhang', 300)}
                min={0}
                max={86400}
                onValueChange={(v) => {
                  if (v !== null) patchState({ secondsPerJianzhang: v })
                }}
              />
            </FormField>
            <FormField label="提督加秒">
              <NumberField
                value={numVal(state, 'secondsPerTidu', 900)}
                min={0}
                max={86400}
                onValueChange={(v) => {
                  if (v !== null) patchState({ secondsPerTidu: v })
                }}
              />
            </FormField>
            <FormField label="总督加秒">
              <NumberField
                value={numVal(state, 'secondsPerZongdu', 1800)}
                min={0}
                max={86400}
                onValueChange={(v) => {
                  if (v !== null) patchState({ secondsPerZongdu: v })
                }}
              />
            </FormField>
          </div>
        </div>
      )}

      <div className="space-y-2 rounded-lg border border-border/60 p-3">
        <div className="flex-between">
          <span className="text-xs font-semibold">阶段里程碑 ({milestones.length})</span>
          <Button
            variant="outline"
            onClick={() =>
              patchState({
                milestones: [
                  ...milestones,
                  {
                    id: `ms-${Date.now()}`,
                    target: (milestones.length + 1) * 10,
                    label: '新阶段奖励',
                  },
                ],
              })
            }
          >
            <Plus className="size-3.5" />
            添加节点
          </Button>
        </div>
        <div className="space-y-2">
          {milestones.map((ms, idx) => (
            <div
              key={ms.id}
              className="flex items-center gap-2"
            >
              <NumberField
                value={ms.target}
                min={1}
                className="w-28"
                onValueChange={(v) => {
                  if (v === null) return
                  const next = [...milestones]
                  next[idx] = { ...ms, target: v }
                  patchState({ milestones: next })
                }}
              />
              <Input
                value={ms.label}
                onChange={(e) => {
                  const next = [...milestones]
                  next[idx] = { ...ms, label: e.target.value }
                  patchState({ milestones: next })
                }}
              />
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="删除里程碑"
                onClick={() =>
                  patchState({ milestones: milestones.filter((item) => item.id !== ms.id) })
                }
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function CounterPanel({ state, patchState, sendAction }: WidgetPanelProps) {
  const count = numVal(state, 'count', 0)
  const step = numVal(state, 'step', 1)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 p-3">
        <Button
          variant="outline"
          onClick={() => {
            const next = Math.max(0, count - step)
            patchState({ count: next })
            sendAction({ type: 'DECREMENT', amount: step })
          }}
        >
          -{step}
        </Button>
        <div className="flex-1 text-center font-mono text-2xl font-bold tabular-nums">{count}</div>
        <Button
          variant="brand"
          onClick={() => {
            const next = count + step
            patchState({ count: next })
            sendAction({ type: 'INCREMENT', amount: step })
          }}
        >
          +{step}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            patchState({ count: 0 })
            sendAction({ type: 'RESET' })
          }}
        >
          <RotateCcw className="size-3.5" />
          归零
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="标题">
          <Input
            value={strVal(state, 'title')}
            onChange={(e) => patchState({ title: e.target.value })}
          />
        </FormField>
        <FormField label="步长">
          <NumberField
            value={step}
            min={1}
            max={1000}
            onValueChange={(v) => {
              if (v !== null) patchState({ step: v })
            }}
          />
        </FormField>
        <FormField label="当前计数">
          <NumberField
            value={count}
            min={0}
            max={1_000_000}
            onValueChange={(v) => {
              if (v !== null) patchState({ count: v })
            }}
          />
        </FormField>
        <FormField label="目标上限 (0 为不显示)">
          <NumberField
            value={numVal(state, 'target', 0)}
            min={0}
            max={1_000_000}
            onValueChange={(v) => {
              if (v !== null) patchState({ target: v })
            }}
          />
        </FormField>
        <FormField label="前缀标识">
          <Input
            value={strVal(state, 'prefix')}
            onChange={(e) => patchState({ prefix: e.target.value })}
          />
        </FormField>
        <FormField label="单位后缀">
          <Input
            value={strVal(state, 'suffix')}
            onChange={(e) => patchState({ suffix: e.target.value })}
          />
        </FormField>
      </div>

      <ThemeAndFontFields
        state={state}
        patchState={patchState}
      />

      <SettingRow
        title="显示目标进度条"
        variant="compact"
      >
        <Switch
          checked={boolVal(state, 'showProgress', true)}
          onCheckedChange={(v) => patchState({ showProgress: v })}
        />
      </SettingRow>
      <SettingRow
        title="达成目标提示音"
        variant="compact"
      >
        <Switch
          checked={boolVal(state, 'soundEnabled', false)}
          onCheckedChange={(v) => patchState({ soundEnabled: v })}
        />
      </SettingRow>
    </div>
  )
}

export function ClockPanel({ state, patchState, sendAction }: WidgetPanelProps) {
  const mode = strVal(state, 'mode', 'clock')
  const theme = strVal(state, 'theme', 'casio')
  const running = boolVal(state, 'timerRunning', false)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="运行模式">
          <Select
            value={mode}
            onValueChange={(v) => {
              if (v) patchState({ mode: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="clock">实时时钟</SelectItem>
              <SelectItem value="countdown">倒计时</SelectItem>
              <SelectItem value="stopwatch">正计时秒表</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="视觉主题 (13 款)">
          <Select
            value={theme}
            onValueChange={(v) => {
              if (v) patchState({ theme: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CLOCK_THEME_PRESETS.map((p) => (
                <SelectItem
                  key={p.id}
                  value={p.id}
                >
                  {p.name}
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
        <FormField label="自定义文字色 (留空跟随主题)">
          <ColorPicker
            value={strVal(state, 'textColor', '#f8fafc')}
            onChange={(v) => patchState({ textColor: v })}
          />
        </FormField>
        <FormField label="自定义背景底色 (留空跟随主题)">
          <ColorPicker
            value={strVal(state, 'bgColor', '#0f172a')}
            onChange={(v) => patchState({ bgColor: v })}
          />
        </FormField>
        <FormField label="背景不透明度 (%)">
          <NumberField
            value={numVal(state, 'bgOpacity', 90)}
            min={0}
            max={100}
            onValueChange={(v) => {
              if (v !== null) patchState({ bgOpacity: v })
            }}
          />
        </FormField>
        <FormField label="自定义字体">
          <GoogleFontPicker
            value={strVal(state, 'fontFamily', '')}
            onChange={(v) => patchState({ fontFamily: v })}
          />
        </FormField>
        <FormField label="标题 / 副标题">
          <Input
            value={strVal(state, 'title')}
            onChange={(e) => patchState({ title: e.target.value })}
            placeholder="可选展示标题"
          />
        </FormField>
      </div>

      {mode !== 'clock' && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 p-3">
          {mode === 'countdown' && (
            <FormField
              label="倒计时长 (秒)"
              className="w-36"
            >
              <NumberField
                value={numVal(state, 'countdownDuration', 300)}
                min={5}
                max={86400}
                onValueChange={(v) => {
                  if (v !== null) {
                    patchState({ countdownDuration: v })
                    sendAction({ type: 'SET_COUNTDOWN', seconds: v })
                  }
                }}
              />
            </FormField>
          )}
          <div className="flex items-center gap-2 pt-4">
            <Button
              variant="brand"
              onClick={() => {
                const now = Date.now()
                if (running) {
                  patchState({ timerRunning: false })
                  sendAction({ type: 'PAUSE_TIMER' })
                } else {
                  patchState({ timerRunning: true, timerStartTime: now })
                  sendAction({ type: 'START_TIMER', timestamp: now })
                }
              }}
            >
              {running ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
              {running ? '暂停' : '开始'}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                patchState({ timerRunning: false, timerElapsed: 0, timerStartTime: 0 })
                sendAction({
                  type: 'RESET_TIMER',
                  duration: numVal(state, 'countdownDuration', 300),
                })
              }}
            >
              <RotateCcw className="size-3.5" />
              重置
            </Button>
            {mode === 'countdown' && (
              <Button
                variant="secondary"
                onClick={() => sendAction({ type: 'QUICK_ADD_TIME', seconds: 60 })}
              >
                +1 分钟
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <SettingRow
          title="24 小时制"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'is24Hour', true)}
            onCheckedChange={(v) => patchState({ is24Hour: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示秒数"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showSeconds', true)}
            onCheckedChange={(v) => patchState({ showSeconds: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示毫秒"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showMilliseconds', false)}
            onCheckedChange={(v) => patchState({ showMilliseconds: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示日期"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showDate', true)}
            onCheckedChange={(v) => patchState({ showDate: v })}
          />
        </SettingRow>
        <SettingRow
          title="显示星期"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'showDayOfWeek', true)}
            onCheckedChange={(v) => patchState({ showDayOfWeek: v })}
          />
        </SettingRow>
      </div>
    </div>
  )
}

export function ChecklistPanel({ state, patchState, sendAction }: WidgetPanelProps) {
  const items = arrVal<{ id: string; text: string; status: string }>(state, 'items')
  const singleActive = boolVal(state, 'singleActive', true)

  const cycleStatus = (idx: number) => {
    const order = ['pending', 'active', 'done']
    const item = items[idx]
    if (!item) return
    const nextStatus = order[(order.indexOf(item.status) + 1) % order.length]!
    const nextItems = items.map((it, i) => {
      if (i === idx) return { ...it, status: nextStatus }
      if (singleActive && nextStatus === 'active' && it.status === 'active') {
        return { ...it, status: 'pending' }
      }
      return it
    })
    patchState({ items: nextItems })
    sendAction({ type: 'STATUS_CHANGED', id: item.id, status: nextStatus })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">快速模板：</span>
        {CHECKLIST_TEMPLATES.map((tpl) => (
          <Button
            key={tpl.id}
            variant="outline"
            onClick={() =>
              patchState({
                title: tpl.title,
                subtitle: tpl.subtitle,
                items: tpl.items.map((x) => ({ ...x })),
              })
            }
          >
            {tpl.name}
          </Button>
        ))}
        <Button
          variant="secondary"
          onClick={() => {
            patchState({ items: items.map((it) => ({ ...it, status: 'pending' })) })
            sendAction({ type: 'RESET_ALL' })
          }}
        >
          <RotateCcw className="size-3.5" />
          全部重置
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="清单标题">
          <Input
            value={strVal(state, 'title')}
            onChange={(e) => patchState({ title: e.target.value })}
          />
        </FormField>
        <FormField label="副标题">
          <Input
            value={strVal(state, 'subtitle')}
            onChange={(e) => patchState({ subtitle: e.target.value })}
          />
        </FormField>
      </div>

      <ThemeAndFontFields
        state={state}
        patchState={patchState}
      />

      <div className="space-y-2 rounded-lg border border-border/60 p-3">
        <div className="flex-between">
          <span className="text-xs font-semibold">待办列表 ({items.length})</span>
          <Button
            variant="outline"
            onClick={() =>
              patchState({
                items: [
                  ...items,
                  { id: `chk_${Date.now()}`, text: '新直播待办', status: 'pending' },
                ],
              })
            }
          >
            <Plus className="size-3.5" />
            新增条目
          </Button>
        </div>
        <div className="space-y-2">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className="flex items-center gap-2"
            >
              <Button
                variant={
                  item.status === 'done'
                    ? 'secondary'
                    : item.status === 'active'
                      ? 'brand'
                      : 'outline'
                }
                onClick={() => cycleStatus(idx)}
              >
                {item.status === 'done' ? '已完成' : item.status === 'active' ? '进行中' : '待办'}
              </Button>
              <Input
                value={item.text}
                onChange={(e) => {
                  const next = [...items]
                  next[idx] = { ...item, text: e.target.value }
                  patchState({ items: next })
                }}
              />
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="删除条目"
                onClick={() => patchState({ items: items.filter((it) => it.id !== item.id) })}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <SettingRow
          title="单任务高亮 (唯一进行中)"
          variant="compact"
        >
          <Switch
            checked={singleActive}
            onCheckedChange={(v) => patchState({ singleActive: v })}
          />
        </SettingRow>
        <SettingRow
          title="隐藏已完成项"
          variant="compact"
        >
          <Switch
            checked={boolVal(state, 'hideCompleted', false)}
            onCheckedChange={(v) => patchState({ hideCompleted: v })}
          />
        </SettingRow>
      </div>
    </div>
  )
}

export function SubtitlePanel({ state, patchState, sendAction }: WidgetPanelProps) {
  const [draftLine, setDraftLine] = useState('')
  const [listening, setListening] = useState(false)
  const recognitionRef = useRef<{ stop: () => void } | null>(null)

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop()
    }
  }, [])

  const toggleMicCapture = () => {
    if (listening) {
      recognitionRef.current?.stop()
      recognitionRef.current = null
      setListening(false)
      return
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    if (!SpeechRec) {
      toast.error('当前浏览器不支持 Web Speech 语音识别，请使用 Chrome/Edge')
      return
    }
    const rec = new (SpeechRec as new () => {
      lang: string
      continuous: boolean
      interimResults: boolean
      onresult: (ev: {
        resultIndex: number
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>
      }) => void
      onerror: () => void
      onend: () => void
      start: () => void
      stop: () => void
    })()
    rec.lang = 'zh-CN'
    rec.continuous = true
    rec.interimResults = true
    rec.onresult = (ev) => {
      let interim = ''
      for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
        const res = ev.results[i]
        const text = res?.[0]?.transcript?.trim() ?? ''
        if (!text) continue
        if (res?.isFinal) {
          sendAction({ type: 'push', text })
          patchState({ partialText: '' })
        } else {
          interim += text
        }
      }
      if (interim) patchState({ partialText: interim })
    }
    rec.onerror = () => setListening(false)
    rec.onend = () => setListening(false)
    rec.start()
    recognitionRef.current = rec
    setListening(true)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={draftLine}
          onChange={(e) => setDraftLine(e.target.value)}
          placeholder="输入一句字幕并推送到 OBS..."
          className="flex-1 min-w-[200px]"
        />
        <Button
          variant="brand"
          onClick={() => {
            const text = draftLine.trim()
            if (!text) return
            sendAction({ type: 'push', text })
            setDraftLine('')
          }}
        >
          <Send className="size-3.5" />
          推送字幕
        </Button>
        <Button
          variant={listening ? 'destructive' : 'secondary'}
          onClick={toggleMicCapture}
        >
          {listening ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
          {listening ? '停止语音识别' : '开启麦克风识别'}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            patchState({ lines: [], partialText: '' })
            sendAction({ type: 'clear' })
          }}
        >
          清空字幕
        </Button>
        {listening && <Badge variant="secondary">识别中</Badge>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label="最大显示行数">
          <NumberField
            value={numVal(state, 'maxLines', 2)}
            min={1}
            max={6}
            onValueChange={(v) => {
              if (v !== null) patchState({ maxLines: v })
            }}
          />
        </FormField>
        <FormField label="淡出时间 (秒)">
          <NumberField
            value={numVal(state, 'fadeSeconds', 8)}
            min={0}
            max={60}
            onValueChange={(v) => {
              if (v !== null) patchState({ fadeSeconds: v })
            }}
          />
        </FormField>
        <FormField label="字号 (px)">
          <NumberField
            value={numVal(state, 'fontSize', 28)}
            min={14}
            max={64}
            onValueChange={(v) => {
              if (v !== null) patchState({ fontSize: v })
            }}
          />
        </FormField>
        <FormField label="字重">
          <NumberField
            value={numVal(state, 'fontWeight', 700)}
            min={400}
            max={900}
            step={100}
            onValueChange={(v) => {
              if (v !== null) patchState({ fontWeight: v })
            }}
          />
        </FormField>
        <FormField label="对齐方式">
          <Select
            value={strVal(state, 'align', 'center')}
            onValueChange={(v) => {
              if (v) patchState({ align: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="left">左对齐</SelectItem>
              <SelectItem value="center">居中对齐</SelectItem>
              <SelectItem value="right">右对齐</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="字体">
          <GoogleFontPicker
            value={strVal(state, 'fontFamily', '')}
            onChange={(v) => patchState({ fontFamily: v })}
          />
        </FormField>
        <FormField label="文字颜色">
          <ColorPicker
            value={strVal(state, 'textColor', '#ffffff')}
            onChange={(v) => patchState({ textColor: v })}
          />
        </FormField>
        <FormField label="描边/阴影颜色">
          <ColorPicker
            value={strVal(state, 'strokeColor', '#000000')}
            onChange={(v) => patchState({ strokeColor: v })}
          />
        </FormField>
        <FormField label="背景颜色">
          <Input
            value={strVal(state, 'bgColor', 'rgba(15, 23, 42, 0.55)')}
            onChange={(e) => patchState({ bgColor: e.target.value })}
          />
        </FormField>
      </div>

      <SettingRow
        title="显示实时识别草稿句"
        variant="compact"
      >
        <Switch
          checked={boolVal(state, 'showPartial', true)}
          onCheckedChange={(v) => patchState({ showPartial: v })}
        />
      </SettingRow>
    </div>
  )
}
