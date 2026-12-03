import { act, renderHook } from '@testing-library/react'
import type { ResponseSceneProjectDetail } from '@vtsuru/api/generated'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createDemoSceneDocument } from './layerFactories'
import * as api from './obsSceneApi'
import { createSceneProjectActions } from './obsSceneProjectActions'
import { createObsSceneStore, selectCurrentProject } from './obsSceneStore'
import { useObsSceneEditor } from './useObsSceneEditor'

vi.mock('../../auth/useAccount', () => ({
  useAccount: () => ({ account: { id: 1 }, isDemoMode: false }),
}))
vi.mock('@vtsuru/ui', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('./obsSceneApi', () => ({
  getObsSceneProject: vi.fn(),
  listObsSceneProjects: vi.fn(),
  publishObsSceneProject: vi.fn(),
  saveObsSceneDraft: vi.fn(),
}))

function detail(
  id: number,
  draftJson = JSON.stringify(createDemoSceneDocument()),
): ResponseSceneProjectDetail {
  return {
    id,
    name: `项目 ${id}`,
    ownerUserId: 1,
    shareKey: `key-${id}`,
    publishedVersion: 0,
    hasPublished: false,
    createTime: 0,
    updateTime: 0,
    draftJson,
  }
}

async function openEditor() {
  const store = createObsSceneStore(false)
  const editor = createSceneProjectActions(store, false)
  await editor.loadProjects(new AbortController().signal)
  const editWidth = (width: number) => {
    store.getState().commitDoc((doc) => {
      doc.canvas.width = width
    })
    return JSON.stringify(store.getState().doc)
  }
  return { editor, store, editWidth }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(api.listObsSceneProjects).mockResolvedValue([detail(1), detail(2)])
  vi.mocked(api.getObsSceneProject).mockImplementation(async (id) => detail(id))
  vi.mocked(api.saveObsSceneDraft).mockImplementation(async (id, payload) => ({
    ...detail(id, payload.draftJson),
    name: payload.name ?? `项目 ${id}`,
  }))
  vi.mocked(api.publishObsSceneProject).mockImplementation(async (id, payload) => ({
    ...detail(id, payload?.draftJson ?? undefined),
    publishedJson: payload?.draftJson,
  }))
})

describe('OBS scene project writes', () => {
  it('keeps a queued manual save on its clicked project and document while another project publishes', async () => {
    const { editor, store, editWidth } = await openEditor()
    const first = Promise.withResolvers<ResponseSceneProjectDetail>()
    const second = Promise.withResolvers<ResponseSceneProjectDetail>()
    vi.mocked(api.publishObsSceneProject)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const firstJson = editWidth(1200)
    const publishingFirst = editor.publishProject()
    await Promise.resolve()
    const savedJson = editWidth(1300)
    const saving = editor.saveDraft()
    editWidth(1400)

    await editor.selectProject('2')
    expect(store.getState().isPublishing).toBe(false)
    const secondJson = editWidth(1500)
    const publishingSecond = editor.publishProject()
    await Promise.resolve()
    expect(api.publishObsSceneProject).toHaveBeenLastCalledWith(2, {
      name: '项目 2',
      draftJson: secondJson,
    })
    editWidth(1600)
    const secondDoc = store.getState().doc

    first.resolve(detail(1, firstJson))
    await Promise.all([publishingFirst, saving])
    expect(api.saveObsSceneDraft).toHaveBeenCalledExactlyOnceWith(1, {
      name: '项目 1',
      draftJson: savedJson,
    })
    expect(store.getState()).toMatchObject({
      currentProjectId: '2',
      isPublishing: true,
      isSaving: false,
      isDirty: true,
    })
    expect(store.getState().doc).toBe(secondDoc)

    second.resolve(detail(2, secondJson))
    await publishingSecond
    expect(store.getState()).toMatchObject({ isPublishing: false, isDirty: true })
    expect(store.getState().doc).toBe(secondDoc)
  })

  it('serializes rename with a manual publish of its clicked document', async () => {
    const { editor, store, editWidth } = await openEditor()
    const first = Promise.withResolvers<ResponseSceneProjectDetail>()
    vi.mocked(api.saveObsSceneDraft).mockReturnValueOnce(first.promise)
    const savedJson = editWidth(1200)
    const saving = editor.saveDraft()
    await Promise.resolve()
    const renaming = editor.renameProject('1', '新名称')
    const publishedJson = editWidth(1300)
    const manual = editor.publishProject()
    editWidth(1400)
    expect(api.saveObsSceneDraft).toHaveBeenCalledTimes(1)

    first.resolve(detail(1, savedJson))
    await Promise.all([saving, renaming, manual])
    expect(api.saveObsSceneDraft).toHaveBeenNthCalledWith(2, 1, {
      name: '新名称',
      draftJson: savedJson,
    })
    expect(api.publishObsSceneProject).toHaveBeenCalledExactlyOnceWith(1, {
      name: '新名称',
      draftJson: publishedJson,
    })
    expect(selectCurrentProject(store.getState())?.publishedJson).toBe(publishedJson)
    expect(store.getState()).toMatchObject({ doc: { canvas: { width: 1400 } }, isDirty: true })
  })

  it('cancels an auto-publish already queued by the editor when live sync is switched off', async () => {
    vi.useFakeTimers()
    try {
      const { result, unmount } = renderHook(() => useObsSceneEditor())
      await act(async () => {})
      const first = Promise.withResolvers<ResponseSceneProjectDetail>()
      vi.mocked(api.saveObsSceneDraft).mockReturnValueOnce(first.promise)
      const saving = result.current.saveDraft()
      await act(async () => {
        result.current.setAutoLivePublish(true)
        result.current.commitDoc((doc) => {
          doc.canvas.width = 1500
        })
        await vi.advanceTimersByTimeAsync(1500)
      })
      expect(api.saveObsSceneDraft).toHaveBeenCalledTimes(1)
      expect(api.publishObsSceneProject).not.toHaveBeenCalled()
      await act(async () => {
        result.current.setAutoLivePublish(false)
        // Turning sync back on schedules a new debounce and cannot revive the old request.
        result.current.setAutoLivePublish(true)
        first.resolve(detail(1))
        await saving
      })
      expect(result.current.isDirty).toBe(true)
      expect(api.publishObsSceneProject).not.toHaveBeenCalled()
      await act(async () => {
        result.current.commitDoc((doc) => {
          doc.canvas.width = 1600
        })
        await vi.advanceTimersByTimeAsync(1500)
      })
      expect(api.publishObsSceneProject).toHaveBeenCalledTimes(1)
      unmount()
    } finally {
      vi.useRealTimers()
    }
  })
})
