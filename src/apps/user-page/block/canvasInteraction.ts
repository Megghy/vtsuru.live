import type { ComputedRef, InjectionKey, Ref } from 'vue'

import type { BlockLayoutSlot, BlockNode, PageLayoutMode } from './schemaTypes'

export type CanvasDropIntent = 'before' | 'after' | 'place-left' | 'place-right' | 'inside'

export type QuickLayoutAction =
  | 'ratio-1:1'
  | 'ratio-1:2'
  | 'ratio-2:1'
  | 'cols-3'
  | 'ungroup'
  | 'col-inc'
  | 'col-dec'
  | 'col-full'
  | 'slot-main'
  | 'slot-aside'
  | 'slot-banner'

export interface CanvasDropTargetState {
  targetId: string
  intent: CanvasDropIntent
  horizontal: boolean
  label: string
}

export interface CanvasDropPayload {
  draggedId: string
  targetId: string
  intent: CanvasDropIntent
}

export interface CanvasDropSlotPayload {
  draggedId: string
  slot: BlockLayoutSlot
}

export interface QuickLayoutActionPayload {
  blockId: string
  action: QuickLayoutAction
}

export interface BlockCanvasInteractionContext {
  draggingId: Ref<string | null>
  dropTarget: Ref<CanvasDropTargetState | null>
  slotDropTarget: Ref<BlockLayoutSlot | null>
  pageLayoutMode: ComputedRef<PageLayoutMode>
  isDescendant: (ancestorId: string, targetId: string) => boolean
  startDrag: (blockId: string) => void
  endDrag: () => void
  setDropTarget: (targetId: string, intent: CanvasDropIntent, horizontal: boolean) => void
  clearDropTarget: (targetId?: string) => void
  setSlotDropTarget: (slot: BlockLayoutSlot | null) => void
  commitDrop: (targetId: string, intent: CanvasDropIntent) => void
  commitSlotDrop: (slot: BlockLayoutSlot) => void
  emitQuickAction: (blockId: string, action: QuickLayoutAction) => void
}

export const BlockCanvasInteractionKey: InjectionKey<BlockCanvasInteractionContext> = Symbol(
  'user-page-canvas-interaction',
)

export function getDropIntentLabel(intent: CanvasDropIntent, horizontal: boolean): string {
  switch (intent) {
    case 'place-left':
      return '松开并排到左侧'
    case 'place-right':
      return '松开并排到右侧'
    case 'inside':
      return '松开移入布局容器'
    case 'before':
      return horizontal ? '松开插到左侧' : '松开移到上方'
    case 'after':
      return horizontal ? '松开插到右侧' : '松开移到下方'
  }
}

export function blockNodeContainsId(node: BlockNode, targetId: string): boolean {
  if (node.id === targetId) return true
  if (node.type !== 'layout') return false
  const props = node.props as { children?: unknown } | undefined
  if (!Array.isArray(props?.children)) return false
  return props.children.some((child) => {
    if (!child || typeof child !== 'object') return false
    return blockNodeContainsId(child as BlockNode, targetId)
  })
}

export function findBlockNodeInList(nodes: BlockNode[], id: string): BlockNode | null {
  for (const node of nodes) {
    if (node.id === id) return node
    if (node.type === 'layout') {
      const props = node.props as { children?: unknown } | undefined
      if (Array.isArray(props?.children)) {
        const found = findBlockNodeInList(props.children as BlockNode[], id)
        if (found) return found
      }
    }
  }
  return null
}
