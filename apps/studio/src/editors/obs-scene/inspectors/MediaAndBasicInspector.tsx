import type {
  GroupLayer,
  IframeLayer,
  ImageLayer,
  MarqueeLayer,
  ObsSceneLayer,
  ShapeLayer,
  SlideshowLayer,
  TextLayer,
  VideoLayer,
} from '@vtsuru/scene-core/obs-scene'
import { isSafeHttpUrl } from '@vtsuru/shared'
import {
  Badge,
  Button,
  ColorPicker,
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
  Switch,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import { FolderInput, Maximize2, Plus, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'

import { useAccountDemoMode } from '../../../auth/useAccount'
import { generateSceneId } from '../layerFactories'
import { uploadObsSceneAsset } from '../obsSceneApi'

interface BasicInspectorBaseProps {
  onUpdateLayer: (layerId: string, updater: (layer: ObsSceneLayer) => void, label?: string) => void
}

export function TextLayerInspector({
  layer,
  onUpdateLayer,
}: BasicInspectorBaseProps & { layer: TextLayer }) {
  return (
    <div className="space-y-3">
      <FormField label="文字内容">
        <Textarea
          rows={3}
          value={layer.text.content}
          onChange={(e) =>
            onUpdateLayer(layer.id, (d) => {
              if (d.type === 'text') d.text.content = e.target.value
            })
          }
        />
      </FormField>
      <FormField label="字体">
        <GoogleFontPicker
          value={layer.text.fontFamily}
          onChange={(font) =>
            onUpdateLayer(layer.id, (d) => {
              if (d.type === 'text') d.text.fontFamily = font
            })
          }
        />
      </FormField>
      <div className="grid grid-cols-2 gap-2">
        <FormField label="字号">
          <NumberField
            min={10}
            max={240}
            value={layer.text.fontSize}
            onValueChange={(v) => {
              if (typeof v === 'number') {
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'text') d.text.fontSize = v
                })
              }
            }}
          />
        </FormField>
        <FormField label="字重">
          <NumberField
            min={100}
            max={900}
            step={100}
            value={layer.text.fontWeight}
            onValueChange={(v) => {
              if (typeof v === 'number') {
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'text') d.text.fontWeight = v
                })
              }
            }}
          />
        </FormField>
        <FormField label="文字颜色">
          <ColorPicker
            value={layer.text.color}
            onChange={(c) =>
              onUpdateLayer(layer.id, (d) => {
                if (d.type === 'text') d.text.color = c
              })
            }
          />
        </FormField>
        <FormField label="背景颜色">
          <ColorPicker
            value={layer.text.backgroundColor}
            onChange={(c) =>
              onUpdateLayer(layer.id, (d) => {
                if (d.type === 'text') d.text.backgroundColor = c
              })
            }
          />
        </FormField>
        <FormField label="描边宽度">
          <NumberField
            min={0}
            max={12}
            value={layer.text.strokeWidth}
            onValueChange={(v) => {
              if (typeof v === 'number') {
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'text') d.text.strokeWidth = v
                })
              }
            }}
          />
        </FormField>
        <FormField label="描边颜色">
          <ColorPicker
            value={layer.text.strokeColor}
            onChange={(c) =>
              onUpdateLayer(layer.id, (d) => {
                if (d.type === 'text') d.text.strokeColor = c
              })
            }
          />
        </FormField>
      </div>
      <FormField label="对齐方式">
        <ToggleGroup
          value={[layer.text.align]}
          onValueChange={(vals) => {
            const v = vals[0]
            if (v === 'left' || v === 'center' || v === 'right') {
              onUpdateLayer(layer.id, (d) => {
                if (d.type === 'text') d.text.align = v
              })
            }
          }}
          className="w-full grid grid-cols-3"
        >
          <ToggleGroupItem value="left">居左</ToggleGroupItem>
          <ToggleGroupItem value="center">居中</ToggleGroupItem>
          <ToggleGroupItem value="right">居右</ToggleGroupItem>
        </ToggleGroup>
      </FormField>
    </div>
  )
}

