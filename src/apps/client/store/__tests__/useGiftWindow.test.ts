import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { GuardLevel } from '@/api/generated/model'
import { GuidUtils } from '@/shared/utils'

import { buildThankSections, formatThankCopyText, upsertUserActivity } from '../giftWindowUtils'
import { useGiftWindow } from '../useGiftWindow'

vi.mock('@tauri-apps/api/webviewWindow', () => ({
  getAllWebviewWindows: vi.fn(async () => []),
}))

vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: vi.fn(() => ({
    startResizeDragging: vi.fn(),
  })),
}))

vi.mock('@/shared/storage/persist', () => ({
  usePersistedStorage: vi.fn((_key: string, defaultValue: any) => {
    return ref(defaultValue)
  }),
}))

vi.mock('@/api/query', () => ({
  QueryGetAPI: vi.fn(async () => ({ code: 200, data: { live: null } })),
}))

vi.mock('@/shared/utils/broadcastChannel', () => ({
  postBroadcastMessage: vi.fn(),
}))

vi.mock('@/domains/danmaku/useDanmakuClient', () => ({
  useDanmakuClient: vi.fn(() => ({
    onEvent: vi.fn(),
  })),
}))

describe('useGiftWindow 礼物与高能榜 / 下播感谢', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('默认配置项包含防 OBS 捕捉与自动去重属性', () => {
    const store = useGiftWindow()
    expect(store.settings.contentProtected).toBe(false)
    expect(store.settings.dedupeThankList).toBe(true)
  })

  it('正确统计并计算打赏榜 Top 排名与金额', () => {
    const store = useGiftWindow()

    // 模拟 currentLive
    store.currentLive = {
      liveId: 'live_1',
      title: '测试直播',
      coverUrl: '',
      isFinish: false,
      parentArea: '',
      area: '',
      danmakusCount: 0,
      startAt: Date.now(),
      stopAt: null,
      totalIncome: 0,
      totalIncomeWithGuard: 0,
      totalGiftIncome: 0,
      totalSCIncome: 0,
      totalGuardIncome: 0,
      likeCount: 0,
      paymentCount: 0,
      interactionCount: 0,
      captureSegments: [],
      captureStatus: 'unknown',
      captureCoverage: 1,
      captureInterruptCount: 0,
    }

    // 模拟添加打赏数据到 rankMap
    store.rankMap.set('user_1', {
      id: 'user_1',
      uid: 1001,
      uname: '大航海舰长A',
      uface: '',
      totalPaid: 198,
      score: 198,
      guardLevel: GuardLevel.Jianzhang,
      isOnline: true,
      lastActiveTime: Date.now(),
    })

    store.rankMap.set('user_2', {
      id: 'user_2',
      uid: 1002,
      uname: '榜一大哥B',
      uface: '',
      totalPaid: 1000,
      score: 1000,
      guardLevel: GuardLevel.None,
      isOnline: true,
      lastActiveTime: Date.now(),
    })

    const ranked = store.getRankedList()
    expect(ranked).toHaveLength(2)
    expect(ranked[0].uname).toBe('榜一大哥B')
    expect(ranked[0].score).toBe(1000)
    expect(ranked[1].uname).toBe('大航海舰长A')
    expect(ranked[1].score).toBe(198)
  })

  it('正确过滤与排序在场舰长名单（总督 > 提督 > 舰长）', () => {
    const store = useGiftWindow()
    const now = Date.now()

    // 活跃用户
    store.userActivityMap.set('user_tidu', {
      id: 'user_tidu',
      uid: 2001,
      uname: '提督大人',
      uface: '',
      guardLevel: GuardLevel.Tidu,
      lastActiveTime: now - 1000,
      lastAction: '发弹幕',
    })

    store.userActivityMap.set('user_zongdu', {
      id: 'user_zongdu',
      uid: 2002,
      uname: '总督大哥',
      uface: '',
      guardLevel: GuardLevel.Zongdu,
      lastActiveTime: now - 2000,
      lastAction: '进入直播间',
    })

    store.userActivityMap.set('user_jianzhang', {
      id: 'user_jianzhang',
      uid: 2003,
      uname: '普通舰长',
      uface: '',
      guardLevel: GuardLevel.Jianzhang,
      lastActiveTime: now - 500,
      lastAction: '点赞',
    })

    // 非舰长普通用户
    store.userActivityMap.set('user_normal', {
      id: 'user_normal',
      uid: 2004,
      uname: '普通观众',
      uface: '',
      guardLevel: GuardLevel.None,
      lastActiveTime: now,
      lastAction: '发弹幕',
    })

    const onlineGuards = store.getOnlineGuardList()
    expect(onlineGuards).toHaveLength(3)
    // 排序：总督 (1) -> 提督 (2) -> 舰长 (3)
    expect(onlineGuards[0].uname).toBe('总督大哥')
    expect(onlineGuards[1].uname).toBe('提督大人')
    expect(onlineGuards[2].uname).toBe('普通舰长')
  })

  it('正确聚合「下播感谢合集」：包含 Top 打赏榜 ➕ 不在 Top 中的在场舰长', () => {
    const store = useGiftWindow()
    const now = Date.now()

    store.currentLive = {
      liveId: 'live_1',
      title: '测试直播',
      coverUrl: '',
      isFinish: false,
      parentArea: '',
      area: '',
      danmakusCount: 0,
      startAt: now,
      stopAt: null,
      totalIncome: 0,
      totalIncomeWithGuard: 0,
      totalGiftIncome: 0,
      totalSCIncome: 0,
      totalGuardIncome: 0,
      likeCount: 0,
      paymentCount: 0,
      interactionCount: 0,
      captureSegments: [],
      captureStatus: 'unknown',
      captureCoverage: 1,
      captureInterruptCount: 0,
    }

    // user_1: 贡献 1000（非舰长，打赏榜第 1 名）
    store.rankMap.set('user_1', {
      id: 'user_1',
      uid: 3001,
      uname: '榜一大哥',
      uface: '',
      totalPaid: 1000,
      score: 1000,
      guardLevel: GuardLevel.None,
      isOnline: true,
      lastActiveTime: now,
    })

    // user_2: 贡献 198（舰长，打赏榜第 2 名且在场）
    store.rankMap.set('user_2', {
      id: 'user_2',
      uid: 3002,
      uname: '在场打赏舰长',
      uface: '',
      totalPaid: 198,
      score: 198,
      guardLevel: GuardLevel.Jianzhang,
      isOnline: true,
      lastActiveTime: now,
    })
    store.userActivityMap.set('user_2', {
      id: 'user_2',
      uid: 3002,
      uname: '在场打赏舰长',
      uface: '',
      guardLevel: GuardLevel.Jianzhang,
      lastActiveTime: now,
      lastAction: '送礼',
    })

    // user_3: 纯陪伴在场舰长（本场打赏为 0，不在打赏榜中，但在场）
    store.userActivityMap.set('user_3', {
      id: 'user_3',
      uid: 3003,
      uname: '陪伴在场舰长',
      uface: '',
      guardLevel: GuardLevel.Jianzhang,
      lastActiveTime: now,
      lastAction: '发弹幕',
    })

    const summary = store.getThankSummaryList()
    expect(summary).toHaveLength(3)

    // 前两位来自打赏 Top 榜
    expect(summary[0].uname).toBe('榜一大哥')
    expect(summary[0].isTopRank).toBe(true)
    expect(summary[0].rankIndex).toBe(1)

    expect(summary[1].uname).toBe('在场打赏舰长')
    expect(summary[1].isTopRank).toBe(true)
    expect(summary[1].rankIndex).toBe(2)

    // 第三位是未进打赏榜但在场的舰长
    expect(summary[2].uname).toBe('陪伴在场舰长')
    expect(summary[2].isTopRank).toBe(false)
    expect(summary[2].isGuardOnly).toBe(true)
  })

  it('超过在线活跃阈值的用户判定为离线', () => {
    const store = useGiftWindow()
    const now = Date.now()
    store.settings.onlineThresholdMinutes = 10 // 10分钟

    // 5分钟前活跃 -> 在线
    store.userActivityMap.set('user_active', {
      id: 'user_active',
      uid: 4001,
      uname: '活跃舰长',
      uface: '',
      guardLevel: GuardLevel.Jianzhang,
      lastActiveTime: now - 5 * 60 * 1000,
      lastAction: '发弹幕',
    })

    // 15分钟前活跃 -> 离线
    store.userActivityMap.set('user_idle', {
      id: 'user_idle',
      uid: 4002,
      uname: '挂机离线舰长',
      uface: '',
      guardLevel: GuardLevel.Jianzhang,
      lastActiveTime: now - 15 * 60 * 1000,
      lastAction: '发弹幕',
    })

    const onlineGuards = store.getOnlineGuardList()
    expect(onlineGuards).toHaveLength(1)
    expect(onlineGuards[0].uname).toBe('活跃舰长')
  })

  it('跨源用户身份归一：OpenLive open_id 与高能榜数字 UID 合并为同一人且不重复', () => {
    const store = useGiftWindow()
    const now = Date.now()
    const uid = 88888
    const openId = 'open-live-star-001'

    // 后端 OpenLive 排行榜记录（uid=0，仅 open_id）
    store.rankMap.set(openId, {
      id: openId,
      uid: 0,
      uname: '小星星',
      uface: '',
      totalPaid: 198,
      score: 198,
      guardLevel: GuardLevel.None,
      isOnline: false,
      lastActiveTime: 0,
    })

    // 弹幕事件写入 open_id + 高能榜旧格式纯数字 uid 同名写入
    store.userActivityMap.set(openId, {
      id: openId,
      uid: 0,
      uname: '小星星',
      uface: '',
      guardLevel: GuardLevel.Jianzhang,
      lastActiveTime: now - 30_000,
      lastAction: '送出礼物',
    })
    store.userActivityMap.set(String(uid), {
      id: String(uid),
      uid,
      uname: '小星星',
      uface: 'https://face.example/star.png',
      guardLevel: GuardLevel.Jianzhang,
      lastActiveTime: now,
      lastAction: '在线黑听',
    })

    const ranked = store.getRankedList()
    expect(ranked).toHaveLength(1)
    expect(ranked[0].isOnline).toBe(true)
    expect(ranked[0].guardLevel).toBe(GuardLevel.Jianzhang)

    const guards = store.getOnlineGuardList()
    expect(guards).toHaveLength(1)
    expect(guards[0].uname).toBe('小星星')
    expect(guards[0].lastAction).toBe('送出礼物')
    expect(guards[0].rankIndex).toBe(1)

    const viewers = store.getOnlineViewerList()
    expect(viewers).toHaveLength(1)

    const summary = store.getThankSummaryList()
    expect(summary).toHaveLength(1)
    expect(summary[0].isTopRank).toBe(true)
  })

  it('upsertUserActivity 合并直连 GUID 与 OpenLive open_id 且不误合不同非零 UID', () => {
    const now = Date.now()
    const map = new Map()

    // 高能榜先写入 numToGuid(12345)，随后 OpenLive 弹幕写入 open_id
    upsertUserActivity(map, {
      id: GuidUtils.numToGuid(12345),
      uid: 12345,
      uname: '测试舰长',
      uface: 'https://face.example/1.png',
      guardLevel: GuardLevel.Jianzhang,
      lastActiveTime: now - 5000,
      lastAction: '在线黑听',
    })
    upsertUserActivity(map, {
      id: 'open-id-12345',
      uid: 0,
      uname: '测试舰长',
      uface: '',
      guardLevel: GuardLevel.None,
      lastActiveTime: now,
      lastAction: '发弹幕',
    })

    expect(map.size).toBe(1)
    const merged = map.get('open-id-12345')
    expect(merged?.uid).toBe(12345)
    expect(merged?.guardLevel).toBe(GuardLevel.Jianzhang)
    expect(merged?.lastAction).toBe('发弹幕')

    // 两个不同的非零 UID 即使同名也不会被误合并
    upsertUserActivity(map, {
      id: GuidUtils.numToGuid(99999),
      uid: 99999,
      uname: '测试舰长',
      uface: '',
      guardLevel: GuardLevel.None,
      lastActiveTime: now,
      lastAction: '点赞',
    })
    expect(map.size).toBe(2)
  })

  it('buildThankSections 与 formatThankCopyText 默认按 打赏榜 > 在场大航海 > 在场观众 去重', () => {
    const store = useGiftWindow()
    const now = Date.now()

    store.rankMap.set('u_guard_paid', {
      id: 'u_guard_paid',
      uid: 5001,
      uname: '打赏舰长',
      uface: '',
      totalPaid: 198,
      score: 198,
      guardLevel: GuardLevel.Jianzhang,
      isOnline: true,
      lastActiveTime: now,
    })
    store.userActivityMap.set('u_guard_paid', {
      id: 'u_guard_paid',
      uid: 5001,
      uname: '打赏舰长',
      uface: '',
      guardLevel: GuardLevel.Jianzhang,
      lastActiveTime: now,
      lastAction: '开通大航海',
    })
    store.userActivityMap.set('u_guard_only', {
      id: 'u_guard_only',
      uid: 5002,
      uname: '陪伴舰长',
      uface: '',
      guardLevel: GuardLevel.Tidu,
      lastActiveTime: now,
      lastAction: '发弹幕',
    })
    store.userActivityMap.set('u_viewer_only', {
      id: 'u_viewer_only',
      uid: 5003,
      uname: '陪伴观众',
      uface: '',
      guardLevel: GuardLevel.None,
      lastActiveTime: now,
      lastAction: '点赞',
    })

    const ranked = store.getRankedList()
    const guards = store.getOnlineGuardList()
    const viewers = store.getOnlineViewerList()

    const deduped = buildThankSections(ranked, guards, viewers, true)
    expect(deduped.ranked.map((x) => x.uname)).toEqual(['打赏舰长'])
    expect(deduped.guards.map((x) => x.uname)).toEqual(['陪伴舰长'])
    expect(deduped.viewers.map((x) => x.uname)).toEqual(['陪伴观众'])

    const dedupedText = formatThankCopyText(deduped, true)
    expect(dedupedText.match(/打赏舰长/g)).toHaveLength(1)
    expect(dedupedText.match(/陪伴舰长/g)).toHaveLength(1)
    expect(dedupedText.match(/陪伴观众/g)).toHaveLength(1)

    // 关闭去重时保留全量三段
    const raw = buildThankSections(ranked, guards, viewers, false)
    expect(raw.guards).toHaveLength(2)
    expect(raw.viewers).toHaveLength(3)
    const rawText = formatThankCopyText(raw, false)
    expect(rawText.match(/打赏舰长/g)).toHaveLength(3)
  })
})
