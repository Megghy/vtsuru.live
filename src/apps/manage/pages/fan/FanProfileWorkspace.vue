<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core'
import {
  AlertTriangle,
  BookHeart,
  BookOpenText,
  Cake,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  ExternalLink,
  Heart,
  Loader2,
  MailOpen,
  Send,
  Star,
} from 'lucide-vue-next'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import {
  type FanDetailResponse,
  getFanDetail,
  getRelationStageLabel,
  saveQuickFanNote,
  toggleFanStar,
} from '@/api/fanProfile'
import AssistantTriggerButton from '@/domains/assistant/components/AssistantTriggerButton.vue'
import { onAssistantProposalExecuted } from '@/domains/assistant/events/assistantEvents'
import { useFanPrivacy } from '@/shared/composables/useFanPrivacy'
import { broadcastFanProfileSync } from '@/shared/composables/useFanProfileSync'
import { getUserErrorMessage } from '@/shared/utils'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Separator } from '@/shared/ui/separator'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import ExclusiveLetterStudioDialog from '@/domains/fan-journal/ExclusiveLetterStudioDialog.vue'
import FanReviewJournalDialog from '@/domains/fan-journal/FanReviewJournalDialog.vue'
import FanMemoryBookletDialog from './FanMemoryBookletDialog.vue'
import FanBasicTab from './tabs/FanBasicTab.vue'
import FanRecordsTab from './tabs/FanRecordsTab.vue'
import FanSongsAndAiTab from './tabs/FanSongsAndAiTab.vue'
import FanTodosAndNotesTab from './tabs/FanTodosAndNotesTab.vue'
import { getCachedFanDetail, invalidateCachedFanDetail, setCachedFanDetail } from './useFanDetailCache'

const props = withDefaults(
  defineProps<{
    ouid?: string
    uid?: number
    variant?: 'split' | 'standalone'
    hasPrev?: boolean
    hasNext?: boolean
  }>(),
  {
    variant: 'split',
    hasPrev: false,
    hasNext: false,
  },
)

const emit = defineEmits<{
  updated: []
  resolvedOuid: [ouid: string]
  prev: []
  next: []
}>()

const { privacyMode, formatBirthday, formatPrice } = useFanPrivacy()

const loading = ref(false)
const togglingStar = ref(false)
const bookletOpen = ref(false)
const journalOpen = ref(false)
const letterOpen = ref(false)
const birthdayRevealed = ref(false)
const detail = ref<FanDetailResponse | null>(null)
const activeTab = ref<'profile' | 'todos' | 'songs' | 'records'>('profile')
const basicFormDirty = ref(false)

// 快捷随手记 / 记待办
const quickInput = ref('')
const quickAsTodo = ref(false)
const submittingQuick = ref(false)

// 分栏内容区常驻滚动条 + 底部溢出渐隐提示
const splitScrollRef = ref<HTMLElement | null>(null)
const hasMoreBelow = ref(false)

function updateScrollIndicator() {
  const el = splitScrollRef.value
  if (!el) {
    hasMoreBelow.value = false
    return
  }
  hasMoreBelow.value = el.scrollHeight - el.scrollTop - el.clientHeight > 14
}

function scrollMoreDown() {
  const el = splitScrollRef.value
  if (!el) return
  el.scrollBy({ top: Math.max(220, Math.round(el.clientHeight * 0.65)), behavior: 'smooth' })
}

useResizeObserver(splitScrollRef, () => {
  updateScrollIndicator()
})

watch([activeTab, () => detail.value?.canonicalOUId], async () => {
  await nextTick()
  if (splitScrollRef.value) {
    splitScrollRef.value.scrollTop = 0
  }
  updateScrollIndicator()
})

watch(
  () => detail.value,
  async () => {
    await nextTick()
    updateScrollIndicator()
  },
)

// 未保存离开确认 AlertDialog
const discardDialogOpen = ref(false)
let discardResolver: ((confirmed: boolean) => void) | null = null

function confirmLeave(): Promise<boolean> {
  if (!basicFormDirty.value) return Promise.resolve(true)
  discardDialogOpen.value = true
  return new Promise<boolean>((resolve) => {
    discardResolver = resolve
  })
}

function resolveDiscard(confirmed: boolean) {
  discardDialogOpen.value = false
  if (confirmed) {
    basicFormDirty.value = false
  }
  const resolver = discardResolver
  discardResolver = null
  resolver?.(confirmed)
}

const effectiveNickname = computed(() => {
  if (!detail.value) return ''
  return detail.value.nickname || detail.value.selfProfile?.preferredNickname || ''
})

