import type { MyUserPagesStateResponse } from '@vtsuru/api/generated'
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
import {
  cloneBlockWithFreshIds,
  ensureLayoutChildren,
  findBlockById,
  findBlockLocation,
  getLayoutChildrenReadonly,
  moveBlockInTree,
  setLayoutChildren,
} from './blockTree'
import { resolveBuilderFileUrl } from './fileResources'
import {
  clearLocalUserPagesDraft,
  estimateUtf8Bytes,
  isEmptyDraftPlaceholder,
  isMeaningfulSettings,
  isSameSettings,
  isSnapshotMatching,
  MAX_CONFIG_BYTES,
  pruneHiddenEmptyBlocks,
  readLocalUserPagesDraft,
  writeLocalUserPagesDraft,
  type UserPagesLocalDraftSnapshot,
} from './localDraftStorage'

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

export interface DraftConflictState {
  localDraft: UserPagesLocalDraftSnapshot
  remoteSettings: UserPagesSettings
  remoteSource: 'draft' | 'published'
  remoteBaseSnapshot: string
}

export function validatePageSlug(
  slug: string,
  existingPages: Record<string, UserPageConfig>,
  ignoreSlug?: string,
): string | null {
  const cleaned = slug.trim().toLowerCase()
  if (!cleaned) return '请输入子页路径标识 (slug)'
  if (!SLUG_REGEX.test(cleaned)) {
    return '仅支持小写字母、数字和连字符，长度 1–32 位，不可连字符开头或结尾'
  }
  if (RESERVED_SLUGS.has(cleaned)) {
    return `「${cleaned}」为系统保留路由，请更换其他路径`
  }
  if (cleaned !== ignoreSlug && existingPages[cleaned]) {
    return `子页「${cleaned}」已存在`
  }
  return null
}

