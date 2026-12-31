import type { ComputedRef, Ref } from 'vue'
import { nextTick, ref } from 'vue'

import { issueMyUserPagesPreviewToken } from '@/domains/user-page/api'
import type { BlockNode, BlockPageProject } from '@/domains/user-page/block/schema'
import { validateBlockPageProject } from '@/domains/user-page/block/schema'
import { migrateUserPagesSettings } from '@/domains/user-page/normalize'
import type { UserPageConfig, UserPagesSettings } from '@/domains/user-page/types'

import { deepCloneJson, estimateUtf8Bytes } from './editorHelpers'
import { validateUserPagesSettings, type UserPageValidationIssue } from './validateUserPagesSettings'

export interface ValidationFocusRequest {
  requestId: number
  pageKey: string
  blockId: string | null
  ancestorLayoutIds: string[]
  fieldPath: string | null
  scope: 'block' | 'page' | 'settings'
}

interface UseUserPageEditorIOOptions {
  activeRef: Ref<string>
  settings: Ref<UserPagesSettings>
  currentKey: Ref<string>
  currentPage: Ref<UserPageConfig>
  currentProject: ComputedRef<BlockPageProject | null>
  isDirty: Ref<boolean>
  saveDraftSilently: () => Promise<boolean>
  accountName: ComputedRef<string>
  selectedBlockIds: Ref<string[]>
  hoveredBlockId: Ref<string | null>
  maxConfigBytes: number
  batchHistory: (fn: () => void) => void
  clearSelection: () => void
  notifySuccess: (content: string) => void
  notifyError: (content: string) => void
}

function findBlockAncestors(blocks: BlockNode[], blockId: string, ancestors: string[] = []): string[] | null {
  for (const block of blocks) {
    if (block.id === blockId) return ancestors
    if (block.type !== 'layout') continue
    const props = block.props as { children?: BlockNode[] } | undefined
    if (!Array.isArray(props?.children)) continue
    const result = findBlockAncestors(props.children, blockId, [...ancestors, block.id])
    if (result) return result
  }
  return null
}

function parseImportedProject(raw: string) {
  if (raw.trim().length === 0) throw new Error('导入内容为空')
  let parsed: any
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    throw new Error(`JSON 解析失败: ${(error as Error).message || String(error)}`, { cause: error })
  }

  const candidate =
    parsed && typeof parsed === 'object'
      ? parsed.type === 'vtsuru-block-page' && parsed.version === 1
        ? parsed.project
        : parsed
      : null
  if (!candidate) throw new Error('导入内容不是有效的 block page JSON')
  const validation = validateBlockPageProject(candidate)
  if (validation.ok === false) throw new Error(validation.issues.map((issue) => issue.message).join('；'))
  return validation.project
}

function assignProject(settings: UserPagesSettings, key: string, project: BlockPageProject) {
  if (key === 'home') {
    settings.home ??= { mode: 'block', block: project }
    settings.home.mode = 'block'
    settings.home.block = project
    return
  }
  settings.pages ??= {}
  settings.pages[key] ??= { mode: 'block', block: project }
  settings.pages[key].mode = 'block'
  settings.pages[key].block = project
}