export function ShapeLayerInspector({
  layer,
  onUpdateLayer,
}: BasicInspectorBaseProps & { layer: ShapeLayer }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <FormField label="填充颜色">
          <ColorPicker
            value={layer.shape.fill}
            onChange={(c) =>
              onUpdateLayer(layer.id, (d) => {
                if (d.type === 'shape') d.shape.fill = c
              })
            }
          />
        </FormField>
        <FormField label="边框颜色">
          <ColorPicker
            value={layer.shape.borderColor}
            onChange={(c) =>
              onUpdateLayer(layer.id, (d) => {
                if (d.type === 'shape') d.shape.borderColor = c
              })
            }
          />
        </FormField>
        <FormField label="边框宽度">
          <NumberField
            min={0}
            max={32}
            value={layer.shape.borderWidth}
            onValueChange={(v) => {
              if (typeof v === 'number') {
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'shape') d.shape.borderWidth = v
                })
              }
            }}
          />
        </FormField>
        <FormField label="背景模糊">
          <NumberField
            min={0}
            max={64}
            value={layer.shape.backdropBlur}
            onValueChange={(v) => {
              if (typeof v === 'number') {
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'shape') d.shape.backdropBlur = v
                })
              }
            }}
          />
        </FormField>
      </div>
    </div>
  )
}

