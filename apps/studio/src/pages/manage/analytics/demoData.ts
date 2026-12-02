import {
  EventDataTypes,
  GuardLevel,
  type AnalyzeAllResponse,
  type AnalyzeAreaStat,
  type AnalyzeChartPoint,
  type AnalyzeOfflineEvent,
  type AnalyzeSessionItem,
  type DanmakuModel,
  type EventModel,
  type GuardMemberModel,
  type GuardStatsModel,
  type ResponseAllHistoryModel,
  type ResponseLiveDetailModel,
  type ResponseLiveInfoModel,
  type ResponseLiveRankingEntryModel,
  type ResponseLiveReplayInfo,
  type ResponseLiveReplayMatchCandidate,
  type ResponseLiveTimelineChapters,
  type ResponseLiveTranscriptSegmentModel,
  type ResponseLiveTranscriptSessionModel,
} from '@vtsuru/api/generated'

const ONE_DAY_MS = 86_400_000
const ANCHOR_NOW = Date.now()

function buildDemoHistory(): ResponseAllHistoryModel {
  const fanRecords = []
  const guardRecords = []
  let fans = 22400
  let guards = 128

  for (let i = 45; i >= 0; i--) {
    const ts = ANCHOR_NOW - i * ONE_DAY_MS
    const fanDelta = 35 + ((i * 19) % 140)
    fans += fanDelta
    if (i % 4 !== 2) {
      fanRecords.push({ time: ts, count: fans })
    }
    if (i % 3 === 0) {
      guards += i % 6 === 0 ? 3 : -1
      guardRecords.push({ time: ts, count: guards })
    }
  }

  return {
    fan: { records: fanRecords, updateAt: ANCHOR_NOW - 1800_000 },
    guard: { records: guardRecords, updateAt: ANCHOR_NOW - 3600_000 },
    upstat: { records: [], updateAt: ANCHOR_NOW - 3600_000 },
    like: { records: [], updateAt: ANCHOR_NOW - 3600_000 },
  }
}

export const DEMO_HISTORY_DATA: ResponseAllHistoryModel = buildDemoHistory()

export const DEMO_LIVES: ResponseLiveInfoModel[] = [
  {
    liveId: 'demo-live-1',
    isFinish: false,
    parentArea: '虚拟主播',
    area: '虚拟日常',
    coverUrl: '',
    danmakusCount: 6420,
    startAt: ANCHOR_NOW - 95 * 60_000,
    stopAt: null,
    title: '【歌回/杂谈】周末晚间点歌与新歌试唱',
    totalIncome: 1842.5,
    totalIncomeWithGuard: 1842.5,
    likeCount: 18940,
    paymentCount: 47,
    interactionCount: 1520,
  },
  {
    liveId: 'demo-live-2',
    isFinish: true,
    parentArea: '虚拟主播',
    area: '虚拟歌姬',
    coverUrl: '',
    danmakusCount: 9380,
    startAt: ANCHOR_NOW - 2 * ONE_DAY_MS - 180 * 60_000,
    stopAt: ANCHOR_NOW - 2 * ONE_DAY_MS,
    title: '【歌回】深夜治愈向慢歌专场',
    totalIncome: 2680.0,
    totalIncomeWithGuard: 2680.0,
    likeCount: 27400,
    paymentCount: 68,
    interactionCount: 2140,
  },
  {
    liveId: 'demo-live-3',
    isFinish: true,
    parentArea: '网游',
    area: '无畏契约',
    coverUrl: '',
    danmakusCount: 11240,
    startAt: ANCHOR_NOW - 5 * ONE_DAY_MS - 210 * 60_000,
    stopAt: ANCHOR_NOW - 5 * ONE_DAY_MS,
    title: '【水友赛】弹幕排队 5 人车队开黑',
    totalIncome: 3120.4,
    totalIncomeWithGuard: 3120.4,
    likeCount: 31200,
    paymentCount: 84,
    interactionCount: 2890,
  },
]

