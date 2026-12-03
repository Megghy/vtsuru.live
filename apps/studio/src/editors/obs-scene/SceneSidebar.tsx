import {
  draggable,
  dropTargetForElements,
  monitorForElements,
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter'
import { reorder } from '@atlaskit/pragmatic-drag-and-drop/reorder'
import {
  isAncestorLayer,
  isLayerEffectivelyLocked,
  type ObsModuleId,
  type ObsSceneDocument,
  type ObsSceneLayer,
  type ObsSceneLayerType,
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
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Film,
  Folder,
  FolderOpen,
  FolderOutput,
  FolderPlus,
  Globe,
  GripVertical,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Lock,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  ScrollText,
  Sparkles,
  Square,
  Trash2,
  Tv,
  Type,
  Ungroup,
  Unlock,
  Video,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { LAYER_TYPE_LABEL_MAP, LAYER_TYPE_META, WIDGET_COMPONENT_OPTIONS } from './layerFactories'
import type { ObsSceneProjectRecord } from './obsSceneProjectModel'

interface SceneSidebarProps {
  projects: ObsSceneProjectRecord[]
  currentProject: ObsSceneProjectRecord | null
  doc: ObsSceneDocument
  selectedLayerIds: string[]
  editingGroupId: string | null
  onSelectProject: (id: string) => void
  onOpenNewProject: () => void
  onOpenRenameProject: () => void
  onDeleteProject: (id: string) => void
  onRotateKey: () => void
  onSwitchScene: (sceneId: string) => void
  onAddScene: () => void
  onDuplicateScene: (sceneId: string) => void
  onDeleteScene: (sceneId: string) => void
  onSelectLayerFromTree: (layerId: string, additive: boolean) => void
  onAddLayer: (
    type: ObsSceneLayerType,
    scope: 'scene' | 'global',
    options?: { widgetComponentId?: string; moduleId?: ObsModuleId },
  ) => void
  onEnterGroup: (groupId: string) => void
  onToggleGroupCollapsed: (groupId: string) => void
  onUngroupLayer: (groupId: string) => void
  onMoveOutOfGroup: (layerId: string) => void
  onToggleVisible: (layerId: string) => void
  onToggleLock: (layerId: string) => void
  onDuplicateLayer: (layerId: string) => void
  onDeleteLayer: (layerId: string) => void
  onReorderLayers: (scope: 'scene' | 'global', nextOrderedIds: string[]) => void
  onReorderGroupChildren: (groupId: string, nextOrderedIds: string[]) => void
  onMoveLayerToContainer: (
    layerId: string,
    target: { containerType: 'scene' | 'global' | 'group'; groupId?: string; index: number },
  ) => void
}

function LayerTypeIcon({ layer, className }: { layer: ObsSceneLayer; className?: string }) {
  if (layer.type === 'group') {
    return layer.group.collapsed ? (
      <Folder className={className} />
    ) : (
      <FolderOpen className={className} />
    )
  }
  switch (layer.type) {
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
  }
}

function TypeMetaIcon({ type, className }: { type: ObsSceneLayerType; className?: string }) {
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

interface LayerTreeNodeProps {
  doc: ObsSceneDocument
  layer: ObsSceneLayer
  containerType: 'scene' | 'global' | 'group'
  groupId?: string
  index: number
  depth: number
  selectedLayerIds: string[]
  editingGroupId: string | null
  onSelectLayerFromTree: (layerId: string, additive: boolean) => void
  onEnterGroup: (groupId: string) => void
  onToggleGroupCollapsed: (groupId: string) => void
  onUngroupLayer: (groupId: string) => void
  onMoveOutOfGroup: (layerId: string) => void
  onToggleVisible: (layerId: string) => void
  onToggleLock: (layerId: string) => void
  onDuplicateLayer: (layerId: string) => void
  onDeleteLayer: (layerId: string) => void
}

function GroupEmptyDropZone({ groupId, doc }: { groupId: string; doc: ObsSceneDocument }) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [over, setOver] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    return dropTargetForElements({
      element: el,
      canDrop: ({ source }) => {
        if (source.data.kind !== 'obs-layer') return false
        const srcId = String(source.data.layerId ?? '')
        const srcLayer = doc.layers[srcId]
        if (!srcLayer || srcLayer.type === 'obs-source') return false
        return !isAncestorLayer(doc, srcId, groupId)
      },
      getData: () => ({ kind: 'obs-container', containerType: 'group', groupId }),
      onDragEnter: () => setOver(true),
      onDragLeave: () => setOver(false),
      onDrop: () => setOver(false),
    })
  }, [doc, groupId])

  return (
    <div
      ref={ref}
      className={`ml-5 my-0.5 rounded border border-dashed px-2 py-2 text-[10px] text-center transition-colors ${
        over
          ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-foreground'
          : 'border-border/80 text-muted-foreground/75'
      }`}
    >
      拖动图层到此处放入分组
    </div>
  )
}

