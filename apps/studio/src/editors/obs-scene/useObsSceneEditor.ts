import { useEffect, useMemo, type SetStateAction } from 'react'
import { useStore } from 'zustand'

import { useAccount } from '../../auth/useAccount'
import { useEditorHistoryShortcuts } from '../useEditorHistoryShortcuts'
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

function scheduleSceneWrite(delay: number, write: (signal: AbortSignal) => Promise<void>) {
  const controller = new AbortController()
  const timer = window.setTimeout(() => void write(controller.signal), delay)
  return () => {
    window.clearTimeout(timer)
    controller.abort()
  }
}

function useScenePersistence(
  store: ObsSceneStore,
  project: ReturnType<typeof createSceneProjectActions>,
) {
  useEffect(() => {
    const controller = new AbortController()
    let cancelDraft: (() => void) | undefined
    let cancelPublish: (() => void) | undefined
    const unsubscribe = store.subscribe((state, previous) => {
      const documentChanged =
        state.projectRevision !== previous.projectRevision || state.doc !== previous.doc
      const draftChanged =
        documentChanged ||
        state.isDirty !== previous.isDirty ||
        state.isLoading !== previous.isLoading
      const canWrite = state.isDirty && !state.isLoading
      if (draftChanged) {
        cancelDraft?.()
        cancelDraft = canWrite
          ? scheduleSceneWrite(3000, (signal) => project.saveDraft(true, signal))
          : undefined
      }
      if (documentChanged || state.autoLivePublish !== previous.autoLivePublish) {
        cancelPublish?.()
        cancelPublish =
          canWrite && state.autoLivePublish
            ? scheduleSceneWrite(1500, (signal) => project.publishProject(true, signal))
            : undefined
      }
    })
    void project.loadProjects(controller.signal)
    return () => {
      controller.abort()
      cancelDraft?.()
      cancelPublish?.()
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
  useEditorHistoryShortcuts(store)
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
