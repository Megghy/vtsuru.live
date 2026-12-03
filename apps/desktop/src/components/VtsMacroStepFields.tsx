import {
  Button,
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
  toast,
} from '@vtsuru/ui'
import { FolderOpen, Volume2 } from 'lucide-react'
import { useId, useRef, useEffect } from 'react'

import { pickVtsMacroAudio } from '../stores/vtsMacroAudioSource'
import { playVtsMacroAudio } from '../stores/vtsMacroRuntime'
import type { VtsMacroStep } from '../stores/vtsMacros'
import { useVtsStore } from '../stores/vtsStore'
import { isTauriRuntime } from '../tauri/runtime'

type Choice = { value: string; label: string }

export function MacroChoice({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value?: string
  options: readonly Choice[]
  onChange: (value: string) => void
}) {
  const entries =
    value && !options.some((item) => item.value === value)
      ? [...options, { value, label: value }]
      : options
  return (
    <FormField label={label}>
      <Select
        value={value || null}
        onValueChange={(next) => {
          if (next) onChange(next)
        }}
      >
        <SelectTrigger aria-label={label}>
          <SelectValue placeholder="请选择" />
        </SelectTrigger>
        <SelectContent>
          {entries.map((item) => (
            <SelectItem
              key={item.value}
              value={item.value}
            >
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  )
}

function TextField({
  label,
  value,
  onChange,
}: {
  label: string
  value?: string
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <FormField
      label={label}
      htmlFor={id}
    >
      <Input
        id={id}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
      />
    </FormField>
  )
}

function Target(props: Parameters<typeof MacroChoice>[0]) {
  return props.options.length ? <MacroChoice {...props} /> : <TextField {...props} />
}

function Numeric({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string
  value: number
  min?: number
  max?: number
  step: number
  onChange: (value: number) => void
}) {
  const id = useId()
  return (
    <FormField
      label={label}
      htmlFor={id}
    >
      <NumberField
        id={id}
        value={value}
        min={min}
        max={max}
        step={step}
        onValueChange={(next) => {
          if (next !== null) onChange(next)
        }}
      />
    </FormField>
  )
}

function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <SettingRow
      title={label}
      variant="compact"
    >
      <Switch
        aria-label={label}
        checked={checked}
        onCheckedChange={onChange}
      />
    </SettingRow>
  )
}

type Props = { step: VtsMacroStep; patch: (value: Partial<VtsMacroStep>) => void }

function AudioFields({ step, patch }: Props) {
  const preview = useRef<AbortController | null>(null)
  useEffect(() => () => preview.current?.abort(), [])
  function listen() {
    preview.current?.abort()
    const controller = new AbortController()
    preview.current = controller
    void playVtsMacroAudio(step.url!, step.volume ?? 0.8, true, controller.signal).catch(
      (error: unknown) => {
        if (!controller.signal.aborted) toast.error('试听失败', { description: String(error) })
      },
    )
  }
  async function pickFile() {
    try {
      const url = await pickVtsMacroAudio()
      if (url) patch({ url })
    } catch (error) {
      toast.error('选择音效失败', { description: String(error) })
    }
  }
  return (
    <div className="grid gap-2">
      <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <TextField
          label="音效路径或 URL"
          value={step.url}
          onChange={(url) => patch({ url })}
        />
        <div className="flex gap-2">
          {isTauriRuntime() && (
            <Button
              variant="outline"
              onClick={() => void pickFile()}
            >
              <FolderOpen /> 本地文件
            </Button>
          )}
          <Button
            variant="outline"
            disabled={!step.url?.trim()}
            onClick={listen}
          >
            <Volume2 /> 试听
          </Button>
        </div>
      </div>
      <Numeric
        label="音量"
        value={step.volume ?? 0.8}
        min={0}
        max={1}
        step={0.05}
        onChange={(volume) => patch({ volume })}
      />
      <ToggleField
        label="等待播放结束"
        checked={step.waitForEnd ?? false}
        onChange={(waitForEnd) => patch({ waitForEnd })}
      />
    </div>
  )
}

function InjectFields({ step, patch }: Props) {
  const params = useVtsStore((state) => state.inputParameters)
  const target = params.find(({ name }) => name === step.paramId)
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Target
        label="目标参数"
        value={step.paramId}
        options={params.map(({ name }) => ({ label: name, value: name }))}
        onChange={(paramId) =>
          patch({
            paramId,
            paramValue: params.find(({ name }) => name === paramId)?.defaultValue ?? 0,
          })
        }
      />
      <MacroChoice
        label="注入方式"
        value={step.mode ?? 'set'}
        options={[
          { value: 'set', label: '覆盖' },
          { value: 'add', label: '相加' },
        ]}
        onChange={(mode) => patch({ mode: mode === 'add' ? 'add' : 'set' })}
      />
      <Numeric
        label="参数值"
        value={step.paramValue ?? 0}
        min={target?.min}
        max={target?.max}
        step={0.05}
        onChange={(paramValue) => patch({ paramValue })}
      />
      <Numeric
        label="参数权重"
        value={step.weight ?? 1}
        min={0}
        max={1}
        step={0.05}
        onChange={(weight) => patch({ weight })}
      />
    </div>
  )
}

