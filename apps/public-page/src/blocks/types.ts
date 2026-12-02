import type { BlockNode, BlockType } from '@vtsuru/scene-core/user-page'
import { isSafeHttpUrl } from '@vtsuru/shared'
import type { ReactNode } from 'react'

import { resolveFileUrl } from '../api/public-queries'

export type ExtendedBlockType = BlockType | 'socialLinks'

export interface BlockRendererProps {
  node: BlockNode
  depth: number
  allBlocks: BlockNode[]
  renderChild?: (child: BlockNode, nextDepth: number) => ReactNode
}

export function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return {}
}

export function strProp(props: Record<string, unknown>, key: string, fallback = ''): string {
  const val = props[key]
  return typeof val === 'string' ? val : fallback
}

export function numProp(props: Record<string, unknown>, key: string, fallback: number): number {
  const val = Number(props[key])
  return Number.isFinite(val) ? val : fallback
}

export function boolProp(props: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const val = props[key]
  return typeof val === 'boolean' ? val : fallback
}

export function arrProp<T = Record<string, unknown>>(
  props: Record<string, unknown>,
  key: string,
): T[] {
  const val = props[key]
  return Array.isArray(val) ? (val as T[]) : []
}

export function resolveBlockImage(raw: unknown): string {
  if (typeof raw === 'string') return resolveFileUrl(raw)
  if (
    raw &&
    typeof raw === 'object' &&
    'path' in raw &&
    typeof (raw as { path?: unknown }).path === 'string'
  ) {
    return resolveFileUrl((raw as { path: string }).path)
  }
  return ''
}

export function safeExternalHref(raw?: string | null): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  return isSafeHttpUrl(trimmed) ? trimmed : null
}
