import { toast } from '@vtsuru/ui'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import {
  confirmBiliCookieRefresh,
  refreshBiliCookieToken,
  verifyBiliCookieAccount,
} from '../api/biliAuthApi'
import {
  biliPostFormJson,
  encWbi,
  extractCookieValue,
  fetchCookieFromCookieCloud,
  normalizeBiliCookie,
  type CookieCloudConfig,
} from '../api/biliHttp'
import { banLiveRoomUser } from '../api/biliLiveApi'
import { dispatchDesktopNotification } from '../tauri/notifications'
import { isTauriRuntime } from '../tauri/runtime'
import { desktopKvSet, flushDesktopKv, readPreviousDesktopKv } from '../tauri/storage'
import { desktopAuthStore } from './desktopAuthStore'
import { settingsStore } from './settingsStore'

export interface BiliAccountItem {
  id: string
  mid: number
  name: string
  face: string
  cookie: string
  refreshToken?: string
  isValid: boolean
  alias?: string
  lastCheckedAt?: number
  addedAt: number
}

export interface AccountRoutingConfig {
  mainAccountId: string | null
  danmakuAccountId: string | 'main'
  fallbackToMain: boolean
}

interface QueuedMessageTask {
  id: string
  kind: 'danmaku' | 'pm'
  targetId: number
  message: string
  createdAt: number
}

interface BatchPmRecipient {
  id: string
  uid: number
  uname: string
  extra?: string
  status: 'pending' | 'sent' | 'failed'
  error?: string
  sentAt?: number
}

const POOL_KEY = 'user.bilibili.accounts_pool'
const ROUTING_KEY = 'user.bilibili.account_routing'
const CLOUD_KEY = 'user.bilibili.multi_cookie_cloud'
const LEGACY_COOKIE_KEY = 'vtsuru:user:bilibili:cookie'

interface BiliAccountState {
  accounts: BiliAccountItem[]
  routing: AccountRoutingConfig
  cookieCloud: CookieCloudConfig | null
  loaded: boolean
  checkingAll: boolean
  refreshingAccountIds: ReadonlySet<string>
  danmakuQueue: QueuedMessageTask[]
  pmQueue: QueuedMessageTask[]
  isDanmakuProcessing: boolean
  isPmProcessing: boolean
  batchPmRecipients: BatchPmRecipient[]
  batchPmTemplate: string
  batchPmIntervalMs: number
  batchPmRunning: boolean
  batchPmPaused: boolean
  init: () => Promise<void>
  getMainAccount: () => BiliAccountItem | null
  getDanmakuAccount: () => BiliAccountItem | null
  addOrUpdateAccount: (
    rawCookie: string,
    refreshToken?: string,
    alias?: string,
  ) => Promise<BiliAccountItem>
  removeAccount: (id: string) => Promise<void>
  updateAlias: (id: string, alias: string) => Promise<void>
  setMainAccount: (id: string) => Promise<void>
  setDanmakuAccount: (id: string | 'main') => Promise<void>
  setFallbackToMain: (fallback: boolean) => Promise<void>
  checkAccount: (id: string) => Promise<boolean | null>
  checkAllAccounts: () => Promise<void>
  refreshAccountCookie: (
    id: string,
    force?: boolean,
  ) => Promise<'unchanged' | 'refreshed' | 'unconfirmed'>
  syncFromCookieCloud: (override?: CookieCloudConfig) => Promise<number>
  saveCookieCloud: (config: CookieCloudConfig | null) => Promise<void>
  sendLiveDanmaku: (roomId: number, message: string, color?: number, mode?: number) => Promise<void>
  sendPrivateMessage: (receiverUid: number, message: string) => Promise<void>
  banLiveUser: (roomId: number, uid: number, hour?: number) => Promise<void>
  clearDanmakuQueue: () => void
  clearPmQueue: () => void
  addBatchPmRecipients: (items: Array<{ uid: number; uname: string; extra?: string }>) => void
  removeBatchPmRecipient: (id: string) => void
  clearBatchPmRecipients: () => void
  setBatchPmConfig: (template: string, intervalMs: number) => void
  startBatchPm: () => Promise<void>
  pauseBatchPm: () => void
  stopBatchPm: () => void
  retryFailedBatchPm: () => void
}

