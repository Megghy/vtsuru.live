import type { BlockNode } from '@vtsuru/scene-core/user-page'

import { BlockCard } from './BlockCard'
import { asRecord, type BlockRendererProps, boolProp, numProp, strProp } from './types'

const MAX_LAYOUT_DEPTH = 8

export function LayoutBlock({ node, depth, renderChild }: BlockRendererProps) {
  if (depth >= MAX_LAYOUT_DEPTH) return null
  const p = asRecord(node.props)
  const direction = strProp(p, 'direction', 'grid')
  const columns = Math.min(4, Math.max(1, numProp(p, 'columns', 2)))
  const gap = Math.min(48, Math.max(4, numProp(p, 'gap', 16)))
  const framed = boolProp(p, 'framed', false)
  const backgrounded = boolProp(p, 'backgrounded', false)
  const borderTitle = strProp(p, 'borderTitle')

  const children: BlockNode[] = Array.isArray(node.children)
    ? node.children
    : Array.isArray(p.children)
      ? (p.children as BlockNode[])
      : []

  if (children.length === 0 || !renderChild) return null

  const colClass =
    direction === 'row'
      ? 'flex flex-col sm:flex-row'
      : direction === 'column'
        ? 'flex flex-col'
        : columns === 1
          ? 'grid grid-cols-1'
          : columns === 2
            ? 'grid grid-cols-1 md:grid-cols-2'
            : columns === 3
              ? 'grid grid-cols-1 md:grid-cols-3'
              : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'

  const content = (
    <div
      className={`min-w-0 ${colClass}`}
      style={{ gap: `${gap}px` }}
    >
      {children.map((child) => (
        <div
          key={child.id}
          className="min-w-0 flex-1"
        >
          {renderChild(child, depth + 1)}
        </div>
      ))}
    </div>
  )

  if (!framed && !backgrounded && !borderTitle) {
    return content
  }

  return (
    <BlockCard
      framed={framed}
      backgrounded={backgrounded}
      borderTitle={borderTitle}
    >
      {content}
    </BlockCard>
  )
}
