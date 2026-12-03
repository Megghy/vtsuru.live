import { pngtuberAccessoryTransform, type PngtuberAccessoryMotion } from '@vtsuru/shared'
import {
  Button,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  cn,
} from '@vtsuru/ui'
import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState, type PointerEvent } from 'react'

import { boolVal, numVal } from '../panel-utils'

export interface PngtuberAccessory extends PngtuberAccessoryMotion {
  id: string
  name: string
  image: string
  enabled?: boolean
  visible: 'always' | 'idle' | 'speaking'
  front: boolean
}

const fields = [
  { key: 'x', label: '水平偏移', min: -2000, max: 2000, step: 1, initial: 0 },
  { key: 'y', label: '垂直偏移', min: -2000, max: 2000, step: 1, initial: 0 },
  { key: 'scale', label: '缩放', min: 0.05, max: 10, step: 0.05, initial: 1 },
  { key: 'rotation', label: '旋转角度', min: -360, max: 360, step: 1, initial: 0 },
] as const

function motionOf(accessory: PngtuberAccessory): PngtuberAccessoryMotion {
  return {
    x: accessory.x ?? 0,
    y: accessory.y ?? 0,
    scale: accessory.scale ?? 1,
    rotation: accessory.rotation ?? 0,
  }
}

type Point = { x: number; y: number }
type Drag = { pointerId: number; start: Point; origin: Point; factor: number; flip: number }

function clampOffset(value: number) {
  return Math.max(-2000, Math.min(2000, Math.round(value)))
}

function useAccessoryDrag(
  accessory: PngtuberAccessory | undefined,
  fit: number,
  scale: number,
  flip: number,
  commit: (point: Point) => void,
) {
  const drag = useRef<Drag>(undefined)
  const [position, setPosition] = useState<Point>()

  function pointFor(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (!active || active.pointerId !== event.pointerId) return
    return {
      x: clampOffset(
        active.origin.x + ((event.clientX - active.start.x) * active.flip) / active.factor,
      ),
      y: clampOffset(active.origin.y + (event.clientY - active.start.y) / active.factor),
    }
  }

  return {
    position,
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (!accessory || event.button !== 0) return
      event.currentTarget.setPointerCapture(event.pointerId)
      const { x, y } = motionOf(accessory)
      drag.current = {
        pointerId: event.pointerId,
        start: { x: event.clientX, y: event.clientY },
        origin: { x, y },
        factor: Math.max(0.05, fit * scale),
        flip,
      }
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const point = pointFor(event)
      if (point) setPosition(point)
    },
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      const point = pointFor(event)
      if (!point) return
      const original = drag.current!.origin
      drag.current = undefined
      setPosition(undefined)
      if (point.x !== original.x || point.y !== original.y) commit(point)
    },
    onLostPointerCapture() {
      drag.current = undefined
      setPosition(undefined)
    },
  }
}

function AccessoryCanvas({
  state,
  image,
  accessories,
  selected,
  onPatch,
}: {
  state: Record<string, unknown>
  image: string
  accessories: PngtuberAccessory[]
  selected?: PngtuberAccessory
  onPatch: (id: string, patch: Partial<PngtuberAccessory>) => void
}) {
  const viewport = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 1, height: 1 })
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    if (viewport.current) observer.observe(viewport.current)
    return () => observer.disconnect()
  }, [])
  const width = Math.max(1, numVal(state, 'canvasWidth', 400))
  const height = Math.max(1, numVal(state, 'canvasHeight', 500))
  const fit = Math.min(size.width / width, size.height / height)
  const scale = Math.max(0.05, numVal(state, 'scale', 1))
  const flip = boolVal(state, 'flipH') ? -1 : 1
  const inset = Math.min(
    Math.max(0, numVal(state, 'padding', 40)),
    (Math.min(width, height) - 1) / 2,
  )
  const { position, ...drag } = useAccessoryDrag(selected, fit, scale, flip, (point) => {
    if (selected) onPatch(selected.id, point)
  })
  const imageClass =
    'pointer-events-none absolute inset-0 size-full origin-bottom object-contain object-bottom'
  return (
    <div
      ref={viewport}
      role="img"
      aria-label={selected ? `拖动配饰 ${selected.name}` : '配饰预览'}
      {...drag}
      className={cn(
        'relative flex h-56 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/30',
        selected && 'touch-none cursor-move select-none',
      )}
    >
      <div
        className="relative shrink-0"
        style={{ width, height, transform: `scale(${fit})` }}
      >
        <div
          className="absolute origin-bottom"
          style={{ inset, transform: `scale(${scale}) scaleX(${flip})` }}
        >
          {image && (
            <img
              className={cn(imageClass, 'z-[2]')}
              src={image}
              alt=""
              draggable={false}
            />
          )}
          {accessories
            .filter((accessory) => accessory.image && accessory.enabled !== false)
            .map((accessory) => {
              const active = accessory.id === selected?.id
              const motion = { ...motionOf(accessory), ...(active ? position : undefined) }
              return (
                <img
                  key={accessory.id}
                  alt=""
                  src={accessory.image}
                  draggable={false}
                  className={cn(imageClass, active && 'outline-2 outline-offset-1 outline-primary')}
                  style={{
                    zIndex: accessory.front === false ? 1 : 3,
                    transform: pngtuberAccessoryTransform(motion),
                  }}
                />
              )
            })}
        </div>
      </div>
    </div>
  )
}

