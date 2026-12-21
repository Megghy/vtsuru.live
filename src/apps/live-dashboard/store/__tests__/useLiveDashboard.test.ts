import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import type { EventModel } from '@/api/client-types'
import type { DanmakuModel } from '@/api/generated/model'
import { EventDataTypes } from '@/api/generated/model'

import type { LiveHighlightMarker } from '../../core/db'
import type { DashboardEvent } from '../../core/types'

const account = ref({
  id: 1001,
  biliId: 8888,
  biliRoomId: 10001,
  isBiliVerified: true,
})

const eventTable = new Map<string, DashboardEvent>()
const markerTable = new Map<number, LiveHighlightMarker>()
let nextMarkerId = 1
let eventsQueryHook: (() => Promise<void>) | undefined

function createInMemoryTable<T extends Record<string, any>>(
  store: Map<any, T>,
  keyField: 'key' | 'id',
) {
  return {
    async bulkPut(rows: T[]) {
      for (const row of rows) store.set(row[keyField], { ...row })
    },
    async add(row: T) {
      const id = nextMarkerId++
      store.set(id, { ...row, id })
      return id
    },
    async delete(key: any) {
      store.delete(key)
    },
    where(index: string) {
      return {
        equals(target: any) {
          const match = (row: T) => {
            if (index === 'accountId') return row.accountId === target
            if (index === '[accountId+uid]') return row.accountId === target[0] && row.uid === target[1]
            if (index === '[accountId+ouid]') return row.accountId === target[0] && row.ouid === target[1]
            return row[index] === target
          }
          return {
            async toArray() {
              return [...store.values()].filter(match)
            },
            async count() {
              return [...store.values()].filter(match).length
            },
            async each(cb: (row: T) => void) {
              for (const row of store.values()) if (match(row)) cb(row)
            },
            async delete() {
              let deleted = 0
              for (const [k, row] of store.entries()) {
                if (match(row)) {
                  store.delete(k)
                  deleted++
                }
              }
              return deleted
            },
          }
        },
        between(lower: any, upper: any) {
          const match = (row: T) => {
            if (index === '[accountId+time]') {
              return row.accountId === lower[0] && row.time >= lower[1] && row.time <= upper[1]
            }
            if (index === 'time') return row.time >= lower && row.time <= upper
            return false
          }
          return {
            async toArray() {
              if (keyField === 'key' && eventsQueryHook) await eventsQueryHook()
              return [...store.values()].filter(match).toSorted((a, b) => a.time - b.time)
            },
            async count() {
              return [...store.values()].filter(match).length
            },
          }
        },
        below(cutoff: number) {
          return {
            async delete() {
              let deleted = 0
              for (const [k, row] of store.entries()) {
                if (row[index] < cutoff) {
                  store.delete(k)
                  deleted++
                }
              }
              return deleted
            },
          }
        },
      }
    },
  }
}

const mockDashboardDB = {
  events: createInMemoryTable(eventTable, 'key'),
  markers: createInMemoryTable(markerTable, 'id'),
}

const getApiLiveCurrentMock = vi.fn()
const getApiLiveGetMock = vi.fn()
const allListeners: ((model: EventModel) => void)[] = []
const ensureOpenliveMock = vi.fn(async () => undefined)
const onEventMock = vi.fn((event: string, cb: (model: EventModel) => void) => {
  if (event === 'all' && !allListeners.includes(cb)) allListeners.push(cb)
})
const offEventMock = vi.fn((event: string, cb: (model: EventModel) => void) => {
  if (event === 'all') {
    const idx = allListeners.indexOf(cb)
    if (idx >= 0) allListeners.splice(idx, 1)
  }
})

vi.mock('../../core/db', () => ({
  dashboardDB: mockDashboardDB,
}))

vi.mock('@/shared/storage/persist', () => ({
  usePersistedStorage: <T>(_key: string, initial: T) => ref(structuredClone(initial)),
}))

vi.mock('@/api/account', () => ({
  useAccount: () => account,
}))

vi.mock('@/api/generated/live/live', () => ({
  getApiLiveCurrent: (...args: any[]) => getApiLiveCurrentMock(...args),
  getApiLiveGet: (...args: any[]) => getApiLiveGetMock(...args),
}))

vi.mock('@/domains/danmaku/useDanmakuClient', () => ({
  useDanmakuClient: () => ({
    phase: ref('connected'),
    hasRemoteSource: ref(false),
    lastError: ref(''),
    onEvent: onEventMock,
    offEvent: offEventMock,
    ensureOpenlive: ensureOpenliveMock,
    reconnect: vi.fn(),
  }),
}))

