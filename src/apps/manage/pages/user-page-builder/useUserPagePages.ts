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

export function useUserPagePages(opts: UseUserPagePagesOptions) {
  function validateAddress(input: string) {
    const slug = input.trim()
    if (slug === 'home') throw new Error('home 是主页保留地址，请换一个地址')
    if (!/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(slug))
      throw new Error('地址限 1~40 个小写字母、数字或短横线，首尾不能是短横线')
    return slug
  }

  function getPageLabel(slug: string) {
    const title = opts.settings.value.pages?.[slug]?.title
    if (typeof title === 'string' && title.trim().length) return `${title.trim()} /${slug}`
    return `/${slug}`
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
      if (title.trim()) opts.settings.value.pages[slug].title = title.trim()
      opts.currentKey.value = slug
      opts.clearSelection()
    })
  }
  function removePage(slug: string) {
    if (!opts.settings.value.pages?.[slug]) return
    const refs = [...pageReferences(opts.settings.value)].filter(
      (link) => link.pageKey !== slug && link.target === slug,
    )
    if (refs.length) {
      const sources = [...new Set(refs.map((link) => (link.pageKey === 'home' ? '主页' : '/' + link.pageKey)))]
      throw new Error(sources.join('、') + ' 还有 ' + refs.length + ' 处链接指向 /' + slug + '，请先修改链接')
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

  function duplicatePage(from: string, toInput: string) {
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

    opts.history.batch(() => {
      opts.settings.value.pages[to] = copied
      opts.currentKey.value = to
      opts.clearSelection()
    })
  }

  return {
    getPageLabel,
    createPage,
    removePage,
    renamePage,
    duplicatePage,
  }
}