export function useUserPageEditorIO(options: UseUserPageEditorIOOptions) {
  const validationFocusRequest = ref<ValidationFocusRequest | null>(null)
  let validationFocusRequestId = 0

  async function openPreview(target?: { refName?: string; commitId?: string }) {
    if (!options.accountName.value) return
    const previewWindow = window.open('about:blank', '_blank')
    if (previewWindow) previewWindow.opener = null
    try {
      const targetRef = target?.commitId ? undefined : (target?.refName ?? options.activeRef.value)
      const isActiveBranchPreview = !target?.commitId && targetRef === options.activeRef.value
      if (isActiveBranchPreview && options.isDirty.value) {
        const saved = await options.saveDraftSilently()
        if (!saved) {
          previewWindow?.close()
          options.notifyError('保存当前分支失败，无法打开预览')
          return
        }
      }
      const { token, previewPath } = await issueMyUserPagesPreviewToken({
        refName: targetRef,
        commitId: target?.commitId,
        ttlSeconds: 900,
      })
      const base = previewPath || `/@${encodeURIComponent(options.accountName.value)}`
      const url = new URL(base, window.location.origin)
      if (isActiveBranchPreview) {
        const pageKey =
          options.currentKey.value === 'home' || options.settings.value.pages?.[options.currentKey.value]
            ? options.currentKey.value
            : 'home'
        if (pageKey !== 'home') {
          url.pathname = `${url.pathname.replace(/\/+$/, '')}/${pageKey}`
        }
      }
      if (!url.searchParams.has('previewToken')) url.searchParams.set('previewToken', token)
      if (previewWindow && !previewWindow.closed) previewWindow.location.replace(url.toString())
      else window.open(url, '_blank', 'noopener,noreferrer')
    } catch (error) {
      previewWindow?.close()
      options.notifyError(error instanceof Error ? error.message : '打开预览失败')
    }
  }

  function focusValidationIssue(issue: UserPageValidationIssue) {
    const pageKey = issue.pageKey ?? 'home'
    const page = pageKey === 'home' ? options.settings.value.home : options.settings.value.pages?.[pageKey]
    if (issue.scope !== 'settings' && !page) return false
    let ancestorLayoutIds: string[] = []
    if (issue.scope === 'block') {
      if (!issue.blockId || page?.mode !== 'block' || !page.block) return false
      const ancestors = findBlockAncestors(page.block.blocks, issue.blockId)
      if (!ancestors) return false
      ancestorLayoutIds = ancestors
    }
    const requestId = ++validationFocusRequestId
    if (issue.scope !== 'settings') options.currentKey.value = pageKey
    validationFocusRequest.value = {
      requestId,
      pageKey,
      blockId: issue.blockId,
      ancestorLayoutIds,
      fieldPath: issue.fieldPath,
      scope: issue.scope,
    }
    void nextTick(() => {
      if (requestId !== validationFocusRequestId) return
      if (issue.blockId) {
        options.selectedBlockIds.value = [issue.blockId]
        options.hoveredBlockId.value = issue.blockId
      }
    })
    return true
  }

  function exportCurrentBlockPageJson() {
    if (options.currentPage.value.mode !== 'block') throw new Error('当前页面不是区块模式')
    if (!options.currentProject.value) throw new Error('当前页面缺少区块配置')
    return JSON.stringify(
      {
        type: 'vtsuru-block-page' as const,
        version: 1 as const,
        exportedAt: new Date().toISOString(),
        pageKey: options.currentKey.value,
        project: deepCloneJson(options.currentProject.value),
      },
      null,
      2,
    )
  }

  function importCurrentBlockPageJson(raw: string) {
    if (options.currentPage.value.mode !== 'block') throw new Error('当前页面不是区块模式')
    const project = parseImportedProject(raw)
    const nextSettings = deepCloneJson(options.settings.value)
    assignProject(nextSettings, options.currentKey.value, project)
    const bytes = estimateUtf8Bytes(JSON.stringify(nextSettings))
    if (bytes > options.maxConfigBytes) {
      throw new Error(`导入失败：配置体积超限 ${bytes} / ${options.maxConfigBytes} bytes`)
    }

    options.batchHistory(() => {
      assignProject(options.settings.value, options.currentKey.value, project)
      options.clearSelection()
    })
    options.notifySuccess('已导入区块页面配置')
  }

  function exportFullSiteJson() {
    return JSON.stringify(
      {
        type: 'vtsuru-user-pages' as const,
        version: 2 as const,
        exportedAt: new Date().toISOString(),
        settings: deepCloneJson(options.settings.value),
      },
      null,
      2,
    )
  }

  function importFullSiteJson(raw: string) {
    if (!raw.trim()) throw new Error('导入内容为空')
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch (error) {
      throw new Error(`JSON 解析失败: ${(error as Error).message || String(error)}`, { cause: error })
    }
    const candidate =
      parsed &&
      typeof parsed === 'object' &&
      (parsed as Record<string, unknown>).type === 'vtsuru-user-pages' &&
      'settings' in (parsed as Record<string, unknown>)
        ? (parsed as Record<string, unknown>).settings
        : parsed
    const migrated = migrateUserPagesSettings(candidate)
    const issues = validateUserPagesSettings(migrated)
    if (issues.length) {
      throw new Error(issues.slice(0, 3).map((item) => item.message).join('；'))
    }
    const bytes = estimateUtf8Bytes(JSON.stringify(migrated))
    if (bytes > options.maxConfigBytes) {
      throw new Error(`导入失败：整站配置体积超限 ${bytes} / ${options.maxConfigBytes} bytes`)
    }
    options.batchHistory(() => {
      options.settings.value = migrated
      options.currentKey.value = 'home'
      options.clearSelection()
    })
    options.notifySuccess('已导入整站展示页配置')
  }

  return {
    validationFocusRequest,
    openPreview,
    focusValidationIssue,
    exportCurrentBlockPageJson,
    importCurrentBlockPageJson,
    exportFullSiteJson,
    importFullSiteJson,
  }
}