export function ImageLayerInspector({
  layer,
  canvasWidth,
  canvasHeight,
  onUpdateLayer,
}: BasicInspectorBaseProps & { layer: ImageLayer; canvasWidth: number; canvasHeight: number }) {
  const isDemoMode = useAccountDemoMode()
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState(false)

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    try {
      const asset = await uploadObsSceneAsset(file, isDemoMode)
      onUpdateLayer(layer.id, (d) => {
        if (d.type !== 'image') return
        d.image.url = asset.url
        if (asset.width > 0 && asset.height > 0) {
          const scale = Math.min(
            1,
            (canvasWidth * 0.5) / asset.width,
            (canvasHeight * 0.5) / asset.height,
          )
          d.width = Math.max(48, Math.round(asset.width * scale))
          d.height = Math.max(48, Math.round(asset.height * scale))
        }
      })
      toast.success('图片素材上传成功')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '上传图片失败')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-3">
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        className="sr-only"
        onChange={(e) => void handleFileChange(e)}
      />
      <Button
        variant="secondary"
        className="w-full"
        disabled={uploading}
        onClick={() => fileRef.current?.click()}
      >
        <Upload className="size-3.5" />
        <span>{uploading ? '上传中...' : '上传本地图片 / 动图'}</span>
      </Button>
      <FormField label="图片 URL">
        <Input
          value={layer.image.url}
          placeholder="https://..."
          onChange={(e) =>
            onUpdateLayer(layer.id, (d) => {
              if (d.type === 'image') d.image.url = e.target.value
            })
          }
        />
      </FormField>
      <FormField label="填充方式">
        <Select
          value={layer.image.objectFit}
          onValueChange={(val) => {
            if (val === 'contain' || val === 'cover' || val === 'fill') {
              onUpdateLayer(layer.id, (d) => {
                if (d.type === 'image') d.image.objectFit = val
              })
            }
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="contain">完整适应 (contain)</SelectItem>
            <SelectItem value="cover">裁切铺满 (cover)</SelectItem>
            <SelectItem value="fill">拉伸填满 (fill)</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
    </div>
  )
}

export function VideoLayerInspector({
  layer,
  onUpdateLayer,
}: BasicInspectorBaseProps & { layer: VideoLayer }) {
  return (
    <div className="space-y-3">
      <FormField label="视频 URL">
        <Input
          value={layer.video.url}
          placeholder="https://.../bg.webm"
          onChange={(e) =>
            onUpdateLayer(layer.id, (d) => {
              if (d.type === 'video') d.video.url = e.target.value
            })
          }
        />
      </FormField>
      <FormField label="填充方式">
        <Select
          value={layer.video.objectFit}
          onValueChange={(val) => {
            if (val === 'contain' || val === 'cover' || val === 'fill') {
              onUpdateLayer(layer.id, (d) => {
                if (d.type === 'video') d.video.objectFit = val
              })
            }
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="cover">裁切铺满 (cover)</SelectItem>
            <SelectItem value="contain">完整适应 (contain)</SelectItem>
            <SelectItem value="fill">拉伸填满 (fill)</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
      <SettingRow
        variant="compact"
        title="循环播放"
      >
        <Switch
          size="sm"
          checked={layer.video.loop}
          onCheckedChange={(checked) =>
            onUpdateLayer(layer.id, (d) => {
              if (d.type === 'video') d.video.loop = checked
            })
          }
        />
      </SettingRow>
      <SettingRow
        variant="compact"
        title="静音播放"
      >
        <Switch
          size="sm"
          checked={layer.video.muted}
          onCheckedChange={(checked) =>
            onUpdateLayer(layer.id, (d) => {
              if (d.type === 'video') d.video.muted = checked
            })
          }
        />
      </SettingRow>
    </div>
  )
}

export function MarqueeLayerInspector({
  layer,
  onUpdateLayer,
}: BasicInspectorBaseProps & { layer: MarqueeLayer }) {
  const isDemoMode = useAccountDemoMode()
  const multiRef = useRef<HTMLInputElement | null>(null)
  const [newUrl, setNewUrl] = useState('')
  const [uploading, setUploading] = useState(false)

  const handleMultiUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length === 0) return
    setUploading(true)
    try {
      const uploaded = await Promise.all(
        files.map(async (file) => {
          const asset = await uploadObsSceneAsset(file, isDemoMode)
          return { id: generateSceneId('mi'), url: asset.url, label: file.name }
        }),
      )
      onUpdateLayer(layer.id, (d) => {
        if (d.type === 'marquee') d.marquee.images.push(...uploaded)
      })
      toast.success(`已上传 ${uploaded.length} 张图片`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '上传图片失败')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-3">
      <FormField label="内容类型">
        <ToggleGroup
          value={[layer.marquee.mode]}
          onValueChange={(vals) => {
            const v = vals[0]
            if (v === 'text' || v === 'image') {
              onUpdateLayer(layer.id, (d) => {
                if (d.type === 'marquee') d.marquee.mode = v
              })
            }
          }}
          className="w-full grid grid-cols-2"
        >
          <ToggleGroupItem value="text">文字走马灯</ToggleGroupItem>
          <ToggleGroupItem value="image">图片走马灯</ToggleGroupItem>
        </ToggleGroup>
      </FormField>

      <div className="grid grid-cols-2 gap-2">
        <FormField label="滚动方向">
          <Select
            value={layer.marquee.direction}
            onValueChange={(val) => {
              if (val === 'left' || val === 'right' || val === 'up' || val === 'down') {
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'marquee') d.marquee.direction = val
                })
              }
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="left">向左</SelectItem>
              <SelectItem value="right">向右</SelectItem>
              <SelectItem value="up">向上</SelectItem>
              <SelectItem value="down">向下</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="速度 (px/s)">
          <NumberField
            min={10}
            max={600}
            value={layer.marquee.speed}
            onValueChange={(v) => {
              if (typeof v === 'number') {
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'marquee') d.marquee.speed = v
                })
              }
            }}
          />
        </FormField>
      </div>

      {layer.marquee.mode === 'text' ? (
        <>
          <FormField label="滚动内容（每行一条）">
            <Textarea
              rows={4}
              value={layer.marquee.items.join('\n')}
              onChange={(e) =>
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'marquee') {
                    d.marquee.items = e.target.value.split('\n')
                  }
                })
              }
            />
          </FormField>
          <FormField label="字体">
            <GoogleFontPicker
              value={layer.marquee.fontFamily}
              onChange={(font) =>
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'marquee') d.marquee.fontFamily = font
                })
              }
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="分隔符">
              <Input
                value={layer.marquee.separator}
                onChange={(e) =>
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'marquee') d.marquee.separator = e.target.value
                  })
                }
              />
            </FormField>
            <FormField label="字号">
              <NumberField
                min={12}
                max={180}
                value={layer.marquee.fontSize}
                onValueChange={(v) => {
                  if (typeof v === 'number') {
                    onUpdateLayer(layer.id, (d) => {
                      if (d.type === 'marquee') d.marquee.fontSize = v
                    })
                  }
                }}
              />
            </FormField>
            <FormField label="文字色">
              <ColorPicker
                value={layer.marquee.color}
                onChange={(c) =>
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'marquee') d.marquee.color = c
                  })
                }
              />
            </FormField>
            <FormField label="背景色">
              <ColorPicker
                value={layer.marquee.backgroundColor}
                onChange={(c) =>
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'marquee') d.marquee.backgroundColor = c
                  })
                }
              />
            </FormField>
          </div>
        </>
      ) : (
        <>
          <input
            ref={multiRef}
            type="file"
            multiple
            accept="image/*"
            className="sr-only"
            onChange={(e) => void handleMultiUpload(e)}
          />
          <Button
            variant="secondary"
            className="w-full"
            disabled={uploading}
            onClick={() => multiRef.current?.click()}
          >
            <Upload className="size-3.5" />
            <span>{uploading ? '上传中...' : '批量上传本地图片'}</span>
          </Button>
          <div className="flex items-center gap-1.5">
            <Input
              value={newUrl}
              placeholder="粘贴图片直链 URL..."
              onChange={(e) => setNewUrl(e.target.value)}
            />
            <SimpleTooltip content="添加图片">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="添加图片"
                onClick={() => {
                  const trimmed = newUrl.trim()
                  if (!trimmed) return
                  onUpdateLayer(layer.id, (d) => {
                    if (d.type === 'marquee') {
                      d.marquee.images.push({ id: generateSceneId('mi'), url: trimmed })
                    }
                  })
                  setNewUrl('')
                }}
              >
                <Plus className="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>
          {layer.marquee.images.map((img, idx) => (
            <div
              key={img.id}
              className="flex items-center gap-1.5 rounded border border-border bg-muted/30 px-2 py-1"
            >
              <span className="flex-1 min-w-0 truncate text-[11px]">{img.label || img.url}</span>
              <SimpleTooltip content="移除图片">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="移除图片"
                  onClick={() =>
                    onUpdateLayer(layer.id, (d) => {
                      if (d.type === 'marquee') d.marquee.images.splice(idx, 1)
                    })
                  }
                >
                  <Trash2 className="size-3 text-destructive" />
                </Button>
              </SimpleTooltip>
            </div>
          ))}
        </>
      )}
    </div>
  )
}

