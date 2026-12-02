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
  Slider,
  toast,
} from '@vtsuru/ui'
import { Archive, Download, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { downloadBlob, FileDropZone, formatFileSize, SectionCard } from './toolShared'

type OutputFormat = 'png' | 'jpeg' | 'webp'

interface ImageItem {
  id: string
  file: File
  thumbUrl: string
  originalSize: number
  compressedBlob: Blob | null
  compressedSize: number
  processing: boolean
}

export function ToolImageCompress() {
  const [items, setItems] = useState<ImageItem[]>([])
  const [format, setFormat] = useState<OutputFormat>('webp')
  const [quality, setQuality] = useState(80)
  const [maxWidth, setMaxWidth] = useState<number | null>(null)
  const [maxHeight, setMaxHeight] = useState<number | null>(null)
  const [zipping, setZipping] = useState(false)

  const urlsRef = useRef<string[]>([])
  useEffect(() => {
    const urls = urlsRef.current
    return () => {
      for (const u of urls) URL.revokeObjectURL(u)
    }
  }, [])

  const compressFile = async (
    file: File,
    opts: {
      format: OutputFormat
      quality: number
      maxWidth: number | null
      maxHeight: number | null
    },
  ): Promise<Blob> => {
    const bmp = await createImageBitmap(file)
    let w = bmp.width
    let h = bmp.height
    if (opts.maxWidth && w > opts.maxWidth) {
      h = Math.round(h * (opts.maxWidth / w))
      w = opts.maxWidth
    }
    if (opts.maxHeight && h > opts.maxHeight) {
      w = Math.round(w * (opts.maxHeight / h))
      h = opts.maxHeight
    }
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, w)
    canvas.height = Math.max(1, h)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('画布上下文创建失败')
    ctx.drawImage(bmp, 0, 0, w, h)
    bmp.close()

    const mimeMap = {
      png: 'image/png',
      jpeg: 'image/jpeg',
      webp: 'image/webp',
    } as const
    const q = opts.format === 'png' ? undefined : opts.quality / 100
    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('图片编码失败'))),
        mimeMap[opts.format],
        q,
      )
    })
  }

  const runBatch = async (
    targetIds: string[],
    sourceItems: ImageItem[],
    opts: {
      format: OutputFormat
      quality: number
      maxWidth: number | null
      maxHeight: number | null
    },
  ) => {
    for (const id of targetIds) {
      const target = sourceItems.find((i) => i.id === id)
      if (!target) continue
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, processing: true } : it)))
      try {
        const blob = await compressFile(target.file, opts)
        setItems((prev) =>
          prev.map((it) =>
            it.id === id
              ? { ...it, processing: false, compressedBlob: blob, compressedSize: blob.size }
              : it,
          ),
        )
      } catch {
        setItems((prev) => prev.map((it) => (it.id === id ? { ...it, processing: false } : it)))
        toast.error(`压缩失败: ${target.file.name}`)
      }
    }
  }

  const handleFiles = (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/'))
    if (imgs.length === 0) {
      toast.warning('未检测到图片文件')
      return
    }
    const added: ImageItem[] = imgs.map((file) => {
      const url = URL.createObjectURL(file)
      urlsRef.current.push(url)
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        thumbUrl: url,
        originalSize: file.size,
        compressedBlob: null,
        compressedSize: 0,
        processing: false,
      }
    })
    const combined = [...items, ...added]
    setItems(combined)
    void runBatch(
      added.map((a) => a.id),
      combined,
      { format, quality, maxWidth, maxHeight },
    )
  }

  const handleReprocessAll = () => {
    if (items.length === 0) return
    void runBatch(
      items.map((i) => i.id),
      items,
      { format, quality, maxWidth, maxHeight },
    )
  }

  const handleDownloadZip = async () => {
    const ready = items.filter((i) => i.compressedBlob)
    if (ready.length === 0) return
    setZipping(true)
    try {
      const JSZip = (await import('jszip')).default
      const zip = new JSZip()
      for (const item of ready) {
        if (!item.compressedBlob) continue
        const base = item.file.name.replace(/\.[^.]+$/, '')
        zip.file(`${base}.${format}`, item.compressedBlob)
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' })
      downloadBlob(zipBlob, `compressed-images-${Date.now()}.zip`)
      toast.success('ZIP 打包下载完成')
    } finally {
      setZipping(false)
    }
  }

  const totalOrig = items.reduce((sum, i) => sum + i.originalSize, 0)
  const totalComp = items.reduce((sum, i) => sum + (i.compressedSize || i.originalSize), 0)
  const savedPct =
    totalOrig > 0 ? Math.max(0, Math.round(((totalOrig - totalComp) / totalOrig) * 100)) : 0

  return (
    <div className="space-y-4">
      <SectionCard
        title="压缩参数设置"
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              disabled={items.length === 0}
              onClick={handleReprocessAll}
            >
              <RefreshCw className="size-3.5" />
              重新全部处理
            </Button>
            <Button
              variant="brand"
              disabled={zipping || items.every((i) => !i.compressedBlob)}
              onClick={() => void handleDownloadZip()}
            >
              <Archive className="size-3.5" />
              {zipping ? '打包中...' : '全部打包 ZIP'}
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <FormField label="输出格式">
            <Select
              value={format}
              onValueChange={(v) => setFormat((v as OutputFormat) ?? 'webp')}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="webp">WebP (体积最优)</SelectItem>
                <SelectItem value="jpeg">JPEG (高兼容有损)</SelectItem>
                <SelectItem value="png">PNG (无损)</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField label={`压缩质量 (${format === 'png' ? '无损' : `${quality}%`})`}>
            <Slider
              value={[quality]}
              min={10}
              max={100}
              step={5}
              disabled={format === 'png'}
              onValueChange={(v) => setQuality(Array.isArray(v) ? (v[0] ?? 80) : v)}
            />
          </FormField>

          <FormField label="最大宽度 (px，可选)">
            <NumberField
              value={maxWidth ?? 0}
              min={0}
              max={8192}
              step={100}
              onValueChange={(v) => setMaxWidth(v && v > 0 ? v : null)}
            />
          </FormField>

          <FormField label="最大高度 (px，可选)">
            <NumberField
              value={maxHeight ?? 0}
              min={0}
              max={8192}
              step={100}
              onValueChange={(v) => setMaxHeight(v && v > 0 ? v : null)}
            />
          </FormField>
        </div>

        <div className="flex flex-wrap gap-2 mt-3">
          <Button
            variant="outline"
            onClick={() => {
              setMaxWidth(1920)
              setMaxHeight(null)
            }}
          >
            限制 1920px 宽
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setMaxWidth(1146)
              setMaxHeight(717)
            }}
          >
            B站直播封面 (1146×717)
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setMaxWidth(300)
              setMaxHeight(300)
            }}
          >
            B站表情包 (300×300)
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setMaxWidth(null)
              setMaxHeight(null)
            }}
          >
            保持原尺寸
          </Button>
        </div>
      </SectionCard>

      <FileDropZone
        accept="image/*"
        multiple
        title="拖拽多张图片至此，或点击选择批量处理"
        subtitle="调整参数后点击上方「重新全部处理」即可实时重新编码"
        onFiles={handleFiles}
      />

      <SectionCard
        title={`处理列表 (${items.length} 张)`}
        description={
          items.length > 0
            ? `原总大小 ${formatFileSize(totalOrig)} -> 处理后 ${formatFileSize(totalComp)}（节省 ${savedPct}%）`
            : undefined
        }
        action={
          items.length > 0 && (
            <Button
              variant="ghost"
              onClick={() => setItems([])}
            >
              清空列表
            </Button>
          )
        }
      >
        {items.length === 0 ? (
          <Empty description="暂无待处理图片" />
        ) : (
          <div className="space-y-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border/70 p-2.5 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={item.thumbUrl}
                    alt={item.file.name}
                    className="size-12 rounded object-cover border border-border shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-medium truncate">{item.file.name}</p>
                    <p className="text-muted-foreground">
                      {formatFileSize(item.originalSize)}
                      {item.compressedBlob && (
                        <>
                          {' '}
                          -&gt;{' '}
                          <span className="text-foreground font-medium">
                            {formatFileSize(item.compressedSize)}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.processing ? (
                    <Badge variant="outline">编码中...</Badge>
                  ) : item.compressedBlob ? (
                    <Button
                      variant="outline"
                      onClick={() => {
                        if (!item.compressedBlob) return
                        const base = item.file.name.replace(/\.[^.]+$/, '')
                        downloadBlob(item.compressedBlob, `${base}.${format}`)
                      }}
                    >
                      <Download className="size-3.5" />
                      下载
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    onClick={() => setItems((prev) => prev.filter((it) => it.id !== item.id))}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  )
}
