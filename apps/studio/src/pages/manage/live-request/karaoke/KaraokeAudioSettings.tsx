import { useQuery } from '@tanstack/react-query'
import {
  Button,
  FormField,
  NumberField,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@vtsuru/ui'
import { Headphones, RefreshCw } from 'lucide-react'
import { useId, useState } from 'react'

import { supportsAudioOutput } from './audioGraph'
import type { useKaraokePlayback } from './useKaraokePlayback'

type Player = ReturnType<typeof useKaraokePlayback>

function AudioOutputPicker({
  device,
  onChange,
}: {
  device: string
  onChange: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const devices = useQuery({
    queryKey: ['karaoke', 'audio-outputs'],
    queryFn: async () =>
      (await navigator.mediaDevices.enumerateDevices()).filter(
        ({ kind, deviceId }) => kind === 'audiooutput' && deviceId && deviceId !== 'default',
      ),
    enabled: open,
    retry: false,
  })
  const choices = [
    { value: 'default', label: '系统默认' },
    ...(devices.data ?? []).map(({ deviceId, label }, i) => ({
      value: deviceId,
      label: label || `输出设备 ${i + 1}`,
    })),
  ]
  const value = device || 'default'
  if (!choices.some((choice) => choice.value === value)) choices.push({ value, label: '已选设备' })
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
    >
      <PopoverTrigger render={<Button variant="outline" />}>
        <Headphones /> 输出设备
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-2">
        <FormField
          label="伴奏输出设备"
          htmlFor={id}
        >
          <Select
            value={value}
            items={choices}
            onValueChange={(next) => {
              if (next) onChange(next === 'default' ? '' : next)
            }}
          >
            <SelectTrigger
              id={id}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {choices.map(({ value: output, label }) => (
                <SelectItem
                  key={output}
                  value={output}
                >
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        {devices.isError && (
          <p
            role="alert"
            className="text-xs text-destructive"
          >
            无法读取输出设备
          </p>
        )}
        <Button
          variant="ghost"
          disabled={devices.isFetching}
          onClick={() => void devices.refetch()}
        >
          <RefreshCw /> 刷新设备
        </Button>
      </PopoverContent>
    </Popover>
  )
}

export function KaraokeAudioSettings({ player }: { player: Player }) {
  const id = useId()
  return (
    <div className="flex flex-wrap items-end gap-2">
      <FormField
        label="升降调（半音）"
        htmlFor={id}
        description={player.processable ? undefined : '当前直链仅支持原调播放'}
      >
        <NumberField
          id={id}
          value={player.pitch}
          min={-6}
          max={6}
          step={1}
          className="w-32"
          disabled={!player.processable || player.loading}
          onValueChange={(value) => {
            if (value !== null && Math.abs(value) <= 6) void player.changePitch(value)
          }}
        />
      </FormField>
      {supportsAudioOutput && navigator.mediaDevices && (
        <AudioOutputPicker
          device={player.device}
          onChange={(device) => void player.changeDevice(device)}
        />
      )}
    </div>
  )
}
