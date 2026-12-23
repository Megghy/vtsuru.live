<script setup lang="ts">
import { getEnabledUserFunctions } from '@/domains/user-page/featureMeta'
import { useAccount } from '@/api/account'
import { FunctionTypes } from '@/api/generated/model'
import { RotateCw, TrendingUp, Undo2, UserPlus, Users } from 'lucide-vue-next'
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import type { PublicQueueSetting, ResponseQueueModel, ResponseUserInfo } from '@/api/generated/model'
import { QueueFrom, QueueSortType, QueueStatus } from '@/api/generated/model'
import {
  getApiQueueGetActiveAndSettings,
  postApiQueueJoinFromWeb,
  postApiQueuePriorityFromWeb,
} from '@/api/generated/queue/queue'
import { postApiQueueCancelFromWeb } from '@/api/queueExtras'
import { useObsRealtimeSync } from '@/domains/obs/useObsRealtimeSync'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Spin } from '@/shared/ui/spin'
import { formatUserError, useMessage } from '@/shared/utils'
import { sortByQueueType } from '@/shared/utils/queue'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'

const LAST_NOTE_STORAGE_KEY = 'vtsuru:queue:lastNote'

const props = defineProps<{
  userInfo: ResponseUserInfo | undefined
}>()
const accountInfo = useAccount()
const isOwner = computed(() => Boolean(props.userInfo?.id && props.userInfo.id === accountInfo.value.id))
const featureEnabled = computed(() => getEnabledUserFunctions(props.userInfo).has(FunctionTypes.Queue))

const message = useMessage()
const biliAuth = useBiliAuth()

const isLoading = ref(Boolean(featureEnabled.value && props.userInfo?.id))
const hasLoaded = ref(false)
const isSubmitting = ref(false)
const prioritizingId = ref<number | null>(null)
const cancellingId = ref<number | null>(null)
const noteContent = ref(
  typeof window !== 'undefined' ? window.localStorage.getItem(LAST_NOTE_STORAGE_KEY) ?? '' : '',
)
const usePriority = ref(false)
const userPoints = ref<number | null>(null)
const isPageActive = ref(true)

const queueList = ref<ResponseQueueModel[]>([])
const settings = ref<PublicQueueSetting | null>(null)
const isInitialLoading = computed(() => isLoading.value && !hasLoaded.value && queueList.value.length === 0)
const isRefreshing = computed(() => isLoading.value && !isInitialLoading.value)

const teamSize = computed(() => Math.max(1, Math.min(20, Math.round(settings.value?.teamSize ?? 1))))
const isTeamMode = computed(() => teamSize.value > 1)

const progressingItems = computed(() => queueList.value.filter((q) => q.status === QueueStatus.Progressing))

const waitingItems = computed(() => {
  const waiting = queueList.value.filter((q) => q.status === QueueStatus.Waiting)
  if (!settings.value) return waiting
  return sortByQueueType(
    waiting,
    settings.value.sortType ?? QueueSortType.TimeFirst,
    settings.value.isReverse ?? false,
    {
      createAt: (item) => item.createAt,
      guardLevel: (item) => item.user?.guard_level,
      price: (item) => item.giftPrice,
      fansMedalLevel: (item) => item.user?.fans_medal_level,
      fansMedalWearing: (item) => item.user?.fans_medal_wearing_status,
      priorityLevel: (item) => item.priorityLevel,
      sortOrder: (item) => item.sortOrder,
      isPinned: (item) => item.isPinned,
    },
  )
})

const waitingCarGroups = computed(() => {
  if (!isTeamMode.value) return []
  const size = teamSize.value
  const groups: Array<{ carNumber: number; startIndex: number; items: ResponseQueueModel[] }> = []
  for (let i = 0; i < waitingItems.value.length; i += size) {
    groups.push({
      carNumber: Math.floor(i / size) + 1,
      startIndex: i,
      items: waitingItems.value.slice(i, i + size),
    })
  }
  return groups
})

function isCurrentViewerEntry(item: ResponseQueueModel) {
  const uid = biliAuth.biliAuth?.userId
  const openId = biliAuth.biliAuth?.openId
  if (uid && item.user?.uid === uid) return true
  if (openId && item.user?.oid === openId) return true
  return false
}

