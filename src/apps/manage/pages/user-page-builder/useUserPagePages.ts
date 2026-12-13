import type { Ref } from 'vue'

import { createDefaultCustomPageProps } from '@/domains/user-page/block/customHtmlContract'
import type { BlockPageProject } from '@/domains/user-page/block/schema'
import type { UserPageConfig, UserPagesSettings } from '@/domains/user-page/types'

import { cloneBlockNode, deepCloneJson } from './editorHelpers'
import { pageReferences } from './pageReferences'

export interface UseUserPagePagesOptions {
  settings: Ref<UserPagesSettings>
  currentKey: Ref<string>
  history: { batch: (fn: () => void) => void }
  clearSelection: () => void
  createDefaultProject: () => BlockPageProject
  maxPagesCount: number
}

const MAX_PAGE_TITLE_LENGTH = 100

export function useUserPagePages(opts: UseUserPagePagesOptions) {
  function validateAddress(input: string) {
    const slug = input.trim()
    if (slug === 'home') throw new Error('home 是主页保留地址，请换一个地址')
    if (!/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(slug))
      throw new Error('地址限 1~40 个小写字母、数字或短横线，首尾不能是短横线')
    return slug
  }

  function normalizePageTitle(input: string) {
    return input.trim().slice(0, MAX_PAGE_TITLE_LENGTH)
  }

  function getPageLabel(slug: string) {
    const title = opts.settings.value.pages?.[slug]?.title
    if (typeof title === 'string' && title.trim().length) return `${title.trim()} /${slug}`
    return `/${slug}`
  }

  function getPageIncomingReferences(slug: string) {
    if (!slug || !opts.settings.value.pages?.[slug]) {
      return { count: 0, sources: [] as string[] }
    }
    const refs = [...pageReferences(opts.settings.value)].filter(
      (link) => link.pageKey !== slug && link.target === slug,
    )
    const sources = [...new Set(refs.map((link) => (link.pageKey === 'home' ? '主页' : `/${link.pageKey}`)))]
    return { count: refs.length, sources }
  }

  function cloneProjectWithNewIds(project: BlockPageProject): BlockPageProject {
    const copied = deepCloneJson(project)
    copied.blocks = copied.blocks.map((b) => cloneBlockNode(b))
    return copied
  }

  function createPage(slugInput: string, mode: UserPageConfig['mode'] = 'block', title = '') {
    const slug = validateAddress(slugInput)
    opts.settings.value.pages ??= {}
    if (Object.keys(opts.settings.value.pages).length >= opts.maxPagesCount)
      throw new Error(`子页面最多只能创建 ${opts.maxPagesCount} 个`)
    if (opts.settings.value.pages[slug]) throw new Error('该页面标识已存在')
    const normalizedTitle = normalizePageTitle(title)
    opts.history.batch(() => {
      if (mode === 'block') {
        opts.settings.value.pages[slug] = { mode: 'block', block: opts.createDefaultProject() }
      } else if (mode === 'contrib') {
        opts.settings.value.pages[slug] = { mode: 'contrib', contrib: { scope: 'global', pageId: '' } }
      } else if (mode === 'custom') {
        opts.settings.value.pages[slug] = { mode, custom: createDefaultCustomPageProps() }
      } else {
        opts.settings.value.pages[slug] = { mode: 'legacy' }
      }
      if (normalizedTitle) opts.settings.value.pages[slug].title = normalizedTitle
      opts.currentKey.value = slug
      opts.clearSelection()
    })
  }

  function setPageTitle(slug: string, titleInput: string) {
    if (!slug) return
    const page = slug === 'home' ? opts.settings.value.home : opts.settings.value.pages?.[slug]
    if (!page) return
    const trimmed = normalizePageTitle(titleInput)
    const current = typeof page.title === 'string' ? page.title.trim() : ''
    if (trimmed === current && (trimmed.length > 0 || page.title === undefined)) return
    opts.history.batch(() => {
      if (!trimmed.length) delete page.title
      else page.title = trimmed
    })
  }

  function setPageNavVisible(slug: string, visible: boolean) {
    if (!slug || slug === 'home') return
    const page = opts.settings.value.pages?.[slug]
    if (!page) return
    if ((page.navVisible !== false) === visible) return
    opts.history.batch(() => {
      page.navVisible = visible
    })
  }

  function reorderPages(visibleSlugs: string[], hiddenSlugs: string[]) {
    const pages = opts.settings.value.pages
    if (!pages) return

    const seen = new Set<string>()
    const nextVisible: string[] = []
    const nextHidden: string[] = []

    for (const slug of visibleSlugs) {
      if (pages[slug] && !seen.has(slug)) {
        seen.add(slug)
        nextVisible.push(slug)
      }
    }
    for (const slug of hiddenSlugs) {
      if (pages[slug] && !seen.has(slug)) {
        seen.add(slug)
        nextHidden.push(slug)
      }
    }
    for (const [slug, config] of Object.entries(pages)) {
      if (seen.has(slug)) continue
      seen.add(slug)
      if (config.navVisible !== false) nextVisible.push(slug)
      else nextHidden.push(slug)
    }

    const updates: Array<{ page: UserPageConfig; visible: boolean; order: number }> = [
      ...nextVisible.map((slug, index) => ({ page: pages[slug], visible: true, order: index })),
      ...nextHidden.map((slug, index) => ({ page: pages[slug], visible: false, order: index })),
    ]

    const changed = updates.some(
      ({ page, visible, order }) => (page.navVisible !== false) !== visible || (page.navOrder ?? 0) !== order,
    )
    if (!changed) return

    opts.history.batch(() => {
      for (const { page, visible, order } of updates) {
        page.navVisible = visible
        page.navOrder = order
      }
    })
  }

  function removePage(slug: string) {
    if (!opts.settings.value.pages?.[slug]) return
    const refs = getPageIncomingReferences(slug)
    if (refs.count) {
      throw new Error(`${refs.sources.join('、')} 还有 ${refs.count} 处链接指向 /${slug}，请先修改链接`)
    }
    opts.history.batch(() => {
      delete opts.settings.value.pages[slug]
      if (opts.currentKey.value === slug) opts.currentKey.value = 'home'
      opts.clearSelection()
    })
  }

  function renamePage(from: string, toInput: string) {
    if (!from || from === 'home') return
    const to = validateAddress(toInput)
    if (from === to) return
    opts.settings.value.pages ??= {}
    const src = opts.settings.value.pages[from]
    if (!src) return
    if (opts.settings.value.pages[to]) throw new Error('该 slug 已存在')
    opts.history.batch(() => {
      for (const link of pageReferences(opts.settings.value)) {
        if (link.target === from) link.action.page = to
      }
      opts.settings.value.pages[to] = src
      delete opts.settings.value.pages[from]
      if (opts.currentKey.value === from) opts.currentKey.value = to
      opts.clearSelection()
    })
  }

  function duplicatePage(from: string, toInput: string, titleInput?: string) {
    if (!from || from === 'home') return
    const to = validateAddress(toInput)
    if (from === to) throw new Error('新地址不能与原地址相同')
    opts.settings.value.pages ??= {}
    if (Object.keys(opts.settings.value.pages).length >= opts.maxPagesCount)
      throw new Error(`子页面最多只能创建 ${opts.maxPagesCount} 个`)
    const src = opts.settings.value.pages[from]
    if (!src) return
    if (opts.settings.value.pages[to]) throw new Error('该 slug 已存在')

    const copied = deepCloneJson(src)
    if (copied.mode === 'block' && copied.block) copied.block = cloneProjectWithNewIds(copied.block)
    if (titleInput !== undefined) {
      const normalizedTitle = normalizePageTitle(titleInput)
      if (normalizedTitle) copied.title = normalizedTitle
      else delete copied.title
    }

    opts.history.batch(() => {
      opts.settings.value.pages[to] = copied
      opts.currentKey.value = to
      opts.clearSelection()
    })
  }

  return {
    getPageLabel,
    getPageIncomingReferences,
    createPage,
    setPageTitle,
    setPageNavVisible,
    reorderPages,
    removePage,
    renamePage,
    duplicatePage,
  }
}
