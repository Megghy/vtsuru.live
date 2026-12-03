import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { unwrapOk } from '@vtsuru/api'
import { EventDataTypes } from '@vtsuru/api/generated'
import { getApiEventGet } from '@vtsuru/api/generated/event'
import { getApiLiveCurrent } from '@vtsuru/api/generated/live'
import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { biliGetJson } from '../api/biliHttp'
import { isTauriRuntime, safeInvoke, strictInvoke } from '../tauri/runtime'
import { desktopKvGet, desktopKvSet, readPreviousDesktopKv } from '../tauri/storage'
import { biliAccountStore } from './biliAccountStore'
import { danmakuClientStore } from './danmakuClientStore'
import { desktopAuthStore } from './desktopAuthStore'
import {
  eventViewer,
  goldViewer,
  mergeGiftViewer,
  type GiftViewer,
  type OnlineGoldUser,
} from './giftThanks'
import { infoStore, type OfficialStatsSnapshot } from './infoStore'
import { migrateDanmakuSettings, migrateGiftSettings } from './legacyOverlaySettings'
import { settingsStore } from './settingsStore'

async function loadCurrentGiftEvents() {
  const { live } = unwrapOk(await getApiLiveCurrent())
  if (!live || live.isFinish) return []

  const end = Math.floor(Date.now() / 1000)
  const types = [EventDataTypes.Gift, EventDataTypes.SC, EventDataTypes.Guard]
  const lists = await Promise.all(
    types.map(async (type) =>
      unwrapOk(await getApiEventGet({ type, start: live.startAt, end, limit: 100 })),
    ),
  )
  return lists
    .flat()
    .filter((ev): ev is NonNullable<typeof ev> => ev !== null)
    .sort((a, b) => b.time - a.time || b.id - a.id)
    .slice(0, 100)
}

type OverlayStyleMode = 'card' | 'text'

export interface DanmakuWindowSettings {
  x: number
  y: number
  width: number
  height: number
  opacity: number
  style: OverlayStyleMode
  theme: 'dark' | 'light' | 'transparent'
  fontFamily: string
  fontSize: number
  alwaysOnTop: boolean
  interactive: boolean
  contentProtected: boolean
  showStatusBar: boolean
  showWatchedCount: boolean
  showLikeCount: boolean
  showOnlineCount: boolean
  showIncome: boolean
  hideIncomeAmount: boolean
  showUsername: boolean
  showAvatar: boolean
  showMedal: boolean
  showGuardBadge: boolean
  autoDisappearSeconds: number
  maxDanmakuCount: number
  reverseOrder: boolean
  backgroundColor: string
  windowBackgroundColor: string
  textColor: string
  borderRadius: number
  itemSpacing: number
  enableShadow: boolean
  shadowColor: string
  enableAnimation: boolean
  animationDuration: number
  textStyleCompact: boolean
  textStyleShowType: boolean
  textStyleNameSeparator: string
  filterTypes: {
    danmaku: boolean
    gift: boolean
    sc: boolean
    guard: boolean
    enter: boolean
    like: boolean
  }
}

export interface GiftWindowSettings {
  x: number
  y: number
  width: number
  height: number
  opacity: number
  theme: 'dark' | 'light' | 'transparent'
  alwaysOnTop: boolean
  interactive: boolean
  contentProtected: boolean
  filterTypes: Array<'gift' | 'sc' | 'guard'>
  sortBy: 'time' | 'price' | 'num'
  reverseOrder: boolean
  fontFamily: string
  fontSize: number
  backgroundColor: string
  windowBackgroundColor: string
  textColor: string
  highlightColor: string
  borderRadius: number
  itemSpacing: number
  maxItemCount: number
  autoDisappearTime: number
  showAvatar: boolean
  showPrice: boolean
  showTime: boolean
  compactMode: boolean
  showGiftList: boolean
  showRanking: boolean
  showScrollbar: boolean
  minPrice: number
  mergeWindowSeconds: number
  rankDisplayCount: number
  onlineThresholdMinutes: number
  rankViewMode: 'thank' | 'rank' | 'guard' | 'online'
  dedupeThankList: boolean
}

