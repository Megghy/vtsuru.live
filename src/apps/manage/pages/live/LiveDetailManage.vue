<script setup lang="ts">
import {
  ArrowLeft as ArrowLeft24Regular,
  ChartPie as DataPie24Regular,
  Check,
  Film,
  Loader2,
  MessageCircle as Chat24Regular,
  Mic as Mic24Regular,
  ReceiptText,
  Sparkles,
  UserRoundSearch,
} from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useAccount } from '@/api/account'
import { getLiveTranscriptStatus, type LiveTranscriptTaskStatusView } from '@/api/ai-tools'
import type { DanmakuModel } from '@/api/client-types'
import { fetchLiveDetailSegment, type LiveDetailPageResponse } from '@/api/danmakuEvents'
import {
  type ExtractLiveFactsResponse,
  resolveFanCandidateFact,
} from '@/api/fanProfile'
import { EventDataTypes } from '@/api/generated/model'
import { useLiveEmoji } from '@/domains/danmaku/useLiveEmoji'
import DanmakuContainer from '@/apps/manage/components/live/DanmakuContainer.vue'
import LiveInfoContainer from '@/apps/manage/components/live/LiveInfoContainer.vue'
import LiveOverviewPanel from '@/apps/manage/components/live/LiveOverviewPanel.vue'
import LiveReplayPanel from '@/apps/manage/components/live/LiveReplayPanel.vue'
import LiveTranscriptPanel from '@/apps/manage/components/live/LiveTranscriptPanel.vue'
import ManagePageHeader from '@/apps/manage/components/ManagePageHeader.vue'
import AssistantTriggerButton from '@/domains/assistant/components/AssistantTriggerButton.vue'
import ThankYouGeneratorDialog from '@/domains/thank-you/ThankYouGeneratorDialog.vue'
import { useFanProfileAiJobs } from '@/shared/composables/useFanProfileAiJobs'
import { useRealtimeTopic } from '@/shared/realtime'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { Skeleton } from '@/shared/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { formatUserError, getUserErrorMessage, useMessage } from '@/shared/utils'

const message = useMessage()
const route = useRoute()
const router = useRouter()
const account = useAccount()
const userEventsTopic = computed(() => (account.value.id > 0 ? `user:events:${account.value.id}` : ''))
const { on: onUserEvent } = useRealtimeTopic(userEventsTopic)

const isLoading = ref(true)
const isLoadingMoreDanmakus = ref(false)
const loadError = ref<string | null>(null)
const liveInfo = ref<LiveDetailPageResponse | undefined>()
const danmakuContainerRef = ref<InstanceType<typeof DanmakuContainer> | null>(null)

const activeTab = ref<'overview' | 'danmaku' | 'transcript' | 'replay'>('overview')
const thankYouDialogOpen = ref(false)
const transcriptTask = ref<LiveTranscriptTaskStatusView | null>(null)
let transcriptStatusTimer: number | undefined
let transcriptStatusAbort: AbortController | null = null
let transcriptStatusGen = 0
let transcriptStatusRetries = 0
const MAX_TRANSCRIPT_STATUS_RETRIES = 3

const isTranscriptActive = computed(() => transcriptTask.value?.hasActiveTask === true)
const transcriptProgressText = computed(() => {
  const task = transcriptTask.value
  if (!task?.hasActiveTask) return ''
  if (task.status === 'processing' && task.progress > 0) {
    return `${Math.max(1, Math.min(99, Math.round(task.progress * 100)))}%`
  }
  return ''
})

function stopTranscriptStatusPoll() {
  transcriptStatusGen++
  if (transcriptStatusTimer !== undefined) {
    window.clearTimeout(transcriptStatusTimer)
    transcriptStatusTimer = undefined
  }
  transcriptStatusAbort?.abort()
  transcriptStatusAbort = null
}

function scheduleTranscriptStatusPoll(liveId: string, delayMs = 10000) {
  stopTranscriptStatusPoll()
  if (activeTab.value === 'transcript' || !transcriptTask.value?.hasActiveTask) return
  const gen = transcriptStatusGen
  transcriptStatusTimer = window.setTimeout(() => {
    if (gen !== transcriptStatusGen) return
    void refreshTranscriptTaskStatus(liveId)
  }, delayMs)
}

