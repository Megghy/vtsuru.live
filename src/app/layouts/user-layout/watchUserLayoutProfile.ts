import { watch } from 'vue'
import type { Ref } from 'vue'
import { useRoute } from 'vue-router'

import type { ResponseUserInfo } from '@/api/generated/model'
import {
  fetchBiliProfile,
  fetchPublicUserInfo,
  fetchUserPagesPreviewByToken,
  fetchUserPagesSettingsByUserId,
} from '@/domains/user-page/api'
import { reportPublicPageError } from '@/domains/user-page/runtime/observability'
import { recordPageDebugError } from '@/domains/user-page/runtime/pageDebug'
import {
  preloadUserPageBackground,
  preloadUserPageRenderer,
  resolveTargetUserPageMode,
} from '@/domains/user-page/runtime/preloadRenderer'
import type { BiliProfile, BiliProfileStatus, UserPagesSettings } from '@/domains/user-page/types'
export function watchUserLayoutProfile({
  route,
  userInfo,
  userPagesSettings,
  biliUserInfo,
  biliProfileStatus,
  loadStatus,
  loadError,
  isPreview,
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
  isPreview: Ref<boolean>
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
    // 拿到基础用户信息后立即并行拉取 B 站资料与粉丝名片，避免串行等待页面配置
    void requestBiliUserData(fetchedUserInfo, signal)
    void loadFanCardConfig(fetchedUserInfo.id)

    const rawPreviewToken = route.query.previewToken
    const previewToken = typeof rawPreviewToken === 'string' && rawPreviewToken.trim() ? rawPreviewToken.trim() : null
    isPreview.value = Boolean(previewToken)

    let resolvedSettings: UserPagesSettings | null
    try {
      resolvedSettings = previewToken
        ? await fetchUserPagesPreviewByToken(fetchedUserInfo.id, previewToken, { signal })
        : await fetchUserPagesSettingsByUserId(fetchedUserInfo.id, { signal })
    } catch (cause) {
      if (signal.aborted) return
      reportPublicPageError(cause, 'settings')
      const err = cause instanceof Error ? cause : new Error(String(cause))
      recordPageDebugError('load', 'settings', err.message)
      loadError.value = err
      loadStatus.value = 'error'
      return
    }
    if (signal.aborted) return

    // 在进入 ready 揭幕前并发预加载异步渲染器与背景图，消除壳层切换后的二次白屏
    const routeName = route.name?.toString()
    const rawSlug = route.params.pageSlug
    const pageSlug = typeof rawSlug === 'string' && rawSlug.length ? rawSlug : undefined
    const targetMode = resolveTargetUserPageMode(resolvedSettings, routeName, pageSlug)
    await Promise.all([
      preloadUserPageRenderer(targetMode),
      preloadUserPageBackground(resolvedSettings, routeName, pageSlug),
    ])
    if (signal.aborted) return

    // 原子提交配置、导航与 ready 状态，使主题、壳层与页面内容在同一次揭幕中齐步呈现
    userPagesSettings.value = resolvedSettings
    updateMenuOptions()
    loadStatus.value = 'ready'
  }

  watch(
    [() => route.params.id, () => route.query.previewToken, () => reloadVersion.value],
    ([userId], _, onCleanup) => {
      const controller = new AbortController()
      onCleanup(() => controller.abort())
      void loadPublicUser(userId, controller.signal)
    },
    { immediate: true },
  )
}