export interface AggregatedGiftEntry {
  id: string
  uid: number
  openId?: string
  uname: string
  uface?: string
  type: 'gift' | 'sc' | 'guard'
  name: string
  count: number
  totalPrice: number
  message?: string
  timestamp: number
}

export function sumGiftIncome(gifts: AggregatedGiftEntry[]) {
  return gifts.reduce((sum, gift) => sum + gift.totalPrice, 0)
}

export interface OverlayInteractiveRect {
  x: number
  y: number
  width: number
  height: number
}

export const DANMAKU_FEED_LIMIT = 300
export const DANMAKU_OVERLAY_CHANNEL = 'channel.danmaku.window'
export const GIFT_OVERLAY_CHANNEL = 'channel.gift.window'

const DANMAKU_SETTINGS_KEY = 'Setting.DanmakuWindow'
const GIFT_SETTINGS_KEY = 'Setting.GiftWindow'

export const DEFAULT_DANMAKU_SETTINGS: DanmakuWindowSettings = {
  x: 100,
  y: 100,
  width: 380,
  height: 600,
  opacity: 0.88,
  style: 'card',
  theme: 'dark',
  fontFamily: 'Inter, Noto Sans SC, sans-serif',
  fontSize: 13,
  alwaysOnTop: true,
  interactive: true,
  contentProtected: false,
  showStatusBar: true,
  showWatchedCount: true,
  showLikeCount: true,
  showOnlineCount: true,
  showIncome: true,
  hideIncomeAmount: false,
  showUsername: true,
  showAvatar: true,
  showMedal: true,
  showGuardBadge: true,
  autoDisappearSeconds: 0,
  maxDanmakuCount: 80,
  reverseOrder: false,
  backgroundColor: '',
  windowBackgroundColor: '',
  textColor: '',
  borderRadius: 8,
  itemSpacing: 6,
  enableShadow: false,
  shadowColor: 'rgba(0,0,0,0.5)',
  enableAnimation: false,
  animationDuration: 180,
  textStyleCompact: false,
  textStyleShowType: true,
  textStyleNameSeparator: ': ',
  filterTypes: {
    danmaku: true,
    gift: true,
    sc: true,
    guard: true,
    enter: false,
    like: false,
  },
}

export const DEFAULT_GIFT_SETTINGS: GiftWindowSettings = {
  x: 520,
  y: 100,
  width: 400,
  height: 560,
  opacity: 0.9,
  theme: 'dark',
  alwaysOnTop: true,
  interactive: true,
  contentProtected: false,
  filterTypes: ['gift', 'sc', 'guard'],
  sortBy: 'time',
  reverseOrder: false,
  fontFamily: '',
  fontSize: 13,
  backgroundColor: '',
  windowBackgroundColor: '',
  textColor: '',
  highlightColor: '',
  borderRadius: 10,
  itemSpacing: 6,
  maxItemCount: 300,
  autoDisappearTime: 0,
  showAvatar: false,
  showPrice: true,
  showTime: false,
  compactMode: false,
  showGiftList: true,
  showRanking: true,
  showScrollbar: true,
  minPrice: 0,
  mergeWindowSeconds: 8,
  rankDisplayCount: 30,
  onlineThresholdMinutes: 20,
  rankViewMode: 'thank',
  dedupeThankList: true,
}

interface OverlayWindowState {
  danmakuOpen: boolean
  giftOpen: boolean
  danmakuSettings: DanmakuWindowSettings
  giftSettings: GiftWindowSettings
  danmakuFeed: DanmakuEventModel[]
  giftList: AggregatedGiftEntry[]
  giftActivity: { roomId: number; viewers: Map<string, GiftViewer> }
  giftGoldViewers: { roomId: number; viewers: GiftViewer[] }
  stats: OfficialStatsSnapshot
  init: () => Promise<void>
  openWindow: (kind: 'danmaku' | 'gift') => Promise<void>
  closeWindow: (kind: 'danmaku' | 'gift') => Promise<void>
  toggleWindow: (kind: 'danmaku' | 'gift') => Promise<void>
  toggleInteractive: (kind: 'danmaku' | 'gift') => Promise<void>
  resetPosition: (kind: 'danmaku' | 'gift') => Promise<void>
  updateDanmakuSettings: (patch: Partial<DanmakuWindowSettings>) => Promise<void>
  updateGiftSettings: (patch: Partial<GiftWindowSettings>) => Promise<void>
  clearDanmakuFeed: () => void
  clearGiftFeed: () => void
  pushTestEvent: (kind: 'danmaku' | 'gift') => void
  refreshOnlineGoldRank: () => Promise<void>
}

