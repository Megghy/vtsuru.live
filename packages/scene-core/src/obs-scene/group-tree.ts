import type { GroupLayer, ObsSceneDocument, ObsSceneLayer } from './types'

export function findLayerParentGroupId(doc: ObsSceneDocument, layerId: string): string | null {
  for (const layer of Object.values(doc.layers)) {
    if (layer.type === 'group' && layer.group.childIds.includes(layerId)) {
      return layer.id
    }
  }
  return null
}

export function isLayerEffectivelyLocked(doc: ObsSceneDocument, layerId: string): boolean {
  const visited = new Set<string>()
  let cur: string | null = layerId
  while (cur && !visited.has(cur)) {
    visited.add(cur)
    const layer = doc.layers[cur]
    if (!layer) break
    if (layer.locked) return true
    cur = findLayerParentGroupId(doc, cur)
  }
  return false
}

export function getDescendantLayerIds(doc: ObsSceneDocument, layerId: string): string[] {
  const result: string[] = []
  const visited = new Set<string>()
  const walk = (id: string) => {
    if (visited.has(id)) return
    visited.add(id)
    const layer = doc.layers[id]
    if (!layer || layer.type !== 'group') return
    for (const cid of layer.group.childIds) {
      result.push(cid)
      walk(cid)
    }
  }
  walk(layerId)
  return result
}

export function isAncestorLayer(
  doc: ObsSceneDocument,
  candidateAncestorId: string,
  targetId: string,
): boolean {
  if (candidateAncestorId === targetId) return true
  return getDescendantLayerIds(doc, candidateAncestorId).includes(targetId)
}

export function removeLayerFromAllContainers(
  doc: ObsSceneDocument,
  layerId: string,
  sceneId: string,
): void {
  const scene = doc.scenes[sceneId]
  if (scene) {
    scene.layerIds = scene.layerIds.filter((id) => id !== layerId)
  }
  doc.globalLayerIds = doc.globalLayerIds.filter((id) => id !== layerId)
  for (const layer of Object.values(doc.layers)) {
    if (layer.type === 'group') {
      layer.group.childIds = layer.group.childIds.filter((id) => id !== layerId)
    }
  }
}

export interface MoveLayerTarget {
  containerType: 'scene' | 'global' | 'group'
  groupId?: string
  index: number
}

export function moveLayerToContainer(
  doc: ObsSceneDocument,
  sceneId: string,
  layerId: string,
  target: MoveLayerTarget,
): boolean {
  const layer = doc.layers[layerId]
  const scene = doc.scenes[sceneId]
  if (!layer || !scene) return false

  if (target.containerType === 'group') {
    if (!target.groupId) return false
    const groupLayer = doc.layers[target.groupId]
    if (!groupLayer || groupLayer.type !== 'group') return false
    if (isAncestorLayer(doc, layerId, target.groupId)) return false
  }

  // 全局图层的子图层只能落在全局组或全局列表；暂禁止把 obs-source 移入 group
  if (layer.type === 'obs-source' && target.containerType === 'group') {
    return false
  }

  removeLayerFromAllContainers(doc, layerId, sceneId)

  let list: string[]
  if (target.containerType === 'global') {
    list = doc.globalLayerIds
  } else if (target.containerType === 'group' && target.groupId) {
    list = (doc.layers[target.groupId] as GroupLayer).group.childIds
  } else {
    list = scene.layerIds
  }

  const clamped = Math.max(0, Math.min(list.length, target.index))
  list.splice(clamped, 0, layerId)
  return true
}

export function collectContainerChildren(
  doc: ObsSceneDocument,
  sceneId: string,
  containerType: 'scene' | 'global' | 'group',
  groupId?: string,
): ObsSceneLayer[] {
  const ids =
    containerType === 'global'
      ? doc.globalLayerIds
      : containerType === 'group' && groupId && doc.layers[groupId]?.type === 'group'
        ? (doc.layers[groupId] as GroupLayer).group.childIds
        : (doc.scenes[sceneId]?.layerIds ?? [])
  return ids.map((id) => doc.layers[id]).filter((item): item is ObsSceneLayer => Boolean(item))
}
