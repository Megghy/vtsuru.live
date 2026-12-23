import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

import { useAccount } from '@/api/account'
import router from '@/app/router'
import { parsePositiveId } from '@/shared/obs/obsUrl'
import { useRealtimeBus } from '@/shared/realtime'

export type ObsNotificationSource = 'live-request' | 'music-request' | 'queue'

export type ObsNotificationReasonCode =
  | 'cooldown'
  | 'blacklist'
  | 'queue_full'
  | 'user_limit'
  | 'not_in_songlist'
  | 'duplicate'
  | 'permission'
  | 'points'
  | 'offline'
  | 'not_found'
  | 'other'

export interface ObsNotificationPayload {
  Type: 'success' | 'failed'
  Title?: string
  Message: string
  Source?: string | null
  UserName?: string | null
  Timestamp?: number
  DetailUrl?: string | null
  Extras?: Record<string, string | null | undefined> | null
}

export interface ObsNotificationRecord {
  id: string
  type: 'success' | 'failed'
  title: string
  message: string
  publicText: string
  publicSilent: boolean
  source: string
  userName: string
  timestamp: number
  reasonCode?: string
  cooldownRemainSec?: number
  userKey?: string
  songKeyword?: string
  extras: Record<string, string>
}

interface NotificationSubscriber {
  id: number
  sources?: string[]
  handler: (record: ObsNotificationRecord) => void
  ownerId?: MaybeRefOrGetter<number | string | null | undefined>
}

const MAX_HISTORY_PER_SOURCE = 30
const DEDUPE_WINDOW_MS = 2500

const sourceLabelMap: Record<string, string> = {
  'live-request': '点播',
  'music-request': '点歌机',
  queue: '排队',
}

function readRawField<T = unknown>(raw: Record<string, unknown>, pascal: string, camel: string): T | undefined {
  return (raw[pascal] ?? raw[camel]) as T | undefined
}

function normalizeExtras(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v !== null && v !== undefined && String(v).trim() !== '') {
      out[k] = String(v).trim()
    }
  }
  return out
}

function stripLeadingUserPrefix(message: string, userName: string): string {
  let text = message.trim()
  if (userName) {
    const escaped = userName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    text = text.replace(new RegExp(`^${escaped}\\s*(?:点播失败|点歌失败|排队失败|点播成功|点歌成功|排队成功)?\\s*[:：]?\\s*`), '')
  }
  text = text.replace(/^(?:点播失败|点歌失败|排队失败)\s*[:：]\s*/, '')
  text = text.replace(/[,，]\s*如果你不需要此功能请关闭设置内的.*$/, '')
  return text.trim() || message.trim()
}

function inferReasonCode(type: 'success' | 'failed', message: string, extras: Record<string, string>): string | undefined {
  if (extras.reasonCode) return extras.reasonCode
  if (type === 'success') return undefined
  if (message.includes('黑名单')) return 'blacklist'
  if (message.includes('冷却')) return 'cooldown'
  if (message.includes('上限') && (message.includes('每人') || message.includes('单人') || message.includes('最多同时'))) {
    return 'user_limit'
  }
  if (message.includes('队列已满') || message.includes('上限')) return 'queue_full'
  if (message.includes('歌单') || message.includes('曲库')) return 'not_in_songlist'
  if (message.includes('已在') || message.includes('重复') || message.includes('已唱')) return 'duplicate'
  if (message.includes('积分')) return 'points'
  if (message.includes('未处于直播') || message.includes('未开播')) return 'offline'
  if (message.includes('未找到')) return 'not_found'
  if (message.includes('粉丝牌') || message.includes('舰') || message.includes('等级') || message.includes('礼物') || message.includes('SC')) {
    return 'permission'
  }
  return 'other'
}

function parseCooldownRemainSec(message: string, extras: Record<string, string>): number | undefined {
  if (extras.cooldownRemainSec) {
    const n = Number(extras.cooldownRemainSec)
    if (Number.isFinite(n) && n > 0) return Math.ceil(n)
  }
  const match = message.match(/(\d+)\s*(?:秒|s)\b/i)
  if (match) {
    const n = Number(match[1])
    if (Number.isFinite(n) && n > 0) return n
  }
  return undefined
}

let recordSeq = 0

