import {
  Badge,
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from '@vtsuru/ui'
import {
  Clapperboard,
  Combine,
  Eraser,
  FileImage,
  FileText,
  Grid3x3,
  ImageDown,
  Languages,
  QrCode,
  ScanText,
  Smile,
  Upload,
} from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type DragEvent,
  type ReactNode,
} from 'react'

export function SectionCard(props: {
  title?: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
  children: ReactNode
}) {
  const { title, description, action, className, children } = props
  return (
    <Card className={className}>
      {(title || description || action) && (
        <CardHeader>
          {title && <CardTitle>{title}</CardTitle>}
          {description && <CardDescription>{description}</CardDescription>}
          {action && <CardAction>{action}</CardAction>}
        </CardHeader>
      )}
      <CardContent>{children}</CardContent>
    </Card>
  )
}

type ToolId =
  | 'media-convert'
  | 'dynamic-nine-grid'
  | 'image-stitch'
  | 'image-compress'
  | 'sticker-maker'
  | 'remove-bg'
  | 'cover-maker'
  | 'text-to-image'
  | 'qrcode'
  | 'ocr'
  | 'translate'

export type ToolRunMode = 'local' | 'cloud' | 'both'

export interface ToolDefinition {
  id: ToolId
  displayName: string
  description: string
  mode: ToolRunMode
  icon: ComponentType<{ className?: string }>
}

export interface ToolCategory {
  label: string
  tools: ToolDefinition[]
}

export const TOOL_CATEGORIES: ReadonlyArray<ToolCategory> = [
  {
    label: '音视频处理',
    tools: [
      {
        id: 'media-convert',
        displayName: '音视频转换/压缩',
        description: '基于本地 WebCodecs 与 FFmpeg 转换格式、压缩体积、截取片段和提取音频。',
        mode: 'local',
        icon: Clapperboard,
      },
    ],
  },
  {
    label: '图片处理',
    tools: [
      {
        id: 'dynamic-nine-grid',
        displayName: '动态九图生成器',
        description: '快速创建用于 B 站动态的九宫格图片，支持自定义裁剪与单元格叠加。',
        mode: 'local',
        icon: Grid3x3,
      },
      {
        id: 'image-stitch',
        displayName: '图片拼接',
        description: '可视化排序拼接，生成竖向长图、横向对比图和多列网格拼图。',
        mode: 'local',
        icon: Combine,
      },
      {
        id: 'image-compress',
        displayName: '图片压缩/格式转换',
        description: '批量调整图片尺寸和格式，支持 PNG / JPEG / WebP 与打包下载。',
        mode: 'local',
        icon: ImageDown,
      },
      {
        id: 'sticker-maker',
        displayName: '表情包制作',
        description: '多图层画布编辑，裁剪加字调整尺寸，导出符合 B 站表情包规格。',
        mode: 'local',
        icon: Smile,
      },
      {
        id: 'remove-bg',
        displayName: 'AI 去背景',
        description: '通过本地 AI 模型分离前景与背景，支持导出透明底或蒙版。',
        mode: 'local',
        icon: Eraser,
      },
    ],
  },
  {
    label: '设计制作',
    tools: [
      {
        id: 'cover-maker',
        displayName: '直播封面生成器',
        description: '预设 B 站直播推荐尺寸 (1146×717)，支持渐变背景、多图层文字和立绘合成。',
        mode: 'local',
        icon: FileImage,
      },
      {
        id: 'text-to-image',
        displayName: '文字转图片',
        description: '长文转图片发动态，自定义字体、字号、对齐方式和渐变背景。',
        mode: 'local',
        icon: FileText,
      },
    ],
  },
  {
    label: '实用工具',
    tools: [
      {
        id: 'qrcode',
        displayName: '二维码生成',
        description: '生成直播间、个人空间、动态等链接的自定义配色二维码。',
        mode: 'local',
        icon: QrCode,
      },
      {
        id: 'ocr',
        displayName: '图片文字识别 (OCR)',
        description: '本地 ONNX 模型识别图片文字并高亮定位，支持剪贴板粘贴与跳转翻译。',
        mode: 'local',
        icon: ScanText,
      },
      {
        id: 'translate',
        displayName: '多语言翻译',
        description: '支持浏览器内置 Translator API 与云端模型双引擎 9 种语言互译。',
        mode: 'both',
        icon: Languages,
      },
    ],
  },
]

export const TOOL_MAP = new Map<string, ToolDefinition>(
  TOOL_CATEGORIES.flatMap((cat) => cat.tools.map((t) => [t.id, t])),
)

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let val = bytes
  let idx = 0
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024
    idx += 1
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00'
  const total = Math.floor(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime = 'image/png',
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Canvas 导出失败'))
      },
      mime,
      quality,
    )
  })
}

export function pickFiles(options: { accept?: string; multiple?: boolean }): Promise<File[]> {
  return new Promise((resolve) => {
    const el = document.createElement('input')
    el.type = 'file'
    if (options.accept) el.accept = options.accept
    if (options.multiple) el.multiple = true
    el.onchange = () => {
      const files = el.files ? Array.from(el.files) : []
      resolve(files)
    }
    el.click()
  })
}

