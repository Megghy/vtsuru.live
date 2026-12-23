import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'

import {
  type BiliSpaceDynamicItem,
  type BiliSpaceVideoItem,
  fetchBiliSpaceDynamics,
  fetchBiliSpaceVideos,
} from '@/api/bili-extra'
import {
  FunctionTypes,
  type ResponseQAInfo,
  type ResponseScheduleDayModel,
  type ResponseScheduleModel,
  type ResponseSongModel,
  type ResponseUserInfo,
  type ResponseVideoCollectModel,
} from '@/api/generated/model'
import { getApiQaGetPublic } from '@/api/generated/qa/qa'
import { getApiScheduleGet } from '@/api/generated/schedule/schedule'
import { type PublicChannelProfile, fetchPublicChannelProfile } from '@/api/publicStats'
import { fetchPublicActiveVideoCollect, fetchPublicSongList } from '@/domains/user-page/api'
import {
  getEnabledUserFunctions,
  isUserFeatureEnabled,
  USER_FEATURE_DEFINITIONS,
  type UserFeatureDefinition,
} from '@/domains/user-page/featureNavigation'

import type { IndexAutoSectionKey } from './indexAutoSections'

export interface IndexSchedulePreviewItem {
  key: string
  dayIndex: number
  dayLabel: string
  title: string
  tag: string
  tagColor: string
  time: string
  isToday: boolean
}

export interface IndexAutoFeedState {
  loading: Ref<boolean>
  channelProfile: Ref<PublicChannelProfile | null>
  spaceVideos: Ref<BiliSpaceVideoItem[]>
  spaceDynamics: Ref<BiliSpaceDynamicItem[]>
  scheduleItems: Ref<IndexSchedulePreviewItem[]>
  songTotal: Ref<number>
  songPreview: Ref<ResponseSongModel[]>
  publicQAs: Ref<ResponseQAInfo[]>
  activeVideoCollects: Ref<ResponseVideoCollectModel[]>
  enabledFeatures: Ref<UserFeatureDefinition[]>
  hasLiveRoom: Ref<boolean>
  hasAutoContent: Ref<boolean>
}

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const

function extractCurrentWeekSchedule(weeks: ResponseScheduleModel[]): IndexSchedulePreviewItem[] {
  const firstWeek = weeks[0]
  if (!firstWeek || !Array.isArray(firstWeek.days)) return []
  const todayIndex = (new Date().getDay() || 7) - 1
  return firstWeek.days.flatMap((items, dayIndex) => {
    const list: ResponseScheduleDayModel[] = Array.isArray(items) ? items : []
    return list.flatMap((item, itemIndex) => {
      const title = typeof item.title === 'string' ? item.title.trim() : ''
      const tag = typeof item.tag === 'string' ? item.tag.trim() : ''
      const time = typeof item.time === 'string' ? item.time.trim() : ''
      const tagColor = typeof item.tagColor === 'string' ? item.tagColor.trim() : ''
      if (!title && !tag && !time) return []
      return [
        {
          key: `${firstWeek.year}-${firstWeek.week}-${dayIndex}-${itemIndex}`,
          dayIndex,
          dayLabel: WEEKDAY_LABELS[dayIndex] ?? '',
          title: title || tag,
          tag,
          tagColor,
          time,
          isToday: dayIndex === todayIndex,
        },
      ]
    })
  })
}

