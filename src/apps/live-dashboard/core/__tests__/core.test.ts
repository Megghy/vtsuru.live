import { describe, expect, it } from 'vitest'

import { EventDataTypes } from '@/api/generated/model'
import { AVATAR_URL } from '@/shared/config'

import { CardGrid } from '../cardGrid'
import { parseMessage } from '../message'
import { collapseRepeatedDanmaku, createSearchPredicate, parseSearch } from '../search'
import type { DashboardEvent } from '../types'
import {
  eventFingerprint,
  inferGuardLevelFromMsg,
  isServerBackfillKey,
  normalizeEvent,
  normalizeServerDanmaku,
  normalizeServerDanmakuList,
  scopeEventKey,
} from '../types'

let seq = 0
function ev(partial: Partial<DashboardEvent>): DashboardEvent {
  seq++
  return {
    key: `k${seq}`,
    type: EventDataTypes.Message,
    time: seq * 1000,
    uid: seq,
    ouid: `o${seq}`,
    uname: `user${seq}`,
    uface: '',
    msg: '',
    price: 0,
    num: 1,
    guardLevel: 0,
    medalLevel: 0,
    medalName: '',
    medalWearing: false,
    read: false,
    deleted: false,
    ...partial,
  }
}

const match = (query: string, event: DashboardEvent, note?: string) => createSearchPredicate(query, () => note)(event)

describe('search', () => {
  it('parses quoted, negated and multi-value terms', () => {
    expect(parseSearch('type:superchat,toast -username:"网友 小A" 你好')).toEqual([
      { field: 'type', negate: false, values: ['superchat', 'toast'] },
      { field: 'username', negate: true, values: ['网友 小A'] },
      { field: 'text', negate: false, values: ['你好'] },
    ])
    expect(parseSearch(String.raw`message:"他说\"你好\""`)[0].values).toEqual(['他说"你好"'])
  })

  it('matches keywords with AND logic', () => {
    const sc = ev({ type: EventDataTypes.SC, uid: 12345, price: 30, msg: 'hello' })
    expect(match('type:superchat uid:12345', sc)).toBe(true)
    expect(match('type:superchat uid:1', sc)).toBe(false)
    expect(match('-type:message', sc)).toBe(true)
    expect(match('HELLO', sc)).toBe(true)
    expect(match('-hello', sc)).toBe(false)
  })

  it('compares price only on paid events', () => {
    const gift = ev({ type: EventDataTypes.Gift, price: 12.5 })
    expect(match('price:>=10', gift)).toBe(true)
    expect(match('price:10..12', gift)).toBe(false)
    expect(match('price:12.5', gift)).toBe(true)
    expect(match('price:<100', ev({ msg: 'x' }))).toBe(false)
    expect(match('-price:<10', ev({ msg: 'x' }))).toBe(false)
  })

  it('searches notes', () => {
    expect(match('note:字幕组', ev({}), '字幕组组长')).toBe(true)
    expect(match('组长', ev({}), '字幕组组长')).toBe(true)
  })

  it('supports ouid and time DSL', () => {
    const base = new Date(2026, 11, 6, 20, 30, 0).getTime()
    const recent = ev({ ouid: 'open-42', time: base - 5 * 60_000 })
    const old = ev({ ouid: 'open-99', time: base - 2 * 3_600_000 })
    expect(match('ouid:open-42', recent)).toBe(true)
    expect(match('ouid:open-42', old)).toBe(false)
    expect(createSearchPredicate('time:10m', () => undefined, base)?.(recent)).toBe(true)
    expect(createSearchPredicate('time:10m', () => undefined, base)?.(old)).toBe(false)
    expect(createSearchPredicate('time:20:00..21:00', () => undefined, base)?.(recent)).toBe(true)
    expect(createSearchPredicate('time:20:00..21:00', () => undefined, base)?.(old)).toBe(false)
  })
})

describe('collapseRepeatedDanmaku', () => {
  it('在 15 秒滑窗内折叠非连续相同弹幕并保留原始条目', () => {
    const a1 = ev({ msg: '草', time: 1000 })
    const b1 = ev({ msg: '哈哈哈', time: 2000 })
    const a2 = ev({ msg: ' 草 ', time: 6000 })
    const a3 = ev({ msg: '草', time: 30_000 })
    const collapsed = collapseRepeatedDanmaku([a1, b1, a2, a3], 15_000)
    expect(collapsed.length).toBe(3)
    expect(collapsed[0].repeatCount).toBe(2)
    expect(collapsed[0].collapsedEvents?.map((e) => e.key)).toEqual([a1.key, a2.key])
    expect(collapsed[1].repeatCount).toBe(1)
    expect(collapsed[2].repeatCount).toBe(1)
  })
})

