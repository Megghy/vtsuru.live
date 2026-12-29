<script setup lang="ts">
import {
  AlertTriangle,
  BookHeart,
  Cake,
  ChevronLeft,
  ChevronRight,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  Heart,
  Loader2,
  Send,
  Star,
} from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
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
import { Checkbox } from '@/shared/ui/checkbox'
import { Input } from '@/shared/ui/input'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'
import { Skeleton } from '@/shared/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import FanMemoryBookletDialog from './FanMemoryBookletDialog.vue'
import FanBasicTab from './tabs/FanBasicTab.vue'
import FanRecordsTab from './tabs/FanRecordsTab.vue'
import FanSongsAndAiTab from './tabs/FanSongsAndAiTab.vue'
import FanTodosAndNotesTab from './tabs/FanTodosAndNotesTab.vue'
import { invalidateCachedFanDetail, setCachedFanDetail } from './useFanDetailCache'

const router = useRouter()

const props = withDefaults(
  defineProps<{
    open: boolean
    ouid?: string
    uid?: number
    hasPrev?: boolean
    hasNext?: boolean
  }>(),
  {
    hasPrev: false,
    hasNext: false,
  },
)

const emit = defineEmits<{
  'update:open': [value: boolean]
  updated: []
  prev: []
  next: []
}>()

const { privacyMode, togglePrivacyMode, formatBirthday, formatPrice } = useFanPrivacy()

const loading = ref(false)
const togglingStar = ref(false)
const bookletOpen = ref(false)
const birthdayRevealed = ref(false)
const detail = ref<FanDetailResponse | null>(null)
const activeTab = ref<'profile' | 'todos' | 'songs' | 'records'>('profile')
const basicFormDirty = ref(false)

// 底部常驻随手记栏
const quickInput = ref('')
const quickAsTodo = ref(false)
const submittingQuick = ref(false)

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

async function loadDetail() {
  if (!props.ouid && !props.uid) return
  loading.value = true
  try {
    const res = await getFanDetail({ ouid: props.ouid || undefined, uid: props.uid || undefined })
    if (res.code === 200 && res.data) {
      detail.value = res.data
      setCachedFanDetail(res.data)
      birthdayRevealed.value = false
      basicFormDirty.value = false
    } else {
      toast.error(getUserErrorMessage(res.message, '加载粉丝档案失败'))
    }
  } finally {
    loading.value = false
  }
}

