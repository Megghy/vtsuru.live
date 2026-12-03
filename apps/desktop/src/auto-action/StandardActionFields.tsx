import {
  ColorPicker,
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
import { useId } from 'react'

import { ActionType, type ActionConfig } from './types'

type ConfigKey<T> = {
  [K in keyof ActionConfig]-?: NonNullable<ActionConfig[K]> extends T ? K : never
}[keyof ActionConfig]

type Field =
  | {
      kind: 'text' | 'multiline' | 'color'
      key: ConfigKey<string>
      label: string
      placeholder?: string
    }
  | {
      kind: 'number'
      key: ConfigKey<number>
      label: string
      initial?: number
      min?: number
      max?: number
      step?: number
    }
  | { kind: 'switch'; key: ConfigKey<boolean>; label: string; initial?: boolean }
  | {
      kind: 'select'
      key: ConfigKey<string>
      label: string
      options: ReadonlyArray<readonly [string, string]>
      initial: string
    }

const fieldsByAction: Partial<Record<ActionType, readonly Field[]>> = {
  [ActionType.SEND_NOTIFICATION]: [
    { kind: 'text', key: 'notificationTitle', label: '通知标题' },
    { kind: 'switch', key: 'notificationShowDesktop', label: '发送系统通知', initial: true },
    { kind: 'switch', key: 'notificationShowToast', label: '显示应用提示', initial: true },
    {
      kind: 'select',
      key: 'notificationToastLevel',
      label: '通知级别',
      options: [
        ['info', '信息'],
        ['success', '成功'],
        ['warning', '警告'],
        ['error', '错误'],
      ],
      initial: 'info',
    },
    { kind: 'switch', key: 'notificationPlaySound', label: '播放提示音' },
    {
      kind: 'select',
      key: 'notificationSoundPreset',
      label: '提示音',
      options: [
        ['chime', '铃声'],
        ['alert', '警报'],
        ['soft', '轻响'],
      ],
      initial: 'chime',
    },
  ],
  [ActionType.SEND_WEBHOOK]: [
    {
      kind: 'text',
      key: 'webhookUrl',
      label: 'Webhook URL',
      placeholder: 'https://example.com/hook',
    },
    {
      kind: 'select',
      key: 'webhookMethod',
      label: 'HTTP 方法',
      options: [
        ['POST', 'POST'],
        ['PUT', 'PUT'],
      ],
      initial: 'POST',
    },
    { kind: 'multiline', key: 'webhookHeadersJson', label: '请求头 JSON' },
    { kind: 'multiline', key: 'webhookBodyTemplate', label: '请求体模板' },
  ],
  [ActionType.PLAY_AUDIO]: [
    { kind: 'text', key: 'audioSource', label: '音频地址' },
    { kind: 'number', key: 'audioVolume', label: '音量', initial: 0.8, min: 0, max: 1, step: 0.05 },
    { kind: 'switch', key: 'audioWaitForEnd', label: '等待播放结束' },
  ],
  [ActionType.PNGTUBER_EXPRESSION]: [
    { kind: 'text', key: 'pngtuberExpressionId', label: 'PNGtuber 表情 ID' },
    {
      kind: 'number',
      key: 'pngtuberDurationMs',
      label: '持续时间（毫秒）',
      initial: 5000,
      min: 0,
      step: 100,
    },
  ],
  [ActionType.VTS_HOTKEY]: [{ kind: 'text', key: 'vtsHotkeyId', label: 'VTS 热键 ID' }],
  [ActionType.VTS_EXPRESSION]: [
    { kind: 'text', key: 'vtsExpressionFile', label: 'VTS 表情文件' },
    { kind: 'switch', key: 'vtsExpressionActive', label: '启用表情', initial: true },
  ],
  [ActionType.VTS_PRESET]: [{ kind: 'text', key: 'vtsPresetId', label: 'VTS 预设 ID' }],
  [ActionType.VTS_MACRO]: [{ kind: 'text', key: 'vtsMacroId', label: 'VTS 宏 ID' }],
  [ActionType.VTS_DROP_ITEM]: [
    { kind: 'text', key: 'vtsItemFileName', label: '道具文件' },
    { kind: 'switch', key: 'vtsItemRandomX', label: '随机横向位置' },
    { kind: 'number', key: 'vtsItemDropX', label: '横向位置', min: -1, max: 1, step: 0.1 },
    { kind: 'number', key: 'vtsItemDropSize', label: '道具尺寸', min: 0, step: 0.1 },
  ],
  [ActionType.VTS_PARAM_ADD]: [
    { kind: 'text', key: 'vtsParamId', label: 'VTS 参数 ID' },
    {
      kind: 'select',
      key: 'vtsParamMode',
      label: '注入方式',
      options: [
        ['add', '增加'],
        ['set', '覆盖'],
      ],
      initial: 'add',
    },
    { kind: 'number', key: 'vtsParamValue', label: '参数值', initial: 1, step: 0.1 },
    {
      kind: 'number',
      key: 'vtsParamWeight',
      label: '权重',
      initial: 1,
      min: 0,
      max: 1,
      step: 0.05,
    },
  ],
  [ActionType.VTS_COLOR_TINT]: [
    { kind: 'color', key: 'vtsTintColor', label: '模型色调' },
    { kind: 'switch', key: 'vtsTintRainbow', label: '彩虹着色' },
    { kind: 'switch', key: 'vtsTintReset', label: '还原模型颜色' },
  ],
  [ActionType.OBS_SWITCH_SCENE]: [{ kind: 'text', key: 'obsSceneName', label: 'OBS 场景名' }],
  [ActionType.OBS_SCENE_SWITCH]: [
    { kind: 'number', key: 'obsSceneProjectId', label: '云端场景项目 ID', min: 1 },
    { kind: 'text', key: 'obsSubSceneId', label: '子场景 ID' },
  ],
  [ActionType.OBS_SOURCE_VISIBLE]: [
    { kind: 'text', key: 'obsSceneName', label: 'OBS 场景名', placeholder: '留空使用当前场景' },
    { kind: 'text', key: 'obsSourceName', label: 'OBS 源名称' },
    { kind: 'switch', key: 'obsSourceVisible', label: '显示来源', initial: true },
  ],
  [ActionType.BAN_USER]: [
    { kind: 'number', key: 'banHours', label: '禁言时长（小时）', initial: 1, min: -1, max: 720 },
    { kind: 'switch', key: 'banSkipGuard', label: '保护大航海用户', initial: true },
  ],
  [ActionType.SAVE_STREAM_CLIP]: [
    { kind: 'text', key: 'clipLabel', label: '切片名称' },
    { kind: 'number', key: 'clipDurationSeconds', label: '切片时长（秒）', min: 1 },
  ],
}

function ActionSetting({
  field,
  config,
  onChange,
}: {
  field: Field
  config: ActionConfig
  onChange: (patch: Partial<ActionConfig>) => void
}) {
  const id = useId()
  switch (field.kind) {
    case 'text':
      return (
        <FormField
          label={field.label}
          htmlFor={id}
        >
          <Input
            id={id}
            value={config[field.key] ?? ''}
            placeholder={field.placeholder}
            onChange={(event) => onChange({ [field.key]: event.target.value })}
          />
        </FormField>
      )
    case 'multiline':
      return (
        <FormField
          label={field.label}
          htmlFor={id}
        >
          <Textarea
            id={id}
            rows={3}
            value={config[field.key] ?? ''}
            onChange={(event) => onChange({ [field.key]: event.target.value })}
          />
        </FormField>
      )
    case 'color':
      return (
        <FormField label={field.label}>
          <ColorPicker
            value={config[field.key] ?? '#ffffff'}
            onChange={(value) => onChange({ [field.key]: value })}
          />
        </FormField>
      )
    case 'number':
      return (
        <FormField label={field.label}>
          <NumberField
            aria-label={field.label}
            min={field.min}
            max={field.max}
            step={field.step}
            value={config[field.key] ?? field.initial ?? null}
            onValueChange={(value) => onChange({ [field.key]: value ?? undefined })}
          />
        </FormField>
      )
    case 'switch':
      return (
        <SettingRow
          title={field.label}
          variant="line"
        >
          <Switch
            aria-label={field.label}
            checked={config[field.key] ?? field.initial ?? false}
            onCheckedChange={(value) => onChange({ [field.key]: value })}
          />
        </SettingRow>
      )
    case 'select':
      return (
        <FormField label={field.label}>
          <Select
            value={config[field.key] || field.initial}
            onValueChange={(value) => {
              if (value !== null) onChange({ [field.key]: value })
            }}
          >
            <SelectTrigger aria-label={field.label}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {field.options.map(([key, label]) => (
                <SelectItem
                  key={key}
                  value={key}
                >
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      )
  }
}

export function StandardActionFields({
  type,
  config,
  onChange,
}: {
  type: ActionType
  config: ActionConfig
  onChange: (patch: Partial<ActionConfig>) => void
}) {
  return (fieldsByAction[type] ?? []).map((field) => (
    <ActionSetting
      key={field.key}
      field={field}
      config={config}
      onChange={onChange}
    />
  ))
}
