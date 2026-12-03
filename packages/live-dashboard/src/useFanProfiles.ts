import { unwrapOk } from '@vtsuru/api'
import type {
  FanDashboardActivityItem,
  FanProfileDashboardItem,
  FanReminderItem,
} from '@vtsuru/api/generated'
import {
  getApiFanProfileDashboardIndex,
  postApiFanProfileAiSummarize,
  postApiFanProfileImportNotes,
  postApiFanProfileMemoryAdd,
  postApiFanProfileQuickNote,
  postApiFanProfileStar,
} from '@vtsuru/api/generated/fan-profile'
import { toast } from '@vtsuru/ui'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { hasAuthToken } from './api'
import { loadUserNotes } from './db'
import { userKeyOf, type DashboardEvent } from './types'

export interface FanLiveAlert {
  id: string
  kind: 'birthday' | 'anniversary' | 'dormant' | 'renamed'
  title: string
  detail: string
  event: DashboardEvent
  createdAt: number
}

export interface FanInlineMeta {
  profile?: FanProfileDashboardItem
  isStarred: boolean
  relationStage: string
  nickname: string
  pronunciation: string
  tags: string[]
  likes: string
  taboos: string
  openTodoCount: number
  hasSelfProfile: boolean
  isBirthdayToday: boolean
  isAnniversaryToday: boolean
  anniversaryTitle: string
  renamedFrom: string
  dormantDays: number | null
  hasProfile: boolean
}

const DORMANT_THRESHOLD_DAYS = 30
const DORMANT_MIN_LIVES = 3

function isTodayMonthDay(month?: number | null, day?: number | null): boolean {
  if (!month || !day) return false
  const now = new Date()
  return now.getMonth() + 1 === month && now.getDate() === day
}

function isTodayDateStr(dateStr?: string | null, repeatYearly = true): boolean {
  if (!dateStr) return false
  const parts = dateStr.slice(0, 10).split('-').map(Number)
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return false
  const [y, m, d] = parts
  const now = new Date()
  if (now.getMonth() + 1 !== m || now.getDate() !== d) return false
  return repeatYearly ? now.getFullYear() >= (y ?? 0) : now.getFullYear() === y
}

function matchTodayAnniversary(profile?: FanProfileDashboardItem): string {
  if (!profile) return ''
  for (const item of profile.anniversaries ?? []) {
    if (isTodayDateStr(item.date, item.repeatYearly)) {
      return item.title || '纪念日'
    }
  }
  if (isTodayDateStr(profile.anniversaryDate, true)) {
    return '入坑纪念日'
  }
  return ''
}

const DEMO_FAN_PROFILES: FanProfileDashboardItem[] = [
  {
    profileId: 1,
    canonicalOUId: 'demo-ouid-102401',
    uId: 102401,
    aliasOUIds: [],
    isStarred: true,
    relationStage: '核心粉丝',
    nickname: '船长',
    pronunciation: 'chuán zhǎng',
    birthdayMonth: new Date().getMonth() + 1,
    birthdayDay: new Date().getDate(),
    birthdaySource: 'manual',
    anniversaryDate: null,
    anniversaries: [],
    tags: ['歌回常客', '总督护航'],
    likes: '喜欢《晴天》和民谣吉他翻唱',
    taboos: '',
    note: '每场必到前排，经常点周杰伦老歌',
    latestKnownName: '夜航船长',
    aiSummary: '高频活跃老粉，偏好抒情流行与吉他弹唱。',
    aiStyle: '温柔陪伴型',
    memoryCount: 3,
    openTodoCount: 1,
    exclusiveSongsCount: 2,
    pendingFactCount: 0,
    hasSelfProfile: true,
    liveCount: 42,
    totalPrice: 1280,
    lastActiveAt: new Date(Date.now() - 86_400_000).toISOString(),
    guardLevel: 2,
    isActiveGuard: true,
  },
  {
    profileId: 2,
    canonicalOUId: 'demo-ouid-102407',
    uId: 102407,
    aliasOUIds: [],
    isStarred: true,
    relationStage: '铁粉',
    nickname: '蓝鲸',
    pronunciation: '',
    birthdayMonth: null,
    birthdayDay: null,
    birthdaySource: null,
    anniversaryDate: null,
    anniversaries: [],
    tags: ['久别重逢'],
    likes: '喜欢听粤语歌',
    taboos: '',
    note: '近期工作忙偶尔上线',
    latestKnownName: '深海蓝鲸',
    aiSummary: '老总督粉丝，注重歌单氛围。',
    aiStyle: '支持打赏型',
    memoryCount: 1,
    openTodoCount: 0,
    exclusiveSongsCount: 0,
    pendingFactCount: 0,
    hasSelfProfile: false,
    liveCount: 18,
    totalPrice: 3600,
    lastActiveAt: new Date(Date.now() - 45 * 86_400_000).toISOString(),
    guardLevel: 1,
    isActiveGuard: true,
  },
]