describe('card grid', () => {
  const options = { autoHide: false, autoHideThreshold: 3, autoHideSeconds: 10 }

  it('keeps slots in place and merges duplicates', () => {
    const grid = new CardGrid(2)
    grid.ingest(ev({ msg: 'a' }), options)
    grid.ingest(ev({ msg: 'b' }), options)
    grid.ingest(ev({ msg: ' A ' }), options)
    expect(grid.slots.map((c) => [c?.text, c?.count])).toEqual([
      ['a', 2],
      ['b', 1],
    ])
    // 满格覆盖最沉寂的槽位（b），a 保持原位
    grid.ingest(ev({ msg: 'c' }), options)
    expect(grid.slots.map((c) => c?.text)).toEqual(['a', 'c'])
  })

  it('never overwrites the protected slot', () => {
    const grid = new CardGrid(2)
    grid.ingest(ev({ msg: 'a' }), options)
    grid.ingest(ev({ msg: 'b' }), options)
    grid.protectedIndex = 0
    grid.ingest(ev({ msg: 'c' }), options)
    expect(grid.slots.map((c) => c?.text)).toEqual(['a', 'c'])
    expect(grid.nextVictim()).toBe(1)
  })

  it('auto hides spam then releases after timeout', () => {
    const grid = new CardGrid(2)
    const spam = { ...options, autoHide: true }
    for (let i = 0; i < 3; i++) grid.ingest(ev({ msg: 'spam', time: 1000 + i }), spam)
    expect(grid.slots.every((c) => c === null)).toBe(true)
    grid.ingest(ev({ msg: 'spam', time: 5000 }), spam)
    expect(grid.slots[0]).toBeNull()
    grid.ingest(ev({ msg: 'spam', time: 20_000 }), spam)
    expect(grid.slots[0]?.text).toBe('spam')
  })

  it('manual hide blacklists text', () => {
    const grid = new CardGrid(1)
    grid.ingest(ev({ msg: 'x' }), options)
    grid.hide(0)
    grid.ingest(ev({ msg: 'x' }), options)
    expect(grid.slots[0]).toBeNull()
  })
})

describe('message segments', () => {
  const emojis = { '[doge]': 'https://e/doge.png' }

  it('parses spoilers and emojis', () => {
    expect(parseMessage('主播你是真||可爱||啊[doge]', emojis)).toEqual([
      { kind: 'text', text: '主播你是真' },
      { kind: 'spoiler', text: '可爱' },
      { kind: 'text', text: '啊' },
      { kind: 'emoji', name: '[doge]', url: 'https://e/doge.png' },
    ])
  })

  it('treats unclosed leading spoiler as spoiler to the end', () => {
    expect(parseMessage('||从这里开始', {})).toEqual([{ kind: 'spoiler', text: '从这里开始' }])
    expect(parseMessage('a||b', {})).toEqual([
      { kind: 'text', text: 'a' },
      { kind: 'text', text: '||b' },
    ])
  })
})

