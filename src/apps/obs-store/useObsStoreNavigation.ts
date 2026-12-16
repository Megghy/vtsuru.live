import type { RouteLocationRaw } from 'vue-router'
import { useRouter } from 'vue-router'

import { isLoggedIn } from '@/api/account'
import { getObsComponentById } from '@/apps/obs-store/registry'

export function resolveObsStoreRoute(componentId?: string, loggedIn = isLoggedIn.value): RouteLocationRaw {
  if (loggedIn && componentId) {
    const standaloneRouteName = getObsComponentById(componentId)?.standaloneRouteName
    if (standaloneRouteName) {
      return { name: standaloneRouteName }
    }
  }
  return {
    name: loggedIn ? 'manage-obsStore' : 'obs-store-index',
    query: componentId ? { component: componentId } : undefined,
  }
}

export function useObsStoreNavigation() {
  const router = useRouter()

  function openObsStore(componentId?: string) {
    return router.push(resolveObsStoreRoute(componentId))
  }

  return {
    resolveObsStoreRoute,
    openObsStore,
  }
}
