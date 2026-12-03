import type { APIFileModel } from '@vtsuru/api/generated'
import { asRecord, numProp, strProp } from '@vtsuru/shared'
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
} from '@vtsuru/ui'
import { ImagePlus, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'

import { resolveScheduleAsset, scheduleTemplateFields } from './scheduleTemplateConfig'

type Field = (typeof scheduleTemplateFields)['pinky'][number]

interface FieldProps {
  field: Field
  value: unknown
  disabled: boolean
  onChange: (value: unknown) => void
  onUpload: (file: File) => void
}

const hexColor = /^#[\da-f]{6}$/i

function channelHex(value: number): string {
  return Math.min(255, Math.max(0, Math.round(value)))
    .toString(16)
    .padStart(2, '0')
}

function ScheduleColorField({
  label,
  initial,
  opacity,
  value,
  disabled,
  onChange,
}: {
  label: string
  initial: string
  opacity: number
  value: unknown
  disabled: boolean
  onChange: (value: unknown) => void
}) {
  const color = asRecord(value)
  const { r, g, b } = color
  const hex =
    typeof r === 'number' && typeof g === 'number' && typeof b === 'number'
      ? `#${channelHex(r)}${channelHex(g)}${channelHex(b)}`
      : initial
  const alpha = numProp(color, 'a', opacity)
  const [draftHex, setDraftHex] = useState<string | null>(null)
  const alphaId = useId()
  function commit(nextHex: string, a: number): void {
    const colorValue = Number.parseInt(nextHex.slice(1), 16)
    onChange({ r: (colorValue >> 16) & 255, g: (colorValue >> 8) & 255, b: colorValue & 255, a })
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_6rem] items-end gap-2">
      <FormField label={label}>
        <ColorPicker
          ariaLabel={label}
          value={draftHex ?? hex}
          disabled={disabled}
          onChange={(candidate) => {
            if (!hexColor.test(candidate)) {
              setDraftHex(candidate)
              return
            }
            setDraftHex(null)
            commit(candidate, alpha)
          }}
        />
      </FormField>
      <FormField
        label="不透明度"
        htmlFor={alphaId}
      >
        <NumberField
          id={alphaId}
          value={Math.round(alpha * 100)}
          min={0}
          max={100}
          disabled={disabled}
          showButtons={false}
          onValueChange={(next) => next !== null && commit(hex, next / 100)}
        />
      </FormField>
    </div>
  )
}

function ImageUpload({
  label,
  disabled,
  name,
  onUpload,
  onRemove,
}: {
  label: string
  disabled: boolean
  name?: string
  onUpload: (file: File) => void
  onRemove?: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <SettingRow
      title={label}
      description={name}
      variant="line"
    >
      <input
        ref={input}
        type="file"
        className="sr-only"
        tabIndex={-1}
        accept="image/*"
        aria-label={`${label}文件`}
        disabled={disabled}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) onUpload(file)
        }}
      />
      <Button
        variant="outline"
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        <ImagePlus />
        选择图片
      </Button>
      {onRemove && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`移除${label}`}
          disabled={disabled}
          onClick={onRemove}
        >
          <X />
        </Button>
      )}
    </SettingRow>
  )
}

const decorationProperties = [
  { key: 'x', label: '横向位置 (%)', min: 0, max: 100, initial: 50 },
  { key: 'y', label: '纵向位置 (%)', min: 0, max: 100, initial: 50 },
  { key: 'width', label: '宽度 (%)', min: 1, max: 150, initial: 20 },
  { key: 'rotation', label: '旋转 (°)', min: -360, max: 360, initial: 0 },
  { key: 'opacity', label: '不透明度 (%)', min: 0, max: 100, initial: 100 },
  { key: 'zIndex', label: '层叠顺序', min: -100, max: 100, initial: 0 },
] as const

export function appendScheduleDecoration(previous: unknown, file: APIFileModel): unknown[] {
  return [
    ...(Array.isArray(previous) ? previous : []),
    { ...file, x: 50, y: 50, width: 20, rotation: 0, opacity: 1, zIndex: 0 },
  ]
}

function ScheduleDecoration({
  image,
  disabled,
  onChange,
  onRemove,
}: {
  image: Record<string, unknown>
  disabled: boolean
  onChange: (image: Record<string, unknown>) => void
  onRemove: () => void
}) {
  const id = useId()
  const name = strProp(image, 'name', '装饰图片')
  const path = strProp(image, 'url') || strProp(image, 'path')
  return (
    <div className="space-y-2 rounded-lg border border-border p-2">
      <div className="flex items-center gap-2">
        {path && (
          <img
            src={resolveScheduleAsset(path)}
            alt=""
            className="size-8 rounded-sm object-contain"
          />
        )}
        <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`移除${name}`}
          disabled={disabled}
          onClick={onRemove}
        >
          <X />
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {decorationProperties.map(({ key, label, min, max, initial }) => {
          const scale = key === 'opacity' ? 100 : 1
          return (
            <FormField
              key={key}
              label={label}
              htmlFor={`${id}-${key}`}
            >
              <NumberField
                id={`${id}-${key}`}
                value={numProp(image, key, initial / scale) * scale}
                min={min}
                max={max}
                disabled={disabled}
                showButtons={false}
                onValueChange={(next) =>
                  next !== null && onChange({ ...image, [key]: next / scale })
                }
              />
            </FormField>
          )
        })}
      </div>
    </div>
  )
}

export function ScheduleTemplateField({ field, value, disabled, onChange, onUpload }: FieldProps) {
  const id = useId()
  const { label } = field
  switch (field.type) {
    case 'text':
      return (
        <FormField
          label={label}
          htmlFor={id}
        >
          <Input
            id={id}
            value={typeof value === 'string' ? value : field.initial}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
          />
        </FormField>
      )
    case 'switch':
      return (
        <SettingRow
          title={label}
          variant="line"
        >
          <Switch
            aria-label={label}
            checked={typeof value === 'boolean' ? value : field.initial}
            disabled={disabled}
            onCheckedChange={onChange}
          />
        </SettingRow>
      )
    case 'color':
      return (
        <ScheduleColorField
          label={label}
          initial={field.initial}
          opacity={field.opacity ?? 1}
          value={value}
          disabled={disabled}
          onChange={onChange}
        />
      )
    case 'select':
      return (
        <FormField
          label={label}
          htmlFor={id}
        >
          <Select
            items={field.options}
            value={typeof value === 'string' ? value : field.initial}
            onValueChange={onChange}
            disabled={disabled}
          >
            <SelectTrigger id={id}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {field.options.map((option) => (
                <SelectItem
                  value={option.value}
                  key={option.value}
                >
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      )
    case 'image': {
      const item = Array.isArray(value) ? asRecord(value[0]) : {}
      return (
        <ImageUpload
          label={label}
          disabled={disabled}
          name={strProp(item, 'name')}
          onUpload={onUpload}
          onRemove={item.path ? () => onChange([]) : undefined}
        />
      )
    }
    case 'decorations': {
      const images = Array.isArray(value) ? value.map(asRecord) : []
      return (
        <div className="space-y-2">
          <ImageUpload
            label={label}
            disabled={disabled}
            onUpload={onUpload}
          />
          {images.map((image, index) => (
            <ScheduleDecoration
              key={`${String(image.id ?? image.path)}:${index}`}
              image={image}
              disabled={disabled}
              onRemove={() => onChange(images.filter((_, itemIndex) => itemIndex !== index))}
              onChange={(next) => onChange(images.with(index, next))}
            />
          ))}
        </div>
      )
    }
  }
}
