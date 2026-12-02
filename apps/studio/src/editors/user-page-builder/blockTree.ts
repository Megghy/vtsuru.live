import type { BlockNode } from '@vtsuru/scene-core/user-page'

const MAX_LAYOUT_DEPTH = 8

export interface BlockLocation {
  list: BlockNode[]
  index: number
  parentLayout: BlockNode | null
}

export function getLayoutChildrenReadonly(node: BlockNode): BlockNode[] | null {
  if (node.type !== 'layout') return null
  if (Array.isArray(node.children)) return node.children
  if (node.props && Array.isArray(node.props.children)) {
    return node.props.children as BlockNode[]
  }
  return null
}

export function setLayoutChildren(node: BlockNode, children: BlockNode[]): void {
  node.children = children
  if (node.props && typeof node.props === 'object' && !Array.isArray(node.props)) {
    node.props.children = children
  }
}

export function ensureLayoutChildren(node: BlockNode): BlockNode[] {
  const existing = getLayoutChildrenReadonly(node)
  if (existing) {
    if (!Array.isArray(node.children)) node.children = existing
    return node.children
  }
  const next: BlockNode[] = []
  setLayoutChildren(node, next)
  return next
}

export function blockContainsId(root: BlockNode, id: string): boolean {
  if (root.id === id) return true
  const children = getLayoutChildrenReadonly(root)
  return children?.some((child) => blockContainsId(child, id)) ?? false
}

function findBlockLocationInList(
  list: BlockNode[],
  id: string,
  parentLayout: BlockNode | null,
): BlockLocation | null {
  for (let index = 0; index < list.length; index++) {
    const block = list[index]!
    if (block.id === id) return { list, index, parentLayout }
    const children = getLayoutChildrenReadonly(block)
    if (!children) continue
    const found = findBlockLocationInList(children, id, block)
    if (found) return found
  }
  return null
}

export function findBlockLocation(blocks: BlockNode[], id: string): BlockLocation | null {
  return findBlockLocationInList(blocks, id, null)
}

export function findBlockById(blocks: BlockNode[], id: string): BlockNode | null {
  const loc = findBlockLocation(blocks, id)
  return loc ? (loc.list[loc.index] ?? null) : null
}

export function findParentGridInfo(
  blocks: BlockNode[],
  targetId: string,
): { parentLayout: BlockNode; columns: number | null } | null {
  const loc = findBlockLocation(blocks, targetId)
  if (!loc?.parentLayout) return null
  const p = loc.parentLayout.props
  const dir =
    typeof p.direction === 'string' ? p.direction : typeof p.layout === 'string' ? p.layout : 'grid'
  if (dir !== 'grid') return { parentLayout: loc.parentLayout, columns: null }
  const cols = Number(p.columns)
  return {
    parentLayout: loc.parentLayout,
    columns: Number.isInteger(cols) && cols >= 1 && cols <= 12 ? cols : 2,
  }
}

function getBlockDepth(blocks: BlockNode[], id: string): number {
  let depth = 0
  let currentId = id
  while (depth < 32) {
    const loc = findBlockLocation(blocks, currentId)
    if (!loc?.parentLayout) return depth
    depth += 1
    currentId = loc.parentLayout.id
  }
  return depth
}

export function flattenBlocks(list: BlockNode[], output: BlockNode[] = []): BlockNode[] {
  for (const block of list) {
    output.push(block)
    const children = getLayoutChildrenReadonly(block)
    if (children) flattenBlocks(children, output)
  }
  return output
}

export function cloneBlockWithFreshIds(block: BlockNode, createId: () => string): BlockNode {
  const cloned = structuredClone(block)
  const assignIds = (node: BlockNode) => {
    node.id = createId()
    const children = getLayoutChildrenReadonly(node)
    if (children) {
      for (const child of children) assignIds(child)
      setLayoutChildren(node, children)
    }
  }
  assignIds(cloned)
  return cloned
}

export function moveBlockInTree(
  blocks: BlockNode[],
  blockId: string,
  targetParentId: string | null,
  targetIndex?: number,
): boolean {
  const source = findBlockLocation(blocks, blockId)
  if (!source) return false
  const node = source.list[source.index]
  if (!node) return false

  if (targetParentId) {
    const targetParent = findBlockById(blocks, targetParentId)
    if (!targetParent || targetParent.type !== 'layout') return false
    if (blockContainsId(node, targetParent.id)) return false
    if (getBlockDepth(blocks, targetParent.id) + 1 >= MAX_LAYOUT_DEPTH) return false
  }

  const destList = targetParentId
    ? ensureLayoutChildren(findBlockById(blocks, targetParentId)!)
    : blocks

  const sameList = source.list === destList
  let insertAt =
    typeof targetIndex === 'number' && Number.isInteger(targetIndex)
      ? Math.max(0, Math.min(destList.length, targetIndex))
      : destList.length

  source.list.splice(source.index, 1)
  if (sameList && source.index < insertAt) {
    insertAt = Math.max(0, insertAt - 1)
  }
  destList.splice(insertAt, 0, node)
  return true
}
