import {
  DEFAULT_OPENAI_TTS,
  OPENAI_TTS_FORMATS,
  OPENAI_TTS_VOICES,
  type OpenAiTtsSettings,
} from '@vtsuru/shared'

import { FormField } from './form-field'
import { Button } from './primitives/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './primitives/dropdown-menu'
import { Input } from './primitives/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './primitives/select'

interface Props {
  settings: OpenAiTtsSettings
  onChange: (patch: Partial<OpenAiTtsSettings>) => void
}

export function OpenAiTtsFields({ settings, onChange }: Props) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <FormField label="服务地址">
        <Input
          aria-label="服务地址"
          value={settings.baseUrl}
          placeholder={DEFAULT_OPENAI_TTS.baseUrl}
          onChange={(e) => onChange({ baseUrl: e.target.value })}
        />
      </FormField>
      <FormField
        label="API Key"
        required
      >
        <Input
          aria-label="API Key"
          type="password"
          autoComplete="off"
          value={settings.apiKey}
          onChange={(e) => onChange({ apiKey: e.target.value })}
        />
      </FormField>
      <FormField label="模型">
        <Input
          aria-label="模型"
          value={settings.model}
          placeholder={DEFAULT_OPENAI_TTS.model}
          onChange={(e) => onChange({ model: e.target.value })}
        />
      </FormField>
      <FormField label="音色">
        <div className="flex gap-2">
          <Input
            className="min-w-0"
            aria-label="音色"
            value={settings.voice}
            placeholder={DEFAULT_OPENAI_TTS.voice}
            onChange={(e) => onChange({ voice: e.target.value })}
          />
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" />}>
              预设音色
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {OPENAI_TTS_VOICES.map((voice) => (
                <DropdownMenuItem
                  key={voice}
                  onClick={() => onChange({ voice })}
                >
                  {voice}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </FormField>
      <FormField label="音频格式">
        <Select
          value={settings.format}
          onValueChange={(format) => {
            if (format !== null) onChange({ format })
          }}
        >
          <SelectTrigger
            aria-label="音频格式"
            className="w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {OPENAI_TTS_FORMATS.map((format) => (
              <SelectItem
                key={format}
                value={format}
              >
                {format.toUpperCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
    </div>
  )
}
