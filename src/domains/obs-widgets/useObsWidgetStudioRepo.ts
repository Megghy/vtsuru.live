import { ref } from 'vue'
import { toast } from 'vue-sonner'

import type { ObsWidgetModuleId } from '@/apps/obs/core/obsWidgetConfig'
import {
  commitStudioRepo,
  ContentRepoVersionConflict,
  createStudioBranch,
  deleteStudioBranch,
  fetchStudioRepoState,
  issueStudioPreviewToken,
  publishStudioRef,
  resetStudioRef,
  upsertStudioRef,
  type ContentRepoRefDto,
} from '@/domains/content-studio/api'
import type { CustomHtmlAsset } from '@/domains/user-page/block/customHtmlContract'
import { getUserErrorMessage } from '@/shared/utils'

import {
  parseObsWidgetsRoot,
  type ObsWidgetEntry,
  type ObsWidgetRenderMode,
  type ObsWidgetsRoot,
} from './api'

export function useObsWidgetStudioRepo<TConfig = unknown>(moduleId: () => ObsWidgetModuleId) {
  const activeRef = ref('draft')
  const activeCommitId = ref<string | null>(null)
  const publishedCommitId = ref<string | null>(null)
  const refs = ref<ContentRepoRefDto[]>([])
  const root = ref<ObsWidgetsRoot>({ version: 1, widgets: {} })
  const hasLoaded = ref(false)
  const loading = ref(false)
  const saving = ref(false)
  const versionConflict = ref(false)
  let loadSeq = 0

  function currentEntry(): ObsWidgetEntry<TConfig> {
    return (root.value.widgets[moduleId()] ?? {}) as ObsWidgetEntry<TConfig>
  }

  async function load(refName?: string) {
    const seq = ++loadSeq
    loading.value = true
    try {
      const state = await fetchStudioRepoState('obs_widgets', 'default', refName ?? activeRef.value)
      if (seq !== loadSeq) return null
      const parsed = parseObsWidgetsRoot(state.activeJson ?? state.publishedJson)
      activeRef.value = state.activeRef || 'draft'
      activeCommitId.value = state.activeCommitId
      publishedCommitId.value = state.publishedCommitId
      refs.value = state.refs
      versionConflict.value = false
      root.value = parsed
      hasLoaded.value = true
      return currentEntry()
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  async function saveModule(
    patch: {
      config?: TConfig
      customCss?: string
      mode?: ObsWidgetRenderMode
      template?: string
      assets?: CustomHtmlAsset[]
    },
    options?: { publish?: boolean; message?: string; silent?: boolean },
  ) {
    if (saving.value || versionConflict.value) return false
    if (loading.value || !hasLoaded.value) {
      if (!options?.silent) toast.error('配置正在加载或加载失败，请刷新后重试')
      return false
    }
    saving.value = true
    const targetRef = activeRef.value
    try {
      const mod = moduleId()
      const nextRoot: ObsWidgetsRoot = {
        version: 1,
        widgets: {
          ...root.value.widgets,
          [mod]: {
            ...root.value.widgets[mod],
            ...patch,
          },
        },
      }
      const message =
        options?.message ?? (options?.publish ? `发布 ${mod} 外观` : `更新 ${mod} 外观`)
      const saved = await commitStudioRepo('obs_widgets', 'default', {
        refName: targetRef,
        expectedCommitId: activeCommitId.value,
        json: JSON.stringify(nextRoot),
        message,
        publish: options?.publish ?? true,
      })
      if (activeRef.value === targetRef) {
        activeRef.value = saved.refName
        activeCommitId.value = saved.commitId
        root.value = parseObsWidgetsRoot(saved.json)
      }
      if (saved.publishedCommitId !== null) publishedCommitId.value = saved.publishedCommitId
      refs.value = upsertStudioRef(refs.value, {
        name: saved.refName,
        commitId: saved.commitId,
        updatedAt: saved.createdAt,
        message,
      })
      if (options?.publish ?? true) {
        refs.value = upsertStudioRef(refs.value, {
          name: 'published',
          commitId: saved.publishedCommitId ?? saved.commitId,
          updatedAt: saved.createdAt,
          message,
        })
      }
      return true
    } catch (err) {
      if (err instanceof ContentRepoVersionConflict) versionConflict.value = true
      if (!options?.silent || err instanceof ContentRepoVersionConflict) {
        toast.error(getUserErrorMessage(err, '保存配置失败'))
      }
      return false
    } finally {
      saving.value = false
    }
  }

  async function switchBranch(refName: string) {
    try {
      const entry = await load(refName)
      toast.success(`已切换至分支 ${refName}`)
      return entry
    } catch (err) {
      toast.error(getUserErrorMessage(err, '切换分支失败'))
      return null
    }
  }

  async function createBranch(name: string, options?: { commitId?: string }) {
    const trimmed = name.trim()
    if (!trimmed) return null
    try {
      const created = await createStudioBranch('obs_widgets', 'default', {
        name: trimmed,
        sourceRef: options?.commitId ? undefined : activeRef.value,
        commitId: options?.commitId,
      })
      refs.value = upsertStudioRef(refs.value, created)
      const entry = await load(trimmed)
      toast.success(`已创建分支 ${trimmed}`)
      return entry
    } catch (err) {
      toast.error(getUserErrorMessage(err, '创建分支失败'))
      return null
    }
  }

  async function deleteBranch(name: string) {
    try {
      await deleteStudioBranch('obs_widgets', 'default', name)
      refs.value = refs.value.filter((item) => item.name !== name)
      const entry = activeRef.value === name ? await load('draft') : null
      toast.success(`已删除分支 ${name}`)
      return entry
    } catch (err) {
      toast.error(getUserErrorMessage(err, '删除分支失败'))
      return null
    }
  }

  async function restoreCommit(commitId: string) {
    try {
      await resetStudioRef('obs_widgets', 'default', {
        refName: activeRef.value,
        expectedCommitId: activeCommitId.value,
        targetCommitId: commitId,
      })
      const entry = await load(activeRef.value)
      toast.success('已恢复到所选版本')
      return entry
    } catch (err) {
      if (err instanceof ContentRepoVersionConflict) versionConflict.value = true
      toast.error(getUserErrorMessage(err, '恢复版本失败'))
      return null
    }
  }

  async function publishCommit(commitId: string) {
    try {
      const published = await publishStudioRef('obs_widgets', 'default', {
        commitId,
        expectedPublishedCommitId: publishedCommitId.value,
        message: '发布历史版本',
      })
      publishedCommitId.value = published.publishedCommitId ?? published.commitId
      refs.value = upsertStudioRef(refs.value, {
        name: 'published',
        commitId: publishedCommitId.value,
        updatedAt: published.createdAt,
        message: '发布历史版本',
      })
      toast.success('已发布所选版本，OBS 将自动更新')
      return true
    } catch (err) {
      if (err instanceof ContentRepoVersionConflict) versionConflict.value = true
      toast.error(getUserErrorMessage(err, '发布版本失败'))
      return false
    }
  }

  async function openPreview(target?: { refName?: string; commitId?: string }) {
    try {
      const targetRef = target?.commitId ? undefined : (target?.refName ?? activeRef.value)
      const { previewPath } = await issueStudioPreviewToken('obs_widgets', 'default', {
        refName: targetRef,
        commitId: target?.commitId,
        ttlSeconds: 900,
        widgetModule: moduleId(),
      })
      const url = new URL(previewPath, window.location.origin)
      window.open(url.toString(), '_blank', 'noopener,noreferrer')
    } catch (err) {
      toast.error(getUserErrorMessage(err, '生成预览链接失败'))
    }
  }

  return {
    activeRef,
    activeCommitId,
    publishedCommitId,
    refs,
    root,
    hasLoaded,
    loading,
    saving,
    versionConflict,
    currentEntry,
    load,
    saveModule,
    switchBranch,
    createBranch,
    deleteBranch,
    restoreCommit,
    publishCommit,
    openPreview,
  }
}