let checkPollTimer: ReturnType<typeof setInterval> | null = null
let danmakuLoopActive = false
let pmLoopActive = false
const pmCompletions = new Map<string, { resolve: () => void; reject: (reason: unknown) => void }>()
let batchPmAbort = false

const invalidListeners = new Set<(account: BiliAccountItem) => void>()

export function subscribeCookieInvalid(listener: (account: BiliAccountItem) => void): () => void {
  invalidListeners.add(listener)
  return () => invalidListeners.delete(listener)
}

async function persistPool(accounts: BiliAccountItem[]): Promise<void> {
  await desktopKvSet(POOL_KEY, accounts)
}

async function persistRouting(routing: AccountRoutingConfig): Promise<void> {
  await desktopKvSet(ROUTING_KEY, routing)
}

async function sendQueuedPrivateMessage(task: QueuedMessageTask) {
  if (desktopAuthStore.getState().isDemoMode) {
    toast.info(`[演示私信 -> UID ${task.targetId}] ${task.message}`)
    return
  }
  const main = biliAccountStore.getState().getMainAccount()
  if (!main?.isValid) throw new Error('主号 Cookie 未登录或已失效')
  const query = await encWbi({}, main.cookie)
  await biliPostFormJson(
    'https://api.vc.bilibili.com/web_im/v1/web_im/send_msg',
    main.cookie,
    {
      'msg[sender_uid]': main.mid,
      'msg[receiver_id]': task.targetId,
      'msg[receiver_type]': 1,
      'msg[msg_type]': 1,
      'msg[msg_status]': 0,
      'msg[content]': JSON.stringify({ content: task.message }),
      'msg[timestamp]': Math.floor(Date.now() / 1000),
      'msg[dev_id]': 'VTSURU-DESKTOP-CLIENT',
    },
    query,
  )
}

async function drainPrivateMessages() {
  pmLoopActive = true
  biliAccountStore.setState({ isPmProcessing: true })
  try {
    while (true) {
      const [task, ...rest] = biliAccountStore.getState().pmQueue
      if (!task) return
      biliAccountStore.setState({ pmQueue: rest })
      const completion = pmCompletions.get(task.id)!
      try {
        await sendQueuedPrivateMessage(task)
        completion.resolve()
      } catch (error) {
        completion.reject(error)
      } finally {
        pmCompletions.delete(task.id)
      }
      if (biliAccountStore.getState().pmQueue.length > 0) {
        const interval = Math.max(1500, settingsStore.getState().settings.pmInterval || 2500)
        await new Promise((resolve) => setTimeout(resolve, interval))
      }
    }
  } finally {
    pmLoopActive = false
    biliAccountStore.setState({ isPmProcessing: false })
  }
}

