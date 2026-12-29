import { useIntervalFn } from '@vueuse/core'
import { defineStore } from 'pinia'
import { computed, reactive, ref, shallowRef, triggerRef, watch } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import type { EventModel } from '@/api/client-types'
import { getApiLiveCurrent, getApiLiveGet } from '@/api/generated/live/live'
import { EventDataTypes, GuardLevel } from '@/api/generated/model'
import { isTauri } from '@/shared/config'
import { fetchOfficialLiveStats, officialLiveStats } from '@/shared/services/officialLiveStats'
import { getDeletedSuperChatIds } from '@/shared/utils/danmakuWindowEvents'
import { getUserErrorMessage } from '@/shared/utils'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'

import { clearArchive, pruneArchive } from '../core/archive'
import { CardGrid } from '../core/cardGrid'
import type { LiveHighlightMarker } from '../core/db'
import { dashboardDB } from '../core/db'
import { createSearchPredicate, collapseRepeatedDanmaku, type CollapsedDanmakuEvent } from '../core/search'
import type { DashboardEvent } from '../core/types'
import {
  eventFingerprint,
  isServerBackfillKey,
  normalizeEvent,
  normalizeServerDanmakuList,
  panelOf,
  userKeyOf,
} from '../core/types'
import { filterByPaidReadMode, useDashboardSettings } from './settings'
import { useDashboardStats } from './stats'
import { useFanProfiles } from './fanProfiles'
import { useUserNotes } from './userNotes'

const MAX_MESSAGES = 3000
const MAX_INTERACTIONS = 500
const MAX_PAID = 2000
const MAX_TRACKED_KEYS = 10_000
const FLUSH_MS = 1000
const RELOAD_COMMAND = '/vt reload'

function addBoundedKey(set: Set<string>, key: string, max = MAX_TRACKED_KEYS) {
  if (set.has(key)) return
  if (set.size >= max) {
    const oldest = set.values().next().value
    if (oldest !== undefined) set.delete(oldest)
  }
  set.add(key)
}

function filterUnmatchedEvents(
  candidates: readonly DashboardEvent[],
  existingKeys: Set<string>,
  fpCounts: Map<string, number>,
): DashboardEvent[] {
  // 第一遍先消耗所有精确键命中的指纹配额，避免依赖数组顺序导致同秒重复事件被误删
  const remaining: DashboardEvent[] = []
  for (const ev of candidates) {
    if (existingKeys.has(ev.key)) {
      const fp = eventFingerprint(ev)
      const count = fpCounts.get(fp) ?? 0
      if (count > 0) fpCounts.set(fp, count - 1)
    } else {
      remaining.push(ev)
    }
  }

  const additions: DashboardEvent[] = []
  for (const ev of remaining) {
    const fp = eventFingerprint(ev)
    const count = fpCounts.get(fp) ?? 0
    if (count > 0) {
      fpCounts.set(fp, count - 1)
      continue
    }
    existingKeys.add(ev.key)
    additions.push(ev)
  }
  return additions
}

function mergeBucket(
  existing: DashboardEvent[],
  incoming: DashboardEvent[],
  source: 'local' | 'server',
  max: number,
): { list: DashboardEvent[]; changed: boolean } {
  if (!incoming.length) return { list: existing, changed: false }

  if (source === 'server') {
    const existingKeys = new Set(existing.map((e) => e.key))
    const fpCounts = new Map<string, number>()
    for (const e of existing) {
      const fp = eventFingerprint(e)
      fpCounts.set(fp, (fpCounts.get(fp) ?? 0) + 1)
    }
    const additions = filterUnmatchedEvents(incoming, existingKeys, fpCounts)
    if (!additions.length) return { list: existing, changed: false }
    const merged = [...existing, ...additions].toSorted((a, b) => a.time - b.time)
    return { list: merged.slice(-max), changed: true }
  }

  // 本地缓存优先于同指纹的服务端回填条目，同时保留已到达的实时事件
  const liveOrLocal: DashboardEvent[] = []
  const backfill: DashboardEvent[] = []
  for (const e of existing) {
    if (isServerBackfillKey(e.key)) backfill.push(e)
    else liveOrLocal.push(e)
  }

  const primaryKeys = new Set(liveOrLocal.map((e) => e.key))
  const primary = [...liveOrLocal]
  for (const ev of incoming) {
    if (primaryKeys.has(ev.key)) continue
    primaryKeys.add(ev.key)
    primary.push(ev)
  }

  const fpCounts = new Map<string, number>()
  for (const e of primary) {
    const fp = eventFingerprint(e)
    fpCounts.set(fp, (fpCounts.get(fp) ?? 0) + 1)
  }

  const keptBackfill = filterUnmatchedEvents(backfill, primaryKeys, fpCounts)
  const merged = [...primary, ...keptBackfill].toSorted((a, b) => a.time - b.time)
  return { list: merged.slice(-max), changed: true }
}