function buildDemoDanmakus(live: ResponseLiveInfoModel): DanmakuModel[] {
  const base = live.startAt
  const messages: DanmakuModel[] = [
    {
      uId: 100101,
      ouId: 'ouid-100101',
      uName: '星尘旅人',
      type: EventDataTypes.Enter,
      time: base + 120_000,
      msg: '进入直播间',
      price: 0,
      isEmoji: false,
      num: 1,
    },
    {
      uId: 100101,
      ouId: 'ouid-100101',
      uName: '星尘旅人',
      type: EventDataTypes.Message,
      time: base + 150_000,
      msg: '晚上好！今天歌单好丰富 [打call]',
      price: 0,
      isEmoji: false,
      num: 1,
    },
    {
      uId: 100202,
      ouId: 'ouid-100202',
      uName: '白雾',
      type: EventDataTypes.SC,
      time: base + 420_000,
      msg: '点一首群青，祝直播顺利！',
      price: 50,
      isEmoji: false,
      num: 1,
    },
    {
      uId: 100303,
      ouId: 'ouid-100303',
      uName: '林间雪',
      type: EventDataTypes.Gift,
      time: base + 680_000,
      msg: '心动盲盒·小星星',
      price: 25,
      mysteryBoxName: '心动盲盒',
      mysteryBoxPrice: 15,
      isEmoji: false,
      num: 1,
    },
    {
      uId: 100404,
      ouId: 'ouid-100404',
      uName: '深夜听众',
      type: EventDataTypes.Guard,
      time: base + 960_000,
      msg: '舰长',
      price: 138,
      isEmoji: false,
      num: 1,
    },
    {
      uId: 100505,
      ouId: 'ouid-100505',
      uName: '橘子汽水',
      type: EventDataTypes.SC,
      time: base + 1520_000,
      msg: '这句高音太稳了！！',
      price: 100,
      isEmoji: false,
      num: 1,
    },
    {
      uId: 100101,
      ouId: 'ouid-100101',
      uName: '星尘旅人',
      type: EventDataTypes.Gift,
      time: base + 1880_000,
      msg: '小心心',
      price: 0,
      isEmoji: false,
      num: 5,
    },
    {
      uId: 100606,
      ouId: 'ouid-100606',
      uName: '海风信使',
      type: EventDataTypes.Message,
      time: base + 2100_000,
      msg: '88888888 太好听了',
      price: 0,
      isEmoji: false,
      num: 1,
    },
  ]
  for (let i = 0; i < 24; i++) {
    messages.push({
      uId: 101000 + (i % 8),
      ouId: `ouid-10100${i % 8}`,
      uName: `观众${(i % 8) + 1}`,
      type: EventDataTypes.Message,
      time: base + 1450_000 + i * 2_000,
      msg: i % 3 === 0 ? '哈哈哈太有节目效果了' : i % 3 === 1 ? '好听好听！！' : '再来一首！',
      price: 0,
      isEmoji: false,
      num: 1,
    })
  }
  return messages.toSorted((a, b) => a.time - b.time)
}

export function getDemoLiveDetail(liveId: string): ResponseLiveDetailModel {
  const live = DEMO_LIVES.find((l) => l.liveId === liveId) ?? DEMO_LIVES[0]!
  return {
    live,
    danmakus: buildDemoDanmakus(live),
  }
}

export const DEMO_LIVE_RANKING: ResponseLiveRankingEntryModel[] = [
  { ouId: 'ouid-100404', uName: '深夜听众', uFace: '', totalPaid: 1380 },
  { ouId: 'ouid-100505', uName: '橘子汽水', uFace: '', totalPaid: 320 },
  { ouId: 'ouid-100202', uName: '白雾', uFace: '', totalPaid: 198 },
  { ouId: 'ouid-100303', uName: '林间雪', uFace: '', totalPaid: 125 },
  { ouId: 'ouid-100101', uName: '星尘旅人', uFace: '', totalPaid: 66 },
]