export const biliAccountStore = createStore<BiliAccountState>((set, get) => ({
  accounts: [],
  routing: {
    mainAccountId: null,
    danmakuAccountId: 'main',
    fallbackToMain: true,
  },
  cookieCloud: null,
  loaded: false,
  checkingAll: false,
  refreshingAccountIds: new Set(),
  danmakuQueue: [],
  pmQueue: [],
  isDanmakuProcessing: false,
  isPmProcessing: false,
  batchPmRecipients: [],
  batchPmTemplate: '感谢 {uname} 的陪伴与支持！有任何建议欢迎随时私信反馈~',
  batchPmIntervalMs: 4000,
  batchPmRunning: false,
  batchPmPaused: false,

  async init() {
    if (get().loaded) return
    const [pool, routing, cloud, legacyCookie] = await Promise.all([
      readPreviousDesktopKv<BiliAccountItem[]>(POOL_KEY),
      readPreviousDesktopKv<AccountRoutingConfig>(ROUTING_KEY),
      readPreviousDesktopKv<CookieCloudConfig>(CLOUD_KEY),
      readPreviousDesktopKv<{ cookie: string; refreshToken?: string } | string>(LEGACY_COOKIE_KEY),
    ])

    let nextAccounts = Array.isArray(pool) ? pool : []
    const cookie = typeof legacyCookie === 'string' ? legacyCookie : legacyCookie?.cookie
    if (pool === null && cookie?.trim() && !desktopAuthStore.getState().isDemoMode) {
      const uidStr = extractCookieValue(cookie, 'DedeUserID')
      nextAccounts = [
        {
          id: `acc-${uidStr || Date.now()}`,
          mid: Number(uidStr) || 0,
          name: uidStr ? `UID ${uidStr}` : '已迁移主账号',
          face: '',
          cookie: normalizeBiliCookie(cookie),
          refreshToken: typeof legacyCookie === 'object' ? legacyCookie?.refreshToken : undefined,
          isValid: true,
          addedAt: Date.now(),
        },
      ]
      await persistPool(nextAccounts)
    }

    if (nextAccounts.length === 0 && desktopAuthStore.getState().isDemoMode) {
      nextAccounts = [
        {
          id: 'demo-main',
          mid: 10086,
          name: '星汐Demo (主号)',
          face: 'https://i0.hdslb.com/bfs/face/member/noface.jpg',
          cookie: 'SESSDATA=demo_sess; bili_jct=demo_csrf; DedeUserID=10086',
          isValid: true,
          alias: '主播主号',
          lastCheckedAt: Date.now(),
          addedAt: Date.now(),
        },
      ]
    }

    const nextRouting: AccountRoutingConfig = routing ?? {
      mainAccountId: nextAccounts[0]?.id ?? null,
      danmakuAccountId: 'main',
      fallbackToMain: true,
    }
    if (!nextRouting.mainAccountId && nextAccounts[0]) {
      nextRouting.mainAccountId = nextAccounts[0].id
    }

    set({
      accounts: nextAccounts,
      routing: nextRouting,
      cookieCloud: cloud,
      loaded: true,
    })

    if (!checkPollTimer) {
      checkPollTimer = setInterval(() => {
        if (!desktopAuthStore.getState().isDemoMode) {
          void get().checkAllAccounts()
        }
      }, 60_000)
    }
  },

  getMainAccount() {
    const { accounts, routing } = get()
    return accounts.find((a) => a.id === routing.mainAccountId) ?? accounts[0] ?? null
  },

  getDanmakuAccount() {
    const { accounts, routing } = get()
    const main = get().getMainAccount()
    if (routing.danmakuAccountId === 'main') return main
    const sub = accounts.find((a) => a.id === routing.danmakuAccountId)
    if (sub && sub.isValid) return sub
    return routing.fallbackToMain ? main : (sub ?? null)
  },

  async addOrUpdateAccount(rawCookie, refreshToken, alias) {
    const cookie = normalizeBiliCookie(rawCookie)
    const verified = await verifyBiliCookieAccount(cookie)
    if (verified.valid === false) {
      throw new Error(verified.message || 'Cookie 校验无效')
    }
    const mid =
      verified.valid === true
        ? verified.profile.mid
        : Number(extractCookieValue(cookie, 'DedeUserID')) || Date.now()
    const name = verified.valid === true ? verified.profile.name : `UID ${mid}`
    const face = verified.valid === true ? verified.profile.face : ''
    const existing = get().accounts.find((a) => a.mid === mid)
    const nextItem: BiliAccountItem = {
      id: existing?.id ?? `bili-${mid}`,
      mid,
      name,
      face,
      cookie,
      refreshToken:
        refreshToken ?? (cookie === existing?.cookie ? existing.refreshToken : undefined),
      isValid: true,
      alias: alias ?? existing?.alias,
      lastCheckedAt: Date.now(),
      addedAt: existing?.addedAt ?? Date.now(),
    }

    const nextAccounts = existing
      ? get().accounts.map((a) => (a.id === existing.id ? nextItem : a))
      : [...get().accounts, nextItem]

    const nextRouting = { ...get().routing }
    if (!nextRouting.mainAccountId) {
      nextRouting.mainAccountId = nextItem.id
    }
    set({ accounts: nextAccounts, routing: nextRouting })
    await Promise.all([persistPool(nextAccounts), persistRouting(nextRouting)])
    return nextItem
  },

  async removeAccount(id) {
    const nextAccounts = get().accounts.filter((a) => a.id !== id)
    const routing = { ...get().routing }
    if (routing.mainAccountId === id) {
      routing.mainAccountId = nextAccounts[0]?.id ?? null
    }
    if (routing.danmakuAccountId === id) {
      routing.danmakuAccountId = 'main'
    }
    set({ accounts: nextAccounts, routing })
    await Promise.all([persistPool(nextAccounts), persistRouting(routing)])
  },

  async updateAlias(id, alias) {
    const next = get().accounts.map((a) => (a.id === id ? { ...a, alias } : a))
    set({ accounts: next })
    await persistPool(next)
  },

  async setMainAccount(id) {
    const nextRouting = { ...get().routing, mainAccountId: id }
    set({ routing: nextRouting })
    await persistRouting(nextRouting)
  },

  async setDanmakuAccount(id) {
    const nextRouting = { ...get().routing, danmakuAccountId: id }
    set({ routing: nextRouting })
    await persistRouting(nextRouting)
  },

  async setFallbackToMain(fallback) {
    const nextRouting = { ...get().routing, fallbackToMain: fallback }
    set({ routing: nextRouting })
    await persistRouting(nextRouting)
  },

  async checkAccount(id) {
    const target = get().accounts.find((a) => a.id === id)
    if (!target) return null
    if (desktopAuthStore.getState().isDemoMode) return true

    const result = await verifyBiliCookieAccount(target.cookie)
    const current = get().accounts.find((account) => account.id === id)
    if (result.valid === null || current?.cookie !== target.cookie) return null

    const wasValid = current.isValid
    const updated: BiliAccountItem =
      result.valid === true
        ? {
            ...current,
            isValid: true,
            name: result.profile.name,
            face: result.profile.face,
            lastCheckedAt: Date.now(),
          }
        : {
            ...current,
            isValid: false,
            lastCheckedAt: Date.now(),
          }

    const nextAccounts = get().accounts.map((a) => (a.id === id ? updated : a))
    set({ accounts: nextAccounts })
    await persistPool(nextAccounts)

    if (wasValid && !updated.isValid) {
      for (const fn of invalidListeners) fn(updated)
      const notifyCfg = settingsStore.getState().settings.notification
      if (notifyCfg.enableNotification && notifyCfg.cookieInvalid) {
        void dispatchDesktopNotification({
          title: 'B站凭据已失效',
          body: `账号「${updated.alias || updated.name}」Cookie 已过期，请尽快重新扫码或同步 CookieCloud。`,
          level: 'warning',
          playSound: notifyCfg.enableSound,
          soundPreset: 'alert',
          soundVolume: notifyCfg.soundVolume,
        })
      }
    }

    return updated.isValid
  },

  async checkAllAccounts() {
    if (get().checkingAll || get().accounts.length === 0) return
    set({ checkingAll: true })
    try {
      for (const acc of get().accounts) {
        if (acc.refreshToken && isTauriRuntime() && !desktopAuthStore.getState().isDemoMode) {
          await get()
            .refreshAccountCookie(acc.id)
            .catch(() => {
              console.warn('B 站账号自动续期失败，将继续检查当前 Cookie 状态')
            })
        }
        await get().checkAccount(acc.id)
      }
    } finally {
      set({ checkingAll: false })
    }
  },

  async refreshAccountCookie(id, force = false) {
    const target = get().accounts.find((account) => account.id === id)
    if (!target?.refreshToken || get().refreshingAccountIds.has(id)) return 'unchanged'
    if (!isTauriRuntime()) throw new Error('Cookie 续期仅在桌面客户端中可用')

    set({ refreshingAccountIds: new Set([...get().refreshingAccountIds, id]) })
    try {
      const refreshed = await refreshBiliCookieToken(target.cookie, target.refreshToken, force)
      if (!refreshed) return 'unchanged'
      const current = get().accounts.find((account) => account.id === id)
      if (current?.cookie !== target.cookie || current.refreshToken !== target.refreshToken) {
        throw new Error('账号凭据已变更，本次续期结果未应用')
      }
      const refreshedMid = Number(extractCookieValue(refreshed.cookie, 'DedeUserID'))
      if (refreshedMid && current.mid && refreshedMid !== current.mid) {
        throw new Error('续期返回的账号与当前账号不一致')
      }

      const updated = { ...current, ...refreshed, isValid: true, lastCheckedAt: Date.now() }
      const accounts = get().accounts.map((account) => (account.id === id ? updated : account))
      set({ accounts })
      await persistPool(accounts)
      await flushDesktopKv()
      try {
        await confirmBiliCookieRefresh(refreshed.cookie, target.refreshToken)
        return 'refreshed'
      } catch {
        return 'unconfirmed'
      }
    } finally {
      const active = new Set(get().refreshingAccountIds)
      active.delete(id)
      set({ refreshingAccountIds: active })
    }
  },

  async syncFromCookieCloud(override) {
    const config = override ?? get().cookieCloud
    if (!config?.uuid || !config.password) {
      throw new Error('请先配置 CookieCloud UUID 与密码')
    }
    const cookie = await fetchCookieFromCookieCloud(config, ['bilibili.com'])
    await get().addOrUpdateAccount(cookie)
    const nextCloud = { ...config, enabled: true, lastSyncAt: Date.now() }
    set({ cookieCloud: nextCloud })
    await desktopKvSet(CLOUD_KEY, nextCloud)
    return 1
  },

  async saveCookieCloud(config) {
    set({ cookieCloud: config })
    await desktopKvSet(CLOUD_KEY, config)
  },

  async sendLiveDanmaku(roomId, message, color = 16777215, mode = 1) {
    const text = message.trim()
    if (!text) return
    const task: QueuedMessageTask = {
      id: `dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'danmaku',
      targetId: roomId,
      message: text.slice(0, 40),
      createdAt: Date.now(),
    }
    set((s) => ({ danmakuQueue: [...s.danmakuQueue, task] }))

    if (danmakuLoopActive) return
    danmakuLoopActive = true
    set({ isDanmakuProcessing: true })

    try {
      while (get().danmakuQueue.length > 0) {
        const nextTask = get().danmakuQueue[0]
        set((s) => ({ danmakuQueue: s.danmakuQueue.slice(1) }))
        if (!nextTask) break

        if (desktopAuthStore.getState().isDemoMode) {
          toast.success(`[演示弹幕 -> 房间 ${nextTask.targetId}] ${nextTask.message}`)
        } else {
          const sender = get().getDanmakuAccount()
          if (!sender?.isValid) {
            throw new Error('没有可用的有效 B 站弹幕发送账号')
          }
          await biliPostFormJson('https://api.live.bilibili.com/msg/send', sender.cookie, {
            bubble: 0,
            msg: nextTask.message,
            color,
            mode,
            fontsize: 25,
            rnd: Math.floor(Date.now() / 1000),
            roomid: nextTask.targetId,
          })
        }

        const interval = Math.max(800, settingsStore.getState().settings.danmakuInterval || 1500)
        if (get().danmakuQueue.length > 0) {
          await new Promise((r) => setTimeout(r, interval))
        }
      }
    } finally {
      danmakuLoopActive = false
      set({ isDanmakuProcessing: false })
    }
  },

  async sendPrivateMessage(receiverUid, message) {
    const text = message.trim()
    if (!text) return
    const task: QueuedMessageTask = {
      id: `pm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'pm',
      targetId: receiverUid,
      message: text,
      createdAt: Date.now(),
    }
    const completion = Promise.withResolvers<void>()
    pmCompletions.set(task.id, completion)
    set((s) => ({ pmQueue: [...s.pmQueue, task] }))
    if (!pmLoopActive) void drainPrivateMessages()
    return completion.promise
  },

  async banLiveUser(roomId, uid, hour = 1) {
    if (desktopAuthStore.getState().isDemoMode) {
      toast.warning(`[演示房管] 已禁言 UID ${uid} (${hour}h)`)
      return
    }
    const main = get().getMainAccount()
    if (!main?.isValid) throw new Error('禁言必须使用有效主号 Cookie')
    await banLiveRoomUser(main.cookie, roomId, uid, hour)
  },

  clearDanmakuQueue() {
    set({ danmakuQueue: [] })
  },

  clearPmQueue() {
    const queued = get().pmQueue
    set({ pmQueue: [] })
    for (const task of queued) {
      pmCompletions.get(task.id)?.reject(new Error('私信已从队列取消'))
      pmCompletions.delete(task.id)
    }
  },

  addBatchPmRecipients(items) {
    const existingUids = new Set(get().batchPmRecipients.map((r) => r.uid))
    const appended: BatchPmRecipient[] = items
      .filter((item) => item.uid > 0 && !existingUids.has(item.uid))
      .map((item) => ({
        id: `bpm-${item.uid}`,
        uid: item.uid,
        uname: item.uname,
        extra: item.extra,
        status: 'pending',
      }))
    set((s) => ({ batchPmRecipients: [...s.batchPmRecipients, ...appended] }))
  },

  removeBatchPmRecipient(id) {
    set((s) => ({ batchPmRecipients: s.batchPmRecipients.filter((r) => r.id !== id) }))
  },

  clearBatchPmRecipients() {
    set({ batchPmRecipients: [] })
  },

  setBatchPmConfig(template, intervalMs) {
    set({ batchPmTemplate: template, batchPmIntervalMs: Math.max(3000, intervalMs) })
  },

  async startBatchPm() {
    if (get().batchPmRunning) return
    batchPmAbort = false
    set({ batchPmRunning: true, batchPmPaused: false })

    try {
      while (!batchPmAbort) {
        if (get().batchPmPaused) {
          await new Promise((r) => setTimeout(r, 300))
          continue
        }
        const pending = get().batchPmRecipients.find((r) => r.status === 'pending')
        if (!pending) break

        const rendered = get()
          .batchPmTemplate.replaceAll('{uname}', pending.uname)
          .replaceAll('{uid}', String(pending.uid))
          .replaceAll('{extra}', pending.extra ?? '')

        try {
          await get().sendPrivateMessage(pending.uid, rendered)
          set((s) => ({
            batchPmRecipients: s.batchPmRecipients.map((r) =>
              r.id === pending.id ? { ...r, status: 'sent', sentAt: Date.now() } : r,
            ),
          }))
        } catch (err) {
          set((s) => ({
            batchPmRecipients: s.batchPmRecipients.map((r) =>
              r.id === pending.id
                ? { ...r, status: 'failed', error: err instanceof Error ? err.message : '发送失败' }
                : r,
            ),
          }))
        }

        const waitMs = Math.max(3000, get().batchPmIntervalMs)
        await new Promise((r) => setTimeout(r, waitMs))
      }
    } finally {
      set({ batchPmRunning: false, batchPmPaused: false })
    }
  },

  pauseBatchPm() {
    set((s) => ({ batchPmPaused: !s.batchPmPaused }))
  },

  stopBatchPm() {
    batchPmAbort = true
    set({ batchPmRunning: false, batchPmPaused: false })
  },

  retryFailedBatchPm() {
    set((s) => ({
      batchPmRecipients: s.batchPmRecipients.map((r) =>
        r.status === 'failed' ? { ...r, status: 'pending', error: undefined } : r,
      ),
    }))
  },
}))

export function useBiliAccountStore<T>(selector: (state: BiliAccountState) => T): T {
  return useStore(biliAccountStore, selector)
}
