import { apply, create, type Patches } from 'mutative'

export interface PatchHistoryEntry {
  patches: Patches
  inversePatches: Patches
  label?: string
}

export class PatchHistoryStack<T extends object> {
  private readonly limit: number
  private undoStack: PatchHistoryEntry[] = []
  private redoStack: PatchHistoryEntry[] = []

  constructor(limit = 100) {
    this.limit = limit
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0
  }

  commit(state: T, recipe: (draft: T) => void, label?: string): T {
    const [nextState, patches, inversePatches] = create(state, recipe, {
      enablePatches: true,
    })

    if (patches.length === 0) {
      return state
    }

    this.undoStack.push({ patches, inversePatches, label })
    if (this.undoStack.length > this.limit) {
      this.undoStack.shift()
    }
    this.redoStack = []
    return nextState
  }

  undo(state: T): T {
    const entry = this.undoStack.pop()
    if (!entry) return state
    this.redoStack.push(entry)
    return apply(state, entry.inversePatches)
  }

  redo(state: T): T {
    const entry = this.redoStack.pop()
    if (!entry) return state
    this.undoStack.push(entry)
    return apply(state, entry.patches)
  }

  clear(): void {
    this.undoStack = []
    this.redoStack = []
  }
}
