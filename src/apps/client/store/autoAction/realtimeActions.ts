import type { Ref } from 'vue'

import { useAccount } from '@/api/account.js'
import type { EventModel, ResponseQueueModel, SongRequestInfo } from '@/api/client-types'
import { getApiLiveRequestGetActive } from '@/api/generated/live-request/live-request'
import { EventDataTypes, QueueStatus, SongRequestStatus } from '@/api/generated/model'
import { getApiQueueGetActiveAndSettings } from '@/api/generated/queue/queue'
import { useRealtimeTopic } from '@/shared/realtime'

import { syncNowPlayingFile, useNowPlayingSettings } from '../../utils/nowPlayingWriter'
import type { CheckInHubEvent } from './modules/checkin'
import { normalizeCheckInHubEvent } from './modules/checkin'
import type { PointOrderRedeemedHubEvent } from './modules/pointRedeem'
import { normalizePointRedeemEvent } from './modules/pointRedeem'
import { normalizeQueueBatchEvent, normalizeQueueJoinEvent } from './modules/queue'
import { normalizeSongRequestEvent } from './modules/songRequest'
import type { AutoActionRule } from './types'
import { TriggerType } from './types'

export interface RealtimeDispatchFn {
  (
    triggerType: TriggerType,
    event: EventModel | null,
    extraVars?: Record<string, unknown>,
    options?: { skipUserFilters?: boolean; isTest?: boolean },
  ): Promise<void>
}

