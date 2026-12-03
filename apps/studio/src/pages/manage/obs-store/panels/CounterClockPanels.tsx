import { boolVal, numVal, strVal, type WidgetPanelProps } from '@vtsuru/obs-controls/panel-utils'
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
import { ExternalLink, Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useEffectEvent } from 'react'

import { CLOCK_THEME_PRESETS, OBS_WIDGET_THEME_OPTIONS } from '../types'

function PopoutButton({
  widget,
  channel,
  isDemoMode,
}: Pick<WidgetPanelProps, 'channel' | 'isDemoMode'> & { widget: 'counter' | 'clock' }) {
  return (
    <Button
      variant="outline"
      onClick={() => {
        const search = new URLSearchParams({ component: widget, channel })
        if (isDemoMode) search.set('demo', '1')
        window.open(`/manage/obs-store?${search}`, '_blank', 'popup,width=440,height=680,noopener')
      }}
    >
      <ExternalLink className="size-3.5" />
      弹出控制窗口
    </Button>
  )
}

export function CounterPanel({
  state,
  channel,
  isDemoMode,
  patchState,
  pushPatch,
  sendAction,
}: WidgetPanelProps) {
  const count = numVal(state, 'count')
  const step = numVal(state, 'step', 1)
  const target = numVal(state, 'target')

  function adjustCount(amount: number) {
    const next = Math.max(0, count + amount)
    if (next === count) return
    void pushPatch({ count: next }, true)
    sendAction({ type: amount > 0 ? 'INCREMENT' : 'DECREMENT', amount: Math.abs(amount) })
  }

  const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey
    )
      return
    const focused = event.target
    if (
      focused instanceof HTMLElement &&
      (focused.isContentEditable ||
        focused.closest('input, textarea, select, [role="textbox"], [role="dialog"]') ||
        (event.key === ' ' && focused.closest('button, a[href], [role="button"]')))
    )
      return

    if (['+', '=', ' '].includes(event.key)) {
      event.preventDefault()
      adjustCount(1)
    } else if (['-', '_'].includes(event.key)) {
      event.preventDefault()
      adjustCount(-1)
    }
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleShortcut(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-lg border border-border/60 bg-muted/30 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-muted-foreground">空格或 + 加一，- 减一</span>
          <PopoutButton
            widget="counter"
            channel={channel}
            isDemoMode={isDemoMode}
          />
        </div>
        <div className="flex items-baseline justify-center gap-2 font-mono tabular-nums">
          <span className="text-3xl font-bold">{count}</span>
          {target > 0 && <span className="text-muted-foreground">/ {target}</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="brand"
            onClick={() => adjustCount(step)}
          >
            +{step} 次
          </Button>
          {step !== 5 && (
            <Button
              variant="outline"
              onClick={() => adjustCount(5)}
            >
              +5
            </Button>
          )}
          <Button
            variant="outline"
            disabled={count <= 0}
            onClick={() => adjustCount(-step)}
          >
            -{step}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              void pushPatch({ count: 0 }, true)
              sendAction({ type: 'RESET' })
            }}
          >
            <RotateCcw className="size-3.5" />
            归零
          </Button>
        </div>
        <FormField
          label="当前计数"
          className="max-w-36"
        >
          <NumberField
            value={count}
            min={0}
            onValueChange={(value) => {
              if (value !== null) patchState({ count: value })
            }}
            onValueCommitted={(value) => {
              if (value !== null) void pushPatch({ count: value }, true)
            }}
          />
        </FormField>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField label="标题">
          <Input
            value={strVal(state, 'title', '挑战死亡计数')}
            onChange={(event) => patchState({ title: event.target.value })}
          />
        </FormField>
        <FormField label="步长">
          <NumberField
            value={step}
            min={1}
            max={1000}
            onValueChange={(value) => {
              if (value !== null) patchState({ step: value })
            }}
          />
        </FormField>
        <FormField label="目标上限 (0 为不显示)">
          <NumberField
            value={target}
            min={0}
            onValueChange={(value) => patchState({ target: value ?? 0 })}
          />
        </FormField>
        <FormField label="前缀标识">
          <Input
            value={strVal(state, 'prefix', 'DEATHS')}
            onChange={(event) => patchState({ prefix: event.target.value })}
          />
        </FormField>
        <FormField label="单位后缀">
          <Input
            value={strVal(state, 'suffix')}
            onChange={(event) => patchState({ suffix: event.target.value })}
          />
        </FormField>
        <FormField label="视觉主题">
          <Select
            value={strVal(state, 'theme', 'card')}
            onValueChange={(value) => {
              if (value) patchState({ theme: value })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {OBS_WIDGET_THEME_OPTIONS.map(({ value, label }) => (
                <SelectItem
                  key={value}
                  value={value}
                >
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="强调高亮色">
          <ColorPicker
            value={strVal(state, 'accentColor', '#38bdf8')}
            onChange={(value) => patchState({ accentColor: value })}
          />
        </FormField>
        <FormField label="字体">
          <GoogleFontPicker
            value={strVal(state, 'fontFamily')}
            onChange={(value) => patchState({ fontFamily: value })}
          />
        </FormField>
      </div>
      <SettingRow
        title="显示目标进度条"
        variant="compact"
      >
        <Switch
          checked={boolVal(state, 'showProgress')}
          onCheckedChange={(checked) => patchState({ showProgress: checked })}
        />
      </SettingRow>
    </div>
  )
}

const resetTimer = { timerRunning: false, timerStartTime: 0, timerElapsed: 0, targetTimestamp: 0 }
const countdownMinutes = [3, 5, 10, 15, 30]

function ClockTimerControls({ state, patchState, pushPatch, sendAction }: WidgetPanelProps) {
  const countdown = state.mode === 'countdown'
  const running = boolVal(state, 'timerRunning')

  function toggleTimer() {
    const now = Date.now()
    if (running) {
      const startTime = numVal(state, 'timerStartTime')
      const targetTimestamp = numVal(state, 'targetTimestamp')
      const elapsed =
        countdown && targetTimestamp > 0
          ? Math.max(0, numVal(state, 'countdownDuration', 300) * 1000 - (targetTimestamp - now))
          : numVal(state, 'timerElapsed') + (startTime > 0 ? Math.max(0, now - startTime) : 0)
      void pushPatch({ timerRunning: false, timerStartTime: 0, timerElapsed: elapsed }, true)
      sendAction({ type: 'PAUSE_TIMER', elapsed })
    } else {
      void pushPatch({ timerRunning: true, timerStartTime: now, targetTimestamp: 0 }, true)
      sendAction({ type: 'START_TIMER', timestamp: now })
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-border/60 p-3">
      {countdown && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">快捷倒计时</span>
          {countdownMinutes.map((minutes) => (
            <Button
              key={minutes}
              variant="outline"
              onClick={() => {
                const seconds = minutes * 60
                void pushPatch({ ...resetTimer, countdownDuration: seconds }, true)
                sendAction({ type: 'SET_COUNTDOWN', seconds })
              }}
            >
              {minutes} 分钟
            </Button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="brand"
          onClick={toggleTimer}
        >
          {running ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          {running ? '暂停' : '开始'}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            void pushPatch(resetTimer, true)
            sendAction({ type: 'RESET_TIMER' })
          }}
        >
          <RotateCcw className="size-3.5" />
          重置
        </Button>
      </div>
      {countdown && (
        <FormField
          label="倒计时长 (秒)"
          className="max-w-40"
        >
          <NumberField
            value={numVal(state, 'countdownDuration', 300)}
            min={5}
            step={30}
            onValueChange={(value) => patchState({ countdownDuration: value ?? 300 })}
            onValueCommitted={(value) => {
              if (value !== null) void pushPatch({ countdownDuration: value }, true)
            }}
          />
        </FormField>
      )}
    </div>
  )
}

export function ClockPanel(props: WidgetPanelProps) {
  const { state, patchState, pushPatch, channel, isDemoMode } = props
  const mode = strVal(state, 'mode', 'clock')
  const flags =
    mode === 'clock'
      ? [
          { key: 'is24Hour', label: '24 小时制', defaultValue: true },
          { key: 'showSeconds', label: '显示秒数', defaultValue: true },
          { key: 'showDate', label: '显示日期', defaultValue: true },
          { key: 'showDayOfWeek', label: '显示星期', defaultValue: true },
        ]
      : mode === 'countdown'
        ? [{ key: 'showProgress', label: '显示倒计时进度', defaultValue: true }]
        : []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <FormField
          label="运行模式"
          className="w-44"
        >
          <Select
            value={mode}
            onValueChange={(value) => {
              if (value) void pushPatch({ mode: value }, true)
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
        <PopoutButton
          widget="clock"
          channel={channel}
          isDemoMode={isDemoMode}
        />
      </div>
      {mode !== 'clock' && <ClockTimerControls {...props} />}
      <ClockAppearanceFields
        state={state}
        patchState={patchState}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField label="标题">
          <Input
            value={strVal(state, 'title')}
            onChange={(event) => patchState({ title: event.target.value })}
          />
        </FormField>
        <FormField label="副标题">
          <Input
            value={strVal(state, 'subtitle')}
            onChange={(event) => patchState({ subtitle: event.target.value })}
          />
        </FormField>
        {mode === 'countdown' && (
          <FormField label="倒计时结束提示">
            <Input
              value={strVal(state, 'timerEndText', 'LIVE NOW')}
              onChange={(event) => patchState({ timerEndText: event.target.value })}
            />
          </FormField>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[...flags, { key: 'showMilliseconds', label: '显示毫秒', defaultValue: false }].map(
          ({ key, label, defaultValue }) => (
            <SettingRow
              key={key}
              title={label}
              variant="compact"
            >
              <Switch
                checked={boolVal(state, key, defaultValue)}
                onCheckedChange={(checked) => patchState({ [key]: checked })}
              />
            </SettingRow>
          ),
        )}
      </div>
    </div>
  )
}

function ClockAppearanceFields({
  state,
  patchState,
}: Pick<WidgetPanelProps, 'state' | 'patchState'>) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <FormField label="视觉主题 (13 款)">
        <Select
          value={strVal(state, 'theme', 'casio')}
          onValueChange={(value) => {
            if (value) patchState({ theme: value })
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CLOCK_THEME_PRESETS.map(({ id, name }) => (
              <SelectItem
                key={id}
                value={id}
              >
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <FormField label="强调色">
        <ColorPicker
          value={strVal(state, 'accentColor', '#38bdf8')}
          onChange={(value) => patchState({ accentColor: value })}
        />
      </FormField>
      <FormField label="自定义文字色（留空跟随主题）">
        <ColorPicker
          value={strVal(state, 'textColor')}
          onChange={(value) => patchState({ textColor: value })}
        />
      </FormField>
      <FormField label="自定义背景底色（留空跟随主题）">
        <ColorPicker
          value={strVal(state, 'bgColor')}
          onChange={(value) => patchState({ bgColor: value })}
        />
      </FormField>
      <FormField label="背景不透明度 (%)">
        <NumberField
          value={numVal(state, 'bgOpacity', 90)}
          min={0}
          max={100}
          onValueChange={(value) => {
            if (value !== null) patchState({ bgOpacity: value })
          }}
        />
      </FormField>
      <FormField label="自定义字体">
        <GoogleFontPicker
          value={strVal(state, 'fontFamily')}
          onChange={(value) => patchState({ fontFamily: value })}
        />
      </FormField>
    </div>
  )
}