const myWaitingItems = computed(() => {
  if (!biliAuth.isAuthed) return []
  return waitingItems.value
    .map((item, idx) => ({
      item,
      position: idx + 1,
      carNumber: Math.floor(idx / teamSize.value) + 1,
    }))
    .filter((entry) => isCurrentViewerEntry(entry.item))
})

const hasJoined = computed(() => {
  if (!biliAuth.isAuthed) return false
  return queueList.value.some(isCurrentViewerEntry)
})

const basePointCost = computed(() =>
  settings.value?.enablePointJoin ? Math.max(0, settings.value.pointJoinCost ?? 0) : 0,
)
const priorityPointCost = computed(() =>
  settings.value?.allowPointPriority ? Math.max(0, settings.value.pointPriorityCost ?? 0) : 0,
)
const totalJoinCost = computed(() => basePointCost.value + (usePriority.value ? priorityPointCost.value : 0))

const eligibilityHints = computed(() => {
  const s = settings.value
  if (!s) return []
  const list: string[] = []
  if (isTeamMode.value) list.push(`每车 ${teamSize.value} 人组队`)
  const guards: string[] = []
  if (s.needJianzhang) guards.push('舰长')
  if (s.needTidu) guards.push('提督')
  if (s.needZongdu) guards.push('总督')
  if (guards.length) list.push(`大航海: ${guards.join(' / ')}`)
  if ((s.fanMedalMinLevel ?? 0) > 0) list.push(`粉丝牌 ≥ ${s.fanMedalMinLevel} 级`)
  if (basePointCost.value > 0) list.push(`入队消耗 ${basePointCost.value} 积分`)
  if (s.allowPointPriority && priorityPointCost.value > 0) {
    list.push(`积分插队 ${priorityPointCost.value} 积分`)
  }
  if (s.leaveKeyword?.trim()) {
    list.push(`弹幕「${s.leaveKeyword.trim()}」可自助退队`)
  }
  return list
})

let pointsReqSeq = 0
let queueReqSeq = 0

async function refreshUserPoints() {
  const seq = ++pointsReqSeq
  if (!featureEnabled.value || !props.userInfo?.id || !biliAuth.isAuthed) {
    userPoints.value = null
    return
  }
  const pts = await biliAuth.GetSpecificPoint(props.userInfo.id)
  if (seq !== pointsReqSeq) return
  userPoints.value = typeof pts === 'number' ? pts : null
}

async function fetchQueueState() {
  const seq = ++queueReqSeq
  const targetId = featureEnabled.value && props.userInfo?.id
  if (!targetId) {
    isLoading.value = false
    return
  }
  isLoading.value = true
  try {
    const res = await getApiQueueGetActiveAndSettings({ id: targetId })
    if (seq !== queueReqSeq) return
    if (res.code === 200 && res.data) {
      queueList.value = res.data.queue || []
      settings.value = res.data.setting || null
    } else {
      message.error(formatUserError('获取排队状态失败', res.message))
    }
  } catch (err) {
    if (seq !== queueReqSeq) return
    message.error(formatUserError('获取排队状态失败', err))
  } finally {
    if (seq === queueReqSeq) {
      hasLoaded.value = true
      isLoading.value = false
    }
  }
}

async function handleJoinQueue() {
  if (!featureEnabled.value || !props.userInfo?.id) return
  if (!biliAuth.isAuthed) {
    message.warning('请先绑定 B 站账号后再加入排队')
    return
  }

  const trimmedNote = noteContent.value.trim()
  if (trimmedNote && typeof window !== 'undefined') {
    window.localStorage.setItem(LAST_NOTE_STORAGE_KEY, trimmedNote)
  }

  isSubmitting.value = true
  try {
    const res = await postApiQueueJoinFromWeb(
      {
        target: props.userInfo.id,
        usePriority: usePriority.value,
        content: trimmedNote || undefined,
      },
      { headers: Object.fromEntries(await biliAuth.getBiliAuthHeaders()) },
    )
    if (res.code === 200) {
      message.success(usePriority.value ? '已加入排队并使用积分插队' : '加入排队成功')
      usePriority.value = false
      await Promise.all([fetchQueueState(), refreshUserPoints()])
    } else {
      message.error(formatUserError('排队失败', res.message))
    }
  } catch (err) {
    message.error(formatUserError('排队失败', err))
  } finally {
    isSubmitting.value = false
  }
}

