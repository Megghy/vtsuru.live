import { PatchHistoryStack } from '@vtsuru/scene-core'
import {
  findLayerParentGroupId,
  getDescendantLayerIds,
  type ObsSceneDocument,
} from '@vtsuru/scene-core/obs-scene'
import { createStore } from 'zustand/vanilla'

import { createDemoProject, type ObsSceneProjectRecord } from './obsSceneProjectModel'
import { resolveCommonParentForGrouping } from './sceneTreeUtils'

export interface SceneSelection {
  selectedLayerIds: string[]
  editingGroupId: string | null
  editingScope: 'scene' | 'global'
}

export const emptySceneSelection: SceneSelection = {
  selectedLayerIds: [],
  editingGroupId: null,
  editingScope: 'scene',
}

type SceneRecipe = (doc: ObsSceneDocument) => void
type SelectionUpdate =
  | Partial<SceneSelection>
  | ((doc: ObsSceneDocument) => Partial<SceneSelection>)

export interface ObsSceneState extends SceneSelection {
  doc: ObsSceneDocument
  projects: ObsSceneProjectRecord[]
  currentProjectId: string
  projectRevision: number
  isLoading: boolean
  isSaving: boolean
  isPublishing: boolean
  isDirty: boolean
  canUndo: boolean
  canRedo: boolean
  autoLivePublish: boolean
  interactionMode: 'select' | 'interact'
  zoom: number
  panX: number
  panY: number
  showGrid: boolean
  snapEnabled: boolean
  lockAspect: boolean
  loadProject: (
    projectId: string,
    doc: ObsSceneDocument,
    projects?: ObsSceneProjectRecord[],
  ) => void
  commitDoc: (recipe: SceneRecipe, label?: string, selection?: SelectionUpdate) => void
  setSelection: (selection: Partial<SceneSelection>) => void
  undo: () => void
  redo: () => void
}

function reconcileSelection(doc: ObsSceneDocument, selection: SceneSelection): SceneSelection {
  const { selectedLayerIds, editingGroupId, editingScope } = selection
  if (selectedLayerIds.length === 0 && !editingGroupId) return selection

  const roots = [...(doc.scenes[doc.activeSceneId]?.layerIds ?? []), ...doc.globalLayerIds]
  const reachable = new Set(roots)
  for (const id of roots) {
    for (const child of getDescendantLayerIds(doc, id)) reachable.add(child)
  }
  const validIds = selectedLayerIds.filter((id) => reachable.has(id) && doc.layers[id])
  return {
    selectedLayerIds: validIds.length === selectedLayerIds.length ? selectedLayerIds : validIds,
    editingGroupId:
      editingGroupId &&
      reachable.has(editingGroupId) &&
      doc.layers[editingGroupId]?.type === 'group'
        ? editingGroupId
        : null,
    editingScope,
  }
}

function initialSelection(doc: ObsSceneDocument): SceneSelection {
  const id = doc.scenes[doc.activeSceneId]?.layerIds[0] ?? doc.globalLayerIds[0]
  return { ...emptySceneSelection, selectedLayerIds: id ? [id] : [] }
}

export function createObsSceneStore(isDemoMode: boolean, accountId?: number) {
  const { project, doc: initialDoc } = createDemoProject(accountId)
  const history = new PatchHistoryStack<ObsSceneDocument>(120)
  const historyFlags = () => ({ canUndo: history.canUndo, canRedo: history.canRedo })

  return createStore<ObsSceneState>()((set, get) => {
    function updateDocument(
      update: (doc: ObsSceneDocument) => ObsSceneDocument,
      selection?: SelectionUpdate,
    ) {
      const state = get()
      const doc = update(state.doc)
      if (doc === state.doc && !selection) return
      const patch = typeof selection === 'function' ? selection(doc) : selection
      set({
        doc,
        ...reconcileSelection(doc, {
          selectedLayerIds: state.selectedLayerIds,
          editingGroupId: state.editingGroupId,
          editingScope: state.editingScope,
          ...patch,
        }),
        isDirty: doc !== state.doc || state.isDirty,
        ...historyFlags(),
      })
    }

    return {
      doc: initialDoc,
      projects: [project],
      currentProjectId: project.id,
      projectRevision: 0,
      ...initialSelection(initialDoc),
      isLoading: !isDemoMode,
      isSaving: false,
      isPublishing: false,
      isDirty: false,
      ...historyFlags(),
      autoLivePublish: false,
      interactionMode: 'select',
      zoom: 0.55,
      panX: 0,
      panY: 0,
      showGrid: true,
      snapEnabled: true,
      lockAspect: false,
      loadProject(projectId, nextDoc, projects = get().projects) {
        history.clear()
        set((state) => ({
          projects,
          currentProjectId: projectId,
          projectRevision: state.projectRevision + 1,
          doc: nextDoc,
          ...initialSelection(nextDoc),
          isDirty: false,
          isSaving: false,
          isPublishing: false,
          ...historyFlags(),
        }))
      },
      commitDoc: (recipe, label, selection) =>
        updateDocument((current) => history.commit(current, recipe, label), selection),
      setSelection: (selection) => set(selection),
      undo: () => updateDocument((current) => history.undo(current)),
      redo: () => updateDocument((current) => history.redo(current)),
    }
  })
}

export type ObsSceneStore = ReturnType<typeof createObsSceneStore>

export const selectCurrentProject = (state: ObsSceneState) =>
  state.projects.find((project) => project.id === state.currentProjectId)

const selectSelectedLayer = ({ doc, selectedLayerIds }: ObsSceneState) =>
  selectedLayerIds.length === 1 ? (doc.layers[selectedLayerIds[0]!] ?? null) : null

export function selectSelectedParentGroup(state: ObsSceneState) {
  const layer = selectSelectedLayer(state)
  const parentId = layer && findLayerParentGroupId(state.doc, layer.id)
  return parentId ? (state.doc.layers[parentId] ?? null) : null
}

export const selectCanGroup = ({ doc, selectedLayerIds }: ObsSceneState) =>
  resolveCommonParentForGrouping(doc, selectedLayerIds) !== null
