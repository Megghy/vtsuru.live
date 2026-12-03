import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  collapseRepeatedDanmaku,
  computeDanmakuPulse,
  createDashboardEventStream,
  createEventSearchPredicate,
  exportEventsToCsv,
  exportEventsToJson,
  fromDanmakuEventModel,
  LAYOUT_PRESETS,
  PANEL_DEFINITIONS,
  parseDashboardSearch,
  type DashboardEvent,
} from './index'

const BASE_TIME = 1_750_000_000_000

const SAMPLE_EVENTS: DashboardEvent[] = [
  {
    id: 'e1',
    type: 'danmaku',
    timestamp: BASE_TIME - 40_000,
    uid: 1001,
    username: '夜航船长',
    medalName: '星海',
    medalLevel: 24,
    message: '好听！再来一首',
  },
  {
    id: 'e2',
    type: 'sc',
    timestamp: BASE_TIME - 30_000,
    uid: 1002,
    username: '青柠汽水',
    medalName: '星海',
    medalLevel: 16,
    price: 50,
    message: '点一首晴天',
  },
  {
    id: 'e3',
    type: 'gift',
    timestamp: BASE_TIME - 20_000,
    uid: 1003,
    username: '深海蓝鲸',
    medalName: '晴空',
    medalLevel: 10,
    giftName: '星愿水晶',
    price: 128,
    costPrice: 50,
  },
  {
    id: 'e4',
    type: 'guard',
    timestamp: BASE_TIME - 10_000,
    uid: 1004,
    username: '折纸鹤',
    medalName: '星海',
    medalLevel: 21,
    guardLevel: 3,
    price: 198,
    message: '开通了舰长',
  },
  {
    id: 'e5',
    type: 'enter',
    timestamp: BASE_TIME - 5_000,
    uid: 1005,
    username: '路人甲',
  },
]

describe('parseDashboardSearch', () => {
  it('parses keyed fields, comma OR, negation, and price operators', () => {
    const parsed = parseDashboardSearch('type:sc,gift price:>=100 -medal:晴空 username:青柠,深海')

    expect(parsed.clauses).toHaveLength(4)
    expect(parsed.clauses[0]).toEqual({
      negated: false,
      field: 'type',
      values: ['sc', 'gift'],
    })
    expect(parsed.clauses[1]).toEqual({
      negated: false,
      field: 'price',
      values: ['>=100'],
      priceConditions: [{ kind: 'op', op: '>=', value: 100 }],
    })
    expect(parsed.clauses[2]).toEqual({
      negated: true,
      field: 'medal',
      values: ['晴空'],
    })
    expect(parsed.clauses[3]).toEqual({
      negated: false,
      field: 'username',
      values: ['青柠', '深海'],
    })
  })

  it('parses price range syntax and quoted phrases', () => {
    const parsed = parseDashboardSearch('price:30..100 message:"点一首 晴天"')
    expect(parsed.clauses).toHaveLength(2)
    expect(parsed.clauses[0]?.priceConditions).toEqual([{ kind: 'range', min: 30, max: 100 }])
    expect(parsed.clauses[1]).toEqual({
      negated: false,
      field: 'message',
      values: ['点一首 晴天'],
    })
  })
})

describe('createEventSearchPredicate', () => {
  it('filters by type with comma OR and negation', () => {
    const onlyPaid = createEventSearchPredicate('type:sc,gift,guard')
    expect(SAMPLE_EVENTS.filter(onlyPaid).map((e) => e.id)).toEqual(['e2', 'e3', 'e4'])

    const excludeEnter = createEventSearchPredicate('-type:enter -type:danmaku')
    expect(SAMPLE_EVENTS.filter(excludeEnter).map((e) => e.id)).toEqual(['e2', 'e3', 'e4'])
  })

  it('filters by price comparison and closed ranges', () => {
    const highValue = createEventSearchPredicate('price:>=100')
    expect(SAMPLE_EVENTS.filter(highValue).map((e) => e.id)).toEqual(['e3', 'e4'])

    const midRange = createEventSearchPredicate('price:30..100')
    expect(SAMPLE_EVENTS.filter(midRange).map((e) => e.id)).toEqual(['e2'])

    const combinedPriceOr = createEventSearchPredicate('price:30..60,>=190')
    expect(SAMPLE_EVENTS.filter(combinedPriceOr).map((e) => e.id)).toEqual(['e2', 'e4'])
  })

  it('filters by uid, username, medal, message, and bare text', () => {
    expect(
      SAMPLE_EVENTS.filter(createEventSearchPredicate('uid:1001,1004')).map((e) => e.id),
    ).toEqual(['e1', 'e4'])

    expect(
      SAMPLE_EVENTS.filter(createEventSearchPredicate('medal:星海 -uid:1001')).map((e) => e.id),
    ).toEqual(['e2', 'e4'])

    expect(
      SAMPLE_EVENTS.filter(createEventSearchPredicate('message:水晶')).map((e) => e.id),
    ).toEqual(['e3'])

    expect(
      SAMPLE_EVENTS.filter(createEventSearchPredicate('username:船长')).map((e) => e.id),
    ).toEqual(['e1'])

    expect(SAMPLE_EVENTS.filter(createEventSearchPredicate('晴天')).map((e) => e.id)).toEqual([
      'e2',
    ])
  })
})

