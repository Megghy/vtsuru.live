<script setup lang="ts">
import { Check, Inbox, Loader2, Sparkles, UserCheck, X } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import {
  batchResolveFanFacts,
  getPendingFactsInbox,
  type PendingFactInboxItem,
  resolveFanCandidateFact,
} from '@/api/fanProfile'
import { useFanPrivacy } from '@/shared/composables/useFanPrivacy'
import { broadcastFanProfileSync } from '@/shared/composables/useFanProfileSync'
import { getUserErrorMessage } from '@/shared/utils'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Skeleton } from '@/shared/ui/skeleton'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  changed: []
  openFan: [ouid: string, uid?: number | null]
}>()

const { privacyMode } = useFanPrivacy()

const loading = ref(false)
const submitting = ref(false)
const items = ref<PendingFactInboxItem[]>([])
const kindFilter = ref<string>('all')
const selectedKeys = ref<Set<string>>(new Set())

function itemKey(item: PendingFactInboxItem) {
  return `${item.canonicalOUId}::${item.fact.id}`
}

const filteredItems = computed(() => {
  if (kindFilter.value === 'all') return items.value
  return items.value.filter((i) => i.fact.kind === kindFilter.value)
})

const allFilteredSelected = computed(
  () => filteredItems.value.length > 0 && filteredItems.value.every((i) => selectedKeys.value.has(itemKey(i))),
)

async function loadInbox() {
  loading.value = true
  try {
    const res = await getPendingFactsInbox()
    if (res.code === 200 && res.data) {
      items.value = res.data
      selectedKeys.value = new Set()
    } else {
      toast.error(getUserErrorMessage(res.message, '加载待确认线索失败'))
    }
  } finally {
    loading.value = false
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      kindFilter.value = 'all'
      void loadInbox()
    }
  },
)

function toggleSelect(item: PendingFactInboxItem, checked: boolean) {
  const next = new Set(selectedKeys.value)
  const key = itemKey(item)
  if (checked) next.add(key)
  else next.delete(key)
  selectedKeys.value = next
}

function toggleSelectAll(checked: boolean) {
  const next = new Set(selectedKeys.value)
  for (const item of filteredItems.value) {
    const key = itemKey(item)
    if (checked) next.add(key)
    else next.delete(key)
  }
  selectedKeys.value = next
}

async function handleSingleResolve(item: PendingFactInboxItem, accept: boolean) {
  if (submitting.value) return
  submitting.value = true
  try {
    const res = await resolveFanCandidateFact({
      oUId: item.canonicalOUId,
      uId: item.uId ?? undefined,
      factId: item.fact.id,
      accept,
    })
    if (res.code === 200) {
      const key = itemKey(item)
      items.value = items.value.filter((x) => itemKey(x) !== key)
      const next = new Set(selectedKeys.value)
      next.delete(key)
      selectedKeys.value = next
      emit('changed')
      broadcastFanProfileSync('updated', item.canonicalOUId)
      toast.success(accept ? '已采纳并写入档案' : '已忽略该线索')
    } else {
      toast.error(getUserErrorMessage(res.message, '处理失败'))
    }
  } finally {
    submitting.value = false
  }
}

