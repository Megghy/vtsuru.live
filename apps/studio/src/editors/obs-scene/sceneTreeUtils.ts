import {
  buildMaskShapePath,
  findLayerParentGroupId,
  getDescendantLayerIds,
  isAncestorLayer,
  isLayerEffectivelyLocked,
  moveLayerToContainer,
  type GroupLayer,
  type ObsSceneDocument,
  type ObsSceneLayer,
} from '@vtsuru/scene-core/obs-scene'

import { createGroupLayer, generateSceneId } from './layerFactories'

export interface ParentContainerRef {
  kind: 'scene' | 'global' | 'group'
  ownerId: string
  list: string[]
  index: number
}

interface Point2D {
  x: number
  y: number
}

interface SubtreeScaleEntry {
  x: number
  y: number
  width: number
  height: number
  fontSize?: number
}

export type SubtreeScaleSnapshot = Record<string, SubtreeScaleEntry>

export interface HitLayerEntry {
  layerId: string
  layer: ObsSceneLayer
  ancestorGroupIds: string[]
  effectivelyLocked: boolean
  isHollowInterior: boolean
}

function normalizeAngleDeg(deg: number): number {
  const normalized = ((deg % 360) + 360) % 360
  return normalized > 180 ? normalized - 360 : normalized
}