let danmakuBc: BroadcastChannel | null = null
let giftBc: BroadcastChannel | null = null
let unsubDanmakuClient: (() => void) | null = null
let rankSyncTimer: ReturnType<typeof setInterval> | null = null

function getOverlayRouteUrl(kind: 'danmaku' | 'gift'): string {
  const path = kind === 'danmaku' ? '/client/danmaku-window' : '/client/gift-window'
  if (typeof window !== 'undefined') {
    return new URL(path, window.location.origin).toString()
  }
  return path
}

async function applyClickThrough(label: 'danmaku-window' | 'gift-window', ignore: boolean) {
  if (!isTauriRuntime()) return
  await strictInvoke('set_overlay_click_through', { label, enabled: ignore })
}

export async function reportOverlayInteractiveRects(
  label: 'danmaku-window' | 'gift-window',
  rects: OverlayInteractiveRect[],
): Promise<void> {
  if (!isTauriRuntime()) return
  await safeInvoke('set_overlay_interactive_rects', {
    label,
    rects,
  })
}

async function createOrShowOverlayWindow(
  kind: 'danmaku' | 'gift',
  cfg: {
    x: number
    y: number
    width: number
    height: number
    alwaysOnTop: boolean
    interactive: boolean
    contentProtected: boolean
  },
): Promise<void> {
  if (!isTauriRuntime()) return
  const label = kind === 'danmaku' ? 'danmaku-window' : 'gift-window'
  const existing = await WebviewWindow.getByLabel(label).catch(() => null)
  if (existing) {
    await existing.show()
    await existing.setAlwaysOnTop(cfg.alwaysOnTop)
    await existing.setContentProtected(cfg.contentProtected).catch(() => {})
    await applyClickThrough(label, !cfg.interactive)
    return
  }

  const browserArgs = await safeInvoke<string>('get_webview_browser_args')
  const win = new WebviewWindow(label, {
    url: getOverlayRouteUrl(kind),
    title: kind === 'danmaku' ? 'VTsuru 弹幕浮窗' : 'VTsuru 礼物与感谢榜',
    x: cfg.x,
    y: cfg.y,
    width: cfg.width,
    height: cfg.height,
    transparent: true,
    decorations: false,
    shadow: false,
    skipTaskbar: true,
    alwaysOnTop: cfg.alwaysOnTop,
    ...(browserArgs ? { additionalBrowserArgs: browserArgs } : {}),
  })
  win.once('tauri://created', () => {
    void applyClickThrough(label, !cfg.interactive)
    void win.setContentProtected(cfg.contentProtected).catch(() => {})
  })
}