function AccessoryFields({
  item,
  onPatch,
}: {
  item: PngtuberAccessory
  onPatch: (patch: Partial<PngtuberAccessory>) => void
}) {
  const id = useId()
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {fields.map(({ key, label, min, max, step, initial }) => (
          <FormField
            key={key}
            label={label}
            htmlFor={`${id}-${key}`}
          >
            <NumberField
              id={`${id}-${key}`}
              value={item[key] ?? initial}
              min={min}
              max={max}
              step={step}
              onValueChange={(value) => {
                if (value !== null) onPatch({ [key]: value })
              }}
            />
          </FormField>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormField
          label="显示状态"
          htmlFor={`${id}-visible`}
        >
          <Select
            value={item.visible ?? 'always'}
            onValueChange={(value) => {
              if (value) onPatch({ visible: value })
            }}
          >
            <SelectTrigger
              id={`${id}-visible`}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="always">始终显示</SelectItem>
              <SelectItem value="idle">待机时显示</SelectItem>
              <SelectItem value="speaking">说话时显示</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField
          label="叠放位置"
          htmlFor={`${id}-stack`}
        >
          <Select
            value={item.front === false ? 'behind' : 'front'}
            onValueChange={(value) => {
              if (value) onPatch({ front: value === 'front' })
            }}
          >
            <SelectTrigger
              id={`${id}-stack`}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="front">立绘前方</SelectItem>
              <SelectItem value="behind">立绘后方</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>
    </div>
  )
}

export function PngtuberAccessories({
  state,
  image,
  accessories,
  onChange,
  onChooseImage,
}: {
  state: Record<string, unknown>
  image: string
  accessories: PngtuberAccessory[]
  onChange: (items: PngtuberAccessory[]) => void
  onChooseImage: (item: PngtuberAccessory) => void
}) {
  const [activeId, setActiveId] = useState<string>()
  const selected = accessories.find((item) => item.id === activeId) ?? accessories[0]
  const onPatch = (id: string, patch: Partial<PngtuberAccessory>) =>
    onChange(accessories.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  function add() {
    const id = crypto.randomUUID()
    onChange([
      ...accessories,
      {
        id,
        name: `配饰 ${accessories.length + 1}`,
        image: '',
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
        visible: 'always',
        front: true,
      },
    ])
    setActiveId(id)
  }
  return (
    <section className="space-y-3 border-t border-border pt-3">
      <div className="flex-between gap-2">
        <h3 className="text-sm font-medium">配饰</h3>
        <Button
          variant="outline"
          onClick={add}
          disabled={accessories.length >= 12}
        >
          <Plus />
          添加配饰图层
        </Button>
      </div>
      {selected && (
        <>
          <AccessoryCanvas
            key={selected.id}
            state={state}
            image={image}
            accessories={accessories}
            selected={selected.image && selected.enabled !== false ? selected : undefined}
            onPatch={onPatch}
          />
          <div className="flex flex-wrap gap-2">
            {accessories.map((item) => (
              <Button
                key={item.id}
                variant={item.id === selected.id ? 'default' : 'outline'}
                onClick={() => setActiveId(item.id)}
                aria-pressed={item.id === selected.id}
              >
                {item.name || '未命名配饰'}
              </Button>
            ))}
          </div>
          <div className="space-y-3 rounded-md border border-border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Switch
                aria-label="启用配饰"
                checked={selected.enabled !== false}
                onCheckedChange={(enabled) => onPatch(selected.id, { enabled })}
              />
              <Input
                className="w-28"
                aria-label="配饰名称"
                value={selected.name}
                onChange={(event) => onPatch(selected.id, { name: event.target.value })}
              />
              <Input
                className="min-w-[140px] flex-1"
                aria-label="配饰图片 URL"
                value={selected.image}
                placeholder="配饰图片 URL"
                onChange={(event) => onPatch(selected.id, { image: event.target.value })}
              />
              <Button
                variant="outline"
                onClick={() => onChooseImage(selected)}
              >
                选图
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="删除配饰"
                onClick={() => onChange(accessories.filter((item) => item.id !== selected.id))}
              >
                <Trash2 className="text-destructive" />
              </Button>
            </div>
            <AccessoryFields
              item={selected}
              onPatch={(patch) => onPatch(selected.id, patch)}
            />
          </div>
        </>
      )}
    </section>
  )
}
