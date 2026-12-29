<script setup lang="ts">
import { Check, Loader2, Sparkles } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import {
  type ExtractLiveFactsResponse,
  resolveFanCandidateFact,
} from '@/api/fanProfile'
import { getApiLiveGetAll } from '@/api/generated/live/live'
import type { ResponseLiveInfoModel } from '@/api/generated/model'
import { useFanProfileAiJobs } from '@/shared/composables/useFanProfileAiJobs'
import { broadcastFanProfileSync } from '@/shared/composables/useFanProfileSync'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { getUserErrorMessage } from '@/shared/utils'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  changed: []
}>()

const aiJobs = useFanProfileAiJobs()
const recentLives = ref<ResponseLiveInfoModel[]>([])
const selectedLiveId = ref('')
const starting = ref(false)
const extractResult = ref<ExtractLiveFactsResponse | null>(null)

const currentJob = computed(() => aiJobs.getJobByTarget('extract-live', selectedLiveId.value))
const extracting = computed(() => starting.value || currentJob.value?.status === 'running')

aiJobs.onJobFinished((job) => {
  if (job.kind !== 'extract-live') return
  if (job.status === 'succeeded') {
    emit('changed')
    if (job.targetKey.toLowerCase() === selectedLiveId.value.toLowerCase() && job.extractResult) {
      extractResult.value = job.extractResult
    }
  }
})

watch(selectedLiveId, (liveId) => {
  const job = aiJobs.getJobByTarget('extract-live', liveId)
  extractResult.value = job?.status === 'succeeded' ? job.extractResult ?? null : null
})

watch(
  () => props.open,
  async (isOpen) => {
    if (!isOpen) return
    const tasks: Promise<unknown>[] = [aiJobs.syncJobs('extract-live')]
    if (recentLives.value.length === 0) {
      tasks.push(
        getApiLiveGetAll().then((res) => {
          if (res.code === 200 && res.data) {
            recentLives.value = res.data.filter((l) => l.isFinish && l.danmakusCount > 0).slice(0, 30)
            if (recentLives.value.length > 0 && !selectedLiveId.value) {
              selectedLiveId.value = recentLives.value[0].liveId
            }
          }
        }),
      )
    }
    await Promise.all(tasks)
    const active = aiJobs.runningJobs.value.find((j) => j.kind === 'extract-live')
    if (active && recentLives.value.some((l) => l.liveId.toLowerCase() === active.targetKey.toLowerCase())) {
      selectedLiveId.value = active.targetKey
    } else if (selectedLiveId.value) {
      const matched = aiJobs.getJobByTarget('extract-live', selectedLiveId.value)
      extractResult.value = matched?.status === 'succeeded' ? matched.extractResult ?? null : null
    }
  },
)

async function runExtract() {
  if (!selectedLiveId.value || extracting.value) return
  starting.value = true
  try {
    const res = await aiJobs.startExtractLive(selectedLiveId.value)
    if (res.error) {
      toast.error(getUserErrorMessage(res.error, '提取粉丝线索失败'))
      return
    }
    if (res.job?.status === 'succeeded' && res.job.extractResult) {
      extractResult.value = res.job.extractResult
      if (res.job.extractResult.newFactsCount > 0) {
        toast.success(`从本场 ${res.job.extractResult.scannedMessages} 条样本中提取出 ${res.job.extractResult.newFactsCount} 条粉丝线索`)
        emit('changed')
      } else {
        toast.info(`已扫描 ${res.job.extractResult.scannedMessages} 条弹幕/SC，暂未发现新的粉丝线索`)
      }
    }
  } finally {
    starting.value = false
  }
}

async function quickResolve(ouid: string, factId: string, accept: boolean) {
  const res = await resolveFanCandidateFact({ oUId: ouid, factId, accept })
  if (res.code === 200) {
    if (extractResult.value) {
      extractResult.value.items = extractResult.value.items.filter((i) => i.fact.id !== factId)
    }
    broadcastFanProfileSync('updated', ouid)
    toast.success(accept ? '已采纳写入档案' : '已忽略')
    emit('changed')
  }
}
</script>

<template>
  <Dialog
    :open="open"
    @update:open="emit('update:open', $event)"
  >
    <DialogContent class="sm:max-w-[540px]">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-1.5 text-sm">
          <Sparkles class="size-4 text-brand" />
          提取直播线索
        </DialogTitle>
        <DialogDescription class="text-xs">
          AI 将扫描所选场次的 SC、上舰与高信息量弹幕，提炼生日、喜好、称呼与约定待办等待确认线索，不会覆盖已写的备注。
        </DialogDescription>
      </DialogHeader>

      <div class="space-y-3">
        <div class="flex gap-2">
          <Select v-model="selectedLiveId">
            <SelectTrigger class="flex-1">
              <SelectValue placeholder="选择一场已归档直播..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="live in recentLives"
                :key="live.liveId"
                :value="live.liveId"
              >
                {{ live.title || '未命名直播' }}（弹幕 {{ live.danmakusCount }}）
              </SelectItem>
            </SelectContent>
          </Select>
          <Button
            :disabled="!selectedLiveId || extracting"
            @click="runExtract"
          >
            <Loader2
              v-if="extracting"
              class="size-3.5 mr-1.5 animate-spin"
            />
            <span class="tabular-nums">
              {{ extracting ? `分析中 ${aiJobs.formatElapsed(currentJob)}` : '提取线索' }}
            </span>
          </Button>
        </div>

        <div
          v-if="extracting"
          class="rounded-md border border-border bg-muted/40 p-3 space-y-1.5"
        >
          <div class="flex-between gap-2 text-xs">
            <div class="flex items-center gap-2 font-medium text-foreground min-w-0">
              <Loader2 class="size-3.5 animate-spin text-brand shrink-0" />
              <span class="truncate">{{ currentJob?.phaseMessage || '正在准备分析样本…' }}</span>
            </div>
            <span class="text-[11px] text-muted-foreground tabular-nums shrink-0">
              已用时 {{ aiJobs.formatElapsed(currentJob) }}
            </span>
          </div>
          <p class="text-[11px] text-muted-foreground leading-relaxed">
            单场分析通常需要 20 秒 – 2 分钟。关闭此弹窗后任务仍会在后台继续运行，提取结果将自动进入「待确认线索」。
          </p>
        </div>

        <div
          v-else-if="currentJob?.status === 'failed' && !extractResult"
          class="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive"
        >
          {{ currentJob.error || '提取直播线索失败，请稍后重试' }}
        </div>

        <div
          v-if="extractResult && !extracting"
          class="space-y-2 max-h-[340px] overflow-y-auto scrollbar-thin"
        >
          <div class="text-[11px] text-muted-foreground tabular-nums">
            已扫描 {{ extractResult.scannedMessages }} 条互动，发现 {{ extractResult.items.length }} 条待确认线索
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
                >
                  {{ item.fact.label }}
                </Badge>
                <span class="text-xs text-foreground truncate">{{ item.fact.value }}</span>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <Button
                  size="xs"
                  variant="secondary"
                  @click="quickResolve(item.canonicalOUId, item.fact.id, true)"
                >
                  <Check class="size-3 mr-0.5" />
                  采纳
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  class="text-muted-foreground"
                  @click="quickResolve(item.canonicalOUId, item.fact.id, false)"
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
      </div>
    </DialogContent>
  </Dialog>
</template>