function localPointToParent(layer: ObsSceneLayer, lx: number, ly: number): Point2D {
  const cx = layer.width / 2
  const cy = layer.height / 2
  const dx = lx - cx
  const dy = ly - cy
  const rad = ((layer.rotation || 0) * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return {
    x: layer.x + cx + dx * cos - dy * sin,
    y: layer.y + cy + dx * sin + dy * cos,
  }
}

function parentPointToLocal(layer: ObsSceneLayer, px: number, py: number): Point2D {
  const cx = layer.width / 2
  const cy = layer.height / 2
  const dx = px - (layer.x + cx)
  const dy = py - (layer.y + cy)
  const rad = (-(layer.rotation || 0) * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return {
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos,
  }
}

function getLayerCornersInParent(layer: ObsSceneLayer): Point2D[] {
  return [
    localPointToParent(layer, 0, 0),
    localPointToParent(layer, layer.width, 0),
    localPointToParent(layer, layer.width, layer.height),
    localPointToParent(layer, 0, layer.height),
  ]
}

function computeBoundingBox(layers: ObsSceneLayer[]): {
  x: number
  y: number
  width: number
  height: number
} {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  for (const layer of layers) {
    for (const pt of getLayerCornersInParent(layer)) {
      if (pt.x < minX) minX = pt.x
      if (pt.y < minY) minY = pt.y
      if (pt.x > maxX) maxX = pt.x
      if (pt.y > maxY) maxY = pt.y
    }
  }

  if (!Number.isFinite(minX)) {
    return { x: 0, y: 0, width: 200, height: 120 }
  }
  return {
    x: Math.round(minX),
    y: Math.round(minY),
    width: Math.max(24, Math.round(maxX - minX)),
    height: Math.max(24, Math.round(maxY - minY)),
  }
}

export function findParentContainer(
  doc: ObsSceneDocument,
  layerId: string,
): ParentContainerRef | null {
  const globalIdx = doc.globalLayerIds.indexOf(layerId)
  if (globalIdx >= 0) {
    return { kind: 'global', ownerId: 'global', list: doc.globalLayerIds, index: globalIdx }
  }
  for (const scene of Object.values(doc.scenes)) {
    const idx = scene.layerIds.indexOf(layerId)
    if (idx >= 0) {
      return { kind: 'scene', ownerId: scene.id, list: scene.layerIds, index: idx }
    }
  }
  for (const layer of Object.values(doc.layers)) {
    if (layer.type !== 'group') continue
    const idx = layer.group.childIds.indexOf(layerId)
    if (idx >= 0) {
      return { kind: 'group', ownerId: layer.id, list: layer.group.childIds, index: idx }
    }
  }
  return null
}

export function getAncestorGroupIds(doc: ObsSceneDocument, layerId: string): string[] {
  const ancestors: string[] = []
  const visited = new Set<string>([layerId])
  let cur = layerId
  while (true) {
    const parentId = findLayerParentGroupId(doc, cur)
    if (!parentId || visited.has(parentId)) break
    visited.add(parentId)
    ancestors.unshift(parentId)
    cur = parentId
  }
  return ancestors
}

export function isLayerInGlobalScope(doc: ObsSceneDocument, layerId: string): boolean {
  const ancestors = getAncestorGroupIds(doc, layerId)
  const rootId = ancestors[0] ?? layerId
  return doc.globalLayerIds.includes(rootId)
}

export function isLayerEffectivelyVisible(
  doc: ObsSceneDocument,
  layerId: string,
  visibilityOverride?: Record<string, boolean>,
): boolean {
  const checkOne = (id: string) => {
    if (visibilityOverride && id in visibilityOverride) return visibilityOverride[id]
    return doc.layers[id]?.visible !== false
  }
  if (!checkOne(layerId)) return false
  for (const gid of getAncestorGroupIds(doc, layerId)) {
    if (!checkOne(gid)) return false
  }
  return true
}

export function collectSubtreeLayerIds(doc: ObsSceneDocument, rootId: string): string[] {
  return [rootId, ...getDescendantLayerIds(doc, rootId)].filter((id) => Boolean(doc.layers[id]))
}

function canvasPointToLayerLocal(
  doc: ObsSceneDocument,
  layerId: string,
  canvasX: number,
  canvasY: number,
): Point2D | null {
  const layer = doc.layers[layerId]
  if (!layer) return null
  const chain = [...getAncestorGroupIds(doc, layerId), layerId]
  let pt: Point2D = { x: canvasX, y: canvasY }
  for (const id of chain) {
    const node = doc.layers[id]
    if (!node) return null
    pt = parentPointToLocal(node, pt.x, pt.y)
  }
  return pt
}

function getLayerCenterAndRotationInCanvas(
  doc: ObsSceneDocument,
  layerId: string,
): { cx: number; cy: number; rotation: number } | null {
  const layer = doc.layers[layerId]
  if (!layer) return null
  const ancestors = getAncestorGroupIds(doc, layerId)
  let pt = localPointToParent(layer, layer.width / 2, layer.height / 2)
  let rotation = layer.rotation || 0
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const group = doc.layers[ancestors[i]!]
    if (!group) return null
    pt = localPointToParent(group, pt.x, pt.y)
    rotation += group.rotation || 0
  }
  return { cx: pt.x, cy: pt.y, rotation: normalizeAngleDeg(rotation) }
}

export function cloneLayerSubtree(
  doc: ObsSceneDocument,
  sourceId: string,
  offset?: { dx: number; dy: number; renameRoot?: boolean },
): string | null {
  const src = doc.layers[sourceId]
  if (!src) return null

  const cloneNode = (id: string, isRoot: boolean): string | null => {
    const node = doc.layers[id]
    if (!node) return null
    const copy = structuredClone(node)
    const newId = generateSceneId(copy.type === 'group' ? 'grp' : copy.type.slice(0, 3))
    copy.id = newId
    if (isRoot) {
      if (offset?.renameRoot) copy.name = `${node.name} 副本`
      if (offset) {
        copy.x = Math.round(node.x + offset.dx)
        copy.y = Math.round(node.y + offset.dy)
      }
    }
    if (copy.type === 'group') {
      const nextChildren: string[] = []
      for (const cid of copy.group.childIds) {
        const clonedCid = cloneNode(cid, false)
        if (clonedCid) nextChildren.push(clonedCid)
      }
      copy.group.childIds = nextChildren
    }
    doc.layers[newId] = copy
    return newId
  }

  return cloneNode(sourceId, true)
}

export function resolveCommonParentForGrouping(
  doc: ObsSceneDocument,
  layerIds: string[],
): ParentContainerRef | null {
  const uniqueIds = [...new Set(layerIds)].filter((id) => Boolean(doc.layers[id]))
  if (uniqueIds.length < 2) return null
  if (uniqueIds.some((id) => doc.layers[id]?.type === 'obs-source')) return null
  const firstParent = findParentContainer(doc, uniqueIds[0]!)
  if (!firstParent) return null
  for (let i = 1; i < uniqueIds.length; i++) {
    const parent = findParentContainer(doc, uniqueIds[i]!)
    if (!parent || parent.kind !== firstParent.kind || parent.ownerId !== firstParent.ownerId) {
      return null
    }
  }
  return firstParent
}

export function groupLayersInDoc(
  doc: ObsSceneDocument,
  layerIds: string[],
  customName?: string,
): GroupLayer | null {
  const parent = resolveCommonParentForGrouping(doc, layerIds)
  if (!parent) return null

  const idSet = new Set(layerIds)
  const orderedIds = parent.list.filter((id) => idSet.has(id))
  if (orderedIds.length < 2) return null

  const memberLayers = orderedIds
    .map((id) => doc.layers[id])
    .filter((l): l is ObsSceneLayer => Boolean(l))
  const box = computeBoundingBox(memberLayers)

  const existingGroupCount = Object.values(doc.layers).filter((l) => l.type === 'group').length
  const group = createGroupLayer(
    customName?.trim() || `分组 ${existingGroupCount + 1}`,
    box,
    orderedIds,
  )

  for (const child of memberLayers) {
    child.x = Math.round(child.x - box.x)
    child.y = Math.round(child.y - box.y)
  }

  const highestIndex = Math.max(...orderedIds.map((id) => parent.list.indexOf(id)))
  const before = parent.list.slice(0, highestIndex + 1).filter((id) => !idSet.has(id))
  const after = parent.list.slice(highestIndex + 1).filter((id) => !idSet.has(id))
  parent.list.splice(0, parent.list.length, ...before, group.id, ...after)

  doc.layers[group.id] = group
  return group
}

export function ungroupLayerInDoc(doc: ObsSceneDocument, groupId: string): string[] {
  const group = doc.layers[groupId]
  if (!group || group.type !== 'group') return []
  const parent = findParentContainer(doc, groupId)
  if (!parent) return []

  const restoredIds: string[] = []
  for (const cid of group.group.childIds) {
    const child = doc.layers[cid]
    if (!child) continue
    const worldCenter = localPointToParent(
      group,
      child.x + child.width / 2,
      child.y + child.height / 2,
    )
    child.x = Math.round(worldCenter.x - child.width / 2)
    child.y = Math.round(worldCenter.y - child.height / 2)
    child.rotation = normalizeAngleDeg((child.rotation || 0) + (group.rotation || 0))
    child.opacity = Number((child.opacity * group.opacity).toFixed(3))
    if (!group.visible) child.visible = false
    restoredIds.push(cid)
  }

  parent.list.splice(parent.index, 1, ...restoredIds)
  delete doc.layers[groupId]
  return restoredIds
}

export function moveLayerOutOfGroupInDoc(doc: ObsSceneDocument, layerId: string): boolean {
  const parent = findParentContainer(doc, layerId)
  if (!parent || parent.kind !== 'group') return false
  const group = doc.layers[parent.ownerId]
  const child = doc.layers[layerId]
  if (!group || group.type !== 'group' || !child) return false
  const grandParent = findParentContainer(doc, group.id)
  if (!grandParent) return false

  const centerInGrandParent = localPointToParent(
    group,
    child.x + child.width / 2,
    child.y + child.height / 2,
  )
  child.x = Math.round(centerInGrandParent.x - child.width / 2)
  child.y = Math.round(centerInGrandParent.y - child.height / 2)
  child.rotation = normalizeAngleDeg((child.rotation || 0) + (group.rotation || 0))

  parent.list.splice(parent.index, 1)
  grandParent.list.splice(grandParent.index + 1, 0, layerId)
  return true
}

export function fitGroupBoundsToChildrenInDoc(doc: ObsSceneDocument, groupId: string): boolean {
  const group = doc.layers[groupId]
  if (!group || group.type !== 'group' || group.group.childIds.length === 0) return false
  const children = group.group.childIds
    .map((cid) => doc.layers[cid])
    .filter((l): l is ObsSceneLayer => Boolean(l))
  if (children.length === 0) return false

  const box = computeBoundingBox(children)
  if (box.x === 0 && box.y === 0 && box.width === group.width && box.height === group.height) {
    return false
  }

  const newCenterInParent = localPointToParent(group, box.x + box.width / 2, box.y + box.height / 2)
  group.width = box.width
  group.height = box.height
  group.x = Math.round(newCenterInParent.x - box.width / 2)
  group.y = Math.round(newCenterInParent.y - box.height / 2)

  for (const child of children) {
    child.x = Math.round(child.x - box.x)
    child.y = Math.round(child.y - box.y)
  }
  return true
}

export function moveLayerToContainerWithTransform(
  doc: ObsSceneDocument,
  sceneId: string,
  layerId: string,
  target: { containerType: 'scene' | 'global' | 'group'; groupId?: string; index: number },
): boolean {
  const layer = doc.layers[layerId]
  if (!layer) return false
  const oldParentId = findLayerParentGroupId(doc, layerId)
  if (target.containerType === 'group' && target.groupId) {
    if (isAncestorLayer(doc, layerId, target.groupId)) return false
    const targetGroup = doc.layers[target.groupId]
    if (!targetGroup || targetGroup.type !== 'group') return false
    const wasEmpty = targetGroup.group.childIds.length === 0
    const worldPos = getLayerCenterAndRotationInCanvas(doc, layerId)
    if (!worldPos) return false
    const targetLocalCenter = canvasPointToLayerLocal(doc, target.groupId, worldPos.cx, worldPos.cy)
    if (!targetLocalCenter) return false
    const targetAncestors = [...getAncestorGroupIds(doc, target.groupId), target.groupId]
    let targetAccumRotation = 0
    for (const aid of targetAncestors) {
      targetAccumRotation += doc.layers[aid]?.rotation || 0
    }
    const ok = moveLayerToContainer(doc, sceneId, layerId, target)
    if (!ok) return false
    if (oldParentId !== target.groupId) {
      layer.x = Math.round(targetLocalCenter.x - layer.width / 2)
      layer.y = Math.round(targetLocalCenter.y - layer.height / 2)
      layer.rotation = normalizeAngleDeg(worldPos.rotation - targetAccumRotation)
      if (wasEmpty) {
        fitGroupBoundsToChildrenInDoc(doc, target.groupId)
      }
    }
    return true
  }

  const worldPos = getLayerCenterAndRotationInCanvas(doc, layerId)
  const ok = moveLayerToContainer(doc, sceneId, layerId, target)
  if (!ok) return false
  if (oldParentId && worldPos) {
    layer.x = Math.round(worldPos.cx - layer.width / 2)
    layer.y = Math.round(worldPos.cy - layer.height / 2)
    layer.rotation = normalizeAngleDeg(worldPos.rotation)
  }
  return true
}

export function captureGroupSubtreeScaleSnapshot(
  doc: ObsSceneDocument,
  groupId: string,
): SubtreeScaleSnapshot {
  const snapshot: SubtreeScaleSnapshot = {}
  const walk = (id: string) => {
    const node = doc.layers[id]
    if (!node || node.type !== 'group') return
    for (const cid of node.group.childIds) {
      const child = doc.layers[cid]
      if (!child) continue
      const entry: SubtreeScaleEntry = {
        x: child.x,
        y: child.y,
        width: child.width,
        height: child.height,
      }
      if (child.type === 'text') entry.fontSize = child.text.fontSize
      else if (child.type === 'marquee' && child.marquee.mode === 'text') {
        entry.fontSize = child.marquee.fontSize
      }
      snapshot[cid] = entry
      if (child.type === 'group') walk(cid)
    }
  }
  walk(groupId)
  return snapshot
}

export function applyGroupSubtreeScale(
  doc: ObsSceneDocument,
  snapshot: SubtreeScaleSnapshot,
  scaleX: number,
  scaleY: number,
) {
  const fontScale = Math.sqrt(Math.max(0.05, scaleX * scaleY))
  for (const [id, base] of Object.entries(snapshot)) {
    const child = doc.layers[id]
    if (!child) continue
    child.x = Math.round(base.x * scaleX)
    child.y = Math.round(base.y * scaleY)
    child.width = Math.max(12, Math.round(base.width * scaleX))
    child.height = Math.max(12, Math.round(base.height * scaleY))
    if (base.fontSize !== undefined) {
      if (child.type === 'text') {
        child.text.fontSize = Math.max(10, Math.min(240, Math.round(base.fontSize * fontScale)))
      } else if (child.type === 'marquee' && child.marquee.mode === 'text') {
        child.marquee.fontSize = Math.max(10, Math.min(180, Math.round(base.fontSize * fontScale)))
      }
    }
  }
}

let strokeTestCtx: CanvasRenderingContext2D | null = null

function getStrokeTestContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  if (!strokeTestCtx) {
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    strokeTestCtx = canvas.getContext('2d')
  }
  return strokeTestCtx
}

