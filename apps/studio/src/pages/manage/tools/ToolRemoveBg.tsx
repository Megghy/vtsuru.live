import {
  Alert,
  AlertDescription,
  Button,
  FormField,
  Progress,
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
import { Download, Eraser, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { downloadBlob, FileDropZone, formatFileSize, SectionCard } from './toolShared'

type ProcessMode = 'remove-bg' | 'remove-fg' | 'mask'
type ModelType = 'isnet_quint8' | 'isnet_fp16' | 'isnet'
type OutputMime = 'image/png' | 'image/jpeg' | 'image/webp'

export function ToolRemoveBg() {
  const [mode, setMode] = useState<ProcessMode>('remove-bg')
  const [model, setModel] = useState<ModelType>('isnet_fp16')
  const [device, setDevice] = useState<'cpu' | 'gpu'>('cpu')
  const [format, setFormat] = useState<OutputMime>('image/png')
  const [quality, setQuality] = useState(0.85)
  const [proxyToWorker, setProxyToWorker] = useState(true)
  const [webgpuAvailable, setWebgpuAvailable] = useState(false)

  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [originalUrl, setOriginalUrl] = useState<string>('')
  const [resultBlob, setResultBlob] = useState<Blob | null>(null)
  const [resultUrl, setResultUrl] = useState<string>('')
  const [processing, setProcessing] = useState(false)
  const [preloading, setPreloading] = useState(false)
  const [progressPct, setProgressPct] = useState(0)

  const origRef = useRef('')
  const resRef = useRef('')

  useEffect(() => {
    let mounted = true
    const gpuNav = navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }
    if (gpuNav.gpu) {
      void gpuNav.gpu
        .requestAdapter()
        .then((adapter) => {
          if (mounted) setWebgpuAvailable(adapter !== null)
        })
        .catch(() => {})
    }
    return () => {
      mounted = false
      if (origRef.current) URL.revokeObjectURL(origRef.current)
      if (resRef.current) URL.revokeObjectURL(resRef.current)
    }
  }, [])

  const handleFiles = (files: File[]) => {
    const file = files[0]
    if (!file || !file.type.startsWith('image/')) {
      toast.warning('请选择有效的图片文件')
      return
    }
    if (origRef.current) URL.revokeObjectURL(origRef.current)
    if (resRef.current) URL.revokeObjectURL(resRef.current)
    const nextOrig = URL.createObjectURL(file)
    origRef.current = nextOrig
    resRef.current = ''
    setSourceFile(file)
    setOriginalUrl(nextOrig)
    setResultBlob(null)
    setResultUrl('')
  }

  const handlePreload = async () => {
    setPreloading(true)
    setProgressPct(5)
    try {
      const { preload } = await import('@imgly/background-removal')
      await preload({
        model,
        device,
        proxyToWorker,
        progress: (_k, cur, total) => {
          if (total > 0) setProgressPct(Math.min(100, Math.round((cur / total) * 100)))
        },
      })
      toast.success('AI 模型已预加载到本地缓存')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '模型预加载失败')
    } finally {
      setPreloading(false)
    }
  }

  const handleRun = async () => {
    if (!sourceFile) return
    setProcessing(true)
    setProgressPct(5)
    try {
      const { removeBackground, removeForeground, segmentForeground } =
        await import('@imgly/background-removal')
      const config = {
        model,
        device,
        proxyToWorker,
        output: { format, quality },
        progress: (_k: string, cur: number, total: number) => {
          if (total > 0) setProgressPct(Math.min(100, Math.round((cur / total) * 100)))
        },
      }
      const blob =
        mode === 'remove-fg'
          ? await removeForeground(sourceFile, config)
          : mode === 'mask'
            ? await segmentForeground(sourceFile, config)
            : await removeBackground(sourceFile, config)

      if (resRef.current) URL.revokeObjectURL(resRef.current)
      const url = URL.createObjectURL(blob)
      resRef.current = url
      setResultBlob(blob)
      setResultUrl(url)
      toast.success('处理完成')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI 抠图失败')
    } finally {
      setProcessing(false)
    }
  }

  const ext = format === 'image/jpeg' ? 'jpg' : format === 'image/webp' ? 'webp' : 'png'

  return (
    <div className="space-y-4">
      <Alert>
        <AlertDescription>
          图片完全在本地浏览器中由 WebAssembly / WebGPU AI 模型处理，不会上传到任何远程服务器。
        </AlertDescription>
      </Alert>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <SectionCard
          className="lg:col-span-4"
          title="抠图参数"
        >
          <div className="space-y-3">
            <FileDropZone
              accept="image/*"
              title="拖拽图片至此或点击上传"
              subtitle={
                sourceFile ? `${sourceFile.name} (${formatFileSize(sourceFile.size)})` : undefined
              }
              onFiles={handleFiles}
            />

            <FormField label="处理模式">
              <Select
                value={mode}
                onValueChange={(v) => setMode((v as ProcessMode) ?? 'remove-bg')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="remove-bg">去背景（保留前景）</SelectItem>
                  <SelectItem value="remove-fg">去前景（保留背景）</SelectItem>
                  <SelectItem value="mask">生成黑白 Alpha 蒙版</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="模型规格">
              <Select
                value={model}
                onValueChange={(v) => setModel((v as ModelType) ?? 'isnet_fp16')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="isnet_quint8">quint8 · 最快 (~40MB)</SelectItem>
                  <SelectItem value="isnet_fp16">fp16 · 均衡 (~80MB)</SelectItem>
                  <SelectItem value="isnet">isnet · 最精细 (~170MB)</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="计算设备">
                <Select
                  value={device}
                  onValueChange={(v) => setDevice((v as 'cpu' | 'gpu') ?? 'cpu')}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cpu">CPU</SelectItem>
                    <SelectItem
                      value="gpu"
                      disabled={!webgpuAvailable}
                    >
                      GPU (WebGPU)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <FormField label="输出格式">
                <Select
                  value={format}
                  onValueChange={(v) => setFormat((v as OutputMime) ?? 'image/png')}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="image/png">PNG (透明)</SelectItem>
                    <SelectItem value="image/webp">WebP (透明/压缩)</SelectItem>
                    <SelectItem value="image/jpeg">JPEG</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            {format !== 'image/png' && (
              <FormField label={`输出质量 (${Math.round(quality * 100)}%)`}>
                <Slider
                  value={[quality]}
                  min={0.1}
                  max={1}
                  step={0.05}
                  onValueChange={(v) => setQuality(Array.isArray(v) ? (v[0] ?? 0.85) : v)}
                />
              </FormField>
            )}

            <SettingRow title="后台 Worker 推理">
              <Switch
                checked={proxyToWorker}
                onCheckedChange={setProxyToWorker}
              />
            </SettingRow>

            <div className="flex items-center gap-2 pt-2">
              <Button
                variant="outline"
                className="flex-1"
                disabled={preloading || processing}
                onClick={() => void handlePreload()}
              >
                <Sparkles className="size-3.5" />
                {preloading ? '预加载中...' : '预加载模型'}
              </Button>
              <Button
                variant="brand"
                className="flex-1"
                disabled={!sourceFile || processing}
                onClick={() => void handleRun()}
              >
                <Eraser className="size-3.5" />
                {processing ? '处理中...' : '开始处理'}
              </Button>
            </div>

            {(processing || preloading) && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{preloading ? '下载/缓存模型...' : '正在推理分割...'}</span>
                  <span>{progressPct}%</span>
                </div>
                <Progress value={progressPct} />
              </div>
            )}
          </div>
        </SectionCard>

        <SectionCard
          className="lg:col-span-8"
          title="对比预览"
          action={
            <Button
              variant="brand"
              disabled={!resultBlob}
              onClick={() => {
                if (resultBlob) {
                  const base = sourceFile?.name.replace(/\.[^.]+$/, '') || 'removed-bg'
                  downloadBlob(resultBlob, `${base}-${mode}.${ext}`)
                }
              }}
            >
              <Download className="size-3.5" />
              下载结果
            </Button>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-lg border border-border p-3 space-y-2">
              <span className="text-xs font-medium text-muted-foreground">原图</span>
              {originalUrl ? (
                <img
                  src={originalUrl}
                  alt="原图"
                  className="w-full h-80 object-contain rounded bg-muted/20"
                />
              ) : (
                <div className="w-full h-80 flex items-center justify-center text-xs text-muted-foreground bg-muted/20 rounded">
                  请先在左侧选择图片
                </div>
              )}
            </div>

            <div className="rounded-lg border border-border p-3 space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-medium">处理结果</span>
                {resultBlob && <span>{formatFileSize(resultBlob.size)}</span>}
              </div>
              {resultUrl ? (
                <img
                  src={resultUrl}
                  alt="处理结果"
                  className="w-full h-80 object-contain rounded bg-[linear-gradient(45deg,#e5e7eb_25%,transparent_25%,transparent_75%,#e5e7eb_75%),linear-gradient(45deg,#e5e7eb_25%,transparent_25%,transparent_75%,#e5e7eb_75%)] bg-[length:16px_16px] bg-[position:0_0,8px_8px]"
                />
              ) : (
                <div className="w-full h-80 flex items-center justify-center text-xs text-muted-foreground bg-muted/20 rounded">
                  点击「开始处理」查看效果
                </div>
              )}
            </div>
          </div>
        </SectionCard>
      </div>
    </div>
  )
}
