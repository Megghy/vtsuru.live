<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import type { ResponseUserInfo } from '@/api/generated/model'
import { fetchPublicRankings, type PublicRankingsResult } from '@/api/publicStats'
import { getUserErrorMessage } from '@/shared/utils/userError'

import PublicStatsRankingView from './PublicStatsRankingView.vue'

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
  return {
    title: typeof o.title === 'string' && o.title.trim() ? o.title.trim() : '粉丝牌排行',
    count: Number.isFinite(rawCount) ? Math.min(50, Math.max(5, Math.floor(rawCount))) : 10,
    framed: typeof o.framed === 'boolean' ? o.framed : true,
    backgrounded: typeof o.backgrounded === 'boolean' ? o.backgrounded : true,
  }
})

const loading = ref(false)
const errorText = ref('')
const result = ref<PublicRankingsResult | null>(null)

watch(
  () => [props.userInfo?.id, cfg.value.count] as const,
  async ([uid, limit]) => {
    if (!uid || uid <= 0) {
      result.value = null
      return
    }
    loading.value = true
    errorText.value = ''
    try {
      result.value = await fetchPublicRankings(uid, 'medal', { days: 30, limit })
    } catch (err) {
      errorText.value = getUserErrorMessage(err, '加载粉丝牌排行失败')
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)
</script>

<template>
  <PublicStatsRankingView
    :title="cfg.title"
    :loading="loading"
    :error-text="errorText"
    :enabled="Boolean(result?.enabled)"
    disabled-text="主播暂未公开粉丝牌排行"
    empty-text="暂无粉丝牌记录"
    :items="result?.items ?? []"
    :value-formatter="(item) => `Lv.${item.value}`"
    :framed="cfg.framed"
    :backgrounded="cfg.backgrounded"
  />
</template>