async function handlePriority(item: ResponseQueueModel) {
  if (!featureEnabled.value || !props.userInfo?.id) return
  if (!biliAuth.isAuthed) {
    message.warning('请先绑定 B 站账号后再使用积分插队')
    return
  }
  prioritizingId.value = item.id
  try {
    const res = await postApiQueuePriorityFromWeb(
      { target: props.userInfo.id, id: item.id },
      { headers: Object.fromEntries(await biliAuth.getBiliAuthHeaders()) },
    )
    if (res.code === 200) {
      message.success('积分插队成功，已提升排队顺位')
      await Promise.all([fetchQueueState(), refreshUserPoints()])
    } else {
      message.error(formatUserError('插队失败', res.message))
    }
  } catch (err) {
    message.error(formatUserError('插队失败', err))
  } finally {
    prioritizingId.value = null
  }
}

async function handleCancelSelf(item: ResponseQueueModel) {
  if (!featureEnabled.value || !props.userInfo?.id) return
  cancellingId.value = item.id
  try {
    const headers = Object.fromEntries(await biliAuth.getBiliAuthHeaders())
    const res = await postApiQueueCancelFromWeb(
      {
        target: props.userInfo.id,
        id: item.id,
      },
      Object.keys(headers).length > 0 ? { headers } : undefined,
    )
    if (res.code === 200) {
      message.success(
        res.data?.pointRefunded && res.data.refundedAmount > 0
          ? `已撤回排队并退还 ${res.data.refundedAmount} 积分`
          : '已撤回排队',
      )
      await Promise.all([fetchQueueState(), refreshUserPoints()])
    } else {
      message.error(formatUserError('撤回失败', res.message))
    }
  } catch (err) {
    message.error(formatUserError('撤回失败', err))
  } finally {
    cancellingId.value = null
  }
}

function formatFromLabel(from: QueueFrom) {
  if (from === QueueFrom.Web) return '网页排队'
  if (from === QueueFrom.Gift) return '礼物'
  if (from === QueueFrom.SC) return 'SC'
  if (from === QueueFrom.Manual) return '主播添加'
  return '弹幕'
}

const { on: onQueueRealtime } = useObsRealtimeSync({
  topic: () => (props.userInfo?.id ? `obs:display:queue:${props.userInfo.id}` : ''),
  active: () => featureEnabled.value && isPageActive.value,
  visible: () => isPageActive.value,
  onSync: () => {
    void fetchQueueState()
  },
})
onQueueRealtime('Changed', () => {
  void fetchQueueState()
})

watch(
  () => [featureEnabled.value ? props.userInfo?.id : undefined, biliAuth.isAuthed] as const,
  ([nextTargetId], [prevTargetId]) => {
    if (nextTargetId !== prevTargetId) {
      queueList.value = []
      settings.value = null
      hasLoaded.value = false
    }
    void fetchQueueState()
    void refreshUserPoints()
  },
)

onMounted(() => {
  isPageActive.value = true
  void fetchQueueState()
  void refreshUserPoints()
})

onActivated(() => {
  isPageActive.value = true
  void fetchQueueState()
  void refreshUserPoints()
})

onDeactivated(() => {
  isPageActive.value = false
})

onUnmounted(() => {
  isPageActive.value = false
})
</script>

