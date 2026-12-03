import { Button, Label, SimpleTooltip, Switch, toast } from '@vtsuru/ui'
import { Camera, Eye, EyeOff } from 'lucide-react'
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'

import { useDesktopAuth } from '../stores/desktopAuthStore'
import { useObsStore } from '../stores/obsStore'
import type { VtsTransform } from '../stores/vtsStagePreview'
import { observeVtsOutline, previewVtsStage, useVtsStore } from '../stores/vtsStore'
import { VtsPresetStage } from './VtsPresetStage'

function VtsModelOutline({ modelId }: { modelId: string }) {
  const polygon = useRef<SVGPolygonElement>(null)
  useEffect(() => {
    const controller = new AbortController()
    void observeVtsOutline(({ modelID, convexHull }) => {
      const points =
        modelID === modelId && convexHull.length >= 3
          ? convexHull.map(({ x, y }) => `${(x + 1) * 80},${(1 - y) * 45}`).join(' ')
          : ''
      polygon.current?.setAttribute('points', points)
    }, controller.signal).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        toast.error('读取 VTS 模型轮廓失败', { description: String(error) })
      }
    })
    return () => controller.abort()
  }, [modelId])

  return (
    <svg
      role="img"
      aria-label="VTS 模型轮廓"
      viewBox="0 0 160 90"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 size-full"
    >
      <polygon
        ref={polygon}
        className="fill-primary/15 stroke-primary [stroke-width:0.5]"
      />
    </svg>
  )
}

function useObsBackdrop() {
  const demo = useDesktopAuth((state) => state.isDemoMode)
  const scene = useObsStore((state) => (state.connected && !demo ? state.currentScene : ''))
  const capture = useObsStore((state) => state.captureScreenshot)
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{ scene: string; revision: number; image: string | null }>()
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    if (!scene) return
    let disposed = false
    void capture(scene, 640, 360).then((image) => {
      if (disposed) return
      setResult({ scene, revision, image })
      if (!image && revision > 0) toast.error('获取 OBS 底图失败')
    })
    return () => {
      disposed = true
    }
  }, [capture, revision, scene])

  const image = scene && result?.scene === scene ? result.image : null
  return {
    enabled: Boolean(scene),
    pending: result?.scene !== scene || result.revision !== revision,
    image,
    visible,
    refresh: () => {
      setVisible(true)
      setRevision((value) => value + 1)
    },
    toggle: () => setVisible((value) => !value),
  }
}

function VtsPreviewSwitch({ value }: { value: VtsTransform }) {
  const switchId = useId()
  const [preview, setPreview] = useState(false)
  const readDraft = useEffectEvent(() => value)

  useEffect(() => {
    if (!preview) return
    const controller = new AbortController()
    void previewVtsStage(() => readDraft(), controller.signal).catch((error: unknown) => {
      if (!controller.signal.aborted) setPreview(false)
      toast.error('VTS 机位预览失败', { description: String(error) })
    })
    return () => controller.abort()
  }, [preview])

  return (
    <Label
      htmlFor={switchId}
      className="gap-2"
    >
      <Switch
        id={switchId}
        checked={preview}
        onCheckedChange={setPreview}
      />
      实时预览 VTS
    </Label>
  )
}

type Props = { value: VtsTransform; onChange: (patch: Partial<VtsTransform>) => void }

export function VtsLiveStage({ value, onChange }: Props) {
  const demo = useDesktopAuth((state) => state.isDemoMode)
  const modelId = useVtsStore((state) => (state.connected && !demo ? state.currentModelId : null))
  const backdrop = useObsBackdrop()
  const visibilityLabel = backdrop.visible ? '隐藏 OBS 底图' : '显示 OBS 底图'
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {(modelId || backdrop.enabled) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {modelId && (
            <VtsPreviewSwitch
              key={modelId}
              value={value}
            />
          )}
          {backdrop.enabled && (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                onClick={backdrop.refresh}
                disabled={backdrop.pending}
              >
                <Camera /> {backdrop.image ? '刷新 OBS 底图' : '加载 OBS 底图'}
              </Button>
              {backdrop.image && (
                <SimpleTooltip content={visibilityLabel}>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={visibilityLabel}
                    onClick={backdrop.toggle}
                  >
                    {backdrop.visible ? <EyeOff /> : <Eye />}
                  </Button>
                </SimpleTooltip>
              )}
            </div>
          )}
        </div>
      )}
      <VtsPresetStage
        value={value}
        onChange={onChange}
        backdrop={backdrop.visible ? backdrop.image : null}
      >
        {modelId && (
          <VtsModelOutline
            key={modelId}
            modelId={modelId}
          />
        )}
      </VtsPresetStage>
    </div>
  )
}
