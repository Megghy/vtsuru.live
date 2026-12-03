import { useEffect, useMemo, type SetStateAction } from 'react'
import { useStore } from 'zustand'

import { useAccount } from '../../auth/useAccount'
import { createSceneDocumentActions } from './obsSceneDocumentActions'
import { createSceneLayerActions } from './obsSceneLayerActions'
import { createSceneProjectActions } from './obsSceneProjectActions'
import {
  createObsSceneStore,
  selectCanGroup,
  selectCurrentProject,
  selectSelectedParentGroup,
  type ObsSceneState,
  type ObsSceneStore,
} from './obsSceneStore'

function sceneStateSetter<K extends keyof ObsSceneState>(store: ObsSceneStore, key: K) {
  return (update: SetStateAction<ObsSceneState[K]>) => {
    const next =
      typeof update === 'function'
        ? (update as (value: ObsSceneState[K]) => ObsSceneState[K])(store.getState()[key])
        : update
    store.setState({ [key]: next })
  }
}

function useScenePersistence(
  store: ObsSceneStore,
  project: ReturnType<typeof createSceneProjectActions>,
) {
  useEffect(() => {
    const controller = new AbortController()
    let draftTimer: number | undefined
    let publishTimer: number | undefined
    const unsubscribe = store.subscribe((state, previous) => {
      const draftChanged =
        state.doc !== previous.doc ||
        state.isDirty !== previous.isDirty ||
        state.isLoading !== previous.isLoading
      const canWrite = state.isDirty && !state.isLoading
      if (draftChanged) {
        window.clearTimeout(draftTimer)
        if (canWrite) draftTimer = window.setTimeout(() => void project.saveDraft(true), 3000)
      }
      if (draftChanged || state.autoLivePublish !== previous.autoLivePublish) {
        window.clearTimeout(publishTimer)
        if (canWrite && state.autoLivePublish) {
          publishTimer = window.setTimeout(() => void project.publishProject(true), 1500)
        }
      }
    })
    void project.loadProjects(controller.signal)
    return () => {
      controller.abort()
      window.clearTimeout(draftTimer)
      window.clearTimeout(publishTimer)
      unsubscribe()
    }
  }, [store, project])
}

export function useObsSceneEditor() {
  const { account, isDemoMode } = useAccount()
  const accountId = account?.id
  const store = useMemo(() => createObsSceneStore(isDemoMode, accountId), [isDemoMode, accountId])
  const project = useMemo(
    () => createSceneProjectActions(store, isDemoMode, accountId),
    [store, isDemoMode, accountId],
  )
  const actions = useMemo(
    () => ({
      ...createSceneDocumentActions(store, isDemoMode),
      ...createSceneLayerActions(store, isDemoMode, accountId),
      setSelectedLayerIds: sceneStateSetter(store, 'selectedLayerIds'),
      setEditingGroupId: sceneStateSetter(store, 'editingGroupId'),
      setEditingScope: sceneStateSetter(store, 'editingScope'),
      setInteractionMode: sceneStateSetter(store, 'interactionMode'),
      setAutoLivePublish: sceneStateSetter(store, 'autoLivePublish'),
      setZoom: sceneStateSetter(store, 'zoom'),
      setPanX: sceneStateSetter(store, 'panX'),
      setPanY: sceneStateSetter(store, 'panY'),
      setShowGrid: sceneStateSetter(store, 'showGrid'),
      setSnapEnabled: sceneStateSetter(store, 'snapEnabled'),
      setLockAspect: sceneStateSetter(store, 'lockAspect'),
    }),
    [store, isDemoMode, accountId],
  )

  useScenePersistence(store, project)
  const state = useStore(store)
  const currentProject = selectCurrentProject(state) ?? null
  const hasUnpublishedChanges = useMemo(
    () =>
      currentProject
        ? !currentProject.hasPublished ||
          !currentProject.publishedJson ||
          JSON.stringify(state.doc) !== currentProject.publishedJson
        : false,
    [currentProject, state.doc],
  )

  return {
    ...state,
    ...project,
    ...actions,
    store,
    currentProject,
    hasUnpublishedChanges,
    canGroupSelected: selectCanGroup(state),
    selectedParentGroup: selectSelectedParentGroup(state),
  }
}
