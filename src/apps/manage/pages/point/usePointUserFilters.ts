import { useDebounceFn } from '@vueuse/core'
import { computed, onScopeDispose, type Ref, ref, watch } from 'vue'

import {
  type AuthFilterValue,
  type BatchAdjustByFilterResult,
  batchAdjustPointsByFilter,
  type GuardFilterValue,
  type OrderFilterValue,
  type PointUserFilterCriteria,
} from '@/api/point-batch'

export function usePointUserFilters(initialAuth: AuthFilterValue = 'all') {
  const keyword = ref('')
  const debouncedKeyword = ref('')
  const authFilter = ref<AuthFilterValue>(initialAuth)
  const guardFilter = ref<GuardFilterValue>('all')
  const minPoint = ref<number | undefined>(undefined)
  const maxPoint = ref<number | undefined>(undefined)
  const activeWithinDays = ref<string>('all')
  const checkInWithinDays = ref<string>('all')
  const orderFilter = ref<OrderFilterValue>('all')
  const fanStage = ref<string>('__all__')
  const fanTag = ref<string>('__all__')
  const onlyStarred = ref(false)
  const showAdvanced = ref(false)

  const syncKeyword = useDebounceFn((value: string) => {
    debouncedKeyword.value = value
  }, 260)

  watch(keyword, (val) => {
    syncKeyword(val)
  })

  const criteria = computed<PointUserFilterCriteria>(() => ({
    keyword: debouncedKeyword.value.trim() || null,
    onlyAuthed: authFilter.value === 'all' ? null : authFilter.value === 'authed',
    minPoint: typeof minPoint.value === 'number' && Number.isFinite(minPoint.value) ? minPoint.value : null,
    maxPoint: typeof maxPoint.value === 'number' && Number.isFinite(maxPoint.value) ? maxPoint.value : null,
    guardFilter: guardFilter.value === 'all' ? null : guardFilter.value,
    activeWithinDays: activeWithinDays.value !== 'all' ? Number(activeWithinDays.value) : null,
    checkInWithinDays: checkInWithinDays.value !== 'all' ? Number(checkInWithinDays.value) : null,
    hasOrders: orderFilter.value === 'all' ? null : orderFilter.value === 'has_orders',
    fanTag: fanTag.value !== '__all__' ? fanTag.value : null,
    fanStage: fanStage.value !== '__all__' ? fanStage.value : null,
    onlyStarred: onlyStarred.value ? true : null,
  }))

  const advancedCount = computed(() => {
    let count = 0
    if (criteria.value.minPoint !== null || criteria.value.maxPoint !== null) count += 1
    if (criteria.value.activeWithinDays !== null) count += 1
    if (criteria.value.checkInWithinDays !== null) count += 1
    if (criteria.value.hasOrders !== null) count += 1
    if (criteria.value.fanTag) count += 1
    if (criteria.value.fanStage) count += 1
    if (criteria.value.onlyStarred) count += 1
    return count
  })

  const hasAnyActiveFilter = computed(
    () =>
      Boolean(debouncedKeyword.value.trim()) ||
      authFilter.value !== 'all' ||
      guardFilter.value !== 'all' ||
      advancedCount.value > 0,
  )

  function setKeywordImmediate(val: string) {
    keyword.value = val
    debouncedKeyword.value = val
  }

  function reset() {
    keyword.value = ''
    debouncedKeyword.value = ''
    authFilter.value = 'all'
    guardFilter.value = 'all'
    minPoint.value = undefined
    maxPoint.value = undefined
    activeWithinDays.value = 'all'
    checkInWithinDays.value = 'all'
    orderFilter.value = 'all'
    fanStage.value = '__all__'
    fanTag.value = '__all__'
    onlyStarred.value = false
  }

  const filterSources = [
    debouncedKeyword,
    authFilter,
    guardFilter,
    minPoint,
    maxPoint,
    activeWithinDays,
    checkInWithinDays,
    orderFilter,
    fanStage,
    fanTag,
    onlyStarred,
  ] as const

  return {
    keyword,
    debouncedKeyword,
    authFilter,
    guardFilter,
    minPoint,
    maxPoint,
    activeWithinDays,
    checkInWithinDays,
    orderFilter,
    fanStage,
    fanTag,
    onlyStarred,
    showAdvanced,
    criteria,
    advancedCount,
    hasAnyActiveFilter,
    filterSources,
    setKeywordImmediate,
    reset,
  }
}

/** 统一管理按筛选条件 dryRun 预览的立即失效、防抖与竞态守卫 */
export function useFilteredBatchPreview(options: {
  enabled: Ref<boolean>
  criteria: Ref<PointUserFilterCriteria>
  delta: Ref<number>
  reason: Ref<string>
  excludeKeys: Ref<string[]>
}) {
  const preview = ref<BatchAdjustByFilterResult | null>(null)
  const loading = ref(false)
  const failed = ref(false)
  let seq = 0
  let debounceTimer: ReturnType<typeof setTimeout> | null = null

  function clearTimer() {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer)
      debounceTimer = null
    }
  }

  function invalidate() {
    clearTimer()
    seq += 1
    preview.value = null
    failed.value = false
    loading.value = false
  }

  async function runNow() {
    clearTimer()
    if (!options.enabled.value || !options.delta.value || options.delta.value === 0) {
      invalidate()
      return
    }
    const currentSeq = ++seq
    preview.value = null
    failed.value = false
    loading.value = true
    try {
      const res = await batchAdjustPointsByFilter({
        filter: options.criteria.value,
        delta: options.delta.value,
        reason: options.reason.value.trim() || null,
        excludeKeys: options.excludeKeys.value.length > 0 ? options.excludeKeys.value : null,
        dryRun: true,
      })
      if (currentSeq === seq) {
        preview.value = res
      }
    } catch {
      if (currentSeq === seq) {
        preview.value = null
        failed.value = true
      }
    } finally {
      if (currentSeq === seq) {
        loading.value = false
      }
    }
  }

  watch(
    [options.enabled, options.delta, options.excludeKeys, options.criteria],
    ([isEnabled], [wasEnabled]) => {
      invalidate()
      if (!isEnabled || !options.delta.value || options.delta.value === 0) return
      if (!wasEnabled) {
        // 首次打开弹窗或刚进入筛选全选模式时立即核算
        void runNow()
        return
      }
      // 已打开状态下参数变动：立即失效旧预览并防抖重新核算
      loading.value = true
      debounceTimer = setTimeout(() => {
        debounceTimer = null
        void runNow()
      }, 240)
    },
    { immediate: true },
  )

  onScopeDispose(() => {
    clearTimer()
  })

  const ready = computed(() => !loading.value && !failed.value && preview.value !== null)

  return {
    preview,
    loading,
    failed,
    ready,
    invalidate,
    runNow,
  }
}
