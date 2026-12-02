import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { Archive, Crop, Download, Grid3x3, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { canvasToBlob, downloadBlob, FileDropZone, pickFiles, SectionCard } from './toolShared'

type FitMode = 'stretch-width' | 'contain' | 'cover' | 'stretch'

interface CellAttachment {
  id: string
  file: File
  url: string
  fit: FitMode
  height: number
}

function drawFitted(
  ctx: CanvasRenderingContext2D,
  bmp: ImageBitmap,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  fit: FitMode,
) {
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
}

function SquareCropDialog(props: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sourceFile: File
  onCropped: (blob: Blob, squareSize: number) => void
}) {
  const { open, onOpenChange, sourceFile, onCropped } = props
  const [offsetX, setOffsetX] = useState(0.5)
  const [offsetY, setOffsetY] = useState(0.5)
  const [zoom, setZoom] = useState(1)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const bmpRef = useRef<ImageBitmap | null>(null)
  const [bmpReady, setBmpReady] = useState(false)

  useEffect(() => {
    let active = true
    void createImageBitmap(sourceFile).then((bmp) => {
      if (!active) {
        bmp.close()
        return
      }
      bmpRef.current?.close()
      bmpRef.current = bmp
      setBmpReady(true)
    })
    return () => {
      active = false
      bmpRef.current?.close()
      bmpRef.current = null
    }
  }, [sourceFile])

  useEffect(() => {
    const canvas = canvasRef.current
    const bmp = bmpRef.current
    if (!canvas || !bmp || !bmpReady) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const previewSize = 360
    canvas.width = previewSize
    canvas.height = previewSize

    const minDim = Math.min(bmp.width, bmp.height)
    const cropDim = minDim / zoom
    const sx = Math.max(0, Math.min(bmp.width - cropDim, (bmp.width - cropDim) * offsetX))
    const sy = Math.max(0, Math.min(bmp.height - cropDim, (bmp.height - cropDim) * offsetY))

    ctx.clearRect(0, 0, previewSize, previewSize)
    ctx.drawImage(bmp, sx, sy, cropDim, cropDim, 0, 0, previewSize, previewSize)

    // 九宫格参考线
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'
    ctx.lineWidth = 1
    for (let i = 1; i <= 2; i += 1) {
      const p = (previewSize / 3) * i
      ctx.beginPath()
      ctx.moveTo(p, 0)
      ctx.lineTo(p, previewSize)
      ctx.moveTo(0, p)
      ctx.lineTo(previewSize, p)
      ctx.stroke()
    }
  }, [bmpReady, offsetX, offsetY, zoom])

  const handleConfirm = async () => {
    const bmp = bmpRef.current
    if (!bmp) return
    const minDim = Math.min(bmp.width, bmp.height)
    const cropDim = Math.round(minDim / zoom)
    const sx = Math.max(0, Math.min(bmp.width - cropDim, (bmp.width - cropDim) * offsetX))
    const sy = Math.max(0, Math.min(bmp.height - cropDim, (bmp.height - cropDim) * offsetY))

    const out = document.createElement('canvas')
    out.width = cropDim
    out.height = cropDim
    const ctx = out.getContext('2d')
    if (!ctx) return
    ctx.drawImage(bmp, sx, sy, cropDim, cropDim, 0, 0, cropDim, cropDim)
    const blob = await canvasToBlob(out, 'image/png')
    onCropped(blob, cropDim)
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>调整九宫格主图裁剪区域</DialogTitle>
          <DialogDescription className="text-xs">
            拖动水平/垂直偏移与缩放比例，辅助线对应九宫格切分位置
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="flex justify-center">
            <canvas
              ref={canvasRef}
              className="rounded-lg border border-border bg-muted/30 size-72"
            />
          </div>

          <FormField label={`缩放倍数 (${zoom.toFixed(2)}x)`}>
            <Slider
              value={[zoom]}
              min={1}
              max={3}
              step={0.05}
              onValueChange={(v) => setZoom(Array.isArray(v) ? (v[0] ?? 1) : v)}
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label={`水平定位 (${Math.round(offsetX * 100)}%)`}>
              <Slider
                value={[offsetX]}
                min={0}
                max={1}
                step={0.02}
                onValueChange={(v) => setOffsetX(Array.isArray(v) ? (v[0] ?? 0.5) : v)}
              />
            </FormField>
            <FormField label={`垂直定位 (${Math.round(offsetY * 100)}%)`}>
              <Slider
                value={[offsetY]}
                min={0}
                max={1}
                step={0.02}
                onValueChange={(v) => setOffsetY(Array.isArray(v) ? (v[0] ?? 0.5) : v)}
              />
            </FormField>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            variant="brand"
            onClick={() => void handleConfirm()}
          >
            确认裁剪
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function ToolDynamicNineGrid() {
  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [croppedBlob, setCroppedBlob] = useState<Blob | null>(null)
  const [croppedUrl, setCroppedUrl] = useState<string>('')
  const [sourceSquareSize, setSourceSquareSize] = useState(0)
  const [cropDialogOpen, setCropDialogOpen] = useState(false)

  const [tileSize, setTileSize] = useState(1024)
  const [allowUpscale, setAllowUpscale] = useState(false)
  const [format, setFormat] = useState<'png' | 'jpeg'>('png')
  const [jpegQuality, setJpegQuality] = useState(0.92)
  const [gap, setGap] = useState(0)

  const [cellAttachments, setCellAttachments] = useState<CellAttachment[][]>(() =>
    Array.from({ length: 9 }, () => []),
  )
  const [results, setResults] = useState<Array<{ blob: Blob; url: string }>>([])
  const [generating, setGenerating] = useState(false)

  const croppedUrlRef = useRef('')
  const resultUrlsRef = useRef<string[]>([])
  const attachUrlsRef = useRef<string[]>([])

  useEffect(() => {
    const resultUrls = resultUrlsRef.current
    const attachUrls = attachUrlsRef.current
    return () => {
      if (croppedUrlRef.current) URL.revokeObjectURL(croppedUrlRef.current)
      for (const u of resultUrls) URL.revokeObjectURL(u)
      for (const u of attachUrls) URL.revokeObjectURL(u)
    }
  }, [])

  const maxTileSize = sourceSquareSize ? Math.max(128, Math.floor(sourceSquareSize / 3)) : 4096
  const effectiveMaxTile = allowUpscale ? 4096 : maxTileSize
  const effectiveTileSize = Math.min(tileSize, effectiveMaxTile)

  const applyCenterCrop = async (file: File) => {
    const bmp = await createImageBitmap(file)
    const sq = Math.min(bmp.width, bmp.height)
    const canvas = document.createElement('canvas')
    canvas.width = sq
    canvas.height = sq
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('画布不可用')
    ctx.drawImage(
      bmp,
      Math.floor((bmp.width - sq) / 2),
      Math.floor((bmp.height - sq) / 2),
      sq,
      sq,
      0,
      0,
      sq,
      sq,
    )
    bmp.close()
    const blob = await canvasToBlob(canvas, 'image/png')
    return { blob, sq }
  }

  const handleSourceFile = async (files: File[]) => {
    const file = files[0]
    if (!file || !file.type.startsWith('image/')) {
      toast.warning('请选择图片文件')
      return
    }
    try {
      const { blob, sq } = await applyCenterCrop(file)
      if (croppedUrlRef.current) URL.revokeObjectURL(croppedUrlRef.current)
      const url = URL.createObjectURL(blob)
      croppedUrlRef.current = url
      setSourceFile(file)
      setCroppedBlob(blob)
      setCroppedUrl(url)
      setSourceSquareSize(sq)
      setResults([])
      toast.success('主图已载入并默认居中裁剪为正方形')
    } catch {
      toast.error('解析图片失败')
    }
  }

  const handleAddCellAttachment = async (cellIdx: number) => {
    const files = await pickFiles({ accept: 'image/*', multiple: false })
    const file = files[0]
    if (!file) return
    const url = URL.createObjectURL(file)
    attachUrlsRef.current.push(url)
    setCellAttachments((prev) =>
      prev.map((list, idx) =>
        idx === cellIdx
          ? [
              ...list,
              {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                file,
                url,
                fit: 'stretch-width',
                height: 0,
              },
            ]
          : list,
      ),
    )
  }

  const handleGenerate = async () => {
    if (!croppedBlob) return
    setGenerating(true)
    try {
      const mainBmp = await createImageBitmap(croppedBlob)
      const srcCellSize = mainBmp.width / 3
      const outTile = effectiveTileSize
      const step = srcCellSize - (gap > 0 ? gap / 3 : 0)
      const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png'

      const nextResults: Array<{ blob: Blob; url: string }> = []
      const newUrls: string[] = []

      for (let idx = 0; idx < 9; idx += 1) {
        const row = Math.floor(idx / 3)
        const col = idx % 3
        const attachments = cellAttachments[idx] ?? []

        // 计算额外拼接图总高度
        const attachBmps: Array<{ bmp: ImageBitmap; w: number; h: number; fit: FitMode }> = []
        let extraH = 0
        for (const att of attachments) {
          const abmp = await createImageBitmap(att.file)
          const h = att.height > 0 ? att.height : Math.round((abmp.height / abmp.width) * outTile)
          attachBmps.push({ bmp: abmp, w: outTile, h, fit: att.fit })
          extraH += h
        }

        const canvas = document.createElement('canvas')
        canvas.width = outTile
        canvas.height = outTile + extraH
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('画布上下文失败')

        if (format === 'jpeg') {
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, canvas.width, canvas.height)
        }

        const sx = col * (srcCellSize - (col > 0 ? 0 : 0))
        const sy = row * srcCellSize
        ctx.drawImage(mainBmp, sx, sy, Math.max(1, step), Math.max(1, step), 0, 0, outTile, outTile)

        let curY = outTile
        for (const ab of attachBmps) {
          drawFitted(ctx, ab.bmp, 0, curY, ab.w, ab.h, ab.fit)
          ab.bmp.close()
          curY += ab.h
        }

        const blob = await canvasToBlob(canvas, mime, format === 'jpeg' ? jpegQuality : undefined)
        const url = URL.createObjectURL(blob)
        newUrls.push(url)
        nextResults.push({ blob, url })
      }

      mainBmp.close()
      for (const old of resultUrlsRef.current) URL.revokeObjectURL(old)
      resultUrlsRef.current = newUrls
      setResults(nextResults)
      toast.success('九宫格切片已生成')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '生成九宫格失败')
    } finally {
      setGenerating(false)
    }
  }

  const handleDownloadZip = async () => {
    if (results.length !== 9) return
    const JSZip = (await import('jszip')).default
    const zip = new JSZip()
    results.forEach((res, idx) => {
      zip.file(`nine-grid-${idx + 1}.${format}`, res.blob)
    })
    const zipBlob = await zip.generateAsync({ type: 'blob' })
    downloadBlob(zipBlob, `bili-nine-grid-${Date.now()}.zip`)
    toast.success('已打包下载九图 ZIP')
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <SectionCard
          className="lg:col-span-5"
          title="主图与切分设置"
        >
          <div className="space-y-3">
            <FileDropZone
              accept="image/*"
              title="上传正方形或任意比例图片"
              subtitle={sourceFile ? `${sourceFile.name} (${sourceSquareSize}px 方图)` : undefined}
              onFiles={(f) => void handleSourceFile(f)}
            />

            {croppedUrl && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-2.5">
                <img
                  src={croppedUrl}
                  alt="裁剪预览"
                  className="size-16 rounded object-cover border border-border"
                />
                <Button
                  variant="outline"
                  onClick={() => setCropDialogOpen(true)}
                >
                  <Crop className="size-3.5" />
                  手动调整裁剪位置
                </Button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <FormField label={`单格分辨率 (${effectiveTileSize}px)`}>
                <NumberField
                  value={effectiveTileSize}
                  min={128}
                  max={effectiveMaxTile}
                  step={64}
                  onValueChange={(v) => setTileSize(Math.max(128, v ?? 1024))}
                />
              </FormField>

              <FormField label="导出格式">
                <Select
                  value={format}
                  onValueChange={(v) => setFormat((v as 'png' | 'jpeg') ?? 'png')}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="png">PNG (无损)</SelectItem>
                    <SelectItem value="jpeg">JPEG (小体积)</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            {format === 'jpeg' && (
              <FormField label={`JPEG 质量 (${Math.round(jpegQuality * 100)}%)`}>
                <Slider
                  value={[jpegQuality]}
                  min={0.3}
                  max={1}
                  step={0.05}
                  onValueChange={(v) => setJpegQuality(Array.isArray(v) ? (v[0] ?? 0.92) : v)}
                />
              </FormField>
            )}

            <FormField label="切分补偿间隙 (px)">
              <NumberField
                value={gap}
                min={0}
                max={60}
                onValueChange={(v) => setGap(Math.max(0, v ?? 0))}
              />
            </FormField>

            <SettingRow title="允许超分辨率放大输出">
              <Switch
                checked={allowUpscale}
                onCheckedChange={setAllowUpscale}
              />
            </SettingRow>

            <Button
              variant="brand"
              className="w-full"
              disabled={!croppedBlob || generating}
              onClick={() => void handleGenerate()}
            >
              <Grid3x3 className="size-3.5" />
              {generating ? '生成中...' : '生成 9 张切片'}
            </Button>
          </div>
        </SectionCard>

        <SectionCard
          className="lg:col-span-7"
          title="单元格附加接图与结果预览"
          description="可为任意一格下方追加额外图片（展开动态时显示隐藏惊喜）"
          action={
            results.length === 9 && (
              <Button
                variant="brand"
                onClick={() => void handleDownloadZip()}
              >
                <Archive className="size-3.5" />
                打包下载 ZIP
              </Button>
            )
          }
        >
          {!croppedBlob ? (
            <Empty description="请先在左侧上传主图" />
          ) : (
            <div className="grid grid-cols-3 gap-2.5">
              {Array.from({ length: 9 }, (_, idx) => {
                const res = results[idx]
                const atts = cellAttachments[idx] ?? []
                return (
                  <div
                    key={idx}
                    className="rounded-lg border border-border p-2 space-y-2 bg-muted/15"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <Badge variant="outline">第 {idx + 1} 格</Badge>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => void handleAddCellAttachment(idx)}
                      >
                        <Plus className="size-3" />
                      </Button>
                    </div>

                    {res ? (
                      <div className="space-y-1.5">
                        <img
                          src={res.url}
                          alt={`切片 ${idx + 1}`}
                          className="w-full aspect-square object-contain rounded border border-border/60 bg-background"
                        />
                        <Button
                          variant="outline"
                          className="w-full"
                          onClick={() => downloadBlob(res.blob, `nine-grid-${idx + 1}.${format}`)}
                        >
                          <Download className="size-3" />
                          下载
                        </Button>
                      </div>
                    ) : (
                      <div className="w-full aspect-square rounded border border-dashed border-border flex items-center justify-center text-[11px] text-muted-foreground">
                        待生成
                      </div>
                    )}

                    {atts.length > 0 && (
                      <div className="space-y-1 pt-1 border-t border-border/60">
                        {atts.map((att) => (
                          <div
                            key={att.id}
                            className="flex items-center justify-between gap-1 text-[11px]"
                          >
                            <span className="truncate text-muted-foreground">{att.file.name}</span>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              className="text-destructive shrink-0"
                              onClick={() =>
                                setCellAttachments((prev) =>
                                  prev.map((l, i) =>
                                    i === idx ? l.filter((x) => x.id !== att.id) : l,
                                  ),
                                )
                              }
                            >
                              <Trash2 className="size-3" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </SectionCard>
      </div>

      {cropDialogOpen && sourceFile && (
        <SquareCropDialog
          key={sourceFile.name + sourceFile.size}
          open={cropDialogOpen}
          onOpenChange={setCropDialogOpen}
          sourceFile={sourceFile}
          onCropped={(blob, sq) => {
            if (croppedUrlRef.current) URL.revokeObjectURL(croppedUrlRef.current)
            const url = URL.createObjectURL(blob)
            croppedUrlRef.current = url
            setCroppedBlob(blob)
            setCroppedUrl(url)
            setSourceSquareSize(sq)
            setResults([])
          }}
        />
      )}
    </div>
  )
}