const effectivePronunciation = computed(() => {
  if (!detail.value) return ''
  return detail.value.pronunciation || detail.value.selfProfile?.pronunciation || ''
})

const displayName = computed(() => {
  if (!detail.value) return ''
  return (
    effectiveNickname.value ||
    detail.value.latestKnownName ||
    (detail.value.uId ? `UID ${detail.value.uId}` : detail.value.canonicalOUId.slice(0, 8))
  )
})

const effectiveLikes = computed(() => {
  if (!detail.value) return ''
  return detail.value.likes || detail.value.selfProfile?.likes || ''
})

const effectiveTaboos = computed(() => {
  if (!detail.value) return ''
  return detail.value.taboos || detail.value.selfProfile?.interactionPreference || ''
})

const openTodoCount = computed(() => detail.value?.todos.filter((t) => !t.done).length ?? 0)
const stageLabel = computed(() => getRelationStageLabel(detail.value?.relationStage))

let loadSeq = 0

async function loadDetail(forceFresh = false) {
  if (!props.ouid && !props.uid) {
    detail.value = null
    return
  }

  const seq = ++loadSeq
  const cached = !forceFresh ? getCachedFanDetail(props.ouid) : undefined
  if (cached) {
    detail.value = cached
    birthdayRevealed.value = false
    basicFormDirty.value = false
  } else {
    loading.value = true
  }

  try {
    const res = await getFanDetail({ ouid: props.ouid || undefined, uid: props.uid || undefined })
    if (seq !== loadSeq) return
    if (res.code === 200 && res.data) {
      detail.value = res.data
      setCachedFanDetail(res.data)
      if (!cached) {
        birthdayRevealed.value = false
        basicFormDirty.value = false
      }
      if (res.data.canonicalOUId && res.data.canonicalOUId !== props.ouid) {
        emit('resolvedOuid', res.data.canonicalOUId)
      }
    } else if (!cached) {
      toast.error(getUserErrorMessage(res.message, '加载粉丝档案失败'))
    }
  } finally {
    if (seq === loadSeq) {
      loading.value = false
    }
  }
}

let offAssistantProposal: (() => void) | null = null
onMounted(() => {
  offAssistantProposal = onAssistantProposalExecuted('fan', () => {
    invalidateCachedFanDetail(props.ouid)
    void loadDetail(true)
    emit('updated')
  })
})
onUnmounted(() => {
  offAssistantProposal?.()
  if (discardResolver) {
    discardResolver(false)
    discardResolver = null
  }
})

watch(
  () => [props.ouid, props.uid],
  () => {
    void loadDetail(false)
  },
  { immediate: true },
)

async function handleNavigate(dir: 'prev' | 'next') {
  const ok = await confirmLeave()
  if (!ok) return
  if (dir === 'prev') emit('prev')
  else emit('next')
}

async function handleToggleStar() {
  if (!detail.value || togglingStar.value) return
  togglingStar.value = true
  try {
    const next = !detail.value.isStarred
    const res = await toggleFanStar({
      oUId: detail.value.canonicalOUId,
      uId: detail.value.uId ?? undefined,
      latestKnownName: detail.value.latestKnownName || undefined,
      isStarred: next,
    })
    if (res.code === 200) {
      detail.value.isStarred = next
      setCachedFanDetail(detail.value)
      emit('updated')
      broadcastFanProfileSync('updated', detail.value.canonicalOUId)
      toast.success(next ? '已设为重点粉丝' : '已取消重点粉丝')
    } else {
      toast.error(getUserErrorMessage(res.message, '操作失败'))
    }
  } finally {
    togglingStar.value = false
  }
}

async function handleQuickSubmit() {
  const text = quickInput.value.trim()
  if (!detail.value || !text || submittingQuick.value) return
  submittingQuick.value = true
  try {
    const res = await saveQuickFanNote({
      oUId: detail.value.canonicalOUId,
      uId: detail.value.uId ?? undefined,
      latestKnownName: detail.value.latestKnownName || undefined,
      quickEntry: text,
      asTodo: quickAsTodo.value,
    })
    if (res.code === 200) {
      const asTodo = quickAsTodo.value
      quickInput.value = ''
      invalidateCachedFanDetail(detail.value.canonicalOUId)
      await loadDetail(true)
      emit('updated')
      broadcastFanProfileSync('updated', detail.value.canonicalOUId)
      toast.success(asTodo ? '已记入待办事项' : '已记入关系手记')
      if (asTodo) activeTab.value = 'todos'
    } else {
      toast.error(getUserErrorMessage(res.message, '记录失败'))
    }
  } finally {
    submittingQuick.value = false
  }
}

