import {
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@vtsuru/ui/obs-diagnostics'
import { useId } from 'react'

import type { usePngtuberMicrophone } from './use-pngtuber-microphone'

type Microphone = ReturnType<typeof usePngtuberMicrophone>

const captureLabels: Record<Microphone['capture'], string> = {
  idle: '未采集',
  starting: '等待麦克风',
  listening: '采集中',
  error: '采集失败',
}

export default function PngtuberMicrophoneControls({ microphone }: { microphone: Microphone }) {
  const id = useId()
  const { capture, deviceId, devices } = microphone
  return (
    <div className="space-y-2 border-t border-border pt-2">
      <Label htmlFor={id}>当前 OBS 麦克风</Label>
      <Select
        value={deviceId}
        onValueChange={(value) => value && microphone.chooseDevice(value)}
      >
        <SelectTrigger
          id={id}
          className="w-full"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="default">系统默认麦克风</SelectItem>
          {devices.map((device, index) => (
            <SelectItem
              key={device.deviceId}
              value={device.deviceId}
            >
              {device.label || `麦克风 ${index + 1}`}
            </SelectItem>
          ))}
          {deviceId !== 'default' && !devices.some((device) => device.deviceId === deviceId) && (
            <SelectItem value={deviceId}>已保存的设备（未检测到）</SelectItem>
          )}
        </SelectContent>
      </Select>
      <p role="status">{captureLabels[capture]}</p>
      <div className="flex flex-wrap gap-2">
        {capture === 'listening' || capture === 'starting' ? (
          <Button
            variant="outline"
            onClick={microphone.stop}
          >
            停止麦克风
          </Button>
        ) : (
          <Button
            variant="outline"
            onClick={microphone.start}
          >
            启动麦克风
          </Button>
        )}
        <Button
          variant="outline"
          onClick={microphone.refreshDevices}
        >
          刷新设备
        </Button>
      </div>
      <p>设备选择仅保存在当前 OBS 浏览器中。移除 debug 参数可隐藏诊断。</p>
    </div>
  )
}
