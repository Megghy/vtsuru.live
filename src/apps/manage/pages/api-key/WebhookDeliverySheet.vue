<script setup lang="ts">
import { RefreshCw } from 'lucide-vue-next'
import { ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import {
  FALLBACK_EVENT_TYPE_OPTIONS,
  listWebhookDeliveries,
  type WebhookDeliveryLogItem,
  type WebhookEndpointInfo,
} from '@/api/webhookEndpoint'
import { PageSkeleton } from '@/shared/motion'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Empty } from '@/shared/ui/empty'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/shared/ui/sheet'
import { getUserErrorMessage } from '@/shared/utils'

const props = defineProps<{
  open: boolean
  endpoints: WebhookEndpointInfo[]
  selectedEndpointId: number | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'update:selectedEndpointId': [value: number]
}>()

const loading = ref(false)
const onlyFailed = ref(false)
const items = ref<WebhookDeliveryLogItem[]>([])
const totalFailed = ref(0)
let loadGen = 0

const EVENT_SUMMARY_LABELS = new Map<string, string>([
  ['batch', '批量事件'],
  ['webhook.ping', '连通测试'],
  ...FALLBACK_EVENT_TYPE_OPTIONS.map((item) => [item.type, item.label] as [string, string]),
])

function formatEventSummary(summary: string): string {
  return EVENT_SUMMARY_LABELS.get(summary) ?? summary
}

function formatTime(ts?: number | null) {
  if (!ts) return '—'
  const normalized = ts < 1e12 ? ts * 1000 : ts
  return new Date(normalized).toLocaleString('zh-CN', { hour12: false })
}

async function loadDeliveries(clearExisting = false) {
  const endpointId = props.selectedEndpointId ?? props.endpoints[0]?.id
  const gen = ++loadGen
  if (clearExisting) {
    items.value = []
    totalFailed.value = 0
  }
  if (!endpointId) {
    items.value = []
    totalFailed.value = 0
    loading.value = false
    return
  }
  loading.value = true
  try {
    const res = await listWebhookDeliveries({
      endpointId,
      onlyFailed: onlyFailed.value,
      limit: 50,
    })
    if (gen !== loadGen) return
    items.value = res.items
    totalFailed.value = res.totalFailed
  } catch (err) {
    if (gen !== loadGen) return
    items.value = []
    totalFailed.value = 0
    toast.error(getUserErrorMessage(err, '加载投递记录失败'))
  } finally {
    if (gen === loadGen) {
      loading.value = false
    }
  }
}

watch(
  () => [props.open, props.selectedEndpointId, onlyFailed.value] as const,
  ([isOpen, nextId], prev) => {
    if (!isOpen) {
      loadGen++
      loading.value = false
      return
    }
    const queryChanged = !prev || prev[1] !== nextId || prev[2] !== onlyFailed.value
    void loadDeliveries(queryChanged)
  },
)
</script>

<template>
  <Sheet
    :open="props.open"
    @update:open="emit('update:open', $event)"
  >
    <SheetContent
      side="right"
      class="w-full sm:max-w-xl flex flex-col"
    >
      <SheetHeader>
        <SheetTitle>Webhook 投递记录</SheetTitle>
        <SheetDescription class="text-xs">
          最近投递记录（累计失败 {{ totalFailed }} 次）
        </SheetDescription>
      </SheetHeader>

      <div class="flex items-center gap-2 py-2 flex-wrap">
        <div class="w-48">
          <Select
            :model-value="props.selectedEndpointId ? String(props.selectedEndpointId) : ''"
            @update:model-value="(val) => { if (val) emit('update:selectedEndpointId', Number(val)) }"
          >
            <SelectTrigger class="w-full">
              <SelectValue placeholder="选择端点" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="ep in props.endpoints"
                :key="ep.id"
                :value="String(ep.id)"
              >
                {{ ep.name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <label class="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer px-2 select-none">
          <Checkbox
            :checked="onlyFailed"
            @update:checked="onlyFailed = $event"
          />
          仅看失败
        </label>

        <Button
          variant="outline"
          class="ml-auto"
          :disabled="loading"
          @click="loadDeliveries(false)"
        >
          <RefreshCw
            class="size-3.5 mr-1"
            :class="{ 'animate-spin': loading }"
          />
          刷新
        </Button>
      </div>

      <div class="flex-1 min-h-0 overflow-y-auto scrollbar-thin space-y-2 pr-1">
        <PageSkeleton
          v-if="loading && items.length === 0"
          variant="rows"
          :count="5"
        />

        <Empty
          v-else-if="items.length === 0"
          description="暂无投递记录"
        />

        <div
          v-for="item in items"
          :key="`${item.deliveryId}_${item.attempt}`"
          class="p-2.5 rounded-lg border border-border/80 bg-muted/20 space-y-1.5"
        >
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-1.5 flex-wrap">
              <Badge
                :variant="item.isSuccess ? 'success' : 'destructive'"
                size="xs"
                class="font-mono"
              >
                {{ item.statusCode != null ? `HTTP ${item.statusCode}` : item.isSuccess ? '成功' : '失败' }}
              </Badge>
              <span class="text-xs font-medium text-foreground">{{ formatEventSummary(item.eventTypeSummary) }}</span>
              <Badge
                variant="secondary"
                size="xs"
                class="tabular-nums"
              >
                {{ item.eventCount }} 条
              </Badge>
              <Badge
                v-if="item.attempt > 1"
                variant="outline"
                size="xs"
                class="tabular-nums"
              >
                第 {{ item.attempt }} 次尝试
              </Badge>
            </div>
            <span class="text-[11px] text-muted-foreground tabular-nums">
              {{ item.durationMs }} ms · {{ formatTime(item.createdAt) }}
            </span>
          </div>

          <div class="text-[11px] font-mono text-muted-foreground break-all">
            投递编号：{{ item.deliveryId }}
          </div>

          <div
            v-if="item.errorMessage"
            class="text-[11px] text-destructive break-all"
          >
            {{ item.errorMessage }}
          </div>

          <pre
            v-if="item.responseSnippet"
            class="p-2 rounded bg-muted text-[11px] font-mono text-muted-foreground whitespace-pre-wrap break-all max-h-28 overflow-y-auto scrollbar-thin m-0"
          >{{ item.responseSnippet }}</pre>
        </div>
      </div>
    </SheetContent>
  </Sheet>
</template>
