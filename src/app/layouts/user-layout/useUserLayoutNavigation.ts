import { House as Home } from 'lucide-vue-next'
import { computed, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import { useRoute } from 'vue-router'

import type { ResponseUserInfo } from '@/api/generated/model'
import {
  getEnabledUserFunctions,
  isUserFeatureEnabled,
  USER_FEATURE_DEFINITIONS,
} from '@/domains/user-page/featureNavigation'
import { resolveUserPageNavIcon } from '@/domains/user-page/pageIcons'
import { resolveUserPageNavLabel } from '@/domains/user-page/pageTitle'
import type { UserPagesSettings } from '@/domains/user-page/types'
export function useUserLayoutNavigation(
  route: ReturnType<typeof useRoute>,
  userInfo: Ref<ResponseUserInfo | null>,
  userPagesSettings: Ref<UserPagesSettings | null>,
) {
  type UserNavItem = {
    key: string
    label: string
    icon: any
    to?: any
    disabled?: boolean
    disabledReason?: string
  }

  type UserNavGroup = {
    key: string
    label: string
    items: UserNavItem[]
  }

  const navGroups = shallowRef<UserNavGroup[]>([])
  const activeMenuKey = computed(() => {
    const name = route.name?.toString()
    if (name === 'user-page') {
      const slug = route.params.pageSlug
      if (typeof slug === 'string' && slug.length) return `user-page:${slug}`
    }
    return name
  })

  function resolvePreviewQuery() {
    const token = route.query.previewToken
    return typeof token === 'string' && token.trim() ? { previewToken: token.trim() } : undefined
  }

  function updateMenuOptions() {
    if (!userInfo.value) {
      navGroups.value = []
      return
    }
    const previewQuery = resolvePreviewQuery()
    const baseItems: UserNavItem[] = [
      { label: '主页', key: 'user-index', icon: Home, to: { name: 'user-index', query: previewQuery } },
    ]

    const enabledFunctions = getEnabledUserFunctions(userInfo.value)
    baseItems.push(
      ...USER_FEATURE_DEFINITIONS.filter(
        (feature) => feature.key !== 'forum' && isUserFeatureEnabled(feature, enabledFunctions),
      ).map((feature) => ({
        label: feature.label,
        key: feature.routeName,
        icon: feature.icon,
        to: { name: feature.routeName, query: previewQuery },
      })),
    )

    const pages = userPagesSettings.value?.pages ?? {}
    const pageItems = Object.entries(pages)
      .filter(([, cfg]) => (cfg as any)?.navVisible !== false)
      .map(([slug, cfg]) => ({
        slug,
        title: resolveUserPageNavLabel(slug, cfg),
        order: typeof (cfg as any)?.navOrder === 'number' ? (cfg as any).navOrder : 0,
        icon: resolveUserPageNavIcon((cfg as any)?.navIcon),
      }))
      .toSorted((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
      .map((it) => ({
        label: it.title,
        key: `user-page:${it.slug}`,
        icon: it.icon,
        to: { name: 'user-page', params: { id: route.params.id, pageSlug: it.slug }, query: previewQuery },
      })) as UserNavItem[]

    const groups: UserNavGroup[] = []
    if (baseItems.length) groups.push({ key: 'user-core', label: '导航', items: baseItems })
    if (pageItems.length) groups.push({ key: 'user-pages', label: '页面', items: pageItems })

    navGroups.value = groups
  }

  watch(
    () => route.query.previewToken,
    () => {
      if (userInfo.value) updateMenuOptions()
    },
  )

  return { navGroups, activeMenuKey, updateMenuOptions }
}
