import { FormField, NumberField, SettingRow, Switch, Textarea } from '@vtsuru/ui'
import { useId } from 'react'

import { SectionCard } from '../components/SectionCard'
import {
  MAX_BROADCAST_MINUTES,
  MIN_BROADCAST_MINUTES,
  type SpeechSettings,
} from '../stores/speechSettings'

type BroadcastSettings = SpeechSettings['timedBroadcast']

export function SpeechBroadcastPanel({
  settings,
  onChange,
}: {
  settings: BroadcastSettings
  onChange: (settings: BroadcastSettings) => void
}) {
  const intervalId = useId()
  const linesId = useId()
  return (
    <SectionCard title="定时播报">
      <div className="flex flex-col gap-3">
        <SettingRow title="启用定时播报">
          <Switch
            aria-label="启用定时播报"
            checked={settings.enabled}
            onCheckedChange={(enabled) => onChange({ ...settings, enabled })}
          />
        </SettingRow>
        <FormField
          label="播报间隔（分钟）"
          htmlFor={intervalId}
        >
          <NumberField
            id={intervalId}
            min={MIN_BROADCAST_MINUTES}
            max={MAX_BROADCAST_MINUTES}
            value={settings.intervalMinutes}
            onValueChange={(value) => {
              if (value !== null)
                onChange({
                  ...settings,
                  intervalMinutes: Math.min(
                    MAX_BROADCAST_MINUTES,
                    Math.max(MIN_BROADCAST_MINUTES, Math.round(value)),
                  ),
                })
            }}
          />
        </FormField>
        <FormField
          label="播报文案（每行一条）"
          htmlFor={linesId}
        >
          <Textarea
            id={linesId}
            rows={5}
            value={settings.texts.join('\n')}
            onChange={(event) => onChange({ ...settings, texts: event.target.value.split('\n') })}
          />
        </FormField>
      </div>
    </SectionCard>
  )
}
