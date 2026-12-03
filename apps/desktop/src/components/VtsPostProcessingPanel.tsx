import { Badge, Button, Empty, FormField, NumberField, SettingRow, Switch, toast } from '@vtsuru/ui'
import { Plus, RefreshCw } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { useVtsStore, type VtsStoreState } from '../stores/vtsStore'
import { SectionCard } from './SectionCard'

function PostProcessingControls({
  busy,
  run,
  status,
}: {
  busy: boolean
  status: NonNullable<VtsStoreState['postProcessing']>
  run: (action: () => Promise<void>, message: string) => Promise<void>
}) {
  const setPostProcessing = useVtsStore((state) => state.setPostProcessing)
  const addTile = useVtsStore((state) => state.addPostProcessingTile)
  const [fade, setFade] = useState(0.3)
  const fadeId = useId()
  const { postProcessingActive: active, activePreset, presetIsActive } = status
  const disabled = busy || !status.canSendPostProcessingUpdateRequestRightNow
  const update = (enabled: boolean, preset?: string) =>
    run(
      () => setPostProcessing(enabled, preset, fade),
      enabled ? (preset ? `已切换滤镜：${preset}` : '已开启滤镜') : '已关闭滤镜',
    )
  const save = (preset?: string) => run(() => addTile(preset), '已加入 VTS Deck')

  return (
    <div className="space-y-3">
      <Badge variant={active ? 'secondary' : 'outline'}>
        {active ? (presetIsActive && activePreset ? activePreset : '已开启') : '未开启'}
      </Badge>
      <SettingRow
        title="滤镜总开关"
        variant="compact"
      >
        <Switch
          aria-label="滤镜总开关"
          checked={active}
          disabled={disabled}
          onCheckedChange={(value) => void update(value)}
        />
      </SettingRow>
      <FormField
        label="过渡时长（秒）"
        htmlFor={fadeId}
      >
        <NumberField
          id={fadeId}
          min={0}
          max={5}
          step={0.1}
          value={fade}
          onValueChange={(value) => setFade(value ?? 0.3)}
        />
      </FormField>
      <div className="grid gap-1.5">
        {status.postProcessingPresets.map((preset) => (
          <div
            key={preset}
            className="flex items-center gap-1.5"
          >
            <Button
              className="min-w-0 flex-1 justify-start"
              variant={active && presetIsActive && activePreset === preset ? 'default' : 'outline'}
              disabled={disabled}
              onClick={() => void update(true, preset)}
            >
              <span className="truncate">{preset}</span>
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`将 ${preset} 加入 VTS Deck`}
              disabled={busy}
              onClick={() => void save(preset)}
            >
              <Plus />
            </Button>
          </div>
        ))}
        {status.postProcessingPresets.length === 0 && <Empty description="VTS 尚未保存滤镜预设" />}
      </div>
      <Button
        variant="outline"
        disabled={busy}
        onClick={() => void save()}
      >
        <Plus />
        将关闭滤镜加入 VTS Deck
      </Button>
    </div>
  )
}

export function VtsPostProcessingPanel() {
  const connected = useVtsStore((state) => state.connected)
  const status = useVtsStore((state) => state.postProcessing)
  const refresh = useVtsStore((state) => state.refreshPostProcessing)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!connected) return
    let active = true
    void refresh().catch((error: unknown) => {
      if (active) setLoadError(String(error))
    })
    return () => {
      active = false
    }
  }, [connected, refresh])

  async function run(action: () => Promise<void>, message: string) {
    setBusy(true)
    try {
      await action()
      setLoadError('')
      toast.success(message)
    } catch (error) {
      toast.error('滤镜操作失败', { description: String(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionCard
      title="后处理滤镜"
      actions={
        connected && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void run(refresh, '已刷新滤镜列表')}
            aria-label="刷新滤镜"
          >
            <RefreshCw />
            刷新
          </Button>
        )
      }
    >
      {!connected && <Empty description="连接 VTS 后可读取并切换滤镜预设" />}
      {connected && !status && (
        <p
          role="status"
          className="text-sm text-muted-foreground"
        >
          {loadError || '正在读取滤镜预设…'}
        </p>
      )}
      {connected && status && !status.postProcessingSupported && (
        <Empty description="当前 VTube Studio 不支持后处理滤镜 API" />
      )}
      {connected && status?.postProcessingSupported && (
        <PostProcessingControls
          busy={busy}
          status={status}
          run={run}
        />
      )}
    </SectionCard>
  )
}
