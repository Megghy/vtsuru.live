import {
  findLayerParentGroupId,
  isAncestorLayer,
  isLayerEffectivelyLocked,
  type ObsSceneDocument,
  type ObsSceneLayer,
} from '@vtsuru/scene-core/obs-scene'
import { Button, Separator, SimpleTooltip } from '@vtsuru/ui'
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Check,
  Copy,
  EyeOff,
  FolderInput,
  FolderOpen,
  FolderOutput,
  FolderPlus,
  Group,
  Layers,
  Lock,
  Maximize2,
  Trash2,
  Ungroup,
  Unlock,
} from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'

import { getAncestorGroupIds, isLayerInGlobalScope, type HitLayerEntry } from './sceneTreeUtils'

export interface SceneCanvasContextMenuProps {
  open: boolean
  x: number
  y: number
  doc: ObsSceneDocument
  hitEntries: HitLayerEntry[]
  selectedLayerIds: string[]
  editingGroupId: string | null
  canGroupSelected: boolean
  onClose: () => void
  onSelectLayer: (layerId: string) => void
  onCreateEmptyGroup: () => void
  onGroupSelected: () => void
  onUngroup: (groupId: string) => void
  onEnterGroup: (groupId: string) => void
  onExitGroup: () => void
  onFitGroupBounds: (groupId: string) => void
  onMoveOutOfGroup: (layerId: string) => void
  onMoveIntoGroup: (layerIds: string[], groupId: string) => void
  onMoveZOrder: (layerId: string, action: 'top' | 'up' | 'down' | 'bottom') => void
  onToggleLock: (layerId: string) => void
  onHideLayer: (layerId: string) => void
  onDuplicateLayer: (layerId: string) => void
  onDeleteSelected: () => void
}

