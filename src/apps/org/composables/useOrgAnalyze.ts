import { computed, ref } from 'vue'

import { unwrapOk } from '@/api/query'
import { getUserErrorMessage, toast } from '@/shared/utils'

import { getOrgAnalyze } from '../api'
import type { AnalyzeData } from '../types'
import type { OrgContext } from './useOrgContext'

export type AnalyzePreset = '7d' | '30d' | 'thisMonth' | 'lastMonth' | '60d' | '90d' | 'custom'

export function resolveAnalyzePresetRange(
  preset: AnalyzePreset,
  customStart?: string,
  customEnd?: string,
): { days?: number; from?: number; to?: number; label: string } {
  const now = new Date()
  if (preset === '7d') return { days: 7, label: '近 7 天' }
  if (preset === '30d') return { days: 30, label: '近 30 天' }
  if (preset === '60d') return { days: 60, label: '近 60 天' }
  if (preset === '90d') return { days: 90, label: '近 90 天' }
  if (preset === 'thisMonth') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1)
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
    return { from: start.getTime(), to: end.getTime(), label: `${now.getFullYear()}年${now.getMonth() + 1}月` }
  }
  if (preset === 'lastMonth') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999)
    return { from: start.getTime(), to: end.getTime(), label: `${start.getFullYear()}年${start.getMonth() + 1}月` }
  }
  if (customStart && customEnd) {
    const s = new Date(`${customStart}T00:00:00`)
    const e = new Date(`${customEnd}T23:59:59`)
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && s <= e) {
      return { from: s.getTime(), to: e.getTime(), label: `${customStart} 至 ${customEnd}` }
    }
  }
  return { days: 30, label: '近 30 天' }
}

export function useOrgAnalyze(ctx: OrgContext) {
  const data = ref<AnalyzeData | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const preset = ref<AnalyzePreset>('30d')
  const customStart = ref('')
  const customEnd = ref('')
  const groupFilter = ref<number | undefined>(undefined)

  const rangeInfo = computed(() => resolveAnalyzePresetRange(preset.value, customStart.value, customEnd.value))

  const summary = computed(() => {
    if (!data.value?.summary) return null
    if (preset.value === '7d') return data.value.summary.last7Days
    if (preset.value === '30d') return data.value.summary.last30Days
    return data.value.summary.customRange ?? data.value.summary.last30Days
  })

  const hasChartData = computed(() => !!data.value && Object.keys(data.value.chartData || {}).length > 0)

  async function load() {
    if (!ctx.orgId.value) return
    loading.value = true
    error.value = null
    try {
      const r = rangeInfo.value
      data.value = unwrapOk(
        await getOrgAnalyze(ctx.orgId.value, {
          ...(r.from && r.to ? { from: r.from, to: r.to } : { days: r.days ?? 30 }),
          ...(groupFilter.value !== undefined ? { groupId: groupFilter.value } : {}),
        }),
        '加载分析数据失败',
      )
    } catch (err) {
      const msg = getUserErrorMessage(err, '加载分析数据失败')
      error.value = msg
      toast.error(msg)
    } finally {
      loading.value = false
    }
  }

  return { data, loading, error, preset, customStart, customEnd, groupFilter, rangeInfo, summary, hasChartData, load }
}