describe('computeDanmakuPulse', () => {
  it('detects danmaku spike relative to baseline and extracts hot words', () => {
    const baselineEvents: DashboardEvent[] = Array.from({ length: 5 }, (_, i) => ({
      id: `base-${i}`,
      type: 'danmaku',
      timestamp: BASE_TIME - 120_000 - i * 30_000,
      uid: 2000 + i,
      username: `基线用户${i}`,
      message: '慢慢聊天中',
    }))

    const recentEvents: DashboardEvent[] = [
      ...Array.from({ length: 6 }, (_, i) => ({
        id: `hot-a-${i}`,
        type: 'danmaku' as const,
        timestamp: BASE_TIME - 10_000 - i * 2_000,
        uid: 3000 + i,
        username: `观众${i}`,
        message: '好听！',
      })),
      ...Array.from({ length: 4 }, (_, i) => ({
        id: `hot-b-${i}`,
        type: 'danmaku' as const,
        timestamp: BASE_TIME - 25_000 - i * 2_000,
        uid: 4000 + i,
        username: `粉丝${i}`,
        message: '再来一首',
      })),
    ]

    const pulse = computeDanmakuPulse([...baselineEvents, ...recentEvents], {
      now: BASE_TIME,
      windowMs: 60_000,
      baselineWindowMs: 300_000,
    })

    expect(pulse.recentCount).toBe(10)
    expect(pulse.ratePerMinute).toBe(10)
    expect(pulse.baselineRatePerMinute).toBe(1)
    expect(pulse.spikeRatio).toBe(10)
    expect(pulse.isSpike).toBe(true)
    expect(pulse.hotWords[0]).toEqual({ word: '好听', count: 6 })
    expect(pulse.hotWords[1]).toEqual({ word: '再来一首', count: 4 })
  })

  it('reports non-spike during steady danmaku flow', () => {
    const events: DashboardEvent[] = [
      ...Array.from({ length: 10 }, (_, i) => ({
        id: `steady-base-${i}`,
        type: 'danmaku' as const,
        timestamp: BASE_TIME - 70_000 - i * 15_000,
        uid: 5000 + i,
        username: `老观众${i}`,
        message: '日常弹幕',
      })),
      {
        id: 'steady-recent-1',
        type: 'danmaku',
        timestamp: BASE_TIME - 15_000,
        uid: 5101,
        username: '观众A',
        message: '正常聊天',
      },
      {
        id: 'steady-recent-2',
        type: 'danmaku',
        timestamp: BASE_TIME - 5_000,
        uid: 5102,
        username: '观众B',
        message: '晚安',
      },
    ]

    const pulse = computeDanmakuPulse(events, { now: BASE_TIME })
    expect(pulse.isSpike).toBe(false)
    expect(pulse.recentCount).toBe(2)
  })
})

describe('collapseRepeatedDanmaku', () => {
  it('collapses identical danmaku within window while preserving non-danmaku items', () => {
    const events: DashboardEvent[] = [
      {
        id: 'c1',
        type: 'danmaku',
        timestamp: BASE_TIME - 5_000,
        uid: 1,
        username: 'A',
        message: '好听！',
      },
      {
        id: 'c2',
        type: 'danmaku',
        timestamp: BASE_TIME - 3_000,
        uid: 2,
        username: 'B',
        message: '好听',
      },
      {
        id: 'c3',
        type: 'sc',
        timestamp: BASE_TIME - 2_000,
        uid: 3,
        username: 'C',
        price: 30,
        message: '好听',
      },
      {
        id: 'c4',
        type: 'danmaku',
        timestamp: BASE_TIME - 1_000,
        uid: 4,
        username: 'D',
        message: '好听！',
        highlighted: true,
      },
    ]

    const collapsed = collapseRepeatedDanmaku(events, 15_000)
    expect(collapsed).toHaveLength(2)
    expect(collapsed[0]?.repeatCount).toBe(3)
    expect(collapsed[0]?.collapsedIds).toEqual(['c1', 'c2', 'c4'])
    expect(collapsed[0]?.highlighted).toBe(true)
    expect(collapsed[1]?.type).toBe('sc')
  })
})

