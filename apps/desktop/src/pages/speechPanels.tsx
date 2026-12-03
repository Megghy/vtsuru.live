import {
  Button,
  Empty,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Switch,
  Textarea,
} from '@vtsuru/ui'
import { ArrowUpToLine, Pause, Play, Plus, SkipForward, Square, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'

import { SectionCard } from '../components/SectionCard'
import {
  isSpeechRegex,
  SPEECH_EVENTS,
  SPEECH_FIELDS,
  SPEECH_OPERATORS,
  type SpeechCondition,
  type SpeechEvent,
  type SpeechRule,
} from '../stores/speechRules'
import { MAX_GIFT_COMBINE_SECONDS, type SpeechSettings } from '../stores/speechSettings'
import { useSpeechStore } from '../stores/speechStore'
import { SpeechNotificationSettings } from './SpeechNotificationSettings'

type PanelProps = {
  settings: SpeechSettings
  updateSettings: (patch: Partial<SpeechSettings>) => void
}

function Choices<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: Record<T, string>
  onChange: (value: T) => void
}) {
  const items = Object.entries(options) as Array<[T, string]>
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next)
      }}
    >
      <SelectTrigger aria-label={label}>
        <SelectValue>{options[value]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {items.map(([key, text]) => (
          <SelectItem
            key={key}
            value={key}
          >
            {text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function Conditions({
  conditions,
  change,
}: {
  conditions: SpeechCondition[]
  change: (value: SpeechCondition[]) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      {conditions.map((condition, index) => {
        const update = (patch: Partial<SpeechCondition>) =>
          change(
            conditions.map((item, position) => (position === index ? { ...item, ...patch } : item)),
          )
        return (
          <div
            key={index}
            className="flex flex-wrap items-center gap-2"
          >
            <Choices
              label="条件字段"
              value={condition.field}
              options={SPEECH_FIELDS}
              onChange={(field) => update({ field })}
            />
            <Choices
              label="匹配方式"
              value={condition.op}
              options={SPEECH_OPERATORS}
              onChange={(op) => update({ op })}
            />
            <Input
              className="w-36"
              aria-label="条件值"
              aria-invalid={condition.op === 'regex' && !isSpeechRegex(String(condition.value))}
              value={condition.value}
              onChange={(e) => update({ value: e.target.value })}
            />
            <Button
              size="icon"
              variant="ghost"
              aria-label="删除条件"
              onClick={() => change(conditions.filter((_, i) => i !== index))}
            >
              <Trash2 />
            </Button>
          </div>
        )
      })}
      <Button
        className="self-start"
        variant="outline"
        onClick={() => change([...conditions, { field: 'price', op: '>=', value: 1 }])}
      >
        <Plus /> 添加条件
      </Button>
    </div>
  )
}

export function SpeechRulesPanel({ settings, updateSettings }: PanelProps) {
  const [event, setEvent] = useState<SpeechEvent>('message')
  const { rules } = settings.templates[event]
  const saveRules = (value: SpeechRule[]) =>
    updateSettings({ templates: { ...settings.templates, [event]: { rules: value } } })
  return (
    <SectionCard title="事件模板">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <FormField label="事件">
            <Choices
              label="事件"
              value={event}
              options={SPEECH_EVENTS}
              onChange={setEvent}
            />
          </FormField>
          <SettingRow
            title="朗读此事件"
            variant="none"
          >
            <Switch
              aria-label="朗读此事件"
              checked={settings.enabledEvents[event]}
              onCheckedChange={(value) =>
                updateSettings({ enabledEvents: { ...settings.enabledEvents, [event]: value } })
              }
            />
          </SettingRow>
          <SettingRow
            title="优先播报"
            variant="none"
          >
            <Switch
              aria-label="优先播报"
              checked={settings.priorityEvents.includes(event)}
              onCheckedChange={(value) =>
                updateSettings({
                  priorityEvents: value
                    ? [...settings.priorityEvents, event]
                    : settings.priorityEvents.filter((item) => item !== event),
                })
              }
            />
          </SettingRow>
        </div>
        {rules.map((rule, index) => {
          const update = (patch: Partial<SpeechRule>) =>
            saveRules(rules.map((item, i) => (i === index ? { ...item, ...patch } : item)))
          return (
            <div
              key={`${event}-${index}`}
              className="flex flex-col gap-2 border-t pt-3"
            >
              <div className="flex items-end gap-2">
                <FormField
                  className="flex-1"
                  label={`模板 ${index + 1}`}
                >
                  <Textarea
                    aria-label={`模板 ${index + 1}`}
                    rows={2}
                    value={rule.template}
                    onChange={(e) => update({ template: e.target.value })}
                  />
                </FormField>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`删除模板 ${index + 1}`}
                  onClick={() => saveRules(rules.filter((_, i) => i !== index))}
                >
                  <Trash2 />
                </Button>
              </div>
              <div className="flex flex-wrap gap-1">
                {[
                  'name',
                  'message',
                  'price',
                  'count',
                  'gift_name',
                  'guard_level',
                  'fans_medal_level',
                ].map((token) => (
                  <Button
                    key={token}
                    variant="ghost"
                    onClick={() => update({ template: `${rule.template}{${token}}` })}
                  >{`{${token}}`}</Button>
                ))}
              </div>
              <Conditions
                conditions={rule.conditions}
                change={(conditions) => update({ conditions })}
              />
            </div>
          )
        })}
        <Button
          className="self-start"
          variant="outline"
          onClick={() => saveRules([...rules, { template: '', conditions: [] }])}
        >
          <Plus /> 添加模板
        </Button>
      </div>
    </SectionCard>
  )
}

function WordList({
  label,
  words,
  change,
}: {
  label: string
  words: string[]
  change: (words: string[]) => void
}) {
  const id = useId()
  return (
    <FormField
      label={label}
      htmlFor={id}
    >
      <Textarea
        id={id}
        rows={2}
        value={words.join('\n')}
        onChange={(e) => change(e.target.value.split(/\r?\n|[,，]/))}
        onBlur={() => change(words.map((word) => word.trim()).filter(Boolean))}
      />
    </FormField>
  )
}

const strategies = { 'drop-oldest': '移出最早等待项', 'reject-new': '拒绝新项' } as const

export function SpeechFilterPanel(props: PanelProps) {
  const { settings, updateSettings } = props
  const numericFields = [
    ['minGiftPrice', '礼物最低金额（元）', 0, 10_000],
    ['combineGiftDelay', '礼物合并间隔（秒，0 不合并）', 0, MAX_GIFT_COMBINE_SECONDS],
    ['maxTextLength', '最大播报字数（0 不限）', 0, 1000],
    ['antiSpamInterval', '同用户间隔（秒）', 0, 300],
    ['maxQueueSize', '待播上限', 1, 200],
  ] as const
  return (
    <SectionCard title="过滤与队列规则">
      <div className="flex flex-col gap-3">
        <WordList
          label="用户黑名单"
          words={settings.blacklistUsers}
          change={(blacklistUsers) => updateSettings({ blacklistUsers })}
        />
        <WordList
          label="关键词黑名单"
          words={settings.blacklistKeywords}
          change={(blacklistKeywords) => updateSettings({ blacklistKeywords })}
        />
        <div className="grid grid-cols-2 gap-3">
          {numericFields.map(([key, label, min, max]) => (
            <FormField
              key={key}
              label={label}
              htmlFor={`speech-${key}`}
            >
              <NumberField
                id={`speech-${key}`}
                min={min}
                max={max}
                value={settings[key]}
                onValueChange={(value) => {
                  if (value !== null) updateSettings({ [key]: Math.max(min, Math.min(max, value)) })
                }}
              />
            </FormField>
          ))}
        </div>
        <SettingRow title="相同内容去重">
          <Switch
            aria-label="相同内容去重"
            checked={settings.deduplicateIdentical}
            onCheckedChange={(deduplicateIdentical) => updateSettings({ deduplicateIdentical })}
          />
        </SettingRow>
        <FormField label="队列满时">
          <Choices
            label="队列满时"
            value={settings.queueFullStrategy}
            options={strategies}
            onChange={(queueFullStrategy) => updateSettings({ queueFullStrategy })}
          />
        </FormField>
        <SpeechNotificationSettings
          settings={settings.notificationSound}
          onChange={(notificationSound) => updateSettings({ notificationSound })}
        />
        <Replacements {...props} />
      </div>
    </SectionCard>
  )
}

function Replacements({ settings: { textReplacements }, updateSettings }: PanelProps) {
  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <h3 className="text-sm font-medium">文本替换</h3>
      {textReplacements.map((rule, index) => {
        const update = (patch: Partial<typeof rule>) =>
          updateSettings({
            textReplacements: textReplacements.map((item, i) =>
              i === index ? { ...item, ...patch } : item,
            ),
          })
        return (
          <div
            key={index}
            className="flex flex-wrap items-center gap-2"
          >
            <Input
              className="min-w-24 flex-1"
              aria-label="匹配文本"
              placeholder="匹配文本"
              aria-invalid={rule.isRegex && !isSpeechRegex(rule.pattern)}
              value={rule.pattern}
              onChange={(e) => update({ pattern: e.target.value })}
            />
            <Input
              className="min-w-24 flex-1"
              aria-label="替换文本"
              placeholder="替换文本"
              value={rule.replacement}
              onChange={(e) => update({ replacement: e.target.value })}
            />
            <SettingRow
              title="正则"
              variant="none"
            >
              <Switch
                aria-label="正则替换"
                checked={rule.isRegex}
                onCheckedChange={(isRegex) => update({ isRegex })}
              />
            </SettingRow>
            <Button
              size="icon"
              variant="ghost"
              aria-label="删除替换"
              onClick={() =>
                updateSettings({ textReplacements: textReplacements.filter((_, i) => i !== index) })
              }
            >
              <Trash2 />
            </Button>
          </div>
        )
      })}
      <Button
        className="self-start"
        variant="outline"
        onClick={() =>
          updateSettings({
            textReplacements: [
              ...textReplacements,
              { pattern: '', replacement: '', isRegex: false },
            ],
          })
        }
      >
        <Plus /> 添加替换
      </Button>
    </div>
  )
}

export function SpeechQueuePanel() {
  const {
    queue,
    history,
    speakingText,
    isPaused,
    togglePause,
    skipCurrent,
    stopAndClear,
    prioritize,
    remove,
  } = useSpeechStore((state) => state)
  return (
    <SectionCard title={`待播队列 (${queue.length})`}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={togglePause}
          >
            {isPaused ? <Play /> : <Pause />}
            {isPaused ? '恢复' : '暂停'}
          </Button>
          <Button
            variant="outline"
            disabled={!speakingText}
            onClick={skipCurrent}
          >
            <SkipForward /> 跳过
          </Button>
          <Button
            variant="outline"
            disabled={!speakingText && !queue.length}
            onClick={stopAndClear}
          >
            <Square /> 清空停播
          </Button>
        </div>
        {speakingText && (
          <p className="break-words border-l-2 border-primary pl-2 text-sm">
            正在朗读：{speakingText}
          </p>
        )}
        {queue.length ? (
          <ol
            aria-label="待播列表"
            className="max-h-64 divide-y overflow-y-auto"
          >
            {queue.map(({ id, text }, index) => (
              <li
                key={id}
                className="flex items-center gap-1 py-1"
              >
                <span className="min-w-0 flex-1 break-words text-sm">{text}</span>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={index === 0}
                  aria-label={`置顶 ${text}`}
                  onClick={() => prioritize(id)}
                >
                  <ArrowUpToLine />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`移除 ${text}`}
                  onClick={() => remove(id)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ol>
        ) : (
          <Empty description="暂无待播" />
        )}
        <h3 className="border-t pt-3 text-sm font-medium">处理记录</h3>
        {history.length ? (
          <ul
            aria-label="处理记录"
            className="max-h-64 divide-y overflow-y-auto"
          >
            {history.map(({ id, text, reason }) => (
              <li
                key={id}
                className="flex flex-col gap-1 break-words py-2 text-sm"
              >
                <span>{text}</span>
                <span className="text-muted-foreground">{reason ?? '已播报'}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty description="暂无记录" />
        )}
      </div>
    </SectionCard>
  )
}