function parseUserPagesJson(raw: string): UserPagesSettings {
  const parsed: unknown = JSON.parse(raw, (_key, value: unknown) =>
    typeof value === 'string' ? resolveBuilderFileUrl(value) : value,
  )
  return migrateUserPagesSettings(parsed)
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

function selectInitialFromServerAndLocal(
  serverState: {
    draft: UserPagesSettings | null
    published: UserPagesSettings | null
  },
  localDraft: UserPagesLocalDraftSnapshot | null,
) {
  const useDraft =
    isMeaningfulSettings(serverState.draft) &&
    !(serverState.published && isEmptyDraftPlaceholder(serverState.draft))
  const remoteSettings = useDraft ? serverState.draft : serverState.published
  const remoteSource: 'draft' | 'published' | 'default' = remoteSettings
    ? isSameSettings(remoteSettings, serverState.published)
      ? 'published'
      : 'draft'
    : 'default'
  const remoteBaseSnapshot = remoteSettings ? JSON.stringify(remoteSettings) : ''

  const localSettings = localDraft?.settings ?? null
  const canAutoRecover = remoteSettings
    ? Boolean(localDraft && isSnapshotMatching(localDraft.baseSnapshot, remoteSettings))
    : localDraft?.baseSnapshot === ''

  if (
    isMeaningfulSettings(localSettings) &&
    canAutoRecover &&
    !isSameSettings(localSettings, remoteSettings)
  ) {
    return {
      settings: localSettings,
      source: 'draft' as const,
      baseSnapshot: remoteBaseSnapshot,
      dirty: true,
      conflict: null as DraftConflictState | null,
      autoRecovered: true,
    }
  }

  if (remoteSettings) {
    const hasConflict =
      isMeaningfulSettings(localSettings) && !isSameSettings(localSettings, remoteSettings)
    return {
      settings: remoteSettings,
      source: remoteSource,
      baseSnapshot: remoteBaseSnapshot,
      dirty: false,
      conflict:
        hasConflict && localDraft
          ? {
              localDraft,
              remoteSettings,
              remoteSource:
                remoteSource === 'published' ? ('published' as const) : ('draft' as const),
              remoteBaseSnapshot,
            }
          : null,
      autoRecovered: false,
    }
  }

  const fresh = createDemoUserPagesSettings()
  return {
    settings: fresh,
    source: 'default' as const,
    baseSnapshot: '',
    dirty: false,
    conflict:
      isMeaningfulSettings(localSettings) && localDraft
        ? {
            localDraft,
            remoteSettings: fresh,
            remoteSource: 'draft' as const,
            remoteBaseSnapshot: '',
          }
        : null,
    autoRecovered: false,
  }
}

export function useUserPageBuilder() {
  const { account, isDemoMode } = useAccount()
  const accountId = account?.id ?? 10001
  const historyRef = useRef(new PatchHistoryStack<UserPagesSettings>(100))

  const [settings, setSettings] = useState<UserPagesSettings>(() => createDemoUserPagesSettings())
  const [activePageKey, setActivePageKey] = useState<string>(HOME_PAGE_KEY)
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(!isDemoMode)
  const [isSaving, setIsSaving] = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)
  const [isRollingBack, setIsRollingBack] = useState(false)
  const [isClearingDraft, setIsClearingDraft] = useState(false)
  const [isDirty, setIsDirty] = useState(false)
  const [rollbackAvailable, setRollbackAvailable] = useState(false)
  const [hasServerDraft, setHasServerDraft] = useState(false)
  const [lastLocalSavedAt, setLastLocalSavedAt] = useState<number | null>(null)
  const [conflictState, setConflictState] = useState<DraftConflictState | null>(null)
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false })

  const baseSnapshotRef = useRef<string | null>(null)
  const hydratedRef = useRef(false)

  const syncHistoryFlags = useCallback(() => {
    setHistoryState({
      canUndo: historyRef.current.canUndo,
      canRedo: historyRef.current.canRedo,
    })
  }, [])

  const fetchAndSyncRemote = useCallback(
    async (options?: { skipConflictCheck?: boolean }) => {
      if (isDemoMode) {
        const localDraft = await readLocalUserPagesDraft(accountId)
        if (localDraft?.settings && !options?.skipConflictCheck) {
          const migrated = migrateUserPagesSettings(localDraft.settings)
          historyRef.current.clear()
          setSettings(migrated)
          setSelectedBlockId(migrated.home?.block?.blocks[0]?.id ?? null)
          setIsDirty(true)
        }
        hydratedRef.current = true
        setIsLoading(false)
        return
      }

      const [rawState, localDraft] = await Promise.all([
        studioGet<MyUserPagesStateResponse>('/api/user-pages/get-my'),
        options?.skipConflictCheck ? Promise.resolve(null) : readLocalUserPagesDraft(accountId),
      ])

      const parsedDraft = rawState?.draftJson ? parseUserPagesJson(rawState.draftJson) : null
      const parsedPublished = rawState?.publishedJson
        ? parseUserPagesJson(rawState.publishedJson)
        : null
      const hasRollback = Boolean(rawState?.rollbackJson && rawState.rollbackJson.trim())

      setRollbackAvailable(hasRollback)
      setHasServerDraft(Boolean(rawState?.draftJson && rawState.draftJson.trim()))

      const selected = selectInitialFromServerAndLocal(
        { draft: parsedDraft, published: parsedPublished },
        localDraft,
      )

      baseSnapshotRef.current = selected.baseSnapshot
      historyRef.current.clear()
      setSettings(selected.settings)
      setActivePageKey(HOME_PAGE_KEY)
      setSelectedBlockId(selected.settings.home?.block?.blocks[0]?.id ?? null)
      setIsDirty(selected.dirty)
      setConflictState(selected.conflict)
      syncHistoryFlags()
      hydratedRef.current = true

      if (selected.autoRecovered) {
        toast.info('已从本地 IndexedDB 自动恢复上次未保存草稿')
      }
      if (!selected.conflict) {
        await writeLocalUserPagesDraft({
          accountId,
          settings: selected.settings,
          baseSnapshot: selected.baseSnapshot,
          savedAt: Date.now(),
        })
      }
    },
    [accountId, isDemoMode, syncHistoryFlags],
  )

  useEffect(() => {
    let cancelled = false
    const boot = async () => {
      try {
        await fetchAndSyncRemote()
      } catch {
        if (!cancelled) {
          const localDraft = await readLocalUserPagesDraft(accountId)
          if (localDraft?.settings) {
            setSettings(localDraft.settings)
            setIsDirty(true)
            toast.info('远端获取失败，已载入本地 IndexedDB 草稿')
          } else {
            toast.info('未获取到远端主页配置，已载入本地演示配置')
          }
          hydratedRef.current = true
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void boot()
    return () => {
      cancelled = true
    }
  }, [accountId, fetchAndSyncRemote])

  // Debounced auto-save to IndexedDB
  useEffect(() => {
    if (!hydratedRef.current || isLoading || conflictState) return
    const timer = window.setTimeout(() => {
      const now = Date.now()
      void writeLocalUserPagesDraft({
        accountId,
        settings,
        baseSnapshot: baseSnapshotRef.current,
        savedAt: now,
      }).then(() => {
        setLastLocalSavedAt(now)
        return undefined
      })
    }, 600)
    return () => window.clearTimeout(timer)
  }, [accountId, conflictState, isLoading, settings])

  const activePage: UserPageConfig = useMemo(() => {
    if (activePageKey === HOME_PAGE_KEY) {
      return settings.home ?? { mode: 'legacy' }
    }
    return settings.pages?.[activePageKey] ?? settings.home ?? { mode: 'legacy' }
  }, [activePageKey, settings.home, settings.pages])

  const blocks = useMemo(() => activePage.block?.blocks ?? [], [activePage.block?.blocks])

  const selectedBlock = useMemo(
    () => (selectedBlockId ? findBlockById(blocks, selectedBlockId) : null),
    [blocks, selectedBlockId],
  )

  const configBytes = useMemo(() => estimateUtf8Bytes(JSON.stringify(settings)), [settings])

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

  const renameSubPage = useCallback(
    (oldSlug: string, nextSlugRaw: string): boolean => {
      if (oldSlug === HOME_PAGE_KEY) return false
      const err = validatePageSlug(nextSlugRaw, settings.pages ?? {}, oldSlug)
      if (err) {
        toast.error(err)
        return false
      }
      const nextSlug = nextSlugRaw.trim().toLowerCase()
      if (nextSlug === oldSlug) return true
      commitSettings((draft) => {
        if (!draft.pages?.[oldSlug]) return
        const entries = Object.entries(draft.pages)
        const nextPages: Record<string, UserPageConfig> = {}
        for (const [k, v] of entries) {
          nextPages[k === oldSlug ? nextSlug : k] = v
        }
        draft.pages = nextPages
      }, `重命名子页: ${oldSlug} -> ${nextSlug}`)
      if (activePageKey === oldSlug) setActivePageKey(nextSlug)
      return true
    },
    [activePageKey, commitSettings, settings.pages],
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
    (type: BlockType, targetParentId?: string | null) => {
      const block = createDefaultBlock(type)
      commitSettings((draft) => {
        const page = getPageRef(draft, activePageKey)
        page.mode = 'block'
        if (!page.block) page.block = { version: 1, blocks: [] }
        if (targetParentId) {
          const parent = findBlockById(page.block.blocks, targetParentId)
          if (parent && parent.type === 'layout') {
            ensureLayoutChildren(parent).push(block)
            return
          }
        }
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
        const loc = findBlockLocation(list, blockId)
        if (!loc) return
        const clone = cloneBlockWithFreshIds(loc.list[loc.index]!, () => generateBlockId())
        newId = clone.id
        loc.list.splice(loc.index + 1, 0, clone)
      }, '复制区块')
      if (newId) setSelectedBlockId(newId)
    },
    [activePageKey, commitSettings],
  )

  const toggleBlockHidden = useCallback(
    (blockId: string) => {
      commitSettings((draft) => {
        const page = getPageRef(draft, activePageKey)
        const target = page.block?.blocks ? findBlockById(page.block.blocks, blockId) : null
        if (target) target.hidden = !target.hidden
      }, '切换区块显示')
    },
    [activePageKey, commitSettings],
  )

  const deleteBlock = useCallback(
    (blockId: string) => {
      commitSettings((draft) => {
        const page = getPageRef(draft, activePageKey)
        if (!page.block) return
        const loc = findBlockLocation(page.block.blocks, blockId)
        if (loc) loc.list.splice(loc.index, 1)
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

  const moveBlockTo = useCallback(
    (blockId: string, targetParentId: string | null, targetIndex?: number) => {
      commitSettings((draft) => {
        const page = getPageRef(draft, activePageKey)
        if (!page.block) page.block = { version: 1, blocks: [] }
        moveBlockInTree(page.block.blocks, blockId, targetParentId, targetIndex)
      }, '移动区块位置')
    },
    [activePageKey, commitSettings],
  )

  const ungroupLayoutBlock = useCallback(
    (layoutId: string) => {
      let firstChildId: string | null = null
      commitSettings((draft) => {
        const page = getPageRef(draft, activePageKey)
        if (!page.block) return
        const loc = findBlockLocation(page.block.blocks, layoutId)
        if (!loc) return
        const node = loc.list[loc.index]
        if (!node || node.type !== 'layout') return
        const children = getLayoutChildrenReadonly(node) ?? []
        firstChildId = children[0]?.id ?? null
        loc.list.splice(loc.index, 1, ...children)
      }, '解组布局容器')
      setSelectedBlockId(firstChildId)
    },
    [activePageKey, commitSettings],
  )

  const updateBlock = useCallback(
    (blockId: string, updater: (block: BlockNode) => void, label = '更新区块属性') => {
      commitSettings((draft) => {
        const page = getPageRef(draft, activePageKey)
        const target = page.block?.blocks ? findBlockById(page.block.blocks, blockId) : null
        if (!target) return
        updater(target)
        if (target.type === 'layout') {
          const children = getLayoutChildrenReadonly(target)
          if (children) setLayoutChildren(target, children)
        }
      }, label)
    },
    [activePageKey, commitSettings],
  )

  const updateSiteTemplate = useCallback(
    (templateId: string) => {
      commitSettings((draft) => {
        if (templateId === 'default') delete draft.siteTemplate
        else draft.siteTemplate = templateId
      }, `切换模板: ${templateId}`)
    },
    [commitSettings],
  )

  const updateTheme = useCallback(
    (patch: Partial<UserPageThemeConfig>, scope: 'global' | 'page' = 'global') => {
      commitSettings((draft) => {
        if (scope === 'page' && activePageKey !== HOME_PAGE_KEY) {
          const page = getPageRef(draft, activePageKey)
          page.theme = { ...page.theme, ...patch }
          for (const [k, v] of Object.entries(page.theme)) {
            if (v === undefined) delete (page.theme as Record<string, unknown>)[k]
          }
          if (Object.keys(page.theme).length === 0) delete page.theme
        } else {
          draft.theme = { ...draft.theme, ...patch }
          for (const [k, v] of Object.entries(draft.theme)) {
            if (v === undefined) delete (draft.theme as Record<string, unknown>)[k]
          }
          if (Object.keys(draft.theme).length === 0) delete draft.theme
        }
      }, '更新主题配置')
    },
    [activePageKey, commitSettings],
  )

  const updateBackground = useCallback(
    (patch: Partial<UserPageBackgroundConfig>, scope: 'global' | 'page' = 'global') => {
      commitSettings((draft) => {
        if (scope === 'page' && activePageKey !== HOME_PAGE_KEY) {
          const page = getPageRef(draft, activePageKey)
          page.background = { ...page.background, ...patch }
        } else {
          draft.background = { ...draft.background, ...patch }
        }
      }, '更新背景配置')
    },
    [activePageKey, commitSettings],
  )

  const clearAppearanceScope = useCallback(
    (scope: 'global' | 'page') => {
      commitSettings((draft) => {
        if (scope === 'page' && activePageKey !== HOME_PAGE_KEY) {
          const page = getPageRef(draft, activePageKey)
          delete page.theme
          delete page.background
        } else {
          delete draft.theme
          delete draft.background
        }
      }, '重置外观配置')
    },
    [activePageKey, commitSettings],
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
      const payloadToSave = structuredClone(settings)
      const bytes = estimateUtf8Bytes(JSON.stringify(payloadToSave))
      if (bytes > MAX_CONFIG_BYTES) {
        const pruned = pruneHiddenEmptyBlocks(payloadToSave)
        if (pruned > 0) {
          toast.info(`配置接近体积上限，已自动清理 ${pruned} 个隐藏空区块`)
        }
      }
      if (!isDemoMode) {
        const rawJson = await studioPost<string>('/api/user-pages/save-draft', {
          json: JSON.stringify(payloadToSave),
        })
        const persisted =
          typeof rawJson === 'string' && rawJson.trim()
            ? parseUserPagesJson(rawJson)
            : payloadToSave
        const snap = JSON.stringify(persisted)
        baseSnapshotRef.current = snap
        setHasServerDraft(true)
        await writeLocalUserPagesDraft({
          accountId,
          settings,
          baseSnapshot: snap,
          savedAt: Date.now(),
        })
      }
      setIsDirty(false)
      toast.success('个人主页草稿已保存')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '保存草稿失败')
    } finally {
      setIsSaving(false)
    }
  }, [accountId, isDemoMode, settings])

  const publish = useCallback(async () => {
    setIsPublishing(true)
    try {
      const snapshotToPublish = structuredClone(settings)
      const pruned = pruneHiddenEmptyBlocks(snapshotToPublish)
      const jsonStr = JSON.stringify(snapshotToPublish)
      if (estimateUtf8Bytes(jsonStr) > MAX_CONFIG_BYTES) {
        toast.error('配置 JSON 超过 1 MiB 上限，请精简后再发布')
        return
      }
      if (!isDemoMode) {
        const rawJson = await studioPost<string>('/api/user-pages/publish', {
          json: jsonStr,
        })
        const persisted =
          typeof rawJson === 'string' && rawJson.trim()
            ? parseUserPagesJson(rawJson)
            : snapshotToPublish
        const snap = JSON.stringify(persisted)
        baseSnapshotRef.current = snap
        setSettings(persisted)
        setRollbackAvailable(true)
        setHasServerDraft(false)
        await writeLocalUserPagesDraft({
          accountId,
          settings: persisted,
          baseSnapshot: snap,
          savedAt: Date.now(),
        })
      } else if (pruned > 0) {
        setSettings(snapshotToPublish)
      }
      setIsDirty(false)
      toast.success(
        pruned > 0 ? `个人主页已发布上线（已清理 ${pruned} 个隐藏空区块）` : '个人主页已发布上线',
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '发布失败')
    } finally {
      setIsPublishing(false)
    }
  }, [accountId, isDemoMode, settings])

  const rollback = useCallback(async () => {
    setIsRollingBack(true)
    try {
      if (isDemoMode) {
        const fresh = createDemoUserPagesSettings()
        historyRef.current.clear()
        setSettings(fresh)
        setIsDirty(false)
        setHistoryState({ canUndo: false, canRedo: false })
        await clearLocalUserPagesDraft(accountId)
        toast.success('已恢复演示初始版本')
        return
      }
      await studioPost<unknown>('/api/user-pages/rollback')
      await clearLocalUserPagesDraft(accountId)
      await fetchAndSyncRemote({ skipConflictCheck: true })
      toast.success('已回滚至上一发布版本')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '回滚失败')
    } finally {
      setIsRollingBack(false)
    }
  }, [accountId, fetchAndSyncRemote, isDemoMode])

  const clearDraft = useCallback(async () => {
    setIsClearingDraft(true)
    try {
      if (isDemoMode) {
        const fresh = createDemoUserPagesSettings()
        historyRef.current.clear()
        setSettings(fresh)
        setIsDirty(false)
        syncHistoryFlags()
        await clearLocalUserPagesDraft(accountId)
        toast.success('已清空本地演示草稿')
        return
      }
      await studioPost<unknown>('/api/user-pages/clear-draft')
      await clearLocalUserPagesDraft(accountId)
      await fetchAndSyncRemote({ skipConflictCheck: true })
      toast.success('已清空远端草稿并恢复至已发布版本')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '清空草稿失败')
    } finally {
      setIsClearingDraft(false)
    }
  }, [accountId, fetchAndSyncRemote, isDemoMode, syncHistoryFlags])

  const acceptRemoteLatest = useCallback(async () => {
    if (!conflictState) return
    historyRef.current.clear()
    baseSnapshotRef.current = conflictState.remoteBaseSnapshot
    setSettings(conflictState.remoteSettings)
    setActivePageKey(HOME_PAGE_KEY)
    setSelectedBlockId(conflictState.remoteSettings.home?.block?.blocks[0]?.id ?? null)
    setIsDirty(false)
    syncHistoryFlags()
    await writeLocalUserPagesDraft({
      accountId,
      settings: conflictState.remoteSettings,
      baseSnapshot: conflictState.remoteBaseSnapshot,
      savedAt: Date.now(),
    })
    setConflictState(null)
    toast.success('已采用云端最新版本')
  }, [accountId, conflictState, syncHistoryFlags])

  const overrideWithLocalDraft = useCallback(async () => {
    if (!conflictState) return
    historyRef.current.clear()
    baseSnapshotRef.current = conflictState.remoteBaseSnapshot
    setSettings(conflictState.localDraft.settings)
    setActivePageKey(HOME_PAGE_KEY)
    setSelectedBlockId(conflictState.localDraft.settings.home?.block?.blocks[0]?.id ?? null)
    setIsDirty(true)
    syncHistoryFlags()
    await writeLocalUserPagesDraft({
      accountId,
      settings: conflictState.localDraft.settings,
      baseSnapshot: conflictState.remoteBaseSnapshot,
      savedAt: Date.now(),
    })
    setConflictState(null)
    toast.info('已保留本地草稿，记得及时保存至云端')
  }, [accountId, conflictState, syncHistoryFlags])

  const exportSettingsJson = useCallback(() => {
    const json = JSON.stringify(settings, null, 2)
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `vtsuru-page-config-${account?.name || 'draft'}.json`
    anchor.click()
    URL.revokeObjectURL(url)
    toast.success('已导出页面配置 JSON')
  }, [account?.name, settings])

  const importSettingsJson = useCallback(
    (rawJson: string): boolean => {
      try {
        const parsed = JSON.parse(rawJson) as unknown
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          toast.error('配置文件格式无效：根节点必须是 JSON 对象')
          return false
        }
        const normalized = migrateUserPagesSettings(parsed)
        commitSettings((draft) => {
          draft.version = 2
          draft.siteTemplate = normalized.siteTemplate
          draft.customCss = normalized.customCss
          draft.theme = normalized.theme
          draft.background = normalized.background
          draft.home = normalized.home
          draft.pages = normalized.pages
        }, '导入 JSON 配置')
        setActivePageKey(HOME_PAGE_KEY)
        setSelectedBlockId(normalized.home?.block?.blocks[0]?.id ?? null)
        toast.success('已导入页面配置（支持撤销，满意后请保存或发布）')
        return true
      } catch (error) {
        toast.error(error instanceof Error ? `JSON 解析失败：${error.message}` : 'JSON 解析失败')
        return false
      }
    },
    [commitSettings],
  )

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
    isClearingDraft,
    isDirty,
    configBytes,
    maxConfigBytes: MAX_CONFIG_BYTES,
    rollbackAvailable,
    hasServerDraft,
    lastLocalSavedAt,
    conflictState,
    acceptRemoteLatest,
    overrideWithLocalDraft,
    canUndo: historyState.canUndo,
    canRedo: historyState.canRedo,
    undo,
    redo,
    selectPage,
    addSubPage,
    renameSubPage,
    deleteSubPage,
    updateActivePage,
    addBlock,
    duplicateBlock,
    toggleBlockHidden,
    deleteBlock,
    reorderBlocks,
    moveBlockTo,
    ungroupLayoutBlock,
    updateBlock,
    updateSiteTemplate,
    updateTheme,
    updateBackground,
    clearAppearanceScope,
    updateCustomCss,
    saveDraft,
    publish,
    rollback,
    clearDraft,
    exportSettingsJson,
    importSettingsJson,
    openDraftPreview,
  }
}
