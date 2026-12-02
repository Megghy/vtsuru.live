import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Alert,
  AlertDescription,
  Badge,
  Button,
  Empty,
  FormField,
  NumberField,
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
import { Archive, Cpu, Download, Film, Music, Play, Square, Trash2, Zap } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import {
  buildFfmpegCommands,
  canStreamCopy,
  createDefaultConvertSettings,
  detectAccelerationCapability,
  formatMap,
  getWebCodecsFallbackReason,
  MEDIA_FORMATS,
  MEDIA_PRESETS,
  tryWebCodecsConvert,
  type AccelerationCapability,
  type ConvertEngine,
  type ConvertSettings,
  type OutputFormat,
  type Rotate,
} from './mediaConvertLogic'
import {
  downloadBlob,
  FileDropZone,
  formatDuration,
  formatFileSize,
  SectionCard,
} from './toolShared'

interface MediaItem {
  id: string
  file: File
  isVideo: boolean
  srcUrl: string
  width: number | null
  height: number | null
  duration: number
  trimStart: number
  trimEnd: number
  progress: number
  status: 'pending' | 'processing' | 'done' | 'error'
  outputBlob: Blob | null
  outputUrl: string
  outputName: string
  engine: ConvertEngine | null
  elapsedMs: number | null
  error: string
}

const VIDEO_EXT_RE = /\.(?:m4v|mkv|mov|mp4|mpeg|webm)$/i
const FFMPEG_CORE_BASE = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm'

function probeMediaFile(file: File): Promise<{
  isVideo: boolean
  width: number | null
  height: number | null
  duration: number
  url: string
}> {
  return new Promise((resolve) => {
    const isVideo = file.type.startsWith('video/') || VIDEO_EXT_RE.test(file.name)
    const url = URL.createObjectURL(file)
    const el = document.createElement(isVideo ? 'video' : 'audio')
    el.preload = 'metadata'
    el.onloadedmetadata = () => {
      resolve({
        isVideo,
        width: isVideo && 'videoWidth' in el ? el.videoWidth : null,
        height: isVideo && 'videoHeight' in el ? el.videoHeight : null,
        duration: Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0,
        url,
      })
    }
    el.onerror = () => {
      resolve({ isVideo, width: null, height: null, duration: 0, url })
    }
    el.src = url
  })
}

function getEngineLabel(engine: ConvertEngine | null): string {
  switch (engine) {
    case 'webcodecs-hw':
      return 'WebCodecs 硬编'
    case 'webcodecs-sw':
      return 'WebCodecs 软编'
    case 'webcodecs-copy':
      return '无损流拷贝'
    case 'ffmpeg':
      return 'FFmpeg WASM'
    default:
      return ''
  }
}

