import { fetch as tauriFetch } from '@tauri-apps/plugin-http'
import { dayjs } from '@vtsuru/shared'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { isTauriRuntime } from '../tauri/runtime'
import { desktopKvGet, desktopKvKeys, desktopKvRemove, desktopKvSet } from '../tauri/storage'
import { desktopAuthStore } from './desktopAuthStore'

interface RoomInfoSnapshot {
  roomId: number
  uid: number
  title: string
  areaName: string
  areaId: number
  parentAreaId: number
  parentAreaName: string
  liveStatus: 0 | 1 | 2
  liveTime: string
  cover: string
  online: number
  attention: number
}

export interface OfficialStatsSnapshot {
  popularity: number
  watched: number
  watchedText: string
  likeCount: number
  onlineCount: number
}

export interface FetcherDailyStatistic {
  date: string
  count: number
  eventTypeCounts: Record<string, number>
}

interface StreamingInfoState {
  status: 'prepare' | 'streaming' | 'rotating'
  liveStartTimeMs: number | null
}

const STAT_PREFIX = 'webfetcher.statistics.'
const MAX_STAT_DAYS = 30

interface InfoStoreState {
  roomInfo: RoomInfoSnapshot | null
  streamingInfo: StreamingInfoState
  isLiveStreaming: boolean
  officialStats: OfficialStatsSnapshot
  todayStats: FetcherDailyStatistic
  dailyHistory: FetcherDailyStatistic[]
  polling: boolean
  recordEvent: (eventType: string, amount?: number) => void
  flushStats: () => Promise<void>
  loadDailyHistory: () => Promise<void>
  pollRoomInfo: () => Promise<void>
  startPolling: () => () => void
}

let statsDirty = false
let pollTimer: ReturnType<typeof setInterval> | null = null
let flushTimer: ReturnType<typeof setInterval> | null = null
let lastPollAt = 0
const liveEdgeListeners = new Set<(isLive: boolean) => void>()

export function subscribeLiveEdgeChange(listener: (isLive: boolean) => void): () => void {
  liveEdgeListeners.add(listener)
  return () => liveEdgeListeners.delete(listener)
}

function todayKeyDate(): string {
  return dayjs().format('YYYY-MM-DD')
}

async function fetchJsonSafely<T>(url: string): Promise<T | null> {
  try {
    const fetcher = isTauriRuntime() ? tauriFetch : fetch
    const resp = await fetcher(url, {
      headers: {
        Referer: 'https://live.bilibili.com/',
      },
    })
    if (!resp.ok) return null
    return (await resp.json()) as T
  } catch {
    return null
  }
}