export const overlayWindowStore = createStore<OverlayWindowState>((set, get) => ({
  danmakuOpen: false,
  giftOpen: false,
  danmakuSettings: DEFAULT_DANMAKU_SETTINGS,
  giftSettings: DEFAULT_GIFT_SETTINGS,
  danmakuFeed: [],
  giftList: [],
  giftActivity: { roomId: 0, viewers: new Map() },
  giftGoldViewers: { roomId: 0, viewers: [] },
  stats: infoStore.getState().officialStats,

  async init() {
    const [dmCfg, gfCfg] = await Promise.all([
      desktopKvGet<Partial<DanmakuWindowSettings>>(DANMAKU_SETTINGS_KEY).then(
        async (value) =>
          value ??
          migrateDanmakuSettings(await readPreviousDesktopKv('vtsuru:setting:danmaku-window')),
      ),
      desktopKvGet<Partial<GiftWindowSettings>>(GIFT_SETTINGS_KEY).then(
        async (value) =>
          value ?? migrateGiftSettings(await readPreviousDesktopKv('vtsuru:setting:gift-window')),
      ),
    ])
    set({
      danmakuSettings: {
        ...DEFAULT_DANMAKU_SETTINGS,
        ...dmCfg,
        filterTypes: { ...DEFAULT_DANMAKU_SETTINGS.filterTypes, ...dmCfg?.filterTypes },
      },
      giftSettings: { ...DEFAULT_GIFT_SETTINGS, ...gfCfg },
    })

    if (typeof BroadcastChannel !== 'undefined') {
      if (!danmakuBc) {
        danmakuBc = new BroadcastChannel(DANMAKU_OVERLAY_CHANNEL)
        danmakuBc.onmessage = (ev: MessageEvent<{ type: string }>) => {
          if (ev.data?.type === 'toggle-interactive') {
            void get().toggleInteractive('danmaku')
          } else if (ev.data?.type === 'request-sync') {
            danmakuBc?.postMessage({
              type: 'sync-state',
              settings: get().danmakuSettings,
              feed: get().danmakuFeed,
              income: sumGiftIncome(get().giftList),
              hideIncome: settingsStore.getState().settings.hideIncomeAmount,
              stats: infoStore.getState().officialStats,
            })
          }
        }
      }
      if (!giftBc) {
        giftBc = new BroadcastChannel(GIFT_OVERLAY_CHANNEL)
        giftBc.onmessage = (
          ev: MessageEvent<{ type: string; mode?: GiftWindowSettings['rankViewMode'] }>,
        ) => {
          if (ev.data?.type === 'toggle-interactive') {
            void get().toggleInteractive('gift')
          } else if (ev.data?.type === 'rank-view-mode' && ev.data.mode) {
            void get().updateGiftSettings({ rankViewMode: ev.data.mode })
          } else if (ev.data?.type === 'request-sync') {
            giftBc?.postMessage({
              type: 'sync-state',
              settings: get().giftSettings,
              gifts: get().giftList,
            })
          }
        }
      }
    }

    if (!unsubDanmakuClient) {
      unsubDanmakuClient = danmakuClientStore.getState().onEvent((event) => {
        const existingActivity = get().giftActivity
        if (event.kind === 'liveStart' && existingActivity.roomId === event.roomId) {
          set({ giftActivity: { roomId: event.roomId, viewers: new Map() } })
        }
        const viewer = eventViewer(event)
        if (viewer) {
          const viewers = new Map(
            existingActivity.roomId === event.roomId ? existingActivity.viewers : [],
          )
          const previous = viewers.get(viewer.id)
          viewers.set(viewer.id, previous ? mergeGiftViewer(previous, viewer) : viewer)
          set({ giftActivity: { roomId: event.roomId, viewers } })
        }
        if (event.kind in DEFAULT_DANMAKU_SETTINGS.filterTypes) {
          set((s) => ({ danmakuFeed: [...s.danmakuFeed, event].slice(-DANMAKU_FEED_LIMIT) }))
          danmakuBc?.postMessage({ type: 'event', event })
        }

        if (event.kind === 'gift' || event.kind === 'sc' || event.kind === 'guard') {
          const mergeSec = get().giftSettings.mergeWindowSeconds
          const now = event.timestamp
          const giftName =
            event.kind === 'sc'
              ? `SC · ${event.msg ?? ''}`
              : event.kind === 'guard'
                ? event.giftName || '舰长'
                : event.giftName || '礼物'
          const totalPrice = Number(event.price ?? 0)
          const count = Number(event.num ?? 1)

          set((s) => {
            const list = [...s.giftList]
            const existingIdx = list.findIndex(
              (item) =>
                mergeSec > 0 &&
                item.uid === event.uid &&
                (event.uid > 0 ||
                  (event.openId ? item.openId === event.openId : item.uname === event.uname)) &&
                item.type === event.kind &&
                item.name === giftName &&
                Math.abs(now - item.timestamp) <= mergeSec * 1000,
            )
            if (existingIdx >= 0) {
              const prev = list[existingIdx]!
              list[existingIdx] = {
                ...prev,
                count: prev.count + count,
                totalPrice: Number((prev.totalPrice + totalPrice).toFixed(2)),
                timestamp: now,
              }
            } else {
              list.unshift({
                id: event.id,
                uid: event.uid,
                openId: event.openId,
                uname: event.uname,
                uface: event.uface,
                type: event.kind as 'gift' | 'sc' | 'guard',
                name: giftName,
                count,
                totalPrice,
                message: event.msg,
                timestamp: now,
              })
            }
            const trimmed = list.slice(0, 300)
            giftBc?.postMessage({ type: 'gifts', gifts: trimmed })
            danmakuBc?.postMessage({ type: 'income', income: sumGiftIncome(trimmed) })
            return { giftList: trimmed }
          })
        }
      })
    }

    if (!rankSyncTimer) {
      rankSyncTimer = setInterval(() => {
        void get().refreshOnlineGoldRank()
      }, 30_000)
    }

    settingsStore.subscribe((state, previous) => {
      const hideIncome = state.settings.hideIncomeAmount
      if (hideIncome !== previous.settings.hideIncomeAmount) {
        danmakuBc?.postMessage({ type: 'privacy', hideIncome })
      }
    })
    infoStore.subscribe((st) => {
      set({ stats: st.officialStats })
      danmakuBc?.postMessage({ type: 'stats', stats: st.officialStats })
    })
  },

  async openWindow(kind) {
    if (kind === 'danmaku') {
      await createOrShowOverlayWindow('danmaku', get().danmakuSettings)
      set({ danmakuOpen: true })
    } else {
      await createOrShowOverlayWindow('gift', get().giftSettings)
      set({ giftOpen: true })
      void get().refreshOnlineGoldRank()
    }
  },

  async closeWindow(kind) {
    if (isTauriRuntime()) {
      const label = kind === 'danmaku' ? 'danmaku-window' : 'gift-window'
      const win = await WebviewWindow.getByLabel(label).catch(() => null)
      await win?.close().catch(() => {})
    }
    if (kind === 'danmaku') set({ danmakuOpen: false })
    else set({ giftOpen: false })
  },

  async toggleWindow(kind) {
    const isOpen = kind === 'danmaku' ? get().danmakuOpen : get().giftOpen
    if (isOpen) await get().closeWindow(kind)
    else await get().openWindow(kind)
  },

  async toggleInteractive(kind) {
    if (kind === 'danmaku') {
      const next = !get().danmakuSettings.interactive
      await get().updateDanmakuSettings({ interactive: next })
    } else {
      const next = !get().giftSettings.interactive
      await get().updateGiftSettings({ interactive: next })
    }
  },

  async resetPosition(kind) {
    if (kind === 'danmaku') {
      await get().updateDanmakuSettings({ x: 100, y: 100, width: 380, height: 600 })
      if (isTauriRuntime()) {
        const win = await WebviewWindow.getByLabel('danmaku-window').catch(() => null)
        await win?.setPosition({ x: 100, y: 100 } as never).catch(() => {})
      }
    } else {
      await get().updateGiftSettings({ x: 520, y: 100, width: 400, height: 560 })
      if (isTauriRuntime()) {
        const win = await WebviewWindow.getByLabel('gift-window').catch(() => null)
        await win?.setPosition({ x: 520, y: 100 } as never).catch(() => {})
      }
    }
  },

  async updateDanmakuSettings(patch) {
    const next: DanmakuWindowSettings = {
      ...get().danmakuSettings,
      ...patch,
      filterTypes: {
        ...get().danmakuSettings.filterTypes,
        ...patch.filterTypes,
      },
    }
    set({ danmakuSettings: next })
    danmakuBc?.postMessage({ type: 'settings', settings: next })
    if (isTauriRuntime()) {
      const win = await WebviewWindow.getByLabel('danmaku-window').catch(() => null)
      if (win) {
        if (patch.alwaysOnTop !== undefined)
          await win.setAlwaysOnTop(next.alwaysOnTop).catch(() => {})
        if (patch.interactive !== undefined)
          await applyClickThrough('danmaku-window', !next.interactive)
        if (patch.contentProtected !== undefined) {
          await win.setContentProtected(next.contentProtected).catch(() => {})
        }
      }
    }
    await desktopKvSet(DANMAKU_SETTINGS_KEY, next)
  },

  async updateGiftSettings(patch) {
    const next: GiftWindowSettings = { ...get().giftSettings, ...patch }
    set({ giftSettings: next })
    giftBc?.postMessage({ type: 'settings', settings: next })
    if (isTauriRuntime()) {
      const win = await WebviewWindow.getByLabel('gift-window').catch(() => null)
      if (win) {
        if (patch.alwaysOnTop !== undefined)
          await win.setAlwaysOnTop(next.alwaysOnTop).catch(() => {})
        if (patch.interactive !== undefined)
          await applyClickThrough('gift-window', !next.interactive)
        if (patch.contentProtected !== undefined) {
          await win.setContentProtected(next.contentProtected).catch(() => {})
        }
      }
    }
    await desktopKvSet(GIFT_SETTINGS_KEY, next)
  },

  clearDanmakuFeed() {
    set({ danmakuFeed: [] })
    danmakuBc?.postMessage({ type: 'clear' })
  },

  clearGiftFeed() {
    set({ giftList: [] })
    giftBc?.postMessage({ type: 'clear' })
    danmakuBc?.postMessage({ type: 'income', income: 0 })
  },

  pushTestEvent(kind) {
    danmakuClientStore.getState().emitDemoEvent(kind === 'gift' ? 'gift' : 'danmaku')
    if (kind === 'gift') {
      danmakuClientStore.getState().emitDemoEvent('sc')
    }
  },

  async refreshOnlineGoldRank() {
    const auth = desktopAuthStore.getState()
    if (!auth.account) return
    const roomId = auth.account.biliRoomId
    if (auth.isDemoMode) {
      const sample = [
        { uid: 100002, name: '北极星', score: 198, guard_level: 3 },
        { uid: 100001, name: '青柠气泡', score: 66, guard_level: 0 },
        { uid: 100004, name: '阿橘', score: 30, guard_level: 2 },
      ]
      const now = Date.now()
      set({ giftGoldViewers: { roomId, viewers: sample.map((user) => goldViewer(user, now)) } })
      return
    }
    const cookie = biliAccountStore.getState().getMainAccount()?.cookie
    if (!cookie || !roomId || !auth.account.biliUserId) return
    try {
      const [goldRes, giftEvents] = await Promise.all([
        biliGetJson<{
          OnlineRankItem?: OnlineGoldUser[]
        }>(
          'https://api.live.bilibili.com/xlive/general-interface/v1/rank/getOnlineGoldRank',
          cookie,
          {
            ruid: auth.account.biliUserId,
            roomId,
            page: 1,
            pageSize: 50,
          },
        ).catch(() => null),
        get().giftList.length === 0 ? loadCurrentGiftEvents().catch(() => []) : [],
      ])

      const currentAccount = desktopAuthStore.getState().account
      if (currentAccount?.id !== auth.account.id || currentAccount.biliRoomId !== roomId) return
      if (goldRes?.OnlineRankItem) {
        const now = Date.now()
        set({
          giftGoldViewers: {
            roomId,
            viewers: goldRes.OnlineRankItem.map((user) => goldViewer(user, now)),
          },
        })
      }

      if (get().giftList.length === 0 && giftEvents.length > 0) {
        const seeded: AggregatedGiftEntry[] = giftEvents.map((ev) => ({
          id: `srv-${ev.id}`,
          uid: ev.uid ?? 0,
          uname: ev.uname || '观众',
          uface: ev.uface || undefined,
          type:
            ev.type === EventDataTypes.SC
              ? 'sc'
              : ev.type === EventDataTypes.Guard
                ? 'guard'
                : 'gift',
          name: ev.msg || '礼物',
          count: ev.num ?? 1,
          totalPrice: ev.price ?? 0,
          timestamp: ev.time * 1000,
        }))
        set({ giftList: seeded })
        giftBc?.postMessage({ type: 'gifts', gifts: seeded })
        danmakuBc?.postMessage({ type: 'income', income: sumGiftIncome(seeded) })
      }
    } catch {
      // ignore poll error
    }
  },
}))

export function useOverlayWindowStore<T>(selector: (state: OverlayWindowState) => T): T {
  return useStore(overlayWindowStore, selector)
}
