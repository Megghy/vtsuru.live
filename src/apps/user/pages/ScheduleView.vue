<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { DownloadConfig } from '@/api/account'
import type { ResponseBiliLiveReserveModel, ResponseScheduleModel, ResponseUserInfo } from '@/api/generated/model'
import { getApiScheduleBiliReserve, getApiScheduleGet } from '@/api/generated/schedule/schedule'
import type { BiliProfile } from '@/domains/user-page/types'
import { mergeBiliReservesIntoWeeks } from '@/domains/schedule/templates/scheduleTemplateUtils'
import BiliLiveReservePanel from '@/domains/live-reserve/BiliLiveReservePanel.vue'
import ScheduleSubscription from '@/domains/schedule/ScheduleSubscription.vue'
import { SCHEDULE_API_URL } from '@/shared/config'
import { ScheduleTemplateMap } from '@/domains/templates/templates'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { useMessage } from '@/shared/utils'

const props = defineProps<{
  biliInfo: BiliProfile | undefined
  userInfo: ResponseUserInfo | undefined
  template?: string
  fakeData?: ResponseScheduleModel[]
}>()

const message = useMessage()
const currentData = ref<ResponseScheduleModel[]>([])
const currentConfig = ref<Record<string, unknown>>({})
const loadingData = ref(true)
const loadingConfig = ref(true)
const biliReserve = ref<ResponseBiliLiveReserveModel>({
  items: [],
  fetchedAt: 0,
  intervalMinutes: 15,
  syncEnabled: false,
})
const liveRoomUrl = computed(() =>
  props.userInfo?.biliRoomId ? `https://live.bilibili.com/${props.userInfo.biliRoomId}` : undefined,
)
const displayData = computed(() =>
  biliReserve.value.syncEnabled
    ? mergeBiliReservesIntoWeeks(currentData.value, biliReserve.value.items)
    : currentData.value,
)

const route = useRoute()
const componentType = computed(
  () =>
    props.template ??
    (route.query.template as string)?.toLowerCase() ??
    props.userInfo?.extra?.templateTypes.schedule?.toLowerCase() ??
    '',
)
const selectedTemplate = computed(
  () => ScheduleTemplateMap[componentType.value] ?? ScheduleTemplateMap.default ?? ScheduleTemplateMap[''],
)
const isIndependentScheduleTemplate = computed(
  () => !!componentType.value && componentType.value !== 'default' && componentType.value !== 'timegrid',
)
const isLoading = computed(() => loadingData.value || loadingConfig.value)

async function loadSchedule() {
  if (props.fakeData) {
    currentData.value = props.fakeData
    loadingData.value = false
    return
  }

  const userId = props.userInfo?.id
  if (!userId) {
    currentData.value = []
    loadingData.value = false
    return
  }

  loadingData.value = true
  try {
    const response = await getApiScheduleGet({
      id: String(userId),
    })
    if (response.code !== 200) throw new Error(response.message)
    currentData.value = response.data ?? []
  } catch (error) {
    console.error('加载日程失败', error)
    message.error('日程加载失败')
  } finally {
    loadingData.value = false
  }
}

async function loadTemplateConfig() {
  const settingName = selectedTemplate.value.settingName
  const userId = props.userInfo?.id
  if (!settingName || !userId) {
    currentConfig.value = {}
    loadingConfig.value = false
    return
  }

  loadingConfig.value = true
  const result = await DownloadConfig<Record<string, unknown>>(settingName, userId)
  currentConfig.value = result.data ?? {}
  if (result.status === 'error') message.warning('日程模板配置加载失败，已使用模板默认样式')
  loadingConfig.value = false
}

async function loadBiliReserve() {
  if (props.fakeData || !props.userInfo?.id) {
    biliReserve.value = { items: [], fetchedAt: 0, intervalMinutes: 15, syncEnabled: false }
    return
  }
  try {
    const response = await getApiScheduleBiliReserve({
      id: String(props.userInfo.id),
    })
    if (response.code === 200 && response.data) biliReserve.value = response.data
  } catch (error) {
    console.error('加载 B 站预约失败', error)
  }
}

watch(() => [props.userInfo?.id, props.fakeData] as const, loadSchedule, { immediate: true })
watch(() => [props.userInfo?.id, props.fakeData] as const, loadBiliReserve, { immediate: true })
watch(() => [props.userInfo?.id, selectedTemplate.value.settingName] as const, loadTemplateConfig, { immediate: true })
</script>

<template>
  <div class="w-full max-w-[var(--vtsuru-page-max-width,1180px)] mx-auto min-w-0 pb-5 max-[520px]:pb-3">
    <MotionContentSwap :swap-key="isLoading ? 'loading' : 'ready'">
      <PageSkeleton
        v-if="isLoading"
        variant="schedule"
        :count="7"
      />
      <div
        v-else
        class="w-full grid grid-cols-[minmax(0,1fr)] gap-[var(--vtsuru-page-spacing)] min-w-0"
      >
        <div
          v-if="biliReserve.items.length"
          v-reveal="'section'"
          class="min-w-0 empty:hidden"
        >
          <BiliLiveReservePanel
            :items="biliReserve.items"
            :fetched-at="biliReserve.fetchedAt"
            :interval-minutes="biliReserve.intervalMinutes"
            :live-room-url="liveRoomUrl"
          />
        </div>
        <div
          v-reveal="'section'"
          :data-site-template-isolate="isIndependentScheduleTemplate ? 'true' : undefined"
          class="min-w-0"
        >
          <component
            :is="selectedTemplate.component"
            :bili-info="biliInfo"
            :user-info="userInfo"
            :data="displayData"
            v-bind="selectedTemplate.settingName ? { config: currentConfig } : {}"
          />
        </div>
        <ScheduleSubscription
          v-if="userInfo?.id"
          v-reveal="'section'"
          docked
          :url="`${SCHEDULE_API_URL}${userInfo.id}.ics`"
        />
      </div>
    </MotionContentSwap>
  </div>
</template>
