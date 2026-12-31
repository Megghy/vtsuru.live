// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { createDefaultCustomPageProps } from '@/domains/user-page/block/customHtmlContract'
import type { UserPagesSettings } from '@/domains/user-page/types'

import { useUserPagePersistence } from '../useUserPagePersistence'
import type { UserPageValidationIssue } from '../validateUserPagesSettings'

const { commitMyUserPages, createMyUserPagesBranch, deleteMyUserPagesBranch, publishMyUserPagesRef, resetMyUserPagesRef } =
  vi.hoisted(() => ({
    commitMyUserPages: vi.fn(),
    createMyUserPagesBranch: vi.fn(),
    deleteMyUserPagesBranch: vi.fn(),
    publishMyUserPagesRef: vi.fn(),
    resetMyUserPagesRef: vi.fn(),
  }))

vi.mock('@/domains/user-page/api', () => ({
  PageVersionConflict: class extends Error {},
  commitMyUserPages,
  createMyUserPagesBranch,
  deleteMyUserPagesBranch,
  publishMyUserPagesRef,
  resetMyUserPagesRef,
}))

function createPersistence(validationIssues: UserPageValidationIssue[] = []) {
  const settings = ref<UserPagesSettings>({
    version: 2,
    home: { mode: 'legacy' },
    pages: {},
  })
  const localDraftStorage = ref<any>(null)
  const localDraftConflict = ref<any>(null)
  const persistence = useUserPagePersistence({
    activeRef: ref('draft'),
    activeCommitId: ref<string | null>('first'),
    publishedCommitId: ref<string | null>(null),
    conflict: ref(false),
    loadedDraft: ref(null),
    settings,
    loadedPublished: ref(null),
    loadedFrom: ref('default'),
    isSaving: ref(false),
    isDirty: ref(true),
    lastSavedAt: ref(null),
    lastSavedSnapshot: ref(''),
    localDraftStorage,
    localDraftConflict,
    localDraftBaseSnapshot: ref(''),
    maxConfigBytes: 2 * 1024 * 1024,
    history: { batch: (fn) => fn(), clear: vi.fn() },
    validateForPublish: vi.fn().mockReturnValue(validationIssues),
    loadState: vi.fn(),
    restoreSnapshot: vi.fn(),
    notify: { success: vi.fn(), error: vi.fn() },
  })
  return { ...persistence, settings, localDraftStorage, localDraftConflict }
}

describe('user page publishing', () => {
  beforeEach(() => {
    commitMyUserPages.mockReset()
    commitMyUserPages.mockImplementation(async (opts) => ({
      refName: opts.refName,
      commitId: opts.publish ? 'published-commit' : 'saved-commit',
      parentCommitId: opts.expectedCommitId,
      publishedCommitId: opts.publish ? 'published-commit' : null,
      settings: structuredClone(opts.settings),
      files: {},
      createdAt: Date.now(),
    }))
  })

  it('keeps the publish dialog open with a retryable error', async () => {
    commitMyUserPages.mockRejectedValueOnce(new Error('发布请求失败'))
    const persistence = createPersistence()
    persistence.openPublishModal()

    await persistence.confirmPublish()

    expect(persistence.publishModal.value).toBe(true)
    expect(persistence.publishError.value).toBe('发布请求失败')
  })

  it('never prunes the working copy on rejection and forwards the saved commitId', async () => {
    const state = createPersistence()
    state.settings.value.home = {
      mode: 'block',
      block: { version: 1, blocks: [{ id: 'hidden', type: 'buttons', hidden: true, props: { items: [] } }] },
    }
    await state.saveDraft()
    commitMyUserPages.mockRejectedValueOnce(new Error('拒绝发布'))
    await state.confirmPublish()
    expect(commitMyUserPages.mock.calls[1][0].expectedCommitId).toBe('saved-commit')
    expect(commitMyUserPages.mock.calls[1][0].publish).toBe(true)
    expect(commitMyUserPages.mock.calls[1][0].settings.home.block.blocks).toHaveLength(0)
    expect(state.settings.value.home.block.blocks).toHaveLength(1)
  })

  it('closes the publish dialog only after success', async () => {
    const persistence = createPersistence()
    persistence.openPublishModal()

    await persistence.confirmPublish()

    expect(persistence.publishModal.value).toBe(false)
    expect(persistence.publishError.value).toBeNull()
  })

  it('does not publish while structured validation issues remain', async () => {
    const persistence = createPersistence([
      {
        message: '链接必须使用 HTTPS',
        severity: 'error',
        scope: 'block',
        pageKey: 'home',
        blockId: 'links',
        fieldPath: 'items[0].url',
      },
    ])
    persistence.openPublishModal()

    await persistence.confirmPublish()

    expect(commitMyUserPages).not.toHaveBeenCalled()
    expect(persistence.publishModal.value).toBe(true)
    expect(persistence.publishCheckIssues.value).toHaveLength(1)
  })

  it('sends custom code, assets and immersive mode in draft and publish commits', async () => {
    const persistence = createPersistence()
    const custom = createDefaultCustomPageProps()
    custom.source = '<script setup>await vtsuru.getContext()</script>'
    custom.assets = [{ key: 'cover', file: { id: 1, path: '/file/1' } as any }]
    custom.immersive = true
    persistence.settings.value.home = { mode: 'custom', custom }

    await persistence.saveDraft()
    persistence.openPublishModal()
    await persistence.confirmPublish()

    expect(commitMyUserPages.mock.calls[0][0].settings.home.custom).toEqual(custom)
    expect(commitMyUserPages.mock.calls[0][0].publish).toBe(false)
    expect(commitMyUserPages.mock.calls[1][0].settings.home.custom).toEqual(custom)
    expect(commitMyUserPages.mock.calls[1][0].publish).toBe(true)
  })

  it('populates publishCheckIssues when server rejects with structured validation lines', async () => {
    commitMyUserPages.mockRejectedValueOnce(new Error('pages.works: theme borderStrength 无效'))
    const persistence = createPersistence()
    persistence.settings.value.pages = { works: { mode: 'legacy', title: '作品' } }
    persistence.openPublishModal()

    await persistence.confirmPublish()

    expect(persistence.publishModal.value).toBe(true)
    expect(persistence.publishError.value).toBe('pages.works: theme borderStrength 无效')
    expect(persistence.publishCheckIssues.value).toEqual([
      expect.objectContaining({
        scope: 'page',
        pageKey: 'works',
        fieldPath: 'theme',
      }),
    ])
  })

  it('records baseRevision and clears stale localDraftConflict after committing or publishing', async () => {
    const persistence = createPersistence()
    persistence.localDraftConflict.value = {
      settings: { version: 2, home: { mode: 'legacy', title: '旧本地' }, pages: {} },
      baseSnapshot: null,
    }

    await persistence.saveDraft()

    expect(persistence.localDraftConflict.value).toBeNull()
    expect(persistence.localDraftStorage.value?.baseRevision).toBe('saved-commit')

    persistence.localDraftConflict.value = {
      settings: { version: 2, home: { mode: 'legacy', title: '旧本地' }, pages: {} },
      baseSnapshot: null,
    }
    persistence.openPublishModal()
    await persistence.confirmPublish()

    expect(persistence.localDraftConflict.value).toBeNull()
    expect(persistence.localDraftStorage.value?.baseRevision).toBe('published-commit')
  })
})
