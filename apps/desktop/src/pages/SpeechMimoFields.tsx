import { useQuery } from '@tanstack/react-query'
import {
  fetchMimoCustomVoices,
  fetchTtsVoiceCatalog,
  previewMimoCustomVoice,
  removeMimoCustomVoice,
  saveMimoCustomVoice,
} from '@vtsuru/api'
import { DEFAULT_MIMO_TTS, type MimoTtsSettings } from '@vtsuru/shared'
import {
  Button,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  MimoVoiceManager,
} from '@vtsuru/ui'

import { useDesktopAuth } from '../stores/desktopAuthStore'

interface Props {
  settings: MimoTtsSettings
  onChange: (patch: Partial<MimoTtsSettings>) => void
}

export function SpeechMimoFields({ settings, onChange }: Props) {
  const accountId = useDesktopAuth((state) => (state.isDemoMode ? undefined : state.account?.id))
  const presets = useQuery({
    queryKey: ['desktop-tts-voices', 'mimo'],
    queryFn: ({ signal }) => fetchTtsVoiceCatalog('mimo', undefined, signal),
    staleTime: 5 * 60_000,
    retry: false,
  })
  const custom = useQuery({
    queryKey: ['speech', 'mimo-custom-voices', accountId],
    queryFn: ({ signal }) => fetchMimoCustomVoices(signal),
    enabled: accountId !== undefined,
    staleTime: 60_000,
    retry: false,
  })
  const items = {
    [DEFAULT_MIMO_TTS.mimoVoice]: DEFAULT_MIMO_TTS.mimoVoice,
    ...Object.fromEntries(presets.data?.map(({ id, name }) => [id, name]) ?? []),
    ...Object.fromEntries(
      custom.data?.map(({ id, name }) => [`custom:${id}`, `[自定义] ${name}`]) ?? [],
    ),
  }
  items[settings.mimoVoice] ??= settings.mimoVoice

  const customVoices = custom.data ?? []

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="音色">
          <Select
            items={items}
            value={settings.mimoVoice}
            onValueChange={(mimoVoice) => {
              if (mimoVoice !== null) onChange({ mimoVoice })
            }}
          >
            <SelectTrigger
              aria-label="音色"
              className="w-full"
            >
              <SelectValue />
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
        {!settings.mimoVoice.startsWith('custom:') && (
          <FormField label="风格标签">
            <Input
              aria-label="风格标签"
              value={settings.mimoStyleTag}
              placeholder="例如：<开心>"
              onChange={(e) => onChange({ mimoStyleTag: e.target.value })}
            />
          </FormField>
        )}
        <FormField label="MiMo API Key">
          <Input
            aria-label="MiMo API Key"
            type="password"
            autoComplete="off"
            placeholder="留空时使用 VTsuru 托管"
            value={settings.mimoApiKey}
            onChange={(e) => onChange({ mimoApiKey: e.target.value })}
          />
        </FormField>
        {(presets.isError || custom.isError) && (
          <div
            className="flex items-center gap-2 sm:col-span-2"
            role="alert"
          >
            <span className="text-muted-foreground">音色目录读取失败</span>
            <Button
              variant="outline"
              onClick={() => {
                if (presets.isError) void presets.refetch()
                if (custom.isError) void custom.refetch()
              }}
            >
              重新读取
            </Button>
          </div>
        )}
      </div>
      <MimoVoiceManager
        voices={customVoices}
        value={settings.mimoVoice}
        disabled={accountId === undefined}
        onSelect={(mimoVoice) => onChange({ mimoVoice })}
        save={async (draft, id) => {
          await saveMimoCustomVoice(draft, id)
          await custom.refetch()
        }}
        remove={async (id) => {
          await removeMimoCustomVoice(id)
          if (settings.mimoVoice === `custom:${id}`)
            onChange({ mimoVoice: DEFAULT_MIMO_TTS.mimoVoice })
          await custom.refetch()
        }}
        preview={(text, draft, signal) =>
          previewMimoCustomVoice(text, draft, { apiKey: settings.mimoApiKey, signal })
        }
      />
    </div>
  )
}
