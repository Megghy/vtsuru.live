import { computed } from 'vue'

import type { UserPageNavIconId } from '@/domains/user-page/pageIcons'
import type { UserPageConfig } from '@/domains/user-page/types'

import type { UserPageEditor } from './useUserPageEditor'

export interface PageEntry {
  slug: string
  navVisible: boolean
  navOrder: number
  title: string
  rawTitle: string
  navIcon?: UserPageNavIconId
  mode: UserPageConfig['mode']
}

export function usePageEntries(editor: UserPageEditor) {
  const pageEntries = computed<PageEntry[]>(() =>
    Object.entries(editor.settings.value.pages ?? {})
      .map(([slug, config]) => ({
        slug,
        navVisible: config.navVisible !== false,
        navOrder: config.navOrder ?? 0,
        title: editor.getPageLabel(slug),
        rawTitle: typeof config.title === 'string' ? config.title.trim() : '',
        navIcon: config.navIcon,
        mode: config.mode,
      }))
      .toSorted((a, b) => a.navOrder - b.navOrder || a.slug.localeCompare(b.slug)),
  )

  const pageIssueCounts = computed(() => {
    const counts = new Map<string, number>()
    for (const issue of editor.liveValidationIssues.value) {
      if (issue.scope === 'settings') continue
      const key = issue.pageKey || 'home'
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return counts
  })

  return {
    pageEntries,
    visiblePages: computed(() => pageEntries.value.filter((page) => page.navVisible)),
    hiddenPages: computed(() => pageEntries.value.filter((page) => !page.navVisible)),
    pageIssueCounts,
  }
}
