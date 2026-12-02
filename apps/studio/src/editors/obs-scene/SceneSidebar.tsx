import {
  draggable,
  dropTargetForElements,
  monitorForElements,
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter'
import { reorder } from '@atlaskit/pragmatic-drag-and-drop/reorder'
import type {
  ObsSceneDocument,
  ObsSceneLayer,
  ObsSceneLayerType,
} from '@vtsuru/scene-core/obs-scene'
import {
  Badge,
  Button,
  confirm,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SimpleTooltip,
} from '@vtsuru/ui'
import {
  Box,
  Copy,
  Eye,
  EyeOff,
  Film,
  FolderPlus,
  Globe,
  GripVertical,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Lock,
  Monitor,
  Plus,
  RefreshCw,
  ScrollText,
  Sparkles,
  Square,
  Trash2,
  Tv,
  Type,
  Unlock,
  Video,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { LAYER_TYPE_LABEL_MAP, LAYER_TYPE_META } from './layerFactories'
import type { ObsSceneProjectRecord } from './useObsSceneEditor'

interface SceneSidebarProps {
  projects: ObsSceneProjectRecord[]
  currentProject: ObsSceneProjectRecord | null
  doc: ObsSceneDocument
  selectedLayerIds: string[]
  onSelectProject: (id: string) => void
  onOpenNewProject: () => void
  onRotateKey: () => void
  onSwitchScene: (sceneId: string) => void
  onAddScene: () => void
  onDuplicateScene: (sceneId: string) => void
  onDeleteScene: (sceneId: string) => void
  onSelectLayers: (ids: string[]) => void
  onAddLayer: (type: ObsSceneLayerType, scope: 'scene' | 'global') => void
  onToggleVisible: (layerId: string) => void
  onToggleLock: (layerId: string) => void
  onDuplicateLayer: (layerId: string) => void
  onDeleteLayer: (layerId: string) => void
  onReorderLayers: (scope: 'scene' | 'global', nextOrderedIds: string[]) => void
}

function LayerTypeIcon({ type, className }: { type: ObsSceneLayerType; className?: string }) {
  switch (type) {
    case 'obs-source':
      return <Monitor className={className} />
    case 'obs-module':
      return <Tv className={className} />
    case 'vtsuru-widget':
      return <LayoutGrid className={className} />
    case 'vfx':
      return <Sparkles className={className} />
    case 'text':
      return <Type className={className} />
    case 'shape':
      return <Square className={className} />
    case 'image':
      return <ImageIcon className={className} />
    case 'video':
      return <Video className={className} />
    case 'marquee':
      return <ScrollText className={className} />
    case 'slideshow':
      return <Film className={className} />
    case 'iframe':
      return <Globe className={className} />
    case 'group':
      return <Box className={className} />
  }
}

interface LayerRowProps {
  layer: ObsSceneLayer
  scope: 'scene' | 'global'
  index: number
  selected: boolean
  onClick: (event: React.MouseEvent) => void
  onToggleVisible: () => void
  onToggleLock: () => void
  onDuplicate: () => void
  onDelete: () => void
}

function DraggableLayerRow({
  layer,
  scope,
  index,
  selected,
  onClick,
  onToggleVisible,
  onToggleLock,
  onDuplicate,
  onDelete,
}: LayerRowProps) {
  const rowRef = useRef<HTMLDivElement | null>(null)
  const [dragging, setDragging] = useState(false)
  const [dragOver, setDragOver] = useState(false)

  useEffect(() => {
    const el = rowRef.current
    if (!el) return
    const cleanDrag = draggable({
      element: el,
      getInitialData: () => ({ kind: 'obs-layer', scope, layerId: layer.id, index }),
      onDragStart: () => setDragging(true),
      onDrop: () => setDragging(false),
    })
    const cleanDrop = dropTargetForElements({
      element: el,
      canDrop: ({ source }) => source.data.kind === 'obs-layer' && source.data.scope === scope,
      getData: () => ({ kind: 'obs-layer', scope, layerId: layer.id, index }),
      onDragEnter: () => setDragOver(true),
      onDragLeave: () => setDragOver(false),
      onDrop: () => setDragOver(false),
    })
    return () => {
      cleanDrag()
      cleanDrop()
    }
  }, [layer.id, scope, index])

  return (
    <div
      ref={rowRef}
      onClick={onClick}
      className={`group flex items-center gap-1.5 rounded-md border px-2 py-1.5 cursor-pointer select-none transition-colors ${
        selected
          ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-foreground'
          : 'border-transparent hover:bg-muted/70 text-foreground'
      } ${dragging ? 'opacity-45' : ''} ${dragOver ? 'ring-1 ring-[var(--brand)]' : ''}`}
    >
      <GripVertical className="size-3.5 shrink-0 text-muted-foreground/70 cursor-grab" />
      <LayerTypeIcon
        type={layer.type}
        className={`size-3.5 shrink-0 ${
          layer.type === 'obs-source' ? 'text-amber-500' : 'text-muted-foreground'
        }`}
      />
      <div className="min-w-0 flex-1">
        <div
          className={`text-xs font-medium truncate ${
            layer.visible ? 'text-foreground' : 'text-muted-foreground line-through'
          }`}
        >
          {layer.name}
        </div>
        <div className="text-[10px] text-muted-foreground truncate">
          {LAYER_TYPE_LABEL_MAP[layer.type]}
        </div>
      </div>

      <div
        className="flex items-center gap-0.5 shrink-0 opacity-75 group-hover:opacity-100"
        onClick={(e) => e.stopPropagation()}
      >
        <SimpleTooltip content={layer.visible ? '隐藏图层' : '显示图层'}>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={onToggleVisible}
            aria-label={layer.visible ? '隐藏图层' : '显示图层'}
          >
            {layer.visible ? <Eye className="size-3" /> : <EyeOff className="size-3" />}
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content={layer.locked ? '解锁图层' : '锁定图层'}>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={onToggleLock}
            aria-label={layer.locked ? '解锁图层' : '锁定图层'}
          >
            {layer.locked ? (
              <Lock className="size-3 text-amber-500" />
            ) : (
              <Unlock className="size-3" />
            )}
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="复制图层">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={onDuplicate}
            aria-label="复制图层"
          >
            <Copy className="size-3" />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="删除图层">
          <Button
            variant="ghost"
            size="icon-xs"
            className="text-destructive hover:text-destructive"
            onClick={onDelete}
            aria-label="删除图层"
          >
            <Trash2 className="size-3" />
          </Button>
        </SimpleTooltip>
      </div>
    </div>
  )
}

export function SceneSidebar({
  projects,
  currentProject,
  doc,
  selectedLayerIds,
  onSelectProject,
  onOpenNewProject,
  onRotateKey,
  onSwitchScene,
  onAddScene,
  onDuplicateScene,
  onDeleteScene,
  onSelectLayers,
  onAddLayer,
  onToggleVisible,
  onToggleLock,
  onDuplicateLayer,
  onDeleteLayer,
  onReorderLayers,
}: SceneSidebarProps) {
  const activeScene = doc.scenes[doc.activeSceneId]
  const sceneLayersTopFirst = (activeScene?.layerIds ?? []).toReversed()
  const globalLayersTopFirst = doc.globalLayerIds.toReversed()

  useEffect(() => {
    return monitorForElements({
      canMonitor: ({ source }) => source.data.kind === 'obs-layer',
      onDrop: ({ source, location }) => {
        const destination = location.current.dropTargets[0]
        if (!destination) return
        const scope = source.data.scope as 'scene' | 'global'
        const startIndex = Number(source.data.index)
        const finishIndex = Number(destination.data.index)
        if (
          !Number.isInteger(startIndex) ||
          !Number.isInteger(finishIndex) ||
          startIndex === finishIndex
        ) {
          return
        }
        const currentTopFirst =
          scope === 'global'
            ? doc.globalLayerIds.toReversed()
            : (doc.scenes[doc.activeSceneId]?.layerIds ?? []).toReversed()
        const reorderedTopFirst = reorder({
          list: currentTopFirst,
          startIndex,
          finishIndex,
        })
        onReorderLayers(scope, reorderedTopFirst.toReversed())
      },
    })
  }, [doc.activeSceneId, doc.globalLayerIds, doc.scenes, onReorderLayers])

  const handleRowClick = (layerId: string, event: React.MouseEvent) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) {
      if (selectedLayerIds.includes(layerId)) {
        onSelectLayers(selectedLayerIds.filter((id) => id !== layerId))
      } else {
        onSelectLayers([...selectedLayerIds, layerId])
      }
      return
    }
    onSelectLayers([layerId])
  }

  const categories = ['直播组件', '媒体与文字', '特效与容器'] as const

  return (
    <aside className="w-72 shrink-0 border-r border-border bg-card flex flex-col overflow-hidden">
      {/* 项目选择 */}
      <div className="p-3 border-b border-border space-y-2">
        <div className="flex-between gap-1.5">
          <span className="text-xs font-semibold text-foreground">场景项目</span>
          <div className="flex items-center gap-1">
            <SimpleTooltip content="新建场景项目">
              <Button
                variant="outline"
                size="icon-xs"
                onClick={onOpenNewProject}
                aria-label="新建场景项目"
              >
                <FolderPlus className="size-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="重置分享密钥">
              <Button
                variant="outline"
                size="icon-xs"
                onClick={() => {
                  void (async () => {
                    const ok = await confirm({
                      title: '重置场景分享密钥？',
                      description: '重置后旧版 OBS 浏览器源链接将立即失效，需要重新复制链接。',
                      confirmText: '确认重置',
                      destructive: true,
                    })
                    if (ok) onRotateKey()
                  })()
                }}
                aria-label="重置分享密钥"
              >
                <RefreshCw className="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>
        </div>
        <Select
          value={currentProject?.id ?? ''}
          onValueChange={(val) => {
            if (typeof val === 'string' && val) onSelectProject(val)
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="选择场景项目" />
          </SelectTrigger>
          <SelectContent>
            {projects.map((proj) => (
              <SelectItem
                key={proj.id}
                value={proj.id}
              >
                {proj.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* 子场景列表 */}
      <div className="p-3 border-b border-border space-y-2">
        <div className="flex-between gap-2">
          <span className="text-xs font-semibold text-foreground">
            子场景 ({doc.sceneOrder.length})
          </span>
          <SimpleTooltip content="新增子场景">
            <Button
              variant="outline"
              size="xs"
              onClick={onAddScene}
            >
              <Plus className="size-3" />
              新增
            </Button>
          </SimpleTooltip>
        </div>

        <div className="space-y-1 max-h-36 overflow-y-auto scrollbar-thin pr-0.5">
          {doc.sceneOrder.map((sceneId) => {
            const scene = doc.scenes[sceneId]
            if (!scene) return null
            const active = sceneId === doc.activeSceneId
            return (
              <div
                key={sceneId}
                onClick={() => onSwitchScene(sceneId)}
                className={`group flex-between gap-1.5 rounded-md border px-2 py-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-foreground'
                    : 'border-transparent hover:bg-muted/70 text-muted-foreground'
                }`}
              >
                <div className="min-w-0 flex items-center gap-1.5">
                  <Layers className="size-3.5 shrink-0" />
                  <span className="text-xs font-medium truncate">{scene.name}</span>
                  <Badge
                    variant="secondary"
                    className="text-[10px] px-1.5"
                  >
                    {scene.layerIds.length}
                  </Badge>
                </div>
                <div
                  className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100"
                  onClick={(e) => e.stopPropagation()}
                >
                  <SimpleTooltip content="复制子场景">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => onDuplicateScene(sceneId)}
                      aria-label="复制子场景"
                    >
                      <Copy className="size-3" />
                    </Button>
                  </SimpleTooltip>
                  <SimpleTooltip content="删除子场景">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      className="text-destructive hover:text-destructive"
                      disabled={doc.sceneOrder.length <= 1}
                      onClick={() => onDeleteScene(sceneId)}
                      aria-label="删除子场景"
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  </SimpleTooltip>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* 图层树 */}
      <div className="px-3 pt-3 pb-2 flex-between gap-2">
        <span className="text-xs font-semibold text-foreground">图层树（顶层在上）</span>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="brand"
                size="xs"
              >
                <Plus className="size-3" />
                添加图层
              </Button>
            }
          />
          <DropdownMenuContent
            align="end"
            className="w-56"
          >
            {categories.map((category, idx) => (
              <DropdownMenuGroup key={category}>
                {idx > 0 ? <DropdownMenuSeparator /> : null}
                <DropdownMenuLabel>{category}</DropdownMenuLabel>
                {LAYER_TYPE_META.filter((item) => item.category === category).map((item) => (
                  <DropdownMenuItem
                    key={item.type}
                    onClick={() => onAddLayer(item.type, 'scene')}
                  >
                    <LayerTypeIcon
                      type={item.type}
                      className="size-3.5 text-muted-foreground"
                    />
                    <span className="flex-1 truncate text-xs">{item.label}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <ScrollArea className="flex-1 min-h-0 px-2 pb-3">
        <div className="space-y-3">
          {/* 全局层 */}
          <div className="space-y-1">
            <div className="flex-between px-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">
                全局顶层 ({globalLayersTopFirst.length})
              </span>
              <SimpleTooltip content="向全局顶层添加文字公告">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => onAddLayer('marquee', 'global')}
                  aria-label="添加全局顶层"
                >
                  <Plus className="size-3" />
                </Button>
              </SimpleTooltip>
            </div>
            {globalLayersTopFirst.length === 0 ? (
              <div className="rounded-md border border-dashed border-border px-2.5 py-2 text-[11px] text-muted-foreground text-center">
                暂无全局图层（跨所有子场景常驻）
              </div>
            ) : (
              <div className="space-y-0.5">
                {globalLayersTopFirst.map((layerId, idx) => {
                  const layer = doc.layers[layerId]
                  if (!layer) return null
                  return (
                    <DraggableLayerRow
                      key={layerId}
                      layer={layer}
                      scope="global"
                      index={idx}
                      selected={selectedLayerIds.includes(layerId)}
                      onClick={(e) => handleRowClick(layerId, e)}
                      onToggleVisible={() => onToggleVisible(layerId)}
                      onToggleLock={() => onToggleLock(layerId)}
                      onDuplicate={() => onDuplicateLayer(layerId)}
                      onDelete={() => onDeleteLayer(layerId)}
                    />
                  )
                })}
              </div>
            )}
          </div>

          <Separator />

          {/* 当前子场景层 */}
          <div className="space-y-1">
            <div className="px-1.5 text-[11px] font-medium text-muted-foreground">
              当前子场景 ({sceneLayersTopFirst.length})
            </div>
            {sceneLayersTopFirst.length === 0 ? (
              <div className="rounded-md border border-dashed border-border px-2.5 py-4 text-[11px] text-muted-foreground text-center">
                点击右上角「添加图层」开始编排
              </div>
            ) : (
              <div className="space-y-0.5">
                {sceneLayersTopFirst.map((layerId, idx) => {
                  const layer = doc.layers[layerId]
                  if (!layer) return null
                  return (
                    <DraggableLayerRow
                      key={layerId}
                      layer={layer}
                      scope="scene"
                      index={idx}
                      selected={selectedLayerIds.includes(layerId)}
                      onClick={(e) => handleRowClick(layerId, e)}
                      onToggleVisible={() => onToggleVisible(layerId)}
                      onToggleLock={() => onToggleLock(layerId)}
                      onDuplicate={() => onDuplicateLayer(layerId)}
                      onDelete={() => onDeleteLayer(layerId)}
                    />
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </ScrollArea>
    </aside>
  )
}