export function FileDropZone(props: {
  accept?: string
  multiple?: boolean
  title: string
  subtitle?: string
  buttonText?: string
  onFiles: (files: File[]) => void
  className?: string
}) {
  const {
    accept = 'image/*',
    multiple = false,
    title,
    subtitle,
    buttonText = '选择文件',
    onFiles,
    className = '',
  } = props
  const [dragging, setDragging] = useState(false)

  const handleOpen = async () => {
    const files = await pickFiles({ accept, multiple })
    if (files.length > 0) onFiles(files)
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    const files = Array.from(e.dataTransfer?.files ?? [])
    const first = files[0]
    if (files.length > 0) {
      onFiles(multiple ? files : first ? [first] : [])
    }
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`rounded-lg border-2 border-dashed p-5 text-center transition-colors flex flex-col items-center justify-center gap-2 ${
        dragging
          ? 'border-primary bg-primary/5'
          : 'border-border bg-muted/20 hover:border-primary/50'
      } ${className}`}
    >
      <Upload className="size-5 text-muted-foreground" />
      <p className="text-xs font-medium text-foreground">{title}</p>
      {subtitle && <p className="text-[11px] text-muted-foreground">{subtitle}</p>}
      <Button
        variant="outline"
        onClick={() => void handleOpen()}
      >
        {buttonText}
      </Button>
    </div>
  )
}

export function ToolModeBadge({ mode }: { mode: ToolRunMode }) {
  if (mode === 'local') return <Badge variant="secondary">本地运行</Badge>
  if (mode === 'cloud') return <Badge variant="outline">云端处理</Badge>
  return <Badge variant="outline">本地 + 云端</Badge>
}

export function RemoveBgModal(props: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sourceSrc: string | null
  onApply: (blob: Blob) => void
}) {
  const { open, onOpenChange, sourceSrc, onApply } = props
  const [model, setModel] = useState<'isnet_quint8' | 'isnet_fp16' | 'isnet'>('isnet_fp16')
  const [processing, setProcessing] = useState(false)
  const [progressPct, setProgressPct] = useState(0)
  const [result, setResult] = useState<{ blob: Blob; url: string } | null>(null)
  const resultUrlRef = useRef('')

  useEffect(() => {
    return () => {
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current)
    }
  }, [])

  const handleRun = async () => {
    if (!sourceSrc) return
    setProcessing(true)
    setProgressPct(5)
    try {
      const { removeBackground } = await import('@imgly/background-removal')
      const blob = await removeBackground(sourceSrc, {
        model,
        proxyToWorker: true,
        output: { format: 'image/png', quality: 0.92 },
        progress: (_key, current, total) => {
          if (total > 0) setProgressPct(Math.min(100, Math.round((current / total) * 100)))
        },
      })
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current)
      const url = URL.createObjectURL(blob)
      resultUrlRef.current = url
      setResult({ blob, url })
      toast.success('背景去除完成')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI 去背景失败')
    } finally {
      setProcessing(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>AI 图层抠图（去背景）</DialogTitle>
          <DialogDescription className="text-xs">
            在浏览器本地运行神经网络模型，首次使用会自动缓存模型权重
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <FormField label="模型精度">
            <Select
              value={model}
              onValueChange={(v) => setModel((v as typeof model) ?? 'isnet_fp16')}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="isnet_quint8">轻量最快 (~40MB)</SelectItem>
                <SelectItem value="isnet_fp16">均衡推荐 (~80MB)</SelectItem>
                <SelectItem value="isnet">高精度 (~170MB)</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          {processing && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>正在处理图像...</span>
                <span>{progressPct}%</span>
              </div>
              <Progress value={progressPct} />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-md border border-border p-2 space-y-1">
              <span className="text-[11px] text-muted-foreground">原图</span>
              {sourceSrc && (
                <img
                  src={sourceSrc}
                  alt="原图"
                  className="w-full h-44 object-contain rounded bg-muted/30"
                />
              )}
            </div>
            <div className="rounded-md border border-border p-2 space-y-1">
              <span className="text-[11px] text-muted-foreground">结果预览</span>
              {result?.url ? (
                <img
                  src={result.url}
                  alt="抠图结果"
                  className="w-full h-44 object-contain rounded bg-[linear-gradient(45deg,#e5e7eb_25%,transparent_25%,transparent_75%,#e5e7eb_75%),linear-gradient(45deg,#e5e7eb_25%,transparent_25%,transparent_75%,#e5e7eb_75%)] bg-[length:16px_16px] bg-[position:0_0,8px_8px]"
                />
              ) : (
                <div className="w-full h-44 flex items-center justify-center text-xs text-muted-foreground bg-muted/20 rounded">
                  点击下方「开始抠图」预览效果
                </div>
              )}
            </div>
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
            variant="outline"
            disabled={processing || !sourceSrc}
            onClick={() => void handleRun()}
          >
            {processing ? '抠图中...' : '开始抠图'}
          </Button>
          <Button
            variant="brand"
            disabled={!result}
            onClick={() => {
              if (result) {
                onApply(result.blob)
                onOpenChange(false)
              }
            }}
          >
            应用到图层
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
