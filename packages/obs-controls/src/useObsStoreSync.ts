import { normalizeObsStoreUserId } from '@vtsuru/shared'
import { useMemo, useSyncExternalStore } from 'react'

import {
  attachObsStoreSession,
  createObsStoreScope,
  getObsStoreSession,
  initialObsStoreState,
  type ObsStoreSyncController,
} from './obsStoreSession'

const CHANNEL_RE = /^[a-zA-Z0-9_-]{1,64}$/

export function isValidObsChannel(raw: string): boolean {
  return CHANNEL_RE.test(raw.trim())
}

export function normalizeObsChannel(raw: string): string {
  return isValidObsChannel(raw) ? raw.trim() : 'default'
}

export function buildObsSourceUrl(
  widgetId: string,
  userId: string,
  channel: string,
  extraParams?: Record<string, string | number | boolean | undefined>,
): string {
  const url = new URL(
    `/obs-store/${widgetId}`,
    typeof window === 'undefined' ? 'https://vtsuru.live' : window.location.origin,
  )
  for (const [key, value] of Object.entries({ id: userId, channel, ...extraParams })) {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
  }
  return url.href
}

export function useObsStoreSync({
  widgetId,
  userId,
  channel,
  isDemoMode,
}: {
  widgetId: string
  userId: string
  channel: string
  isDemoMode: boolean
}): ObsStoreSyncController {
  const scope = useMemo(
    () =>
      createObsStoreScope(
        normalizeObsStoreUserId(userId),
        widgetId.trim().toLowerCase(),
        normalizeObsChannel(channel),
        isDemoMode,
      ),
    [userId, widgetId, channel, isDemoMode],
  )

  const { subscribe, getSnapshot, actions } = useMemo(() => {
    const initialState = initialObsStoreState(scope)
    return {
      subscribe(listener: () => void) {
        const { session, release } = attachObsStoreSession(scope)
        const unsubscribe = session.store.subscribe(listener)
        return () => {
          unsubscribe()
          release()
        }
      },
      getSnapshot: () => getObsStoreSession(scope)?.store.getState() ?? initialState,
      actions: {
        updateLocal: (update) => getObsStoreSession(scope)?.updateLocal(update),
        async pushState(state, silent) {
          await getObsStoreSession(scope)?.pushState(state, silent)
        },
        async pushPatch(patch, silent) {
          await getObsStoreSession(scope)?.pushPatch(patch, silent)
        },
        async refreshState() {
          await getObsStoreSession(scope)?.refreshState()
        },
        async resetDefault() {
          await getObsStoreSession(scope)?.resetDefault()
        },
        sendAction: (action) => getObsStoreSession(scope)?.sendAction(action),
      } satisfies Pick<
        ObsStoreSyncController,
        'updateLocal' | 'pushState' | 'pushPatch' | 'resetDefault' | 'refreshState' | 'sendAction'
      >,
    }
  }, [scope])

  return { ...useSyncExternalStore(subscribe, getSnapshot, getSnapshot), ...actions }
}
