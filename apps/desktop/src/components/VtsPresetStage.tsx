import { Button, SimpleTooltip } from '@vtsuru/ui'
import { Crosshair, RotateCw, UserRound } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, type PointerEvent, type ReactNode } from 'react'

import type { VtsTransform } from '../stores/vtsStagePreview'

type StageProps = {
  value: VtsTransform
  onChange: (patch: Partial<VtsTransform>) => void
  backdrop: string | null
  children: ReactNode
}
type Drag = { pointerId: number; mode: 'move' | 'rotate' }

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function VtsPresetStage({ value, onChange, backdrop, children }: StageProps) {
  const stage = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const left = clamp((value.positionX + 1) * 50, -10, 110)
  const top = clamp((1 - value.positionY) * 50, -10, 110)
  const scale = clamp(0.55 + value.size / 180, 0.18, 1.55)

  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (event.ctrlKey || event.deltaY === 0) return
    event.preventDefault()
    onChange({ size: clamp(value.size - Math.sign(event.deltaY) * 3, -100, 100) })
  })
  useEffect(() => {
    const frame = stage.current!
    const handleWheel = (event: WheelEvent) => onWheel(event)
    frame.addEventListener('wheel', handleWheel, { passive: false })
    return () => frame.removeEventListener('wheel', handleWheel)
  }, [])

  function movePointer(event: PointerEvent, mode: Drag['mode']) {
    const rect = stage.current!.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width
    const y = (event.clientY - rect.top) / rect.height
    if (mode === 'move') {
      onChange({
        positionX: Number(clamp(x * 2 - 1, -1.2, 1.2).toFixed(3)),
        positionY: Number(clamp(1 - y * 2, -1.2, 1.2).toFixed(3)),
      })
      return
    }
    const dx = (x - left / 100) * rect.width
    const dy = (y - top / 100) * rect.height
    if (dx === 0 && dy === 0) return
    const cssAngle = (Math.atan2(dy, dx) * 180) / Math.PI + 90
    onChange({ rotation: Number((((540 - cssAngle) % 360) - 180).toFixed(1)) })
  }

  function startDrag(event: PointerEvent, mode: Drag['mode']) {
    if (event.button !== 0 || drag.current) return
    event.stopPropagation()
    drag.current = { pointerId: event.pointerId, mode }
    stage.current!.setPointerCapture(event.pointerId)
    if (mode === 'move') movePointer(event, mode)
  }

  return (
    <div
      ref={stage}
      aria-label="16:9 机位舞台"
      role="group"
      className="relative aspect-video touch-none cursor-crosshair select-none overflow-hidden rounded-lg border bg-muted"
      onPointerDown={(event) => startDrag(event, 'move')}
      onPointerMove={(event) => {
        if (drag.current?.pointerId === event.pointerId) movePointer(event, drag.current.mode)
      }}
      onLostPointerCapture={(event) => {
        if (drag.current?.pointerId === event.pointerId) drag.current = null
      }}
    >
      {backdrop && (
        <img
          src={backdrop}
          alt="OBS 场景底图"
          draggable={false}
          className="pointer-events-none absolute inset-0 size-full object-cover opacity-70"
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[8%] rounded-sm border border-dashed border-muted-foreground/40"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-border"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-border"
      />
      <Crosshair
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 size-5 -translate-x-1/2 -translate-y-1/2 text-muted-foreground/60"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-3 bottom-2 font-mono text-sm text-muted-foreground"
      >
        16:9
      </div>
      {children}
      <div
        className="absolute"
        style={{ left: `${left}%`, top: `${top}%`, transform: `rotate(${-value.rotation}deg)` }}
      >
        <div
          className="pointer-events-none absolute grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-lg border border-primary/60 bg-background/90 text-primary shadow-sm"
          style={{ scale }}
        >
          <UserRound
            aria-hidden="true"
            className="size-11"
            strokeWidth={1.35}
          />
        </div>
        <SimpleTooltip content="旋转模型">
          <Button
            aria-label="旋转模型"
            className="absolute -translate-x-1/2 -translate-y-full cursor-grab active:cursor-grabbing"
            style={{ top: -(40 * scale + 6) }}
            size="icon-xs"
            variant="outline"
            tabIndex={-1}
            onPointerDown={(event) => startDrag(event, 'rotate')}
          >
            <RotateCw />
          </Button>
        </SimpleTooltip>
      </div>
    </div>
  )
}
