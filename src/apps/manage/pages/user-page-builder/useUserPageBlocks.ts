import { useStorage } from '@vueuse/core'
import type { ComputedRef, Ref } from 'vue'
import { computed } from 'vue'

import type {
  CanvasDropPayload,
  CanvasDropSlotPayload,
  QuickLayoutActionPayload,
} from '@/domains/user-page/block/canvasInteraction'
import { getLayoutColumnTemplateMeta, resolvePageLayout } from '@/domains/user-page/block/pageLayout'
import { createBlockNode } from '@/domains/user-page/block/registry'
import type {
  BlockLayoutSlot,
  BlockNode,
  BlockPageProject,
  BlockType,
  LayoutColumnTemplate,
  PageLayoutConfig,
  PageLayoutMode,
} from '@/domains/user-page/block/schema'
import { usePersistedStorage } from '@/shared/storage/persist'

import { cloneBlockNode, createId, deepCloneJson } from './editorHelpers'
import { USER_PAGE_BLOCK_CLIPBOARD_KEY } from './constants'
import {
  asBlockProps,
  blockContainsId,
  findBlockById,
  findBlockLocation,
  flattenBlocks,
  getLayoutChildrenReadonly,
} from './userPageBlockTree'

export interface UseUserPageBlocksOptions {
  currentProject: ComputedRef<BlockPageProject | null>
  selectedBlockIds: Ref<string[]>
  history: { batch: (fn: () => void) => void }
  notify: {
    success: (content: string) => void
    warning: (content: string) => void
  }
}

