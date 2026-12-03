import { describe, expect, it } from 'vitest'

import { createUserPageBuilderStore } from './userPageBuilderStore'

describe('user page builder draft writes', () => {
  it('keeps edits made after submitting an earlier draft', () => {
    const store = createUserPageBuilderStore()
    const { commitSettings, finishSave } = store.getState()
    commitSettings((draft) => {
      draft.customCss = '.saved {}'
    })
    const submitted = store.getState()
    commitSettings((draft) => {
      draft.customCss = '.pending {}'
    })

    finishSave(submitted, 'saved-snapshot', true)

    expect(store.getState()).toMatchObject({
      baseSnapshot: 'saved-snapshot',
      hasServerDraft: true,
      isDirty: true,
      settings: { customCss: '.pending {}' },
    })
    store.getState().undo()
    expect(store.getState().settings.customCss).toBe('.saved {}')
  })
})
