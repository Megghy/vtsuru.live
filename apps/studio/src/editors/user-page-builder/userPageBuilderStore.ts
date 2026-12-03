import { PatchHistoryStack } from '@vtsuru/scene-core'
import type { BlockNode, UserPageConfig, UserPagesSettings } from '@vtsuru/scene-core/user-page'
import { createStore } from 'zustand/vanilla'

import { createDemoUserPagesSettings } from './blockCatalog'
import { findBlockById } from './blockTree'
import { HOME_PAGE_KEY } from './builderPageModel'
import { isSameSettings, type UserPagesLocalDraftSnapshot } from './localDraftStorage'

export interface DraftConflictState {
  localDraft: UserPagesLocalDraftSnapshot
  remoteSettings: UserPagesSettings
  remoteSource: 'draft' | 'published'
  remoteBaseSnapshot: string
}

interface BuilderSelection {
  activePageKey: string
  selectedBlockId: string | null
}

type SelectionUpdate = Partial<BuilderSelection> | (() => Partial<BuilderSelection>)
type SettingsRecipe = (settings: UserPagesSettings) => void

interface DraftStatus {
  baseSnapshot: string | null
  conflictState: DraftConflictState | null
  hasServerDraft: boolean
  rollbackAvailable: boolean
  isDirty: boolean
}

export interface UserPageBuilderState extends BuilderSelection, DraftStatus {
  settings: UserPagesSettings
  draftRevision: number
  isLoading: boolean
  isSaving: boolean
  isPublishing: boolean
  isRollingBack: boolean
  isClearingDraft: boolean
  canUndo: boolean
  canRedo: boolean
  setSelection: (selection: Partial<BuilderSelection>) => void
  commitSettings: (recipe: SettingsRecipe, label?: string, selection?: SelectionUpdate) => void
  loadDraft: (
    settings: UserPagesSettings,
    status?: Partial<DraftStatus>,
    selection?: BuilderSelection,
  ) => void
  finishSave: (
    submitted: UserPageBuilderState,
    baseSnapshot: string | null,
    hasServerDraft: boolean,
  ) => void
  finishPublish: (
    submitted: UserPageBuilderState,
    persisted: UserPagesSettings,
    status: Partial<DraftStatus>,
  ) => void
  undo: () => void
  redo: () => void
}

const unselectedHome: BuilderSelection = { activePageKey: HOME_PAGE_KEY, selectedBlockId: null }
const legacyPage: UserPageConfig = { mode: 'legacy' }
const emptyBlocks: BlockNode[] = []

export function initialBuilderSelection(settings: UserPagesSettings): BuilderSelection {
  return {
    activePageKey: HOME_PAGE_KEY,
    selectedBlockId: settings.home?.block?.blocks[0]?.id ?? null,
  }
}

export function selectActivePage({
  settings,
  activePageKey,
}: Pick<UserPageBuilderState, 'settings' | 'activePageKey'>) {
  return (
    (activePageKey === HOME_PAGE_KEY ? settings.home : settings.pages?.[activePageKey]) ??
    legacyPage
  )
}

export const selectBlocks = (state: UserPageBuilderState) =>
  selectActivePage(state).block?.blocks ?? emptyBlocks

export function selectSelectedBlock(state: UserPageBuilderState) {
  return state.selectedBlockId ? findBlockById(selectBlocks(state), state.selectedBlockId) : null
}

function reconcileSelection(
  settings: UserPagesSettings,
  selection: BuilderSelection,
): BuilderSelection {
  const { activePageKey, selectedBlockId } = selection
  if (activePageKey !== HOME_PAGE_KEY && !settings.pages?.[activePageKey]) return unselectedHome
  const blocks = selectActivePage({ settings, activePageKey }).block?.blocks
  return {
    activePageKey,
    selectedBlockId:
      selectedBlockId && blocks && findBlockById(blocks, selectedBlockId) ? selectedBlockId : null,
  }
}

export function createUserPageBuilderStore() {
  const history = new PatchHistoryStack<UserPagesSettings>(100)
  const historyFlags = () => ({ canUndo: history.canUndo, canRedo: history.canRedo })

  return createStore<UserPageBuilderState>()((set, get) => {
    function updateSettings(
      update: (settings: UserPagesSettings) => UserPagesSettings,
      selection?: SelectionUpdate,
    ) {
      const state = get()
      const settings = update(state.settings)
      if (settings === state.settings && !selection) return
      set({
        settings,
        ...reconcileSelection(settings, {
          activePageKey: state.activePageKey,
          selectedBlockId: state.selectedBlockId,
          ...(typeof selection === 'function' ? selection() : selection),
        }),
        isDirty: settings !== state.settings || state.isDirty,
        ...historyFlags(),
      })
    }

    return {
      settings: createDemoUserPagesSettings(),
      ...unselectedHome,
      draftRevision: 0,
      isLoading: true,
      isSaving: false,
      isPublishing: false,
      isRollingBack: false,
      isClearingDraft: false,
      isDirty: false,
      rollbackAvailable: false,
      hasServerDraft: false,
      baseSnapshot: null,
      conflictState: null,
      ...historyFlags(),
      setSelection: (selection) =>
        set((state) => reconcileSelection(state.settings, { ...state, ...selection })),
      commitSettings: (recipe, label, selection) =>
        updateSettings((current) => history.commit(current, recipe, label), selection),
      loadDraft(settings, status, selection = initialBuilderSelection(settings)) {
        history.clear()
        set((state) => ({
          settings,
          ...reconcileSelection(settings, selection),
          draftRevision: state.draftRevision + 1,
          isDirty: false,
          ...status,
          ...historyFlags(),
        }))
      },
      finishSave(submitted, baseSnapshot, hasServerDraft) {
        const state = get()
        if (state.draftRevision !== submitted.draftRevision) return
        set({
          baseSnapshot,
          hasServerDraft,
          isDirty: state.settings !== submitted.settings && state.isDirty,
        })
      },
      finishPublish(submitted, persisted, status) {
        const state = get()
        if (state.draftRevision !== submitted.draftRevision) return
        if (state.settings !== submitted.settings) {
          set(status)
          return
        }
        // Pruning can shift block indices, so record actual changes before applying older patches.
        const settings = isSameSettings(submitted.settings, persisted)
          ? submitted.settings
          : history.commit(
              submitted.settings,
              (draft) => {
                Object.assign(draft, persisted)
                for (const key of Object.keys(submitted.settings) as (keyof UserPagesSettings)[]) {
                  if (!(key in persisted)) delete draft[key]
                }
              },
              '应用发布配置',
            )
        set({
          ...status,
          settings,
          ...reconcileSelection(settings, state),
          isDirty: false,
          ...historyFlags(),
        })
      },
      undo: () => updateSettings((current) => history.undo(current)),
      redo: () => updateSettings((current) => history.redo(current)),
    }
  })
}

export type UserPageBuilderStore = ReturnType<typeof createUserPageBuilderStore>
