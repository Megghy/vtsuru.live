import { normalizeSceneDocument, type ObsSceneTransition } from '@vtsuru/scene-core/obs-scene'
import { toast } from '@vtsuru/ui'

import { generateSceneId } from './layerFactories'
import { switchObsActiveScene } from './obsSceneApi'
import { emptySceneSelection, selectCurrentProject, type ObsSceneStore } from './obsSceneStore'
import { cloneLayerSubtree, collectSubtreeLayerIds } from './sceneTreeUtils'

export function createSceneDocumentActions({ getState: get }: ObsSceneStore, isDemoMode: boolean) {
  const { commitDoc } = get()

  function switchScene(sceneId: string) {
    const { doc } = get()
    if (!doc.scenes[sceneId] || doc.activeSceneId === sceneId) return
    commitDoc(
      (draft) => {
        draft.activeSceneId = sceneId
      },
      '切换子场景',
      emptySceneSelection,
    )
    const currentProject = selectCurrentProject(get())
    if (!isDemoMode && currentProject?.numericId && currentProject.hasPublished) {
      void switchObsActiveScene(currentProject.numericId, { sceneId }).catch(() => {})
    }
  }

  function addScene() {
    const { doc } = get()
    const id = generateSceneId('scene')
    const count = doc.sceneOrder.length + 1
    commitDoc(
      (draft) => {
        draft.scenes[id] = {
          id,
          name: `子场景 ${count}`,
          layerIds: [],
          transition: 'fade',
        }
        draft.sceneOrder.push(id)
        draft.activeSceneId = id
      },
      '新增子场景',
      emptySceneSelection,
    )
  }

  function duplicateScene(sceneId: string) {
    const { doc } = get()
    const source = doc.scenes[sceneId]
    if (!source) return
    const newSceneId = generateSceneId('scene')
    commitDoc(
      (draft) => {
        const newLayerIds: string[] = []
        for (const lid of source.layerIds) {
          const clonedRoot = cloneLayerSubtree(draft, lid)
          if (clonedRoot) newLayerIds.push(clonedRoot)
        }
        draft.scenes[newSceneId] = {
          id: newSceneId,
          name: `${source.name} 副本`,
          layerIds: newLayerIds,
          transition: source.transition,
          obsSceneBinding: source.obsSceneBinding,
          obsFilters: source.obsFilters ? structuredClone(source.obsFilters) : undefined,
        }
        draft.sceneOrder.push(newSceneId)
        draft.activeSceneId = newSceneId
      },
      '复制子场景',
      { selectedLayerIds: [], editingGroupId: null },
    )
  }

  function deleteScene(sceneId: string) {
    const { doc } = get()
    if (doc.sceneOrder.length <= 1) {
      toast.warning('至少保留一个子场景')
      return
    }
    commitDoc(
      (draft) => {
        const target = draft.scenes[sceneId]
        if (target) {
          for (const lid of target.layerIds) {
            for (const subId of collectSubtreeLayerIds(draft, lid)) {
              delete draft.layers[subId]
            }
          }
          delete draft.scenes[sceneId]
        }
        draft.sceneOrder = draft.sceneOrder.filter((id) => id !== sceneId)
        if (draft.activeSceneId === sceneId) {
          draft.activeSceneId = draft.sceneOrder[0] ?? ''
        }
      },
      '删除子场景',
      { selectedLayerIds: [], editingGroupId: null },
    )
  }

  function updateActiveSceneMeta(patch: {
    name?: string
    transition?: ObsSceneTransition
    obsSceneBinding?: string
    obsFilters?: Record<string, unknown>
  }) {
    commitDoc((draft) => {
      const scene = draft.scenes[draft.activeSceneId]
      if (!scene) return
      if (patch.name !== undefined) scene.name = patch.name
      if (patch.transition !== undefined) scene.transition = patch.transition
      if (patch.obsSceneBinding !== undefined) {
        scene.obsSceneBinding = patch.obsSceneBinding.trim() || undefined
      }
      if (patch.obsFilters !== undefined) scene.obsFilters = patch.obsFilters
    }, '更新子场景设置')
  }

  function updateCanvas(patch: { width?: number; height?: number; background?: string }) {
    commitDoc((draft) => {
      if (patch.width !== undefined) draft.canvas.width = Math.max(320, Math.round(patch.width))
      if (patch.height !== undefined) draft.canvas.height = Math.max(240, Math.round(patch.height))
      if (patch.background !== undefined) draft.canvas.background = patch.background || undefined
    }, '更新画布设置')
  }

  function importDocumentJson(rawJson: string) {
    const parsed: unknown = JSON.parse(rawJson)
    const normalized = normalizeSceneDocument(parsed)
    if (!normalized) throw new Error('场景 JSON 格式无效')
    commitDoc(
      (draft) => {
        draft.canvas = normalized.canvas
        draft.activeSceneId = normalized.activeSceneId
        draft.globalLayerIds = normalized.globalLayerIds
        draft.sceneOrder = normalized.sceneOrder
        draft.scenes = normalized.scenes
        draft.layers = normalized.layers
      },
      '导入场景 JSON',
      { selectedLayerIds: [], editingGroupId: null },
    )
  }

  function exportDocumentJson() {
    return JSON.stringify(get().doc, null, 2)
  }

  return {
    switchScene,
    addScene,
    duplicateScene,
    deleteScene,
    updateActiveSceneMeta,
    updateCanvas,
    importDocumentJson,
    exportDocumentJson,
  }
}