function DraggableLayerTreeNode({
  doc,
  layer,
  containerType,
  groupId,
  index,
  depth,
  selectedLayerIds,
  editingGroupId,
  onSelectLayerFromTree,
  onEnterGroup,
  onToggleGroupCollapsed,
  onUngroupLayer,
  onMoveOutOfGroup,
  onToggleVisible,
  onToggleLock,
  onDuplicateLayer,
  onDeleteLayer,
}: LayerTreeNodeProps) {
  const rowRef = useRef<HTMLDivElement | null>(null)
  const [dragging, setDragging] = useState(false)
  const [dragOver, setDragOver] = useState(false)

  const selected = selectedLayerIds.includes(layer.id)
  const isEditing = editingGroupId === layer.id
  const effectiveLocked = isLayerEffectivelyLocked(doc, layer.id)

  useEffect(() => {
    const el = rowRef.current
    if (!el) return
    const cleanDrag = draggable({
      element: el,
      getInitialData: () => ({
        kind: 'obs-layer',
        containerType,
        groupId,
        layerId: layer.id,
        index,
      }),
      onDragStart: () => setDragging(true),
      onDrop: () => setDragging(false),
    })
    const cleanDrop = dropTargetForElements({
      element: el,
      canDrop: ({ source }) => {
        if (source.data.kind !== 'obs-layer') return false
        const srcId = String(source.data.layerId ?? '')
        if (!srcId || srcId === layer.id) return false
        if (containerType === 'group' && groupId) {
          if (doc.layers[srcId]?.type === 'obs-source') return false
          if (isAncestorLayer(doc, srcId, groupId)) return false
        }
        return true
      },
      getData: () => ({
        kind: 'obs-layer',
        containerType,
        groupId,
        layerId: layer.id,
        index,
      }),
      onDragEnter: () => setDragOver(true),
      onDragLeave: () => setDragOver(false),
      onDrop: () => setDragOver(false),
    })
    return () => {
      cleanDrag()
      cleanDrop()
    }
  }, [containerType, doc, groupId, index, layer.id])

  const childTopFirstIds = layer.type === 'group' ? layer.group.childIds.toReversed() : []

  return (
    <div>
      <div
        ref={rowRef}
        onClick={(e) =>
          onSelectLayerFromTree(layer.id, Boolean(e.ctrlKey || e.metaKey || e.shiftKey))
        }
        onDoubleClick={(e) => {
          if (layer.type === 'group') {
            e.stopPropagation()
            onEnterGroup(layer.id)
          }
        }}
        className={`group relative flex items-center gap-1 rounded-md border px-1.5 py-1.5 cursor-pointer select-none transition-colors ${
          selected
            ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-foreground'
            : isEditing
              ? 'border-dashed border-[var(--brand)]/60 bg-[var(--brand-soft)]/40 text-foreground'
              : 'border-transparent hover:bg-muted/70 text-foreground'
        } ${dragging ? 'opacity-45' : ''} ${dragOver ? 'ring-1 ring-[var(--brand)]' : ''}`}
      >
        <GripVertical className="size-3.5 shrink-0 text-muted-foreground/70 cursor-grab" />

        {layer.type === 'group' ? (
          <SimpleTooltip content={layer.group.collapsed ? '展开分组' : '折叠分组'}>
            <Button
              variant="ghost"
              size="icon-xs"
              className="shrink-0"
              aria-label={layer.group.collapsed ? '展开分组' : '折叠分组'}
              onClick={(e) => {
                e.stopPropagation()
                onToggleGroupCollapsed(layer.id)
              }}
            >
              {layer.group.collapsed ? (
                <ChevronRight className="size-3" />
              ) : (
                <ChevronDown className="size-3" />
              )}
            </Button>
          </SimpleTooltip>
        ) : null}

        <LayerTypeIcon
          layer={layer}
          className={`size-3.5 shrink-0 ${
            layer.type === 'group'
              ? 'text-amber-500'
              : layer.type === 'obs-source'
                ? 'text-violet-500'
                : 'text-muted-foreground'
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
            {layer.type === 'group'
              ? `${layer.group.childIds.length} 项${layer.group.clipContent ? ' · 裁切' : ''}`
              : LAYER_TYPE_LABEL_MAP[layer.type]}
          </div>
        </div>

        {/* 锁定/隐藏指示 */}
        {(!layer.visible || effectiveLocked) && (
          <div className="flex items-center gap-0.5 shrink-0 group-hover:hidden">
            {!layer.visible ? <EyeOff className="size-3 text-muted-foreground" /> : null}
            {effectiveLocked ? <Lock className="size-3 text-amber-500" /> : null}
          </div>
        )}

        <div
          className="hidden group-hover:flex items-center gap-0.5 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {layer.type === 'group' ? (
            <SimpleTooltip content="解散分组">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="解散分组"
                onClick={() => onUngroupLayer(layer.id)}
              >
                <Ungroup className="size-3" />
              </Button>
            </SimpleTooltip>
          ) : containerType === 'group' ? (
            <SimpleTooltip content="移出分组">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="移出分组"
                onClick={() => onMoveOutOfGroup(layer.id)}
              >
                <FolderOutput className="size-3" />
              </Button>
            </SimpleTooltip>
          ) : null}

          <SimpleTooltip content={layer.visible ? '隐藏图层' : '显示图层'}>
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => onToggleVisible(layer.id)}
              aria-label={layer.visible ? '隐藏图层' : '显示图层'}
            >
              {layer.visible ? <Eye className="size-3" /> : <EyeOff className="size-3" />}
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content={layer.locked ? '解锁图层' : '锁定图层'}>
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => onToggleLock(layer.id)}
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
              onClick={() => onDuplicateLayer(layer.id)}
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
              onClick={() => onDeleteLayer(layer.id)}
              aria-label="删除图层"
            >
              <Trash2 className="size-3" />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      {/* 递归子图层 */}
      {layer.type === 'group' && !layer.group.collapsed ? (
        <div
          className="mt-0.5 border-l border-border/70 pl-2 space-y-0.5"
          style={{ marginLeft: `${Math.min(24, (depth + 1) * 8)}px` }}
        >
          {childTopFirstIds.length === 0 ? (
            <GroupEmptyDropZone
              groupId={layer.id}
              doc={doc}
            />
          ) : (
            childTopFirstIds.map((childId, childIdx) => {
              const child = doc.layers[childId]
              if (!child) return null
              return (
                <DraggableLayerTreeNode
                  key={childId}
                  doc={doc}
                  layer={child}
                  containerType="group"
                  groupId={layer.id}
                  index={childIdx}
                  depth={depth + 1}
                  selectedLayerIds={selectedLayerIds}
                  editingGroupId={editingGroupId}
                  onSelectLayerFromTree={onSelectLayerFromTree}
                  onEnterGroup={onEnterGroup}
                  onToggleGroupCollapsed={onToggleGroupCollapsed}
                  onUngroupLayer={onUngroupLayer}
                  onMoveOutOfGroup={onMoveOutOfGroup}
                  onToggleVisible={onToggleVisible}
                  onToggleLock={onToggleLock}
                  onDuplicateLayer={onDuplicateLayer}
                  onDeleteLayer={onDeleteLayer}
                />
              )
            })
          )}
        </div>
      ) : null}
    </div>
  )
}

export function SceneSidebar({
  projects,
  currentProject,
  doc,
  selectedLayerIds,
  editingGroupId,
  onSelectProject,
  onOpenNewProject,
  onOpenRenameProject,
  onDeleteProject,
  onRotateKey,
  onSwitchScene,
  onAddScene,
  onDuplicateScene,
  onDeleteScene,
  onSelectLayerFromTree,
  onAddLayer,
  onEnterGroup,
  onToggleGroupCollapsed,
  onUngroupLayer,
  onMoveOutOfGroup,
  onToggleVisible,
  onToggleLock,
  onDuplicateLayer,
  onDeleteLayer,
  onReorderLayers,
  onReorderGroupChildren,
  onMoveLayerToContainer,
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
        const srcId = String(source.data.layerId ?? '')
        const srcContainerType = source.data.containerType as 'scene' | 'global' | 'group'
        const srcGroupId = source.data.groupId as string | undefined
        const startIndex = Number(source.data.index)

        if (!srcId) return

        if (destination.data.kind === 'obs-container') {
          const destType = destination.data.containerType as 'scene' | 'global' | 'group'
          const destGroupId = destination.data.groupId as string | undefined
          const destLen =
            destType === 'group' && destGroupId && doc.layers[destGroupId]?.type === 'group'
              ? doc.layers[destGroupId].group.childIds.length
              : destType === 'global'
                ? doc.globalLayerIds.length
                : (doc.scenes[doc.activeSceneId]?.layerIds.length ?? 0)
          onMoveLayerToContainer(srcId, {
            containerType: destType,
            groupId: destGroupId,
            index: destLen,
          })
          return
        }

        if (destination.data.kind !== 'obs-layer') return
        const destContainerType = destination.data.containerType as 'scene' | 'global' | 'group'
        const destGroupId = destination.data.groupId as string | undefined
        const finishIndex = Number(destination.data.index)

        const sameContainer =
          srcContainerType === destContainerType &&
          (srcContainerType !== 'group' || srcGroupId === destGroupId)

        if (sameContainer) {
          if (
            !Number.isInteger(startIndex) ||
            !Number.isInteger(finishIndex) ||
            startIndex === finishIndex
          ) {
            return
          }
          if (srcContainerType === 'group' && srcGroupId) {
            const grp = doc.layers[srcGroupId]
            if (!grp || grp.type !== 'group') return
            const topFirst = grp.group.childIds.toReversed()
            const reordered = reorder({ list: topFirst, startIndex, finishIndex })
            onReorderGroupChildren(srcGroupId, reordered.toReversed())
          } else if (srcContainerType === 'global') {
            const topFirst = doc.globalLayerIds.toReversed()
            const reordered = reorder({ list: topFirst, startIndex, finishIndex })
            onReorderLayers('global', reordered.toReversed())
          } else {
            const topFirst = (doc.scenes[doc.activeSceneId]?.layerIds ?? []).toReversed()
            const reordered = reorder({ list: topFirst, startIndex, finishIndex })
            onReorderLayers('scene', reordered.toReversed())
          }
          return
        }

        const destLen =
          destContainerType === 'group' && destGroupId && doc.layers[destGroupId]?.type === 'group'
            ? doc.layers[destGroupId].group.childIds.length
            : destContainerType === 'global'
              ? doc.globalLayerIds.length
              : (doc.scenes[doc.activeSceneId]?.layerIds.length ?? 0)
        const bottomIndex = Math.max(0, destLen - (Number.isInteger(finishIndex) ? finishIndex : 0))
        onMoveLayerToContainer(srcId, {
          containerType: destContainerType,
          groupId: destGroupId,
          index: bottomIndex,
        })
      },
    })
  }, [
    doc.activeSceneId,
    doc.globalLayerIds,
    doc.layers,
    doc.scenes,
    onMoveLayerToContainer,
    onReorderGroupChildren,
    onReorderLayers,
  ])

  const categories = ['直播组件', '媒体与文字', '特效与容器'] as const

  return (
    <aside className="w-72 shrink-0 border-r border-border bg-card flex flex-col overflow-hidden">
      {/* 项目选择与管理 */}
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
            <SimpleTooltip content="重命名当前项目">
              <Button
                variant="outline"
                size="icon-xs"
                disabled={!currentProject}
                onClick={onOpenRenameProject}
                aria-label="重命名场景项目"
              >
                <Pencil className="size-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="重置分享密钥">
              <Button
                variant="outline"
                size="icon-xs"
                disabled={!currentProject}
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
            {projects.length > 1 && currentProject ? (
              <SimpleTooltip content="删除当前项目">
                <Button
                  variant="outline"
                  size="icon-xs"
                  className="text-destructive hover:text-destructive"
                  onClick={() => {
                    void (async () => {
                      const ok = await confirm({
                        title: `删除项目「${currentProject.name}」？`,
                        description: '删除后不可恢复，所有关联的 OBS 浏览器源将立即失效。',
                        confirmText: '确认删除',
                        destructive: true,
                      })
                      if (ok) onDeleteProject(currentProject.id)
                    })()
                  }}
                  aria-label="删除当前项目"
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </SimpleTooltip>
            ) : null}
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
                      onClick={() => {
                        void (async () => {
                          const ok = await confirm({
                            title: `删除子场景「${scene.name}」？`,
                            description: '该子场景内的全部非全局图层将被移除。',
                            confirmText: '确认删除',
                            destructive: true,
                          })
                          if (ok) onDeleteScene(sceneId)
                        })()
                      }}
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
                {LAYER_TYPE_META.filter((item) => item.category === category).map((item) =>
                  item.type === 'vtsuru-widget' ? (
                    <DropdownMenuSub key={item.type}>
                      <DropdownMenuSubTrigger>
                        <TypeMetaIcon
                          type={item.type}
                          className="size-3.5 text-muted-foreground"
                        />
                        <span className="flex-1 truncate text-xs">{item.label}</span>
                      </DropdownMenuSubTrigger>
                      <DropdownMenuSubContent className="w-52 max-h-72 overflow-y-auto scrollbar-thin">
                        {WIDGET_COMPONENT_OPTIONS.map((w) => (
                          <DropdownMenuItem
                            key={w.id}
                            onClick={() =>
                              onAddLayer('vtsuru-widget', 'scene', { widgetComponentId: w.id })
                            }
                          >
                            <span className="flex-1 truncate text-xs">{w.label}</span>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                  ) : (
                    <DropdownMenuItem
                      key={item.type}
                      onClick={() => onAddLayer(item.type, 'scene')}
                    >
                      <TypeMetaIcon
                        type={item.type}
                        className="size-3.5 text-muted-foreground"
                      />
                      <span className="flex-1 truncate text-xs">{item.label}</span>
                    </DropdownMenuItem>
                  ),
                )}
              </DropdownMenuGroup>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <ScrollArea className="flex-1 min-h-0 px-2 pb-3">
        <div className="space-y-3">
          {/* 全局顶层 */}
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
                    <DraggableLayerTreeNode
                      key={layerId}
                      doc={doc}
                      layer={layer}
                      containerType="global"
                      index={idx}
                      depth={0}
                      selectedLayerIds={selectedLayerIds}
                      editingGroupId={editingGroupId}
                      onSelectLayerFromTree={onSelectLayerFromTree}
                      onEnterGroup={onEnterGroup}
                      onToggleGroupCollapsed={onToggleGroupCollapsed}
                      onUngroupLayer={onUngroupLayer}
                      onMoveOutOfGroup={onMoveOutOfGroup}
                      onToggleVisible={onToggleVisible}
                      onToggleLock={onToggleLock}
                      onDuplicateLayer={onDuplicateLayer}
                      onDeleteLayer={onDeleteLayer}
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
                    <DraggableLayerTreeNode
                      key={layerId}
                      doc={doc}
                      layer={layer}
                      containerType="scene"
                      index={idx}
                      depth={0}
                      selectedLayerIds={selectedLayerIds}
                      editingGroupId={editingGroupId}
                      onSelectLayerFromTree={onSelectLayerFromTree}
                      onEnterGroup={onEnterGroup}
                      onToggleGroupCollapsed={onToggleGroupCollapsed}
                      onUngroupLayer={onUngroupLayer}
                      onMoveOutOfGroup={onMoveOutOfGroup}
                      onToggleVisible={onToggleVisible}
                      onToggleLock={onToggleLock}
                      onDuplicateLayer={onDuplicateLayer}
                      onDeleteLayer={onDeleteLayer}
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
