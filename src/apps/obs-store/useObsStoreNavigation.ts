import type { RouteLocationRaw } from 'vue-router'
import { useRouter } from 'vue-router'

import { isLoggedIn } from '@/api/account'

export function resolveObsStoreRoute(componentId?: string, loggedIn = isLoggedIn.value): RouteLocationRaw {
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