export function SlideshowLayerInspector({
  layer,
  onUpdateLayer,
}: BasicInspectorBaseProps & { layer: SlideshowLayer }) {
  const isDemoMode = useAccountDemoMode()
  const multiRef = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState(false)

  const handleMultiUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length === 0) return
    setUploading(true)
    try {
      const uploaded = await Promise.all(
        files.map(async (file) => {
          const asset = await uploadObsSceneAsset(file, isDemoMode)
          return { id: generateSceneId('slide'), url: asset.url, label: file.name }
        }),
      )
      onUpdateLayer(layer.id, (d) => {
        if (d.type === 'slideshow') d.slideshow.images.push(...uploaded)
      })
      toast.success(`已上传 ${uploaded.length} 张轮播图`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '上传轮播图失败')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <FormField label="轮播间隔 (秒)">
          <NumberField
            min={1}
            max={120}
            value={layer.slideshow.intervalSec}
            onValueChange={(v) => {
              if (typeof v === 'number') {
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'slideshow') d.slideshow.intervalSec = v
                })
              }
            }}
          />
        </FormField>
        <FormField label="切换动画">
          <Select
            value={layer.slideshow.transition}
            onValueChange={(val) => {
              if (val === 'fade' || val === 'slide' || val === 'none') {
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'slideshow') d.slideshow.transition = val
                })
              }
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="fade">淡入淡出</SelectItem>
              <SelectItem value="slide">滑动</SelectItem>
              <SelectItem value="none">无动画</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>
      <SettingRow
        variant="compact"
        title="显示指示点"
      >
        <Switch
          size="sm"
          checked={layer.slideshow.showDots}
          onCheckedChange={(checked) =>
            onUpdateLayer(layer.id, (d) => {
              if (d.type === 'slideshow') d.slideshow.showDots = checked
            })
          }
        />
      </SettingRow>

      <input
        ref={multiRef}
        type="file"
        multiple
        accept="image/*"
        className="sr-only"
        onChange={(e) => void handleMultiUpload(e)}
      />
      <div className="flex items-center gap-1.5">
        <Button
          variant="secondary"
          size="xs"
          className="flex-1"
          disabled={uploading}
          onClick={() => multiRef.current?.click()}
        >
          <Upload className="size-3.5" />
          <span>{uploading ? '上传中...' : '批量上传图片'}</span>
        </Button>
        <Button
          variant="outline"
          size="xs"
          onClick={() =>
            onUpdateLayer(layer.id, (d) => {
              if (d.type === 'slideshow') {
                d.slideshow.images.push({ id: generateSceneId('slide'), url: '' })
              }
            })
          }
        >
          <Plus className="size-3" />
          <span>URL</span>
        </Button>
      </div>
      {layer.slideshow.images.map((img, idx) => (
        <div
          key={img.id}
          className="flex items-center gap-1.5"
        >
          <Input
            value={img.url}
            placeholder="https://..."
            onChange={(e) =>
              onUpdateLayer(layer.id, (d) => {
                if (d.type === 'slideshow' && d.slideshow.images[idx]) {
                  d.slideshow.images[idx].url = e.target.value
                }
              })
            }
          />
          <SimpleTooltip content="删除轮播图">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="删除轮播图"
              onClick={() =>
                onUpdateLayer(layer.id, (d) => {
                  if (d.type === 'slideshow') d.slideshow.images.splice(idx, 1)
                })
              }
            >
              <Trash2 className="size-3.5 text-destructive" />
            </Button>
          </SimpleTooltip>
        </div>
      ))}
    </div>
  )
}

