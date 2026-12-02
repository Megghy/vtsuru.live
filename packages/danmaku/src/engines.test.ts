import { describe, expect, it } from 'vitest'

import { appendOrMergeMessage, tokenizeRichContent } from './blivechat'
import { DanmakuEventEmitter, normalizeRawDanmakuPacket } from './emitter'
import {
  computeVoteStandings,
  findActiveLyricIndex,
  parseLrc,
  resolveObsSyncChannel,
  sortByQueueType,
} from './engines'
import type { DanmakuEventModel } from './types'

describe('packages/danmaku engines & blivechat', () => {
  it('deduplicates events and normalizes open-live danmaku', () => {
    const emitter = new DanmakuEventEmitter(8)
    const received: DanmakuEventModel[] = []
    emitter.on('danmaku', (ev) => received.push(ev))

    const normalized = normalizeRawDanmakuPacket({
      cmd: 'LIVE_OPEN_PLATFORM_DM',
      data: {
        msg_id: 'm-1',
        room_id: 2233,
        timestamp: 1_700_000_000,
        uid: 42,
        uname: '观众A',
        msg: '晚上好',
        guard_level: 3,
      },
    })
    expect(normalized).not.toBeNull()
    expect(emitter.emit(normalized!)).toBe(true)
    expect(emitter.emit(normalized!)).toBe(false)
    expect(received).toHaveLength(1)
    expect(received[0]?.guardLevel).toBe(3)
  })

  it('merges repeated danmaku and tokenizes emotes', () => {
    const base: DanmakuEventModel = {
      id: '1',
      kind: 'danmaku',
      roomId: 1,
      timestamp: Date.now(),
      uid: 10,
      uname: 'A',
      guardLevel: 0,
      msg: '好听[赞]',
    }
    const list1 = appendOrMergeMessage([], base, {
      mergeSimilarDanmaku: true,
      mergeGift: true,
      maxMessages: 20,
    })
    const list2 = appendOrMergeMessage(
      list1,
      { ...base, id: '2' },
      { mergeSimilarDanmaku: true, mergeGift: true, maxMessages: 20 },
    )
    expect(list2).toHaveLength(1)
    expect(list2[0]?.repeatCount).toBe(2)

    const segments = tokenizeRichContent(
      '好听[赞]!',
      new Map([['[赞]', { id: 'zan', url: 'https://example.com/zan.png' }]]),
    )
    expect(segments).toEqual([
      { type: 'text', text: '好听' },
      { type: 'emote', text: '[赞]', url: 'https://example.com/zan.png', width: undefined, height: undefined },
      { type: 'text', text: '!' },
    ])
  })

  it('sorts queue items, parses LRC and computes vote standings', () => {
    const sorted = sortByQueueType(
      [
        { id: 1, createdAt: 200, guardLevel: 0 },
        { id: 2, createdAt: 300, guardLevel: 2 },
        { id: 3, createdAt: 400, isPriority: true },
      ],
      'guard',
    )
    expect(sorted.map((x) => x.id)).toEqual([3, 2, 1])

    const lines = parseLrc('[00:05.00]第一句\n[00:12.50]第二句', '[00:05.00]Line 1')
    expect(lines).toHaveLength(2)
    expect(lines[0]?.translation).toBe('Line 1')
    expect(findActiveLyricIndex(lines, 6000)).toBe(0)
    expect(findActiveLyricIndex(lines, 13000)).toBe(1)

    const { totalVotes, standings } = computeVoteStandings([
      { id: 'a', label: 'A', votes: 3 },
      { id: 'b', label: 'B', votes: 1 },
    ])
    expect(totalVotes).toBe(4)
    expect(standings[0]?.percent).toBe(75)
    expect(standings[0]?.rank).toBe(1)
    expect(resolveObsSyncChannel('bad channel!')).toBe('default')
    expect(resolveObsSyncChannel('room_1')).toBe('room_1')
  })
})