async function refreshTranscriptTaskStatus(liveId: string) {
  if (!liveId) return
  stopTranscriptStatusPoll()
  const gen = ++transcriptStatusGen
  const abort = new AbortController()
  transcriptStatusAbort = abort
  try {
    const status = await getLiveTranscriptStatus(liveId, abort.signal)
    if (gen !== transcriptStatusGen || currentLiveId.value !== liveId) return
    transcriptStatusRetries = 0
    transcriptTask.value = status
    if (status.hasActiveTask && activeTab.value !== 'transcript') {
      scheduleTranscriptStatusPoll(liveId, 10000)
    }
  } catch (err) {
    if (gen !== transcriptStatusGen || currentLiveId.value !== liveId) return
    if (err instanceof DOMException && err.name === 'AbortError') return
    transcriptStatusRetries++
    if (
      transcriptStatusRetries <= MAX_TRANSCRIPT_STATUS_RETRIES &&
      transcriptTask.value?.hasActiveTask &&
      activeTab.value !== 'transcript'
    ) {
      scheduleTranscriptStatusPoll(liveId, 15000)
    }
  }
}

function handleTranscriptTaskStatusChange(status: LiveTranscriptTaskStatusView | null) {
  transcriptStatusRetries = 0
  transcriptTask.value = status
  if (status?.hasActiveTask && activeTab.value !== 'transcript' && currentLiveId.value) {
    scheduleTranscriptStatusPoll(currentLiveId.value)
  } else if (!status?.hasActiveTask) {
    stopTranscriptStatusPoll()
  }
}

const isLiveFinished = computed(() => liveInfo.value?.live?.isFinish === true)

// 本场 AI 粉丝情报挖掘
const aiJobs = useFanProfileAiJobs()
const startingExtract = ref(false)
const extractDialogOpen = ref(false)
const extractResult = ref<ExtractLiveFactsResponse | null>(null)

const currentLiveId = computed(() => liveInfo.value?.live?.liveId || String(route.params.id ?? ''))
const extractJob = computed(() => aiJobs.getJobByTarget('extract-live', currentLiveId.value))
const extractingFacts = computed(() => startingExtract.value || extractJob.value?.status === 'running')

aiJobs.onJobFinished((job) => {
  if (job.kind === 'extract-live' && job.targetKey.toLowerCase() === currentLiveId.value.toLowerCase()) {
    if (job.status === 'succeeded' && job.extractResult) {
      extractResult.value = job.extractResult
    }
  }
})

async function handleExtractFanFacts() {
  if (!liveInfo.value) return
  extractDialogOpen.value = true
  if (extractJob.value?.status === 'running' || startingExtract.value) {
    return
  }

  startingExtract.value = true
  try {
    const res = await aiJobs.startExtractLive(liveInfo.value.live.liveId)
    if (res.error) {
      message.error(getUserErrorMessage(res.error, '提取粉丝线索失败'))
      return
    }
    if (res.job?.status === 'succeeded' && res.job.extractResult) {
      extractResult.value = res.job.extractResult
      if (res.job.extractResult.newFactsCount > 0) {
        message.success(`从本场 ${res.job.extractResult.scannedMessages} 条样本中挖掘出 ${res.job.extractResult.newFactsCount} 条新线索`)
      } else {
        message.info(`已扫描 ${res.job.extractResult.scannedMessages} 条互动，本场暂无新的个人情报`)
      }
    }
  } finally {
    startingExtract.value = false
  }
}

async function handleResolveExtractedFact(ouid: string, factId: string, accept: boolean) {
  const res = await resolveFanCandidateFact({ oUId: ouid, factId, accept })
  if (res.code === 200) {
    if (extractResult.value) {
      extractResult.value.items = extractResult.value.items.filter((i) => i.fact.id !== factId)
    }
    message.success(accept ? '已采纳写入粉丝档案' : '已忽略该线索')
  } else {
    message.error(getUserErrorMessage(res.message, '操作失败'))
  }
}

const pageTitle = computed(() => liveInfo.value?.live?.title || '直播详情')
const pageSubtitle = computed(() => {
  if (!liveInfo.value) return undefined
  const area = liveInfo.value.live.area
    ? `${liveInfo.value.live.parentArea ? `${liveInfo.value.live.parentArea} / ` : ''}${liveInfo.value.live.area}`
    : ''
  return `场次 ID: ${liveInfo.value.live.liveId}${area ? ` · ${area}` : ''}`
})

