import { Link, useLocation } from '@tanstack/react-router'
import { resolveObsSyncChannel } from '@vtsuru/danmaku/engines'
import { PngtuberRoomControls } from '@vtsuru/obs-controls/pngtuber-room-controls'
import {
  Alert,
  AlertDescription,
  Button,
  buttonVariants,
  Empty,
  FormField,
  Input,
  PageHeader,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
  toast,
} from '@vtsuru/ui'
import { Mic, RefreshCw, Square } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { SectionCard } from '../components/SectionCard'
import { useDesktopAuth } from '../stores/desktopAuthStore'
import { useObsStore } from '../stores/obsStore'
import { usePngtuberStore } from '../stores/pngtuberStore'

function reportError(error: unknown) {
  toast.error(error instanceof Error ? error.message : String(error))
}

function DriverInputs() {
  const { audioMode, channel, deviceId, obsInput, phase, setConfig } = usePngtuberStore(
    (state) => state,
  )
  const audioInputs = useObsStore((state) => state.audioInputs)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const refreshDevices = useCallback(async () => {
    const list = await navigator.mediaDevices.enumerateDevices()
    setDevices(
      list.filter(
        (item) => item.kind === 'audioinput' && item.deviceId && item.deviceId !== 'default',
      ),
    )
  }, [])
  useEffect(() => {
    if (audioMode !== 'microphone') return
    const media = navigator.mediaDevices
    const refresh = () => void refreshDevices().catch(reportError)
    media.addEventListener('devicechange', refresh)
    refresh()
    return () => media.removeEventListener('devicechange', refresh)
  }, [audioMode, refreshDevices])
  const disabled = phase !== 'idle'
  return (
    <div className="flex flex-col gap-3">
      <FormField
        label="同步通道名"
        htmlFor="desktop-pngtuber-channel"
      >
        <Input
          id="desktop-pngtuber-channel"
          value={channel}
          disabled={disabled}
          onChange={(event) => setConfig({ channel: event.target.value })}
        />
      </FormField>
      <FormField label="音频来源">
        <Select
          value={audioMode}
          disabled={disabled}
          onValueChange={(value) => {
            if (value === 'microphone' || value === 'obs') setConfig({ audioMode: value })
          }}
        >
          <SelectTrigger aria-label="音频来源">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="microphone">系统麦克风</SelectItem>
            <SelectItem value="obs">OBS 音轨</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
      {audioMode === 'microphone' ? (
        <FormField label="麦克风">
          <div className="flex gap-2">
            <Select
              value={deviceId}
              disabled={disabled}
              onValueChange={(value) => value && setConfig({ deviceId: value })}
            >
              <SelectTrigger
                aria-label="麦克风"
                className="min-w-0 flex-1"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">系统默认</SelectItem>
                {devices.map((device, index) => (
                  <SelectItem
                    key={device.deviceId}
                    value={device.deviceId}
                  >
                    {device.label || `麦克风 ${index + 1}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              aria-label="刷新麦克风"
              onClick={() => void refreshDevices().catch(reportError)}
            >
              <RefreshCw />
            </Button>
          </div>
        </FormField>
      ) : (
        <FormField label="OBS 音轨">
          <Select
            value={obsInput || null}
            disabled={disabled || !audioInputs.length}
            onValueChange={(value) => value && setConfig({ obsInput: value })}
          >
            <SelectTrigger aria-label="OBS 音轨">
              <SelectValue placeholder={audioInputs.length ? '选择音轨' : '请先连接 OBS'} />
            </SelectTrigger>
            <SelectContent>
              {audioInputs.map(({ name }) => (
                <SelectItem
                  value={name}
                  key={name}
                >
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      )}
    </div>
  )
}

function DriverActions() {
  const { phase, speaking, muted, away, channel, start, stop, toggleMute, toggleAway } =
    usePngtuberStore((state) => state)
  const running = phase === 'running'
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        to="/pngtuber/model"
        search={{ channel: resolveObsSyncChannel(channel) }}
        className={buttonVariants({ variant: 'outline' })}
      >
        模型设置
      </Link>
      <StatusBadge tone={running ? 'success' : 'neutral'}>
        {phase === 'starting' ? '正在启动' : running ? (speaking ? '说话中' : '监听中') : '未启动'}
      </StatusBadge>
      <Button
        disabled={!running}
        variant="outline"
        onClick={() => void toggleMute().catch(reportError)}
      >
        {muted ? '取消静音' : '一键闭麦'}
      </Button>
      <Button
        disabled={!running}
        variant="outline"
        onClick={() => void toggleAway().catch(reportError)}
      >
        {away ? '结束暂离' : '暂离'}
      </Button>
      {phase === 'idle' ? (
        <Button onClick={() => void start()}>
          <Mic /> 启动驱动
        </Button>
      ) : (
        <Button
          variant="destructive"
          onClick={() => void stop()}
        >
          <Square /> 停止驱动
        </Button>
      )}
    </div>
  )
}

function DriverRoom() {
  const account = useDesktopAuth((state) => state.account)
  const isDemoMode = useDesktopAuth((state) => state.isDemoMode)
  const room = usePngtuberStore((state) => state.room)
  const channel = usePngtuberStore((state) => state.channel)
  const join = usePngtuberStore((state) => state.joinRoom)
  const leave = usePngtuberStore((state) => state.leaveRoom)
  if (!account) return null
  return (
    <SectionCard title="多人联动房间">
      <PngtuberRoomControls
        room={room}
        userId={String(account.id)}
        channel={resolveObsSyncChannel(channel)}
        isDemoMode={isDemoMode}
        join={join}
        leave={leave}
      />
    </SectionCard>
  )
}

export function ClientPngtuberPage() {
  const { search } = useLocation()
  const routeChannel = typeof search.channel === 'string' ? search.channel : undefined
  const { phase, volume, error, activeExpression, expressions, init, setConfig, switchExpression } =
    usePngtuberStore((state) => state)
  useEffect(() => {
    if (routeChannel) setConfig({ channel: resolveObsSyncChannel(routeChannel) })
    void init()
  }, [init, routeChannel, setConfig])

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="PNGtuber 音频实时驱动"
        description="将麦克风或 OBS 音轨的音量、口型和表情发送到浏览器源。"
        actions={<DriverActions />}
      />
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <SectionCard title="采集输入配置">
          <div className="flex flex-col gap-3">
            <DriverInputs />
            <FormField label={`实时音量电平 (${volume}%)`}>
              <Progress
                value={volume}
                aria-label="实时音量"
              />
            </FormField>
          </div>
        </SectionCard>
        <SectionCard title="表情状态切换">
          {expressions.length ? (
            <div className="grid grid-cols-2 gap-2">
              {expressions.map((expression) => (
                <Button
                  key={expression.id}
                  disabled={phase !== 'running'}
                  variant={activeExpression === expression.id ? 'default' : 'outline'}
                  onClick={() => void switchExpression(expression.id).catch(reportError)}
                >
                  {expression.name}
                </Button>
              ))}
            </div>
          ) : (
            <Empty description="当前模型没有表情" />
          )}
        </SectionCard>
      </div>
      <DriverRoom />
    </div>
  )
}