describe('types and exports', () => {
  it('defines all 13 panels and 4 layout presets', () => {
    expect(Object.keys(PANEL_DEFINITIONS)).toHaveLength(13)
    expect(Object.keys(LAYOUT_PRESETS)).toEqual(['standard', 'revenue', 'singing', 'minimal'])
  })

  it('converts DanmakuEventModel and exports JSON/CSV safely', () => {
    const converted = fromDanmakuEventModel({
      id: 'm1',
      kind: 'sc',
      roomId: 888,
      timestamp: BASE_TIME,
      uid: 42,
      uname: '测试用户',
      guardLevel: 3,
      price: 30,
      msg: '带逗号,和"引号"的内容',
    })
    expect(converted).not.toBeNull()
    expect(converted?.type).toBe('sc')

    const csv = exportEventsToCsv(converted ? [converted] : [])
    expect(csv).toContain('"带逗号,和""引号""的内容"')

    const json = exportEventsToJson(converted ? [converted] : [])
    expect(JSON.parse(json).eventCount).toBe(1)
  })

  it('matches note:, ouid:, and time: clauses in search DSL', () => {
    const events: DashboardEvent[] = [
      {
        id: 'n1',
        type: 'danmaku',
        timestamp: BASE_TIME - 5 * 60_000,
        uid: 0,
        ouid: 'open-alpha-01',
        username: '游客甲',
        message: '签到',
      },
      {
        id: 'n2',
        type: 'danmaku',
        timestamp: BASE_TIME - 45 * 60_000,
        uid: 0,
        ouid: 'open-beta-02',
        username: '游客乙',
        message: '路过',
      },
    ]

    const noteMap = new Map<string, string>([['n1', '歌会常客 喜欢晴天']])
    const byNote = createEventSearchPredicate(
      'note:常客',
      (ev) => noteMap.get(ev.id) ?? '',
      BASE_TIME,
    )
    expect(events.filter(byNote).map((e) => e.id)).toEqual(['n1'])

    const byOuid = createEventSearchPredicate('ouid:open-beta-02', undefined, BASE_TIME)
    expect(events.filter(byOuid).map((e) => e.id)).toEqual(['n2'])

    const byRecent = createEventSearchPredicate('time:10m', undefined, BASE_TIME)
    expect(events.filter(byRecent).map((e) => e.id)).toEqual(['n1'])
  })
})

describe('dashboard event stream', () => {
  const event = SAMPLE_EVENTS[0]!

  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('publishes one immutable snapshot per window in arrival order and isolates streams', () => {
    const stream = createDashboardEventStream()
    const other = createDashboardEventStream()
    const { append } = stream.getState()
    const notify = vi.fn()
    stream.subscribe(notify)

    const later = { ...event, id: 'later', timestamp: BASE_TIME }
    append(later)
    vi.advanceTimersByTime(15)
    append(event)
    append({ ...later, message: 'duplicate' })
    expect(notify).not.toHaveBeenCalled()
    expect(stream.getState().events).toEqual([])

    vi.advanceTimersByTime(1)
    const snapshot = stream.getState().events
    expect(snapshot).toEqual([later, event])
    expect(notify).toHaveBeenCalledTimes(1)
    expect(other.getState().events).toEqual([])

    append(later)
    expect(vi.getTimerCount()).toBe(0)
    expect(stream.getState().events).toBe(snapshot)

    const next = SAMPLE_EVENTS[1]!
    append(next)
    vi.runAllTimers()
    expect(notify).toHaveBeenCalledTimes(2)
    expect(stream.getState().events).toEqual([later, event, next])
    expect(snapshot).toEqual([later, event])
  })

  it('matches sequential deduplication across eviction and ring wrap within a batch', () => {
    const stream = createDashboardEventStream()
    const { append } = stream.getState()

    for (let id = 0; id < 4500; id++) append({ ...event, id: String(id) })
    append({ ...event, id: '2500', message: 'still retained' })
    append({ ...event, id: '0', message: 'accepted again' })
    append({ ...event, id: '2500', message: 'now evicted' })
    append({ ...event, id: '0', message: 'still a duplicate' })
    vi.runAllTimers()

    const snapshot = stream.getState().events
    const retained = Array.from({ length: 1998 }, (_, index) => String(index + 2502))
    expect(snapshot.map(({ id }) => id)).toEqual([...retained, '0', '2500'])
    expect(snapshot.at(-2)?.message).toBe('accepted again')
    expect(snapshot.at(-1)?.message).toBe('now evicted')
  })

  it('cancels pending work and can resume from the last committed snapshot', () => {
    const stream = createDashboardEventStream()
    const { append } = stream.getState()
    const notify = vi.fn()
    stream.subscribe(notify)

    for (let id = 0; id < 2000; id++) append({ ...event, id: String(id) })
    vi.runAllTimers()
    const snapshot = stream.getState().events

    append(event)
    stream.cancelPending()
    stream.cancelPending()
    expect(vi.getTimerCount()).toBe(0)
    vi.runAllTimers()
    expect(notify).toHaveBeenCalledTimes(1)
    expect(stream.getState().events).toBe(snapshot)

    append({ ...event, id: '0' })
    expect(vi.getTimerCount()).toBe(0)
    append(event)
    vi.runAllTimers()
    expect(notify).toHaveBeenCalledTimes(2)
    expect(stream.getState().events).toEqual([...snapshot.slice(1), event])
  })
})
