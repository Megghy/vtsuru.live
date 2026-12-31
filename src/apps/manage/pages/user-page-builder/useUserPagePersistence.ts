import type { Ref } from 'vue'
import { ref } from 'vue'

import {
  commitMyUserPages,
  createMyUserPagesBranch,
  deleteMyUserPagesBranch,
  PageVersionConflict,
  publishMyUserPagesRef,
  resetMyUserPagesRef,
  type UserPageCommitResult,
  type UserPageRefDto,
} from '@/domains/user-page/api'
import type { BlockPageProject } from '@/domains/user-page/block/schema'
import { reportUserPageError } from '@/domains/user-page/runtime/observability'
import type { UserPagesSettings } from '@/domains/user-page/types'
import { getUserErrorMessage } from '@/shared/utils'

import { deepCloneJson, estimateUtf8Bytes, pruneHiddenEmptyBlocks, stableStringify } from './editorHelpers'
import type { UserPagesLocalDraftSnapshot } from './useUserPagesLocalDraftStorage'
import { parseServerValidationIssues, type UserPageValidationIssue } from './validateUserPagesSettings'

export interface UseUserPagePersistenceOptions {
  activeRef: Ref<string>
  activeCommitId: Ref<string | null>
  publishedCommitId: Ref<string | null>
  refs?: Ref<UserPageRefDto[]>
  settings: Ref<UserPagesSettings>
  conflict: Ref<boolean>
  loadedDraft: Ref<UserPagesSettings | null>
  loadedPublished: Ref<UserPagesSettings | null>
  loadedFrom?: Ref<'draft' | 'published' | 'default'>

  isSaving: Ref<boolean>
  isDirty: Ref<boolean>
  lastSavedAt: Ref<number | null>
  lastSavedSnapshot: Ref<string>
  localDraftStorage: Ref<UserPagesLocalDraftSnapshot | null>
  localDraftConflict?: Ref<UserPagesLocalDraftSnapshot | null>
  localDraftBaseSnapshot: Ref<string>

  maxConfigBytes: number
  history: {
    batch: (fn: () => void) => void
    clear: () => void
  }
  validateForPublish: (settingsToValidate: UserPagesSettings) => UserPageValidationIssue[]
  loadState: (recoverLocal: boolean, refName?: string) => Promise<void>
  restoreSnapshot: (snapshot: string) => void

  notify: {
    success: (content: string) => void
    error: (content: string) => void
  }
}