export function normalizeObsNotification(rawPayload: ObsNotificationPayload | Record<string, unknown>): ObsNotificationRecord | null {
  const raw = rawPayload as Record<string, unknown>
  const message = String(readRawField<string>(raw, 'Message', 'message') ?? '').trim()
  if (!message) return null

  const rawType = String(readRawField<string>(raw, 'Type', 'type') ?? 'failed').toLowerCase()
  const type: 'success' | 'failed' = rawType === 'success' ? 'success' : 'failed'
  const source = String(readRawField<string>(raw, 'Source', 'source') ?? '').trim()
  const userName = String(readRawField<string>(raw, 'UserName', 'userName') ?? '').trim()
  const rawTitle = String(readRawField<string>(raw, 'Title', 'title') ?? '').trim()
  const title = rawTitle || (source ? sourceLabelMap[source] ?? source : type === 'success' ? '提示' : '提醒')
  const rawTs = Number(readRawField<number>(raw, 'Timestamp', 'timestamp'))
  const timestamp = Number.isFinite(rawTs) && rawTs > 0 ? rawTs : Date.now()
  const extras = normalizeExtras(readRawField(raw, 'Extras', 'extras'))

  const reasonCode = inferReasonCode(type, message, extras)
  const publicSilent =
    extras.publicSilent === 'true'
      ? true
      : extras.publicSilent === 'false'
        ? false
        : reasonCode === 'blacklist'
  const publicText = extras.publicMessage || stripLeadingUserPrefix(message, userName)
  const cooldownRemainSec = parseCooldownRemainSec(publicText || message, extras)

  recordSeq += 1
  return {
    id: `${timestamp}-${recordSeq}`,
    type,
    title,
    message,
    publicText,
    publicSilent,
    source,
    userName,
    timestamp,
    reasonCode,
    cooldownRemainSec,
    userKey: extras.userKey,
    songKeyword: extras.songKeyword,
    extras,
  }
}

