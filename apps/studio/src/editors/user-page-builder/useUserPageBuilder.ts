import { PatchHistoryStack } from '@vtsuru/scene-core'
import {
  createDraftPreview,
  DEFAULT_CUSTOM_TSX_TEMPLATE,
  migrateUserPagesSettings,
  normalizeCustomTsxProps,
  type BlockNode,
  type BlockType,
  type UserPageBackgroundConfig,
  type UserPageConfig,
  type UserPageRenderMode,
  type UserPagesSettings,
  type UserPageThemeConfig,
} from '@vtsuru/scene-core/user-page'
import { toast } from '@vtsuru/ui'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { studioGet, studioPost } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { createDefaultBlock, createDemoUserPagesSettings, generateBlockId } from './blockCatalog'

export const HOME_PAGE_KEY = '__home__'
export const MAX_SUB_PAGES = 16

const RESERVED_SLUGS = new Set([
  'song-list',
  'question-box',
  'schedule',
  'goods',
  'check-in',
  'queue',
  'video-collect',
  'forum',
  'live',
  'manage',
  'api',
  'obs',
])

const SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/

export function validatePageSlug(
  slug: string,
  existingPages: Record<string, UserPageConfig>,
): string | null {
  const cleaned = slug.trim().toLowerCase()
  if (!cleaned) return '请输入子页路径标识 (slug)'
  if (!SLUG_REGEX.test(cleaned)) {
    return '仅支持小写字母、数字和连字符，长度 1–32 位，不可连字符开头或结尾'
  }
  if (RESERVED_SLUGS.has(cleaned)) {
    return `「${cleaned}」为系统保留路由，请更换其他路径`
  }
  if (existingPages[cleaned]) {
    return `子页「${cleaned}」已存在`
  }
  return null
}

function getPageRef(draft: UserPagesSettings, pageKey: string): UserPageConfig {
  if (pageKey === HOME_PAGE_KEY) {
    if (!draft.home) draft.home = { mode: 'block', block: { version: 1, blocks: [] } }
    return draft.home
  }
  if (!draft.pages) draft.pages = {}
  if (!draft.pages[pageKey]) {
    draft.pages[pageKey] = { mode: 'block', title: pageKey, block: { version: 1, blocks: [] } }
  }
  return draft.pages[pageKey]!
}

