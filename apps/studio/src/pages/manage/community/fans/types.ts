import type {
  ExtractLiveFactsResponse,
  FanDetailResponse,
  FanListItemResponse,
  FanListResponse,
  FanReminderItem,
  PendingFactInboxItem,
  ResponseLiveInfoModel,
} from '@vtsuru/api/generated'
import { EventDataTypes } from '@vtsuru/api/generated'
import { useCallback, useState } from 'react'

export type FanRelationStage = '' | 'new' | 'familiar' | 'core' | 'vip'

export const FAN_RELATION_STAGES: ReadonlyArray<{ value: FanRelationStage; label: string }> = [
  { value: '', label: '未分级' },
  { value: 'new', label: '新认识' },
  { value: 'familiar', label: '常驻熟人' },
  { value: 'core', label: '核心老粉' },
  { value: 'vip', label: '重点守护' },
]

export function getRelationStageLabel(stage?: string | null): string {
  const found = FAN_RELATION_STAGES.find((s) => s.value === (stage || ''))
  return found && found.value ? found.label : ''
}

export function getGuardLevelLabel(level: number): string {
  if (level === 1) return '总督'
  if (level === 2) return '提督'
  if (level === 3) return '舰长'
  return ''
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const PRIVACY_STORAGE_KEY = 'vtsuru:fan:privacy'

export function useFanPrivacy() {
  const [privacyMode, setPrivacyMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PRIVACY_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  const togglePrivacyMode = useCallback(() => {
    setPrivacyMode((prev) => {
      const next = !prev
      try {
        localStorage.setItem(PRIVACY_STORAGE_KEY, next ? '1' : '0')
      } catch {
        // ignore storage restrictions
      }
      return next
    })
  }, [])

  const formatBirthday = useCallback(
    (month?: number | null, day?: number | null, revealed = false) => {
      if (!month || !day) return ''
      if (privacyMode || !revealed) return '••月••日'
      return `${month}月${day}日`
    },
    [privacyMode],
  )

  const formatPrice = useCallback(
    (price: number) => {
      if (privacyMode) return '¥•••'
      return `¥${price.toFixed(price % 1 === 0 ? 0 : 1)}`
    },
    [privacyMode],
  )

  return {
    privacyMode,
    togglePrivacyMode,
    formatBirthday,
    formatPrice,
  }
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '-'
  return iso.slice(0, 10)
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '-'
  return iso.replace('T', ' ').slice(0, 16)
}

export function normalizeFanDetail(d: FanDetailResponse): FanDetailResponse {
  return {
    ...d,
    aliasOUIds: d.aliasOUIds ?? [],
    relationStage: d.relationStage ?? '',
    nickname: d.nickname ?? '',
    pronunciation: d.pronunciation ?? '',
    anniversaries: d.anniversaries ?? [],
    tags: d.tags ?? [],
    likes: d.likes ?? '',
    taboos: d.taboos ?? '',
    note: d.note ?? '',
    customFields: d.customFields ?? [],
    latestKnownName: d.latestKnownName ?? '',
    nameHistory: d.nameHistory ?? [],
    todos: d.todos ?? [],
    memories: d.memories ?? [],
    exclusiveSongs: d.exclusiveSongs ?? [],
    milestones: d.milestones ?? [],
    aiSummary: d.aiSummary ?? '',
    aiStyle: d.aiStyle ?? '',
    aiPersonaTags: d.aiPersonaTags ?? [],
    aiSharedMemes: d.aiSharedMemes ?? [],
    pendingFacts: d.pendingFacts ?? [],
    recentLives: d.recentLives ?? [],
    recentDanmakus: d.recentDanmakus ?? [],
    recentOrders: d.recentOrders ?? [],
    recentSongRequests: d.recentSongRequests ?? [],
    recentQAs: d.recentQAs ?? [],
  }
}

export function getFanDisplayName(detail: FanDetailResponse): string {
  const nick = detail.nickname || detail.selfProfile?.preferredNickname || ''
  return (
    nick ||
    detail.latestKnownName ||
    (detail.uId ? `UID ${detail.uId}` : detail.canonicalOUId.slice(0, 8))
  )
}

export function createDemoFanDetails(): FanDetailResponse[] {
  const now = new Date()
  const todayMonth = now.getMonth() + 1
  const todayDay = now.getDate()
  const nextDate = new Date(now.getTime() + 5 * 86_400_000)
  const nextMonth = nextDate.getMonth() + 1
  const nextDay = nextDate.getDate()

  return [
    {
      profileId: 101,
      canonicalOUId: 'ouid-demo-100101',
      uId: 100101,
      aliasOUIds: ['ouid-legacy-100101-b'],
      avatar: '',
      isAuthed: true,
      isStarred: true,
      relationStage: 'vip',
      nickname: '阿星',
      pronunciation: 'ā xīng',
      birthdayMonth: todayMonth,
      birthdayDay: todayDay,
      birthdaySource: 'manual',
      daysUntilBirthday: 0,
      anniversaryDate: '2024-03-15',
      anniversaries: [
        {
          id: 'ann-1',
          title: '第一次上舰纪念',
          date: '2024-03-15',
          repeatYearly: true,
          remindDaysBefore: 3,
        },
      ],
      tags: ['老舰长', '点歌达人', '日文歌'],
      likes: '喜欢 J-POP、夜谈杂谈、猫派',
      taboos: '工作加班多，晚上十一点后不要催熬夜',
      note: '从 2024 年春天就常来歌回，经常点《群青》和《Lemon》，喜欢听轻声清唱。',
      customFields: [
        { key: '常用游戏ID', value: 'Stardust_JP' },
        { key: '时区', value: 'UTC+8' },
      ],
      latestKnownName: '星尘旅人',
      nameHistory: ['星尘旅人', '旧梦旅人'],
      selfProfile: {
        preferredNickname: '阿星',
        pronunciation: 'ā xīng',
        birthdayMonth: todayMonth,
        birthdayDay: todayDay,
        showBirthdayPublicly: false,
        showCardPublicly: true,
        likes: 'J-POP、木吉他伴奏',
        interactionPreference: '安静听歌，偶尔发 SC 点歌',
        bio: '路过并留在这里的一颗小星星。',
        updatedAt: '2026-11-28T14:20:00Z',
      },
      todos: [
        {
          id: 'todo-1',
          content: '下次歌回准备《打上花火》完整版',
          dueDate: '2026-12-10',
          done: false,
          createdAt: '2026-11-25T12:00:00Z',
        },
        {
          id: 'todo-2',
          content: '寄出 11 月舰长手写明信片',
          dueDate: '2026-12-05',
          done: true,
          doneAt: '2026-11-30T10:00:00Z',
          createdAt: '2026-11-18T12:00:00Z',
        },
      ],
      memories: [
        {
          id: 'mem-1',
          content: '百舰歌回当晚连点三首日语歌陪伴到凌晨一点',
          context: '百舰纪念回',
          eventType: EventDataTypes.SC,
          price: 100,
          createdAt: '2026-11-12T23:10:00Z',
        },
        {
          id: 'mem-2',
          content: '说自己养了一只三花猫叫橘子',
          context: '日常杂谈',
          eventType: EventDataTypes.Message,
          createdAt: '2026-10-20T20:15:00Z',
        },
      ],
      exclusiveSongs: [
        {
          id: 'song-1',
          songName: '群青',
          artist: 'YOASOBI',
          sceneTag: '代表曲',
          createdAt: '2026-09-01T10:00:00Z',
        },
      ],
      milestones: [
        {
          key: 'ms-1',
          kind: 'first_seen',
          title: '首次出现在直播间',
          date: '2024-03-01',
          detail: '在歌回直播间发送了第一条弹幕',
        },
        {
          key: 'ms-2',
          kind: 'first_guard',
          title: '首次开通大航海',
          date: '2024-03-15',
          detail: '开通舰长并开启长陪记录',
        },
      ],
      aiSummary:
        '温和稳定的深夜歌回常客，偏好日系流行与舒缓互动，会默默通过点歌和 SC 支持直播节奏。',
      aiStyle: '温柔克制、重陪伴',
      aiPersonaTags: ['日系歌回常客', '猫派', '高活跃舰长'],
      aiSharedMemes: ['三花猫橘子', '深夜加班摸鱼听歌'],
      aiUpdatedAt: '2026-11-30T09:00:00Z',
      pendingFacts: [
        {
          id: 'fact-101-1',
          kind: 'likes',
          label: '喜好话题',
          value: '最近在玩塞尔达传说',
          evidence: '周末通宵在玩王国之泪，终于打过人马了',
          createdAt: '2026-12-01T21:10:00Z',
        },
      ],
      liveCount: 48,
      danmakuCount: 642,
      giftCount: 38,
      scCount: 6,
      guardCount: 9,
      interactCount: 695,
      totalPrice: 2480,
      firstActiveAt: '2024-03-01T12:00:00Z',
      lastActiveAt: '2026-12-01T22:10:00Z',
      guard: {
        guardLevel: 3,
        isActive: true,
        accompanyDays: 280,
        lastUpdateTime: '2026-12-01T22:10:00Z',
      },
      point: {
        point: 4820,
        consecutiveCheckInDays: 14,
        totalCheckInDays: 92,
        lastCheckInTime: '2026-12-01T20:00:00Z',
        orderCount: 4,
      },
      recentLives: [
        {
          liveId: 'live-20261201',
          title: '十二月第一场歌回与杂谈',
          startDate: '2026-12-01T20:00:00Z',
          danmakuCount: 34,
          giftCount: 4,
          scCount: 1,
          guardCount: 0,
          interactCount: 39,
          totalPrice: 80,
          firstTime: '2026-12-01T20:03:00Z',
          lastTime: '2026-12-01T22:10:00Z',
          lastName: '星尘旅人',
        },
        {
          liveId: 'live-20261128',
          title: '周末深夜电台',
          startDate: '2026-11-28T21:00:00Z',
          danmakuCount: 28,
          giftCount: 2,
          scCount: 0,
          guardCount: 1,
          interactCount: 31,
          totalPrice: 138,
          firstTime: '2026-11-28T21:05:00Z',
          lastTime: '2026-11-28T23:20:00Z',
          lastName: '星尘旅人',
        },
        {
          liveId: 'live-20261124',
          title: '新歌练习回',
          startDate: '2026-11-24T19:30:00Z',
          danmakuCount: 19,
          giftCount: 1,
          scCount: 0,
          guardCount: 0,
          interactCount: 20,
          totalPrice: 20,
          firstTime: '2026-11-24T19:40:00Z',
          lastTime: '2026-11-24T21:30:00Z',
          lastName: '星尘旅人',
        },
      ],
      recentDanmakus: [
        {
          time: '2026-12-01T22:08:00Z',
          type: EventDataTypes.Message,
          name: '星尘旅人',
          message: '周末通宵在玩王国之泪，终于打过人马了',
          num: 1,
          price: 0,
        },
        {
          time: '2026-12-01T21:20:00Z',
          type: EventDataTypes.SC,
          name: '星尘旅人',
          message: '今天这首《群青》副歌太稳了，辛苦啦',
          num: 1,
          price: 50,
        },
      ],
      recentOrders: [
        {
          id: 1,
          goodsName: '冬季限定舰长立牌',
          count: 1,
          point: 0,
          status: '已发货',
          remark: '写“致阿星”即可',
          createdAt: '2026-11-20T14:00:00Z',
        },
      ],
      recentSongRequests: [
        {
          id: 1,
          songName: 'Lemon',
          from: '弹幕点歌',
          status: '已唱',
          createdAt: '2026-12-01T20:45:00Z',
        },
        {
          id: 2,
          songName: '打上花火',
          from: 'SC点歌',
          status: '待学',
          price: 50,
          createdAt: '2026-11-24T20:10:00Z',
        },
      ],
      recentQAs: [
        {
          id: 1,
          question: '今年冬天有没有计划出新的翻唱翻跳？',
          answer: '计划 12 月底录一首冬日主题翻唱，敬请期待！',
          createdAt: '2026-11-18T18:00:00Z',
        },
      ],
    },
    {
      profileId: 102,
      canonicalOUId: 'ouid-demo-100202',
      uId: 100202,
      aliasOUIds: [],
      avatar: '',
      isAuthed: true,
      isStarred: false,
      relationStage: 'core',
      nickname: '白雾老师',
      pronunciation: '',
      birthdayMonth: nextMonth,
      birthdayDay: nextDay,
      birthdaySource: 'self',
      daysUntilBirthday: 5,
      anniversaries: [],
      tags: ['二创画师', '设计稿'],
      likes: '咖啡、板绘直播、BGM 歌单',
      taboos: '别在直播时公开催稿',
      note: '画过两张 Q 版直播间贴纸，审美很稳。',
      customFields: [],
      latestKnownName: '白雾',
      nameHistory: ['白雾'],
      selfProfile: {
        preferredNickname: '白雾老师',
        pronunciation: '',
        birthdayMonth: nextMonth,
        birthdayDay: nextDay,
        showBirthdayPublicly: true,
        showCardPublicly: true,
        likes: '手冲咖啡、复古插画',
        interactionPreference: '喜欢安静画图挂机听杂谈',
        bio: '偶尔会摸鱼画同人图。',
        updatedAt: '2026-11-15T10:00:00Z',
      },
      todos: [
        {
          id: 'todo-201',
          content: '回礼生日祝贺表情包合集',
          dueDate: nextDate.toISOString().slice(0, 10),
          done: false,
          createdAt: '2026-11-29T10:00:00Z',
        },
      ],
      memories: [
        {
          id: 'mem-201',
          content: '贡献了万圣节 Q 版立绘贴纸',
          context: '万圣节企划',
          createdAt: '2026-10-31T21:00:00Z',
        },
      ],
      exclusiveSongs: [],
      milestones: [],
      aiSummary: '以二创绘图和安静挂机陪伴为主的核心粉丝，常在画画时收听直播电台。',
      aiStyle: '温和风趣',
      aiPersonaTags: ['二创画师', '电台听众'],
      aiSharedMemes: ['咖啡续命'],
      aiUpdatedAt: '2026-11-22T09:00:00Z',
      pendingFacts: [],
      liveCount: 31,
      danmakuCount: 295,
      giftCount: 16,
      scCount: 2,
      guardCount: 3,
      interactCount: 316,
      totalPrice: 920,
      firstActiveAt: '2025-01-12T12:00:00Z',
      lastActiveAt: '2026-11-30T22:00:00Z',
      guard: {
        guardLevel: 3,
        isActive: true,
        accompanyDays: 120,
        lastUpdateTime: '2026-11-30T22:00:00Z',
      },
      point: {
        point: 3610,
        consecutiveCheckInDays: 7,
        totalCheckInDays: 58,
        orderCount: 2,
      },
      recentLives: [
        {
          liveId: 'live-20261128',
          title: '周末深夜电台',
          startDate: '2026-11-28T21:00:00Z',
          danmakuCount: 16,
          giftCount: 1,
          scCount: 0,
          guardCount: 0,
          interactCount: 17,
          totalPrice: 20,
          firstTime: '2026-11-28T21:10:00Z',
          lastTime: '2026-11-28T22:50:00Z',
          lastName: '白雾',
        },
      ],
      recentDanmakus: [
        {
          time: '2026-11-30T21:40:00Z',
          type: EventDataTypes.Message,
          name: '白雾',
          message: '一边赶稿一边听今晚的杂谈，好助眠',
          num: 1,
          price: 0,
        },
      ],
      recentOrders: [],
      recentSongRequests: [],
      recentQAs: [],
    },
    {
      profileId: 103,
      canonicalOUId: 'ouid-demo-100303',
      uId: 100303,
      aliasOUIds: [],
      avatar: '',
      isAuthed: false,
      isStarred: false,
      relationStage: 'familiar',
      nickname: '',
      pronunciation: '',
      birthdayMonth: null,
      birthdayDay: null,
      birthdaySource: null,
      daysUntilBirthday: null,
      anniversaries: [],
      tags: ['连续签到'],
      likes: '游戏实况、水友赛',
      taboos: '',
      note: '前阵子忙期末考试，最近较少上线。',
      customFields: [],
      latestKnownName: '林间雪',
      nameHistory: ['林间雪'],
      todos: [],
      memories: [],
      exclusiveSongs: [],
      milestones: [],
      aiSummary: '',
      aiStyle: '',
      aiPersonaTags: [],
      aiSharedMemes: [],
      pendingFacts: [
        {
          id: 'fact-103-1',
          kind: 'todo',
          label: '约定待办',
          value: '下周末一起打水友赛',
          evidence: '考完试下周末水友赛记得算我一个！',
          createdAt: '2026-11-10T20:00:00Z',
        },
      ],
      liveCount: 19,
      danmakuCount: 148,
      giftCount: 5,
      scCount: 0,
      guardCount: 0,
      interactCount: 153,
      totalPrice: 120,
      firstActiveAt: '2025-07-01T12:00:00Z',
      lastActiveAt: '2026-11-10T20:30:00Z',
      point: {
        point: 2290,
        consecutiveCheckInDays: 0,
        totalCheckInDays: 34,
        orderCount: 0,
      },
      recentLives: [],
      recentDanmakus: [
        {
          time: '2026-11-10T20:00:00Z',
          type: EventDataTypes.Message,
          name: '林间雪',
          message: '考完试下周末水友赛记得算我一个！',
          num: 1,
          price: 0,
        },
      ],
      recentOrders: [],
      recentSongRequests: [],
      recentQAs: [],
    },
  ]
}

export function buildDemoFanListResponse(
  details: FanDetailResponse[],
  settings: { enableSelfCard: boolean; selfCardPrompt: string },
): FanListResponse {
  const now = Date.now()
  const items: FanListItemResponse[] = details.map((d) => {
    const dormantDays = d.lastActiveAt
      ? Math.max(0, Math.floor((now - new Date(d.lastActiveAt).getTime()) / 86_400_000))
      : null
    return {
      profileId: d.profileId,
      canonicalOUId: d.canonicalOUId,
      uId: d.uId,
      isStarred: d.isStarred,
      relationStage: d.relationStage,
      displayName: getFanDisplayName(d),
      latestKnownName: d.latestKnownName,
      avatar: d.avatar,
      nickname: d.nickname,
      pronunciation: d.pronunciation,
      birthdayMonth: d.birthdayMonth,
      birthdayDay: d.birthdayDay,
      birthdaySource: d.birthdaySource,
      daysUntilBirthday: d.daysUntilBirthday,
      anniversaryDate: d.anniversaryDate,
      tags: d.tags,
      likes: d.likes,
      taboos: d.taboos,
      notePreview: d.note.slice(0, 80),
      aiSummary: d.aiSummary,
      aiStyle: d.aiStyle,
      memoryCount: d.memories.length,
      openTodoCount: d.todos.filter((t) => !t.done).length,
      pendingFactCount: d.pendingFacts.length,
      hasSelfProfile: Boolean(d.selfProfile),
      liveCount: d.liveCount,
      danmakuCount: d.danmakuCount,
      interactCount: d.interactCount,
      totalPrice: d.totalPrice,
      firstActiveAt: d.firstActiveAt,
      lastActiveAt: d.lastActiveAt,
      dormantDays,
      guardLevel: d.guard?.guardLevel ?? 0,
      isActiveGuard: Boolean(d.guard?.isActive),
      accompanyDays: d.guard?.accompanyDays ?? 0,
      updatedAt: new Date().toISOString(),
    }
  })

  const tagCounts = new Map<string, number>()
  for (const item of items) {
    for (const tag of item.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1)
    }
  }

  const reminders: FanReminderItem[] = []
  for (const d of details) {
    if (
      d.daysUntilBirthday !== null &&
      d.daysUntilBirthday !== undefined &&
      d.daysUntilBirthday <= 30 &&
      d.birthdayMonth &&
      d.birthdayDay
    ) {
      reminders.push({
        profileId: d.profileId ?? 0,
        canonicalOUId: d.canonicalOUId,
        uId: d.uId,
        displayName: getFanDisplayName(d),
        latestKnownName: d.latestKnownName,
        avatar: d.avatar,
        kind: 'birthday',
        title: '生日',
        daysUntil: d.daysUntilBirthday,
        month: d.birthdayMonth,
        day: d.birthdayDay,
        dateLabel: `${d.birthdayMonth}月${d.birthdayDay}日`,
        remindDaysBefore: 7,
        source: d.birthdaySource,
      })
    }
  }

  return {
    stats: {
      totalProfiles: items.length,
      starredCount: items.filter((i) => i.isStarred).length,
      upcomingBirthdays: reminders.filter((r) => r.kind === 'birthday').length,
      pendingFactsCount: items.reduce((sum, i) => sum + i.pendingFactCount, 0),
      openTodosCount: items.reduce((sum, i) => sum + i.openTodoCount, 0),
      selfSubmittedCount: items.filter((i) => i.hasSelfProfile).length,
      activeGuardsCount: items.filter((i) => i.isActiveGuard).length,
      dormantOldFansCount: items.filter((i) => (i.dormantDays ?? 0) >= 14).length,
    },
    total: items.length,
    items,
    upcomingReminders: reminders.toSorted((a, b) => a.daysUntil - b.daysUntil),
    allTags: [...tagCounts.entries()].map(([tag, count]) => ({ tag, count })),
    enableSelfCard: settings.enableSelfCard,
    selfCardPrompt: settings.selfCardPrompt,
  }
}

export function buildDemoPendingInbox(details: FanDetailResponse[]): PendingFactInboxItem[] {
  const list: PendingFactInboxItem[] = []
  for (const d of details) {
    for (const fact of d.pendingFacts) {
      list.push({
        profileId: d.profileId ?? 0,
        canonicalOUId: d.canonicalOUId,
        uId: d.uId,
        displayName: getFanDisplayName(d),
        latestKnownName: d.latestKnownName,
        avatar: d.avatar,
        fact,
      })
    }
  }
  return list
}

export function createDemoRecentLives(): ResponseLiveInfoModel[] {
  return [
    {
      liveId: 'live-20261201',
      title: '十二月第一场歌回与杂谈',
      isFinish: true,
      danmakusCount: 1240,
      startAt: Date.now() - 86_400_000,
    } as unknown as ResponseLiveInfoModel,
    {
      liveId: 'live-20261128',
      title: '周末深夜电台',
      isFinish: true,
      danmakusCount: 980,
      startAt: Date.now() - 4 * 86_400_000,
    } as unknown as ResponseLiveInfoModel,
  ]
}

export function createDemoExtractResult(liveId: string): ExtractLiveFactsResponse {
  return {
    liveId,
    scannedMessages: 420,
    newFactsCount: 1,
    items: [
      {
        canonicalOUId: 'ouid-demo-100101',
        uId: 100101,
        fanName: '星尘旅人',
        fact: {
          id: `fact-live-${Date.now()}`,
          kind: 'likes',
          label: '喜好话题',
          value: '想听冬日木吉他翻唱',
          evidence: '天气冷下来了好想听木吉他版本的冬日歌单～',
          sourceLiveId: liveId,
          createdAt: new Date().toISOString(),
        },
      },
    ],
  }
}
