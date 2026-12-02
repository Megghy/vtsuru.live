import { describe, expect, it } from 'vitest'

import { PatchHistoryStack } from './history'

interface CanvasDoc {
  nodes: Array<{ id: string; x: number; y: number }>
}

describe('PatchHistoryStack', () => {
  it('replays 50 steps of undo and redo accurately without mutating prior snapshots', () => {
    const history = new PatchHistoryStack<CanvasDoc>(100)
    const initial: CanvasDoc = { nodes: [{ id: 'a', x: 0, y: 0 }] }
    let current = initial

    for (let i = 1; i <= 50; i += 1) {
      current = history.commit(current, (draft) => {
        const first = draft.nodes[0]
        if (first) {
          first.x = i * 10
          first.y = i * 5
        }
      })
    }

    expect(initial.nodes[0]).toEqual({ id: 'a', x: 0, y: 0 })
    expect(current.nodes[0]).toEqual({ id: 'a', x: 500, y: 250 })

    for (let i = 0; i < 50; i += 1) {
      current = history.undo(current)
    }
    expect(current).toEqual(initial)
    expect(history.canUndo).toBe(false)
    expect(history.canRedo).toBe(true)

    for (let i = 0; i < 50; i += 1) {
      current = history.redo(current)
    }
    expect(current.nodes[0]).toEqual({ id: 'a', x: 500, y: 250 })
    expect(history.canRedo).toBe(false)
  })
})