export const infoStore = createStore<InfoStoreState>((set, get) => ({
  roomInfo: null,
  streamingInfo: {
    status: 'prepare',
    liveStartTimeMs: null,
  },
  isLiveStreaming: false,
  officialStats: {
    popularity: 0,
    watched: 0,
    watchedText: '0',
    likeCount: 0,
    onlineCount: 0,
  },
  todayStats: {
    date: todayKeyDate(),
    count: 0,
    eventTypeCounts: {},
  },
  dailyHistory: [],
  polling: false,

  recordEvent(eventType, amount = 1) {
    const date = todayKeyDate()
    const current = get().todayStats
    const base =
      current.date === date
        ? current
        : { date, count: 0, eventTypeCounts: {} as Record<string, number> }
    const nextCounts = {
      ...base.eventTypeCounts,
      [eventType]: (base.eventTypeCounts[eventType] ?? 0) + amount,
    }
    statsDirty = true
    set({
      todayStats: {
        date,
        count: base.count + amount,
        eventTypeCounts: nextCounts,
      },
    })
  },

  async flushStats() {
    if (!statsDirty) return
    statsDirty = false
    const stats = get().todayStats
    await desktopKvSet(`${STAT_PREFIX}${stats.date}`, stats)

    const keys = (await desktopKvKeys(STAT_PREFIX)).toSorted()
    if (keys.length > MAX_STAT_DAYS) {
      const toDelete = keys.slice(0, keys.length - MAX_STAT_DAYS)
      await Promise.all(toDelete.map((k) => desktopKvRemove(k)))
    }
  },

  async loadDailyHistory() {
    const keys = (await desktopKvKeys(STAT_PREFIX)).toSorted()
    const list: FetcherDailyStatistic[] = []
    for (const key of keys) {
      const val = await desktopKvGet<FetcherDailyStatistic>(key)
      if (val && typeof val.date === 'string') {
        list.push(val)
      }
    }
    const today = todayKeyDate()
    const todaySaved = list.find((item) => item.date === today)
    set({
      dailyHistory: list,
      ...(todaySaved ? { todayStats: todaySaved } : {}),
    })
  },

  async pollRoomInfo() {
    const auth = desktopAuthStore.getState()
    const account = auth.account
    if (!account) return

    if (auth.isDemoMode) {
      const wasLive = get().isLiveStreaming
      const demoRoom: RoomInfoSnapshot = get().roomInfo ?? {
        roomId: account.biliRoomId || 223344,
        uid: account.biliUserId || 10086,
        title: '【演示直播间】星汐夜间歌回 & 弹幕互动测试',
        areaName: '虚拟Singer',
        areaId: 745,
        parentAreaId: 9,
        parentAreaName: '虚拟主播',
        liveStatus: 1,
        liveTime: dayjs().subtract(1, 'hour').format('YYYY-MM-DD HH:mm:ss'),
        cover: '',
        online: 328,
        attention: 41200,
      }
      set({
        roomInfo: demoRoom,
        streamingInfo: {
          status: demoRoom.liveStatus === 1 ? 'streaming' : 'prepare',
          liveStartTimeMs: Date.now() - 3600_000,
        },
        isLiveStreaming: demoRoom.liveStatus === 1,
        officialStats: {
          popularity: 328,
          watched: 4820,
          watchedText: '4820',
          likeCount: 1940,
          onlineCount: 328,
        },
      })
      if (!wasLive && demoRoom.liveStatus === 1) {
        for (const fn of liveEdgeListeners) fn(true)
      }
      return
    }

    const roomId = account.biliRoomId
    const uid = account.biliUserId
    if (!roomId || !uid) return

    const [roomResp, statusResp] = await Promise.all([
      fetchJsonSafely<{
        code: number
        data?: {
          room_id: number
          uid: number
          title: string
          area_name: string
          area_id: number
          parent_area_id: number
          parent_area_name: string
          live_status: number
          live_time: string
          user_cover: string
          online: number
          attention: number
        }
      }>(`https://api.live.bilibili.com/room/v1/Room/get_info?room_id=${roomId}`),
      fetchJsonSafely<{
        code: number
        data?: Record<string, { live_status?: number; live_time?: number }>
      }>(`https://api.live.bilibili.com/room/v1/Room/get_status_info_by_uids?uids[]=${uid}`),
    ])

    const prevLive = get().isLiveStreaming
    let nextLive = prevLive
    let nextStatus: StreamingInfoState['status'] = get().streamingInfo.status
    let startMs = get().streamingInfo.liveStartTimeMs

    if (roomResp?.code === 0 && roomResp.data) {
      const d = roomResp.data
      const liveStatus = (d.live_status === 1 ? 1 : d.live_status === 2 ? 2 : 0) as 0 | 1 | 2
      nextStatus = liveStatus === 1 ? 'streaming' : liveStatus === 2 ? 'rotating' : 'prepare'
      nextLive = liveStatus === 1
      if (liveStatus === 1 && d.live_time && d.live_time !== '0000-00-00 00:00:00') {
        const parsed = dayjs(d.live_time).valueOf()
        if (Number.isFinite(parsed)) startMs = parsed
      } else if (liveStatus !== 1) {
        startMs = null
      }

      set((prev) => ({
        roomInfo: {
          roomId: d.room_id,
          uid: d.uid,
          title: d.title,
          areaName: d.area_name,
          areaId: d.area_id,
          parentAreaId: d.parent_area_id,
          parentAreaName: d.parent_area_name,
          liveStatus,
          liveTime: d.live_time,
          cover: d.user_cover,
          online: d.online,
          attention: d.attention,
        },
        officialStats: {
          ...prev.officialStats,
          popularity: d.online,
          onlineCount: d.online,
        },
      }))
    }

    const uidStatus = statusResp?.code === 0 ? statusResp.data?.[String(uid)] : undefined
    if (uidStatus && typeof uidStatus.live_status === 'number') {
      nextStatus =
        uidStatus.live_status === 1
          ? 'streaming'
          : uidStatus.live_status === 2
            ? 'rotating'
            : 'prepare'
      nextLive = nextLive || uidStatus.live_status === 1
      if (uidStatus.live_time && uidStatus.live_time > 0) {
        startMs = uidStatus.live_time * 1000
      }
    }

    set({
      streamingInfo: { status: nextStatus, liveStartTimeMs: startMs },
      isLiveStreaming: nextLive,
    })

    if (prevLive !== nextLive) {
      for (const fn of liveEdgeListeners) fn(nextLive)
    }
  },

  startPolling() {
    if (pollTimer) return () => {}
    void get().loadDailyHistory()
    void get().pollRoomInfo()
    lastPollAt = Date.now()
    set({ polling: true })

    flushTimer = setInterval(() => {
      void get().flushStats()
    }, 5000)

    pollTimer = setInterval(() => {
      const interval = get().isLiveStreaming ? 15_000 : 30_000
      if (Date.now() - lastPollAt >= interval) {
        lastPollAt = Date.now()
        void get().pollRoomInfo()
      }
    }, 5000)

    return () => {
      if (flushTimer) {
        clearInterval(flushTimer)
        flushTimer = null
      }
      if (pollTimer) {
        clearInterval(pollTimer)
        pollTimer = null
      }
      void get().flushStats()
      set({ polling: false })
    }
  },
}))

export function useDesktopInfo<T>(selector: (state: InfoStoreState) => T): T {
  return useStore(infoStore, selector)
}
