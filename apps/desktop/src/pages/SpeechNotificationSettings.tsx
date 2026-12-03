import { Button, FormField, NumberField, SettingRow, Switch } from '@vtsuru/ui'
import { Volume2 } from 'lucide-react'
import { useId } from 'react'

import { SPEECH_EVENTS, type SpeechEvent } from '../stores/speechRules'
import type { SpeechSettings } from '../stores/speechSettings'
import { playNotificationSound } from '../tauri/notifications'

type NotificationSettings = SpeechSettings['notificationSound']

export function SpeechNotificationSettings({
  settings,
  onChange,
}: {
  settings: NotificationSettings
  onChange: (settings: NotificationSettings) => void
}) {
  const volumeId = useId()
  const entries = Object.entries(SPEECH_EVENTS) as Array<[SpeechEvent, string]>
  const { enabled, events, volume } = settings
  return (
    <div className="flex flex-col gap-3 border-t pt-3">
      <SettingRow title="播报提示音">
        <Switch
          aria-label="播报提示音"
          checked={enabled}
          onCheckedChange={(value) => onChange({ ...settings, enabled: value })}
        />
      </SettingRow>
      {enabled && (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            {entries.map(([event, label]) => (
              <SettingRow
                key={event}
                title={label}
              >
                <Switch
                  aria-label={`${label}提示音`}
                  checked={events.includes(event)}
                  onCheckedChange={(checked) =>
                    onChange({
                      ...settings,
                      events: checked
                        ? [...events, event]
                        : events.filter((value) => value !== event),
                    })
                  }
                />
              </SettingRow>
            ))}
          </div>
          <div className="flex items-end gap-2">
            <FormField
              label="提示音音量（%）"
              htmlFor={volumeId}
            >
              <NumberField
                id={volumeId}
                min={0}
                max={100}
                value={Math.round(volume * 100)}
                onValueChange={(value) => {
                  if (value !== null)
                    onChange({ ...settings, volume: Math.min(100, Math.max(0, value)) / 100 })
                }}
              />
            </FormField>
            <Button
              variant="outline"
              disabled={volume === 0}
              onClick={() => playNotificationSound('chime', volume)}
            >
              <Volume2 /> 试听提示音
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