export function SceneCanvasContextMenu({
  open,
  x,
  y,
  doc,
  hitEntries,
  selectedLayerIds,
  editingGroupId,
  canGroupSelected,
  onClose,
  onSelectLayer,
  onCreateEmptyGroup,
  onGroupSelected,
  onUngroup,
  onEnterGroup,
  onExitGroup,
  onFitGroupBounds,
  onMoveOutOfGroup,
  onMoveIntoGroup,
  onMoveZOrder,
  onToggleLock,
  onHideLayer,
  onDuplicateLayer,
  onDeleteSelected,
}: SceneCanvasContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return
      onClose()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [onClose, open])

  const overlappingChoices = useMemo(() => {
    const seen = new Set<string>()
    const list: Array<{
      id: string
      name: string
      isGroup: boolean
      locked: boolean
      groupPath: string
      selected: boolean
    }> = []
    for (const entry of hitEntries) {
      if (seen.has(entry.layerId)) continue
      seen.add(entry.layerId)
      const ancestors = getAncestorGroupIds(doc, entry.layerId)
      const groupPath = ancestors
        .map((gid) => doc.layers[gid]?.name)
        .filter(Boolean)
        .join(' / ')
      list.push({
        id: entry.layerId,
        name: entry.layer.name,
        isGroup: entry.layer.type === 'group',
        locked: entry.effectivelyLocked,
        groupPath,
        selected: selectedLayerIds.includes(entry.layerId),
      })
    }
    return list
  }, [doc, hitEntries, selectedLayerIds])

  const primaryLayer: ObsSceneLayer | null =
    selectedLayerIds.length === 1 ? (doc.layers[selectedLayerIds[0]!] ?? null) : null

  const primaryIsLocked = primaryLayer ? isLayerEffectivelyLocked(doc, primaryLayer.id) : false
  const primaryParentGroupId = primaryLayer ? findLayerParentGroupId(doc, primaryLayer.id) : null

  const availableTargetGroups = useMemo(() => {
    if (selectedLayerIds.length === 0) return []
    if (selectedLayerIds.some((id) => doc.layers[id]?.type === 'obs-source')) return []
    const firstId = selectedLayerIds[0]!
    const inGlobal = isLayerInGlobalScope(doc, firstId)
    const rootIds = inGlobal ? doc.globalLayerIds : (doc.scenes[doc.activeSceneId]?.layerIds ?? [])

    const selectedSet = new Set(selectedLayerIds)
    const result: Array<{ id: string; name: string; depth: number }> = []

    const walk = (ids: string[], depth: number) => {
      for (let i = ids.length - 1; i >= 0; i--) {
        const id = ids[i]!
        const layer = doc.layers[id]
        if (!layer || layer.type !== 'group') continue
        const blocked =
          selectedSet.has(id) ||
          selectedLayerIds.some((sid) => isAncestorLayer(doc, sid, id)) ||
          selectedLayerIds.every((sid) => findLayerParentGroupId(doc, sid) === id)
        if (!blocked) {
          result.push({ id, name: layer.name, depth })
        }
        if (layer.group.childIds.length > 0) {
          walk(layer.group.childIds, depth + 1)
        }
      }
    }

    walk(rootIds, 0)
    return result
  }, [doc, selectedLayerIds])

  if (!open) return null

  const estW = 248
  const estH = 400
  const winW = typeof window !== 'undefined' ? window.innerWidth : 1280
  const winH = typeof window !== 'undefined' ? window.innerHeight : 720
  const left = Math.max(8, Math.min(x, winW - estW - 8))
  const top = Math.max(8, Math.min(y, winH - estH - 8))

  const runAndClose = (fn: () => void) => {
    fn()
    onClose()
  }

  return (
    <div
      ref={menuRef}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-50 w-60 rounded-lg border border-border bg-popover p-1 text-xs text-popover-foreground shadow-lg select-none"
      style={{ left: `${left}px`, top: `${top}px` }}
    >
      {overlappingChoices.length > 0 ? (
        <>
          <div className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium text-muted-foreground">
            <Layers className="size-3" />
            <span>选择此处图层 ({overlappingChoices.length})</span>
          </div>
          <div className="max-h-40 overflow-y-auto scrollbar-thin space-y-0.5">
            {overlappingChoices.map((item) => (
              <Button
                key={item.id}
                variant={item.selected ? 'secondary' : 'ghost'}
                size="xs"
                className="w-full justify-start font-normal h-auto py-1"
                onClick={() => runAndClose(() => onSelectLayer(item.id))}
              >
                <Check
                  className={`size-3 shrink-0 ${
                    item.selected ? 'text-primary opacity-100' : 'opacity-0'
                  }`}
                />
                {item.isGroup ? <FolderOpen className="size-3 shrink-0 text-amber-500" /> : null}
                <div className="flex-1 min-w-0 text-left">
                  <div className="truncate">{item.name}</div>
                  {item.groupPath ? (
                    <div className="truncate text-[10px] text-muted-foreground">
                      {item.groupPath}
                    </div>
                  ) : null}
                </div>
                {item.locked ? <Lock className="size-3 shrink-0 text-amber-500" /> : null}
              </Button>
            ))}
          </div>
          <Separator className="my-1" />
        </>
      ) : null}

      {canGroupSelected ? (
        <Button
          variant="ghost"
          size="xs"
          className="w-full justify-start"
          onClick={() => runAndClose(onGroupSelected)}
        >
          <Group className="size-3.5 text-primary" />
          <span className="flex-1 text-left">合并为组</span>
          <span className="text-[10px] text-muted-foreground">Ctrl+G</span>
        </Button>
      ) : null}

      {primaryLayer?.type === 'group' ? (
        <>
          <Button
            variant="ghost"
            size="xs"
            className="w-full justify-start"
            onClick={() => runAndClose(() => onEnterGroup(primaryLayer.id))}
          >
            <FolderInput className="size-3.5 text-primary" />
            <span className="flex-1 text-left">进入组内编辑</span>
            <span className="text-[10px] text-muted-foreground">双击</span>
          </Button>
          <Button
            variant="ghost"
            size="xs"
            className="w-full justify-start"
            onClick={() => runAndClose(() => onFitGroupBounds(primaryLayer.id))}
          >
            <Maximize2 className="size-3.5" />
            <span className="flex-1 text-left">自适应组边界</span>
          </Button>
          <Button
            variant="ghost"
            size="xs"
            className="w-full justify-start"
            onClick={() => runAndClose(() => onUngroup(primaryLayer.id))}
          >
            <Ungroup className="size-3.5" />
            <span className="flex-1 text-left">解散分组</span>
            <span className="text-[10px] text-muted-foreground">Ctrl+Shift+G</span>
          </Button>
        </>
      ) : null}

      {primaryLayer && primaryParentGroupId ? (
        <Button
          variant="ghost"
          size="xs"
          className="w-full justify-start"
          onClick={() => runAndClose(() => onMoveOutOfGroup(primaryLayer.id))}
        >
          <FolderOutput className="size-3.5" />
          <span className="flex-1 text-left">移出所属分组</span>
        </Button>
      ) : null}

      {availableTargetGroups.length > 0 ? (
        <>
          <div className="px-2 pt-1 pb-0.5 text-[10px] font-medium text-muted-foreground">
            移入已有分组
          </div>
          <div className="max-h-28 overflow-y-auto scrollbar-thin space-y-0.5">
            {availableTargetGroups.map((grp) => (
              <Button
                key={grp.id}
                variant="ghost"
                size="xs"
                className="w-full justify-start"
                style={{ paddingLeft: `${8 + grp.depth * 10}px` }}
                onClick={() => runAndClose(() => onMoveIntoGroup([...selectedLayerIds], grp.id))}
              >
                <FolderInput className="size-3.5 text-amber-500 shrink-0" />
                <span className="flex-1 truncate text-left">{grp.name}</span>
              </Button>
            ))}
          </div>
        </>
      ) : null}

      <Button
        variant="ghost"
        size="xs"
        className="w-full justify-start"
        onClick={() => runAndClose(onCreateEmptyGroup)}
      >
        <FolderPlus className="size-3.5 text-amber-500" />
        <span className="flex-1 text-left">新建空分组</span>
      </Button>

      {editingGroupId ? (
        <Button
          variant="ghost"
          size="xs"
          className="w-full justify-start"
          onClick={() => runAndClose(onExitGroup)}
        >
          <FolderOutput className="size-3.5 text-primary" />
          <span className="flex-1 text-left">退出组编辑</span>
          <span className="text-[10px] text-muted-foreground">Esc</span>
        </Button>
      ) : null}

      {primaryLayer ? (
        <>
          <Separator className="my-1" />
          <div className="grid grid-cols-4 gap-0.5 px-0.5 py-0.5">
            <SimpleTooltip content="移至顶层">
              <Button
                variant="ghost"
                size="icon-xs"
                className="w-full"
                aria-label="移至顶层"
                onClick={() => runAndClose(() => onMoveZOrder(primaryLayer.id, 'top'))}
              >
                <ArrowUpToLine className="size-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="上移一层">
              <Button
                variant="ghost"
                size="icon-xs"
                className="w-full"
                aria-label="上移一层"
                onClick={() => runAndClose(() => onMoveZOrder(primaryLayer.id, 'up'))}
              >
                <ArrowUp className="size-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="下移一层">
              <Button
                variant="ghost"
                size="icon-xs"
                className="w-full"
                aria-label="下移一层"
                onClick={() => runAndClose(() => onMoveZOrder(primaryLayer.id, 'down'))}
              >
                <ArrowDown className="size-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="移至底层">
              <Button
                variant="ghost"
                size="icon-xs"
                className="w-full"
                aria-label="移至底层"
                onClick={() => runAndClose(() => onMoveZOrder(primaryLayer.id, 'bottom'))}
              >
                <ArrowDownToLine className="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>
          <Separator className="my-1" />
          <Button
            variant="ghost"
            size="xs"
            className="w-full justify-start"
            onClick={() => runAndClose(() => onToggleLock(primaryLayer.id))}
          >
            {primaryLayer.locked ? (
              <Unlock className="size-3.5 text-amber-500" />
            ) : (
              <Lock className="size-3.5" />
            )}
            <span className="flex-1 text-left">
              {primaryLayer.locked ? '解锁图层' : '锁定图层（点击穿透）'}
            </span>
          </Button>
          <Button
            variant="ghost"
            size="xs"
            className="w-full justify-start"
            onClick={() => runAndClose(() => onHideLayer(primaryLayer.id))}
          >
            <EyeOff className="size-3.5" />
            <span className="flex-1 text-left">隐藏图层</span>
          </Button>
          <Button
            variant="ghost"
            size="xs"
            className="w-full justify-start"
            onClick={() => runAndClose(() => onDuplicateLayer(primaryLayer.id))}
          >
            <Copy className="size-3.5" />
            <span className="flex-1 text-left">复制</span>
            <span className="text-[10px] text-muted-foreground">Ctrl+D</span>
          </Button>
        </>
      ) : null}

      {selectedLayerIds.length > 0 ? (
        <>
          <Separator className="my-1" />
          <Button
            variant="ghost"
            size="xs"
            disabled={primaryIsLocked && selectedLayerIds.length === 1}
            className="w-full justify-start text-destructive hover:text-destructive"
            onClick={() => runAndClose(onDeleteSelected)}
          >
            <Trash2 className="size-3.5" />
            <span className="flex-1 text-left">
              删除{selectedLayerIds.length > 1 ? ` (${selectedLayerIds.length})` : ''}
            </span>
            <span className="text-[10px] opacity-70">Del</span>
          </Button>
        </>
      ) : null}

      {overlappingChoices.length === 0 && selectedLayerIds.length === 0 && !editingGroupId ? (
        <div className="px-2 py-1.5 text-[11px] text-muted-foreground">此处暂无图层</div>
      ) : null}
    </div>
  )
}