function isTransparentColor(color?: string | null): boolean {
  if (!color) return true
  const raw = color.trim().toLowerCase()
  if (!raw || raw === 'transparent' || raw === 'none') return true
  if (raw.startsWith('#')) {
    if (raw.length === 5) return raw[4] === '0'
    if (raw.length === 9) return raw.slice(7, 9) === '00'
    return false
  }
  const slashMatch = raw.match(/\/\s*([\d.]+)(%?)\s*\)$/)
  if (slashMatch) {
    const val = Number.parseFloat(slashMatch[1] ?? '1')
    return Number.isFinite(val) && val <= 0.005
  }
  const commaMatch = raw.match(/^(?:rgba|hsla)\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/)
  if (commaMatch) {
    const val = Number.parseFloat(commaMatch[1] ?? '1')
    return Number.isFinite(val) && val <= 0.005
  }
  return false
}

function isHollowShapeLayer(layer: ObsSceneLayer): boolean {
  if (layer.type !== 'shape') return false
  return (
    layer.shape.borderWidth > 0 &&
    layer.shape.backdropBlur <= 0 &&
    isTransparentColor(layer.shape.fill)
  )
}

function isPointOnHollowShapeBorder(layer: ObsSceneLayer, localX: number, localY: number): boolean {
  if (layer.type !== 'shape') return true
  const band = Math.max(10, layer.shape.borderWidth + 6)
  const w = Math.max(1, layer.width)
  const h = Math.max(1, layer.height)

  if (layer.maskShape && layer.maskShape !== 'none') {
    const ctx = getStrokeTestContext()
    if (ctx && typeof Path2D !== 'undefined') {
      const pathStr = buildMaskShapePath(layer.maskShape, w, h, layer.borderRadius ?? 0)
      if (pathStr) {
        ctx.lineWidth = band * 2
        ctx.lineJoin = 'round'
        return ctx.isPointInStroke(new Path2D(pathStr), localX, localY)
      }
    }
  }

  const distToEdge = Math.min(localX, localY, w - localX, h - localY)
  return distToEdge <= band
}