let offAssistantProposal: (() => void) | null = null
onMounted(() => {
  offAssistantProposal = onAssistantProposalExecuted('fan', () => {
    if (props.open) {
      void loadDetail()
      emit('updated')
    }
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
  () => [props.open, props.ouid, props.uid],
  ([open]) => {
    if (open) {
      void loadDetail()
    }
  },
  { immediate: true },
)

const discardDialogOpen = ref(false)
let discardResolver: ((confirmed: boolean) => void) | null = null

function confirmDiscardIfNeeded(): Promise<boolean> {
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

async function handleOpenChange(nextOpen: boolean) {
  if (!nextOpen) {
    const ok = await confirmDiscardIfNeeded()
    if (!ok) return
  }
  emit('update:open', nextOpen)
}

async function handleNavigate(dir: 'prev' | 'next') {
  const ok = await confirmDiscardIfNeeded()
  if (!ok) return
  if (dir === 'prev') emit('prev')
  else emit('next')
}

async function openFullWorkspace() {
  if (!detail.value) return
  const ok = await confirmDiscardIfNeeded()
  if (!ok) return
  const targetOuid = detail.value.canonicalOUId
  emit('update:open', false)
  void router.push({ name: 'manage-fans', params: { ouid: targetOuid } })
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
      await loadDetail()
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
  emit('updated')
}

function guardName(level: number) {
  if (level === 1) return '总督'
  if (level === 2) return '提督'
  if (level === 3) return '舰长'
  return ''
}
</script>

<template>
  <Sheet
    :open="open"
    @update:open="handleOpenChange"
  >
    <SheetContent
      side="right"
      class="w-full sm:max-w-[760px] p-0 flex flex-col gap-0"
    >
      <SheetHeader class="p-4 border-b border-border shrink-0 space-y-2.5">
        <div
          v-if="loading && !detail"
          class="flex items-center gap-3"
        >
          <Skeleton class="size-11 rounded-full" />
          <div class="space-y-1.5 flex-1">
            <Skeleton class="h-4 w-36" />
            <Skeleton class="h-3 w-48" />
          </div>
        </div>

        <template v-else-if="detail">
          <div class="flex items-start gap-3 pr-6">
            <img
              v-if="detail.avatar"
              :src="detail.avatar"
              referrerpolicy="no-referrer"
              class="size-11 rounded-full object-cover border border-border shrink-0"
            />
            <div
              v-else
              class="size-11 rounded-full bg-muted flex-center text-sm font-semibold text-muted-foreground shrink-0"
            >
              {{ displayName.slice(0, 1) }}
            </div>

            <div class="min-w-0 flex-1">
              <SheetTitle class="text-sm font-semibold flex items-center gap-1.5 flex-wrap">
                <SimpleTooltip :content="detail.isStarred ? '取消重点粉丝' : '设为重点粉丝'">
                  <Button
                    type="button"
                    variant="ghost"
                    size="none"
                    class="size-6 rounded-sm"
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

                <span>{{ displayName }}</span>
                <span
                  v-if="effectivePronunciation"
                  class="text-xs font-normal text-muted-foreground"
                >
                  [{{ effectivePronunciation }}]
                </span>
                <span
                  v-if="effectiveNickname && detail.latestKnownName && effectiveNickname !== detail.latestKnownName"
                  class="text-xs font-normal text-muted-foreground"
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
              </SheetTitle>

              <SheetDescription class="text-[11px] flex items-center gap-2.5 flex-wrap mt-0.5 tabular-nums">
                <span v-if="detail.uId">UID {{ detail.uId }}</span>
                <SimpleTooltip :content="detail.canonicalOUId">
                  <span class="truncate max-w-[180px] cursor-default">开放平台 ID {{ detail.canonicalOUId.slice(0, 10) }}…</span>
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
              </SheetDescription>
            </div>

            <!-- 右侧工具按钮与上下翻页 -->
            <div class="flex items-center gap-1 shrink-0">
              <template v-if="hasPrev || hasNext">
                <SimpleTooltip content="上一位粉丝">
                  <Button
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

              <SimpleTooltip :content="privacyMode ? '关闭防露屏模式' : '开启防露屏模式（隐藏敏感信息与消费）'">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  :aria-label="privacyMode ? '关闭防露屏模式' : '开启防露屏模式'"
                  @click="togglePrivacyMode"
                >
                  <EyeOff
                    v-if="privacyMode"
                    class="size-3.5 text-amber-500"
                  />
                  <Eye
                    v-else
                    class="size-3.5 text-muted-foreground"
                  />
                </Button>
              </SimpleTooltip>

              <AssistantTriggerButton
                v-if="detail"
                size="xs"
                label="AI 写祝福"
                tooltip="基于该粉丝的历史记忆、共同梗、喜好与忌讳，写舰礼感谢信、生日祝福或更新档案待办"
                entity-type="fan"
                :entity-id="detail.canonicalOUId"
                :entity-label="displayName"
                :extra="detail.uId ? { uid: String(detail.uId) } : undefined"
                :prompt="`结合粉丝「${displayName}」的完整档案、共同梗与忌讳，帮我写一段感谢信或生日祝福，或整理需要跟进的约定待办`"
              />

              <SimpleTooltip content="在粉丝档案工作台打开完整视图">
                <Button
                  variant="outline"
                  size="xs"
                  @click="openFullWorkspace"
                >
                  <ExternalLink class="size-3 mr-1" />
                  完整档案
                </Button>
              </SimpleTooltip>

              <Button
                variant="outline"
                size="xs"
                @click="bookletOpen = true"
              >
                <BookHeart class="size-3.5 mr-1 text-primary" />
                纪念手册
              </Button>
            </div>
          </div>

          <!-- 置顶「忌讳 + 喜好」强提醒条 -->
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

          <!-- 跨场统计紧凑条 -->
          <div class="grid grid-cols-4 gap-2">
            <div class="rounded-md bg-muted/50 px-2.5 py-1.5 min-w-0">
              <div class="text-[11px] text-muted-foreground">参与场次</div>
              <div class="text-sm font-semibold tabular-nums">{{ detail.liveCount }}</div>
            </div>
            <div class="rounded-md bg-muted/50 px-2.5 py-1.5 min-w-0">
              <div class="text-[11px] text-muted-foreground">累计弹幕</div>
              <div class="text-sm font-semibold tabular-nums">{{ detail.danmakuCount }}</div>
            </div>
            <div class="rounded-md bg-muted/50 px-2.5 py-1.5 min-w-0">
              <div class="text-[11px] text-muted-foreground">累计消费</div>
              <div class="text-sm font-semibold tabular-nums">{{ formatPrice(detail.totalPrice) }}</div>
            </div>
            <div class="rounded-md bg-muted/50 px-2.5 py-1.5 min-w-0">
              <div class="text-[11px] text-muted-foreground">积分 / 签到</div>
              <div class="text-sm font-semibold tabular-nums truncate">
                {{ detail.point ? `${Math.round(detail.point.point)} / ${detail.point.totalCheckInDays}天` : '-' }}
              </div>
            </div>
          </div>
        </template>
      </SheetHeader>

      <div
        v-if="detail"
        class="flex-1 min-h-0 flex flex-col"
      >
        <Tabs
          v-model="activeTab"
          class="flex-1 min-h-0 flex flex-col"
        >
          <div class="px-4 pt-2.5 shrink-0">
            <TabsList class="w-full grid grid-cols-4">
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
          </div>

          <ScrollArea class="flex-1 min-w-0 [&_[data-reka-scroll-area-viewport]>div]:!block">
            <TabsContent
              value="profile"
              class="mt-0"
            >
              <FanBasicTab
                :detail="detail"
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
                @refreshed="onChildRefreshed"
                @changed="emit('updated')"
              />
            </TabsContent>

            <TabsContent
              value="records"
              class="mt-0"
            >
              <FanRecordsTab :detail="detail" />
            </TabsContent>
          </ScrollArea>
        </Tabs>

        <!-- 底部常驻随手记 / 记待办快捷输入栏 -->
        <div class="border-t border-border bg-card px-4 py-2.5 shrink-0 flex items-center gap-2">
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
    </SheetContent>
  </Sheet>

  <FanMemoryBookletDialog
    v-if="detail"
    v-model:open="bookletOpen"
    :detail="detail"
  />

  <AlertDialog
    :open="discardDialogOpen"
    @update:open="(v) => !v && resolveDiscard(false)"
  >
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>放弃未保存的修改？</AlertDialogTitle>
        <AlertDialogDescription>
          当前基础档案表单还有尚未保存的改动，继续操作将丢失这些修改。
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel @click="resolveDiscard(false)">留在此处</AlertDialogCancel>
        <AlertDialogAction @click="resolveDiscard(true)">放弃修改</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
