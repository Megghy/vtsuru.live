import {
  Badge,
  Button,
  Empty,
  FormField,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Switch,
  toast,
} from '@vtsuru/ui'
import { RefreshCw, RotateCcw } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { useVtsStore, type VtsStoreState } from '../stores/vtsStore'
import { SectionCard } from './SectionCard'

type PhysicsDraft = { strength?: number; wind?: number }

function PhysicsField({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
}: {
  label: string
  value: number
  min?: number
  max?: number
  step?: number
  onChange: (value: number | null) => void
}) {
  const id = useId()
  return (
    <FormField
      label={label}
      htmlFor={id}
    >
      <NumberField
        id={id}
        min={min}
        max={max}
        step={step}
        value={value}
        onValueChange={onChange}
      />
    </FormField>
  )
}

type Physics = NonNullable<VtsStoreState['physics']>

function PhysicsDetails({
  physics,
  groupId,
  setGroup,
}: {
  physics: Physics
  groupId: string
  setGroup: (value: string) => void
}) {
  const fps = physics.physicsFPSSetting
  const enabledLabel = fps > 0 ? `${fps} FPS` : '物理已启用'
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={physics.physicsSwitchedOn ? 'secondary' : 'outline'}>
          {physics.physicsSwitchedOn ? enabledLabel : '物理已关闭'}
        </Badge>
        {physics.apiPhysicsOverrideActive && (
          <Badge variant="outline">{physics.apiPhysicsOverridePluginName || 'API'} 正在覆盖</Badge>
        )}
      </div>
      {physics.physicsGroups.length > 0 && (
        <FormField label="物理分组">
          <Select
            value={groupId}
            onValueChange={(value) => setGroup(value ?? '')}
          >
            <SelectTrigger aria-label="物理分组">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">全局基础物理</SelectItem>
              {physics.physicsGroups.map(
                ({ groupID, groupName, strengthMultiplier, windMultiplier }) => (
                  <SelectItem
                    key={groupID}
                    value={groupID}
                  >
                    {groupName}（强度 ×{strengthMultiplier.toFixed(1)} / 风力 ×
                    {windMultiplier.toFixed(1)}）
                  </SelectItem>
                ),
              )}
            </SelectContent>
          </Select>
        </FormField>
      )}
    </>
  )
}

export function VtsPhysicsPanel() {
  const connected = useVtsStore((state) => state.connected)
  const physics = useVtsStore((state) => state.physics)
  const refresh = useVtsStore((state) => state.refreshModelPhysics)
  const apply = useVtsStore((state) => state.setModelPhysics)
  const reset = useVtsStore((state) => state.resetModelPhysics)
  const [draft, setDraft] = useState<PhysicsDraft>({})
  const [group, setGroup] = useState('')
  const [duration, setDuration] = useState(5)
  const [setBaseValue, setPermanent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState('')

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

  async function run(action: () => Promise<void>, message: string, refreshAfter = false) {
    setBusy(true)
    try {
      await action()
      setLoadError('')
      setDraft({})
      toast.success(message)
      if (refreshAfter) {
        await refresh().catch((error: unknown) => {
          toast.error('读取最新物理状态失败', { description: String(error) })
        })
      }
    } catch (error) {
      toast.error('模型物理操作失败', { description: String(error) })
    } finally {
      setBusy(false)
    }
  }

  const strength = draft.strength ?? physics?.baseStrength ?? 50
  const wind = draft.wind ?? physics?.baseWind ?? 0
  const groupId =
    physics?.modelHasPhysics && physics.physicsGroups.some(({ groupID }) => groupID === group)
      ? group
      : ''
  const applyValues = (nextStrength: number, nextWind: number) =>
    run(
      () =>
        apply({
          groupId,
          strength: nextStrength,
          wind: nextWind,
          setBaseValue,
          overrideSeconds: duration,
        }),
      '已应用物理设置',
      true,
    )

  return (
    <SectionCard
      title="模型物理直控"
      className="lg:col-span-2"
      actions={
        connected && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void run(refresh, '已刷新物理状态')}
          >
            <RefreshCw />
            刷新
          </Button>
        )
      }
    >
      {!connected && <Empty description="连接 VTS 后可调整当前模型的物理强度与风力" />}
      {connected && !physics && (
        <p
          role="status"
          className="text-sm text-muted-foreground"
        >
          {loadError || '正在读取模型物理状态…'}
        </p>
      )}
      {connected && physics && !physics.modelHasPhysics && (
        <Empty description="当前模型没有物理文件" />
      )}
      {connected && physics?.modelHasPhysics && (
        <div className="space-y-3">
          <PhysicsDetails
            physics={physics}
            groupId={groupId}
            setGroup={setGroup}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <PhysicsField
              label="物理强度"
              value={strength}
              onChange={(value) =>
                setDraft((current) => ({ ...current, strength: value ?? undefined }))
              }
            />
            <PhysicsField
              label="风力效果"
              value={wind}
              onChange={(value) =>
                setDraft((current) => ({ ...current, wind: value ?? undefined }))
              }
            />
            <PhysicsField
              label="覆盖时长（秒）"
              min={0.5}
              max={5}
              step={0.5}
              value={duration}
              onChange={(value) => setDuration(value ?? 5)}
            />
          </div>
          <SettingRow
            title="设为常驻基准"
            variant="compact"
          >
            <Switch
              aria-label="设为常驻基准"
              checked={setBaseValue}
              onCheckedChange={setPermanent}
            />
          </SettingRow>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={busy}
              onClick={() => void applyValues(strength, wind)}
            >
              应用物理设置
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void applyValues(50, 0)}
            >
              恢复默认（50 / 0）
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void run(reset, '已重置模型物理', true)}
            >
              <RotateCcw />
              一键重置
            </Button>
          </div>
        </div>
      )}
    </SectionCard>
  )
}