export function ToolMediaConvert() {
  const [items, setItems] = useState<MediaItem[]>([])
  const [settings, setSettings] = useState<ConvertSettings>(createDefaultConvertSettings)
  const [activePreset, setActivePreset] = useState<string | null>(null)
  const [accel, setAccel] = useState<AccelerationCapability>('none')
  const [processing, setProcessing] = useState(false)
  const [loadingFfmpeg, setLoadingFfmpeg] = useState(false)
  const [lastLog, setLastLog] = useState('')

  const abortRef = useRef<AbortController | null>(null)
  const ffmpegRef = useRef<InstanceType<typeof import('@ffmpeg/ffmpeg').FFmpeg> | null>(null)
  const urlsRef = useRef<string[]>([])

  useEffect(() => {
    let active = true
    const urls = urlsRef.current
    void detectAccelerationCapability().then((cap) => {
      if (active) setAccel(cap)
    })
    return () => {
      active = false
      abortRef.current?.abort()
      for (const u of urls) URL.revokeObjectURL(u)
    }
  }, [])

  const selectedFormat = formatMap.get(settings.format) ?? {
    value: 'mp4' as const,
    label: 'MP4 视频 (H.264/H.265)',
    kind: 'video' as const,
    mime: 'video/mp4',
  }
  const fallbackReason = getWebCodecsFallbackReason(settings)

  const handleAddFiles = async (files: File[]) => {
    const added: MediaItem[] = []
    for (const file of files) {
      const meta = await probeMediaFile(file)
      urlsRef.current.push(meta.url)
      added.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        isVideo: meta.isVideo,
        srcUrl: meta.url,
        width: meta.width,
        height: meta.height,
        duration: meta.duration,
        trimStart: 0,
        trimEnd: meta.duration,
        progress: 0,
        status: 'pending',
        outputBlob: null,
        outputUrl: '',
        outputName: `${file.name.replace(/\.[^.]+$/, '')}.${settings.format}`,
        engine: null,
        elapsedMs: null,
        error: '',
      })
    }
    setItems((prev) => [...prev, ...added])
    toast.success(`已添加 ${added.length} 个媒体文件`)
  }

  const ensureFfmpeg = async () => {
    if (ffmpegRef.current?.loaded) return ffmpegRef.current
    setLoadingFfmpeg(true)
    try {
      const { FFmpeg } = await import('@ffmpeg/ffmpeg')
      const instance = new FFmpeg()
      instance.on('log', ({ message }) => {
        if (message.trim()) setLastLog(message.trim())
      })
      await instance.load({
        coreURL: `${FFMPEG_CORE_BASE}/ffmpeg-core.js`,
        wasmURL: `${FFMPEG_CORE_BASE}/ffmpeg-core.wasm`,
      })
      ffmpegRef.current = instance
      return instance
    } finally {
      setLoadingFfmpeg(false)
    }
  }

  const handleConvertAll = async () => {
    if (items.length === 0) return
    const controller = new AbortController()
    abortRef.current = controller
    setProcessing(true)

    try {
      for (const item of items) {
        if (controller.signal.aborted) break
        const startedAt = performance.now()
        setItems((prev) =>
          prev.map((it) =>
            it.id === item.id ? { ...it, status: 'processing', progress: 2, error: '' } : it,
          ),
        )

        const trim = {
          start: item.trimStart > 0.05 ? item.trimStart : null,
          end: item.duration > 0 && item.trimEnd < item.duration - 0.05 ? item.trimEnd : null,
        }

        try {
          let resultBlob: Blob | null = null
          let usedEngine: ConvertEngine = 'ffmpeg'

          // 1. 尝试 WebCodecs 硬件加速
          const wcRes = await tryWebCodecsConvert({
            file: item.file,
            settings,
            trim,
            srcDuration: item.duration || 10,
            signal: controller.signal,
            onProgress: (p) => {
              setItems((prev) =>
                prev.map((it) =>
                  it.id === item.id ? { ...it, progress: Math.round(p * 100) } : it,
                ),
              )
            },
          })

          if (wcRes) {
            resultBlob = wcRes.blob
            usedEngine = wcRes.engine
          } else {
            if (controller.signal.aborted) break
            // 2. 回退 FFmpeg WASM
            const ffmpeg = await ensureFfmpeg()
            const { fetchFile } = await import('@ffmpeg/util')
            const inputName = `input-${item.id}${item.file.name.slice(item.file.name.lastIndexOf('.')) || '.mp4'}`
            const outputName = `output-${item.id}.${settings.format}`
            const progressHandler = ({ progress }: { progress: number }) => {
              setItems((prev) =>
                prev.map((it) =>
                  it.id === item.id
                    ? { ...it, progress: Math.min(99, Math.round(progress * 100)) }
                    : it,
                ),
              )
            }
            ffmpeg.on('progress', progressHandler)
            try {
              await ffmpeg.writeFile(inputName, await fetchFile(item.file))
              const steps = buildFfmpegCommands(
                inputName,
                outputName,
                settings,
                trim,
                item.duration || 10,
              )
              for (const step of steps) {
                if (controller.signal.aborted) break
                const exitCode = await ffmpeg.exec(step.args)
                if (exitCode !== 0) {
                  throw new Error(`FFmpeg 执行退出码 ${exitCode}`)
                }
              }
              const data = await ffmpeg.readFile(outputName)
              const bytes = data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array()
              resultBlob = new Blob([bytes], { type: selectedFormat.mime })
              usedEngine = 'ffmpeg'
            } finally {
              ffmpeg.off('progress', progressHandler)
              await ffmpeg.deleteFile(inputName).catch(() => {})
              await ffmpeg.deleteFile(outputName).catch(() => {})
              await ffmpeg.deleteFile('palette.png').catch(() => {})
            }
          }

          if (controller.signal.aborted || !resultBlob) break
          const outUrl = URL.createObjectURL(resultBlob)
          urlsRef.current.push(outUrl)
          const outFileName = `${item.file.name.replace(/\.[^.]+$/, '')}.${settings.format}`
          const elapsed = Math.round(performance.now() - startedAt)

          setItems((prev) =>
            prev.map((it) =>
              it.id === item.id
                ? {
                    ...it,
                    status: 'done',
                    progress: 100,
                    outputBlob: resultBlob,
                    outputUrl: outUrl,
                    outputName: outFileName,
                    engine: usedEngine,
                    elapsedMs: elapsed,
                  }
                : it,
            ),
          )
        } catch (err) {
          if (controller.signal.aborted) break
          setItems((prev) =>
            prev.map((it) =>
              it.id === item.id
                ? {
                    ...it,
                    status: 'error',
                    error: err instanceof Error ? err.message : '转换失败',
                  }
                : it,
            ),
          )
        }
      }
      if (!controller.signal.aborted) {
        toast.success('批量转换任务执行完毕')
      }
    } finally {
      abortRef.current = null
      setProcessing(false)
    }
  }

  const handleDownloadZip = async () => {
    const doneItems = items.filter((it) => it.outputBlob)
    if (doneItems.length === 0) return
    const JSZip = (await import('jszip')).default
    const zip = new JSZip()
    for (const item of doneItems) {
      if (item.outputBlob) zip.file(item.outputName, item.outputBlob)
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' })
    downloadBlob(zipBlob, `media-convert-${Date.now()}.zip`)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Badge variant={accel === 'hardware' ? 'default' : 'secondary'}>
            {accel === 'hardware' ? (
              <>
                <Zap className="size-3 mr-1" />
                支持 WebCodecs 硬件加速
              </>
            ) : (
              <>
                <Cpu className="size-3 mr-1" />
                {accel === 'software' ? 'WebCodecs 软件加速' : 'FFmpeg WASM 引擎'}
              </>
            )}
          </Badge>
          {fallbackReason && (
            <span className="text-xs text-muted-foreground">当前参数将使用：{fallbackReason}</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {processing ? (
            <Button
              variant="destructive"
              onClick={() => abortRef.current?.abort()}
            >
              <Square className="size-3.5" />
              停止转换
            </Button>
          ) : (
            <Button
              variant="brand"
              disabled={items.length === 0 || loadingFfmpeg}
              onClick={() => void handleConvertAll()}
            >
              <Play className="size-3.5" />
              {loadingFfmpeg ? '加载 FFmpeg 核心中...' : '开始全部转换'}
            </Button>
          )}
          <Button
            variant="outline"
            disabled={items.every((it) => !it.outputBlob)}
            onClick={() => void handleDownloadZip()}
          >
            <Archive className="size-3.5" />
            打包 ZIP
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-5 space-y-4">
          <SectionCard title="快速预设与目标格式">
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {MEDIA_PRESETS.map((p) => (
                  <Button
                    key={p.key}
                    variant={activePreset === p.key ? 'default' : 'outline'}
                    className="h-auto py-2 px-2.5 flex flex-col items-start text-left gap-0.5 whitespace-normal"
                    onClick={() => {
                      setActivePreset(p.key)
                      setSettings((prev) => ({ ...prev, ...p.patch }))
                    }}
                  >
                    <span className="text-xs font-semibold">{p.label}</span>
                    <span className="text-[11px] opacity-80 font-normal">{p.desc}</span>
                  </Button>
                ))}
              </div>

              <FormField label="输出格式">
                <Select
                  value={settings.format}
                  onValueChange={(v) => {
                    setActivePreset(null)
                    setSettings((prev) => ({
                      ...prev,
                      format: (v as OutputFormat) ?? 'mp4',
                    }))
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MEDIA_FORMATS.map((f) => (
                      <SelectItem
                        key={f.value}
                        value={f.value}
                      >
                        {f.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              {selectedFormat.kind === 'video' && (
                <SettingRow
                  title="无损流拷贝 (快剪模式)"
                  description={
                    canStreamCopy(settings)
                      ? '不重编码直接截取封装'
                      : '已关闭或存在画面/音频滤镜时自动重编码'
                  }
                >
                  <Switch
                    checked={settings.streamCopy}
                    onCheckedChange={(v) => setSettings((p) => ({ ...p, streamCopy: v }))}
                  />
                </SettingRow>
              )}
            </div>
          </SectionCard>

          <SectionCard title="编码与滤镜详情">
            <Accordion
              multiple
              defaultValue={['video', 'audio']}
            >
              {selectedFormat.kind === 'video' && !settings.streamCopy && (
                <AccordionItem value="video">
                  <AccordionTrigger>视频编码与画面处理</AccordionTrigger>
                  <AccordionContent className="space-y-3 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                      <FormField label="最大宽度限制">
                        <Select
                          value={String(settings.videoMaxWidth ?? 'null')}
                          onValueChange={(v) =>
                            setSettings((p) => ({
                              ...p,
                              videoMaxWidth: v === 'null' || !v ? null : Number(v),
                            }))
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="null">保持原尺寸</SelectItem>
                            <SelectItem value="2160">最大 2160px</SelectItem>
                            <SelectItem value="1440">最大 1440px</SelectItem>
                            <SelectItem value="1080">最大 1080px</SelectItem>
                            <SelectItem value="720">最大 720px</SelectItem>
                            <SelectItem value="480">最大 480px</SelectItem>
                          </SelectContent>
                        </Select>
                      </FormField>

                      <FormField label="目标帧率">
                        <Select
                          value={String(settings.videoFps ?? 'null')}
                          onValueChange={(v) =>
                            setSettings((p) => ({
                              ...p,
                              videoFps: v === 'null' || !v ? null : Number(v),
                            }))
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="null">保持原帧率</SelectItem>
                            <SelectItem value="60">60 FPS</SelectItem>
                            <SelectItem value="30">30 FPS</SelectItem>
                            <SelectItem value="24">24 FPS</SelectItem>
                          </SelectContent>
                        </Select>
                      </FormField>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <FormField label="码率控制模式">
                        <Select
                          value={settings.rateMode}
                          onValueChange={(v) =>
                            setSettings((p) => ({
                              ...p,
                              rateMode: (v as 'crf' | 'targetSize') ?? 'crf',
                            }))
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="crf">恒定画质 (CRF)</SelectItem>
                            <SelectItem value="targetSize">限定目标体积 (MB)</SelectItem>
                          </SelectContent>
                        </Select>
                      </FormField>

                      {settings.rateMode === 'crf' ? (
                        <FormField label={`CRF 画质 (${settings.videoCrf})`}>
                          <Slider
                            value={[settings.videoCrf]}
                            min={18}
                            max={36}
                            step={1}
                            onValueChange={(v) =>
                              setSettings((p) => ({
                                ...p,
                                videoCrf: Array.isArray(v) ? (v[0] ?? 28) : v,
                              }))
                            }
                          />
                        </FormField>
                      ) : (
                        <FormField label="目标文件大小 (MB)">
                          <NumberField
                            value={settings.targetSizeMb}
                            min={1}
                            max={500}
                            onValueChange={(v) =>
                              setSettings((p) => ({ ...p, targetSizeMb: v ?? 10 }))
                            }
                          />
                        </FormField>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <FormField label="画面旋转">
                        <Select
                          value={String(settings.rotate)}
                          onValueChange={(v) =>
                            setSettings((p) => ({ ...p, rotate: (Number(v) as Rotate) || 0 }))
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="0">不旋转</SelectItem>
                            <SelectItem value="90">顺时针 90°</SelectItem>
                            <SelectItem value="180">旋转 180°</SelectItem>
                            <SelectItem value="270">逆时针 90°</SelectItem>
                          </SelectContent>
                        </Select>
                      </FormField>

                      <FormField label={`倍速 (${settings.speed.toFixed(2)}x)`}>
                        <Slider
                          value={[settings.speed]}
                          min={0.25}
                          max={4}
                          step={0.25}
                          onValueChange={(v) =>
                            setSettings((p) => ({
                              ...p,
                              speed: Array.isArray(v) ? (v[0] ?? 1) : v,
                            }))
                          }
                        />
                      </FormField>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              )}

              {selectedFormat.kind === 'gif' && (
                <AccordionItem value="gif">
                  <AccordionTrigger>GIF 动图参数</AccordionTrigger>
                  <AccordionContent className="space-y-3 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                      <FormField label="输出宽度 (px)">
                        <NumberField
                          value={settings.gifWidth}
                          min={120}
                          max={1280}
                          step={40}
                          onValueChange={(v) => setSettings((p) => ({ ...p, gifWidth: v ?? 480 }))}
                        />
                      </FormField>
                      <FormField label="帧率 (FPS)">
                        <NumberField
                          value={settings.gifFps}
                          min={5}
                          max={30}
                          onValueChange={(v) => setSettings((p) => ({ ...p, gifFps: v ?? 15 }))}
                        />
                      </FormField>
                    </div>
                    <SettingRow title="无限循环播放">
                      <Switch
                        checked={settings.gifLoop}
                        onCheckedChange={(v) => setSettings((p) => ({ ...p, gifLoop: v }))}
                      />
                    </SettingRow>
                  </AccordionContent>
                </AccordionItem>
              )}

              {selectedFormat.kind !== 'gif' && !settings.streamCopy && (
                <AccordionItem value="audio">
                  <AccordionTrigger>音频参数</AccordionTrigger>
                  <AccordionContent className="space-y-3 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                      <FormField label="音频码率">
                        <Select
                          value={String(settings.audioBitrate)}
                          onValueChange={(v) =>
                            setSettings((p) => ({ ...p, audioBitrate: Number(v) || 128 }))
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {[64, 96, 128, 160, 192, 256, 320].map((kbps) => (
                              <SelectItem
                                key={kbps}
                                value={String(kbps)}
                              >
                                {kbps} kbps
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormField>

                      <FormField label="声道模式">
                        <Select
                          value={settings.channelMode}
                          onValueChange={(v) =>
                            setSettings((p) => ({
                              ...p,
                              channelMode: (v as 'keep' | 'mono' | 'stereo') ?? 'keep',
                            }))
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="keep">保持原声道</SelectItem>
                            <SelectItem value="stereo">双声道立体声</SelectItem>
                            <SelectItem value="mono">单声道</SelectItem>
                          </SelectContent>
                        </Select>
                      </FormField>
                    </div>

                    <SettingRow
                      title="响度标准化 (EBU R128)"
                      description="自动平衡音量至适合直播/投稿标准响度（将由 FFmpeg 处理）"
                    >
                      <Switch
                        checked={settings.loudnorm}
                        onCheckedChange={(v) => setSettings((p) => ({ ...p, loudnorm: v }))}
                      />
                    </SettingRow>
                  </AccordionContent>
                </AccordionItem>
              )}
            </Accordion>
          </SectionCard>

          {lastLog && (
            <Alert>
              <AlertDescription className="font-mono text-[11px] truncate">
                FFmpeg: {lastLog}
              </AlertDescription>
            </Alert>
          )}
        </div>

        <div className="xl:col-span-7 space-y-4">
          <FileDropZone
            accept="audio/*,video/*,.mkv,.flac,.opus,.ogg,.webm"
            multiple
            title="拖拽音视频文件至此，或点击选择（支持 MP4/MOV/MKV/MP3/WAV/FLAC 等）"
            onFiles={(f) => void handleAddFiles(f)}
          />

          <SectionCard
            title={`媒体任务队列 (${items.length})`}
            action={
              items.length > 0 && (
                <Button
                  variant="ghost"
                  disabled={processing}
                  onClick={() => setItems([])}
                >
                  清空队列
                </Button>
              )
            }
          >
            {items.length === 0 ? (
              <Empty description="暂未添加音视频文件" />
            ) : (
              <div className="space-y-3">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-border p-3 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {item.isVideo ? (
                          <Film className="size-4 text-primary shrink-0" />
                        ) : (
                          <Music className="size-4 text-primary shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{item.file.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatFileSize(item.file.size)}
                            {item.width && item.height ? ` · ${item.width}×${item.height}` : ''}
                            {item.duration > 0 ? ` · ${formatDuration(item.duration)}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.engine && (
                          <Badge variant="outline">{getEngineLabel(item.engine)}</Badge>
                        )}
                        {item.status === 'done' && item.outputBlob && (
                          <Button
                            variant="brand"
                            onClick={() => downloadBlob(item.outputBlob!, item.outputName)}
                          >
                            <Download className="size-3.5" />
                            下载 ({formatFileSize(item.outputBlob.size)})
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive"
                          disabled={processing}
                          onClick={() => setItems((prev) => prev.filter((it) => it.id !== item.id))}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>

                    {item.isVideo ? (
                      <video
                        src={item.outputUrl || item.srcUrl}
                        controls
                        className="w-full max-h-48 rounded bg-black/80"
                      />
                    ) : (
                      <audio
                        src={item.outputUrl || item.srcUrl}
                        controls
                        className="w-full"
                      />
                    )}

                    {item.duration > 0.5 && (
                      <FormField
                        label={`截取片段：${formatDuration(item.trimStart)} - ${formatDuration(item.trimEnd)}`}
                      >
                        <Slider
                          value={[item.trimStart, item.trimEnd]}
                          min={0}
                          max={item.duration}
                          step={0.1}
                          onValueChange={(vals) => {
                            if (Array.isArray(vals) && vals.length >= 2) {
                              setItems((prev) =>
                                prev.map((it) =>
                                  it.id === item.id
                                    ? {
                                        ...it,
                                        trimStart: vals[0] ?? 0,
                                        trimEnd: vals[1] ?? item.duration,
                                      }
                                    : it,
                                ),
                              )
                            }
                          }}
                        />
                      </FormField>
                    )}

                    {item.status === 'processing' && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-muted-foreground">
                          <span>转换中...</span>
                          <span>{item.progress}%</span>
                        </div>
                        <Progress value={item.progress} />
                      </div>
                    )}

                    {item.status === 'error' && item.error && (
                      <Alert variant="destructive">
                        <AlertDescription>{item.error}</AlertDescription>
                      </Alert>
                    )}

                    {item.status === 'done' && item.elapsedMs !== null && (
                      <p className="text-[11px] text-muted-foreground">
                        已完成转换，耗时 {(item.elapsedMs / 1000).toFixed(2)} 秒
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  )
}
