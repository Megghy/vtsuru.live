import { Badge, Button, Empty, Spin, Textarea, toast } from '@vtsuru/ui'
import { Copy, Languages, ScanText, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { FileDropZone, SectionCard } from './toolShared'

interface OcrLine {
  text: string
  confidence: number
  box: [[number, number], [number, number], [number, number], [number, number]]
}

interface OcrTask {
  id: string
  file: File
  url: string
  processing: boolean
  lines: OcrLine[]
  fullText: string
}

const MODEL_BASE = '/models/ocr'

let sharedOcrPromise: Promise<Awaited<ReturnType<typeof import('esearch-ocr').init>>> | null = null

async function getOcrInstance() {
  if (!sharedOcrPromise) {
    sharedOcrPromise = (async () => {
      const [ocr, ort, dictResp] = await Promise.all([
        import('esearch-ocr'),
        import('onnxruntime-web'),
        fetch(`${MODEL_BASE}/ppocrv5_dict.txt`),
      ])
      if (!dictResp.ok) throw new Error('加载 OCR 字典失败')
      const decodeDic = await dictResp.text()
      ort.env.wasm.numThreads = 1
      ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/'
      return ocr.init({
        det: { input: `${MODEL_BASE}/ppocr_v5_mobile_det.onnx` },
        rec: {
          input: `${MODEL_BASE}/ppocr_v5_mobile_rec.onnx`,
          decodeDic,
          optimize: { space: false },
        },
        ort,
      })
    })().catch((err) => {
      sharedOcrPromise = null
      throw err
    })
  }
  return sharedOcrPromise
}

export function ToolOcr(props: { onSendToTranslate?: (text: string) => void }) {
  const { onSendToTranslate } = props
  const [tasks, setTasks] = useState<OcrTask[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [modelLoading, setModelLoading] = useState(false)
  const [hoveredLineIdx, setHoveredLineIdx] = useState<number | null>(null)

  const imgRef = useRef<HTMLImageElement | null>(null)
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const urlsRef = useRef<string[]>([])

  useEffect(() => {
    const urls = urlsRef.current
    return () => {
      for (const u of urls) URL.revokeObjectURL(u)
    }
  }, [])

  const addFiles = useCallback((files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/'))
    if (imgs.length === 0) {
      toast.warning('未检测到图片文件')
      return
    }
    const created: OcrTask[] = imgs.map((file) => {
      const url = URL.createObjectURL(file)
      urlsRef.current.push(url)
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        url,
        processing: false,
        lines: [],
        fullText: '',
      }
    })
    setTasks((prev) => [...prev, ...created])
    setActiveId((prev) => prev ?? created[0]?.id ?? null)
  }, [])

  // 支持全局 Ctrl+V 粘贴截图
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return
      const pasted: File[] = []
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile()
          if (f) pasted.push(f)
        }
      }
      if (pasted.length > 0) {
        e.preventDefault()
        addFiles(pasted)
        toast.success(`已从剪贴板导入 ${pasted.length} 张图片`)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [addFiles])

  const activeTask = tasks.find((t) => t.id === activeId) ?? tasks[0] ?? null

  const drawOverlay = useCallback((task: OcrTask | null, highlightIdx: number | null) => {
    const canvas = overlayCanvasRef.current
    const img = imgRef.current
    if (!canvas || !img) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const rect = img.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0 || img.naturalWidth === 0) return

    canvas.width = rect.width
    canvas.height = rect.height
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    if (!task || task.lines.length === 0) return
    const scaleX = rect.width / img.naturalWidth
    const scaleY = rect.height / img.naturalHeight

    for (let i = 0; i < task.lines.length; i += 1) {
      const line = task.lines[i]
      if (!line) continue
      const isHot = i === highlightIdx
      const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = line.box
      ctx.beginPath()
      ctx.moveTo(x0 * scaleX, y0 * scaleY)
      ctx.lineTo(x1 * scaleX, y1 * scaleY)
      ctx.lineTo(x2 * scaleX, y2 * scaleY)
      ctx.lineTo(x3 * scaleX, y3 * scaleY)
      ctx.closePath()
      ctx.fillStyle = isHot ? 'rgba(16, 185, 129, 0.32)' : 'rgba(16, 185, 129, 0.08)'
      ctx.fill()
      ctx.strokeStyle = isHot ? 'rgba(16, 185, 129, 0.95)' : 'rgba(16, 185, 129, 0.45)'
      ctx.lineWidth = isHot ? 2 : 1
      ctx.stroke()
    }
  }, [])

  useEffect(() => {
    drawOverlay(activeTask, hoveredLineIdx)
  }, [activeTask, drawOverlay, hoveredLineIdx])

  const recognizeTask = async (task: OcrTask) => {
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, processing: true } : t)))
    setModelLoading(true)
    try {
      const ocr = await getOcrInstance()
      setModelLoading(false)
      const res = await ocr.ocr(task.url)
      const lines: OcrLine[] = res.src.map((line) => ({
        text: line.text,
        confidence: line.mean,
        box: line.box as OcrLine['box'],
      }))
      const fullText = res.parragraphs.map((p) => p.text).join('\n')
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, processing: false, lines, fullText } : t)),
      )
      toast.success(`识别完成，共提取 ${lines.length} 行文字`)
    } catch (err) {
      setModelLoading(false)
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, processing: false } : t)))
      toast.error(err instanceof Error ? err.message : 'OCR 识别失败')
    }
  }

  const recognizeAll = async () => {
    const pending = tasks.filter((t) => t.lines.length === 0 && !t.processing)
    if (pending.length === 0) {
      toast.info('当前没有待识别图片')
      return
    }
    for (const task of pending) {
      await recognizeTask(task)
    }
  }

  const copyText = async (text: string) => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      toast.success('已复制到剪贴板')
    } catch {
      toast.error('复制失败')
    }
  }

  const allCombinedText = tasks
    .map((t) => t.fullText.trim())
    .filter(Boolean)
    .join('\n\n')

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-5 space-y-4">
          <SectionCard
            title="图片队列"
            description="支持多图上传或直接按 Ctrl+V 粘贴截图"
            action={
              <div className="flex items-center gap-1.5">
                <Button
                  variant="brand"
                  disabled={tasks.length === 0 || modelLoading}
                  onClick={() => void recognizeAll()}
                >
                  <ScanText className="size-3.5" />
                  {modelLoading ? '加载模型中...' : '识别全部'}
                </Button>
              </div>
            }
          >
            <div className="space-y-3">
              <FileDropZone
                accept="image/*"
                multiple
                title="拖拽图片、选择文件或 Ctrl+V 粘贴"
                onFiles={addFiles}
              />

              {tasks.length === 0 ? (
                <Empty description="暂无待识别图片" />
              ) : (
                <div className="space-y-1.5 max-h-72 overflow-y-auto scrollbar-thin">
                  {tasks.map((task) => {
                    const selected = activeTask?.id === task.id
                    return (
                      <div
                        key={task.id}
                        onClick={() => setActiveId(task.id)}
                        className={`flex items-center justify-between gap-2 rounded-md border p-2 text-xs cursor-pointer ${
                          selected
                            ? 'border-primary bg-primary/5'
                            : 'border-border/70 hover:bg-muted/30'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={task.url}
                            alt={task.file.name}
                            className="size-10 rounded object-cover border border-border shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-medium truncate">{task.file.name}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {task.processing
                                ? '识别中...'
                                : task.lines.length > 0
                                  ? `已识别 ${task.lines.length} 行`
                                  : '待识别'}
                            </p>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            variant="outline"
                            disabled={task.processing}
                            onClick={() => void recognizeTask(task)}
                          >
                            识别
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive"
                            onClick={() =>
                              setTasks((prev) => prev.filter((item) => item.id !== task.id))
                            }
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </SectionCard>

          {allCombinedText && (
            <SectionCard
              title="汇总导出"
              action={
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    onClick={() => void copyText(allCombinedText)}
                  >
                    <Copy className="size-3.5" />
                    复制全部
                  </Button>
                  {onSendToTranslate && (
                    <Button
                      variant="brand"
                      onClick={() => onSendToTranslate(allCombinedText)}
                    >
                      <Languages className="size-3.5" />
                      发送到翻译
                    </Button>
                  )}
                </div>
              }
            >
              <Textarea
                rows={5}
                readOnly
                value={allCombinedText}
              />
            </SectionCard>
          )}
        </div>

        <div className="lg:col-span-7 space-y-4">
          <SectionCard title="定位预览与识别结果">
            {!activeTask ? (
              <Empty description="请在左侧上传或粘贴图片开始识别" />
            ) : (
              <div className="space-y-4">
                <div className="relative inline-block max-w-full rounded-lg border border-border overflow-hidden bg-muted/20">
                  <img
                    ref={imgRef}
                    src={activeTask.url}
                    alt={activeTask.file.name}
                    onLoad={() => drawOverlay(activeTask, hoveredLineIdx)}
                    className="max-h-[420px] w-auto block"
                  />
                  <canvas
                    ref={overlayCanvasRef}
                    className="absolute inset-0 pointer-events-none"
                  />
                </div>

                {activeTask.processing ? (
                  <div className="py-6 flex items-center justify-center">
                    <Spin label="正在使用本地 ONNX OCR 模型识别..." />
                  </div>
                ) : activeTask.lines.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">
                        逐行文本（鼠标悬停可高亮图片对应区域）
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="outline"
                          onClick={() => void copyText(activeTask.fullText)}
                        >
                          <Copy className="size-3.5" />
                          复制本图文字
                        </Button>
                        {onSendToTranslate && (
                          <Button
                            variant="outline"
                            onClick={() => onSendToTranslate(activeTask.fullText)}
                          >
                            <Languages className="size-3.5" />
                            去翻译
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1 max-h-60 overflow-y-auto scrollbar-thin">
                      {activeTask.lines.map((line, idx) => (
                        <div
                          key={idx}
                          onMouseEnter={() => setHoveredLineIdx(idx)}
                          onMouseLeave={() => setHoveredLineIdx(null)}
                          className="flex items-center justify-between gap-2 rounded border border-border/70 px-2.5 py-1.5 text-xs hover:bg-primary/5 hover:border-primary/40"
                        >
                          <span className="select-text break-all">{line.text}</span>
                          <Badge variant="secondary">{Math.round(line.confidence * 100)}%</Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    点击左侧图片的「识别」或上方「识别全部」按钮提取文字
                  </p>
                )}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  )
}
