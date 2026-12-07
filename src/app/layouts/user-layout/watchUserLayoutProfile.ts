import { watch } from 'vue'
import type { Ref } from 'vue'
import { useRoute } from 'vue-router'

import type { ResponseUserInfo } from '@/api/generated/model'
import { fetchBiliProfile, fetchPublicUserInfo, fetchUserPagesSettingsByUserId } from '@/domains/user-page/api'
import { consumeDraftPreview } from '@/domains/user-page/runtime/draftPreview'
import { reportPublicPageError } from '@/domains/user-page/runtime/observability'
import type { BiliProfile, BiliProfileStatus, UserPagesSettings } from '@/domains/user-page/types'
export function watchUserLayoutProfile({
  route,
  userInfo,
  userPagesSettings,
  biliUserInfo,
  biliProfileStatus,
  loadStatus,
  loadError,
  reloadVersion,
  clearMenuOptions,
  updateMenuOptions,
  loadFanCardConfig,
}: {
  route: ReturnType<typeof useRoute>
  userInfo: Ref<ResponseUserInfo | null>
  userPagesSettings: Ref<UserPagesSettings | null>
  biliUserInfo: Ref<BiliProfile | null>
  biliProfileStatus: Ref<BiliProfileStatus>
  loadStatus: Ref<'idle' | 'loading' | 'not-found' | 'error' | 'ready'>
  loadError: Ref<Error | null>
  reloadVersion: Ref<number>
  clearMenuOptions: () => void
  updateMenuOptions: () => void
  loadFanCardConfig: (streamerId: number) => Promise<void>
}) {
  async function requestBiliUserData(user: ResponseUserInfo, signal: AbortSignal) {
    if (!user.biliId) {
      biliProfileStatus.value = 'empty'
      return
    }
    biliProfileStatus.value = 'loading'
    try {
      const profile = await fetchBiliProfile(user.biliId, signal)
      if (signal.aborted) return
      if (profile) {
        biliUserInfo.value = profile
        biliProfileStatus.value = 'ready'
      } else {
        biliUserInfo.value = null
        biliProfileStatus.value = 'empty'
      }
    } catch (cause) {
      if (!signal.aborted) {
        biliProfileStatus.value = 'error'
        reportPublicPageError(cause, 'bili-profile')
      }
    }
  }

  async function loadPublicUser(userId: string | string[] | undefined, signal: AbortSignal) {
    loadStatus.value = 'loading'
    loadError.value = null
    userInfo.value = null
    userPagesSettings.value = null
    biliUserInfo.value = null
    biliProfileStatus.value = 'idle'
    clearMenuOptions()

    if (!userId || Array.isArray(userId)) {
      loadStatus.value = 'not-found'
      return
    }

    let fetchedUserInfo: ResponseUserInfo | undefined
    try {
      fetchedUserInfo = (await fetchPublicUserInfo(userId, { signal })) ?? undefined
    } catch (cause) {
      if (signal.aborted) return
      reportPublicPageError(cause, 'user')
      loadError.value = cause instanceof Error ? cause : new Error(String(cause))
      loadStatus.value = 'error'
      return
    }
    if (signal.aborted) return
    if (!fetchedUserInfo) {
      loadStatus.value = 'not-found'
      return
    }

    userInfo.value = fetchedUserInfo
    try {
      userPagesSettings.value =
        consumeDraftPreview(route.query.draftPreview, fetchedUserInfo.id) ??
        (await fetchUserPagesSettingsByUserId(fetchedUserInfo.id, { signal }))
    } catch (cause) {
      if (signal.aborted) return
      reportPublicPageError(cause, 'settings')
      loadError.value = cause instanceof Error ? cause : new Error(String(cause))
      loadStatus.value = 'error'
      return
    }
    if (signal.aborted) return

    updateMenuOptions()
    loadStatus.value = 'ready'
    void requestBiliUserData(fetchedUserInfo, signal)
    void loadFanCardConfig(fetchedUserInfo.id)
  }

  watch(
    [() => route.params.id, () => route.query.draftPreview, () => reloadVersion.value],
    ([userId], _, onCleanup) => {
      const controller = new AbortController()
      onCleanup(() => controller.abort())
      void loadPublicUser(userId, controller.signal)
    },
    { immediate: true },
  )
}
