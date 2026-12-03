import { createDraftPreview } from '@vtsuru/scene-core/user-page'
import { toast } from '@vtsuru/ui'
import { useEffect, useMemo } from 'react'
import { useStore } from 'zustand'

import { useAccount } from '../../auth/useAccount'
import { useEditorHistoryShortcuts } from '../useEditorHistoryShortcuts'
import { createBuilderDocumentActions } from './builderDocumentActions'
import { createBuilderDraftActions } from './builderDraftActions'
import { HOME_PAGE_KEY } from './builderPageModel'
import { estimateUtf8Bytes, MAX_CONFIG_BYTES } from './localDraftStorage'
import {
  createUserPageBuilderStore,
  selectActivePage,
  selectBlocks,
  selectSelectedBlock,
  type UserPageBuilderStore,
} from './userPageBuilderStore'

function useBuilderPersistence(
  store: UserPageBuilderStore,
  { boot, persistLocal }: ReturnType<typeof createBuilderDraftActions>,
) {
  useEffect(() => {
    const controller = new AbortController()
    void boot(controller.signal)
    return () => controller.abort()
  }, [boot])

  useEffect(() => {
    let timer: number | undefined
    const unsubscribe = store.subscribe((state, previous) => {
      if (
        state.settings === previous.settings &&
        state.baseSnapshot === previous.baseSnapshot &&
        state.conflictState === previous.conflictState &&
        state.isLoading === previous.isLoading
      )
        return
      window.clearTimeout(timer)
      if (!state.isLoading && !state.conflictState) {
        timer = window.setTimeout(() => void persistLocal(), 600)
      }
    })
    return () => {
      window.clearTimeout(timer)
      unsubscribe()
    }
  }, [store, persistLocal])
}

function createPreviewActions(store: UserPageBuilderStore, accountId: number, name: string) {
  return {
    exportSettingsJson() {
      const json = JSON.stringify(store.getState().settings, null, 2)
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `vtsuru-page-config-${name || 'draft'}.json`
      anchor.click()
      URL.revokeObjectURL(url)
      toast.success('已导出页面配置 JSON')
    },
    openDraftPreview() {
      const { activePageKey, settings } = store.getState()
      const token = createDraftPreview(accountId, settings)
      if (!token) {
        toast.error('当前环境无法写入本地预览凭证')
        return
      }
      const subPath = activePageKey === HOME_PAGE_KEY ? '' : `/${encodeURIComponent(activePageKey)}`
      const url = `/@${encodeURIComponent(name || 'demo')}${subPath}?draftPreview=${encodeURIComponent(token)}`
      window.open(url, '_blank', 'noopener,noreferrer')
      toast.success('已生成 60 秒一次性草稿预览链接并在新标签页打开')
    },
  }
}

export function useUserPageBuilder() {
  const { account, isDemoMode } = useAccount()
  const accountId = account?.id ?? 10001
  const name = account?.name ?? ''
  const { store, actions, draft } = useMemo(() => {
    const editorStore = createUserPageBuilderStore()
    return {
      store: editorStore,
      actions: createBuilderDocumentActions(editorStore),
      draft: createBuilderDraftActions(editorStore, accountId, isDemoMode),
    }
  }, [accountId, isDemoMode])
  const preview = useMemo(
    () => createPreviewActions(store, accountId, name),
    [store, accountId, name],
  )
  useBuilderPersistence(store, draft)
  useEditorHistoryShortcuts(store)

  const state = useStore(store)
  const configBytes = useMemo(
    () => estimateUtf8Bytes(JSON.stringify(state.settings)),
    [state.settings],
  )
  const setSelectedBlockId = useMemo(
    () => (selectedBlockId: string | null) => {
      store.getState().setSelection({ selectedBlockId })
    },
    [store],
  )

  return {
    ...state,
    ...actions,
    ...draft,
    ...preview,
    activePage: selectActivePage(state),
    blocks: selectBlocks(state),
    selectedBlock: selectSelectedBlock(state),
    setSelectedBlockId,
    configBytes,
    maxConfigBytes: MAX_CONFIG_BYTES,
  }
}