export function useUserPageBuilder() {
  const { account, isDemoMode } = useAccount()
  const historyRef = useRef(new PatchHistoryStack<UserPagesSettings>(100))

  const [settings, setSettings] = useState<UserPagesSettings>(() => createDemoUserPagesSettings())
  const [activePageKey, setActivePageKey] = useState<string>(HOME_PAGE_KEY)
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(!isDemoMode)
  const [isSaving, setIsSaving] = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)
  const [isRollingBack, setIsRollingBack] = useState(false)
  const [isDirty, setIsDirty] = useState(false)
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false })

  const syncHistoryFlags = useCallback(() => {
    setHistoryState({
      canUndo: historyRef.current.canUndo,
      canRedo: historyRef.current.canRedo,
    })
  }, [])

  useEffect(() => {
    if (isDemoMode) return
    let cancelled = false
    const loadMyPages = async () => {
      try {
        const raw = await studioGet<unknown>('/api/user-pages/get-my')
        if (cancelled) return
        const payload =
          raw && typeof raw === 'object' && 'draft' in raw
            ? ((raw as { draft?: unknown; published?: unknown }).draft ??
              (raw as { published?: unknown }).published)
            : raw
        if (payload && typeof payload === 'object') {
          const migrated = migrateUserPagesSettings(payload)
          historyRef.current.clear()
          setSettings(migrated)
          setActivePageKey(HOME_PAGE_KEY)
          setSelectedBlockId(migrated.home?.block?.blocks[0]?.id ?? null)
          setIsDirty(false)
          syncHistoryFlags()
        }
      } catch {
        if (!cancelled) {
          toast.info('未获取到远端主页配置，已载入本地演示配置')
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void loadMyPages()
    return () => {
      cancelled = true
    }
  }, [isDemoMode, syncHistoryFlags])

  const activePage: UserPageConfig = useMemo(() => {
    if (activePageKey === HOME_PAGE_KEY) {
      return settings.home ?? { mode: 'legacy' }
    }
    return settings.pages?.[activePageKey] ?? settings.home ?? { mode: 'legacy' }
  }, [activePageKey, settings.home, settings.pages])

  const blocks = useMemo(() => activePage.block?.blocks ?? [], [activePage.block?.blocks])

  const selectedBlock = useMemo(
    () => blocks.find((b) => b.id === selectedBlockId) ?? null,
    [blocks, selectedBlockId],
  )

  const commitSettings = useCallback(
    (recipe: (draft: UserPagesSettings) => void, label?: string) => {
      setSettings((prev) => {
        const next = historyRef.current.commit(prev, recipe, label)
        if (next !== prev) {
          setIsDirty(true)
          syncHistoryFlags()
        }
        return next
      })
    },
    [syncHistoryFlags],
  )

  const undo = useCallback(() => {
    setSettings((prev) => {
      const next = historyRef.current.undo(prev)
      if (next !== prev) {
        setIsDirty(true)
        syncHistoryFlags()
      }
      return next
    })
  }, [syncHistoryFlags])

  const redo = useCallback(() => {
    setSettings((prev) => {
      const next = historyRef.current.redo(prev)
      if (next !== prev) {
        setIsDirty(true)
        syncHistoryFlags()
      }
      return next
    })
  }, [syncHistoryFlags])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [undo, redo])

  const selectPage = useCallback(
    (pageKey: string) => {
      setActivePageKey(pageKey)
      const page = pageKey === HOME_PAGE_KEY ? settings.home : settings.pages?.[pageKey]
      setSelectedBlockId(page?.block?.blocks[0]?.id ?? null)
    },
    [settings.home, settings.pages],
  )

  const addSubPage = useCallback(
    (slug: string, title: string, mode: UserPageRenderMode) => {
      const existing = settings.pages ?? {}
      if (Object.keys(existing).length >= MAX_SUB_PAGES) {
        toast.warning(`最多可创建 ${MAX_SUB_PAGES} 个子页面`)
        return false
      }
      const err = validatePageSlug(slug, existing)
      if (err) {
        toast.error(err)
        return false
      }
      const cleaned = slug.trim().toLowerCase()
      commitSettings((draft) => {
        if (!draft.pages) draft.pages = {}
        draft.pages[cleaned] = {
          mode,
          title: title.trim() || cleaned,
          navVisible: true,
          navOrder: Object.keys(draft.pages).length + 1,
          block:
            mode === 'block'
              ? { version: 1, blocks: [createDefaultBlock('heading'), createDefaultBlock('text')] }
              : undefined,
          custom:
            mode === 'custom'
              ? normalizeCustomTsxProps({ tsxSource: DEFAULT_CUSTOM_TSX_TEMPLATE })
              : undefined,
        }
      }, `新建子页: ${cleaned}`)
      setActivePageKey(cleaned)
      setSelectedBlockId(null)
      return true
    },
    [commitSettings, settings.pages],
  )

  const deleteSubPage = useCallback(
    (slug: string) => {
      commitSettings((draft) => {
        if (draft.pages) delete draft.pages[slug]
      }, `删除子页: ${slug}`)
      if (activePageKey === slug) {
        setActivePageKey(HOME_PAGE_KEY)
        setSelectedBlockId(null)
      }
    },
    [activePageKey, commitSettings],
  )

  const updateActivePage = useCallback(
    (updater: (page: UserPageConfig) => void, label = '更新页面配置') => {
      commitSettings((draft) => {
        const page = getPageRef(draft, activePageKey)
        updater(page)
      }, label)
    },
    [activePageKey, commitSettings],
  )

  const addBlock = useCallback(
    (type: BlockType) => {
      const block = createDefaultBlock(type)
      commitSettings((draft) => {
        const page = getPageRef(draft, activePageKey)
        page.mode = 'block'
        if (!page.block) page.block = { version: 1, blocks: [] }
        page.block.blocks.push(block)
      }, `添加区块: ${type}`)
      setSelectedBlockId(block.id)
    },
    [activePageKey, commitSettings],
  )

  const duplicateBlock = useCallback(
    (blockId: string) => {
      let newId: string | null = null
      commitSettings((draft) => {
        const page = getPageRef(draft, activePageKey)
        const list = page.block?.blocks
        if (!list) return
        const idx = list.findIndex((b) => b.id === blockId)
        if (idx < 0) return
        const clone = structuredClone(list[idx]!)
        clone.id = generateBlockId()
        newId = clone.id
        list.splice(idx + 1, 0, clone)
      }, '复制区块')
      if (newId) setSelectedBlockId(newId)
    },
    [activePageKey, commitSettings],
  )

  const toggleBlockHidden = useCallback(
    (blockId: string) => {
      commitSettings((draft) => {
        const page = getPageRef(draft, activePageKey)
        const target = page.block?.blocks.find((b) => b.id === blockId)
        if (target) target.hidden = !target.hidden
      }, '切换区块显示')
    },
    [activePageKey, commitSettings],
  )

  const deleteBlock = useCallback(
    (blockId: string) => {
      commitSettings((draft) => {
        const page = getPageRef(draft, activePageKey)
        if (page.block) {
          page.block.blocks = page.block.blocks.filter((b) => b.id !== blockId)
        }
      }, '删除区块')
      setSelectedBlockId((prev) => (prev === blockId ? null : prev))
    },
    [activePageKey, commitSettings],
  )

  const reorderBlocks = useCallback(
    (nextBlocks: BlockNode[]) => {
      commitSettings((draft) => {
        const page = getPageRef(draft, activePageKey)
        if (!page.block) page.block = { version: 1, blocks: [] }
        page.block.blocks = nextBlocks
      }, '调整区块顺序')
    },
    [activePageKey, commitSettings],
  )

  const updateBlock = useCallback(
    (blockId: string, updater: (block: BlockNode) => void, label = '更新区块属性') => {
      commitSettings((draft) => {
        const page = getPageRef(draft, activePageKey)
        const target = page.block?.blocks.find((b) => b.id === blockId)
        if (target) updater(target)
      }, label)
    },
    [activePageKey, commitSettings],
  )

  const updateSiteTemplate = useCallback(
    (templateId: string) => {
      commitSettings((draft) => {
        draft.siteTemplate = templateId
      }, `切换模板: ${templateId}`)
    },
    [commitSettings],
  )

  const updateTheme = useCallback(
    (patch: Partial<UserPageThemeConfig>) => {
      commitSettings((draft) => {
        draft.theme = { ...draft.theme, ...patch }
      }, '更新主题配置')
    },
    [commitSettings],
  )

  const updateBackground = useCallback(
    (patch: Partial<UserPageBackgroundConfig>) => {
      commitSettings((draft) => {
        draft.background = { ...draft.background, ...patch }
      }, '更新背景配置')
    },
    [commitSettings],
  )

  const updateCustomCss = useCallback(
    (css: string) => {
      commitSettings((draft) => {
        draft.customCss = css
      }, '更新全局自定义 CSS')
    },
    [commitSettings],
  )

  const saveDraft = useCallback(async () => {
    setIsSaving(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/user-pages/save-draft', settings)
      }
      setIsDirty(false)
      toast.success('个人主页草稿已保存')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '保存草稿失败')
    } finally {
      setIsSaving(false)
    }
  }, [isDemoMode, settings])

  const publish = useCallback(async () => {
    setIsPublishing(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/user-pages/save-draft', settings)
        await studioPost('/api/user-pages/publish')
      }
      setIsDirty(false)
      toast.success('个人主页已发布上线')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '发布失败')
    } finally {
      setIsPublishing(false)
    }
  }, [isDemoMode, settings])

  const rollback = useCallback(async () => {
    setIsRollingBack(true)
    try {
      if (isDemoMode) {
        const fresh = createDemoUserPagesSettings()
        historyRef.current.clear()
        setSettings(fresh)
        setIsDirty(false)
        setHistoryState({ canUndo: false, canRedo: false })
        toast.success('已恢复演示初始版本')
        return
      }
      const res = await studioPost<unknown>('/api/user-pages/rollback')
      if (res && typeof res === 'object') {
        const migrated = migrateUserPagesSettings(res)
        historyRef.current.clear()
        setSettings(migrated)
        setIsDirty(false)
        setHistoryState({ canUndo: false, canRedo: false })
      }
      toast.success('已回滚至上一发布版本')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '回滚失败')
    } finally {
      setIsRollingBack(false)
    }
  }, [isDemoMode])

  const openDraftPreview = useCallback(() => {
    const userId = account?.id ?? 10001
    const name = account?.name || 'demo'
    const token = createDraftPreview(userId, settings)
    if (!token) {
      toast.error('当前环境无法写入本地预览凭证')
      return
    }
    const subPath = activePageKey === HOME_PAGE_KEY ? '' : `/${encodeURIComponent(activePageKey)}`
    const url = `/@${encodeURIComponent(name)}${subPath}?draftPreview=${encodeURIComponent(token)}`
    window.open(url, '_blank', 'noopener,noreferrer')
    toast.success('已生成 60 秒一次性草稿预览链接并在新标签页打开')
  }, [account?.id, account?.name, activePageKey, settings])

  return {
    settings,
    activePageKey,
    activePage,
    blocks,
    selectedBlockId,
    selectedBlock,
    setSelectedBlockId,
    isLoading,
    isSaving,
    isPublishing,
    isRollingBack,
    isDirty,
    canUndo: historyState.canUndo,
    canRedo: historyState.canRedo,
    undo,
    redo,
    selectPage,
    addSubPage,
    deleteSubPage,
    updateActivePage,
    addBlock,
    duplicateBlock,
    toggleBlockHidden,
    deleteBlock,
    reorderBlocks,
    updateBlock,
    updateSiteTemplate,
    updateTheme,
    updateBackground,
    updateCustomCss,
    saveDraft,
    publish,
    rollback,
    openDraftPreview,
  }
}