async function get() {
  isLoading.value = true
  loadError.value = null
  try {
    return await fetchLiveDetailSegment({
      id: String(route.params.id ?? ''),
      useEmoji: true,
      includeDanmakus: true,
    })
  } catch (err) {
    const msg = getUserErrorMessage(err, '无法获取数据')
    message.error(formatUserError('无法获取数据', err))
    loadError.value = msg
  } finally {
    isLoading.value = false
  }
  return undefined
}

async function loadMoreLiveDanmakus() {
  if (!liveInfo.value?.hasMore || !liveInfo.value.nextCursor || isLoadingMoreDanmakus.value) return
  const targetId = liveInfo.value.live.liveId
  isLoadingMoreDanmakus.value = true
  try {
    const next = await fetchLiveDetailSegment({
      id: targetId,
      useEmoji: true,
      includeDanmakus: true,
      cursor: liveInfo.value.nextCursor,
      limit: 1000,
    })
    if (liveInfo.value?.live.liveId !== targetId) return
    liveInfo.value = {
      ...liveInfo.value,
      danmakus: [...(liveInfo.value.danmakus ?? []), ...(next.danmakus ?? [])],
      nextCursor: next.nextCursor ?? null,
      hasMore: Boolean(next.hasMore && next.nextCursor),
    }
  } catch (err) {
    message.error(formatUserError('加载更多弹幕失败', err))
  } finally {
    isLoadingMoreDanmakus.value = false
  }
}

let loadingId = ''

async function loadInitialData() {
  const id = String(route.params.id ?? '')
  if (isLoading.value && loadingId === id) return
  if (liveInfo.value?.live.liveId === id) return
  loadingId = id
  const data = await get()
  if (data) {
    liveInfo.value = data
  }
}

function onNewDanmaku(event: DanmakuModel) {
  if (!liveInfo.value || liveInfo.value.live.isFinish) return

  danmakuContainerRef.value?.InsertDanmakus([event])

  if (event.price && event.price > 0) {
    liveInfo.value.live.totalIncome += event.price
  }
  if (event.type === EventDataTypes.Message) {
    liveInfo.value.live.danmakusCount++
  }
}

function handleTabChange(tab: string | number) {
  activeTab.value = tab as 'overview' | 'danmaku' | 'transcript' | 'replay'
  if (activeTab.value === 'transcript') {
    stopTranscriptStatusPoll()
  } else if (transcriptTask.value?.hasActiveTask && currentLiveId.value) {
    scheduleTranscriptStatusPoll(currentLiveId.value)
  }
}

watch(currentLiveId, (nextId, prevId) => {
  if (nextId === prevId) return
  stopTranscriptStatusPoll()
  transcriptTask.value = null
  if (nextId && liveInfo.value?.live?.liveId === nextId) {
    void refreshTranscriptTaskStatus(nextId)
  }
})

onUnmounted(() => {
  stopTranscriptStatusPoll()
})

onUserEvent<DanmakuModel>('NewDanmaku', onNewDanmaku)

onMounted(async () => {
  if (account.value.biliRoomId > 0) {
    void useLiveEmoji().ensureRoomEmojis(account.value.biliRoomId)
  }
  await loadInitialData()
  if (liveInfo.value?.live?.liveId) {
    void refreshTranscriptTaskStatus(liveInfo.value.live.liveId)
    const synced = await aiJobs.syncJobs('extract-live', liveInfo.value.live.liveId)
    const latest = synced.find((j) => j.status === 'succeeded' && j.extractResult)
    if (latest?.extractResult && !extractResult.value) {
      extractResult.value = latest.extractResult
    }
  }
})
</script>