vi.mock('@/shared/services/officialLiveStats', () => ({
  officialLiveStats: ref({ popularity: null }),
  fetchOfficialLiveStats: vi.fn(async () => undefined),
}))

vi.mock('../userNotes', () => ({
  useUserNotes: () => ({
    load: vi.fn(async () => undefined),
    get: vi.fn(() => undefined),
  }),
}))

vi.mock('../fanProfiles', () => ({
  useFanProfiles: () => ({
    load: vi.fn(async () => undefined),
    evaluateRealtimeTriggers: vi.fn(),
  }),
}))

vi.mock('vue-sonner', () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}))

const { useLiveDashboard } = await import('../useLiveDashboard')
const { clearArchive, countArchiveInRange, countByType, importArchive, queryUserHistory } = await import('../../core/archive')
const { normalizeServerDanmaku } = await import('../../core/types')

function makeStoredEvent(partial: Partial<DashboardEvent>): DashboardEvent {
  return {
    key: 'stored-1',
    accountId: 1001,
    type: EventDataTypes.Message,
    time: Date.now() - 60_000,
    uid: 0,
    ouid: 'open-1',
    uname: 'Alice',
    uface: 'https://face/alice.jpg',
    msg: 'hello',
    price: 0,
    num: 1,
    guardLevel: 3,
    medalLevel: 12,
    medalName: '牌子',
    medalWearing: true,
    read: false,
    deleted: false,
    ...partial,
  }
}

function makeLiveModel(partial: Partial<EventModel>): EventModel {
  return {
    eventId: 'danmaku:live-1',
    type: EventDataTypes.Message,
    time: Math.floor(Date.now() / 1000),
    uid: 0,
    open_id: 'open-1',
    ouid: 'open-1',
    uname: 'Alice',
    uface: 'https://face/live.jpg',
    msg: 'live msg',
    price: 0,
    num: 0,
    guard_level: 3,
    fans_medal_level: 12,
    fans_medal_name: '牌子',
    fans_medal_wearing_status: true,
    ...partial,
  }
}

async function flushMicrotasks() {
  for (let i = 0; i < 6; i++) await Promise.resolve()
}