export const DEMO_TRANSCRIPT_SESSIONS: ResponseLiveTranscriptSessionModel[] = [
  {
    id: 'demo-session-1',
    liveId: 'demo-live-1',
    provider: 'tencent',
    model: '16k_zh_large',
    language: 'zh-CN',
    startedAt: ANCHOR_NOW - 90 * 60_000,
    endedAt: ANCHOR_NOW - 5 * 60_000,
  },
]

export const DEMO_TRANSCRIPT_SEGMENTS: ResponseLiveTranscriptSegmentModel[] = [
  {
    sessionId: 'demo-session-1',
    sequence: 1,
    startMs: 12000,
    endMs: 18500,
    speaker: '主播',
    text: '大家晚上好，今天先给大家唱几首点播的歌，然后再聊聊天。',
  },
  {
    sessionId: 'demo-session-1',
    sequence: 2,
    startMs: 124000,
    endMs: 131200,
    speaker: '主播',
    text: '谢谢白雾的 50 元醒目留言点歌群青，我们马上安排。',
  },
  {
    sessionId: 'demo-session-1',
    sequence: 3,
    startMs: 425000,
    endMs: 432800,
    speaker: '主播',
    text: '这周日晚上八点会有联动歌回，大家可以提前在日程表里订阅一下。',
  },
]

export const DEMO_REPLAY_INFO: ResponseLiveReplayInfo = {
  liveId: 'demo-live-1',
  replayBvid: 'BV1xx411c7mD',
  replayAid: 170001,
  replayTitle: '【录播】周末晚间歌回与新歌试唱全程',
  replayOffsetSeconds: 15,
}

export const DEMO_REPLAY_CANDIDATES: ResponseLiveReplayMatchCandidate[] = [
  {
    bvid: 'BV1xx411c7mD',
    aid: 170001,
    title: '【录播】周末晚间歌回与新歌试唱全程',
    cover: '',
    durationSeconds: 5600,
    pubdate: Math.floor((ANCHOR_NOW - 3600_000) / 1000),
    score: 96,
  },
  {
    bvid: 'BV1yy411c7nE',
    aid: 170002,
    title: '【切片】高音清唱片段合集',
    cover: '',
    durationSeconds: 480,
    pubdate: Math.floor((ANCHOR_NOW - 86400_000) / 1000),
    score: 64,
  },
]

export const DEMO_REPLAY_CHAPTERS: ResponseLiveTimelineChapters = {
  chapters: [
    { offsetSeconds: 150, timeText: '02:30', label: '开场寒暄与歌单预告', source: 'transcript' },
    { offsetSeconds: 420, timeText: '07:00', label: '点歌《群青》高能段落', source: 'auto-sc' },
    { offsetSeconds: 1520, timeText: '25:20', label: '弹幕高能合唱段落', source: 'auto-peak' },
  ],
  commentText: '02:30 开场寒暄与歌单预告\n07:00 点歌《群青》高能段落\n25:20 弹幕高能合唱段落',
}

