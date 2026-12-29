<script setup lang="ts">
import { Gift } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import { type BiliGiftConfigItem, fetchGiftConfig } from '@/api/bili-extra'
import type { ResponseUserInfo } from '@/api/generated/model'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Empty } from '@/shared/ui/empty'
import { Skeleton } from '@/shared/ui/skeleton'
import { getUserErrorMessage } from '@/shared/utils/userError'

import BlockCard from '../../BlockCard.vue'

const props = defineProps<{
  blockProps: unknown
  userInfo?: ResponseUserInfo
}>()

const cfg = computed(() => {
  const o =
    props.blockProps && typeof props.blockProps === 'object' && !Array.isArray(props.blockProps)
      ? (props.blockProps as Record<string, unknown>)
      : {}
  const rawCount = Number(o.count)
  const coinType = o.coinType === 'gold' || o.coinType === 'silver' ? o.coinType : 'all'
  return {
    title: typeof o.title === 'string' && o.title.trim() ? o.title.trim() : '礼物目录',
    coinType,
    count: Number.isFinite(rawCount) ? Math.min(60, Math.max(6, Math.floor(rawCount))) : 18,
    showBlindBox: o.showBlindBox !== false,
    framed: typeof o.framed === 'boolean' ? o.framed : true,
    backgrounded: typeof o.backgrounded === 'boolean' ? o.backgrounded : true,
  }
})

const isCatalogEnabled = computed(
  () => (props.userInfo?.extra as { enableGiftCatalog?: boolean } | undefined)?.enableGiftCatalog !== false,
)

const loading = ref(false)
const errorText = ref('')
const rawItems = ref<BiliGiftConfigItem[]>([])

watch(
  () => [props.userInfo?.biliRoomId, isCatalogEnabled.value] as const,
  async ([roomId, enabled]) => {
    if (!enabled) {
      rawItems.value = []
      return
    }
    loading.value = true
    errorText.value = ''
    try {
      rawItems.value = await fetchGiftConfig(roomId ?? 0)
    } catch (err) {
      errorText.value = getUserErrorMessage(err, '加载礼物目录失败')
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)

const visibleItems = computed(() => {
  return rawItems.value
    .filter((item) => {
      if (!cfg.value.showBlindBox && item.isBlindBox) return false
      if (cfg.value.coinType !== 'all' && item.coinType !== cfg.value.coinType) return false
      return true
    })
    .slice(0, cfg.value.count)
})

function formatGiftPrice(item: BiliGiftConfigItem) {
  if (item.coinType === 'gold') {
    const yuan = item.price / 1000
    return Number.isInteger(yuan) ? `¥${yuan}` : `¥${yuan.toFixed(1)}`
  }
  return `${item.price} 银瓜子`
}
</script>

<template>
  <BlockCard
    :framed="cfg.framed"
    :backgrounded="cfg.backgrounded"
  >
    <div class="space-y-3 min-w-0">
      <div class="flex-between gap-2 min-w-0">
        <div class="flex items-center gap-1.5 min-w-0">
          <Gift class="size-4 text-primary shrink-0" />
          <h3 class="text-sm font-semibold text-foreground truncate">{{ cfg.title }}</h3>
        </div>
        <span
          v-if="isCatalogEnabled && visibleItems.length > 0"
          class="text-xs text-muted-foreground tabular-nums shrink-0"
        >
          {{ visibleItems.length }} 项
        </span>
      </div>

      <div
        v-if="loading"
        class="grid grid-cols-2 sm:grid-cols-3 gap-2"
      >
        <Skeleton
          v-for="n in 6"
          :key="n"
          class="h-14 w-full rounded-[var(--radius)]"
        />
      </div>

      <Alert
        v-else-if="errorText"
        variant="destructive"
      >
        <AlertDescription>{{ errorText }}</AlertDescription>
      </Alert>

      <Empty
        v-else-if="!isCatalogEnabled"
        size="small"
        description="主播暂未公开礼物目录"
      />

      <Empty
        v-else-if="visibleItems.length === 0"
        size="small"
        description="暂无匹配的礼物配置"
      />

      <div
        v-else
        class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 min-w-0"
      >
        <div
          v-for="item in visibleItems"
          :key="item.id"
          class="flex items-center gap-2 p-2 rounded-[var(--radius)] border border-border/70 bg-muted/40 min-w-0"
        >
          <img
            v-if="item.imgBasic"
            :src="item.imgBasic"
            :alt="item.name"
            loading="lazy"
            referrerpolicy="no-referrer"
            class="size-8 rounded object-contain shrink-0"
          />
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1 min-w-0">
              <span class="text-xs font-medium text-foreground truncate">{{ item.name }}</span>
              <Badge
                v-if="item.isBlindBox"
                variant="secondary"
                size="sm"
                class="shrink-0"
              >
                盲盒
              </Badge>
            </div>
            <div class="text-[11px] text-muted-foreground tabular-nums">{{ formatGiftPrice(item) }}</div>
          </div>
        </div>
      </div>
    </div>
  </BlockCard>
</template>
