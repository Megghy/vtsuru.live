import { acquireGoogleFont, getGoogleFontFamilyCss } from '@vtsuru/shared'
import { Button, Popconfirm, SimpleTooltip, Spin, toast } from '@vtsuru/ui'
import { Download, Redo2, Trash2, Undo2, Upload } from 'lucide-react'
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'

import { pickFiles } from './toolShared'

type LayerType = 'image' | 'text'

interface BaseLayer {
  id: string
  type: LayerType
  x: number
  y: number
  rotation: number
  scaleX: number
  scaleY: number
  visible: boolean
  name: string
}

export interface ImageLayer extends BaseLayer {
  type: 'image'
  src: string
  width: number
  height: number
  opacity: number
  stroke: string
  strokeWidth: number
}

export interface TextLayer extends BaseLayer {
  type: 'text'
  text: string
  fontSize: number
  fontFamily: string
  fill: string
  stroke: string
  strokeWidth: number
  align: 'left' | 'center' | 'right'
  bold: boolean
  italic: boolean
  underline: boolean
}

export type EditorLayer = ImageLayer | TextLayer

export interface CanvasEditorHandle {
  addImageLayer: (source: File | Blob | string, name?: string) => Promise<void>
  addTextLayer: (defaults?: Partial<TextLayer>) => void
  replaceImageLayerSource: (layerId: string, blob: Blob) => Promise<void>
  deleteSelected: () => void
  duplicateSelected: () => void
  exportImage: (mime?: 'image/png' | 'image/jpeg', quality?: number) => Promise<Blob>
  clearAll: () => void
}

interface CanvasEditorProps {
  ref?: Ref<CanvasEditorHandle>
  width: number
  height: number
  backgroundColor: string
  backgroundGradient?: { from: string; to: string; angle: number } | null
  backgroundImage?: string | null
  storageKey?: string
  layers: EditorLayer[]
  selectedId: string | null
  onLayersChange: (layers: EditorLayer[]) => void
  onSelectId: (id: string | null) => void
}

type KonvaModule = typeof import('konva').default

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('图片加载失败'))
    img.src = src
  })
}

function fileOrBlobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.readAsDataURL(blob)
  })
}