export function useUserPageBlocks(opts: UseUserPageBlocksOptions) {
  const clipboardBlocks =
    typeof window === 'undefined'
      ? useStorage<BlockNode[]>(USER_PAGE_BLOCK_CLIPBOARD_KEY, [], undefined, { writeDefaults: false })
      : usePersistedStorage<BlockNode[]>(USER_PAGE_BLOCK_CLIPBOARD_KEY, [], { writeDefaults: false })

  const selectedBlocks = computed<BlockNode[]>(() => {
    const p = opts.currentProject.value
    if (!p) return []
    if (!opts.selectedBlockIds.value.length) return []
    const set = new Set(opts.selectedBlockIds.value)
    return flattenBlocks(p.blocks).filter((b) => set.has(b.id))
  })

  const selectedBlock = computed<BlockNode | null>(() => {
    const p = opts.currentProject.value
    if (!p) return null
    if (opts.selectedBlockIds.value.length !== 1) return null
    return findBlockById(p, opts.selectedBlockIds.value[0]) ?? null
  })

  function clearSelection() {
    opts.selectedBlockIds.value = []
  }

  function ensurePropsObject(block: BlockNode) {
    const v = block.props
    if (!v || typeof v !== 'object' || Array.isArray(v)) {
      block.props = {}
    }
    return block.props as Record<string, any>
  }

  function ensureItems(block: BlockNode) {
    const propsObj = ensurePropsObject(block)
    if (!Array.isArray(propsObj.items)) propsObj.items = []
    return propsObj.items as Array<{ label: string; url?: string; page?: string }>
  }

  function ensureRichTextProps(block: BlockNode) {
    const propsObj = ensurePropsObject(block)
    if (typeof propsObj.html !== 'string') propsObj.html = ''
    if (!Array.isArray(propsObj.imagesFile)) propsObj.imagesFile = []
    return propsObj
  }

  function ensureImageGalleryProps(block: BlockNode) {
    const propsObj = ensurePropsObject(block)
    if (!['grid', 'masonry', 'carousel'].includes(String(propsObj.layout))) propsObj.layout = 'grid'
    if (!Number.isInteger(propsObj.columns) || propsObj.columns < 1 || propsObj.columns > 12) propsObj.columns = 3
    if (!Number.isFinite(propsObj.gap) || propsObj.gap < 0 || propsObj.gap > 80) propsObj.gap = 12
    if (typeof propsObj.maxWidth !== 'string') propsObj.maxWidth = ''
    if (typeof propsObj.maxHeight !== 'string') propsObj.maxHeight = ''
    if (!['cover', 'contain'].includes(String(propsObj.fit))) propsObj.fit = 'cover'
    if (propsObj.autoplay !== undefined && typeof propsObj.autoplay !== 'boolean') propsObj.autoplay = false
    if (!Number.isFinite(propsObj.interval) || propsObj.interval < 1000 || propsObj.interval > 20000)
      propsObj.interval = 5000
    if (propsObj.intervalMs !== undefined && propsObj.interval === 5000) {
      const v = Number(propsObj.intervalMs)
      if (Number.isFinite(v) && v >= 1000 && v <= 20000) propsObj.interval = v
      delete propsObj.intervalMs
    }
    if (!['slide', 'fade', 'card', 'custom'].includes(String(propsObj.effect))) propsObj.effect = 'slide'
    if (!['dot', 'line'].includes(String(propsObj.dotType))) propsObj.dotType = 'line'
    if (!['top', 'bottom', 'left', 'right'].includes(String(propsObj.dotPlacement))) propsObj.dotPlacement = 'bottom'
    if (propsObj.showArrow !== undefined && typeof propsObj.showArrow !== 'boolean') propsObj.showArrow = true
    if (propsObj.showDots !== undefined && typeof propsObj.showDots !== 'boolean') propsObj.showDots = true
    if (propsObj.loop !== undefined && typeof propsObj.loop !== 'boolean') propsObj.loop = true
    if (propsObj.draggable !== undefined && typeof propsObj.draggable !== 'boolean') propsObj.draggable = true
    if (propsObj.touchable !== undefined && typeof propsObj.touchable !== 'boolean') propsObj.touchable = true
    if (!['click', 'hover'].includes(String(propsObj.trigger))) propsObj.trigger = 'click'
    if (!Array.isArray(propsObj.items)) propsObj.items = []
    return propsObj
  }

  function ensureLayoutProps(block: BlockNode) {
    const propsObj = ensurePropsObject(block)
    if (propsObj.layout !== 'row' && propsObj.layout !== 'column' && propsObj.layout !== 'grid') propsObj.layout = 'row'
    if (typeof propsObj.wrap !== 'boolean') propsObj.wrap = true
    if (typeof propsObj.gap !== 'number' || !Number.isFinite(propsObj.gap) || propsObj.gap < 0) propsObj.gap = 12
    const templateMeta = getLayoutColumnTemplateMeta(propsObj.columnTemplate)
    if (!templateMeta) propsObj.columnTemplate = 'equal'
    else if (propsObj.layout === 'grid' && templateMeta.columns) {
      propsObj.columns = templateMeta.columns
    }
    if (
      typeof propsObj.columns !== 'number' ||
      !Number.isFinite(propsObj.columns) ||
      !Number.isInteger(propsObj.columns) ||
      propsObj.columns < 1
    )
      propsObj.columns = 2
    if (typeof propsObj.maxWidth !== 'string') propsObj.maxWidth = ''
    if (!['start', 'center', 'end', 'between', 'around', 'evenly'].includes(String(propsObj.justify)))
      propsObj.justify = 'start'
    if (!['start', 'center', 'end', 'stretch'].includes(String(propsObj.align))) propsObj.align = 'stretch'
    if (!Array.isArray(propsObj.children)) propsObj.children = []
    return propsObj as {
      layout: 'row' | 'column' | 'grid'
      wrap: boolean
      gap: number
      columns: number
      columnTemplate: LayoutColumnTemplate
      maxWidth: string
      justify: 'start' | 'center' | 'end' | 'between' | 'around' | 'evenly'
      align: 'start' | 'center' | 'end' | 'stretch'
      children: BlockNode[]
    }
  }

  function pruneEmptyLayouts(project: BlockPageProject) {
    const prune = (list: BlockNode[]): BlockNode[] => {
      const out: BlockNode[] = []
      for (const b of list) {
        if (b.type === 'layout') {
          const propsObj = asBlockProps(b.props)
          if (propsObj && Array.isArray(propsObj.children)) {
            propsObj.children = prune(propsObj.children as BlockNode[])
            if (propsObj.children.length === 0) continue
          }
        }
        out.push(b)
      }
      return out
    }
    project.blocks = prune(project.blocks)
  }

  function addBlock(type: BlockType, placement: 'auto' | 'inside' | 'after' = 'auto') {
    const p = opts.currentProject.value
    if (!p) return
    opts.history.batch(() => {
      const block = createBlockNode(type, createId())
      const selectedId = opts.selectedBlockIds.value.length === 1 ? opts.selectedBlockIds.value[0] : null
      const location = selectedId ? findBlockLocation(p, selectedId) : null
      if (!location) p.blocks.push(block)
      else if (placement === 'inside' && location.list[location.index].type === 'layout') {
        const layoutProps = ensureLayoutProps(location.list[location.index])
        layoutProps.children.push(block)
      } else {
        location.list.splice(location.index + 1, 0, block)
      }
      opts.selectedBlockIds.value = [block.id]
    })
  }

  function moveBlockTo(blockId: string, target: 'top' | 'bottom' | string) {
    const project = opts.currentProject.value
    if (!project) return
    const source = findBlockLocation(project, blockId)
    if (!source) return
    const block = source.list[source.index]
    let targetLayout: BlockNode | null = null
    if (target !== 'top' && target !== 'bottom') {
      targetLayout = findBlockById(project, target)
      if (!targetLayout || targetLayout.type !== 'layout' || blockContainsId(block, targetLayout.id)) return
    }
    opts.history.batch(() => {
      source.list.splice(source.index, 1)
      delete block.slot
      if (target === 'top') project.blocks.unshift(block)
      else if (target === 'bottom') project.blocks.push(block)
      else if (targetLayout) ensureLayoutProps(targetLayout).children.push(block)
      opts.selectedBlockIds.value = [block.id]
    })
  }

  function moveBlock(blockId: string, dir: -1 | 1) {
    const p = opts.currentProject.value
    if (!p) return
    const loc = findBlockLocation(p, blockId)
    if (!loc) return
    const next = loc.index + dir
    if (next < 0 || next >= loc.list.length) return
    opts.history.batch(() => {
      ;[loc.list[loc.index], loc.list[next]] = [loc.list[next], loc.list[loc.index]]
    })
  }

  function duplicateBlockAt(blockId: string, dir: -1 | 1) {
    const p = opts.currentProject.value
    if (!p) return
    const loc = findBlockLocation(p, blockId)
    if (!loc) return
    opts.history.batch(() => {
      const copied = cloneBlockNode(loc.list[loc.index])
      const insertAt = dir === -1 ? loc.index : loc.index + 1
      loc.list.splice(insertAt, 0, copied)
      opts.selectedBlockIds.value = [copied.id]
    })
  }

  function removeBlock(blockId: string) {
    const p = opts.currentProject.value
    if (!p) return
    opts.history.batch(() => {
      const loc = findBlockLocation(p, blockId)
      if (loc) loc.list.splice(loc.index, 1)
      opts.selectedBlockIds.value = opts.selectedBlockIds.value.filter((id) => id !== blockId)
    })
  }

  function setBlocksHidden(blockIds: string[], hidden: boolean) {
    const p = opts.currentProject.value
    if (!p) return
    if (!blockIds.length) return
    const set = new Set(blockIds)
    opts.history.batch(() => {
      const visit = (list: BlockNode[]) => {
        list.forEach((b) => {
          if (set.has(b.id)) b.hidden = hidden
          if (b.type === 'layout') {
            const children = getLayoutChildrenReadonly(b)
            if (children) visit(children)
          }
        })
      }
      visit(p.blocks)
    })
  }

  function removeBlocks(blockIds: string[]) {
    const p = opts.currentProject.value
    if (!p) return
    if (!blockIds.length) return
    const set = new Set(blockIds)
    opts.history.batch(() => {
      const prune = (list: BlockNode[]): BlockNode[] => {
        const out: BlockNode[] = []
        for (const b of list) {
          if (set.has(b.id)) continue
          if (b.type === 'layout') {
            const propsObj = asBlockProps(b.props)
            if (propsObj && Array.isArray(propsObj.children)) {
              const children = prune(propsObj.children as BlockNode[])
              // 如果 layout 变空了，我们也可以选择移除它
              if (children.length === 0) continue
              propsObj.children = children
            }
          }
          out.push(b)
        }
        return out
      }
      p.blocks = prune(p.blocks)
      opts.selectedBlockIds.value = opts.selectedBlockIds.value.filter((id) => !set.has(id))
    })
  }

  function getClipboardBlocksCount() {
    return clipboardBlocks.value.length
  }

  function copyBlocksToClipboard(blockIds: string[]): boolean {
    const p = opts.currentProject.value
    if (!p || !blockIds.length) {
      clipboardBlocks.value = []
      return false
    }
    const set = new Set(blockIds)
    const blocks: BlockNode[] = []
    const visit = (list: BlockNode[], ancestorSelected: boolean) => {
      list.forEach((b) => {
        const isSelected = set.has(b.id)
        if (ancestorSelected) return
        if (isSelected) {
          blocks.push(deepCloneJson(b))
          return
        }
        if (b.type === 'layout') {
          const children = getLayoutChildrenReadonly(b)
          if (children) visit(children, false)
        }
      })
    }
    visit(p.blocks, false)
    if (!blocks.length) {
      clipboardBlocks.value = []
      return false
    }
    clipboardBlocks.value = blocks
    opts.notify.success(`已复制 ${blocks.length} 个区块`)
    return true
  }

  function pasteBlocksAfter(afterBlockId: string | null): boolean {
    const p = opts.currentProject.value
    if (!p) return false
    const blocks = clipboardBlocks.value
    if (!blocks.length) {
      opts.notify.warning('区块剪贴板为空，请先复制区块')
      return false
    }

    opts.history.batch(() => {
      const copied = blocks.map(cloneBlockNode)
      const loc = afterBlockId ? findBlockLocation(p, afterBlockId) : null
      const list = loc ? loc.list : p.blocks
      const insertAt = loc ? loc.index + 1 : list.length
      list.splice(insertAt, 0, ...copied)
      opts.selectedBlockIds.value = copied.map((b) => b.id)
    })
    opts.notify.success(`已粘贴 ${blocks.length} 个区块`)
    return true
  }

  function getBlockById(blockId: string): BlockNode | null {
    const p = opts.currentProject.value
    if (!p) return null
    return findBlockById(p, blockId)
  }

  function setBlockName(blockId: string, name: string | null) {
    const p = opts.currentProject.value
    if (!p) return
    const block = findBlockById(p, blockId)
    if (!block) return
    const next = name === null ? '' : name
    const trimmed = next.trim()
    if (trimmed.length > 50) {
      opts.notify.warning('区块名称不能超过 50 字符')
      return
    }
    const current = typeof block.name === 'string' ? block.name.trim() : ''
    if (trimmed === current && (trimmed.length > 0 || block.name === undefined)) return
    opts.history.batch(() => {
      if (!trimmed.length) delete (block as any).name
      else block.name = trimmed
    })
  }

  function moveBlockIntoLayout(layoutId: string, blockId: string) {
    const p = opts.currentProject.value
    if (!p) return
    if (layoutId === blockId) return
    const layout = findBlockById(p, layoutId)
    if (!layout || layout.type !== 'layout') return

    // 检查是否有多个选中的区块要一起移入
    const selectedIds = opts.selectedBlockIds.value
    const idsToMove = selectedIds.includes(blockId) ? selectedIds : [blockId]

    // 检查嵌套深度限制
    const getDepth = (id: string): number => {
      const loc = findBlockLocation(p, id)
      if (!loc || !loc.parentLayout) return 0
      return 1 + getDepth(loc.parentLayout.id)
    }
    if (getDepth(layoutId) >= 16) {
      opts.notify.warning('达到最大嵌套深度')
      return
    }

    const layoutProps = ensureLayoutProps(layout)

    opts.history.batch(() => {
      const movedNodes: BlockNode[] = []
      for (const id of idsToMove) {
        if (id === layoutId) continue
        const dragged = findBlockById(p, id)
        if (!dragged || blockContainsId(dragged, layoutId)) continue

        const loc = findBlockLocation(p, id)
        if (!loc) continue
        if (loc.parentLayout?.id === layoutId) continue

        const [removed] = loc.list.splice(loc.index, 1)
        movedNodes.push(removed)
      }

      if (movedNodes.length > 0) {
        layoutProps.children.push(...movedNodes)
        opts.selectedBlockIds.value = movedNodes.map((n) => n.id)
      }

      // 自动清理变空的父容器
      pruneEmptyLayouts(p)
    })
  }

  function groupBlocksIntoLayout(blockId: string, targetId: string) {
    const p = opts.currentProject.value
    if (!p) return
    if (blockId === targetId) return

    const target = findBlockById(p, targetId)
    if (!target) return

    // 如果目标已经是 layout，直接移入
    if (target.type === 'layout') {
      moveBlockIntoLayout(targetId, blockId)
      return
    }

    // 检查是否有多个选中的区块要一起成组
    const selectedIds = opts.selectedBlockIds.value
    const idsToGroup = selectedIds.includes(blockId) ? selectedIds : [blockId]

    // 过滤掉包含 targetId 的区块 (防止自包含)
    const validIdsToGroup = idsToGroup.filter((id) => {
      const b = findBlockById(p, id)
      return b && !blockContainsId(b, targetId)
    })

    if (validIdsToGroup.length === 0) return

    const locB = findBlockLocation(p, targetId)
    if (!locB) return

    opts.history.batch(() => {
      // 1. 创建新分组
      const group = createBlockNode('layout', createId())
      const groupProps = ensureLayoutProps(group)
      groupProps.layout = 'column'

      // 2. 用 group 替换 target（避免索引偏移问题）
      const targetBlock = locB.list[locB.index]
      locB.list[locB.index] = group
      groupProps.children.push(targetBlock)

      // 3. 移除其他区块并加入 group
      for (const id of validIdsToGroup) {
        if (id === targetId) continue
        const loc = findBlockLocation(p, id)
        if (!loc) continue
        const [node] = loc.list.splice(loc.index, 1)
        groupProps.children.push(node)
      }

      opts.selectedBlockIds.value = [group.id]

      // 自动清理变空的父容器
      pruneEmptyLayouts(p)
    })
  }

  function ungroupLayout(layoutId: string) {
    const p = opts.currentProject.value
    if (!p) return
    const loc = findBlockLocation(p, layoutId)
    if (!loc) return
    const layout = loc.list[loc.index]
    if (layout.type !== 'layout') return

    const children = getLayoutChildrenReadonly(layout) ?? []
    opts.history.batch(() => {
      if (layout.slot) {
        children.forEach((child) => {
          if (!child.slot) child.slot = layout.slot
        })
      }
      // 移除 layout 本身，并在其位置插入所有子元素
      loc.list.splice(loc.index, 1, ...children)
      opts.selectedBlockIds.value = children.map((c) => c.id)
    })
  }

  function ensureProjectLayout(project: BlockPageProject): PageLayoutConfig {
    if (!project.layout || typeof project.layout !== 'object' || Array.isArray(project.layout)) {
      project.layout = {}
    }
    return project.layout
  }

  function setPageLayoutMode(mode: PageLayoutMode) {
    const p = opts.currentProject.value
    if (!p) return
    opts.history.batch(() => {
      if (mode === 'stack') {
        if (p.layout) {
          p.layout.mode = 'stack'
        }
        return
      }
      const layoutCfg = ensureProjectLayout(p)
      layoutCfg.mode = mode
      const meta = resolvePageLayout(layoutCfg)
      if (meta.hasBanner && !p.blocks.some((b) => b.slot === 'banner')) {
        const bannerCandidate = p.blocks.find((b) => b.type === 'profile' || b.type === 'biliInfo' || b.type === 'heading')
        if (bannerCandidate) bannerCandidate.slot = 'banner'
      }
      if (meta.hasSidebar && !p.blocks.some((b) => b.slot === 'aside')) {
        const asideCandidate =
          p.blocks.find((b) => b.slot !== 'banner' && (b.type === 'profile' || b.type === 'biliInfo')) ??
          p.blocks.find((b) => b.slot !== 'banner' && (b.type === 'liveStatus' || b.type === 'socialLinks'))
        if (asideCandidate) asideCandidate.slot = 'aside'
      }
    })
  }

  function updatePageLayout(patch: Partial<PageLayoutConfig>) {
    const p = opts.currentProject.value
    if (!p) return
    opts.history.batch(() => {
      const layoutCfg = ensureProjectLayout(p)
      Object.assign(layoutCfg, patch)
    })
  }

  function setBlockSlot(blockId: string, slot: BlockLayoutSlot) {
    const p = opts.currentProject.value
    if (!p) return
    const loc = findBlockLocation(p, blockId)
    if (!loc) return
    opts.history.batch(() => {
      const node = loc.list[loc.index]
      if (loc.parentLayout) {
        loc.list.splice(loc.index, 1)
        p.blocks.push(node)
        pruneEmptyLayouts(p)
      }
      if (slot === 'main') delete node.slot
      else node.slot = slot
    })
  }

  function getDepthById(p: BlockPageProject, id: string): number {
    const loc = findBlockLocation(p, id)
    if (!loc || !loc.parentLayout) return 0
    return 1 + getDepthById(p, loc.parentLayout.id)
  }

  function applyCanvasDrop(payload: CanvasDropPayload) {
    const p = opts.currentProject.value
    if (!p) return
    const { draggedId, targetId, intent } = payload
    if (draggedId === targetId) return
    const dragged = findBlockById(p, draggedId)
    const target = findBlockById(p, targetId)
    if (!dragged || !target || blockContainsId(dragged, targetId)) return

    if (intent === 'inside') {
      if (target.type === 'layout') moveBlockIntoLayout(targetId, draggedId)
      return
    }

    const sourceLoc = findBlockLocation(p, draggedId)
    const targetLoc = findBlockLocation(p, targetId)
    if (!sourceLoc || !targetLoc) return

    if (intent === 'place-left' || intent === 'place-right') {
      if (getDepthById(p, targetId) >= 7) {
        opts.notify.warning('布局嵌套层数已达上限（最多 8 层）')
        return
      }
      opts.history.batch(() => {
        const [removed] = sourceLoc.list.splice(sourceLoc.index, 1)
        const nextTargetLoc = findBlockLocation(p, targetId)
        if (!nextTargetLoc) return
        const targetNode = nextTargetLoc.list[nextTargetLoc.index]
        const group = createBlockNode('layout', createId())
        const groupProps = ensureLayoutProps(group)
        groupProps.layout = 'grid'
        groupProps.columnTemplate = 'equal'
        groupProps.columns = 2
        groupProps.gap = 12
        groupProps.align = 'stretch'
        if (nextTargetLoc.parentLayout === null && targetNode.slot) {
          group.slot = targetNode.slot
        }
        delete removed.slot
        delete targetNode.slot
        groupProps.children = intent === 'place-left' ? [removed, targetNode] : [targetNode, removed]
        nextTargetLoc.list.splice(nextTargetLoc.index, 1, group)
        pruneEmptyLayouts(p)
        opts.selectedBlockIds.value = [group.id]
      })
      return
    }

    opts.history.batch(() => {
      const [removed] = sourceLoc.list.splice(sourceLoc.index, 1)
      const nextTargetLoc = findBlockLocation(p, targetId)
      if (!nextTargetLoc) return
      const targetNode = nextTargetLoc.list[nextTargetLoc.index]
      if (nextTargetLoc.parentLayout === null) {
        if (targetNode.slot) removed.slot = targetNode.slot
        else delete removed.slot
      } else {
        delete removed.slot
      }
      const insertIndex = intent === 'before' ? nextTargetLoc.index : nextTargetLoc.index + 1
      nextTargetLoc.list.splice(insertIndex, 0, removed)
      pruneEmptyLayouts(p)
      opts.selectedBlockIds.value = [removed.id]
    })
  }

  function applyCanvasSlotDrop(payload: CanvasDropSlotPayload) {
    const p = opts.currentProject.value
    if (!p) return
    const loc = findBlockLocation(p, payload.draggedId)
    if (!loc) return
    opts.history.batch(() => {
      const [node] = loc.list.splice(loc.index, 1)
      if (payload.slot === 'main') delete node.slot
      else node.slot = payload.slot
      p.blocks.push(node)
      pruneEmptyLayouts(p)
      opts.selectedBlockIds.value = [node.id]
    })
  }

  function applyQuickLayoutAction(payload: QuickLayoutActionPayload) {
    const p = opts.currentProject.value
    if (!p) return
    const { blockId, action } = payload
    if (action === 'ungroup') {
      ungroupLayout(blockId)
      return
    }
    if (action === 'slot-main') {
      setBlockSlot(blockId, 'main')
      return
    }
    if (action === 'slot-aside') {
      setBlockSlot(blockId, 'aside')
      return
    }
    if (action === 'slot-banner') {
      setBlockSlot(blockId, 'banner')
      return
    }

    const block = findBlockById(p, blockId)
    if (!block) return

    opts.history.batch(() => {
      if (action === 'ratio-1:1' || action === 'ratio-1:2' || action === 'ratio-2:1' || action === 'cols-3') {
        const lp = ensureLayoutProps(block)
        lp.layout = 'grid'
        if (action === 'ratio-1:1') {
          lp.columnTemplate = 'equal'
          lp.columns = 2
        } else if (action === 'ratio-1:2') {
          lp.columnTemplate = '1:2'
          lp.columns = 2
        } else if (action === 'ratio-2:1') {
          lp.columnTemplate = '2:1'
          lp.columns = 2
        } else {
          lp.columnTemplate = 'equal'
          lp.columns = 3
        }
        return
      }

      const loc = findBlockLocation(p, blockId)
      if (!loc) return
      const maxCols = loc.parentLayout
        ? Math.max(1, Number((loc.parentLayout.props as Record<string, unknown> | undefined)?.columns) || 2)
        : resolvePageLayout(p.layout).columns
      const current = typeof block.colSpan === 'number' && Number.isInteger(block.colSpan) ? block.colSpan : 1
      let next = current
      if (action === 'col-inc') next = Math.min(maxCols, current + 1)
      else if (action === 'col-dec') next = Math.max(1, current - 1)
      else if (action === 'col-full') next = maxCols

      if (next <= 1) delete block.colSpan
      else block.colSpan = next
    })
  }

  return {
    selectedBlocks,
    selectedBlock,
    clearSelection,

    ensurePropsObject,
    ensureItems,
    ensureRichTextProps,
    ensureImageGalleryProps,
    ensureLayoutProps,

    addBlock,
    moveBlockTo,
    moveBlock,
    duplicateBlockAt,
    removeBlock,
    setBlocksHidden,
    removeBlocks,

    getClipboardBlocksCount,
    copyBlocksToClipboard,
    pasteBlocksAfter,
    moveBlockIntoLayout,
    groupBlocksIntoLayout,
    ungroupLayout,
    setPageLayoutMode,
    updatePageLayout,
    setBlockSlot,
    applyCanvasDrop,
    applyCanvasSlotDrop,
    applyQuickLayoutAction,

    getBlockById,
    setBlockName,
  }
}