async function handleBatchResolve(accept: boolean) {
  const targets = items.value.filter((i) => selectedKeys.value.has(itemKey(i)))
  if (targets.length === 0 || submitting.value) return
  submitting.value = true
  try {
    const res = await batchResolveFanFacts({
      items: targets.map((t) => ({ canonicalOUId: t.canonicalOUId, factId: t.fact.id })),
      accept,
    })
    if (res.code === 200) {
      const resolvedSet = new Set(targets.map((t) => itemKey(t)))
      items.value = items.value.filter((i) => !resolvedSet.has(itemKey(i)))
      selectedKeys.value = new Set()
      emit('changed')
      broadcastFanProfileSync('batch')
      toast.success(accept ? `已批量采纳 ${res.data ?? targets.length} 条线索` : `已批量忽略 ${res.data ?? targets.length} 条线索`)
    } else {
      toast.error(getUserErrorMessage(res.message, '批量处理失败'))
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog
    :open="open"
    @update:open="emit('update:open', $event)"
  >
    <DialogContent class="sm:max-w-[680px] p-0 gap-0 overflow-hidden">
      <div class="px-5 py-4 border-b border-border space-y-3">
        <DialogHeader class="space-y-0.5 text-left">
          <DialogTitle class="text-sm flex items-center gap-1.5">
            <Inbox class="size-4 text-brand" />
            待确认线索
            <Badge
              v-if="items.length > 0"
              variant="secondary"
              class="text-[11px] tabular-nums"
            >
              {{ items.length }}
            </Badge>
          </DialogTitle>
          <DialogDescription class="text-xs">
            集中审核从直播弹幕与 SC 中提炼的粉丝线索，采纳后自动归入对应粉丝的生日、喜好、约定待办或印象片段，不会覆盖手写备注。
          </DialogDescription>
        </DialogHeader>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <label class="flex items-center gap-1.5 text-xs cursor-pointer select-none">
              <Checkbox
                :model-value="allFilteredSelected"
                :disabled="filteredItems.length === 0"
                @update:model-value="toggleSelectAll(Boolean($event))"
              />
              <span>全选当前（{{ selectedKeys.size }}）</span>
            </label>

            <Select v-model="kindFilter">
              <SelectTrigger class="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部类型</SelectItem>
                <SelectItem value="birthday">生日</SelectItem>
                <SelectItem value="todo">约定待办</SelectItem>
                <SelectItem value="likes">喜好话题</SelectItem>
                <SelectItem value="taboo">忌讳注意</SelectItem>
                <SelectItem value="nickname">称呼</SelectItem>
                <SelectItem value="pronunciation">读音</SelectItem>
                <SelectItem value="tag">标签</SelectItem>
                <SelectItem value="memory">记忆片段</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="flex items-center gap-1.5">
            <Button
              size="xs"
              variant="default"
              :disabled="selectedKeys.size === 0 || submitting"
              @click="handleBatchResolve(true)"
            >
              <Loader2
                v-if="submitting"
                class="size-3 mr-1 animate-spin"
              />
              <Check
                v-else
                class="size-3 mr-1"
              />
              批量采纳 ({{ selectedKeys.size }})
            </Button>
            <Button
              size="xs"
              variant="outline"
              :disabled="selectedKeys.size === 0 || submitting"
              @click="handleBatchResolve(false)"
            >
              <X class="size-3 mr-1" />
              批量忽略
            </Button>
          </div>
        </div>
      </div>

      <ScrollArea class="max-h-[64vh] [&_[data-reka-scroll-area-viewport]>div]:!block">
        <div
          v-if="loading"
          class="p-4 space-y-2.5"
        >
          <Skeleton
            v-for="i in 5"
            :key="i"
            class="h-16 rounded-md"
          />
        </div>

        <div
          v-else-if="filteredItems.length > 0"
          class="divide-y divide-border"
        >
          <div
            v-for="item in filteredItems"
            :key="itemKey(item)"
            class="px-5 py-3 flex items-start gap-3 hover:bg-muted/30 transition-colors"
          >
            <Checkbox
              class="mt-1"
              :model-value="selectedKeys.has(itemKey(item))"
              @update:model-value="toggleSelect(item, Boolean($event))"
            />

            <div class="min-w-0 flex-1 space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
                  <button
                    type="button"
                    class="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground hover:text-primary transition-colors"
                    @click="emit('openFan', item.canonicalOUId, item.uId)"
                  >
                    <img
                      v-if="item.avatar"
                      :src="item.avatar"
                      referrerpolicy="no-referrer"
                      class="size-5 rounded-full object-cover border border-border shrink-0"
                    />
                    <UserCheck
                      v-else
                      class="size-3.5 text-muted-foreground"
                    />
                    <span class="truncate">{{ privacyMode ? '•••' : item.displayName }}</span>
                  </button>
                  <Badge
                    variant="outline"
                    class="text-[10px]"
                  >
                    {{ item.fact.label || item.fact.kind }}
                  </Badge>
                  <span class="text-xs font-medium text-foreground">
                    {{ privacyMode && item.fact.kind === 'birthday' ? '••月••日' : item.fact.value }}
                  </span>
                </div>

                <div class="flex items-center gap-1 shrink-0">
                  <Button
                    size="xs"
                    variant="secondary"
                    :disabled="submitting"
                    @click="handleSingleResolve(item, true)"
                  >
                    <Check class="size-3 mr-0.5" />
                    采纳
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    class="text-muted-foreground"
                    :disabled="submitting"
                    @click="handleSingleResolve(item, false)"
                  >
                    忽略
                  </Button>
                </div>
              </div>

              <p
                v-if="item.fact.evidence"
                class="text-[11px] text-muted-foreground bg-muted/40 rounded px-2.5 py-1 wrap-anywhere"
              >
                <Sparkles class="size-3 inline-block mr-1 text-brand align-text-bottom" />
                原话：「{{ privacyMode ? '已开启防露屏遮罩' : item.fact.evidence }}」
              </p>
            </div>
          </div>
        </div>

        <div
          v-else
          class="p-10"
        >
          <Empty description="当前没有待确认线索" />
        </div>
      </ScrollArea>
    </DialogContent>
  </Dialog>
</template>
