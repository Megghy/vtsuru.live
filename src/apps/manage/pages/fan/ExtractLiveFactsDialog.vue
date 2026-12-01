<script setup lang="ts">
import { Check, Loader2, Sparkles } from 'lucide-vue-next'
import { ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import {
  extractLiveFanFacts,
  type ExtractLiveFactsResponse,
  resolveFanCandidateFact,
} from '@/api/fanProfile'
import { getApiLiveGetAll } from '@/api/generated/live/live'
import type { ResponseLiveInfoModel } from '@/api/generated/model'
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

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  changed: []
}>()

const recentLives = ref<ResponseLiveInfoModel[]>([])
const selectedLiveId = ref('')
const extracting = ref(false)
const extractResult = ref<ExtractLiveFactsResponse | null>(null)

watch(
  () => props.open,
  async (isOpen) => {
    if (!isOpen) return
    extractResult.value = null
    if (recentLives.value.length === 0) {
      const res = await getApiLiveGetAll()
      if (res.code === 200 && res.data) {
        recentLives.value = res.data.filter((l) => l.isFinish && l.danmakusCount > 0).slice(0, 30)
        if (recentLives.value.length > 0 && !selectedLiveId.value) {
          selectedLiveId.value = recentLives.value[0].liveId
        }
      }
    }
  },
)

async function runExtract() {
  if (!selectedLiveId.value || extracting.value) return
  extracting.value = true
  try {
    const res = await extractLiveFanFacts(selectedLiveId.value)
    if (res.code === 200 && res.data) {
      extractResult.value = res.data
      if (res.data.newFactsCount > 0) {
        toast.success(`从本场 ${res.data.scannedMessages} 条样本中挖掘出 ${res.data.newFactsCount} 条新线索`)
        emit('changed')
      } else {
        toast.info(`已扫描 ${res.data.scannedMessages} 条弹幕/SC，暂未发现新的个人情报`)
      }
    } else {
      toast.error(res.message || '情报挖掘失败')
    }
  } finally {
    extracting.value = false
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
          从单场直播挖掘粉丝情报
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
            开始挖掘
          </Button>
        </div>

        <div
          v-if="extractResult"
          class="space-y-2 max-h-[340px] overflow-y-auto scrollbar-thin"
        >
          <div class="text-[11px] text-muted-foreground tabular-nums">
            已扫描 {{ extractResult.scannedMessages }} 条互动，发现 {{ extractResult.items.length }} 条待审核线索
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
