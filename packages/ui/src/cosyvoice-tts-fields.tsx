import {
  COSYVOICE_LANGUAGE_HINTS,
  COSYVOICE_MODELS,
  COSYVOICE_SYSTEM_VOICES,
  type CosyVoiceOption,
  type CosyVoiceSettings,
} from '@vtsuru/shared'
import { useState } from 'react'
import { toast } from 'sonner'

import { FormField } from './form-field'
import { Button } from './primitives/button'
import { Input } from './primitives/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './primitives/select'

function ChoiceField({
  label,
  items,
  value,
  onChange,
  description,
}: {
  label: string
  items: CosyVoiceOption[]
  value: string
  onChange: (value: string) => void
  description?: string
}) {
  return (
    <FormField
      label={label}
      description={description}
    >
      <Select
        value={value}
        items={items}
        onValueChange={(next) => {
          if (next !== null) onChange(next)
        }}
      >
        <SelectTrigger
          className="w-full"
          aria-label={label}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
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

export function CosyVoiceTtsFields({
  settings,
  onChange,
  listCustomVoices,
}: {
  settings: CosyVoiceSettings
  onChange: (patch: Partial<CosyVoiceSettings>) => void
  listCustomVoices: (key: string) => Promise<CosyVoiceOption[]>
}) {
  const [syncing, setSyncing] = useState(false)
  const key = settings.apiKey.trim()
  const models = COSYVOICE_MODELS.map(({ label, value, price }) => ({
    label: `${label} (${price})`,
    value,
  }))
  const languages = COSYVOICE_LANGUAGE_HINTS.map((hint) => ({
    ...hint,
    value: hint.value || '__auto__',
  }))
  const voices = [
    ...COSYVOICE_SYSTEM_VOICES,
    ...settings.customVoices.map((voice) => ({ ...voice, label: `[自定义] ${voice.label}` })),
  ]
  if (settings.voice && !voices.some(({ value }) => value === settings.voice)) {
    voices.push({ value: settings.voice, label: settings.voice })
  }

  async function syncVoices() {
    setSyncing(true)
    try {
      const customVoices = await listCustomVoices(key)
      onChange({ customVoices })
      toast.success(`已拉取 ${customVoices.length} 个自定义音色`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '拉取自定义音色失败')
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <ChoiceField
        label="CosyVoice 模型"
        items={models}
        value={settings.model}
        onChange={(model) => onChange({ model })}
      />
      <ChoiceField
        label="语言提示"
        items={languages}
        value={settings.languageHint || '__auto__'}
        onChange={(value) => onChange({ languageHint: value === '__auto__' ? '' : value })}
      />
      <ChoiceField
        label="音色选择"
        description={
          COSYVOICE_MODELS.find(({ value }) => value === settings.model)?.customVoiceOnly
            ? '此模型需要 DashScope API Key 和自定义音色。'
            : undefined
        }
        items={voices}
        value={settings.voice}
        onChange={(voice) => onChange({ voice })}
      />
      <FormField label="阿里云 DashScope API Key">
        <div className="flex gap-2">
          <Input
            className="min-w-0"
            aria-label="阿里云 DashScope API Key"
            type="password"
            autoComplete="off"
            placeholder="留空时使用 VTsuru 托管"
            value={settings.apiKey}
            disabled={syncing}
            onChange={(e) => onChange({ apiKey: e.target.value })}
          />
          <Button
            variant="outline"
            disabled={!key || syncing}
            onClick={() => void syncVoices()}
          >
            {syncing ? '拉取中' : '拉取复刻音色'}
          </Button>
        </div>
      </FormField>
    </div>
  )
}