const DEMO_REMINDERS: FanReminderItem[] = [
  {
    profileId: 1,
    canonicalOUId: 'demo-ouid-102401',
    uId: 102401,
    displayName: '夜航船长 (船长)',
    latestKnownName: '夜航船长',
    kind: 'birthday',
    title: '生日',
    month: new Date().getMonth() + 1,
    day: new Date().getDate(),
    dateLabel: `${new Date().getMonth() + 1}月${new Date().getDate()}日`,
    daysUntil: 0,
    remindDaysBefore: 0,
    years: null,
  },
]

export function useFanProfiles(isDemoMode: boolean) {
  const [profiles, setProfiles] = useState<FanProfileDashboardItem[]>(() =>
    isDemoMode ? DEMO_FAN_PROFILES : [],
  )
  const [recentActivity, setRecentActivity] = useState<FanDashboardActivityItem[]>([])
  const [upcomingReminders, setUpcomingReminders] = useState<FanReminderItem[]>(() =>
    isDemoMode ? DEMO_REMINDERS : [],
  )
  const [alerts, setAlerts] = useState<FanLiveAlert[]>([])
  const [unsyncedLocalNoteCount, setUnsyncedLocalNoteCount] = useState(0)
  const [syncingNotes, setSyncingNotes] = useState(false)
  const [loaded, setLoaded] = useState(isDemoMode)
  const triggeredKeysRef = useRef(new Set<string>())

  const { byUid, byOuid } = useMemo(() => {
    const uidMap = new Map<number, FanProfileDashboardItem>()
    const ouidMap = new Map<string, FanProfileDashboardItem>()
    for (const p of profiles) {
      if (p.canonicalOUId) ouidMap.set(p.canonicalOUId.toLowerCase(), p)
      for (const alias of p.aliasOUIds ?? []) {
        if (alias) ouidMap.set(alias.toLowerCase(), p)
      }
      if (p.uId && p.uId > 0) uidMap.set(p.uId, p)
    }
    return { byUid: uidMap, byOuid: ouidMap }
  }, [profiles])

  const { activityByUid, activityByOuid } = useMemo(() => {
    const uidMap = new Map<number, FanDashboardActivityItem>()
    const ouidMap = new Map<string, FanDashboardActivityItem>()
    for (const act of recentActivity) {
      if (act.ouId) ouidMap.set(act.ouId.toLowerCase(), act)
      if (act.uId && act.uId > 0) uidMap.set(act.uId, act)
    }
    return { activityByUid: uidMap, activityByOuid: ouidMap }
  }, [recentActivity])

  const loadProfiles = useCallback(async () => {
    if (isDemoMode || !hasAuthToken()) {
      setProfiles(DEMO_FAN_PROFILES)
      setUpcomingReminders(DEMO_REMINDERS)
      setLoaded(true)
      return
    }
    try {
      const data = unwrapOk(await getApiFanProfileDashboardIndex())
      const nextProfiles = data?.profiles ?? []
      setProfiles(nextProfiles)
      setRecentActivity(data?.recentActivity ?? [])
      setUpcomingReminders(data?.upcomingReminders ?? [])
      setLoaded(true)

      const localNotes = await loadUserNotes()
      const uidSet = new Set(nextProfiles.filter((p) => p.uId && p.note?.trim()).map((p) => p.uId!))
      const ouidSet = new Set(
        nextProfiles
          .filter((p) => p.canonicalOUId && p.note?.trim())
          .map((p) => p.canonicalOUId.toLowerCase()),
      )
      let unsynced = 0
      for (const note of localNotes) {
        if (note.userKey.startsWith('u:')) {
          if (!uidSet.has(Number(note.userKey.slice(2)))) unsynced += 1
        } else if (note.userKey.startsWith('o:')) {
          if (!ouidSet.has(note.userKey.slice(2).toLowerCase())) unsynced += 1
        }
      }
      setUnsyncedLocalNoteCount(unsynced)
    } catch {
      setLoaded(true)
    }
  }, [isDemoMode])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProfiles()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadProfiles])

  const resolveProfile = useCallback(
    (event: Pick<DashboardEvent, 'uid' | 'ouid'>): FanProfileDashboardItem | undefined => {
      if (event.ouid) {
        const hit = byOuid.get(event.ouid.toLowerCase())
        if (hit) return hit
      }
      if (event.uid > 0) {
        return byUid.get(event.uid)
      }
      return undefined
    },
    [byOuid, byUid],
  )

  const resolveActivity = useCallback(
    (event: Pick<DashboardEvent, 'uid' | 'ouid'>): FanDashboardActivityItem | undefined => {
      if (event.ouid) {
        const hit = activityByOuid.get(event.ouid.toLowerCase())
        if (hit) return hit
      }
      if (event.uid > 0) {
        return activityByUid.get(event.uid)
      }
      return undefined
    },
    [activityByOuid, activityByUid],
  )

  const getInlineMeta = useCallback(
    (
      event: Pick<DashboardEvent, 'uid' | 'ouid' | 'username'>,
      nowMs = Date.now(),
    ): FanInlineMeta => {
      const profile = resolveProfile(event)
      const activity = resolveActivity(event)

      const isBirthdayToday = isTodayMonthDay(profile?.birthdayMonth, profile?.birthdayDay)
      const anniversaryTitle = matchTodayAnniversary(profile)
      const isAnniversaryToday = Boolean(anniversaryTitle)

      const knownPrev = profile?.latestKnownName || activity?.lastName || ''
      const renamedFrom =
        knownPrev && event.username && knownPrev !== event.username && Boolean(profile)
          ? knownPrev
          : ''

      let dormantDays: number | null = null
      const lastActive = profile?.lastActiveAt || activity?.lastActiveAt
      const liveCount = Math.max(profile?.liveCount ?? 0, activity?.liveCount ?? 0)
      if (lastActive && liveCount >= DORMANT_MIN_LIVES) {
        const diffDays = Math.floor((nowMs - new Date(lastActive).getTime()) / 86_400_000)
        if (diffDays >= DORMANT_THRESHOLD_DAYS) {
          dormantDays = diffDays
        }
      }

      return {
        profile,
        isStarred: Boolean(profile?.isStarred),
        relationStage: profile?.relationStage || '',
        nickname: profile?.nickname || '',
        pronunciation: profile?.pronunciation || '',
        tags: (profile?.tags ?? []).slice(0, 2),
        likes: profile?.likes || '',
        taboos: profile?.taboos || '',
        openTodoCount: profile?.openTodoCount ?? 0,
        hasSelfProfile: Boolean(profile?.hasSelfProfile),
        isBirthdayToday,
        isAnniversaryToday,
        anniversaryTitle,
        renamedFrom,
        dormantDays,
        hasProfile: Boolean(
          profile &&
          (profile.isStarred ||
            profile.nickname ||
            profile.note ||
            profile.likes ||
            profile.taboos ||
            profile.openTodoCount > 0 ||
            profile.hasSelfProfile ||
            profile.tags.length > 0 ||
            profile.aiSummary ||
            profile.birthdayMonth ||
            (profile.anniversaries?.length ?? 0) > 0),
        ),
      }
    },
    [resolveActivity, resolveProfile],
  )

  const evaluateRealtimeTriggers = useCallback(
    (event: DashboardEvent) => {
      if (!loaded) return
      if (!event.ouid && event.uid <= 0) return

      const idKey = userKeyOf(event)
      const meta = getInlineMeta(event)
      const displayName = meta.nickname
        ? `${meta.nickname} (${event.username})`
        : event.username || `UID ${event.uid}`

      const pushAlert = (alert: Omit<FanLiveAlert, 'id' | 'createdAt'>) => {
        const createdAt = Date.now()
        setAlerts((prev) =>
          [
            {
              ...alert,
              id: `${alert.kind}-${createdAt}-${idKey}`,
              createdAt,
            },
            ...prev,
          ].slice(0, 4),
        )
      }

      if (meta.isBirthdayToday && !triggeredKeysRef.current.has(`bday:${idKey}`)) {
        triggeredKeysRef.current.add(`bday:${idKey}`)
        pushAlert({
          kind: 'birthday',
          title: `${displayName} 今天过生日`,
          detail: meta.profile?.taboos
            ? `注意：${meta.profile.taboos}`
            : '可以顺口送上一句生日祝福',
          event,
        })
      } else if (meta.isAnniversaryToday && !triggeredKeysRef.current.has(`ann:${idKey}`)) {
        triggeredKeysRef.current.add(`ann:${idKey}`)
        pushAlert({
          kind: 'anniversary',
          title: `${displayName} 今天是「${meta.anniversaryTitle || '入坑纪念日'}」`,
          detail: meta.profile?.note ? meta.profile.note.slice(0, 40) : '老粉纪念日到了',
          event,
        })
      }

      if (meta.dormantDays !== null && !triggeredKeysRef.current.has(`dormant:${idKey}`)) {
        triggeredKeysRef.current.add(`dormant:${idKey}`)
        pushAlert({
          kind: 'dormant',
          title: `久别重逢：${displayName}`,
          detail: `距上次出现已过 ${meta.dormantDays} 天`,
          event,
        })
      }

      if (meta.renamedFrom && !triggeredKeysRef.current.has(`rename:${idKey}`)) {
        triggeredKeysRef.current.add(`rename:${idKey}`)
        pushAlert({
          kind: 'renamed',
          title: `${displayName} 改名了`,
          detail: `此前昵称：${meta.renamedFrom}`,
          event,
        })
      }
    },
    [getInlineMeta, loaded],
  )

  const dismissAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const upsertProfileLocal = useCallback((item: FanProfileDashboardItem) => {
    setProfiles((prev) => {
      const idx = prev.findIndex((p) => p.profileId === item.profileId)
      if (idx >= 0) {
        return prev.map((p, i) => (i === idx ? item : p))
      }
      return [item, ...prev]
    })
  }, [])

  const quickSave = useCallback(
    async (
      event: Pick<DashboardEvent, 'uid' | 'ouid' | 'username'>,
      patch: {
        nickname?: string
        note?: string
        tags?: string[]
        quickEntry?: string
        asTodo?: boolean
      },
    ): Promise<FanProfileDashboardItem | null> => {
      if (isDemoMode || !hasAuthToken()) {
        const existing = resolveProfile(event)
        const updated: FanProfileDashboardItem = existing
          ? {
              ...existing,
              nickname: patch.nickname ?? existing.nickname,
              note: patch.note ?? existing.note,
              tags: patch.tags ?? existing.tags,
              openTodoCount: patch.asTodo ? existing.openTodoCount + 1 : existing.openTodoCount,
            }
          : {
              profileId: Date.now(),
              canonicalOUId: event.ouid || `u:${event.uid}`,
              uId: event.uid > 0 ? event.uid : null,
              aliasOUIds: [],
              isStarred: false,
              relationStage: '',
              nickname: patch.nickname ?? '',
              pronunciation: '',
              anniversaries: [],
              tags: patch.tags ?? [],
              likes: '',
              taboos: '',
              note: patch.note ?? '',
              latestKnownName: event.username,
              aiSummary: '',
              aiStyle: '',
              memoryCount: patch.quickEntry ? 1 : 0,
              openTodoCount: patch.asTodo ? 1 : 0,
              exclusiveSongsCount: 0,
              pendingFactCount: 0,
              hasSelfProfile: false,
              liveCount: 1,
              totalPrice: 0,
              guardLevel: 0,
              isActiveGuard: false,
            }
        upsertProfileLocal(updated)
        return updated
      }

      try {
        const saved = unwrapOk(
          await postApiFanProfileQuickNote({
            ouId: event.ouid || undefined,
            uId: event.uid > 0 ? event.uid : undefined,
            latestKnownName: event.username || undefined,
            ...patch,
            asTodo: patch.asTodo ?? false,
          }),
        )
        if (saved) upsertProfileLocal(saved)
        return saved
      } catch (err) {
        toast.error(err instanceof Error ? err.message : '保存粉丝档案失败')
        return null
      }
    },
    [isDemoMode, resolveProfile, upsertProfileLocal],
  )

  const toggleStar = useCallback(
    async (event: Pick<DashboardEvent, 'uid' | 'ouid' | 'username'>): Promise<boolean> => {
      const existing = resolveProfile(event)
      const nextStar = !existing?.isStarred
      if (isDemoMode || !hasAuthToken()) {
        if (existing) {
          upsertProfileLocal({ ...existing, isStarred: nextStar })
        } else {
          await quickSave(event, {})
        }
        toast.success(nextStar ? '已设为重点粉丝' : '已取消重点粉丝')
        return true
      }

      try {
        unwrapOk(
          await postApiFanProfileStar({
            ouId: event.ouid || undefined,
            uId: event.uid > 0 ? event.uid : undefined,
            latestKnownName: event.username || undefined,
            isStarred: nextStar,
          }),
        )
        if (existing) {
          upsertProfileLocal({ ...existing, isStarred: nextStar })
        } else {
          await loadProfiles()
        }
        toast.success(nextStar ? '已设为重点粉丝' : '已取消重点粉丝')
        return true
      } catch (err) {
        toast.error(err instanceof Error ? err.message : '切换重点粉丝失败')
        return false
      }
    },
    [isDemoMode, loadProfiles, quickSave, resolveProfile, upsertProfileLocal],
  )

  const rememberEvent = useCallback(
    async (event: DashboardEvent): Promise<boolean> => {
      const content =
        event.type === 'gift'
          ? `赠送 ${event.giftName || event.message || '礼物'} ×${event.giftCount ?? 1}${event.price ? ` (¥${event.price})` : ''}`
          : event.type === 'guard'
            ? `${event.message || '开通大航海'}${event.price ? ` (¥${event.price})` : ''}`
            : event.message?.trim() || ''
      if (!content) {
        toast.warning('该条事件没有可收藏的文字内容')
        return false
      }

      if (isDemoMode || !hasAuthToken()) {
        toast.success('演示模式：已记录到粉丝记忆片段')
        return true
      }

      try {
        unwrapOk(
          await postApiFanProfileMemoryAdd({
            ouId: event.ouid || undefined,
            uId: event.uid > 0 ? event.uid : undefined,
            latestKnownName: event.username || undefined,
            content,
            context: `中控台收藏 · ${event.username}`,
            price: event.price && event.price > 0 ? event.price : undefined,
          }),
        )
        toast.success('已收藏为粉丝记忆片段')
        return true
      } catch (err) {
        toast.error(err instanceof Error ? err.message : '收藏记忆失败')
        return false
      }
    },
    [isDemoMode],
  )

  const summarize = useCallback(
    async (event: Pick<DashboardEvent, 'uid' | 'ouid' | 'username'>): Promise<string | null> => {
      if (isDemoMode || !hasAuthToken()) {
        const existing = resolveProfile(event)
        const summary = `常在晚间时段互动，关注歌回与杂谈内容（演示 AI 画像）。`
        if (existing) {
          upsertProfileLocal({ ...existing, aiSummary: summary, aiStyle: '活跃互动型' })
        }
        toast.success('AI 粉丝画像已更新')
        return summary
      }

      try {
        const detail = unwrapOk(
          await postApiFanProfileAiSummarize({
            ouId: event.ouid || undefined,
            uId: event.uid > 0 ? event.uid : undefined,
            latestKnownName: event.username || undefined,
          }),
        )
        if (detail?.profileId) {
          upsertProfileLocal({
            profileId: detail.profileId,
            canonicalOUId: detail.canonicalOUId,
            uId: detail.uId,
            aliasOUIds: detail.aliasOUIds,
            isStarred: detail.isStarred,
            relationStage: detail.relationStage || '',
            nickname: detail.nickname,
            pronunciation: detail.pronunciation,
            birthdayMonth: detail.birthdayMonth,
            birthdayDay: detail.birthdayDay,
            birthdaySource: detail.birthdaySource,
            anniversaryDate: detail.anniversaryDate,
            anniversaries: detail.anniversaries ?? [],
            tags: detail.tags,
            likes: detail.likes || '',
            taboos: detail.taboos,
            note: detail.note,
            latestKnownName: detail.latestKnownName,
            aiSummary: detail.aiSummary,
            aiStyle: detail.aiStyle,
            memoryCount: detail.memories?.length ?? 0,
            openTodoCount: (detail.todos ?? []).filter((t) => !t.done).length,
            exclusiveSongsCount: (detail.exclusiveSongs ?? []).length,
            pendingFactCount: detail.pendingFacts?.length ?? 0,
            hasSelfProfile: Boolean(detail.selfProfile),
            liveCount: detail.liveCount,
            totalPrice: detail.totalPrice,
            lastActiveAt: detail.lastActiveAt,
            guardLevel: detail.guard?.guardLevel ?? 0,
            isActiveGuard: detail.guard?.isActive ?? false,
          })
          toast.success('AI 粉丝画像已更新')
          return detail.aiSummary
        }
        return null
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'AI 画像生成失败')
        return null
      }
    },
    [isDemoMode, resolveProfile, upsertProfileLocal],
  )

  const syncLocalNotesToCloud = useCallback(async () => {
    if (syncingNotes || isDemoMode || !hasAuthToken()) return
    setSyncingNotes(true)
    try {
      const localNotes = await loadUserNotes()
      const entries = localNotes
        .filter((n) => n.note.trim())
        .map((n) => ({
          userKey: n.userKey,
          uName: n.uname,
          note: n.note.trim(),
        }))
      if (entries.length === 0) {
        setUnsyncedLocalNoteCount(0)
        return
      }
      const res = unwrapOk(
        await postApiFanProfileImportNotes({
          entries,
        }),
      )
      toast.success(`已同步本地备注到云端：新增 ${res.imported}，更新 ${res.updated}`)
      setUnsyncedLocalNoteCount(0)
      await loadProfiles()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '同步备注失败')
    } finally {
      setSyncingNotes(false)
    }
  }, [isDemoMode, loadProfiles, syncingNotes])

  const todayReminders = useMemo(
    () => upcomingReminders.filter((r) => r.daysUntil === 0),
    [upcomingReminders],
  )

  return {
    loaded,
    alerts,
    todayReminders,
    unsyncedLocalNoteCount,
    syncingNotes,
    resolveProfile,
    getInlineMeta,
    evaluateRealtimeTriggers,
    dismissAlert,
    quickSave,
    toggleStar,
    rememberEvent,
    summarize,
    syncLocalNotesToCloud,
  }
}