describe('useLiveDashboard startup, backfill and account isolation', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    eventTable.clear()
    markerTable.clear()
    nextMarkerId = 1
    eventsQueryHook = undefined
    allListeners.length = 0
    account.value = { id: 1001, biliId: 8888, biliRoomId: 10001, isBiliVerified: true }
    getApiLiveCurrentMock.mockReset().mockResolvedValue({ code: 200, data: { live: null } })
    getApiLiveGetMock.mockReset().mockResolvedValue({ code: 200, data: { danmakus: [] } })
    ensureOpenliveMock.mockClear()
    onEventMock.mockClear()
    offEventMock.mockClear()
  })

  afterEach(async () => {
    await useLiveDashboard().stop()
  })

  it('starts real-time connection immediately without waiting for local IndexedDB or backfill', async () => {
    let releaseDb!: () => void
    eventsQueryHook = () => new Promise<void>((resolve) => (releaseDb = resolve))

    let releaseCurrent!: () => void
    getApiLiveCurrentMock.mockReturnValue(
      new Promise((resolve) => {
        releaseCurrent = () => resolve({ code: 200, data: { live: null } })
      }),
    )

    const store = useLiveDashboard()
    await store.start()

    expect(onEventMock).toHaveBeenCalledWith('all', expect.any(Function))
    expect(ensureOpenliveMock).toHaveBeenCalledOnce()
    expect(store.backfilling).toBe(true)

    // 实时消息可在历史加载完成前直接落入列表
    allListeners[0](makeLiveModel({ eventId: 'danmaku:early', msg: '即时消息' }))
    expect(store.danmakuList.map((e) => e.msg)).toEqual(['即时消息'])

    releaseDb()
    releaseCurrent()
    await flushMicrotasks()
    expect(store.backfilling).toBe(false)
  })

  it('isolates local archive by accountId, backfills current live and deduplicates against local and live WS events', async () => {
    const now = Date.now()
    const tLocal = Math.floor((now - 120_000) / 1000) * 1000
    const tBackfillOnly = Math.floor((now - 60_000) / 1000) * 1000
    const tRace = Math.floor((now - 1_000) / 1000) * 1000

    // 账号 1001 与账号 2002 各自存在本地记录和打点
    eventTable.set(
      'danmaku:local-1001',
      makeStoredEvent({ key: 'danmaku:local-1001', accountId: 1001, time: tLocal, ouid: 'open-a', msg: '已有本地弹幕', read: true }),
    )
    eventTable.set(
      'danmaku:local-2002',
      makeStoredEvent({ key: 'danmaku:local-2002', accountId: 2002, time: tLocal, ouid: 'open-other', msg: '其他账号弹幕' }),
    )
    markerTable.set(1, { id: 1, accountId: 1001, time: tLocal, label: '1001打点', source: 'manual' })
    markerTable.set(2, { id: 2, accountId: 2002, time: tLocal, label: '2002打点', source: 'manual' })

    const serverDanmakus: DanmakuModel[] = [
      // 与本地记录同指纹，应被本地更丰富记录去重，不重复出现
      { type: EventDataTypes.Message, time: tLocal, uId: 0, ouId: 'open-a', uName: 'Alice', msg: '已有本地弹幕', isEmoji: false, num: 1 },
      // 同秒重复发送的第 2 条相同弹幕，应保留 1 条回填
      { type: EventDataTypes.Message, time: tLocal + 200, uId: 0, ouId: 'open-a', uName: 'Alice', msg: '已有本地弹幕', isEmoji: false, num: 1 },
      // 仅服务端存在的历史弹幕与 SC
      { type: EventDataTypes.Message, time: tBackfillOnly, uId: 0, ouId: 'open-b', uName: 'Bob', msg: '本场早期弹幕', isEmoji: false, num: 1 },
      { type: EventDataTypes.SC, time: tBackfillOnly + 500, uId: 0, ouId: 'open-c', uName: 'Carol', msg: '加油', price: 30, isEmoji: false, num: 1 },
      // 边界竞态：先由回填进入，随后由实时 WS 到达同条消息
      { type: EventDataTypes.Message, time: tRace, uId: 0, ouId: 'open-d', uName: 'Dave', msg: '边界消息', isEmoji: false, num: 1 },
    ]
    getApiLiveCurrentMock.mockResolvedValue({
      code: 200,
      data: { live: { liveId: 'live-1001', isFinish: false } },
    })
    getApiLiveGetMock.mockResolvedValue({
      code: 200,
      data: { danmakus: serverDanmakus },
    })

    const store = useLiveDashboard()
    await store.start()
    await flushMicrotasks()

    expect(store.markers.map((m) => m.label)).toEqual(['1001打点'])
    expect(store.rawMessages.map((e) => e.msg)).toEqual(['已有本地弹幕', '已有本地弹幕', '本场早期弹幕', '边界消息'])
    // 保留本地已有记录的 key 与已读状态
    expect(store.rawMessages[0].key).toBe('danmaku:local-1001')
    expect(store.isRead(store.rawMessages[0])).toBe(true)
    expect(store.scList).toHaveLength(1)
    expect(store.scList[0].msg).toBe('加油')

    // 标为已读再取消已读并刷盘（库中仍存在未读回填记录），随后实时 WS 命中应原地升级并无条件删旧键
    const raceItem = store.rawMessages[3]
    store.setRead([raceItem], true)
    store.setRead([raceItem], false)
    await store.flushWrites()
    expect(eventTable.has(raceItem.key)).toBe(true)

    allListeners[0](
      makeLiveModel({
        eventId: 'danmaku:ws-race',
        time: Math.floor(tRace / 1000),
        ouid: 'open-d',
        uname: 'Dave',
        uface: 'https://face/dave.jpg',
        msg: '边界消息',
      }),
    )

    expect(store.rawMessages).toHaveLength(4)
    expect(store.rawMessages[3].key).toBe('acc:1001:danmaku:ws-race')
    expect(store.rawMessages[3].uface).toBe('https://face/dave.jpg')
    expect(store.isRead(store.rawMessages[3])).toBe(false)

    await store.flushWrites()
    await flushMicrotasks()
    expect(eventTable.get('acc:1001:danmaku:ws-race')?.accountId).toBe(1001)
    expect(eventTable.has(raceItem.key)).toBe(false)
    expect(await countArchiveInRange(1001)).toBe(2)
    expect(await countArchiveInRange(2002)).toBe(1)
    expect(await countByType(2002)).toEqual([{ label: '弹幕', count: 1 }])
    expect(await queryUserHistory({ uid: 0, ouid: 'open-a' }, 2002)).toEqual([])
    expect(await queryUserHistory({ uid: 0, ouid: 'open-a' }, 1001)).toHaveLength(1)

    await clearArchive(1001)
    expect(await countArchiveInRange(1001)).toBe(0)
    expect(await countArchiveInRange(2002)).toBe(1)
  })

  it('preserves first identical same-second backfill event even when only the second occurrence exists locally', async () => {
    const tSame = Math.floor((Date.now() - 30_000) / 1000) * 1000
    const raw: DanmakuModel = {
      type: EventDataTypes.Message,
      time: tSame,
      uId: 0,
      ouId: 'open-dup',
      uName: 'Eve',
      msg: '草',
      isEmoji: false,
      num: 1,
    }
    // 仅持久化第 2 条 (:1)，反向验证精确键优先匹配不会错杀先遍历到的 :0
    const persistedSecond = { ...normalizeServerDanmaku({ ...raw, time: tSame + 200 }, 'live-dup', 1, 1001), read: true }
    eventTable.set(persistedSecond.key, persistedSecond)

    getApiLiveCurrentMock.mockResolvedValue({
      code: 200,
      data: { live: { liveId: 'live-dup', isFinish: false } },
    })
    getApiLiveGetMock.mockResolvedValue({
      code: 200,
      data: { danmakus: [raw, { ...raw, time: tSame + 200 }] },
    })

    const store = useLiveDashboard()
    await store.start()
    await flushMicrotasks()

    expect(store.rawMessages).toHaveLength(2)
    expect(store.isRead(store.rawMessages[0])).toBe(false)
    expect(store.isRead(store.rawMessages[1])).toBe(true)
  })

  it('prevents legacy archive import from overwriting another account and handles clearLocalArchive concurrently', async () => {
    const now = Date.now()
    const legacyEvent = makeStoredEvent({
      key: 'legacy-key-1',
      accountId: undefined,
      time: now - 40_000,
      msg: '归档弹幕',
    })
    const makeArchiveFile = () =>
      ({
        text: async () =>
          JSON.stringify({
            format: 'vtsuru-live-dashboard',
            version: 1,
            exportedAt: now,
            events: [legacyEvent],
          }),
      }) as File

    await importArchive(makeArchiveFile(), 1001)
    await importArchive(makeArchiveFile(), 2002)
    expect(await countArchiveInRange(1001)).toBe(1)
    expect(await countArchiveInRange(2002)).toBe(1)

    let releaseDb!: () => void
    eventsQueryHook = () => new Promise<void>((resolve) => (releaseDb = resolve))

    const store = useLiveDashboard()
    await store.start()
    // 在 loadRecent 尚未返回时执行清空，旧查询结果不应回灌到内存
    await store.clearLocalArchive()
    releaseDb()
    await flushMicrotasks()
    expect(store.rawMessages).toEqual([])
    expect(await countArchiveInRange(1001)).toBe(0)
    expect(await countArchiveInRange(2002)).toBe(1)

    // 导入后 reloadArchive 不应丢弃当前内存中的实时事件
    eventsQueryHook = undefined
    await importArchive(makeArchiveFile(), 1001)
    allListeners[0](makeLiveModel({ eventId: 'danmaku:live-keep', msg: '实时弹幕' }))
    await store.reloadArchive()
    expect(store.rawMessages.map((e) => e.msg)).toEqual(['归档弹幕', '实时弹幕'])
  })

  it('aborts in-flight backfill and resets state cleanly when switching accounts', async () => {
    const now = Date.now()
    eventTable.set('danmaku:2002', makeStoredEvent({ key: 'danmaku:2002', accountId: 2002, time: now - 30_000, msg: 'B账号本地弹幕' }))

    let firstSignal: AbortSignal | undefined
    let resolveFirstBackfill!: (value: any) => void
    getApiLiveCurrentMock.mockImplementationOnce((opts?: { signal?: AbortSignal }) => {
      firstSignal = opts?.signal
      return new Promise((resolve) => {
        resolveFirstBackfill = resolve
      })
    })
    getApiLiveCurrentMock.mockResolvedValueOnce({ code: 200, data: { live: null } })

    const store = useLiveDashboard()
    await store.start()
    allListeners[0](makeLiveModel({ eventId: 'danmaku:a1', msg: 'A账号实时弹幕' }))
    expect(store.rawMessages.map((e) => e.msg)).toEqual(['A账号实时弹幕'])

    // 切换到账号 2002
    account.value = { id: 2002, biliId: 9999, biliRoomId: 20002, isBiliVerified: true }
    await store.start()
    await flushMicrotasks()

    expect(firstSignal?.aborted).toBe(true)
    expect(eventTable.get('acc:1001:danmaku:a1')?.accountId).toBe(1001)
    expect(store.rawMessages.map((e) => e.msg)).toEqual(['B账号本地弹幕'])

    // 账号 1001 过期回填此时 resolve，不应污染 2002 的状态
    resolveFirstBackfill({ code: 200, data: { live: { liveId: 'stale', isFinish: false } } })
    await flushMicrotasks()
    expect(store.rawMessages.map((e) => e.msg)).toEqual(['B账号本地弹幕'])
    expect(getApiLiveGetMock).not.toHaveBeenCalled()
  })
})