export function CanvasEditor({
  ref,
  width,
  height,
  backgroundColor,
  backgroundGradient = null,
  backgroundImage = null,
  storageKey,
  layers,
  selectedId,
  onLayersChange,
  onSelectId,
}: CanvasEditorProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const stageHostRef = useRef<HTMLDivElement | null>(null)
  const konvaRef = useRef<KonvaModule | null>(null)
  const stageRef = useRef<import('konva').default.Stage | null>(null)
  const bgLayerRef = useRef<import('konva').default.Layer | null>(null)
  const contentLayerRef = useRef<import('konva').default.Layer | null>(null)
  const transformerRef = useRef<import('konva').default.Transformer | null>(null)
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map())

  const [konvaReady, setKonvaReady] = useState(false)
  const [stageSize, setStageSize] = useState({ w: 600, h: 400, scale: 1 })
  const [history, setHistory] = useState<EditorLayer[][]>([])
  const [historyIdx, setHistoryIdx] = useState(-1)

  const layersRef = useRef(layers)
  const selectedIdRef = useRef(selectedId)
  const onLayersChangeRef = useRef(onLayersChange)
  const onSelectIdRef = useRef(onSelectId)

  useEffect(() => {
    layersRef.current = layers
  }, [layers])
  useEffect(() => {
    selectedIdRef.current = selectedId
  }, [selectedId])
  useEffect(() => {
    onLayersChangeRef.current = onLayersChange
  }, [onLayersChange])
  useEffect(() => {
    onSelectIdRef.current = onSelectId
  }, [onSelectId])

  const commitLayers = useCallback(
    (next: EditorLayer[], recordHistory = true) => {
      onLayersChangeRef.current(next)
      if (storageKey) {
        try {
          localStorage.setItem(`vtsuru:tool-draft:${storageKey}`, JSON.stringify(next))
        } catch {
          // 忽略超限草稿写入
        }
      }
      if (recordHistory) {
        setHistory((prev) => {
          const sliced = prev.slice(0, historyIdx + 1)
          const updated = [...sliced, structuredClone(next)].slice(-30)
          setHistoryIdx(updated.length - 1)
          return updated
        })
      }
    },
    [historyIdx, storageKey],
  )

  // 计算画布自适应容器尺寸
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const updateSize = () => {
      const maxW = Math.max(240, el.clientWidth - 16)
      const maxH = 520
      const scale = Math.min(maxW / width, maxH / height, 1)
      setStageSize({
        w: Math.max(120, Math.round(width * scale)),
        h: Math.max(120, Math.round(height * scale)),
        scale,
      })
    }
    updateSize()
    const obs = new ResizeObserver(updateSize)
    obs.observe(el)
    return () => obs.disconnect()
  }, [width, height])

  // 初始化 Konva Stage & 恢复本地草稿
  useEffect(() => {
    let cancelled = false
    const host = stageHostRef.current
    if (!host) return

    void import('konva').then((mod) => {
      if (cancelled) return
      const Konva = mod.default
      konvaRef.current = Konva

      const stage = new Konva.Stage({
        container: host,
        width: stageSize.w,
        height: stageSize.h,
        scaleX: stageSize.scale,
        scaleY: stageSize.scale,
      })

      const bgLayer = new Konva.Layer({ listening: false })
      const contentLayer = new Konva.Layer()
      const transformer = new Konva.Transformer({
        rotateEnabled: true,
        enabledAnchors: [
          'top-left',
          'top-center',
          'top-right',
          'middle-left',
          'middle-right',
          'bottom-left',
          'bottom-center',
          'bottom-right',
        ],
        boundBoxFunc: (oldBox, newBox) =>
          newBox.width < 12 || newBox.height < 12 ? oldBox : newBox,
      })

      contentLayer.add(transformer)
      stage.add(bgLayer)
      stage.add(contentLayer)

      stage.on('mousedown touchstart', (e) => {
        if (e.target === stage) {
          onSelectIdRef.current(null)
        }
      })

      stageRef.current = stage
      bgLayerRef.current = bgLayer
      contentLayerRef.current = contentLayer
      transformerRef.current = transformer
      setKonvaReady(true)

      if (storageKey && layersRef.current.length === 0) {
        try {
          const saved = localStorage.getItem(`vtsuru:tool-draft:${storageKey}`)
          if (saved) {
            const parsed = JSON.parse(saved)
            if (Array.isArray(parsed) && parsed.length > 0) {
              onLayersChangeRef.current(parsed as EditorLayer[])
              setHistory([parsed as EditorLayer[]])
              setHistoryIdx(0)
            }
          }
        } catch {
          // 忽略损坏草稿
        }
      }
    })

    return () => {
      cancelled = true
      stageRef.current?.destroy()
      stageRef.current = null
      bgLayerRef.current = null
      contentLayerRef.current = null
      transformerRef.current = null
    }
    // Stage 仅初始化一次，尺寸由下面 effect 动态更新
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey])

  // 更新舞台像素尺寸与缩放
  useEffect(() => {
    const stage = stageRef.current
    if (!stage || !konvaReady) return
    stage.width(stageSize.w)
    stage.height(stageSize.h)
    stage.scale({ x: stageSize.scale, y: stageSize.scale })
    stage.batchDraw()
  }, [konvaReady, stageSize])

  // 渲染背景层
  useEffect(() => {
    const Konva = konvaRef.current
    const bgLayer = bgLayerRef.current
    if (!Konva || !bgLayer || !konvaReady) return

    let cancelled = false

    const drawBg = async () => {
      bgLayer.destroyChildren()

      if (backgroundImage) {
        try {
          let img = imageCacheRef.current.get(backgroundImage)
          if (!img) {
            img = await loadImageElement(backgroundImage)
            imageCacheRef.current.set(backgroundImage, img)
          }
          if (cancelled) return
          const scale = Math.max(width / img.width, height / img.height)
          const dw = img.width * scale
          const dh = img.height * scale
          bgLayer.add(
            new Konva.Image({
              image: img,
              x: (width - dw) / 2,
              y: (height - dh) / 2,
              width: dw,
              height: dh,
            }),
          )
        } catch {
          bgLayer.add(new Konva.Rect({ x: 0, y: 0, width, height, fill: backgroundColor }))
        }
      } else if (backgroundGradient) {
        const rad = (backgroundGradient.angle * Math.PI) / 180
        const cos = Math.cos(rad)
        const sin = Math.sin(rad)
        const cx = width / 2
        const cy = height / 2
        const len = Math.max(width, height)
        bgLayer.add(
          new Konva.Rect({
            x: 0,
            y: 0,
            width,
            height,
            fillLinearGradientStartPoint: { x: cx - (cos * len) / 2, y: cy - (sin * len) / 2 },
            fillLinearGradientEndPoint: { x: cx + (cos * len) / 2, y: cy + (sin * len) / 2 },
            fillLinearGradientColorStops: [0, backgroundGradient.from, 1, backgroundGradient.to],
          }),
        )
      } else {
        bgLayer.add(new Konva.Rect({ x: 0, y: 0, width, height, fill: backgroundColor }))
      }
      bgLayer.batchDraw()
    }

    void drawBg()
    return () => {
      cancelled = true
    }
  }, [backgroundColor, backgroundGradient, backgroundImage, height, konvaReady, width])

  // 渲染内容图层并同步 Transformer
  useEffect(() => {
    const Konva = konvaRef.current
    const contentLayer = contentLayerRef.current
    const transformer = transformerRef.current
    if (!Konva || !contentLayer || !transformer || !konvaReady) return

    let cancelled = false

    const syncLayers = async () => {
      // 确保所有 Google Fonts 加载
      const textFamilies = Array.from(
        new Set(
          layers
            .filter((l): l is TextLayer => l.type === 'text')
            .map((l) => l.fontFamily)
            .filter((f) => f && f !== 'sans-serif'),
        ),
      )
      for (const fam of textFamilies) {
        void acquireGoogleFont(fam)
      }

      // 预加载缺失图片
      await Promise.all(
        layers
          .filter((l): l is ImageLayer => l.type === 'image')
          .map(async (l) => {
            if (!imageCacheRef.current.has(l.src)) {
              try {
                const img = await loadImageElement(l.src)
                imageCacheRef.current.set(l.src, img)
              } catch {
                // 忽略单张加载失败
              }
            }
          }),
      )
      if (cancelled) return

      for (const child of contentLayer.getChildren().slice()) {
        if (child !== transformer) child.destroy()
      }

      let selectedNode: import('konva').default.Node | null = null

      for (const layer of layers) {
        if (!layer.visible) continue
        if (layer.type === 'text') {
          const styleStr = [layer.bold ? 'bold' : '', layer.italic ? 'italic' : '']
            .filter(Boolean)
            .join(' ')
          const node = new Konva.Text({
            id: layer.id,
            x: layer.x,
            y: layer.y,
            rotation: layer.rotation,
            scaleX: layer.scaleX,
            scaleY: layer.scaleY,
            draggable: true,
            text: layer.text,
            fontSize: layer.fontSize,
            fontFamily:
              getGoogleFontFamilyCss(layer.fontFamily) || layer.fontFamily || 'sans-serif',
            fill: layer.fill,
            stroke: layer.strokeWidth > 0 ? layer.stroke : undefined,
            strokeWidth: layer.strokeWidth,
            align: layer.align,
            fontStyle: styleStr || 'normal',
            textDecoration: layer.underline ? 'underline' : '',
          })
          node.on('mousedown touchstart', () => onSelectIdRef.current(layer.id))
          node.on('dragend transformend', () => {
            const next = layersRef.current.map((item) =>
              item.id === layer.id
                ? {
                    ...item,
                    x: Math.round(node.x()),
                    y: Math.round(node.y()),
                    rotation: Math.round(node.rotation()),
                    scaleX: Number(node.scaleX().toFixed(3)),
                    scaleY: Number(node.scaleY().toFixed(3)),
                  }
                : item,
            )
            commitLayers(next)
          })
          contentLayer.add(node)
          if (layer.id === selectedId) selectedNode = node
        } else {
          const imgEl = imageCacheRef.current.get(layer.src)
          if (!imgEl) continue
          const node = new Konva.Image({
            id: layer.id,
            image: imgEl,
            x: layer.x,
            y: layer.y,
            width: layer.width,
            height: layer.height,
            rotation: layer.rotation,
            scaleX: layer.scaleX,
            scaleY: layer.scaleY,
            opacity: layer.opacity,
            stroke: layer.strokeWidth > 0 ? layer.stroke : undefined,
            strokeWidth: layer.strokeWidth,
            draggable: true,
          })
          node.on('mousedown touchstart', () => onSelectIdRef.current(layer.id))
          node.on('dragend transformend', () => {
            const next = layersRef.current.map((item) =>
              item.id === layer.id
                ? {
                    ...item,
                    x: Math.round(node.x()),
                    y: Math.round(node.y()),
                    rotation: Math.round(node.rotation()),
                    scaleX: Number(node.scaleX().toFixed(3)),
                    scaleY: Number(node.scaleY().toFixed(3)),
                  }
                : item,
            )
            commitLayers(next)
          })
          contentLayer.add(node)
          if (layer.id === selectedId) selectedNode = node
        }
      }

      transformer.nodes(selectedNode ? [selectedNode] : [])
      transformer.moveToTop()
      contentLayer.batchDraw()
    }

    void syncLayers()
    return () => {
      cancelled = true
    }
  }, [commitLayers, konvaReady, layers, selectedId])

  const addImageLayer = useCallback(
    async (source: File | Blob | string, name?: string) => {
      const src = typeof source === 'string' ? source : await fileOrBlobToDataUrl(source)
      const img = await loadImageElement(src)
      imageCacheRef.current.set(src, img)
      const maxDim = Math.min(width, height) * 0.7
      const ratio = Math.min(maxDim / img.width, maxDim / img.height, 1)
      const dw = Math.round(img.width * ratio)
      const dh = Math.round(img.height * ratio)
      const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      const nextLayer: ImageLayer = {
        id,
        type: 'image',
        name: name || (source instanceof File ? source.name : '图片图层'),
        src,
        x: Math.round((width - dw) / 2),
        y: Math.round((height - dh) / 2),
        width: dw,
        height: dh,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
        visible: true,
        opacity: 1,
        stroke: '#000000',
        strokeWidth: 0,
      }
      commitLayers([...layersRef.current, nextLayer])
      onSelectIdRef.current(id)
    },
    [commitLayers, height, width],
  )

  const addTextLayer = useCallback(
    (defaults?: Partial<TextLayer>) => {
      const id = `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      const nextLayer: TextLayer = {
        id,
        type: 'text',
        name: defaults?.name || '文字图层',
        text: defaults?.text || '双击右侧修改文字',
        x: Math.round(width * 0.15),
        y: Math.round(height * 0.4),
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
        visible: true,
        fontSize: defaults?.fontSize ?? Math.max(24, Math.round(width * 0.06)),
        fontFamily: defaults?.fontFamily || 'sans-serif',
        fill: defaults?.fill || '#ffffff',
        stroke: defaults?.stroke || '#000000',
        strokeWidth: defaults?.strokeWidth ?? 2,
        align: defaults?.align || 'left',
        bold: defaults?.bold ?? true,
        italic: defaults?.italic ?? false,
        underline: defaults?.underline ?? false,
      }
      commitLayers([...layersRef.current, nextLayer])
      onSelectIdRef.current(id)
    },
    [commitLayers, height, width],
  )

  const replaceImageLayerSource = useCallback(
    async (layerId: string, blob: Blob) => {
      const src = await fileOrBlobToDataUrl(blob)
      const img = await loadImageElement(src)
      imageCacheRef.current.set(src, img)
      commitLayers(
        layersRef.current.map((l) => (l.id === layerId && l.type === 'image' ? { ...l, src } : l)),
      )
    },
    [commitLayers],
  )

  const deleteSelected = useCallback(() => {
    const id = selectedIdRef.current
    if (!id) return
    commitLayers(layersRef.current.filter((l) => l.id !== id))
    onSelectIdRef.current(null)
  }, [commitLayers])

  const duplicateSelected = useCallback(() => {
    const id = selectedIdRef.current
    const target = layersRef.current.find((l) => l.id === id)
    if (!target) return
    const copyId = `${target.type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const copy: EditorLayer = {
      ...structuredClone(target),
      id: copyId,
      name: `${target.name} 副本`,
      x: target.x + 16,
      y: target.y + 16,
    }
    commitLayers([...layersRef.current, copy])
    onSelectIdRef.current(copyId)
  }, [commitLayers])

  const exportImage = useCallback(
    async (mime: 'image/png' | 'image/jpeg' = 'image/png', quality = 0.92): Promise<Blob> => {
      const stage = stageRef.current
      const transformer = transformerRef.current
      if (!stage) throw new Error('画布尚未初始化')
      const prevNodes = transformer?.nodes() ?? []
      transformer?.nodes([])
      stage.batchDraw()
      const pixelRatio = 1 / stageScaleValue(stage.scaleX())
      const canvas = stage.toCanvas({ pixelRatio })
      transformer?.nodes(prevNodes)
      stage.batchDraw()
      return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob)
            else reject(new Error('导出画布失败'))
          },
          mime,
          mime === 'image/jpeg' ? quality : undefined,
        )
      })
    },
    [],
  )

  const clearAll = useCallback(() => {
    commitLayers([])
    onSelectIdRef.current(null)
  }, [commitLayers])

  useImperativeHandle(
    ref,
    () => ({
      addImageLayer,
      addTextLayer,
      replaceImageLayerSource,
      deleteSelected,
      duplicateSelected,
      exportImage,
      clearAll,
    }),
    [
      addImageLayer,
      addTextLayer,
      clearAll,
      deleteSelected,
      duplicateSelected,
      exportImage,
      replaceImageLayerSource,
    ],
  )

  const handleUndo = () => {
    if (historyIdx <= 0) return
    const nextIdx = historyIdx - 1
    setHistoryIdx(nextIdx)
    const snapshot = history[nextIdx]
    if (snapshot) onLayersChange(structuredClone(snapshot))
  }

  const handleRedo = () => {
    if (historyIdx >= history.length - 1) return
    const nextIdx = historyIdx + 1
    setHistoryIdx(nextIdx)
    const snapshot = history[nextIdx]
    if (snapshot) onLayersChange(structuredClone(snapshot))
  }

  const handleExportProject = () => {
    const json = JSON.stringify(layers, null, 2)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${storageKey || 'canvas'}-project.json`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('工程配置已导出')
  }

  const handleImportProject = async () => {
    const files = await pickFiles({ accept: '.json,application/json', multiple: false })
    const file = files[0]
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text())
      if (!Array.isArray(parsed)) throw new Error('无效工程文件')
      commitLayers(parsed as EditorLayer[])
      toast.success('已导入工程图层')
    } catch {
      toast.error('导入工程 JSON 失败')
    }
  }

  return (
    <div
      ref={wrapRef}
      className="space-y-2"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1">
          <SimpleTooltip content="撤销">
            <Button
              variant="outline"
              size="icon"
              disabled={historyIdx <= 0}
              onClick={handleUndo}
            >
              <Undo2 className="size-3.5" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="重做">
            <Button
              variant="outline"
              size="icon"
              disabled={historyIdx >= history.length - 1}
              onClick={handleRedo}
            >
              <Redo2 className="size-3.5" />
            </Button>
          </SimpleTooltip>
          <span className="text-xs text-muted-foreground ml-2">
            画布尺寸 {width}×{height} px
          </span>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            onClick={handleExportProject}
          >
            <Download className="size-3.5" />
            导出工程
          </Button>
          <Button
            variant="ghost"
            onClick={() => void handleImportProject()}
          >
            <Upload className="size-3.5" />
            导入工程
          </Button>
          <Popconfirm
            title="清空画布"
            description="确定清空画布上的全部图层吗？"
            destructive
            onConfirm={clearAll}
          >
            <Button
              variant="ghost"
              className="text-destructive"
              disabled={layers.length === 0}
            >
              <Trash2 className="size-3.5" />
              清空
            </Button>
          </Popconfirm>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-muted/30 p-2 flex items-center justify-center min-h-[300px] overflow-hidden">
        {!konvaReady && <Spin label="正在加载画布引擎..." />}
        <div
          ref={stageHostRef}
          className={
            konvaReady ? 'shadow-sm border border-border/60 rounded overflow-hidden' : 'hidden'
          }
        />
      </div>
    </div>
  )
}

function stageScaleValue(scaleX: number): number {
  return scaleX > 0 ? scaleX : 1
}