function StyleFields({ step, patch }: Props) {
  if (step.type === 'postProcessing') {
    const enabled = step.enabled ?? Boolean(step.postPreset)
    return (
      <div className="grid gap-2">
        <ToggleField
          label="启用滤镜"
          checked={enabled}
          onChange={(value) => patch({ enabled: value })}
        />
        {enabled && (
          <div className="grid gap-2 sm:grid-cols-2">
            <TextField
              label="预设名称"
              value={step.postPreset}
              onChange={(postPreset) => patch({ postPreset })}
            />
            <Numeric
              label="过渡时间（秒）"
              value={step.fadeTime ?? 0.3}
              min={0}
              max={5}
              step={0.1}
              onChange={(fadeTime) => patch({ fadeTime })}
            />
          </div>
        )}
      </div>
    )
  }
  const mode = step.reset ? 'reset' : step.rainbow ? 'rainbow' : 'color'
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <MacroChoice
        label="染色方式"
        value={mode}
        options={[
          { value: 'color', label: '指定颜色' },
          { value: 'rainbow', label: '彩虹循环' },
          { value: 'reset', label: '恢复原色' },
        ]}
        onChange={(next) => patch({ reset: next === 'reset', rainbow: next === 'rainbow' })}
      />
      {mode === 'color' && (
        <FormField label="颜色">
          <ColorPicker
            value={step.colorHex ?? '#ffffff'}
            onChange={(colorHex) => patch({ colorHex })}
          />
        </FormField>
      )}
    </div>
  )
}

export function VtsMacroStepFields({ step, patch }: Props) {
  const hotkeys = useVtsStore((state) => state.hotkeys)
  const expressions = useVtsStore((state) => state.expressions)
  const presets = useVtsStore((state) => state.presets)
  const accessories = useVtsStore((state) => state.accessories)
  const pranks = useVtsStore((state) => state.pranks)
  switch (step.type) {
    case 'hotkey':
      return (
        <Target
          label="目标热键"
          value={step.hotkeyId}
          options={hotkeys.map(({ hotkeyID, name }) => ({ value: hotkeyID, label: name }))}
          onChange={(hotkeyId) => patch({ hotkeyId })}
        />
      )
    case 'expression':
      return (
        <div className="grid gap-2">
          <Target
            label="目标表情"
            value={step.expressionFile}
            options={expressions.map(({ file, name }) => ({ value: file, label: name }))}
            onChange={(expressionFile) => patch({ expressionFile })}
          />
          <ToggleField
            label="开启表情"
            checked={step.expressionActive !== false}
            onChange={(expressionActive) => patch({ expressionActive })}
          />
        </div>
      )
    case 'preset':
      return (
        <Target
          label="目标机位"
          value={step.presetId}
          options={presets.map(({ id, name }) => ({ value: id, label: name }))}
          onChange={(presetId) => patch({ presetId })}
        />
      )
    case 'wait':
      return (
        <Numeric
          label="等待时长（秒）"
          value={(step.waitMs ?? 500) / 1000}
          min={0}
          max={3600}
          step={0.1}
          onChange={(seconds) => patch({ waitMs: Math.round(seconds * 1000) })}
        />
      )
    case 'injectParam':
      return (
        <InjectFields
          step={step}
          patch={patch}
        />
      )
    case 'accessory':
      return (
        <div className="grid gap-2">
          <Target
            label="目标配饰"
            value={step.accessoryId}
            options={accessories.map(({ id, name }) => ({ value: id, label: name }))}
            onChange={(accessoryId) => patch({ accessoryId })}
          />
          <ToggleField
            label="显示配饰"
            checked={step.visible !== false}
            onChange={(visible) => patch({ visible })}
          />
        </div>
      )
    case 'prank':
      return (
        <Target
          label="目标整活"
          value={step.prankId}
          options={pranks.map(({ id, name }) => ({ value: id, label: name }))}
          onChange={(prankId) => patch({ prankId })}
        />
      )
    case 'colorTint':
    case 'postProcessing':
      return (
        <StyleFields
          step={step}
          patch={patch}
        />
      )
    case 'playAudio':
      return (
        <AudioFields
          step={step}
          patch={patch}
        />
      )
    case 'clearExpressions':
      return null
  }
}
