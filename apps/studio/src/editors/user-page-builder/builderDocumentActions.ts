import {
  DEFAULT_CUSTOM_TSX_TEMPLATE,
  migrateUserPagesSettings,
  normalizeCustomTsxProps,
  type BlockNode,
  type BlockType,
  type UserPageBackgroundConfig,
  type UserPageConfig,
  type UserPageRenderMode,
  type UserPageThemeConfig,
} from '@vtsuru/scene-core/user-page'
import { toast } from '@vtsuru/ui'

import { createDefaultBlock, generateBlockId } from './blockCatalog'
import {
  cloneBlockWithFreshIds,
  ensureLayoutChildren,
  findBlockById,
  findBlockLocation,
  getLayoutChildrenReadonly,
  moveBlockInTree,
  setLayoutChildren,
} from './blockTree'
import { getPageRef, HOME_PAGE_KEY, MAX_SUB_PAGES, validatePageSlug } from './builderPageModel'
import { initialBuilderSelection, type UserPageBuilderStore } from './userPageBuilderStore'

export function createBuilderDocumentActions({ getState: get }: UserPageBuilderStore) {
  const { commitSettings, setSelection } = get()

  function selectPage(pageKey: string) {
    const { settings } = get()
    const page = pageKey === HOME_PAGE_KEY ? settings.home : settings.pages?.[pageKey]
    setSelection({ activePageKey: pageKey, selectedBlockId: page?.block?.blocks[0]?.id ?? null })
  }

  function addSubPage(slug: string, title: string, mode: UserPageRenderMode) {
    const { settings } = get()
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
    commitSettings(
      (draft) => {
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
      },
      `新建子页: ${cleaned}`,
      { activePageKey: cleaned, selectedBlockId: null },
    )
    return true
  }

  function renameSubPage(oldSlug: string, nextSlugRaw: string): boolean {
    const { settings, activePageKey } = get()
    if (oldSlug === HOME_PAGE_KEY) return false
    const err = validatePageSlug(nextSlugRaw, settings.pages ?? {}, oldSlug)
    if (err) {
      toast.error(err)
      return false
    }
    const nextSlug = nextSlugRaw.trim().toLowerCase()
    if (nextSlug === oldSlug) return true
    commitSettings(
      (draft) => {
        if (!draft.pages?.[oldSlug]) return
        const entries = Object.entries(draft.pages)
        const nextPages: Record<string, UserPageConfig> = {}
        for (const [k, v] of entries) {
          nextPages[k === oldSlug ? nextSlug : k] = v
        }
        draft.pages = nextPages
      },
      `重命名子页: ${oldSlug} -> ${nextSlug}`,
      activePageKey === oldSlug ? { activePageKey: nextSlug } : undefined,
    )
    return true
  }

  function deleteSubPage(slug: string) {
    const { activePageKey } = get()
    commitSettings(
      (draft) => {
        if (draft.pages) delete draft.pages[slug]
      },
      `删除子页: ${slug}`,
      activePageKey === slug ? { activePageKey: HOME_PAGE_KEY, selectedBlockId: null } : undefined,
    )
  }

  function updateActivePage(
    updater: (page: UserPageConfig) => void,
    label = '更新页面配置',
    activePageKey = get().activePageKey,
  ) {
    commitSettings((draft) => {
      const page = getPageRef(draft, activePageKey)
      updater(page)
    }, label)
  }

  function addBlock(type: BlockType, targetParentId?: string | null) {
    const { activePageKey } = get()
    const block = createDefaultBlock(type)
    commitSettings(
      (draft) => {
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
      },
      `添加区块: ${type}`,
      { selectedBlockId: block.id },
    )
  }

  function duplicateBlock(blockId: string) {
    const { activePageKey } = get()
    let newId: string | null = null
    commitSettings(
      (draft) => {
        const page = getPageRef(draft, activePageKey)
        const list = page.block?.blocks
        if (!list) return
        const loc = findBlockLocation(list, blockId)
        if (!loc) return
        const clone = cloneBlockWithFreshIds(loc.list[loc.index]!, () => generateBlockId())
        newId = clone.id
        loc.list.splice(loc.index + 1, 0, clone)
      },
      '复制区块',
      () => (newId ? { selectedBlockId: newId } : {}),
    )
  }

  function toggleBlockHidden(blockId: string) {
    const { activePageKey } = get()
    commitSettings((draft) => {
      const page = getPageRef(draft, activePageKey)
      const target = page.block?.blocks ? findBlockById(page.block.blocks, blockId) : null
      if (target) target.hidden = !target.hidden
    }, '切换区块显示')
  }

  function deleteBlock(blockId: string) {
    const { activePageKey } = get()
    commitSettings((draft) => {
      const page = getPageRef(draft, activePageKey)
      if (!page.block) return
      const loc = findBlockLocation(page.block.blocks, blockId)
      if (loc) loc.list.splice(loc.index, 1)
    }, '删除区块')
  }

  function reorderBlocks(nextBlocks: BlockNode[]) {
    const { activePageKey } = get()
    commitSettings((draft) => {
      const page = getPageRef(draft, activePageKey)
      if (!page.block) page.block = { version: 1, blocks: [] }
      page.block.blocks = nextBlocks
    }, '调整区块顺序')
  }

  function moveBlockTo(blockId: string, targetParentId: string | null, targetIndex?: number) {
    const { activePageKey } = get()
    commitSettings((draft) => {
      const page = getPageRef(draft, activePageKey)
      if (!page.block) page.block = { version: 1, blocks: [] }
      moveBlockInTree(page.block.blocks, blockId, targetParentId, targetIndex)
    }, '移动区块位置')
  }

  function ungroupLayoutBlock(layoutId: string) {
    const { activePageKey } = get()
    let firstChildId: string | null = null
    commitSettings(
      (draft) => {
        const page = getPageRef(draft, activePageKey)
        if (!page.block) return
        const loc = findBlockLocation(page.block.blocks, layoutId)
        if (!loc) return
        const node = loc.list[loc.index]
        if (!node || node.type !== 'layout') return
        const children = getLayoutChildrenReadonly(node) ?? []
        firstChildId = children[0]?.id ?? null
        loc.list.splice(loc.index, 1, ...children)
      },
      '解组布局容器',
      () => ({ selectedBlockId: firstChildId }),
    )
  }

  function updateBlock(
    blockId: string,
    updater: (block: BlockNode) => void,
    label = '更新区块属性',
    activePageKey = get().activePageKey,
  ) {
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
  }

  function updateSiteTemplate(templateId: string) {
    commitSettings((draft) => {
      if (templateId === 'default') delete draft.siteTemplate
      else draft.siteTemplate = templateId
    }, `切换模板: ${templateId}`)
  }

  function updateTheme(patch: Partial<UserPageThemeConfig>, scope: 'global' | 'page' = 'global') {
    const { activePageKey } = get()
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
  }

  function updateBackground(
    patch: Partial<UserPageBackgroundConfig>,
    scope: 'global' | 'page' = 'global',
  ) {
    const { activePageKey } = get()
    commitSettings((draft) => {
      if (scope === 'page' && activePageKey !== HOME_PAGE_KEY) {
        const page = getPageRef(draft, activePageKey)
        page.background = { ...page.background, ...patch }
      } else {
        draft.background = { ...draft.background, ...patch }
      }
    }, '更新背景配置')
  }

  function clearAppearanceScope(scope: 'global' | 'page') {
    const { activePageKey } = get()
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
  }

  function updateCustomCss(css: string) {
    commitSettings((draft) => {
      draft.customCss = css
    }, '更新全局自定义 CSS')
  }

  function importSettingsJson(rawJson: string): boolean {
    try {
      const parsed = JSON.parse(rawJson) as unknown
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        toast.error('配置文件格式无效：根节点必须是 JSON 对象')
        return false
      }
      const normalized = migrateUserPagesSettings(parsed)
      commitSettings(
        (draft) => {
          draft.version = 2
          draft.siteTemplate = normalized.siteTemplate
          draft.customCss = normalized.customCss
          draft.theme = normalized.theme
          draft.background = normalized.background
          draft.home = normalized.home
          draft.pages = normalized.pages
        },
        '导入 JSON 配置',
        initialBuilderSelection(normalized),
      )
      toast.success('已导入页面配置（支持撤销，满意后请保存或发布）')
      return true
    } catch (error) {
      toast.error(error instanceof Error ? `JSON 解析失败：${error.message}` : 'JSON 解析失败')
      return false
    }
  }

  return {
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
    importSettingsJson,
  }
}