describe('server backfill normalization & fingerprinting', () => {
  it('normalizes DanmakuModel emoji URLs, guard levels, timestamps and duplicate keys', () => {
    expect(inferGuardLevelFromMsg('总督')).toBe(1)
    expect(inferGuardLevelFromMsg('提督')).toBe(2)
    expect(inferGuardLevelFromMsg('舰长')).toBe(3)
    expect(inferGuardLevelFromMsg('其他')).toBe(0)

    const emojiItem = normalizeServerDanmaku(
      {
        type: EventDataTypes.Message,
        time: 1_700_000_000,
        uId: 0,
        ouId: 'open-user-1',
        uName: 'Alice',
        msg: 'i0.hdslb.com/bfs/emote/doge.png',
        isEmoji: true,
        num: 1,
      },
      'live-1',
      0,
      4269,
    )
    expect(emojiItem.accountId).toBe(4269)
    expect(emojiItem.time).toBe(1_700_000_000_000)
    expect(emojiItem.emoji).toBe('https://i0.hdslb.com/bfs/emote/doge.png')
    expect(emojiItem.msg).toBe('')
    expect(isServerBackfillKey(emojiItem.key)).toBe(true)

    const plainEmojiFallback = normalizeServerDanmaku(
      {
        type: EventDataTypes.Message,
        time: 1_700_000_001_000,
        uId: 12345,
        ouId: '',
        uName: 'Bob',
        msg: '[doge]',
        isEmoji: true,
        num: 1,
      },
      'live-1',
    )
    expect(plainEmojiFallback.emoji).toBeUndefined()
    expect(plainEmojiFallback.msg).toBe('[doge]')
    expect(plainEmojiFallback.uface).toBe(`${AVATAR_URL}12345`)

    const list = normalizeServerDanmakuList(
      [
        { type: EventDataTypes.Message, time: 1_700_000_002_000, ouId: 'o1', uName: 'A', msg: '草', isEmoji: false, num: 1 },
        { type: EventDataTypes.Message, time: 1_700_000_002_500, ouId: 'o1', uName: 'A', msg: '草', isEmoji: false, num: 1 },
        { type: EventDataTypes.Guard, time: 1_700_000_003_000, ouId: 'o2', uName: 'B', msg: '舰长', price: 198, isEmoji: false, num: 1 },
      ],
      'live-1',
      4269,
    )
    expect(list[0].key).not.toBe(list[1].key)
    expect(list[0].key.endsWith(':0')).toBe(true)
    expect(list[1].key.endsWith(':1')).toBe(true)
    expect(list[2].guardLevel).toBe(3)
  })

  it('produces identical fingerprints for OpenLive real-time events and server DanmakuModel records', () => {
    const liveEmoji = normalizeEvent({
      eventId: 'danmaku:abc',
      type: EventDataTypes.Message,
      time: 1_700_000_010,
      uid: 0,
      open_id: 'open-1',
      ouid: 'open-1',
      uname: 'Alice',
      uface: 'https://face/1.jpg',
      msg: '[大笑]',
      emoji: 'http://i0.hdslb.com/bfs/emote/laugh.png',
      price: 0,
      num: 0,
      guard_level: 3,
      fans_medal_level: 10,
      fans_medal_name: '牌子',
      fans_medal_wearing_status: true,
    })
    const serverEmoji = normalizeServerDanmaku(
      {
        type: EventDataTypes.Message,
        time: 1_700_000_010_000,
        uId: 0,
        ouId: 'OPEN-1',
        uName: 'Alice',
        msg: 'i0.hdslb.com/bfs/emote/laugh.png',
        isEmoji: true,
        num: 1,
      },
      'live-1',
    )
    expect(eventFingerprint(liveEmoji)).toBe(eventFingerprint(serverEmoji))

    const liveGift = normalizeEvent({
      eventId: 'gift:abc',
      type: EventDataTypes.Gift,
      time: 1_700_000_020,
      uid: 0,
      open_id: 'open-2',
      ouid: 'open-2',
      uname: 'Bob',
      uface: '',
      msg: '小花花',
      price: 0.30000000000000004,
      num: 3,
      guard_level: 0,
      fans_medal_level: 0,
      fans_medal_name: '',
      fans_medal_wearing_status: false,
    })
    const serverGift = normalizeServerDanmaku(
      {
        type: EventDataTypes.Gift,
        time: 1_700_000_020_000,
        uId: 0,
        ouId: 'open-2',
        uName: 'Bob',
        msg: '小花花',
        price: 0.3,
        isEmoji: false,
        num: 3,
      },
      'live-1',
    )
    expect(eventFingerprint(liveGift)).toBe(eventFingerprint(serverGift))
  })

  it('scopes event keys per account idempotently without corrupting numeric liveId', () => {
    expect(scopeEventKey('danmaku:md5', 1001)).toBe('acc:1001:danmaku:md5')
    expect(scopeEventKey('acc:1001:danmaku:md5', 1001)).toBe('acc:1001:danmaku:md5')
    expect(scopeEventKey('acc:1001:danmaku:md5', 2002)).toBe('acc:2002:danmaku:md5')
    expect(scopeEventKey('live:12345:fp:0', 1001)).toBe('live:acc:1001:12345:fp:0')
    expect(scopeEventKey('live:acc:1001:12345:fp:0', 1001)).toBe('live:acc:1001:12345:fp:0')
    expect(scopeEventKey('live:acc:1001:12345:fp:0', 2002)).toBe('live:acc:2002:12345:fp:0')
    expect(isServerBackfillKey(scopeEventKey('live:12345:fp:0', 1001))).toBe(true)
  })
})
