import {
  Badge,
  Button,
  ColorPicker,
  Empty,
  FormField,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Slider,
  Switch,
  toast,
} from '@vtsuru/ui'
import { ArrowDown, ArrowUp, Download, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { canvasToBlob, downloadBlob, FileDropZone, formatFileSize, SectionCard } from './toolShared'

type LayoutMode = 'vertical' | 'horizontal' | 'grid'
type FitMode = 'contain' | 'cover' | 'stretch'
type OutputFormat = 'png' | 'jpeg' | 'webp'

interface StitchItem {
  id: string
  file: File
  url: string
  bitmap: ImageBitmap
  width: number
  height: number
}

interface Frame {
  item: StitchItem
  x: number
  y: number
  width: number
  height: number
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function drawImageFitted(
  ctx: CanvasRenderingContext2D,
  bmp: ImageBitmap,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  fit: FitMode,
  radius: number,
) {
  ctx.save()
  if (radius > 0) {
    drawRoundedRect(ctx, dx, dy, dw, dh, radius)
    ctx.clip()
  }
  if (fit === 'stretch') {
    ctx.drawImage(bmp, dx, dy, dw, dh)
  } else if (fit === 'contain') {
    const scale = Math.min(dw / bmp.width, dh / bmp.height)
    const rw = bmp.width * scale
    const rh = bmp.height * scale
    ctx.drawImage(bmp, dx + (dw - rw) / 2, dy + (dh - rh) / 2, rw, rh)
  } else {
    const scale = Math.max(dw / bmp.width, dh / bmp.height)
    const sw = dw / scale
    const sh = dh / scale
    const sx = (bmp.width - sw) / 2
    const sy = (bmp.height - sh) / 2
    ctx.drawImage(bmp, sx, sy, sw, sh, dx, dy, dw, dh)
  }
  ctx.restore()
}

export function ToolImageStitch() {
  const [items, setItems] = useState<StitchItem[]>([])
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('vertical')
  const [outputWidth, setOutputWidth] = useState(1080)
  const [stripHeight, setStripHeight] = useState(640)
  const [cellSize, setCellSize] = useState(420)
  const [columns, setColumns] = useState(3)
  const [gap, setGap] = useState(12)
  const [padding, setPadding] = useState(16)
  const [radius, setRadius] = useState(0)
  const [fit, setFit] = useState<FitMode>('cover')
  const [background, setBackground] = useState('#ffffff')
  const [transparent, setTransparent] = useState(false)
  const [format, setFormat] = useState<OutputFormat>('png')
  const [quality, setQuality] = useState(0.92)
  const [exporting, setExporting] = useState(false)
  const [dragId, setDragId] = useState<string | null>(null)

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const itemsRef = useRef<StitchItem[]>([])
  useEffect(() => {
    itemsRef.current = items
  }, [items])

  useEffect(() => {
    return () => {
      for (const it of itemsRef.current) {
        URL.revokeObjectURL(it.url)
        it.bitmap.close()
      }
    }
  }, [])

  const addFiles = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/'))
    if (imgs.length === 0) {
      toast.warning('未检测到图片文件')
      return
    }
    const loaded: StitchItem[] = []
    for (const file of imgs) {
      try {
        const bitmap = await createImageBitmap(file)
        loaded.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          url: URL.createObjectURL(file),
          bitmap,
          width: bitmap.width,
          height: bitmap.height,
        })
      } catch {
        toast.error(`无法读取图片: ${file.name}`)
      }
    }
    if (loaded.length > 0) {
      setItems((prev) => [...prev, ...loaded])
    }
  }

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id)
      if (target) {
        URL.revokeObjectURL(target.url)
        target.bitmap.close()
      }
      return prev.filter((i) => i.id !== id)
    })
  }

  const moveItem = (idx: number, delta: -1 | 1) => {
    const target = idx + delta
    if (target < 0 || target >= items.length) return
    setItems((prev) => {
      const next = [...prev]
      const [moved] = next.splice(idx, 1)
      if (moved) next.splice(target, 0, moved)
      return next
    })
  }

  const computedLayout = useMemo(() => {
    if (items.length === 0) {
      return { width: 800, height: 400, frames: [] as Frame[] }
    }
    const frames: Frame[] = []
    if (layoutMode === 'vertical') {
      const contentW = Math.max(100, outputWidth - padding * 2)
      let y = padding
      for (const item of items) {
        const h = Math.max(1, Math.round((item.height / item.width) * contentW))
        frames.push({ item, x: padding, y, width: contentW, height: h })
        y += h + gap
      }
      const totalH = Math.max(100, y - gap + padding)
      return { width: outputWidth, height: totalH, frames }
    }

    if (layoutMode === 'horizontal') {
      const h = Math.max(100, stripHeight)
      let x = padding
      for (const item of items) {
        const w = Math.max(1, Math.round((item.width / item.height) * h))
        frames.push({ item, x, y: padding, width: w, height: h })
        x += w + gap
      }
      const totalW = Math.max(100, x - gap + padding)
      return { width: totalW, height: h + padding * 2, frames }
    }

    // grid
    const cols = Math.max(1, columns)
    const rows = Math.ceil(items.length / cols)
    const totalW = padding * 2 + cols * cellSize + Math.max(0, cols - 1) * gap
    const totalH = padding * 2 + rows * cellSize + Math.max(0, rows - 1) * gap
    items.forEach((item, idx) => {
      const col = idx % cols
      const row = Math.floor(idx / cols)
      frames.push({
        item,
        x: padding + col * (cellSize + gap),
        y: padding + row * (cellSize + gap),
        width: cellSize,
        height: cellSize,
      })
    })
    return { width: totalW, height: totalH, frames }
  }, [cellSize, columns, gap, items, layoutMode, outputWidth, padding, stripHeight])

  const renderToCanvas = useCallback(
    (canvas: HTMLCanvasElement, maxPreviewDim?: number) => {
      const scale =
        maxPreviewDim && Math.max(computedLayout.width, computedLayout.height) > maxPreviewDim
          ? maxPreviewDim / Math.max(computedLayout.width, computedLayout.height)
          : 1

      canvas.width = Math.max(1, Math.round(computedLayout.width * scale))
      canvas.height = Math.max(1, Math.round(computedLayout.height * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      ctx.save()
      ctx.scale(scale, scale)

      if (!(transparent && format !== 'jpeg')) {
        ctx.fillStyle = background
        ctx.fillRect(0, 0, computedLayout.width, computedLayout.height)
      } else {
        ctx.clearRect(0, 0, computedLayout.width, computedLayout.height)
      }

      for (const frame of computedLayout.frames) {
        drawImageFitted(
          ctx,
          frame.item.bitmap,
          frame.x,
          frame.y,
          frame.width,
          frame.height,
          layoutMode === 'grid' ? fit : 'stretch',
          radius,
        )
      }
      ctx.restore()
    },
    [background, computedLayout, fit, format, layoutMode, radius, transparent],
  )

  useEffect(() => {
    const canvas = previewCanvasRef.current
    if (!canvas) return
    renderToCanvas(canvas, 1400)
  }, [renderToCanvas])

  const handleExport = async () => {
    if (items.length === 0) return
    setExporting(true)
    try {
      const fullCanvas = document.createElement('canvas')
      renderToCanvas(fullCanvas)
      const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png'
      const blob = await canvasToBlob(fullCanvas, mime, format === 'png' ? undefined : quality)
      downloadBlob(blob, `stitched-${layoutMode}-${Date.now()}.${format}`)
      toast.success(`拼图已导出 (${formatFileSize(blob.size)})`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出失败')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      <div className="xl:col-span-5 space-y-4">
        <SectionCard title="快速预设与布局">
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <Button
                variant={layoutMode === 'vertical' ? 'default' : 'outline'}
                onClick={() => setLayoutMode('vertical')}
              >
                竖向长图
              </Button>
              <Button
                variant={layoutMode === 'horizontal' ? 'default' : 'outline'}
                onClick={() => setLayoutMode('horizontal')}
              >
                横向对比
              </Button>
              <Button
                variant={layoutMode === 'grid' && columns === 2 ? 'default' : 'outline'}
                onClick={() => {
                  setLayoutMode('grid')
                  setColumns(2)
                }}
              >
                双列网格
              </Button>
              <Button
                variant={layoutMode === 'grid' && columns === 3 ? 'default' : 'outline'}
                onClick={() => {
                  setLayoutMode('grid')
                  setColumns(3)
                }}
              >
                三列网格
              </Button>
            </div>

            {layoutMode === 'vertical' && (
              <FormField label="画布宽度 (px)">
                <NumberField
                  value={outputWidth}
                  min={240}
                  max={4096}
                  step={60}
                  onValueChange={(v) => setOutputWidth(Math.max(240, v ?? 1080))}
                />
              </FormField>
            )}

            {layoutMode === 'horizontal' && (
              <FormField label="统一行高 (px)">
                <NumberField
                  value={stripHeight}
                  min={200}
                  max={2160}
                  step={40}
                  onValueChange={(v) => setStripHeight(Math.max(200, v ?? 640))}
                />
              </FormField>
            )}

            {layoutMode === 'grid' && (
              <div className="grid grid-cols-3 gap-2">
                <FormField label="列数">
                  <NumberField
                    value={columns}
                    min={1}
                    max={6}
                    onValueChange={(v) => setColumns(Math.max(1, Math.min(6, v ?? 3)))}
                  />
                </FormField>
                <FormField label="格尺寸 (px)">
                  <NumberField
                    value={cellSize}
                    min={120}
                    max={1500}
                    step={20}
                    onValueChange={(v) => setCellSize(Math.max(120, v ?? 420))}
                  />
                </FormField>
                <FormField label="填充方式">
                  <Select
                    value={fit}
                    onValueChange={(v) => setFit((v as FitMode) ?? 'cover')}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cover">裁剪填满</SelectItem>
                      <SelectItem value="contain">完整显示</SelectItem>
                      <SelectItem value="stretch">拉伸铺满</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <FormField label="间距 (px)">
                <NumberField
                  value={gap}
                  min={0}
                  max={100}
                  onValueChange={(v) => setGap(Math.max(0, v ?? 0))}
                />
              </FormField>
              <FormField label="外边距 (px)">
                <NumberField
                  value={padding}
                  min={0}
                  max={120}
                  onValueChange={(v) => setPadding(Math.max(0, v ?? 0))}
                />
              </FormField>
              <FormField label="圆角 (px)">
                <NumberField
                  value={radius}
                  min={0}
                  max={100}
                  onValueChange={(v) => setRadius(Math.max(0, v ?? 0))}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="导出格式">
                <Select
                  value={format}
                  onValueChange={(v) => setFormat((v as OutputFormat) ?? 'png')}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="png">PNG (无损/透明)</SelectItem>
                    <SelectItem value="webp">WebP (推荐)</SelectItem>
                    <SelectItem value="jpeg">JPEG</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <FormField label="背景颜色">
                <ColorPicker
                  value={background}
                  disabled={transparent && format !== 'jpeg'}
                  onChange={setBackground}
                />
              </FormField>
            </div>

            {format !== 'png' && (
              <FormField label={`输出质量 (${Math.round(quality * 100)}%)`}>
                <Slider
                  value={[quality]}
                  min={0.3}
                  max={1}
                  step={0.05}
                  onValueChange={(v) => setQuality(Array.isArray(v) ? (v[0] ?? 0.92) : v)}
                />
              </FormField>
            )}

            {format !== 'jpeg' && (
              <SettingRow title="透明底背景">
                <Switch
                  checked={transparent}
                  onCheckedChange={setTransparent}
                />
              </SettingRow>
            )}
          </div>
        </SectionCard>

        <SectionCard
          title={`图片排序 (${items.length} 张)`}
          description="支持直接拖拽调整拼接顺序"
        >
          <div className="space-y-3">
            <FileDropZone
              accept="image/*"
              multiple
              title="拖拽或点击添加拼接图片"
              onFiles={(f) => void addFiles(f)}
            />

            {items.length === 0 ? (
              <Empty description="暂无图片" />
            ) : (
              <div className="space-y-1.5 max-h-64 overflow-y-auto scrollbar-thin">
                {items.map((item, idx) => (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={() => setDragId(item.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (!dragId || dragId === item.id) return
                      const from = items.findIndex((i) => i.id === dragId)
                      const to = idx
                      if (from !== -1 && to !== -1) {
                        setItems((prev) => {
                          const next = [...prev]
                          const [moved] = next.splice(from, 1)
                          if (moved) next.splice(to, 0, moved)
                          return next
                        })
                      }
                      setDragId(null)
                    }}
                    className="flex items-center justify-between gap-2 rounded-md border border-border/70 p-2 text-xs cursor-move bg-background"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge variant="outline">{idx + 1}</Badge>
                      <img
                        src={item.url}
                        alt={item.file.name}
                        className="size-9 rounded object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-medium truncate">{item.file.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {item.width}×{item.height}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                      >
                        <ArrowUp className="size-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        disabled={idx === items.length - 1}
                        onClick={() => moveItem(idx, 1)}
                      >
                        <ArrowDown className="size-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        className="text-destructive"
                        onClick={() => removeItem(item.id)}
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </SectionCard>
      </div>

      <SectionCard
        className="xl:col-span-7"
        title="拼图实时预览"
        description={`输出分辨率 ${computedLayout.width} × ${computedLayout.height} px`}
        action={
          <Button
            variant="brand"
            disabled={items.length === 0 || exporting}
            onClick={() => void handleExport()}
          >
            <Download className="size-3.5" />
            {exporting ? '导出中...' : '导出拼图'}
          </Button>
        }
      >
        {items.length === 0 ? (
          <Empty description="请在左侧上传两张及以上图片预览拼接效果" />
        ) : (
          <div className="rounded-lg border border-border bg-muted/20 p-3 flex items-center justify-center overflow-auto max-h-[680px]">
            <canvas
              ref={previewCanvasRef}
              className="max-w-full h-auto shadow-sm rounded"
            />
          </div>
        )}
      </SectionCard>
    </div>
  )
}
