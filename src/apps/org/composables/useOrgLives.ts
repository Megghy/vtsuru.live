import { computed, inject, provide, ref } from 'vue'
import type { InjectionKey } from 'vue'

import { unwrapOk } from '@/api/query'
import { getUserErrorMessage, toast } from '@/shared/utils'

import { getOrgLives } from '../api'
import type { OrgLiveItem } from '../types'
import type { OrgContext } from './useOrgContext'

export type LiveSortKey = 'startAt' | 'income' | 'interaction' | 'danmaku'
export type LiveRangePreset = '7d' | '30d' | 'thisMonth' | 'lastMonth' | '60d' | '180d'

function resolveLiveRange(preset: LiveRangePreset): { from: number; to: number } {
  const now = new Date()
  if (preset === '7d') return { from: Date.now() - 7 * 86_400_000, to: Date.now() }
  if (preset === '30d') return { from: Date.now() - 30 * 86_400_000, to: Date.now() }
  if (preset === '60d') return { from: Date.now() - 60 * 86_400_000, to: Date.now() }
  if (preset === '180d') return { from: Date.now() - 180 * 86_400_000, to: Date.now() }
  if (preset === 'thisMonth') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
    return { from: start, to: Date.now() }
  }
  const start = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime()
  const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999).getTime()
  return { from: start, to: end }
}

export function useOrgLives(ctx: OrgContext) {
  const lives = ref<OrgLiveItem[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<string | null>(null)

  const streamerFilter = ref<number>(0)
  const sortKey = ref<LiveSortKey>('startAt')
  const rangePreset = ref<LiveRangePreset>('30d')
  const livingOnly = ref(false)
  const search = ref('')

  const view = computed(() => {
    let list = lives.value
    if (livingOnly.value) list = list.filter((i) => !i.live.isFinish)
    if (streamerFilter.value > 0) list = list.filter((i) => i.streamer.id === streamerFilter.value)
    if (search.value.trim()) {
      const q = search.value.trim().toLowerCase()
      list = list.filter((i) => i.live.title.toLowerCase().includes(q) || i.streamer.name.toLowerCase().includes(q))
    }
    const effectiveSort = sortKey.value === 'income' && !ctx.canViewRevenue.value ? 'startAt' : sortKey.value
    return [...list].toSorted((a, b) => {
      switch (effectiveSort) {
        case 'income':
          return b.live.totalIncomeWithGuard - a.live.totalIncomeWithGuard
        case 'interaction':
          return b.live.interactionCount - a.live.interactionCount
        case 'danmaku':
          return b.live.danmakusCount - a.live.danmakusCount
        default:
          return b.live.startAt - a.live.startAt
      }
    })
  })

  function reset() {
    lives.value = []
    loaded.value = false
    error.value = null
    streamerFilter.value = 0
    livingOnly.value = false
  }

  async function load(force = false, preset = rangePreset.value) {
    if (!ctx.orgId.value) return
    if (loaded.value && !force && preset === rangePreset.value) return
    rangePreset.value = preset
    loading.value = true
    error.value = null
    try {
      const { from, to } = resolveLiveRange(preset)
      lives.value = unwrapOk(
        await getOrgLives(ctx.orgId.value, { from, to }),
        '加载直播记录失败',
      )
      loaded.value = true
    } catch (err) {
      const msg = getUserErrorMessage(err, '加载直播记录失败')
      error.value = msg
      toast.error(msg)
    } finally {
      loading.value = false
    }
  }

  return {
    lives,
    loading,
    loaded,
    error,
    streamerFilter,
    sortKey,
    rangePreset,
    livingOnly,
    search,
    view,
    reset,
    load,
  }
}

export type OrgLivesStore = ReturnType<typeof useOrgLives>

const LIVES_KEY: InjectionKey<OrgLivesStore> = Symbol('org-lives')

export function provideOrgLives(ctx: OrgContext): OrgLivesStore {
  const store = useOrgLives(ctx)
  provide(LIVES_KEY, store)
  return store
}

export function injectOrgLives(): OrgLivesStore {
  const store = inject(LIVES_KEY)
  if (!store) throw new Error('injectOrgLives 必须在 provideOrgLives 之后调用')
  return store
}