export function useIndexAutoFeed(
  userInfoRef: () => ResponseUserInfo | undefined,
  hiddenSectionsRef: () => ReadonlySet<IndexAutoSectionKey>,
  readyRef: () => boolean,
): IndexAutoFeedState {
  const loading = ref(false)
  const channelProfile = ref<PublicChannelProfile | null>(null)
  const spaceVideos = ref<BiliSpaceVideoItem[]>([])
  const spaceDynamics = ref<BiliSpaceDynamicItem[]>([])
  const scheduleItems = ref<IndexSchedulePreviewItem[]>([])
  const songTotal = ref(0)
  const songPreview = ref<ResponseSongModel[]>([])
  const publicQAs = ref<ResponseQAInfo[]>([])
  const activeVideoCollects = ref<ResponseVideoCollectModel[]>([])

  const enabledFunctionSet = computed(() => getEnabledUserFunctions(userInfoRef()))

  const enabledFeatures = computed<UserFeatureDefinition[]>(() =>
    USER_FEATURE_DEFINITIONS.filter(
      (feature) => feature.key !== 'forum' && isUserFeatureEnabled(feature, enabledFunctionSet.value),
    ),
  )

  const hasLiveRoom = computed(() => {
    const user = userInfoRef()
    if (!user?.isBiliVerified) return false
    return Boolean(user.biliRoomId || user.streamerInfo?.roomId)
  })

  const hasAutoContent = computed(() => {
    const hidden = hiddenSectionsRef()
    const showLive = !hidden.has('liveStatus') && hasLiveRoom.value
    const showRecentLives = !hidden.has('recentLives') && (channelProfile.value?.recentLives.length ?? 0) > 0
    const showVideos = !hidden.has('spaceVideos') && spaceVideos.value.length > 0
    const showDynamics = !hidden.has('spaceDynamics') && spaceDynamics.value.length > 0
    const showFeatures =
      !hidden.has('features') &&
      (scheduleItems.value.length > 0 ||
        songPreview.value.length > 0 ||
        publicQAs.value.length > 0 ||
        activeVideoCollects.value.length > 0 ||
        enabledFeatures.value.length > 0)

    return showLive || showRecentLives || showVideos || showDynamics || showFeatures
  })

  let requestSeq = 0
  let controller: AbortController | null = null

  function resetData() {
    channelProfile.value = null
    spaceVideos.value = []
    spaceDynamics.value = []
    scheduleItems.value = []
    songTotal.value = 0
    songPreview.value = []
    publicQAs.value = []
    activeVideoCollects.value = []
  }

  async function loadAll(user: ResponseUserInfo | undefined) {
    controller?.abort()
    controller = null
    const seq = ++requestSeq
    resetData()

    if (!user?.id || !readyRef()) {
      loading.value = false
      return
    }

    const hidden = hiddenSectionsRef()
    const abortController = new AbortController()
    controller = abortController
    const { signal } = abortController
    loading.value = true

    const enabled = getEnabledUserFunctions(user)
    const tasks: Promise<void>[] = []

    const needChannelProfile =
      user.isBiliVerified && (!hidden.has('stats') || !hidden.has('liveStatus') || !hidden.has('recentLives'))
    if (needChannelProfile) {
      tasks.push(
        fetchPublicChannelProfile(user.id, 6, signal).then((profile) => {
          if (seq === requestSeq) channelProfile.value = profile
        }),
      )
    }

    if (user.biliId && user.biliId > 0) {
      if (!hidden.has('spaceVideos')) {
        tasks.push(
          fetchBiliSpaceVideos(user.biliId, { page: 1, pageSize: 6 }, signal).then((items) => {
            if (seq === requestSeq) spaceVideos.value = items
          }),
        )
      }
      if (!hidden.has('spaceDynamics')) {
        tasks.push(
          fetchBiliSpaceDynamics(user.biliId, 5, signal).then((items) => {
            if (seq === requestSeq) spaceDynamics.value = items
          }),
        )
      }
    }

    if (!hidden.has('features')) {
      if (enabled.has(FunctionTypes.Schedule)) {
        tasks.push(
          getApiScheduleGet({ id: String(user.id) }, { signal }).then((resp) => {
            if (seq !== requestSeq || resp.code !== 200 || !Array.isArray(resp.data)) return
            scheduleItems.value = extractCurrentWeekSchedule(resp.data)
          }),
        )
      }

      if (enabled.has(FunctionTypes.SongList)) {
        tasks.push(
          fetchPublicSongList(user.id, { signal }).then((songs) => {
            if (seq !== requestSeq) return
            const active = songs.filter((song) => !song.isDisabled)
            songTotal.value = active.length
            songPreview.value = active.slice(0, 8)
          }),
        )
      }

      if (enabled.has(FunctionTypes.QuestionBox) && user.extra?.showQuestionBoxPublicReplies) {
        tasks.push(
          getApiQaGetPublic({ id: String(user.id) }, { signal }).then((resp) => {
            if (seq !== requestSeq || resp.code !== 200 || !Array.isArray(resp.data)) return
            publicQAs.value = resp.data.filter((qa) => Boolean(qa.answer?.message?.trim())).slice(0, 3)
          }),
        )
      }

      if (enabled.has(FunctionTypes.VideoCollect)) {
        tasks.push(
          fetchPublicActiveVideoCollect(user.id, { signal }).then((collects) => {
            if (seq === requestSeq) activeVideoCollects.value = collects.slice(0, 3)
          }),
        )
      }
    }

    await Promise.allSettled(tasks)
    if (seq === requestSeq) loading.value = false
  }

  watch(
    [
      () => readyRef(),
      () => userInfoRef()?.id,
      () => userInfoRef()?.biliId,
      () => userInfoRef()?.isBiliVerified,
      () => userInfoRef()?.extra?.showQuestionBoxPublicReplies,
      () => userInfoRef()?.extra?.enableFunctions?.join(','),
      () => Array.from(hiddenSectionsRef()).toSorted().join(','),
    ],
    () => {
      void loadAll(userInfoRef())
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    controller?.abort()
    controller = null
  })

  return {
    loading,
    channelProfile,
    spaceVideos,
    spaceDynamics,
    scheduleItems,
    songTotal,
    songPreview,
    publicQAs,
    activeVideoCollects,
    enabledFeatures,
    hasLiveRoom,
    hasAutoContent,
  }
}