export const useOBSNotification = defineStore('obs-notification', () => {
  const realtimeBus = useRealtimeBus()
  const account = useAccount()

  const subscribers = ref<NotificationSubscriber[]>([])
  const recentBySource = ref<Record<string, ObsNotificationRecord[]>>({})

  let nextSubId = 1
  let currentSubscribedTopic = ''
  let stopBusListener: (() => void) | undefined

  function resolveSubscriberTargetId(sub: NotificationSubscriber): string {
    return (
      parsePositiveId(toValue(sub.ownerId)) ||
      parsePositiveId(router.currentRoute.value.query.id) ||
      (account.value?.id && account.value.id > 0 ? String(account.value.id) : '')
    )
  }

  const resolvedTargetId = computed(() => {
    if (subscribers.value.length === 0) return ''
    for (let i = subscribers.value.length - 1; i >= 0; i--) {
      const explicit = parsePositiveId(toValue(subscribers.value[i].ownerId))
      if (explicit) return explicit
    }
    return (
      parsePositiveId(router.currentRoute.value.query.id) ||
      (account.value?.id && account.value.id > 0 ? String(account.value.id) : '')
    )
  })

  function clearSubscription(resetHistory = false) {
    stopBusListener?.()
    stopBusListener = undefined
    if (currentSubscribedTopic) {
      void realtimeBus.bus.unsubscribe(currentSubscribedTopic)
      currentSubscribedTopic = ''
    }
    if (resetHistory) {
      recentBySource.value = {}
    }
  }

  function syncSubscription(targetId: string) {
    if (!targetId) {
      clearSubscription(subscribers.value.length === 0)
      return
    }

    const topic = `obs:notify:${targetId}`
    if (currentSubscribedTopic === topic) return

    clearSubscription(Boolean(currentSubscribedTopic))
    currentSubscribedTopic = topic
    void realtimeBus.bus.subscribe(topic)
    stopBusListener = realtimeBus.on(topic, 'ObsNotification', (payload) => {
      if (payload && typeof payload === 'object') {
        ingest(payload as ObsNotificationPayload, targetId)
      }
    })
  }

  watch(resolvedTargetId, (id) => syncSubscription(id), { immediate: true })

  function pushToHistory(record: ObsNotificationRecord): boolean {
    if (!record.source) return true
    const list = recentBySource.value[record.source] ?? []
    const duplicateIdx = list.findIndex(
      (item) =>
        item.type === record.type &&
        item.userName === record.userName &&
        item.reasonCode === record.reasonCode &&
        (item.publicText === record.publicText || item.reasonCode === 'cooldown') &&
        Math.abs(record.timestamp - item.timestamp) <= DEDUPE_WINDOW_MS,
    )

    if (duplicateIdx >= 0) {
      const existing = list[duplicateIdx]
      // 合并同一事件（如本地记录 + 网关回推，或短时重复冷却刷新）
      const merged: ObsNotificationRecord = {
        ...existing,
        ...record,
        id: existing.id,
        userKey: record.userKey ?? existing.userKey,
        songKeyword: record.songKeyword ?? existing.songKeyword,
      }
      const nextList = [...list]
      nextList.splice(duplicateIdx, 1)
      nextList.unshift(merged)
      recentBySource.value = {
        ...recentBySource.value,
        [record.source]: nextList.slice(0, MAX_HISTORY_PER_SOURCE),
      }
      // 本地与网关完全同一条消息不重复派发；冷却时间有变化则允许刷新
      if (
        existing.publicText === record.publicText &&
        existing.message === record.message &&
        record.reasonCode !== 'cooldown'
      ) {
        return false
      }
      return true
    }

    recentBySource.value = {
      ...recentBySource.value,
      [record.source]: [record, ...list].slice(0, MAX_HISTORY_PER_SOURCE),
    }
    return true
  }

  function ingest(payload: ObsNotificationPayload | Record<string, unknown>, originTargetId?: string) {
    const record = normalizeObsNotification(payload)
    if (!record) return

    const shouldDispatch = pushToHistory(record)
    if (!shouldDispatch) return

    for (const sub of subscribers.value) {
      if (originTargetId) {
        const subTargetId = resolveSubscriberTargetId(sub)
        if (subTargetId && subTargetId !== originTargetId) {
          continue
        }
      }
      if (sub.sources && sub.sources.length > 0) {
        if (!record.source || !sub.sources.includes(record.source)) {
          continue
        }
      }
      sub.handler(record)
    }
  }

  /**
   * 订阅 OBS 通知流（不弹全局 Toast，由消费方自行内联展示）
   * 返回取消订阅函数，应在组件卸载时调用。
   */
  function subscribe(
    sources: string[] | undefined,
    handler: (record: ObsNotificationRecord) => void,
    ownerId?: MaybeRefOrGetter<number | string | null | undefined>,
  ): () => void {
    const id = nextSubId++
    const entry: NotificationSubscriber = { id, sources, handler, ownerId }
    subscribers.value = [...subscribers.value, entry]
    syncSubscription(resolvedTargetId.value)

    return () => {
      subscribers.value = subscribers.value.filter((s) => s.id !== id)
      syncSubscription(resolvedTargetId.value)
    }
  }

  /**
   * 仅确保连接某频道以收集近期历史记录（供管理端内联记录条使用）
   */
  function trackHistory(
    sources: string[],
    ownerId?: MaybeRefOrGetter<number | string | null | undefined>,
  ): () => void {
    return subscribe(sources, () => {}, ownerId)
  }

  function getRecent(source: string): ObsNotificationRecord[] {
    return recentBySource.value[source] ?? []
  }

  function clearHistory(source: string) {
    if (!recentBySource.value[source]) return
    const next = { ...recentBySource.value }
    delete next[source]
    recentBySource.value = next
  }

  function recordLocal(payload: ObsNotificationPayload) {
    ingest(payload)
  }

  async function publish(payload: ObsNotificationPayload, targetUserId?: number) {
    const msg = payload.Message?.trim()
    if (!msg) return

    const targetId = targetUserId ?? account.value.id
    if (targetId) {
      const topic = `obs:notify:${targetId}`
      await realtimeBus.publish(topic, 'PublishObsNotification', {
        ...payload,
        Message: msg,
        Timestamp: payload.Timestamp ?? Date.now(),
      })
    }
  }

  return {
    recentBySource,
    subscribe,
    trackHistory,
    getRecent,
    clearHistory,
    recordLocal,
    publish,
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useOBSNotification, import.meta.hot))
}