export function useUserPagePersistence(opts: UseUserPagePersistenceOptions) {
  const publishModal = ref(false)
  const publishCheckIssues = ref<UserPageValidationIssue[]>([])
  const publishCheckWarnings = ref<string[]>([])
  const publishCheckBytes = ref<number>(0)
  const publishError = ref<string | null>(null)

  function upsertRefEntry(name: string, commitId: string, updatedAt: number, isProtected = false, message = '') {
    if (!opts.refs) return
    const next = opts.refs.value.filter((item) => item.name !== name)
    const existing = opts.refs.value.find((item) => item.name === name)
    next.push({
      name,
      commitId,
      updatedAt,
      isProtected: existing?.isProtected ?? isProtected,
      message: message || existing?.message || '',
      authorType: existing?.authorType ?? 'human',
      authorLabel: existing?.authorLabel ?? '',
    })
    opts.refs.value = next
  }

  function applyPersistedCommit(requestSnapshot: string, saved: UserPageCommitResult, message?: string) {
    opts.activeRef.value = saved.refName
    opts.activeCommitId.value = saved.commitId
    upsertRefEntry(saved.refName, saved.commitId, saved.createdAt, saved.refName === 'published', message ?? '')
    if (saved.publishedCommitId !== null) {
      opts.publishedCommitId.value = saved.publishedCommitId
      if (saved.publishedCommitId === saved.commitId) {
        upsertRefEntry('published', saved.publishedCommitId, saved.createdAt, true, message ?? '')
      }
    }
    opts.loadedDraft.value = saved.settings
    const persistedSnapshot = JSON.stringify(saved.settings)
    const hasNewerChanges = JSON.stringify(opts.settings.value) !== requestSnapshot
    opts.localDraftBaseSnapshot.value = persistedSnapshot
    const equivalent = !hasNewerChanges && stableStringify(opts.settings.value, 0) === stableStringify(saved.settings, 0)
    if (!hasNewerChanges && !equivalent) opts.settings.value = deepCloneJson(saved.settings)
    opts.lastSavedSnapshot.value = equivalent ? requestSnapshot : persistedSnapshot
    if (opts.localDraftConflict) opts.localDraftConflict.value = null
    opts.localDraftStorage.value = {
      settings: deepCloneJson(opts.settings.value),
      baseSnapshot: persistedSnapshot,
      baseRevision: saved.commitId,
      refName: saved.refName,
      savedAt: Date.now(),
    }
    opts.isDirty.value = hasNewerChanges
    opts.lastSavedAt.value = Date.now()
    return hasNewerChanges
  }

  function scanPublishWarnings(settingsToScan: UserPagesSettings) {
    let embedCount = 0
    let externalLinkCount = 0

    const scanProject = (project: BlockPageProject | undefined) => {
      if (!project) return
      const walk = (blocks: any[]) => {
        blocks.forEach((b: any) => {
          if (!b || typeof b !== 'object') return
          if (b.hidden) return
          const propsObj = b.props && typeof b.props === 'object' && !Array.isArray(b.props) ? b.props : {}

          if (b.type === 'layout' && Array.isArray(propsObj.children)) {
            walk(propsObj.children)
            return
          }

          if (b.type === 'embed' && typeof propsObj.url === 'string' && propsObj.url.length) embedCount++

          if (
            (b.type === 'links' || b.type === 'buttons' || b.type === 'socialLinks') &&
            Array.isArray(propsObj.items)
          ) {
            externalLinkCount += propsObj.items.filter((it: any) => {
              const url = typeof it?.url === 'string' ? (it.url as string) : ''
              return url.startsWith('https://')
            }).length
          }

          if (b.type === 'button' && typeof propsObj.url === 'string' && propsObj.url.startsWith('https://'))
            externalLinkCount++
        })
      }
      walk(project.blocks as any[])
    }

    if (settingsToScan.home?.mode === 'block') scanProject(settingsToScan.home.block)
    Object.values(settingsToScan.pages ?? {}).forEach((cfg) => {
      if (cfg.mode === 'block') scanProject(cfg.block)
    })

    if (embedCount > 0) publishCheckWarnings.value.push(`包含嵌入资源：${embedCount} 个，发布时会进行白名单校验`)
    if (externalLinkCount > 0) publishCheckWarnings.value.push(`包含外链：约 ${externalLinkCount} 个，将在新页面中打开`)
  }

  function openPublishModal() {
    publishError.value = null
    publishCheckIssues.value = []
    publishCheckWarnings.value = []

    const publishSnapshot = deepCloneJson(opts.settings.value)
    const prunedCount = pruneHiddenEmptyBlocks(publishSnapshot)
    if (prunedCount > 0) {
      publishCheckWarnings.value.push('发布成功后将移除 ' + prunedCount + ' 个隐藏的空区块')
    }

    publishCheckIssues.value = opts.validateForPublish(publishSnapshot)
    const json = JSON.stringify(publishSnapshot)
    publishCheckBytes.value = estimateUtf8Bytes(json)
    if (publishCheckBytes.value > opts.maxConfigBytes) {
      publishCheckIssues.value.push({
        message: '页面配置超过 2 MB 上限，请精简内容后再发布',
        severity: 'error',
        scope: 'settings',
        pageKey: null,
        blockId: null,
        fieldPath: null,
      })
    }

    scanPublishWarnings(publishSnapshot)
    publishModal.value = true
    return publishSnapshot
  }

  function handleFailure(error: unknown, silent = false) {
    if (error instanceof PageVersionConflict) opts.conflict.value = true
    if (!silent || opts.conflict.value) opts.notify.error(getUserErrorMessage(error, '操作失败，请稍后重试'))
  }

  async function saveDraftInternal(silent: boolean, message?: string) {
    if (opts.isSaving.value || opts.conflict.value) return false
    opts.isSaving.value = true
    try {
      const savedSettings = deepCloneJson(opts.settings.value)
      const savedSnapshot = JSON.stringify(savedSettings)
      if (estimateUtf8Bytes(savedSnapshot) > opts.maxConfigBytes) {
        throw new Error('草稿超过 2 MB，无法同步。请精简内容后再保存')
      }
      const commitMessage = message ?? (silent ? '自动保存' : '保存修改')
      const saved = await commitMyUserPages({
        refName: opts.activeRef.value,
        expectedCommitId: opts.activeCommitId.value,
        settings: savedSettings,
        message: commitMessage,
        publish: false,
      })
      applyPersistedCommit(savedSnapshot, saved, commitMessage)
      if (opts.loadedFrom) opts.loadedFrom.value = 'draft'
      return true
    } catch (e) {
      reportUserPageError(e, 'save-draft')
      handleFailure(e, silent)
      return false
    } finally {
      opts.isSaving.value = false
    }
  }

  async function confirmPublish() {
    if (opts.isSaving.value || opts.conflict.value) return
    opts.isSaving.value = true
    try {
      const request = JSON.stringify(opts.settings.value)
      const snapshot = openPublishModal()
      if (publishCheckIssues.value.length) {
        publishError.value = '请先解决发布检查中的问题'
        return
      }
      const publishMessage = `从 ${opts.activeRef.value} 发布`
      const saved = await commitMyUserPages({
        refName: opts.activeRef.value,
        expectedCommitId: opts.activeCommitId.value,
        settings: snapshot,
        message: publishMessage,
        publish: true,
      })
      opts.loadedPublished.value = saved.settings
      const hasNewerChanges = applyPersistedCommit(request, saved, publishMessage)
      if (opts.loadedFrom) opts.loadedFrom.value = 'published'
      publishModal.value = false
      opts.notify.success(hasNewerChanges ? '已发布请求时的版本，当前仍有新的修改' : '已发布')
    } catch (e) {
      reportUserPageError(e, 'publish')
      const messageText = getUserErrorMessage(e, '发布失败，请稍后重试')
      const parsedIssues = parseServerValidationIssues(messageText, opts.settings.value)
      if (parsedIssues.length) publishCheckIssues.value = parsedIssues
      publishError.value = messageText
      handleFailure(e, true)
    } finally {
      opts.isSaving.value = false
    }
  }

  async function switchBranch(refName: string) {
    if (opts.isSaving.value) return false
    opts.isSaving.value = true
    try {
      await opts.loadState(false, refName)
      opts.conflict.value = false
      opts.history.clear()
      return true
    } catch (e) {
      reportUserPageError(e, 'save-draft')
      handleFailure(e)
      return false
    } finally {
      opts.isSaving.value = false
    }
  }

  async function createBranch(name: string, options?: { sourceRef?: string; commitId?: string; switchTo?: boolean }) {
    if (opts.isSaving.value) return false
    opts.isSaving.value = true
    try {
      const trimmed = name.trim()
      const created = await createMyUserPagesBranch({
        name: trimmed,
        sourceRef: options?.commitId ? undefined : (options?.sourceRef ?? opts.activeRef.value),
        commitId: options?.commitId,
      })
      upsertRefEntry(created.name, created.commitId, created.updatedAt, created.isProtected, created.message)
      if (options?.switchTo !== false) {
        await opts.loadState(false, trimmed)
        opts.conflict.value = false
        opts.history.clear()
      }
      opts.notify.success(`已创建分支 ${trimmed}`)
      return true
    } catch (e) {
      reportUserPageError(e, 'save-draft')
      handleFailure(e)
      return false
    } finally {
      opts.isSaving.value = false
    }
  }

  async function deleteBranch(name: string) {
    if (opts.isSaving.value) return false
    opts.isSaving.value = true
    try {
      await deleteMyUserPagesBranch(name)
      if (opts.refs) {
        opts.refs.value = opts.refs.value.filter((item) => item.name !== name)
      }
      if (opts.activeRef.value === name) {
        await opts.loadState(false, 'draft')
        opts.conflict.value = false
        opts.history.clear()
      }
      opts.notify.success(`已删除分支 ${name}`)
      return true
    } catch (e) {
      reportUserPageError(e, 'clear-draft')
      handleFailure(e)
      return false
    } finally {
      opts.isSaving.value = false
    }
  }

  async function resetActiveBranch(options?: { targetRef?: string; targetCommitId?: string }) {
    if (opts.isSaving.value || opts.conflict.value) return false
    opts.isSaving.value = true
    try {
      await resetMyUserPagesRef({
        refName: opts.activeRef.value,
        expectedCommitId: opts.activeCommitId.value,
        targetRef: options?.targetRef,
        targetCommitId: options?.targetCommitId,
      })
      await opts.loadState(false, opts.activeRef.value)
      opts.conflict.value = false
      opts.history.clear()
      opts.notify.success(options?.targetCommitId ? '已将当前分支恢复到所选版本' : '已重置当前分支')
      return true
    } catch (e) {
      reportUserPageError(e, 'restore-history')
      handleFailure(e)
      return false
    } finally {
      opts.isSaving.value = false
    }
  }

  async function publishCommitOrRef(options: { sourceRef?: string; commitId?: string; message?: string }) {
    if (opts.isSaving.value || opts.conflict.value) return false
    opts.isSaving.value = true
    try {
      const published = await publishMyUserPagesRef({
        ...options,
        expectedPublishedCommitId: opts.publishedCommitId.value,
      })
      opts.publishedCommitId.value = published.publishedCommitId ?? published.commitId
      opts.loadedPublished.value = published.settings
      upsertRefEntry(
        'published',
        opts.publishedCommitId.value,
        published.createdAt,
        true,
        options.message ?? '',
      )
      opts.notify.success('已发布所选版本')
      return true
    } catch (e) {
      reportUserPageError(e, 'publish')
      handleFailure(e)
      return false
    } finally {
      opts.isSaving.value = false
    }
  }

  function discardLocalChanges(snapshot: string) {
    try {
      opts.history.batch(() => opts.restoreSnapshot(snapshot))
      opts.history.clear()
      opts.notify.success('已放弃本地修改')
    } catch (e) {
      reportUserPageError(e, 'discard-local-changes')
      opts.notify.error(getUserErrorMessage(e, '放弃本地修改失败'))
    }
  }

  return {
    publishModal,
    publishCheckIssues,
    publishCheckWarnings,
    publishCheckBytes,
    publishError,
    openPublishModal,
    saveDraft: () => saveDraftInternal(false),
    saveDraftInternal,
    confirmPublish,
    switchBranch,
    createBranch,
    deleteBranch,
    resetActiveBranch,
    publishCommitOrRef,
    discardLocalChanges,
  }
}
