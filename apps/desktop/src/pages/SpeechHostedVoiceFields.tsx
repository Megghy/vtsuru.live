import { useQuery } from '@tanstack/react-query'
import { fetchTtsVoiceCatalog, type HostedSpeechProvider } from '@vtsuru/api'
import {
  Alert,
  AlertDescription,
  Button,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@vtsuru/ui'

import type { SpeechSettings } from '../stores/speechSettings'

interface Props {
  provider: HostedSpeechProvider
  settings: SpeechSettings
  updateSettings: (patch: Partial<SpeechSettings>) => void
}

export function SpeechHostedVoiceFields({ provider, settings, updateSettings }: Props) {
  const cfg = settings.hostedVoices[provider]
  const catalog = useQuery({
    queryKey: ['desktop-tts-voices', provider],
    queryFn: ({ signal }) => fetchTtsVoiceCatalog(provider, undefined, signal),
    staleTime: 5 * 60_000,
    retry: false,
  })
  const voices = catalog.data ?? []
  const items = Object.fromEntries(
    voices.map(({ id, name, language }) => [id, language ? `${name} · ${language}` : name]),
  )
  if (cfg.voice) items[cfg.voice] ??= cfg.voice

  function update(patch: Partial<typeof cfg>) {
    updateSettings({ hostedVoices: { ...settings.hostedVoices, [provider]: { ...cfg, ...patch } } })
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <FormField label="音色">
        <Select
          items={items}
          value={cfg.voice}
          onValueChange={(voice) => {
            if (voice === null) return
            const locale = voices.find(({ id }) => id === voice)?.language
            update(provider === 'azure' && locale ? { voice, language: locale } : { voice })
          }}
        >
          <SelectTrigger
            aria-label="音色"
            className="w-full"
          >
            <SelectValue placeholder={catalog.isPending ? '正在读取音色' : '选择音色'} />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(items).map(([id, label]) => (
              <SelectItem
                key={id}
                value={id}
              >
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      {provider !== 'qwen-tts' && (
        <FormField label="语言代码">
          <Input
            aria-label="语言代码"
            value={cfg.language}
            onChange={(e) => update({ language: e.target.value })}
          />
        </FormField>
      )}
      {catalog.isError && (
        <Alert className="sm:col-span-2">
          <AlertDescription className="flex flex-wrap items-center gap-2">
            音色目录读取失败，仍可使用已选音色。
            <Button
              variant="outline"
              onClick={() => void catalog.refetch()}
            >
              重新读取
            </Button>
          </AlertDescription>
        </Alert>
      )}
    </div>
  )
}