<template>
  <div class="space-y-4 w-full">
    <ManagePageHeader
      :title="pageTitle"
      :subtitle="pageSubtitle"
    >
      <template #action>
        <div class="flex items-center gap-2">
          <AssistantTriggerButton
            v-if="liveInfo"
            size="xs"
            label="AI 复盘本场"
            tooltip="结合本场弹幕、SC/礼物与语音转写，生成复盘总结与录播时间轴章节"
            entity-type="live"
            :entity-id="String(liveInfo.live.liveId)"
            :entity-label="liveInfo.live.title || '本场直播'"
            :extra="{ startAt: String(liveInfo.live.startAt || ''), tab: activeTab }"
            :prompt="`帮我复盘这场直播「${liveInfo.live.title || ''}」（liveId=${liveInfo.live.liveId}），结合统计数据与语音转写总结话题并整理录播时间轴章节`"
          />

          <Button
            v-if="liveInfo"
            size="xs"
            variant="outline"
            @click="thankYouDialogOpen = true"
          >
            <ReceiptText class="size-3.5 mr-1" />
            生成感谢单
          </Button>

          <Button
            v-if="liveInfo && isLiveFinished && liveInfo.live.danmakusCount > 0"
            size="xs"
            variant="outline"
            @click="handleExtractFanFacts"
          >
            <Loader2
              v-if="extractingFacts"
              class="size-3.5 mr-1 animate-spin text-brand"
            />
            <Sparkles
              v-else
              class="size-3.5 mr-1"
            />
            <span class="tabular-nums">
              {{ extractingFacts ? `AI 挖掘中 ${aiJobs.formatElapsed(extractJob)}` : 'AI 挖掘粉丝情报' }}
            </span>
          </Button>

          <Button
            size="xs"
            variant="outline"
            @click="router.push({ name: 'manage-live' })"
          >
            <component
              :is="ArrowLeft24Regular"
              class="h-3.5 w-3.5 mr-1"
            />
            返回列表
          </Button>

          <Badge
            v-if="liveInfo"
            :variant="isLiveFinished ? 'secondary' : 'destructive'"
            size="xs"
            class="h-5"
          >
            <span
              v-if="!isLiveFinished"
              class="w-1.5 h-1.5 rounded-full bg-white mr-1 animate-pulse"
            />
            {{ isLiveFinished ? '已结束' : '实时直播中' }}
          </Badge>
        </div>
      </template>
    </ManagePageHeader>

    <div
      v-if="isLoading"
      class="space-y-3"
    >
      <Skeleton class="h-24 rounded-lg" />
      <Skeleton class="h-80 rounded-lg" />
    </div>

    <template v-else-if="liveInfo">
      <!-- 场次简要信息条卡片 -->
      <LiveInfoContainer
        :live="liveInfo.live"
        :show-actions="false"
      />

      <!-- 三大工作台 Tab 切换 -->
      <Tabs
        :model-value="activeTab"
        class="w-full space-y-4"
        @update:model-value="handleTabChange"
      >
        <TabsList class="grid grid-cols-4 w-full sm:w-[460px]">
          <TabsTrigger value="overview">
            <component
              :is="DataPie24Regular"
              class="h-3.5 w-3.5 mr-1"
            />
            本场复盘
          </TabsTrigger>
          <TabsTrigger value="danmaku">
            <component
              :is="Chat24Regular"
              class="h-3.5 w-3.5 mr-1"
            />
            弹幕互动
          </TabsTrigger>
          <TabsTrigger value="transcript">
            <Loader2
              v-if="isTranscriptActive"
              class="h-3.5 w-3.5 mr-1 animate-spin text-brand"
            />
            <component
              :is="Mic24Regular"
              v-else
              class="h-3.5 w-3.5 mr-1"
            />
            <span>语音转写</span>
            <span
              v-if="transcriptProgressText"
              class="ml-1 text-[11px] font-mono text-brand tabular-nums"
            >
              {{ transcriptProgressText }}
            </span>
          </TabsTrigger>
          <TabsTrigger value="replay">
            <Film class="size-3.5 mr-1" />
            录播与空降
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="overview"
          class="space-y-4"
        >
          <LiveOverviewPanel
            :live="liveInfo.live"
            :danmakus="liveInfo.danmakus"
          />
        </TabsContent>

        <TabsContent
          value="danmaku"
          class="space-y-4"
        >
          <DanmakuContainer
            ref="danmakuContainerRef"
            :current-live="liveInfo.live"
            :current-danmakus="liveInfo.danmakus ?? []"
            :has-more="Boolean(liveInfo.hasMore && liveInfo.nextCursor)"
            :loading-more="isLoadingMoreDanmakus"
            height="640px"
            to="userDanmakus"
            @load-more="loadMoreLiveDanmakus"
          />
        </TabsContent>

        <TabsContent
          value="transcript"
          class="space-y-4"
        >
          <LiveTranscriptPanel
            :live-id="liveInfo.live.liveId"
            :is-live-finished="isLiveFinished"
            @task-status-change="handleTranscriptTaskStatusChange"
          />
        </TabsContent>

        <TabsContent
          value="replay"
          class="space-y-4"
        >
          <LiveReplayPanel :live-id="liveInfo.live.liveId" />
        </TabsContent>
      </Tabs>
    </template>

    <Card
      v-else
      class="p-12 text-center"
    >
      <div class="text-muted-foreground text-sm">未找到对应场次的直播数据</div>
      <div class="mt-3">
        <Button
          size="xs"
          variant="brand"
          @click="loadInitialData"
        >
          重新加载
        </Button>
      </div>
    </Card>

    <Dialog v-model:open="extractDialogOpen">
      <DialogContent class="sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle class="flex items-center gap-1.5">
            <Sparkles class="size-4 text-primary" />
            本场 AI 粉丝情报挖掘
          </DialogTitle>
          <DialogDescription>
            自动扫描本场 SC、高价值互动与长弹幕，提取粉丝生日、考试、职业、喜好等候选事实；采纳后写入对应粉丝档案。
          </DialogDescription>
        </DialogHeader>

        <div
          v-if="extractingFacts"
          class="py-6 space-y-3"
        >
          <div class="rounded-md border border-border bg-muted/40 p-3.5 space-y-2">
            <div class="flex-between gap-2 text-xs">
              <div class="flex items-center gap-2 font-medium text-foreground min-w-0">
                <Loader2 class="size-3.5 animate-spin text-brand shrink-0" />
                <span class="truncate">{{ extractJob?.phaseMessage || '正在准备分析样本…' }}</span>
              </div>
              <span class="text-[11px] text-muted-foreground tabular-nums shrink-0">
                已用时 {{ aiJobs.formatElapsed(extractJob) }}
              </span>
            </div>
            <p class="text-[11px] text-muted-foreground leading-relaxed">
              通常需要 20 秒 – 2 分钟。可后台运行，完成后会自动保存并提醒。
            </p>
          </div>
          <div class="flex justify-end">
            <Button
              variant="outline"
              @click="extractDialogOpen = false"
            >
              后台运行
            </Button>
          </div>
        </div>

        <div
          v-else-if="extractJob?.status === 'failed' && !extractResult"
          class="py-4 space-y-3"
        >
          <div class="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            {{ extractJob.error || '情报挖掘失败，请稍后重试' }}
          </div>
          <div class="flex justify-end">
            <Button
              variant="secondary"
              @click="handleExtractFanFacts"
            >
              重新分析
            </Button>
          </div>
        </div>

        <div
          v-else-if="extractResult"
          class="space-y-2.5 max-h-[380px] overflow-y-auto scrollbar-thin"
        >
          <div class="text-[11px] text-muted-foreground tabular-nums">
            已扫描 {{ extractResult.scannedMessages }} 条样本，待审核线索 {{ extractResult.items.length }} 条
          </div>

          <div
            v-if="extractResult.items.length === 0"
            class="py-6 text-center text-xs text-muted-foreground"
          >
            暂无待审核线索
          </div>

          <div
            v-for="item in extractResult.items"
            :key="item.fact.id"
            class="rounded-md border border-border bg-card p-2.5 space-y-1.5"
          >
            <div class="flex-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="text-xs font-semibold truncate">{{ item.fanName }}</span>
                <Badge
                  variant="outline"
                  class="text-[10px]"
                  >{{ item.fact.label }}</Badge
                >
                <span class="text-xs text-foreground truncate">{{ item.fact.value }}</span>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <Button
                  size="xs"
                  variant="ghost"
                  @click="router.push({ name: 'manage-fans', query: { ouid: item.canonicalOUId } })"
                >
                  <UserRoundSearch class="size-3" />
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  @click="handleResolveExtractedFact(item.canonicalOUId, item.fact.id, true)"
                >
                  <Check class="size-3 mr-0.5" />
                  采纳
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  class="text-muted-foreground"
                  @click="handleResolveExtractedFact(item.canonicalOUId, item.fact.id, false)"
                >
                  忽略
                </Button>
              </div>
            </div>
            <p
              v-if="item.fact.evidence"
              class="text-[11px] text-muted-foreground wrap-anywhere"
            >
              「{{ item.fact.evidence }}」
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    <ThankYouGeneratorDialog
      v-if="liveInfo"
      v-model:open="thankYouDialogOpen"
      mode="live"
      :live-id="liveInfo.live.liveId"
      :live-title="liveInfo.live.title"
    />
  </div>
</template>