function buildDemoAnalyzeData(): AnalyzeAllResponse {
  const chartData: Record<string, AnalyzeChartPoint> = {}
  const sessions: AnalyzeSessionItem[] = []
  const offlineEvents: AnalyzeOfflineEvent[] = []
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)
  const baseMs = todayStart.getTime()

  for (let i = 44; i >= 0; i--) {
    const ts = baseMs - i * ONE_DAY_MS
    const lived = i % 3 !== 1
    const giftIncome = lived ? 420 + ((i * 97) % 860) : 0
    const scIncome = lived ? 150 + ((i * 53) % 450) : 0
    const guardIncome = lived && i % 4 === 0 ? 276 : 0
    const offlineIncome = i % 7 === 0 ? 138 : 0
    const income = giftIncome + scIncome + guardIncome
    const danmakuCount = lived ? 3200 + ((i * 419) % 6800) : 0
    const interactionUsers = lived ? 260 + ((i * 37) % 340) : 0
    const payingUsers = lived ? Math.max(8, Math.round(interactionUsers * 0.14)) : 0
    const liveMinutes = lived ? 120 + ((i * 25) % 130) : 0

    chartData[String(ts)] = {
      income,
      giftIncome,
      scIncome,
      guardIncome,
      offlineIncome,
      offlineGuardIncome: offlineIncome,
      offlineScIncome: 0,
      grandTotalIncome: income + offlineIncome,
      totalIncomeWithGuard: income,
      interactionCount: lived ? interactionUsers * 3 : 0,
      danmakuCount,
      payingUsers,
      interactionUsers,
      liveMinutes,
      likeCount: lived ? 12000 + ((i * 613) % 18000) : 0,
      sessionCount: lived ? 1 : 0,
    }

    if (lived) {
      const area = i % 2 === 0 ? '虚拟日常' : '虚拟歌姬'
      sessions.push({
        id: 1000 + i,
        title: i % 2 === 0 ? `晚间杂谈与弹幕互动 #${45 - i}` : `深夜歌回点播专场 #${45 - i}`,
        area,
        parentArea: '虚拟主播',
        coverUrl: '',
        startTime: ts + 20 * 3600_000,
        endTime: ts + 20 * 3600_000 + liveMinutes * 60_000,
        liveMinutes,
        totalIncome: income,
        giftIncome,
        scIncome,
        guardIncome,
        totalIncomeWithGuard: income,
        danmakuCount,
        interactionCount: interactionUsers * 3,
        uniqueInteractionCount: interactionUsers,
        uniquePayingCount: payingUsers,
        likeCount: 15000,
      })
    }

    if (offlineIncome > 0) {
      offlineEvents.push({
        id: 500 + i,
        name: '星尘旅人',
        message: '舰长',
        price: 138,
        type: 0,
        time: ts + 14 * 3600_000,
      })
    }
  }

  const areaStats: AnalyzeAreaStat[] = [
    {
      parentArea: '虚拟主播',
      area: '虚拟日常',
      sessionCount: 15,
      totalLiveMinutes: 2450,
      totalIncome: 16200,
      totalDanmakuCount: 94000,
      totalInteractions: 21000,
      avgIncome: 1080,
      avgDanmaku: 6266,
      avgMinutes: 163,
    },
    {
      parentArea: '虚拟主播',
      area: '虚拟歌姬',
      sessionCount: 15,
      totalLiveMinutes: 2680,
      totalIncome: 19400,
      totalDanmakuCount: 108000,
      totalInteractions: 24500,
      avgIncome: 1293,
      avgDanmaku: 7200,
      avgMinutes: 178,
    },
  ]

  return {
    summary: {
      last7Days: {
        totalIncome: 6820,
        giftIncome: 4120,
        scIncome: 1872,
        guardIncome: 828,
        offlineIncome: 138,
        offlineGuardIncome: 138,
        offlineScIncome: 0,
        grandTotalIncome: 6958,
        offlineGuardCount: 1,
        totalIncomeWithGuard: 6820,
        totalInteractions: 6420,
        totalDanmakuCount: 28400,
        totalLiveMinutes: 940,
        dailyAvgIncome: 1364,
        dailyAvgDanmaku: 5680,
        incomeTrend: 14.5,
        interactionTrend: 9.2,
        danmakuTrend: 11.8,
        activeLiveDays: 5,
        interactionUsers: 2140,
        payingUsers: 284,
        interactionUsersTrend: 8.1,
        payingUsersTrend: 12.4,
      },
      last30Days: {
        totalIncome: 25640,
        giftIncome: 15420,
        scIncome: 6908,
        guardIncome: 3312,
        offlineIncome: 552,
        offlineGuardIncome: 552,
        offlineScIncome: 0,
        grandTotalIncome: 26192,
        offlineGuardCount: 4,
        totalIncomeWithGuard: 25640,
        totalInteractions: 24800,
        totalDanmakuCount: 118500,
        totalLiveMinutes: 3620,
        dailyAvgIncome: 1282,
        dailyAvgDanmaku: 5925,
        incomeTrend: 18.2,
        interactionTrend: 10.6,
        danmakuTrend: 15.1,
        activeLiveDays: 20,
        interactionUsers: 8420,
        payingUsers: 1120,
        interactionUsersTrend: 11.2,
        payingUsersTrend: 16.0,
      },
    },
    chartData,
    sessions,
    areaStats,
    topSpenders: [],
    topChatters: [],
    offlineEvents,
  }
}