function isLocalPointInsideLayer(layer: ObsSceneLayer, lx: number, ly: number): boolean {
  if (lx < 0 || ly < 0 || lx > layer.width || ly > layer.height) return false
  if (layer.maskShape && layer.maskShape !== 'none') {
    const ctx = getStrokeTestContext()
    if (ctx && typeof Path2D !== 'undefined') {
      const pathStr = buildMaskShapePath(
        layer.maskShape,
        layer.width,
        layer.height,
        layer.borderRadius ?? 0,
      )
      if (pathStr) {
        return ctx.isPointInPath(new Path2D(pathStr), lx, ly)
      }
    }
  }
  return true
}

function clientPointToCanvasPoint(
  doc: ObsSceneDocument,
  stageEl: HTMLElement,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  const rect = stageEl.getBoundingClientRect()
  return {
    x: ((clientX - rect.left) / Math.max(1, rect.width)) * doc.canvas.width,
    y: ((clientY - rect.top) / Math.max(1, rect.height)) * doc.canvas.height,
  }
}

export function collectHitLayersAtClientPoint(
  doc: ObsSceneDocument,
  stageEl: HTMLElement,
  clientX: number,
  clientY: number,
): HitLayerEntry[] {
  const canvasPt = clientPointToCanvasPoint(doc, stageEl, clientX, clientY)
  const hits: HitLayerEntry[] = []

  const visitListTopToBottom = (ids: string[]) => {
    for (let i = ids.length - 1; i >= 0; i--) {
      const id = ids[i]!
      const layer = doc.layers[id]
      if (!layer || !isLayerEffectivelyVisible(doc, id)) continue

      const localPt = canvasPointToLayerLocal(doc, id, canvasPt.x, canvasPt.y)
      if (!localPt) continue
      const insideBox = isLocalPointInsideLayer(layer, localPt.x, localPt.y)

      if (layer.type === 'group') {
        const groupClips = Boolean(
          layer.group.clipContent ||
          (layer.maskShape && layer.maskShape !== 'none') ||
          (layer.borderRadius ?? 0) > 0,
        )
        if (groupClips && !insideBox) continue
        visitListTopToBottom(layer.group.childIds)
        if (insideBox) {
          hits.push({
            layerId: id,
            layer,
            ancestorGroupIds: getAncestorGroupIds(doc, id),
            effectivelyLocked: isLayerEffectivelyLocked(doc, id),
            isHollowInterior: true,
          })
        }
        continue
      }

      if (!insideBox) continue
      const hollowInterior =
        isHollowShapeLayer(layer) && !isPointOnHollowShapeBorder(layer, localPt.x, localPt.y)
      hits.push({
        layerId: id,
        layer,
        ancestorGroupIds: getAncestorGroupIds(doc, id),
        effectivelyLocked: isLayerEffectivelyLocked(doc, id),
        isHollowInterior: hollowInterior,
      })
    }
  }

  visitListTopToBottom(doc.globalLayerIds)
  const activeScene = doc.scenes[doc.activeSceneId]
  if (activeScene) {
    visitListTopToBottom(activeScene.layerIds)
  }

  return hits
}

export function resolveTargetAtEditingScope(
  doc: ObsSceneDocument,
  hitLayerId: string,
  editingGroupId: string | null,
): { targetId: string; nextEditingGroupId: string | null } {
  const ancestors = getAncestorGroupIds(doc, hitLayerId)
  if (editingGroupId) {
    const idx = ancestors.indexOf(editingGroupId)
    if (idx >= 0) {
      return {
        targetId: ancestors[idx + 1] ?? hitLayerId,
        nextEditingGroupId: editingGroupId,
      }
    }
    if (hitLayerId === editingGroupId) {
      return { targetId: editingGroupId, nextEditingGroupId: editingGroupId }
    }
  }
  return {
    targetId: ancestors[0] ?? hitLayerId,
    nextEditingGroupId: null,
  }
}