export function IframeLayerInspector({
  layer,
  onUpdateLayer,
}: BasicInspectorBaseProps & { layer: IframeLayer }) {
  const invalidUrl = Boolean(layer.iframe.url.trim() && !isSafeHttpUrl(layer.iframe.url))
  return (
    <div className="space-y-3">
      <FormField
        label="网页地址 (http/https)"
        error={invalidUrl ? '请输入合法的 http:// 或 https:// 网址' : undefined}
      >
        <Input
          value={layer.iframe.url}
          placeholder="https://..."
          onChange={(e) =>
            onUpdateLayer(layer.id, (d) => {
              if (d.type === 'iframe') d.iframe.url = e.target.value
            })
          }
        />
      </FormField>
      <SettingRow
        variant="compact"
        title="允许鼠标交互"
      >
        <Switch
          size="sm"
          checked={layer.iframe.interactable}
          onCheckedChange={(checked) =>
            onUpdateLayer(layer.id, (d) => {
              if (d.type === 'iframe') d.iframe.interactable = checked
            })
          }
        />
      </SettingRow>
    </div>
  )
}

export function GroupLayerInspector({
  layer,
  onUpdateLayer,
  onEnterGroup,
  onFitGroupBounds,
}: BasicInspectorBaseProps & {
  layer: GroupLayer
  onEnterGroup: (groupId: string) => void
  onFitGroupBounds: (groupId: string) => void
}) {
  return (
    <div className="space-y-3">
      <div className="flex-between">
        <span className="text-xs font-semibold text-foreground">分组容器</span>
        <Badge variant="secondary">{layer.group.childIds.length} 个子项</Badge>
      </div>
      <SettingRow
        variant="compact"
        title="随组等比缩放子图层"
      >
        <Switch
          size="sm"
          checked={layer.group.scaleChildren !== false}
          onCheckedChange={(checked) =>
            onUpdateLayer(layer.id, (d) => {
              if (d.type === 'group') d.group.scaleChildren = checked
            })
          }
        />
      </SettingRow>
      <SettingRow
        variant="compact"
        title="裁切溢出内容"
      >
        <Switch
          size="sm"
          checked={Boolean(layer.group.clipContent)}
          onCheckedChange={(checked) =>
            onUpdateLayer(layer.id, (d) => {
              if (d.type === 'group') d.group.clipContent = checked
            })
          }
        />
      </SettingRow>
      <div className="grid grid-cols-2 gap-1.5">
        <Button
          variant="secondary"
          size="xs"
          onClick={() => onEnterGroup(layer.id)}
        >
          <FolderInput className="size-3.5" />
          <span>组内编辑</span>
        </Button>
        <Button
          variant="outline"
          size="xs"
          onClick={() => onFitGroupBounds(layer.id)}
        >
          <Maximize2 className="size-3.5" />
          <span>自适应边界</span>
        </Button>
      </div>
    </div>
  )
}
