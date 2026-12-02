import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  ColorPicker,
  Empty,
  FormField,
  GoogleFontPicker,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  SimpleTooltip,
  Slider,
  Switch,
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  ImagePlus,
  Trash2,
  Type,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { CanvasEditor, type CanvasEditorHandle, type EditorLayer } from './CanvasEditor'
import { downloadBlob, formatFileSize, pickFiles, RemoveBgModal, SectionCard } from './toolShared'

export function ToolStickerMaker() {
  const editorRef = useRef<CanvasEditorHandle | null>(null)
  const [size, setSize] = useState(300)
  const [format, setFormat] = useState<'png' | 'jpeg'>('png')
  const [quality, setQuality] = useState(0.92)
  const [bgColor, setBgColor] = useState('#ffffff')
  const [transparentBg, setTransparentBg] = useState(false)
  const [bgImageUrl, setBgImageUrl] = useState<string | null>(null)

  const [layers, setLayers] = useState<EditorLayer[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [lastBlobSize, setLastBlobSize] = useState(0)
  const [removeBgTargetId, setRemoveBgTargetId] = useState<string | null>(null)

  const bgUrlRef = useRef<string | null>(null)
  useEffect(() => {
    return () => {
      if (bgUrlRef.current) URL.revokeObjectURL(bgUrlRef.current)
    }
  }, [])

  const selectedLayer = layers.find((l) => l.id === selectedId) ?? null
  const removeBgLayer = layers.find((l) => l.id === removeBgTargetId && l.type === 'image')
  const sizeExceeded = lastBlobSize > 1024 * 1024

  const updateSelected = (patch: Partial<EditorLayer>) => {
    if (!selectedId) return
    setLayers((prev) =>
      prev.map((l) => (l.id === selectedId ? ({ ...l, ...patch } as EditorLayer) : l)),
    )
  }

  const moveLayer = (idx: number, delta: -1 | 1) => {
    const target = idx + delta
    if (target < 0 || target >= layers.length) return
    setLayers((prev) => {
      const next = [...prev]
      const [moved] = next.splice(idx, 1)
      if (moved) next.splice(target, 0, moved)
      return next
    })
  }

  const handlePickBgImage = async () => {
    const files = await pickFiles({ accept: 'image/*', multiple: false })
    const file = files[0]
    if (!file) return
    if (bgUrlRef.current) URL.revokeObjectURL(bgUrlRef.current)
    const url = URL.createObjectURL(file)
    bgUrlRef.current = url
    setBgImageUrl(url)
    setTransparentBg(false)
  }

  const handleAddImageLayer = async () => {
    const files = await pickFiles({ accept: 'image/*', multiple: false })
    const file = files[0]
    if (file) await editorRef.current?.addImageLayer(file)
  }

  const handleDownload = async () => {
    if (!editorRef.current) return
    try {
      const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png'
      const blob = await editorRef.current.exportImage(
        mime,
        format === 'jpeg' ? quality : undefined,
      )
      setLastBlobSize(blob.size)
      downloadBlob(blob, `sticker-${size}x${size}.${format === 'jpeg' ? 'jpg' : 'png'}`)
      if (blob.size > 1024 * 1024) {
        toast.warning(`已导出，但文件大小 (${formatFileSize(blob.size)}) 超过 B 站 1MB 限制`)
      } else {
        toast.success(`表情包已导出 (${formatFileSize(blob.size)})`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出失败')
    }
  }

  return (
    <div className="space-y-4">
      {sizeExceeded && (
        <Alert variant="destructive">
          <AlertDescription>
            最近一次导出体积为 {formatFileSize(lastBlobSize)}，超过了 B 站表情包 1MB 限制，建议切换
            JPEG 格式或适当调低导出质量。
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-7 space-y-4">
          <SectionCard
            title="表情包画布"
            description="默认 300×300 px 规格；支持拖拽移动、缩放、旋转图层与本地草稿自动保存"
            action={
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => void handleAddImageLayer()}
                >
                  <ImagePlus className="size-3.5" />
                  添加图片
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    editorRef.current?.addTextLayer({
                      text: '好耶！',
                      fontSize: 42,
                      fill: '#ffffff',
                      stroke: '#000000',
                      strokeWidth: 4,
                    })
                  }
                >
                  <Type className="size-3.5" />
                  添加文字
                </Button>
                <Button
                  variant="brand"
                  onClick={() => void handleDownload()}
                >
                  <Download className="size-3.5" />
                  导出表情包
                </Button>
              </div>
            }
          >
            <CanvasEditor
              ref={editorRef}
              width={size}
              height={size}
              backgroundColor={transparentBg && format === 'png' ? 'transparent' : bgColor}
              backgroundImage={bgImageUrl}
              storageKey="sticker-maker"
              layers={layers}
              selectedId={selectedId}
              onLayersChange={setLayers}
              onSelectId={setSelectedId}
            />
          </SectionCard>
        </div>

        <div className="xl:col-span-5 space-y-4">
          <SectionCard title="规格与画布背景">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <FormField label="正方形尺寸 (px)">
                  <NumberField
                    value={size}
                    min={100}
                    max={1024}
                    step={20}
                    onValueChange={(v) => setSize(Math.max(100, Math.min(1024, v ?? 300)))}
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
                      <SelectItem value="png">PNG (支持透明)</SelectItem>
                      <SelectItem value="jpeg">JPEG (体积更小)</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              {format === 'jpeg' && (
                <FormField label={`JPEG 质量 (${Math.round(quality * 100)}%)`}>
                  <Slider
                    value={[quality]}
                    min={0.2}
                    max={1}
                    step={0.05}
                    onValueChange={(v) => setQuality(Array.isArray(v) ? (v[0] ?? 0.92) : v)}
                  />
                </FormField>
              )}

              <SettingRow title="透明画布底色 (仅 PNG)">
                <Switch
                  checked={transparentBg}
                  disabled={format !== 'png'}
                  onCheckedChange={setTransparentBg}
                />
              </SettingRow>

              <div className="flex items-center justify-between gap-3">
                <FormField
                  label="底色"
                  className="flex-1"
                >
                  <ColorPicker
                    value={bgColor}
                    disabled={transparentBg && format === 'png'}
                    onChange={setBgColor}
                  />
                </FormField>
                <div className="flex items-center gap-1.5 mt-5">
                  <Button
                    variant="outline"
                    onClick={() => void handlePickBgImage()}
                  >
                    背景图
                  </Button>
                  {bgImageUrl && (
                    <Button
                      variant="ghost"
                      onClick={() => setBgImageUrl(null)}
                    >
                      清除
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title={`图层列表 (${layers.length})`}
            action={
              selectedLayer && (
                <div className="flex items-center gap-1">
                  <SimpleTooltip content="复制选中图层">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => editorRef.current?.duplicateSelected()}
                    >
                      <Copy className="size-3.5" />
                    </Button>
                  </SimpleTooltip>
                  <SimpleTooltip content="删除选中图层">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      onClick={() => editorRef.current?.deleteSelected()}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </SimpleTooltip>
                </div>
              )
            }
          >
            {layers.length === 0 ? (
              <Empty description="暂无图层，点击上方按钮添加图片或文字" />
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto scrollbar-thin">
                {layers.map((layer, idx) => {
                  const active = layer.id === selectedId
                  return (
                    <div
                      key={layer.id}
                      onClick={() => setSelectedId(layer.id)}
                      className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs cursor-pointer ${
                        active
                          ? 'border-primary bg-primary/5'
                          : 'border-border/70 hover:bg-muted/30'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge variant="outline">{layer.type === 'text' ? '文字' : '图片'}</Badge>
                        <span className="truncate font-medium">{layer.name}</span>
                      </div>
                      <div
                        className="flex items-center gap-0.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onClick={() =>
                            setLayers((prev) =>
                              prev.map((l) =>
                                l.id === layer.id ? { ...l, visible: !l.visible } : l,
                              ),
                            )
                          }
                        >
                          {layer.visible ? (
                            <Eye className="size-3" />
                          ) : (
                            <EyeOff className="size-3 text-muted-foreground" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          disabled={idx === 0}
                          onClick={() => moveLayer(idx, -1)}
                        >
                          <ArrowUp className="size-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          disabled={idx === layers.length - 1}
                          onClick={() => moveLayer(idx, 1)}
                        >
                          <ArrowDown className="size-3" />
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </SectionCard>

          {selectedLayer && (
            <SectionCard title={`图层属性：${selectedLayer.name}`}>
              {selectedLayer.type === 'text' ? (
                <div className="space-y-3">
                  <FormField label="文字内容">
                    <Textarea
                      rows={2}
                      value={selectedLayer.text}
                      onChange={(e) => updateSelected({ text: e.target.value })}
                    />
                  </FormField>
                  <FormField label="字体">
                    <GoogleFontPicker
                      value={
                        selectedLayer.fontFamily === 'sans-serif' ? '' : selectedLayer.fontFamily
                      }
                      onChange={(fam) => updateSelected({ fontFamily: fam || 'sans-serif' })}
                    />
                  </FormField>
                  <div className="grid grid-cols-2 gap-3">
                    <FormField label={`字号 (${selectedLayer.fontSize}px)`}>
                      <NumberField
                        value={selectedLayer.fontSize}
                        min={10}
                        max={240}
                        onValueChange={(v) => updateSelected({ fontSize: v ?? 36 })}
                      />
                    </FormField>
                    <FormField label="描边宽度">
                      <NumberField
                        value={selectedLayer.strokeWidth}
                        min={0}
                        max={20}
                        onValueChange={(v) => updateSelected({ strokeWidth: v ?? 0 })}
                      />
                    </FormField>
                    <FormField label="文字颜色">
                      <ColorPicker
                        value={selectedLayer.fill}
                        onChange={(fill) => updateSelected({ fill })}
                      />
                    </FormField>
                    <FormField label="描边颜色">
                      <ColorPicker
                        value={selectedLayer.stroke}
                        onChange={(stroke) => updateSelected({ stroke })}
                      />
                    </FormField>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant={selectedLayer.bold ? 'default' : 'outline'}
                      onClick={() => updateSelected({ bold: !selectedLayer.bold })}
                    >
                      粗体
                    </Button>
                    <Button
                      variant={selectedLayer.italic ? 'default' : 'outline'}
                      onClick={() => updateSelected({ italic: !selectedLayer.italic })}
                    >
                      斜体
                    </Button>
                    <Button
                      variant={selectedLayer.underline ? 'default' : 'outline'}
                      onClick={() => updateSelected({ underline: !selectedLayer.underline })}
                    >
                      下划线
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <FormField label="图层名称">
                    <Input
                      value={selectedLayer.name}
                      onChange={(e) => updateSelected({ name: e.target.value })}
                    />
                  </FormField>
                  <FormField label={`不透明度 (${Math.round(selectedLayer.opacity * 100)}%)`}>
                    <Slider
                      value={[selectedLayer.opacity]}
                      min={0.1}
                      max={1}
                      step={0.05}
                      onValueChange={(v) =>
                        updateSelected({ opacity: Array.isArray(v) ? (v[0] ?? 1) : v })
                      }
                    />
                  </FormField>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => setRemoveBgTargetId(selectedLayer.id)}
                  >
                    <Eraser className="size-3.5" />
                    AI 一键去背景
                  </Button>
                </div>
              )}
            </SectionCard>
          )}
        </div>
      </div>

      {removeBgTargetId && removeBgLayer?.type === 'image' && (
        <RemoveBgModal
          key={removeBgTargetId}
          open={Boolean(removeBgTargetId)}
          onOpenChange={(o) => {
            if (!o) setRemoveBgTargetId(null)
          }}
          sourceSrc={removeBgLayer.src}
          onApply={(blob) =>
            void editorRef.current?.replaceImageLayerSource(removeBgTargetId, blob)
          }
        />
      )}
    </div>
  )
}
