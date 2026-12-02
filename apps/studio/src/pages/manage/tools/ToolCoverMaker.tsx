import {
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
  SimpleTooltip,
  Slider,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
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
import { downloadBlob, pickFiles, RemoveBgModal, SectionCard } from './toolShared'

const COVER_WIDTH = 1146
const COVER_HEIGHT = 717

export function ToolCoverMaker() {
  const editorRef = useRef<CanvasEditorHandle | null>(null)
  const [bgType, setBgType] = useState<'solid' | 'gradient' | 'image'>('gradient')
  const [bgColor, setBgColor] = useState('#6366f1')
  const [gradFrom, setGradFrom] = useState('#6366f1')
  const [gradTo, setGradTo] = useState('#ec4899')
  const [gradAngle, setGradAngle] = useState(135)
  const [bgImageUrl, setBgImageUrl] = useState<string | null>(null)

  const [layers, setLayers] = useState<EditorLayer[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [removeBgTargetId, setRemoveBgTargetId] = useState<string | null>(null)

  const bgUrlRef = useRef<string | null>(null)
  useEffect(() => {
    return () => {
      if (bgUrlRef.current) URL.revokeObjectURL(bgUrlRef.current)
    }
  }, [])

  const selectedLayer = layers.find((l) => l.id === selectedId) ?? null
  const removeBgLayer = layers.find((l) => l.id === removeBgTargetId && l.type === 'image')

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
    setBgType('image')
  }

  const handleAddImage = async () => {
    const files = await pickFiles({ accept: 'image/*', multiple: false })
    const file = files[0]
    if (file) await editorRef.current?.addImageLayer(file)
  }

  const handleDownload = async () => {
    if (!editorRef.current) return
    try {
      const blob = await editorRef.current.exportImage('image/png')
      downloadBlob(blob, `bili-live-cover-${Date.now()}.png`)
      toast.success('直播封面已导出 (1146×717 PNG)')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出失败')
    }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      <div className="xl:col-span-8">
        <SectionCard
          title="B 站直播封面画布 (1146×717)"
          description="16:10 推荐比例，可自由组合渐变底图、主播立绘与大字标题"
          action={
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                onClick={() => void handleAddImage()}
              >
                <ImagePlus className="size-3.5" />
                添加立绘/贴图
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  editorRef.current?.addTextLayer({
                    text: '今晚一起玩！',
                    fontSize: 78,
                    fill: '#ffffff',
                    stroke: '#1e1b4b',
                    strokeWidth: 6,
                  })
                }
              >
                <Type className="size-3.5" />
                添加标题文字
              </Button>
              <Button
                variant="brand"
                onClick={() => void handleDownload()}
              >
                <Download className="size-3.5" />
                导出 PNG
              </Button>
            </div>
          }
        >
          <CanvasEditor
            ref={editorRef}
            width={COVER_WIDTH}
            height={COVER_HEIGHT}
            backgroundColor={bgColor}
            backgroundGradient={
              bgType === 'gradient' ? { from: gradFrom, to: gradTo, angle: gradAngle } : null
            }
            backgroundImage={bgType === 'image' ? bgImageUrl : null}
            storageKey="cover-maker"
            layers={layers}
            selectedId={selectedId}
            onLayersChange={setLayers}
            onSelectId={setSelectedId}
          />
        </SectionCard>
      </div>

      <div className="xl:col-span-4 space-y-4">
        <SectionCard title="封面背景">
          <div className="space-y-3">
            <FormField label="背景类型">
              <Select
                value={bgType}
                onValueChange={(v) => setBgType((v as typeof bgType) ?? 'gradient')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="gradient">渐变背景</SelectItem>
                  <SelectItem value="solid">纯色背景</SelectItem>
                  <SelectItem value="image">自定义图片</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            {bgType === 'solid' && (
              <FormField label="纯色颜色">
                <ColorPicker
                  value={bgColor}
                  onChange={setBgColor}
                />
              </FormField>
            )}

            {bgType === 'gradient' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="起始色">
                    <ColorPicker
                      value={gradFrom}
                      onChange={setGradFrom}
                    />
                  </FormField>
                  <FormField label="结束色">
                    <ColorPicker
                      value={gradTo}
                      onChange={setGradTo}
                    />
                  </FormField>
                </div>
                <FormField label={`渐变角度 (${gradAngle}°)`}>
                  <Slider
                    value={[gradAngle]}
                    min={0}
                    max={360}
                    step={5}
                    onValueChange={(v) => setGradAngle(Array.isArray(v) ? (v[0] ?? 135) : v)}
                  />
                </FormField>
              </div>
            )}

            {bgType === 'image' && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => void handlePickBgImage()}
                >
                  选择背景图片
                </Button>
                {bgImageUrl && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setBgImageUrl(null)
                      setBgType('gradient')
                    }}
                  >
                    移除
                  </Button>
                )}
              </div>
            )}
          </div>
        </SectionCard>

        <SectionCard
          title={`图层 (${layers.length})`}
          action={
            selectedLayer && (
              <div className="flex items-center gap-1">
                <SimpleTooltip content="复制图层">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => editorRef.current?.duplicateSelected()}
                  >
                    <Copy className="size-3.5" />
                  </Button>
                </SimpleTooltip>
                <SimpleTooltip content="删除图层">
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
            <Empty description="暂无图层，可从左上角添加立绘或标题" />
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto scrollbar-thin">
              {layers.map((layer, idx) => {
                const active = layer.id === selectedId
                return (
                  <div
                    key={layer.id}
                    onClick={() => setSelectedId(layer.id)}
                    className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs cursor-pointer ${
                      active ? 'border-primary bg-primary/5' : 'border-border/70 hover:bg-muted/30'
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
          <SectionCard title={`属性：${selectedLayer.name}`}>
            {selectedLayer.type === 'text' ? (
              <div className="space-y-3">
                <FormField label="标题内容">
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
                  <FormField label="字号">
                    <NumberField
                      value={selectedLayer.fontSize}
                      min={12}
                      max={300}
                      onValueChange={(v) => updateSelected({ fontSize: v ?? 64 })}
                    />
                  </FormField>
                  <FormField label="描边宽度">
                    <NumberField
                      value={selectedLayer.strokeWidth}
                      min={0}
                      max={30}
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

                <FormField label="对齐方式">
                  <ToggleGroup
                    value={[selectedLayer.align]}
                    onValueChange={(vals) => {
                      const next = vals[0]
                      if (next === 'left' || next === 'center' || next === 'right') {
                        updateSelected({ align: next })
                      }
                    }}
                  >
                    <ToggleGroupItem value="left">左</ToggleGroupItem>
                    <ToggleGroupItem value="center">中</ToggleGroupItem>
                    <ToggleGroupItem value="right">右</ToggleGroupItem>
                  </ToggleGroup>
                </FormField>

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
                  AI 立绘去背景
                </Button>
              </div>
            )}
          </SectionCard>
        )}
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
