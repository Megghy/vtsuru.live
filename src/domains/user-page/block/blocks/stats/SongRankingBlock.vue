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
  const rawDays = Number(o.days)
  const rawCount = Number(o.count)
  return {
    title: typeof o.title === 'string' && o.title.trim() ? o.title.trim() : '热歌点播榜',
    days: Number.isFinite(rawDays) ? Math.min(60, Math.max(7, Math.floor(rawDays))) : 30,
    count: Number.isFinite(rawCount) ? Math.min(50, Math.max(5, Math.floor(rawCount))) : 10,
    framed: typeof o.framed === 'boolean' ? o.framed : true,
    backgrounded: typeof o.backgrounded === 'boolean' ? o.backgrounded : true,
  }
})

const loading = ref(false)
const errorText = ref('')
const result = ref<PublicRankingsResult | null>(null)

watch(
  () => [props.userInfo?.id, cfg.value.days, cfg.value.count] as const,
  async ([uid, days, limit]) => {
    if (!uid || uid <= 0) {
      result.value = null
      return
    }
    loading.value = true
    errorText.value = ''
    try {
      result.value = await fetchPublicRankings(uid, 'song_request', { days, limit })
    } catch (err) {
      errorText.value = getUserErrorMessage(err, '加载热歌点播榜失败')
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
    :subtitle="`近 ${cfg.days} 天`"
    :loading="loading"
    :error-text="errorText"
    :enabled="Boolean(result?.enabled)"
    disabled-text="主播暂未公开热歌点播榜"
    empty-text="暂无点播统计"
    :items="result?.items ?? []"
    :value-formatter="(item) => `${item.value} 次`"
    :framed="cfg.framed"
    :backgrounded="cfg.backgrounded"
  />
</template>