export const DEMO_ANALYZE_DATA: AnalyzeAllResponse = buildDemoAnalyzeData()

export const DEMO_EVENTS: EventModel[] = [
  {
    id: 9001,
    type: EventDataTypes.Guard,
    uname: '星尘旅人',
    uid: 100101,
    uface: '',
    open_id: null,
    msg: '舰长',
    time: ANCHOR_NOW - 3600_000,
    num: 1,
    price: 138,
    guard_level: GuardLevel.Jianzhang,
    fans_medal_level: 21,
    fans_medal_name: '星尘',
    fans_medal_wearing_status: true,
    ouId: '00000000-0000-0000-0000-000000018705',
  },
  {
    id: 9002,
    type: EventDataTypes.Guard,
    uname: '深夜听众',
    uid: 100404,
    uface: '',
    open_id: null,
    msg: '提督',
    time: ANCHOR_NOW - 86_400_000,
    num: 1,
    price: 1998,
    guard_level: GuardLevel.Tidu,
    fans_medal_level: 26,
    fans_medal_name: '星尘',
    fans_medal_wearing_status: true,
    ouId: '00000000-0000-0000-0000-000000018834',
  },
  {
    id: 9003,
    type: EventDataTypes.SC,
    uname: '白雾',
    uid: 100202,
    uface: '',
    open_id: null,
    msg: '点歌 群青，谢谢主播！',
    time: ANCHOR_NOW - 7200_000,
    num: 1,
    price: 50,
    guard_level: GuardLevel.None,
    fans_medal_level: 16,
    fans_medal_name: '星尘',
    fans_medal_wearing_status: true,
    ouId: '00000000-0000-0000-0000-00000001876a',
  },
  {
    id: 9004,
    type: EventDataTypes.SC,
    uname: '橘子汽水',
    uid: 100505,
    uface: '',
    open_id: null,
    msg: '今天歌会辛苦了，好好休息！',
    time: ANCHOR_NOW - 172_800_000,
    num: 1,
    price: 100,
    guard_level: GuardLevel.None,
    fans_medal_level: 14,
    fans_medal_name: '星尘',
    fans_medal_wearing_status: true,
    ouId: '00000000-0000-0000-0000-000000018899',
  },
]

export const DEMO_GUARD_LIST: GuardMemberModel[] = [
  {
    guardOUId: '00000000-0000-0000-0000-000000018834',
    username: '深夜听众',
    guardLevel: '提督',
    accompanyDays: 248,
    isActive: true,
    lastUpdateTime: new Date().toISOString(),
  },
  {
    guardOUId: '00000000-0000-0000-0000-000000018705',
    username: '星尘旅人',
    guardLevel: '舰长',
    accompanyDays: 186,
    isActive: true,
    lastUpdateTime: new Date().toISOString(),
  },
  {
    guardOUId: '00000000-0000-0000-0000-00000001876a',
    username: '白雾',
    guardLevel: '舰长',
    accompanyDays: 94,
    isActive: true,
    lastUpdateTime: new Date().toISOString(),
  },
]

export const DEMO_GUARD_STATS: GuardStatsModel = {
  totalCount: 151,
  governorCount: 2,
  admiralCount: 14,
  captainCount: 135,
  avgAccompanyDays: 84,
  maxAccompanyDays: 412,
  lastUpdateTime: new Date().toISOString(),
}
