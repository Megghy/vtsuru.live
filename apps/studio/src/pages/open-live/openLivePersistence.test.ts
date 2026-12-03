import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { beforeEach, describe, expect, it } from 'vitest'

import { createDanmujiStore } from './danmujiStore'
import { createLotteryStore } from './lotteryStore'
import { manualOpenLiveAuth, openLiveSearch, parseOpenLiveAuth } from './openLiveAuth'
import { openLiveScope } from './openLiveScope'
import { createQueueStore } from './queueStore'
import { createRequestStore } from './requestStore'

const anchorA = 'anchor:uid:812001'
const anchorB = 'anchor:uid:812002'
const legacyQueue = 'vtsuru:open-live:queue:items'
const legacyQueueConfig = 'vtsuru:open-live:queue:config'
const legacyRequest = 'vtsuru:open-live:live-request:items'
const legacyLottery = 'OpenLive.LotteryHistory'
const legacyDanmuji = 'vtsuru:open-live:danmuji:config'

function danmaku(msg: string): DanmakuEventModel {
  return {
    id: 'synthetic-event',
    kind: 'danmaku',
    roomId: 820000,
    timestamp: 1735689600000,
    uid: 1234,
    uname: '合成观众',
    guardLevel: 0,
    msg,
  }
}

beforeEach(() => localStorage.clear())

describe('open live identity', () => {
  it('uses only handshake-confirmed anchor identifiers, not room IDs or retained snapshots', () => {
    const sessionInfo = { anchor_info: { uid: 812001, open_id: 'anchor/A', room_id: 820000 } }
    expect(openLiveScope(false, true, { status: 'connected', sessionInfo })).toBe(anchorA)
    expect(openLiveScope(false, true, { status: 'connecting', sessionInfo })).toBeNull()
    expect(openLiveScope(false, true, { status: 'error', sessionInfo })).toBeNull()
    expect(openLiveScope(false, false, { status: 'connected', sessionInfo })).toBeNull()
    expect(openLiveScope(true, false, { status: 'connected', sessionInfo })).toBe('demo')
    expect(
      openLiveScope(false, true, {
        status: 'connected',
        sessionInfo: { anchor_info: { uid: 0, open_id: 'anchor/A' } },
      }),
    ).toBe('anchor:open-id:anchor%2FA')
    expect(
      openLiveScope(false, true, {
        status: 'connected',
        sessionInfo: { anchor_info: { room_id: 820000 } },
      }),
    ).toBeNull()
  })

  it('round-trips signed launch params and drops the prior signature when applying a new code', () => {
    const search =
      '?CoDe=synthetic-a&mid=123&caller=widget&codesign=a%2Bb%3D&timestamp=123456&view=1'
    const auth = parseOpenLiveAuth(search)
    expect(parseOpenLiveAuth(openLiveSearch(auth))).toEqual(auth)
    expect(auth?.CodeSign).toBe('a+b=')
    const next = openLiveSearch(manualOpenLiveAuth('synthetic-b'), search)
    expect(next).toBe('?view=1&Code=synthetic-b')
    expect(openLiveSearch(null, next)).toBe('?view=1')
  })
})

