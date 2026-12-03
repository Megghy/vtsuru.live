import { useQuery } from '@tanstack/react-query'
import {
  Button,
  FormField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
} from '@vtsuru/ui'
import { RefreshCw } from 'lucide-react'
import { useEffect, useId } from 'react'

const defaultOutput = { value: 'default', label: '跟随系统默认输出' }

export function SpeechAudioOutputField({
  value,
  onChange,
}: {
  value: string
  onChange: (deviceId: string) => void
}) {
  const fieldId = useId()
  const mediaDevices = navigator.mediaDevices
  const supported = Boolean(mediaDevices && HTMLMediaElement.prototype.setSinkId)
  const devices = useQuery({
    queryKey: ['desktop', 'audio-outputs'],
    queryFn: async () => {
      const outputs = await mediaDevices.enumerateDevices()
      return outputs
        .filter(
          ({ kind, deviceId }) => kind === 'audiooutput' && deviceId && deviceId !== 'default',
        )
        .map(({ deviceId, label }, index) => ({
          value: deviceId,
          label: label || `输出设备 ${index + 1}`,
        }))
    },
    enabled: supported,
    retry: false,
  })
  const { refetch } = devices
  useEffect(() => {
    if (!supported) return
    const refresh = () => void refetch()
    mediaDevices.addEventListener('devicechange', refresh)
    return () => mediaDevices.removeEventListener('devicechange', refresh)
  }, [mediaDevices, refetch, supported])

  const outputs = [defaultOutput, ...(devices.data ?? [])]
  if (!outputs.some((output) => output.value === value)) {
    outputs.push({ value, label: devices.isSuccess ? '已选设备不可用' : '已选设备' })
  }
  return (
    <FormField
      label="音频输出设备"
      htmlFor={fieldId}
      description={supported ? undefined : '当前环境仅支持系统默认输出'}
      error={devices.isError ? '无法读取音频输出设备' : undefined}
    >
      <div className="flex gap-2">
        <Select
          items={outputs}
          value={value}
          onValueChange={(id) => {
            if (id !== null) onChange(id)
          }}
          disabled={!supported && value === defaultOutput.value}
        >
          <SelectTrigger
            id={fieldId}
            className="w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {outputs.map(({ value: id, label }) => (
              <SelectItem
                key={id}
                value={id}
              >
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {supported && (
          <SimpleTooltip content="刷新设备">
            <Button
              aria-label="刷新设备"
              variant="outline"
              size="icon"
              disabled={devices.isFetching}
              onClick={() => void refetch()}
            >
              <RefreshCw />
            </Button>
          </SimpleTooltip>
        )}
      </div>
    </FormField>
  )
}
