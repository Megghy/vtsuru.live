import type { ObsSceneDocument, ObsSceneLayer, ObsSourceLayer } from './types'

export interface SceneBrowserSlotDef {
  key: string
  slotParam?: string
  label: string
}

export type SceneStackEntry =
  | {
      kind: 'browser-slot'
      slotKey: string
      slotParam?: string
      label: string
      layerIds: string[]
      isGlobal?: boolean
    }
  | {
      kind: 'obs-source'
      layerId: string
      layer: ObsSourceLayer
    }

export interface SceneCompositionPlan {
  mode: 'single' | 'sliced'
  slots: SceneBrowserSlotDef[]
  activeStack: SceneStackEntry[]
  unusedSlotKeys: string[]
  activeObsSources: ObsSourceLayer[]
  primaryDriverSlotKey: string
}

export interface RawSceneSliceResult {
  webSegments: string[][]
  entries: Array<
    | { kind: 'web-segment'; segmentIndex: number; layerIds: string[] }
    | { kind: 'obs-source'; layerId: string; layer: ObsSourceLayer }
  >
  obsSources: ObsSourceLayer[]
}

export function sliceSingleSceneLayers(
  layerIds: readonly string[],
  layers: Record<string, ObsSceneLayer>,
): RawSceneSliceResult {
  const webSegments: string[][] = []
  const entries: RawSceneSliceResult['entries'] = []
  const obsSources: ObsSourceLayer[] = []
  let buffer: string[] = []

  const flushBuffer = () => {
    if (buffer.length === 0) return
    const segmentIndex = webSegments.length
    webSegments.push(buffer)
    entries.push({ kind: 'web-segment', segmentIndex, layerIds: buffer })
    buffer = []
  }

  for (const id of layerIds) {
    const layer = layers[id]
    if (!layer) continue
    if (layer.type === 'obs-source') {
      flushBuffer()
      obsSources.push(layer)
      entries.push({ kind: 'obs-source', layerId: id, layer })
    } else {
      buffer.push(id)
    }
  }
  flushBuffer()

  return { webSegments, entries, obsSources }
}

export function documentHasObsSources(doc: ObsSceneDocument): boolean {
  for (const scene of Object.values(doc.scenes)) {
    for (const lid of scene.layerIds) {
      if (doc.layers[lid]?.type === 'obs-source') return true
    }
  }
  return false
}

function getSlotLabel(index: number, total: number): string {
  if (total === 1) return '叠加层'
  if (total === 2) return index === 0 ? '底层' : '顶层'
  return `第 ${index + 1} 层`
}

export function buildSceneCompositionPlan(
  doc: ObsSceneDocument,
  targetSceneId?: string,
): SceneCompositionPlan {
  const sceneId = targetSceneId && doc.scenes[targetSceneId] ? targetSceneId : doc.activeSceneId
  const activeScene = doc.scenes[sceneId]

  if (!documentHasObsSources(doc)) {
    const mainSlot: SceneBrowserSlotDef = { key: 'main', label: '全量叠层' }
    return {
      mode: 'single',
      slots: [mainSlot],
      activeStack: [
        {
          kind: 'browser-slot',
          slotKey: 'main',
          label: mainSlot.label,
          layerIds: [...(activeScene?.layerIds ?? []), ...doc.globalLayerIds],
        },
      ],
      unusedSlotKeys: [],
      activeObsSources: [],
      primaryDriverSlotKey: 'main',
    }
  }

  let maxWebSegments = 0
  for (const sc of Object.values(doc.scenes)) {
    const { webSegments } = sliceSingleSceneLayers(sc.layerIds, doc.layers)
    if (webSegments.length > maxWebSegments) {
      maxWebSegments = webSegments.length
    }
  }

  const hasGlobal = doc.globalLayerIds.length > 0
  const slots: SceneBrowserSlotDef[] = []
  for (let i = 0; i < maxWebSegments; i += 1) {
    slots.push({
      key: String(i),
      slotParam: String(i),
      label: getSlotLabel(i, maxWebSegments),
    })
  }
  if (hasGlobal) {
    slots.push({ key: 'global', slotParam: 'global', label: '全局顶层' })
  }

  const sliced = sliceSingleSceneLayers(activeScene?.layerIds ?? [], doc.layers)
  const activeStack: SceneStackEntry[] = []
  const usedSlotKeys = new Set<string>()

  for (const entry of sliced.entries) {
    if (entry.kind === 'obs-source') {
      activeStack.push(entry)
    } else {
      const slotDef = slots[entry.segmentIndex]
      if (!slotDef) continue
      usedSlotKeys.add(slotDef.key)
      activeStack.push({
        kind: 'browser-slot',
        slotKey: slotDef.key,
        slotParam: slotDef.slotParam,
        label: slotDef.label,
        layerIds: entry.layerIds,
      })
    }
  }

  if (hasGlobal) {
    usedSlotKeys.add('global')
    activeStack.push({
      kind: 'browser-slot',
      slotKey: 'global',
      slotParam: 'global',
      label: '全局顶层',
      layerIds: [...doc.globalLayerIds],
      isGlobal: true,
    })
  }

  const unusedSlotKeys = slots.map((s) => s.key).filter((k) => !usedSlotKeys.has(k))
  const primaryDriverSlotKey = slots[0]?.key ?? 'main'

  return {
    mode: 'sliced',
    slots,
    activeStack,
    unusedSlotKeys,
    activeObsSources: sliced.obsSources,
    primaryDriverSlotKey,
  }
}

export function resolveSlotRenderLayerIds(
  doc: ObsSceneDocument,
  sceneId: string,
  slot?: string,
): { sceneLayerIds: string[]; globalLayerIds: string[] } {
  const scene = doc.scenes[sceneId]
  const normalizedSlot = slot?.trim()

  if (!normalizedSlot) {
    return {
      sceneLayerIds: scene?.layerIds ?? [],
      globalLayerIds: doc.globalLayerIds,
    }
  }

  if (normalizedSlot === 'global') {
    return {
      sceneLayerIds: [],
      globalLayerIds: doc.globalLayerIds,
    }
  }

  const idx = Number(normalizedSlot)
  if (!Number.isInteger(idx) || idx < 0) {
    return { sceneLayerIds: [], globalLayerIds: [] }
  }

  const { webSegments } = sliceSingleSceneLayers(scene?.layerIds ?? [], doc.layers)
  return {
    sceneLayerIds: webSegments[idx] ?? [],
    globalLayerIds: [],
  }
}

export function isPrimaryPlayerSlot(plan: SceneCompositionPlan, slot?: string): boolean {
  const normalizedSlot = slot?.trim()
  if (!normalizedSlot) return true
  return normalizedSlot === plan.primaryDriverSlotKey
}