function onChildRefreshed(nextDetail: FanDetailResponse) {
  detail.value = nextDetail
  setCachedFanDetail(nextDetail)
  emit('updated')
}

async function copyId(label: string, value: string) {
  try {
    await navigator.clipboard.writeText(value)
    toast.success(`已复制 ${label}`)
  } catch {
    toast.error('复制失败')
  }
}

function guardName(level: number) {
  if (level === 1) return '总督'
  if (level === 2) return '提督'
  if (level === 3) return '舰长'
  return ''
}

defineExpose({
  confirmLeave,
  reload: () => loadDetail(true),
})
</script>

<template>
  <!-- 独立详情页形态：左侧 Sticky 人物概览卡 + 右侧宽幅主工作区 -->
  <template v-if="variant === 'standalone'">
    <MotionContentSwap
      :swap-key="loading && !detail ? 'loading' : detail ? 'ready' : 'empty'"
      variant="fade"
    >
      <PageSkeleton
        v-if="loading && !detail"
        variant="detail"
      />

      <div
        v-else-if="detail"
        class="grid grid-cols-1 xl:grid-cols-[310px_minmax(0,1fr)] gap-4 items-start"
      >
      <!-- 左侧 Sticky 人物档案卡 -->
      <Card v-reveal="'fade'" class="p-4 space-y-3.5 xl:sticky xl:top-4">
        <div class="flex items-start gap-3">
          <img
            v-if="detail.avatar"
            :src="detail.avatar"
            referrerpolicy="no-referrer"
            class="size-12 rounded-full object-cover border border-border shrink-0"
          />
          <div
            v-else
            class="size-12 rounded-full bg-muted flex-center text-sm font-semibold text-muted-foreground shrink-0"
          >
            {{ displayName.slice(0, 1) }}
          </div>

          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-sm font-semibold text-foreground wrap-anywhere">{{ displayName }}</span>
              <SimpleTooltip :content="detail.isStarred ? '取消重点粉丝' : '设为重点粉丝'">
                <Button
                  type="button"
                  variant="ghost"
                  size="none"
                  class="size-6 rounded-sm shrink-0"
                  :disabled="togglingStar"
                  :aria-label="detail.isStarred ? '取消重点粉丝' : '设为重点粉丝'"
                  @click="handleToggleStar"
                >
                  <Star
                    class="size-4"
                    :class="detail.isStarred ? 'fill-amber-400 text-amber-500' : 'text-muted-foreground'"
                  />
                </Button>
              </SimpleTooltip>
            </div>

            <div
              v-if="effectivePronunciation || (effectiveNickname && detail.latestKnownName && effectiveNickname !== detail.latestKnownName)"
              class="text-xs text-muted-foreground space-x-1.5"
            >
              <span v-if="effectivePronunciation">[{{ effectivePronunciation }}]</span>
              <span v-if="effectiveNickname && detail.latestKnownName && effectiveNickname !== detail.latestKnownName">
                ({{ detail.latestKnownName }})
              </span>
            </div>

            <div class="flex items-center gap-1 flex-wrap pt-0.5">
              <Badge
                v-if="stageLabel"
                variant="secondary"
                class="text-[11px]"
              >
                {{ stageLabel }}
              </Badge>
              <Badge
                v-if="detail.guard?.isActive"
                variant="secondary"
                class="text-[11px] gap-0.5"
              >
                <Crown class="size-3 text-amber-500" />
                {{ guardName(detail.guard.guardLevel) }} · {{ detail.guard.accompanyDays }}天
              </Badge>
              <Badge
                v-if="detail.selfProfile"
                variant="outline"
                class="text-[11px] text-brand border-brand/40"
              >
                已填名片
              </Badge>
            </div>
          </div>
        </div>

        <!-- 身份编号与生日 -->
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
          <button
            v-if="detail.uId"
            type="button"
            class="inline-flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer"
            @click="copyId('UID', String(detail.uId))"
          >
            <span>UID {{ detail.uId }}</span>
            <Copy class="size-2.5 opacity-60" />
          </button>
          <SimpleTooltip :content="`复制开放平台 ID：${detail.canonicalOUId}`">
            <button
              type="button"
              class="inline-flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer"
              @click="copyId('开放平台 ID', detail.canonicalOUId)"
            >
              <span>开放平台 ID {{ detail.canonicalOUId.slice(0, 8) }}…</span>
              <Copy class="size-2.5 opacity-60" />
            </button>
          </SimpleTooltip>
          <SimpleTooltip
            v-if="detail.birthdayMonth && detail.birthdayDay"
            :content="privacyMode ? '已开启防露屏模式' : birthdayRevealed ? '点击隐藏生日' : '点击查看生日'"
          >
            <button
              type="button"
              class="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
              @click="birthdayRevealed = !birthdayRevealed"
            >
              <Cake class="size-3" />
              <span>{{ formatBirthday(detail.birthdayMonth, detail.birthdayDay, birthdayRevealed) }}</span>
              <span
                v-if="detail.birthdaySource === 'self'"
                class="text-[10px] opacity-80"
              >
                (自填)
              </span>
            </button>
          </SimpleTooltip>
        </div>

        <!-- 核心 2×2 数据 -->
        <div class="grid grid-cols-2 gap-2">
          <div class="rounded-md bg-muted/50 px-2.5 py-2 min-w-0">
            <div class="text-[11px] text-muted-foreground">参与场次</div>
            <div class="text-sm font-semibold tabular-nums mt-0.5">{{ detail.liveCount }}</div>
          </div>
          <div class="rounded-md bg-muted/50 px-2.5 py-2 min-w-0">
            <div class="text-[11px] text-muted-foreground">累计弹幕</div>
            <div class="text-sm font-semibold tabular-nums mt-0.5">{{ detail.danmakuCount }}</div>
          </div>
          <div class="rounded-md bg-muted/50 px-2.5 py-2 min-w-0">
            <div class="text-[11px] text-muted-foreground">累计消费</div>
            <div class="text-sm font-semibold tabular-nums mt-0.5">{{ formatPrice(detail.totalPrice) }}</div>
          </div>
          <div class="rounded-md bg-muted/50 px-2.5 py-2 min-w-0">
            <div class="text-[11px] text-muted-foreground">积分 / 签到</div>
            <div class="text-sm font-semibold tabular-nums mt-0.5 truncate">
              {{ detail.point ? `${Math.round(detail.point.point)} / ${detail.point.totalCheckInDays}天` : '-' }}
            </div>
          </div>
        </div>

        <!-- 忌讳与喜好强提醒 -->
        <div
          v-if="effectiveTaboos || effectiveLikes"
          class="space-y-1.5"
        >
          <div
            v-if="effectiveTaboos"
            class="rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-xs space-y-0.5"
          >
            <div class="font-medium text-amber-700 dark:text-amber-300 flex items-center gap-1">
              <AlertTriangle class="size-3.5 text-amber-500 shrink-0" />
              注意事项
            </div>
            <p class="text-foreground wrap-anywhere leading-relaxed">
              {{ privacyMode ? '已开启防露屏遮罩' : effectiveTaboos }}
            </p>
          </div>
          <div
            v-if="effectiveLikes"
            class="rounded-md border border-brand/30 bg-brand-soft/35 px-2.5 py-2 text-xs space-y-0.5"
          >
            <div class="font-medium text-brand flex items-center gap-1">
              <Heart class="size-3.5 text-brand shrink-0" />
              喜好与话题
            </div>
            <p class="text-foreground wrap-anywhere leading-relaxed">
              {{ privacyMode ? '已开启防露屏遮罩' : effectiveLikes }}
            </p>
          </div>
        </div>

        <!-- 快捷操作 -->
        <div class="flex flex-wrap items-center gap-1.5">
          <AssistantTriggerButton
            size="xs"
            label="AI 写祝福"
            tooltip="基于该粉丝的历史记忆、共同梗、喜好与忌讳，写舰礼感谢信、生日祝福或更新档案待办"
            entity-type="fan"
            :entity-id="detail.canonicalOUId"
            :entity-label="displayName"
            :extra="detail.uId ? { uid: String(detail.uId) } : undefined"
            :prompt="`结合粉丝「${displayName}」的完整档案、共同梗与忌讳，帮我写一段感谢信或生日祝福，或整理需要跟进的约定待办`"
          />

          <Button
            variant="outline"
            size="xs"
            @click="bookletOpen = true"
          >
            <BookHeart class="size-3.5 mr-1 text-primary" />
            纪念手册
          </Button>

          <Button
            variant="outline"
            size="xs"
            @click="journalOpen = true"
          >
            <BookOpenText class="size-3.5 mr-1 text-primary" />
            回顾手账
          </Button>

          <Button
            variant="outline"
            size="xs"
            @click="letterOpen = true"
          >
            <MailOpen class="size-3.5 mr-1 text-primary" />
            动态信函
          </Button>

          <Button
            v-if="detail.uId"
            as="a"
            :href="`https://space.bilibili.com/${detail.uId}`"
            target="_blank"
            rel="noopener noreferrer"
            variant="ghost"
            size="xs"
          >
            <ExternalLink class="size-3 mr-1" />
            B站
          </Button>
        </div>

        <Separator />

        <!-- 左侧常驻随手记 -->
        <div class="space-y-2">
          <div class="flex-between text-xs">
            <span class="font-medium text-foreground">快速记录</span>
            <label class="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer select-none">
              <Checkbox
                :model-value="quickAsTodo"
                @update:model-value="quickAsTodo = Boolean($event)"
              />
              <span>记为待办</span>
            </label>
          </div>
          <div class="flex items-center gap-1.5">
            <Input
              v-model="quickInput"
              class="flex-1 min-w-0"
              :placeholder="quickAsTodo ? '输入约定待办，回车添加…' : '随手记一句，回车保存…'"
              @keyup.enter.prevent="handleQuickSubmit"
            />
            <SimpleTooltip :content="quickAsTodo ? '添加待办' : '保存手记'">
              <Button
                type="button"
                size="icon-sm"
                aria-label="提交快速记录"
                :disabled="submittingQuick || !quickInput.trim()"
                @click="handleQuickSubmit"
              >
                <Loader2
                  v-if="submittingQuick"
                  class="size-3.5 animate-spin"
                />
                <Send
                  v-else
                  class="size-3.5"
                />
              </Button>
            </SimpleTooltip>
          </div>
        </div>
      </Card>

      <!-- 右侧宽幅主工作区 -->
      <Card class="overflow-hidden min-w-0">
        <Tabs v-model="activeTab">
          <div class="px-4 py-2.5 border-b border-border bg-muted/20 flex-between gap-2 flex-wrap">
            <TabsList>
              <TabsTrigger value="profile">基础档案</TabsTrigger>
              <TabsTrigger value="todos">
                待办与手记
                <Badge
                  v-if="openTodoCount > 0"
                  variant="secondary"
                  class="ml-1 px-1 py-0 text-[10px] tabular-nums"
                >
                  {{ openTodoCount }}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="songs">
                曲目与 AI
                <Badge
                  v-if="detail.pendingFacts.length > 0"
                  variant="secondary"
                  class="ml-1 px-1 py-0 text-[10px] tabular-nums"
                >
                  {{ detail.pendingFacts.length }}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="records">互动记录</TabsTrigger>
            </TabsList>

            <span
              v-if="basicFormDirty"
              class="text-[11px] text-amber-600 dark:text-amber-400"
            >
              基础档案有未保存修改
            </span>
          </div>

          <TabsContent
            value="profile"
            class="mt-0"
          >
            <FanBasicTab
              :detail="detail"
              :wide="true"
              @refreshed="onChildRefreshed"
              @dirty-change="basicFormDirty = $event"
            />
          </TabsContent>

          <TabsContent
            value="todos"
            class="mt-0"
          >
            <FanTodosAndNotesTab
              :detail="detail"
              :wide="true"
              @refreshed="onChildRefreshed"
              @changed="emit('updated')"
              @open-booklet="bookletOpen = true"
            />
          </TabsContent>

          <TabsContent
            value="songs"
            class="mt-0"
          >
            <FanSongsAndAiTab
              :detail="detail"
              :wide="true"
              @refreshed="onChildRefreshed"
              @changed="emit('updated')"
            />
          </TabsContent>

          <TabsContent
            value="records"
            class="mt-0"
          >
            <FanRecordsTab
              :detail="detail"
              :wide="true"
            />
          </TabsContent>
        </Tabs>
      </Card>
    </div>

      <Card
        v-else
        class="p-12"
      >
        <Empty description="未找到该粉丝档案" />
      </Card>
    </MotionContentSwap>
  </template>

  <!-- 分栏模式右侧形态：紧凑头部 + 独立宽幅滚动内容区 + 底部常驻随手记 -->
  <Card
    v-else
    class="flex flex-col h-full min-h-0 overflow-hidden"
  >
    <MotionContentSwap
      :swap-key="loading && !detail ? 'loading' : detail ? 'ready' : 'empty'"
      variant="fade"
      class="flex flex-col flex-1 min-h-0"
    >
      <PageSkeleton
        v-if="loading && !detail"
        variant="detail"
        class="p-5 flex-1"
      />

      <div
        v-else-if="detail"
        class="flex flex-col flex-1 min-h-0"
      >
      <!-- 紧凑身份头部 -->
      <div class="px-4 py-3 border-b border-border shrink-0 space-y-2 bg-card">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-start gap-2.5 min-w-0 flex-1">
            <img
              v-if="detail.avatar"
              :src="detail.avatar"
              referrerpolicy="no-referrer"
              class="size-10 rounded-full object-cover border border-border shrink-0"
            />
            <div
              v-else
              class="size-10 rounded-full bg-muted flex-center text-xs font-semibold text-muted-foreground shrink-0"
            >
              {{ displayName.slice(0, 1) }}
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <SimpleTooltip :content="detail.isStarred ? '取消重点粉丝' : '设为重点粉丝'">
                  <Button
                    type="button"
                    variant="ghost"
                    size="none"
                    class="size-5 rounded-sm"
                    :disabled="togglingStar"
                    :aria-label="detail.isStarred ? '取消重点粉丝' : '设为重点粉丝'"
                    @click="handleToggleStar"
                  >
                    <Star
                      class="size-3.5"
                      :class="detail.isStarred ? 'fill-amber-400 text-amber-500' : 'text-muted-foreground'"
                    />
                  </Button>
                </SimpleTooltip>

                <span class="text-sm font-semibold text-foreground">{{ displayName }}</span>
                <span
                  v-if="effectivePronunciation"
                  class="text-xs text-muted-foreground"
                >
                  [{{ effectivePronunciation }}]
                </span>
                <span
                  v-if="effectiveNickname && detail.latestKnownName && effectiveNickname !== detail.latestKnownName"
                  class="text-xs text-muted-foreground"
                >
                  ({{ detail.latestKnownName }})
                </span>

                <Badge
                  v-if="stageLabel"
                  variant="secondary"
                  class="text-[11px]"
                >
                  {{ stageLabel }}
                </Badge>
                <Badge
                  v-if="detail.guard?.isActive"
                  variant="secondary"
                  class="text-[11px] gap-0.5"
                >
                  <Crown class="size-3 text-amber-500" />
                  {{ guardName(detail.guard.guardLevel) }} · {{ detail.guard.accompanyDays }}天
                </Badge>
                <Badge
                  v-if="detail.selfProfile"
                  variant="outline"
                  class="text-[11px] text-brand border-brand/40"
                >
                  已填名片
                </Badge>
              </div>

              <!-- 身份信息 + 内联核心指标 -->
              <div class="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground tabular-nums">
                <button
                  v-if="detail.uId"
                  type="button"
                  class="inline-flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer"
                  @click="copyId('UID', String(detail.uId))"
                >
                  <span>UID {{ detail.uId }}</span>
                  <Copy class="size-2.5 opacity-60" />
                </button>
                <SimpleTooltip :content="`复制开放平台 ID：${detail.canonicalOUId}`">
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer"
                    @click="copyId('开放平台 ID', detail.canonicalOUId)"
                  >
                    <span>开放平台 ID {{ detail.canonicalOUId.slice(0, 6) }}…</span>
                  </button>
                </SimpleTooltip>
                <SimpleTooltip
                  v-if="detail.birthdayMonth && detail.birthdayDay"
                  :content="privacyMode ? '已开启防露屏模式' : birthdayRevealed ? '点击隐藏生日' : '点击查看生日'"
                >
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                    @click="birthdayRevealed = !birthdayRevealed"
                  >
                    <Cake class="size-3" />
                    <span>{{ formatBirthday(detail.birthdayMonth, detail.birthdayDay, birthdayRevealed) }}</span>
                    <span
                      v-if="detail.birthdaySource === 'self'"
                      class="text-[10px] opacity-80"
                    >
                      (自填)
                    </span>
                  </button>
                </SimpleTooltip>

                <span class="hidden sm:inline text-border">|</span>
                <span class="inline-flex items-center gap-2.5 whitespace-nowrap">
                  <span>场次 <strong class="text-foreground font-medium">{{ detail.liveCount }}</strong></span>
                  <span>弹幕 <strong class="text-foreground font-medium">{{ detail.danmakuCount }}</strong></span>
                  <span>消费 <strong class="text-foreground font-medium">{{ formatPrice(detail.totalPrice) }}</strong></span>
                  <span v-if="detail.point">
                    积分 <strong class="text-foreground font-medium">{{ Math.round(detail.point.point) }}</strong>
                    / 签到 {{ detail.point.totalCheckInDays }}天
                  </span>
                </span>
              </div>
            </div>
          </div>

          <!-- 右侧精简操作 -->
          <div class="flex items-center gap-1 shrink-0">
            <template v-if="hasPrev || hasNext">
              <SimpleTooltip content="上一位粉丝">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="上一位粉丝"
                  :disabled="!hasPrev"
                  @click="handleNavigate('prev')"
                >
                  <ChevronLeft class="size-3.5" />
                </Button>
              </SimpleTooltip>
              <SimpleTooltip content="下一位粉丝">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="下一位粉丝"
                  :disabled="!hasNext"
                  @click="handleNavigate('next')"
                >
                  <ChevronRight class="size-3.5" />
                </Button>
              </SimpleTooltip>
            </template>

            <AssistantTriggerButton
              size="xs"
              label="AI 写祝福"
              tooltip="基于该粉丝的历史记忆、共同梗、喜好与忌讳，写舰礼感谢信、生日祝福或更新档案待办"
              entity-type="fan"
              :entity-id="detail.canonicalOUId"
              :entity-label="displayName"
              :extra="detail.uId ? { uid: String(detail.uId) } : undefined"
              :prompt="`结合粉丝「${displayName}」的完整档案、共同梗与忌讳，帮我写一段感谢信或生日祝福，或整理需要跟进的约定待办`"
            />

            <Button
              variant="outline"
              size="xs"
              @click="bookletOpen = true"
            >
              <BookHeart class="size-3.5 mr-1 text-primary" />
              纪念手册
            </Button>

            <Button
              variant="outline"
              size="xs"
              @click="journalOpen = true"
            >
              <BookOpenText class="size-3.5 mr-1 text-primary" />
              回顾手账
            </Button>

            <Button
              variant="outline"
              size="xs"
              @click="letterOpen = true"
            >
              <MailOpen class="size-3.5 mr-1 text-primary" />
              动态信函
            </Button>

            <SimpleTooltip
              v-if="detail.uId"
              content="打开 B站个人空间"
            >
              <Button
                as="a"
                :href="`https://space.bilibili.com/${detail.uId}`"
                target="_blank"
                rel="noopener noreferrer"
                variant="ghost"
                size="icon-xs"
                aria-label="打开 B站个人空间"
              >
                <ExternalLink class="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>
        </div>

        <!-- 忌讳 + 喜好强提醒条（仅存在时占用空间） -->
        <div
          v-if="effectiveTaboos || effectiveLikes"
          class="flex flex-col sm:flex-row gap-1.5"
        >
          <div
            v-if="effectiveTaboos"
            class="flex-1 min-w-0 rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-xs flex items-center gap-1.5"
          >
            <AlertTriangle class="size-3.5 text-amber-500 shrink-0" />
            <span class="font-medium text-amber-700 dark:text-amber-300 shrink-0">注意：</span>
            <span class="truncate text-foreground">{{ privacyMode ? '已开启防露屏遮罩' : effectiveTaboos }}</span>
          </div>
          <div
            v-if="effectiveLikes"
            class="flex-1 min-w-0 rounded-md border border-brand/30 bg-brand-soft/35 px-2.5 py-1 text-xs flex items-center gap-1.5"
          >
            <Heart class="size-3.5 text-brand shrink-0" />
            <span class="font-medium text-brand shrink-0">喜好：</span>
            <span class="truncate text-foreground">{{ privacyMode ? '已开启防露屏遮罩' : effectiveLikes }}</span>
          </div>
        </div>
      </div>

      <!-- 主体 Tabs 与滚动区 -->
      <Tabs
        v-model="activeTab"
        class="flex-1 min-h-0 flex flex-col"
      >
        <div class="px-4 py-2 border-b border-border bg-muted/15 flex-between gap-2 shrink-0">
          <TabsList>
            <TabsTrigger value="profile">基础档案</TabsTrigger>
            <TabsTrigger value="todos">
              待办与手记
              <Badge
                v-if="openTodoCount > 0"
                variant="secondary"
                class="ml-1 px-1 py-0 text-[10px] tabular-nums"
              >
                {{ openTodoCount }}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="songs">
              曲目与 AI
              <Badge
                v-if="detail.pendingFacts.length > 0"
                variant="secondary"
                class="ml-1 px-1 py-0 text-[10px] tabular-nums"
              >
                {{ detail.pendingFacts.length }}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="records">互动记录</TabsTrigger>
          </TabsList>

          <span
            v-if="basicFormDirty"
            class="text-[11px] text-amber-600 dark:text-amber-400"
          >
            有未保存修改
          </span>
        </div>

        <div class="relative flex-1 min-h-0 flex flex-col">
          <div
            ref="splitScrollRef"
            class="flex-1 min-h-0 overflow-y-auto scrollbar-thin"
            @scroll.passive="updateScrollIndicator"
          >
            <TabsContent
              value="profile"
              class="mt-0"
            >
              <FanBasicTab
                :detail="detail"
                :wide="true"
                @refreshed="onChildRefreshed"
                @dirty-change="basicFormDirty = $event"
              />
            </TabsContent>

            <TabsContent
              value="todos"
              class="mt-0"
            >
              <FanTodosAndNotesTab
                :detail="detail"
                :wide="true"
                @refreshed="onChildRefreshed"
                @changed="emit('updated')"
                @open-booklet="bookletOpen = true"
              />
            </TabsContent>

            <TabsContent
              value="songs"
              class="mt-0"
            >
              <FanSongsAndAiTab
                :detail="detail"
                :wide="true"
                @refreshed="onChildRefreshed"
                @changed="emit('updated')"
              />
            </TabsContent>

            <TabsContent
              value="records"
              class="mt-0"
            >
              <FanRecordsTab
                :detail="detail"
                :wide="true"
              />
            </TabsContent>
          </div>

          <!-- 底部溢出渐隐遮罩与向下提示（下方还有内容时自动浮现，滚到底自动消失） -->
          <div
            class="pointer-events-none absolute inset-x-0 bottom-0 h-11 bg-gradient-to-t from-card via-card/85 to-transparent flex items-end justify-center pb-1.5 transition-opacity duration-150"
            :class="hasMoreBelow ? 'opacity-100' : 'opacity-0'"
          >
            <button
              type="button"
              :tabindex="hasMoreBelow ? 0 : -1"
              class="inline-flex items-center gap-1 rounded-full border border-border bg-background/90 backdrop-blur-xs px-2.5 py-0.5 text-[11px] text-muted-foreground hover:text-foreground hover:border-border/80 shadow-xs transition-colors cursor-pointer"
              :class="hasMoreBelow ? 'pointer-events-auto' : 'pointer-events-none'"
              @click="scrollMoreDown"
            >
              <ChevronDown class="size-3" />
              <span>下方还有更多内容</span>
            </button>
          </div>
        </div>
      </Tabs>

      <!-- 底部常驻随手记栏 -->
      <div class="border-t border-border bg-card px-4 py-2 shrink-0 flex items-center gap-2">
        <Input
          v-model="quickInput"
          class="flex-1 min-w-0"
          :placeholder="quickAsTodo ? '输入约定或待办，回车立即添加…' : '随手记一句关键信息，回车立即保存…'"
          @keyup.enter.prevent="handleQuickSubmit"
        />
        <label class="inline-flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer shrink-0 select-none px-1">
          <Checkbox
            :model-value="quickAsTodo"
            @update:model-value="quickAsTodo = Boolean($event)"
          />
          <span>记待办</span>
        </label>
        <Button
          :disabled="submittingQuick || !quickInput.trim()"
          @click="handleQuickSubmit"
        >
          <Loader2
            v-if="submittingQuick"
            class="size-3.5 mr-1 animate-spin"
          />
          <Send
            v-else
            class="size-3.5 mr-1"
          />
          记录
        </Button>
      </div>
      </div>

      <div
        v-else
        class="flex-1 flex-center p-10"
      >
        <Empty description="从左侧选择一位粉丝查看或编辑详细档案" />
      </div>
    </MotionContentSwap>
  </Card>

  <FanMemoryBookletDialog
    v-if="detail"
    v-model:open="bookletOpen"
    :detail="detail"
  />

  <FanReviewJournalDialog
    v-if="detail"
    v-model:open="journalOpen"
    mode="streamer"
    :ouid="detail.canonicalOUId"
    :uid="detail.uId ?? undefined"
    :initial-title-name="displayName"
  />

  <ExclusiveLetterStudioDialog
    v-if="detail"
    v-model:open="letterOpen"
    :initial-recipient-name="displayName"
    :initial-avatar-url="detail.avatar"
    :initial-guard-level="detail.guard?.isActive ? detail.guard.guardLevel : 0"
  />

  <AlertDialog
    :open="discardDialogOpen"
    @update:open="(v) => !v && resolveDiscard(false)"
  >
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>放弃未保存的修改？</AlertDialogTitle>
        <AlertDialogDescription>
          当前基础档案表单还有尚未保存的改动，继续切换将丢失这些修改。
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel @click="resolveDiscard(false)">留在此页</AlertDialogCancel>
        <AlertDialogAction @click="resolveDiscard(true)">放弃修改</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