<template>
  <div v-if="!featureEnabled" class="min-w-0 flex flex-col items-center gap-3 py-12 text-muted-foreground">
    <template v-if="userInfo">
      <p>直播排队暂未开放</p>
      <Button v-if="isOwner" as-child variant="outline">
        <RouterLink :to="{ name: 'manage-liveQueue' }">前往后台开启</RouterLink>
      </Button>
    </template>
  </div>
  <div v-else class="max-w-4xl mx-auto space-y-4 py-4 px-2 sm:px-0">
    <Card
      v-reveal="'section'"
      class="shadow-xs"
    >
      <CardHeader class="pb-3 border-b border-border/60">
        <div class="flex-between flex-wrap gap-3">
          <div class="flex items-center gap-2 flex-wrap">
            <Users class="size-5 text-primary" />
            <CardTitle class="text-base">
              {{ userInfo?.name ? `${userInfo.name} 的直播排队` : '直播排队' }}
            </CardTitle>
            <Badge variant="secondary">等待中 {{ waitingItems.length }} 人</Badge>
            <Badge
              v-if="isTeamMode"
              variant="outline"
            >
              每车 {{ teamSize }} 人
            </Badge>
          </div>

          <Button
            variant="outline"
            :loading="isLoading"
            @click="fetchQueueState"
          >
            <RotateCw class="size-4 mr-1" />
            刷新队列
          </Button>
        </div>
      </CardHeader>

      <CardContent class="pt-4 space-y-4">
        <div
          v-if="eligibilityHints.length > 0"
          class="flex flex-wrap items-center gap-1.5"
        >
          <span class="text-xs text-muted-foreground mr-1">当前规则:</span>
          <Badge
            v-for="hint in eligibilityHints"
            :key="hint"
            variant="outline"
          >
            {{ hint }}
          </Badge>
        </div>

        <!-- 网页自助排队表单 -->
        <div
          v-if="settings?.allowFromWeb"
          class="rounded-inner border border-border bg-muted/20 p-3.5 space-y-3"
        >
          <div class="flex-between flex-wrap gap-2 text-xs">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-medium text-foreground">网页自助排队</span>
              <span
                v-if="biliAuth.isAuthed"
                class="text-muted-foreground"
              >
                当前已绑定: <strong class="text-foreground">{{ biliAuth.biliAuth?.name }}</strong>
                <template v-if="userPoints !== null">
                  · 我的积分: <strong class="font-mono text-foreground">{{ userPoints }}</strong>
                </template>
              </span>
              <RouterLink
                v-else
                :to="{ name: 'bili-auth', query: { redirect: $route.fullPath } }"
                class="text-primary underline underline-offset-2"
              >
                绑定 B 站账号以加入排队
              </RouterLink>
            </div>

            <Badge
              v-if="hasJoined"
              variant="success"
            >
              你已在当前队列中
            </Badge>
          </div>

          <div
            v-if="!hasJoined"
            class="space-y-2.5"
          >
            <div class="flex items-center gap-2 flex-wrap">
              <Input
                v-model="noteContent"
                maxlength="100"
                placeholder="填写游戏 ID、大区或位置备注"
                class="flex-1 min-w-52"
                :disabled="!biliAuth.isAuthed"
              />
              <Button
                :loading="isSubmitting"
                :disabled="!biliAuth.isAuthed"
                @click="handleJoinQueue"
              >
                <UserPlus class="size-4 mr-1" />
                {{ totalJoinCost > 0 ? `消耗 ${totalJoinCost} 积分加入` : '加入排队' }}
              </Button>
            </div>

            <label
              v-if="settings.allowPointPriority"
              class="inline-flex items-center gap-2 text-xs cursor-pointer select-none"
            >
              <Checkbox
                v-model:checked="usePriority"
                :disabled="!biliAuth.isAuthed"
              />
              <span>{{
                priorityPointCost > 0
                  ? `同时使用积分插队（+${priorityPointCost} 积分，排在普通队伍前）`
                  : '同时使用积分插队'
              }}</span>
            </label>
          </div>
        </div>

        <Alert
          v-else-if="settings"
          size="sm"
          class="bg-muted/40 border-border/80"
        >
          <AlertDescription class="text-muted-foreground">
            主播暂未开启网页端自助排队，请前往直播间发送弹幕
            <template v-if="settings.keyword">「{{ settings.keyword }}」</template>
            加入排队。
          </AlertDescription>
        </Alert>

        <!-- 我的待排位置、插队与自助撤回 -->
        <div
          v-if="myWaitingItems.length > 0"
          v-reveal="'section'"
          class="rounded-inner border border-primary/30 bg-primary/5 px-3 py-2.5 space-y-2 text-xs"
        >
          <div
            v-for="entry in myWaitingItems"
            :key="entry.item.id"
            class="flex-between flex-wrap gap-2"
          >
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="font-medium text-foreground">
                你当前排在第 <strong class="font-mono text-primary">{{ entry.position }}</strong> 位
              </span>
              <Badge
                v-if="isTeamMode"
                variant="secondary"
                size="xs"
              >
                第 {{ entry.carNumber }} 车 · 前面还有 {{ entry.carNumber - 1 }} 车
              </Badge>
              <span
                v-if="entry.item.content"
                class="text-muted-foreground"
              >
                （{{ entry.item.content }}）
              </span>
            </div>

            <div class="flex items-center gap-1.5 flex-wrap">
              <Button
                v-if="settings?.allowPointPriority"
                size="xs"
                variant="outline"
                :disabled="(entry.item.priorityLevel ?? 0) > 0"
                :loading="prioritizingId === entry.item.id"
                @click="handlePriority(entry.item)"
              >
                <TrendingUp class="size-3.5 mr-1" />
                {{
                  (entry.item.priorityLevel ?? 0) > 0
                    ? '已插队'
                    : priorityPointCost > 0
                      ? `积分插队 (${priorityPointCost} 积分)`
                      : '积分插队'
                }}
              </Button>
              <Button
                size="xs"
                variant="outline"
                class="border-destructive/40 text-destructive hover:bg-destructive/10"
                :loading="cancellingId === entry.item.id"
                @click="handleCancelSelf(entry.item)"
              >
                <Undo2 class="size-3.5 mr-1" />
                撤回排队
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>

    <MotionContentSwap :swap-key="isInitialLoading ? 'loading' : 'ready'">
      <PageSkeleton
        v-if="isInitialLoading"
        variant="rows"
        :count="5"
      />
      <Spin
        v-else
        :show="isRefreshing"
      >
        <div class="space-y-4">
          <!-- 正在进行 / 本局车队 -->
          <Card v-if="progressingItems.length > 0">
            <CardHeader class="p-3.5 pb-2">
              <div class="flex-between gap-2">
                <CardTitle class="text-sm text-emerald-600">
                  {{ isTeamMode ? `本局车队（${progressingItems.length}/${teamSize}）` : '正在进行中' }}
                </CardTitle>
                <Badge
                  v-if="progressingItems[0]?.batchNo"
                  variant="success"
                  size="xs"
                >
                  第 {{ progressingItems[0].batchNo }} 车
                </Badge>
              </div>
            </CardHeader>
            <CardContent class="p-3.5 pt-0">
              <div
                class="grid gap-2"
                :class="isTeamMode ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'"
              >
                <div
                  v-for="item in progressingItems"
                  :key="item.id"
                  v-reveal="'card'"
                  class="flex-between flex-wrap gap-2 rounded-inner border border-emerald-500/30 bg-emerald-500/5 px-3 py-2.5"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <Badge
                      variant="success"
                      class="shrink-0"
                    >
                      进行中
                    </Badge>
                    <span class="font-semibold text-sm text-foreground truncate">{{
                      item.user?.name || '未知用户'
                    }}</span>
                    <span
                      v-if="item.content"
                      class="text-xs text-muted-foreground truncate"
                    >
                      {{ item.content }}
                    </span>
                  </div>
                  <Badge
                    variant="outline"
                    class="shrink-0"
                  >
                    {{ formatFromLabel(item.from) }}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>

          <!-- 等待队列 -->
          <Card>
            <CardHeader class="p-3.5 pb-2">
              <div class="flex-between gap-2">
                <CardTitle class="text-sm">等待队列 ({{ waitingItems.length }})</CardTitle>
                <span
                  v-if="isTeamMode && waitingItems.length > 0"
                  class="text-xs text-muted-foreground"
                >
                  预计 {{ Math.ceil(waitingItems.length / teamSize) }} 车
                </span>
              </div>
            </CardHeader>
            <CardContent class="p-3.5 pt-0">
              <!-- 组队模式按车展示 -->
              <div
                v-if="waitingItems.length > 0 && isTeamMode"
                class="space-y-3"
              >
                <div
                  v-for="group in waitingCarGroups"
                  :key="`public-car-${group.carNumber}`"
                  v-reveal="'row'"
                  class="space-y-2 rounded-inner border p-2.5"
                  :class="group.carNumber === 1 ? 'border-sky-500/35 bg-sky-500/[0.03]' : 'border-border/70'"
                >
                  <div class="flex items-center gap-2 text-xs">
                    <Badge
                      :variant="group.carNumber === 1 ? 'default' : 'secondary'"
                      size="xs"
                    >
                      {{ group.carNumber === 1 ? '下一车准备中' : `第 ${group.carNumber} 车` }}
                    </Badge>
                    <span class="text-muted-foreground font-mono tabular-nums">
                      {{ group.items.length }} / {{ teamSize }} 人
                    </span>
                  </div>

                  <div class="space-y-1.5">
                    <div
                      v-for="(item, localIdx) in group.items"
                      :key="item.id"
                      class="grid grid-cols-1 sm:grid-cols-[13rem_minmax(0,1fr)_auto] items-center gap-2 rounded-inner border border-border bg-background px-3 py-2 text-xs"
                    >
                      <div class="flex items-center gap-2.5 min-w-0">
                        <span
                          class="inline-flex-center size-6 rounded-full bg-primary/10 text-primary font-mono font-bold shrink-0"
                        >
                          {{ group.startIndex + localIdx + 1 }}
                        </span>
                        <span class="font-medium text-foreground truncate">{{ item.user?.name || '未知用户' }}</span>
                      </div>

                      <div class="flex items-center gap-1.5 min-w-0 flex-wrap sm:flex-nowrap">
                        <Badge
                          v-if="(item.priorityLevel ?? 0) > 0"
                          variant="warning"
                          size="xs"
                          class="shrink-0"
                        >
                          插队
                        </Badge>
                        <Badge
                          v-if="(item.pointCost ?? 0) > 0"
                          variant="secondary"
                          size="xs"
                          class="shrink-0"
                        >
                          {{ item.pointCost }} 积分
                        </Badge>
                        <span
                          v-if="item.content"
                          class="text-muted-foreground truncate min-w-0"
                        >
                          「{{ item.content }}」
                        </span>
                      </div>

                      <Badge
                        variant="outline"
                        size="xs"
                        class="shrink-0 justify-self-start sm:justify-self-end"
                      >
                        {{ formatFromLabel(item.from) }}
                      </Badge>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 单人模式 -->
              <div
                v-else-if="waitingItems.length > 0"
                class="space-y-2"
              >
                <div
                  v-for="(item, idx) in waitingItems"
                  :key="item.id"
                  v-reveal="'row'"
                  class="grid grid-cols-1 sm:grid-cols-[13rem_minmax(0,1fr)_auto] items-center gap-2 rounded-inner border border-border px-3 py-2.5 text-xs"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span
                      class="inline-flex-center size-6 rounded-full bg-primary/10 text-primary font-mono font-bold shrink-0"
                    >
                      {{ idx + 1 }}
                    </span>
                    <span class="font-medium text-foreground truncate">{{ item.user?.name || '未知用户' }}</span>
                  </div>

                  <div class="flex items-center gap-1.5 min-w-0 flex-wrap sm:flex-nowrap">
                    <Badge
                      v-if="(item.priorityLevel ?? 0) > 0"
                      variant="warning"
                      size="xs"
                      class="shrink-0"
                    >
                      插队
                    </Badge>
                    <Badge
                      v-if="(item.pointCost ?? 0) > 0"
                      variant="secondary"
                      size="xs"
                      class="shrink-0"
                    >
                      {{ item.pointCost }} 积分
                    </Badge>
                    <span
                      v-if="item.content"
                      class="text-muted-foreground truncate min-w-0"
                    >
                      「{{ item.content }}」
                    </span>
                  </div>

                  <Badge
                    variant="outline"
                    size="xs"
                    class="shrink-0 justify-self-start sm:justify-self-end"
                  >
                    {{ formatFromLabel(item.from) }}
                  </Badge>
                </div>
              </div>
              <Empty
                v-else
                description="当前暂无等待排队的观众"
              />
            </CardContent>
          </Card>
        </div>
      </Spin>
    </MotionContentSwap>
  </div>
</template>