describe('open live persistence', () => {
  it('restores demo and each verified anchor separately, with no writes from unverified stores', () => {
    const queueEvent = danmaku('排队 合成备注')
    const songEvent = danmaku('点歌 合成歌曲')
    createQueueStore('demo').getState().receiveEvent(queueEvent)
    createRequestStore('demo').getState().receiveEvent(songEvent)
    createQueueStore(null).getState().receiveEvent(queueEvent)
    createRequestStore(null).getState().receiveEvent(songEvent)

    expect(createQueueStore('demo').getState().items[0]?.note).toBe('合成备注')
    expect(createRequestStore('demo').getState().items[0]?.songName).toBe('合成歌曲')
    expect(createQueueStore(null).getState().items).toEqual([])
    expect(createRequestStore(null).getState().items).toEqual([])
    expect(createQueueStore(anchorA).getState().items).toEqual([])
    expect(createRequestStore(anchorA).getState().items).toEqual([])
    expect(localStorage.length).toBe(2)

    createQueueStore(anchorA).getState().receiveEvent(queueEvent)
    createRequestStore(anchorA).getState().receiveEvent(songEvent)
    expect(createQueueStore(anchorB).getState().items).toEqual([])
    expect(createRequestStore(anchorB).getState().items).toEqual([])
    expect(createQueueStore(anchorA).getState().items).toHaveLength(1)
    expect(createRequestStore(anchorA).getState().items).toHaveLength(1)
  })

  it('only imports old queue and request data on request, without overwriting any saved field', () => {
    const sourceQueue = createQueueStore(null)
    const sourceRequest = createRequestStore(null)
    sourceQueue.getState().receiveEvent(danmaku('排队 旧备注'))
    sourceRequest.getState().receiveEvent(danmaku('点歌 旧歌曲'))
    localStorage.setItem(legacyQueue, JSON.stringify(sourceQueue.getState().items))
    localStorage.setItem(legacyQueueConfig, JSON.stringify({ keyword: '旧口令' }))
    localStorage.setItem(legacyRequest, JSON.stringify(sourceRequest.getState().items))

    const queue = createQueueStore('demo')
    const request = createRequestStore('demo')
    expect(queue.getState().items).toEqual([])
    expect(request.getState().items).toEqual([])
    expect(createQueueStore(null).legacy.available()).toBe(false)
    expect(createRequestStore(null).legacy.restore()).toBe(0)
    queue.getState().updateConfig((cfg) => ({ ...cfg, keyword: '新口令' }))
    expect(queue.legacy.restore()).toBe(1)
    expect(request.legacy.restore()).toBe(1)
    expect(queue.legacy.restore()).toBe(0)
    expect(request.legacy.available()).toBe(false)
    expect(createQueueStore('demo').getState().cfg.keyword).toBe('新口令')
    expect(createQueueStore('demo').getState().items[0]?.note).toBe('旧备注')
    expect(createRequestStore('demo').getState().items[0]?.songName).toBe('旧歌曲')
    expect(createQueueStore(anchorA).getState().items).toEqual([])
    expect(createRequestStore(anchorA).getState().items).toEqual([])
    expect(localStorage.getItem(legacyQueue)).toBe(JSON.stringify(sourceQueue.getState().items))
    expect(localStorage.getItem(legacyRequest)).toBe(JSON.stringify(sourceRequest.getState().items))
  })

  it('isolates lottery history and danmuji settings without persisting their transient state', () => {
    localStorage.setItem(legacyLottery, JSON.stringify([{ users: [], time: 123 }]))
    localStorage.setItem(legacyDanmuji, JSON.stringify({ fontSize: 28 }))
    const lottery = createLotteryStore(anchorA)
    const danmuji = createDanmujiStore(anchorA)
    expect(lottery.getState().history).toEqual([])
    expect(danmuji.getState().cfg.fontSize).toBe(14)
    expect(lottery.legacy.restore()).toBe(1)
    expect(danmuji.legacy.restore()).toBe(1)
    lottery.getState().toggleCapture()
    danmuji.getState().receiveEvent(danmaku('合成消息'))
    expect(createLotteryStore(anchorA).getState().history).toEqual([{ users: [], time: 123 }])
    expect(createLotteryStore(anchorA).getState().isCapturing).toBe(true)
    expect(createDanmujiStore(anchorA).getState().cfg.fontSize).toBe(28)
    expect(createDanmujiStore(anchorA).getState().feed).toEqual([])
    expect(createLotteryStore(anchorB).getState().history).toEqual([])
    expect(createDanmujiStore(anchorB).getState().cfg.fontSize).toBe(14)
  })
})