function findBackfillUpgradeIndex(list: DashboardEvent[], event: DashboardEvent): number {
  const fp = eventFingerprint(event)
  for (let i = list.length - 1; i >= 0; i--) {
    const item = list[i]
    if (item.time < event.time - 2000) break
    if (isServerBackfillKey(item.key) && eventFingerprint(item) === fp) return i
  }
  return -1
}

export interface UserFilter {
  userKey: string
  uname: string
  /** 进入筛选前的阅读位置，「转至上下文」时回到这里 */
  contextKey?: string
}

export type DanmakuDisplayEvent = CollapsedDanmakuEvent

const QUESTION_RE = /[?？@＠]|^(?:请问|怎么|为什么|啥|什么|谁|哪里|哪个|多少|几|吗|呢|能不能|可以|是不是)/

export const useLiveDashboard = defineStore('LiveDashboard', () => {
  const client = useDanmakuClient()
  const account = useAccount()
  const settings = useDashboardSettings()
  const notes = useUserNotes()
  const fans = useFanProfiles()

  // 列表只做追加/裁剪，条目字段不可变；已读与删除状态单独用响应式 Set 承载，避免整表重渲染
  const messages = shallowRef<DashboardEvent[]>([])
  const interactions = shallowRef<DashboardEvent[]>([])
  const paid = shallowRef<DashboardEvent[]>([])
  const readKeys = reactive(new Set<string>())
  const deletedKeys = reactive(new Set<string>())
  const known = new Set<string>()

  const historyRange = ref<[number, number] | null>(null)
  const historyEvents = shallowRef<DashboardEvent[] | null>(null)
  const search = ref('')
  const userFilter = ref<UserFilter | null>(null)
  const onlyCurrentSession = ref(false)
  const questionOnly = ref(false)
  /** 共享 30s 相对时间时钟，避免每张卡片独立创建定时器 */
  const minuteNow = ref(Date.now())
  /** 请求面板滚动到指定事件（转至上下文） */
  const scrollTarget = ref<string>()
  const cardGrid = reactive(new CardGrid(settings.value.card.size))
  const stats = useDashboardStats(paid)
  const officialOnline = ref<number | null>(null)
  const markers = ref<LiveHighlightMarker[]>([])
  const accountId = computed(() => account.value.id)
  const backfilling = ref(false)
  let officialTimer: ReturnType<typeof setInterval> | undefined
  const minuteClock = useIntervalFn(
    () => {
      minuteNow.value = Date.now()
    },
    30_000,
    { immediate: false },
  )

  const pageLoadedAt = Date.now()
  let pendingWrites = new Map<string, DashboardEvent>()
  let flushTimer: ReturnType<typeof setTimeout> | undefined
  let historyQuerySeq = 0
  let archiveLoadSeq = 0
  let sessionSeq = 0
  let activeAccountId = 0
  let backfillController: AbortController | undefined
  let started = false

  watch(
    () => settings.value.card.size,
    (size) => cardGrid.resize(size),
  )

  function currentAccountId() {
    return activeAccountId || account.value.id
  }

  function queueWrite(event: DashboardEvent) {
    const aid = event.accountId ?? currentAccountId()
    if (aid <= 0) return
    pendingWrites.set(event.key, event.accountId === aid ? event : { ...event, accountId: aid })
    flushTimer ??= setTimeout(() => void flushWrites(), FLUSH_MS)
  }

  async function flushWrites() {
    flushTimer = undefined
    if (!pendingWrites.size) return
    const batch = [...pendingWrites.values()]
    pendingWrites = new Map()
    await dashboardDB.events.bulkPut(batch)
  }

  function append(target: typeof messages, event: DashboardEvent, max = Infinity) {
    const list = target.value
    list.push(event)
    if (list.length > max) for (const removed of list.splice(0, list.length - max)) known.delete(removed.key)
    triggerRef(target)
  }

  function rebuildKnown() {
    known.clear()
    for (const list of [messages.value, interactions.value, paid.value]) {
      for (const event of list) known.add(event.key)
    }
  }

  function rebuildCardGrid() {
    cardGrid.clear()
    for (const event of messages.value) cardGrid.ingest(event, settings.value.card)
  }

  function clearInMemoryEvents() {
    messages.value = []
    interactions.value = []
    paid.value = []
    known.clear()
    readKeys.clear()
    deletedKeys.clear()
    cardGrid.clear()
  }

  function resetSessionState() {
    clearInMemoryEvents()
    markers.value = []
    historyRange.value = null
    historyEvents.value = null
    historyQuerySeq++
    officialOnline.value = null
    backfilling.value = false
  }

  function splitByBucket(events: readonly DashboardEvent[]) {
    const buckets: Record<'danmaku' | 'interaction' | 'paid', DashboardEvent[]> = {
      danmaku: [],
      interaction: [],
      paid: [],
    }
    for (const event of events) {
      const panel = panelOf(event.type)
      buckets[panel === 'danmaku' || panel === 'interaction' ? panel : 'paid'].push(event)
    }
    return buckets
  }

  function mergeHistoryBatch(events: readonly DashboardEvent[], source: 'local' | 'server') {
    if (!events.length) return
    if (source === 'local') {
      for (const event of events) {
        if (event.read) addBoundedKey(readKeys, event.key)
        if (event.deleted) addBoundedKey(deletedKeys, event.key)
      }
    }
    const buckets = splitByBucket(events)
    const nextMessages = mergeBucket(messages.value, buckets.danmaku, source, MAX_MESSAGES)
    const nextInteractions = mergeBucket(interactions.value, buckets.interaction, source, MAX_INTERACTIONS)
    const nextPaid = mergeBucket(paid.value, buckets.paid, source, MAX_PAID)
    if (nextMessages.changed) messages.value = nextMessages.list
    if (nextInteractions.changed) interactions.value = nextInteractions.list
    if (nextPaid.changed) paid.value = nextPaid.list
    if (nextMessages.changed || nextInteractions.changed || nextPaid.changed) {
      rebuildKnown()
      if (nextMessages.changed) rebuildCardGrid()
    }
  }

  function handleSuperChatDelete(model: EventModel) {
    const ids = getDeletedSuperChatIds(model)
    for (const event of paid.value) {
      if (event.type !== EventDataTypes.SC || event.scId === undefined || !ids.has(String(event.scId))) continue
      addBoundedKey(deletedKeys, event.key)
      queueWrite({ ...event, deleted: true, read: readKeys.has(event.key) })
    }
  }

  function ingest(model: EventModel) {
    if (model.type === EventDataTypes.SCDel) return handleSuperChatDelete(model)
    const event = normalizeEvent(model, currentAccountId())
    if (known.has(event.key)) return
    known.add(event.key)

    if (
      event.type === EventDataTypes.Message &&
      event.msg.trim() === RELOAD_COMMAND &&
      event.uid > 0 &&
      event.uid === account.value.biliId &&
      event.time > pageLoadedAt
    ) {
      location.reload()
      return
    }

    const panel = panelOf(event.type)
    const target = panel === 'danmaku' ? messages : panel === 'interaction' ? interactions : paid
    const max = panel === 'danmaku' ? MAX_MESSAGES : panel === 'interaction' ? MAX_INTERACTIONS : MAX_PAID
    const upgradeIdx = findBackfillUpgradeIndex(target.value, event)
    let storedEvent = event
    if (upgradeIdx >= 0) {
      const prev = target.value[upgradeIdx]
      const wasRead = readKeys.has(prev.key)
      const wasDeleted = deletedKeys.has(prev.key)
      if (wasRead) {
        readKeys.delete(prev.key)
        addBoundedKey(readKeys, event.key)
      }
      if (wasDeleted) {
        deletedKeys.delete(prev.key)
        addBoundedKey(deletedKeys, event.key)
      }
      known.delete(prev.key)
      pendingWrites.delete(prev.key)
      void dashboardDB.events.delete(prev.key).catch(() => {})
      storedEvent = wasRead || wasDeleted ? { ...event, read: wasRead, deleted: wasDeleted } : event
      target.value[upgradeIdx] = storedEvent
      triggerRef(target)
    } else {
      append(target, event, max)
      if (panel === 'danmaku') cardGrid.ingest(event, settings.value.card)
    }
    stats.record(storedEvent)
    queueWrite(storedEvent)
    if (event.time > pageLoadedAt) {
      fans.evaluateRealtimeTriggers(event)
      if (event.type === EventDataTypes.Message && isTauri()) {
        void import('@/apps/client/store/useStreamClipRecorder').then(({ useStreamClipRecorder }) => {
          useStreamClipRecorder().recordDanmakuForBurst()
        })
      }
    }

    // 弹幕打点指令识别（例如 !mark 精彩五杀）
    const markPrefix = settings.value.highlight.danmakuMarkPrefix?.trim()
    if (event.type === EventDataTypes.Message && markPrefix && event.time > pageLoadedAt) {
      const text = event.msg.trim()
      if (text.toLowerCase().startsWith(markPrefix.toLowerCase())) {
        const role = settings.value.highlight.danmakuMarkRole
        const isOwner = event.uid > 0 && event.uid === account.value.biliId
        const isGuard = event.guardLevel !== GuardLevel.None
        if (role === 'all' || (role === 'guard' && (isOwner || isGuard)) || (role === 'owner' && isOwner)) {
          const note = text.slice(markPrefix.length).trim() || '弹幕打点'
          void addMarker(note, 'danmaku', event.uname)
        }
      }
    }
  }

  async function loadRecent(targetAccountId = currentAccountId(), seq = sessionSeq) {
    if (targetAccountId <= 0) return
    const loadSeq = archiveLoadSeq
    const since = Date.now() - settings.value.historyHours * 3600_000
    const [events, loadedMarkers] = await Promise.all([
      dashboardDB.events
        .where('[accountId+time]')
        .between([targetAccountId, since], [targetAccountId, Number.MAX_SAFE_INTEGER], true, true)
        .toArray(),
      dashboardDB.markers
        .where('[accountId+time]')
        .between([targetAccountId, since], [targetAccountId, Number.MAX_SAFE_INTEGER], true, true)
        .toArray(),
    ])
    if (seq !== sessionSeq || loadSeq !== archiveLoadSeq) return
    mergeHistoryBatch(events, 'local')
    markers.value = loadedMarkers.toReversed()
  }

  async function backfillCurrentLive(targetAccountId: number, seq: number, signal: AbortSignal) {
    if (targetAccountId <= 0 || !account.value.isBiliVerified) return
    backfilling.value = true
    try {
      const currentRes = await getApiLiveCurrent({ signal, timeoutMs: 10_000 })
      if (seq !== sessionSeq || signal.aborted) return
      const live = currentRes.code === 200 ? currentRes.data?.live : undefined
      if (!live || live.isFinish || !live.liveId) return

      const detailRes = await getApiLiveGet(
        { id: live.liveId, useEmoji: true, includeDanmakus: true },
        { signal, timeoutMs: 15_000 },
      )
      if (seq !== sessionSeq || signal.aborted) return
      const rawDanmakus = detailRes.code === 200 ? detailRes.data?.danmakus : undefined
      if (!rawDanmakus?.length) return

      const filtered = rawDanmakus.filter((d) => d.type !== EventDataTypes.SCDel)
      const normalized = normalizeServerDanmakuList(filtered, live.liveId, targetAccountId)
      mergeHistoryBatch(normalized, 'server')
    } catch (error) {
      if (!signal.aborted) {
        console.warn('[LiveDashboard] 回填本场记录失败', error)
      }
    } finally {
      if (seq === sessionSeq) backfilling.value = false
    }
  }

  async function reloadArchive() {
    await flushWrites()
    await loadRecent(currentAccountId(), sessionSeq)
    if (historyRange.value) await setHistoryRange(historyRange.value)
  }

  async function clearLocalArchive() {
    const aid = currentAccountId()
    const seq = sessionSeq
    archiveLoadSeq++
    if (flushTimer) {
      clearTimeout(flushTimer)
      flushTimer = undefined
    }
    pendingWrites.clear()
    clearInMemoryEvents()
    if (aid > 0) await clearArchive(aid)
    if (seq === sessionSeq && historyRange.value) await setHistoryRange(historyRange.value)
  }

  async function addMarker(
    label = '高光时刻',
    source: LiveHighlightMarker['source'] = 'manual',
    author?: string,
    saveReplay?: boolean,
  ) {
    const aid = currentAccountId()
    const seq = sessionSeq
    const markerTime = Date.now()
    const cleanLabel = label.trim() || '高光时刻'
    let replaySaved = false
    const shouldSaveReplay = saveReplay ?? settings.value.highlight.autoSaveReplayOnMark
    if (shouldSaveReplay && isTauri()) {
      try {
        const { useStreamClipRecorder } = await import('@/apps/client/store/useStreamClipRecorder')
        const recorder = useStreamClipRecorder()
        if (recorder.isBuffering) {
          await recorder.saveClip(cleanLabel)
          replaySaved = true
        }
      } catch {
        // 本地流切片异常时不阻塞打点与 OBS 回放保存
      }
      try {
        const { useOBSStore } = await import('@/apps/client/store/useOBSStore')
        const obsStore = useOBSStore()
        const res = await obsStore.saveReplayBuffer()
        replaySaved = replaySaved || res.ok
        if (!res.ok && saveReplay && !replaySaved) {
          toast.warning(getUserErrorMessage(res.message, '保存 OBS 回放失败'))
        }
      } catch {
        // 客户端 OBS Store 加载失败时不阻塞本地打点
      }
    }

    const entry: LiveHighlightMarker = {
      ...(aid > 0 ? { accountId: aid } : {}),
      time: markerTime,
      label: cleanLabel,
      source,
      author,
      replaySaved,
    }
    const id = aid > 0 ? await dashboardDB.markers.add(entry) : undefined
    if (seq !== sessionSeq) return
    markers.value.unshift({ ...entry, id })
    if (markers.value.length > 200) markers.value.pop()
    toast.success(replaySaved ? `已打点并保存回放：${cleanLabel}` : `已打点：${cleanLabel}`)
  }

  async function removeMarker(id: number) {
    await dashboardDB.markers.delete(id)
    markers.value = markers.value.filter((m) => m.id !== id)
  }

  /** 页面入口调用；网页端按开放平台连接，客户端内复用已建立的连接 */
  async function start() {
    const targetAccountId = account.value.id
    if (started) {
      if (activeAccountId === targetAccountId) return
      await stop()
      if (started || account.value.id !== targetAccountId) return
    }
    const prevAccountId = activeAccountId
    started = true
    activeAccountId = targetAccountId
    const seq = ++sessionSeq
    resetSessionState()
    if (prevAccountId > 0 && prevAccountId !== targetAccountId) {
      stats.reset()
    }

    const controller = new AbortController()
    backfillController = controller

    // 先挂实时监听并立即建连，避免本地 IndexedDB 读取与本场回填阻塞首包
    client.onEvent('all', ingest)
    resumePolling()

    const connectTask = client.ensureOpenlive()
    void loadRecent(targetAccountId, seq).catch((error) => {
      console.warn('[LiveDashboard] 载入本地历史失败', error)
    })
    void notes.load().catch((error) => {
      console.warn('[LiveDashboard] 载入用户备注失败', error)
    })
    void backfillCurrentLive(targetAccountId, seq, controller.signal)
    void fans.load()
    void pruneArchive(Math.max(settings.value.historyHours, 168)).catch(() => {})

    await connectTask
  }

  function pausePolling() {
    if (officialTimer) clearInterval(officialTimer)
    officialTimer = undefined
    stats.pause()
    minuteClock.pause()
  }

  function resumePolling() {
    if (!started) return
    stats.resume()
    minuteNow.value = Date.now()
    minuteClock.resume()
    if (!officialTimer) {
      void refreshOfficialStats()
      officialTimer = setInterval(() => void refreshOfficialStats(), 15_000)
    }
  }

  async function stop() {
    if (!started) return
    started = false
    sessionSeq++
    backfillController?.abort()
    backfillController = undefined
    backfilling.value = false
    client.offEvent('all', ingest)
    pausePolling()
    if (flushTimer) {
      clearTimeout(flushTimer)
      flushTimer = undefined
    }
    await flushWrites()
  }

  async function refreshOfficialStats() {
    const roomId = account.value.biliRoomId
    if (!roomId) return
    const uid = account.value.biliId
    try {
      await fetchOfficialLiveStats(roomId, uid)
      if (officialLiveStats.value.popularity !== null) {
        officialOnline.value = officialLiveStats.value.popularity
      }
    } catch (error) {
      console.warn('[LiveDashboard] 获取官方数据失败', error)
    }
  }

  function isRead(event: DashboardEvent) {
    return readKeys.has(event.key)
  }

  function setRead(events: DashboardEvent[], read: boolean) {
    for (const event of events) {
      if (read) addBoundedKey(readKeys, event.key)
      else readKeys.delete(event.key)
      queueWrite({ ...event, read, deleted: deletedKeys.has(event.key) })
    }
  }

  function toggleRead(event: DanmakuDisplayEvent) {
    const targets = event.collapsedEvents?.length ? event.collapsedEvents : [event]
    setRead(targets, !isRead(event))
  }

  async function setHistoryRange(range: [number, number] | null) {
    const seq = ++historyQuerySeq
    historyRange.value = range
    if (!range) {
      historyEvents.value = null
      return
    }
    await flushWrites()
    if (seq !== historyQuerySeq) return
    const aid = currentAccountId()
    if (aid <= 0) {
      historyEvents.value = []
      return
    }
    const loaded = await dashboardDB.events
      .where('[accountId+time]')
      .between([aid, range[0]], [aid, range[1]], true, true)
      .toArray()
    if (seq !== historyQuerySeq) return
    historyEvents.value = loaded
    for (const event of loaded) {
      if (event.read) addBoundedKey(readKeys, event.key)
      if (event.deleted) addBoundedKey(deletedKeys, event.key)
    }
  }

  function filterByUser(event: DashboardEvent, contextKey?: string) {
    userFilter.value = { userKey: userKeyOf(event), uname: event.uname, contextKey }
  }

  function backToContext() {
    const contextKey = userFilter.value?.contextKey
    userFilter.value = null
    scrollTarget.value = contextKey
  }

  const basePredicate = computed(() => {
    const searchPredicate = createSearchPredicate(search.value, (event) => notes.get(userKeyOf(event))?.note)
    const user = userFilter.value?.userKey
    const sessionSince = onlyCurrentSession.value && !historyRange.value ? stats.since.value : undefined
    if (!searchPredicate && !user && sessionSince === undefined) return undefined
    return (event: DashboardEvent) =>
      (sessionSince === undefined || event.time >= sessionSince) &&
      (!user || userKeyOf(event) === user) &&
      (!searchPredicate || searchPredicate(event))
  })

  const predicate = computed(() => {
    const base = basePredicate.value
    const hideRead = settings.value.hideRead
    if (!base && !hideRead) return undefined
    return (event: DashboardEvent) => (!hideRead || !readKeys.has(event.key)) && (!base || base(event))
  })

  const source = computed(() => {
    const history = historyEvents.value
    if (!history) return { messages: messages.value, interactions: interactions.value, paid: paid.value }
    const split = {
      messages: [] as DashboardEvent[],
      interactions: [] as DashboardEvent[],
      paid: [] as DashboardEvent[],
    }
    for (const event of history) {
      const panel = panelOf(event.type)
      split[panel === 'danmaku' ? 'messages' : panel === 'interaction' ? 'interactions' : 'paid'].push(event)
    }
    return split
  })

  // 源列表原地追加，必须产出新数组，否则下游 computed 视为未变化
  const applyFilter = (list: DashboardEvent[]) => (predicate.value ? list.filter(predicate.value) : list.slice())
  const applyBaseFilter = (list: DashboardEvent[]) =>
    basePredicate.value ? list.filter(basePredicate.value) : list.slice()

  const filterByReadMode = (list: DashboardEvent[], mode: Parameters<typeof filterByPaidReadMode>[2]) =>
    filterByPaidReadMode(list, readKeys, mode, settings.value.hideRead)

  const sortPaid = (list: DashboardEvent[], sort: 'time' | 'price') =>
    list.toSorted(sort === 'price' ? (a, b) => b.price - a.price || b.time - a.time : (a, b) => b.time - a.time)

  const danmakuList = computed<DanmakuDisplayEvent[]>(() => {
    let list = applyFilter(source.value.messages)
    if (questionOnly.value) {
      list = list.filter((e) => !e.emoji && QUESTION_RE.test(e.msg.trim()))
    }
    if (!settings.value.collapseRepeated || list.length <= 1) return list
    return collapseRepeatedDanmaku(list, 15_000)
  })
  const interactionList = computed(() => applyFilter(source.value.interactions))
  const scBaseList = computed(() =>
    applyBaseFilter(source.value.paid.filter((e) => e.type === EventDataTypes.SC && !deletedKeys.has(e.key))),
  )
  const giftBaseList = computed(() => {
    const { giftMinPrice, showFreeGift } = settings.value
    return applyBaseFilter(
      source.value.paid.filter(
        (e) =>
          e.type === EventDataTypes.Guard ||
          (e.type === EventDataTypes.Gift && (e.price > 0 || showFreeGift) && e.price >= giftMinPrice),
      ),
    )
  })
  const scList = computed(() =>
    sortPaid(filterByReadMode(scBaseList.value, settings.value.paidReadFilter.sc), settings.value.sort.sc),
  )
  const giftList = computed(() =>
    sortPaid(filterByReadMode(giftBaseList.value, settings.value.paidReadFilter.gift), settings.value.sort.gift),
  )

  const unreadCounts = computed(() => {
    const unread = (list: DashboardEvent[]) => list.reduce((n, e) => n + (readKeys.has(e.key) ? 0 : 1), 0)
    return { danmaku: 0, sc: unread(scBaseList.value), gift: unread(giftBaseList.value) }
  })

  return {
    accountId,
    backfilling,
    settings,
    notes,
    fans,
    stats,
    officialOnline,
    officialStats: officialLiveStats,
    markers,
    client,
    readKeys,
    cardGrid,
    search,
    userFilter,
    onlyCurrentSession,
    questionOnly,
    minuteNow,
    scrollTarget,
    historyRange,
    danmakuList,
    rawMessages: messages,
    interactionList,
    scList,
    giftList,
    unreadCounts,
    start,
    stop,
    pausePolling,
    resumePolling,
    reloadArchive,
    clearLocalArchive,
    ingest,
    isRead,
    setRead,
    toggleRead,
    setHistoryRange,
    filterByUser,
    backToContext,
    flushWrites,
    addMarker,
    removeMarker,
  }
})