export function createRealtimeActions({
  account,
  autoActions,
  enabledTriggerTypes,
  dispatchTrigger,
  onUserEvent,
  onLiveRequestEvent,
  onQueueEvent,
  nowPlayingSettings,
}: {
  account: ReturnType<typeof useAccount>
  autoActions: Ref<AutoActionRule[]>
  enabledTriggerTypes: Ref<Record<TriggerType, boolean>>
  dispatchTrigger: RealtimeDispatchFn
  onUserEvent: ReturnType<typeof useRealtimeTopic>['on']
  onLiveRequestEvent: ReturnType<typeof useRealtimeTopic>['on']
  onQueueEvent: ReturnType<typeof useRealtimeTopic>['on']
  nowPlayingSettings: ReturnType<typeof useNowPlayingSettings>
}) {
  let userEventsRegistered = false
  let hasHydratedSongRequests = false
  let knownSongRequestIds = new Set<number>()
  let lastSingingRequestId: number | null = null
  let hasHydratedQueue = false
  let knownQueueIds = new Set<number>()
  let knownProgressingQueueIds = new Set<number>()

  async function syncSongRequestChanges() {
    const uid = account.value.id
    if (!uid) return
    const hasSongRules = autoActions.value.some(
      (a) => a.enabled && (a.triggerType === TriggerType.SONG_REQUEST || a.triggerType === TriggerType.SONG_START),
    )
    if (!hasSongRules && !nowPlayingSettings.value.enabled) return

    try {
      const resp = await getApiLiveRequestGetActive({ id: uid })
      if (resp.code !== 200 || !Array.isArray(resp.data)) return
      const activeList = resp.data as unknown as SongRequestInfo[]
      const singing = activeList.find((s) => s.status === SongRequestStatus.Singing) ?? null
      const waiting = activeList.filter((s) => s.status === SongRequestStatus.Waiting)

      if (nowPlayingSettings.value.enabled) {
        void syncNowPlayingFile(singing, waiting.length, nowPlayingSettings.value)
      }

      const currentIds = new Set(activeList.map((s) => s.id))
      if (!hasHydratedSongRequests) {
        hasHydratedSongRequests = true
        knownSongRequestIds = currentIds
        lastSingingRequestId = singing?.id ?? null
        return
      }

      if (enabledTriggerTypes.value?.[TriggerType.SONG_REQUEST]) {
        for (const item of activeList) {
          if (!knownSongRequestIds.has(item.id)) {
            const songEvent = normalizeSongRequestEvent(item, waiting.length)
            const syntheticEvent = buildSongSyntheticEvent(songEvent)
            void dispatchTrigger(
              TriggerType.SONG_REQUEST,
              syntheticEvent,
              { song: songEvent },
              { skipUserFilters: songEvent.requesterUid <= 0 },
            )
          }
        }
      }

      if (singing && singing.id !== lastSingingRequestId && enabledTriggerTypes.value?.[TriggerType.SONG_START]) {
        const songEvent = normalizeSongRequestEvent(singing, waiting.length)
        const syntheticEvent = buildSongSyntheticEvent(songEvent)
        void dispatchTrigger(
          TriggerType.SONG_START,
          syntheticEvent,
          { song: songEvent },
          { skipUserFilters: songEvent.requesterUid <= 0 },
        )
      }

      knownSongRequestIds = currentIds
      lastSingingRequestId = singing?.id ?? null
    } catch {
      // 网络波动时忽略，等待下一次实时事件同步
    }
  }

  async function syncQueueChanges() {
    const uid = account.value.id
    if (!uid) return
    const hasQueueRules = autoActions.value.some(
      (a) => a.enabled && (a.triggerType === TriggerType.QUEUE_JOIN || a.triggerType === TriggerType.QUEUE_NEXT_BATCH),
    )
    if (!hasQueueRules) return

    try {
      const resp = await getApiQueueGetActiveAndSettings({ id: uid })
      if (resp.code !== 200 || !resp.data) return
      const activeList = (resp.data.queue ?? []) as unknown as ResponseQueueModel[]
      const teamSize = Math.max(1, Math.min(20, Math.round(resp.data.setting?.teamSize ?? 1)))
      const progressing = activeList.filter((q) => q.status === QueueStatus.Progressing)
      const waiting = activeList.filter((q) => q.status === QueueStatus.Waiting)

      const currentIds = new Set(activeList.map((q) => q.id))
      const currentProgressingIds = new Set(progressing.map((q) => q.id))

      if (!hasHydratedQueue) {
        hasHydratedQueue = true
        knownQueueIds = currentIds
        knownProgressingQueueIds = currentProgressingIds
        return
      }

      if (enabledTriggerTypes.value?.[TriggerType.QUEUE_JOIN]) {
        for (const item of activeList) {
          if (!knownQueueIds.has(item.id)) {
            const queueEvent = normalizeQueueJoinEvent(item, waiting.length, teamSize)
            void dispatchTrigger(
              TriggerType.QUEUE_JOIN,
              buildQueueSyntheticEvent(queueEvent),
              { queue: queueEvent },
              { skipUserFilters: queueEvent.uid <= 0 },
            )
          }
        }
      }

      const newlyStarted = progressing.filter((q) => !knownProgressingQueueIds.has(q.id))
      if (newlyStarted.length > 0 && enabledTriggerTypes.value?.[TriggerType.QUEUE_NEXT_BATCH]) {
        const queueEvent = normalizeQueueBatchEvent(newlyStarted, waiting, teamSize)
        void dispatchTrigger(
          TriggerType.QUEUE_NEXT_BATCH,
          buildQueueSyntheticEvent(queueEvent),
          { queue: queueEvent },
          { skipUserFilters: true },
        )
      }

      knownQueueIds = currentIds
      knownProgressingQueueIds = currentProgressingIds
    } catch {
      // 网络波动时忽略，等待下一次实时事件同步
    }
  }

  function onCheckInResult(payload: CheckInHubEvent) {
    const data = normalizeCheckInHubEvent(payload)
    if (!data.event) return

    const triggerType = data.success
      ? TriggerType.CHECK_IN_SUCCESS
      : data.isDuplicate
        ? TriggerType.CHECK_IN_DUPLICATE
        : null
    if (!triggerType) return

    void dispatchTrigger(
      triggerType,
      data.event,
      {
        checkin: {
          points: data.points,
          consecutiveDays: data.consecutiveDays,
          todayRank: data.todayRank,
          time: data.time,
          message: data.message,
        },
      },
      { skipUserFilters: true },
    )
  }

  function onPointOrderRedeemed(payload: PointOrderRedeemedHubEvent) {
    if (!enabledTriggerTypes.value?.[TriggerType.POINT_REDEEM]) return
    const order = normalizePointRedeemEvent(payload)
    const syntheticEvent: EventModel = {
      type: EventDataTypes.Gift,
      uname: order.buyerName,
      uface: '',
      uid: order.buyerUid,
      open_id: order.buyerOpenId,
      ouid: order.buyerOpenId || String(order.buyerUid || ''),
      msg: order.goodsName,
      time: Math.floor(order.timestamp / 1000),
      num: order.count,
      price: order.point,
      guard_level: 0,
      fans_medal_level: 0,
      fans_medal_name: '',
      fans_medal_wearing_status: false,
    }
    void dispatchTrigger(
      TriggerType.POINT_REDEEM,
      syntheticEvent,
      { pointOrder: order },
      { skipUserFilters: order.buyerUid <= 0 },
    )
  }

  async function registerRealtimeListeners() {
    if (userEventsRegistered) return
    userEventsRegistered = true
    onUserEvent<CheckInHubEvent>('CheckInResult', onCheckInResult)
    onUserEvent<PointOrderRedeemedHubEvent>('PointOrderRedeemed', onPointOrderRedeemed)
    onLiveRequestEvent('Changed', () => {
      void syncSongRequestChanges()
    })
    onQueueEvent('Changed', () => {
      void syncQueueChanges()
    })
    void syncSongRequestChanges()
    void syncQueueChanges()
  }

  function resetRealtimeRegistration() {
    userEventsRegistered = false
  }

  return {
    registerRealtimeListeners,
    resetRealtimeRegistration,
    onCheckInResult,
    onPointOrderRedeemed,
  }
}

function buildSongSyntheticEvent(songEvent: ReturnType<typeof normalizeSongRequestEvent>): EventModel {
  return {
    type: EventDataTypes.Message,
    uname: songEvent.requester,
    uface: '',
    uid: songEvent.requesterUid,
    open_id: songEvent.requesterOpenId,
    ouid: songEvent.requesterOpenId || String(songEvent.requesterUid || ''),
    msg: songEvent.name,
    time: Math.floor(songEvent.timestamp / 1000),
    num: 1,
    price: songEvent.price,
    guard_level: 0,
    fans_medal_level: 0,
    fans_medal_name: '',
    fans_medal_wearing_status: false,
  }
}

function buildQueueSyntheticEvent(queueEvent: ReturnType<typeof normalizeQueueJoinEvent>): EventModel {
  return {
    type: EventDataTypes.Message,
    uname: queueEvent.userName,
    uface: '',
    uid: queueEvent.uid,
    open_id: queueEvent.openId,
    ouid: queueEvent.openId || String(queueEvent.uid || ''),
    msg: queueEvent.content || queueEvent.names,
    time: Math.floor(queueEvent.timestamp / 1000),
    num: queueEvent.count,
    price: 0,
    guard_level: 0,
    fans_medal_level: 0,
    fans_medal_name: '',
    fans_medal_wearing_status: false,
  }
}
