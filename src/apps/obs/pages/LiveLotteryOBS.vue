<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

import { useAccount } from '@/api/account'
import { getApiLotteryLiveGetUsers } from '@/api/generated/lottery/lottery'
import type { LiveLotteryUserInfo, UpdateLiveLotteryUsersModel } from '@/api/generated/model'
import { LiveLotteryTypes } from '@/api/generated/model'
import ObsLotteryRenderer from '@/apps/obs/components/lottery/ObsLotteryRenderer.vue'
import { useObsRealtimeSync } from '@/apps/obs/composables/useObsRealtimeSync'
import type {
  ObsLayoutVariant,
  ObsLotteryContentConfig,
  ObsWidgetConfig,
} from '@/apps/obs/core/obsWidgetConfig'
import { useObsWidgetRuntimeConfig } from '@/apps/obs/core/useObsWidgetConfig'
import type { LotteryObsMode, LotteryObsStyle } from '@/apps/open-live/components/lottery/lotteryUtils'
import { firstQueryValue, parsePositiveId } from '@/shared/obs/obsUrl'

const props = withDefaults(
  defineProps<{
    code?: string
    id?: number | string | null
    active?: boolean
    visible?: boolean
    themeStyle?: LotteryObsStyle | string
    mode?: LotteryObsMode | string
    profile?: string
    previewConfig?: ObsWidgetConfig<ObsLotteryContentConfig>
    borderRadiusOverride?: number
    disableShadow?: boolean
    demoMode?: boolean
    demoState?: 'waiting' | 'drawing' | 'result'
  }>(),
  { active: true, visible: true, demoState: 'result' },
)

const route = useRoute()
const account = useAccount()

const currentId = computed(() => parsePositiveId(props.id ?? route.query.id))
const currentCode = computed(() => firstQueryValue(props.code ?? route.query.code).trim())
const targetUserId = computed(() => currentId.value || (account.value.id > 0 ? String(account.value.id) : ''))

const lotteryTopic = computed(() => {
  if (currentId.value) return `obs:display:lottery:id:${currentId.value}`
  if (currentCode.value) return `obs:display:lottery:code:${currentCode.value}`
  if (account.value.id > 0) return `obs:display:lottery:id:${account.value.id}`
  return ''
})

const validModeOverride = computed<ObsLayoutVariant | undefined>(() => {
  const m = firstQueryValue(props.mode ?? route.query.mode).trim().toLowerCase()
  if (m === 'card' || m === 'banner' || m === 'compact' || m === 'grid') return m
  return undefined
})

const { config } = useObsWidgetRuntimeConfig<ObsLotteryContentConfig>({
  moduleId: 'live-lottery',
  userId: targetUserId,
  defaultPresetId: 'glass-dark',
  previewConfig: () => props.previewConfig,
  overrides: () => ({
    profile: props.profile,
    style: props.themeStyle,
    variant: validModeOverride.value,
    borderRadiusOverride: props.borderRadiusOverride,
    disableShadow: props.disableShadow,
  }),
})

const result = ref<UpdateLiveLotteryUsersModel>({
  users: [],
  resultUsers: [],
  type: LiveLotteryTypes.Waiting,
})

async function refreshUsers() {
  if (!currentId.value && !currentCode.value) return
  try {
    const data = await getApiLotteryLiveGetUsers({
      ...(currentId.value ? { id: Number(currentId.value) } : {}),
      ...(currentCode.value ? { code: currentCode.value } : {}),
    })
    if (data.code === 200 && data.data) {
      result.value = data.data
    }
  } catch (err) {
    console.error('[LiveLotteryOBS] 获取抽奖数据失败:', err)
  }
}

const { on } = useObsRealtimeSync({
  topic: lotteryTopic,
  active: () => props.active,
  visible: () => props.visible,
  onSync: refreshUsers,
})
on<UpdateLiveLotteryUsersModel>('Updated', (payload) => {
  if (payload) {
    result.value = payload
  }
})

const DEMO_USERS: LiveLotteryUserInfo[] = [
  { uId: 101, openId: 'd1', name: '星野观测站', avatar: '', guard_level: 3, fans_medal_level: 16, fans_medal_name: '星屑', fans_medal_wearing_status: true },
  { uId: 102, openId: 'd2', name: '白露未晞', avatar: '', guard_level: 0, fans_medal_level: 12, fans_medal_name: '小行星', fans_medal_wearing_status: true },
  { uId: 103, openId: 'd3', name: '小橘子', avatar: '', guard_level: 0, fans_medal_level: 8, fans_medal_name: '星屑', fans_medal_wearing_status: true },
  { uId: 104, openId: 'd4', name: '云端守望', avatar: '', guard_level: 2, fans_medal_level: 21, fans_medal_name: '星屑', fans_medal_wearing_status: true },
]

const isDemoMode = computed(
  () => Boolean(props.demoMode) || ['1', 'true'].includes(firstQueryValue(route.query.demoMode).trim().toLowerCase()),
)
const resolvedDemoState = computed<'waiting' | 'drawing' | 'result'>(() => {
  const queryState = firstQueryValue(route.query.demoState).trim().toLowerCase()
  const raw = props.demoMode ? props.demoState : queryState || props.demoState
  if (raw === 'waiting' || raw === 'drawing' || raw === 'result') return raw
  return 'result'
})

const resolvedUsers = computed(() => (isDemoMode.value ? DEMO_USERS : (result.value.users ?? [])))
const resolvedResults = computed(() => (isDemoMode.value ? DEMO_USERS.slice(0, 3) : (result.value.resultUsers ?? [])))
const resolvedType = computed<LiveLotteryTypes>(() => {
  if (!isDemoMode.value) return result.value.type
  if (resolvedDemoState.value === 'drawing') return LiveLotteryTypes.Drawing
  if (resolvedDemoState.value === 'waiting') return LiveLotteryTypes.Waiting
  return LiveLotteryTypes.Result
})

const shouldHide = computed(() => {
  if (props.id !== undefined || props.previewConfig || isDemoMode.value) return false
  return (
    config.value.appearance.layout.hideWhenEmpty &&
    resolvedType.value === LiveLotteryTypes.Waiting &&
    resolvedUsers.value.length === 0
  )
})
</script>

<template>
  <ObsLotteryRenderer
    :appearance="config.appearance"
    :content="config.content"
    :users="resolvedUsers"
    :result-users="resolvedResults"
    :lottery-type="resolvedType"
    :hidden="shouldHide"
    v-bind="$attrs"
  />
</template>
