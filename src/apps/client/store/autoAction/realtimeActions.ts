import type { Ref } from 'vue'

import { useAccount } from '@/api/account.js'
import type { ResponseQueueModel, SongRequestInfo } from '@/api/client-types'
import { getApiLiveRequestGetActive } from '@/api/generated/live-request/live-request'
import { QueueStatus, SongRequestStatus } from '@/api/generated/model'
import { getApiQueueGetActiveAndSettings } from '@/api/generated/queue/queue'
import { useRealtimeTopic } from '@/shared/realtime'

import { syncNowPlayingFile, useNowPlayingSettings } from '../../utils/nowPlayingWriter'
import type { CheckInHubEvent } from './modules/checkin'
import { useCheckIn } from './modules/checkin'
import type { PointOrderRedeemedHubEvent } from './modules/pointRedeem'
import { usePointRedeem } from './modules/pointRedeem'
import { normalizeQueueBatchEvent, normalizeQueueJoinEvent, useQueueAutoAction } from './modules/queue'
import { normalizeSongRequestEvent, useSongRequestAutoAction } from './modules/songRequest'
import type { AutoActionItem, RuntimeState } from './types.js'
import { TriggerType } from './types.js'
export function createRealtimeActions({
  account,
  autoActions,
  runtimeState,
  enabledTriggerTypes,
  checkInModule,
  pointRedeemModule,
  songRequestModule,
  queueAutoActionModule,
  onUserEvent,
  onLiveRequestEvent,
  onQueueEvent,
  nowPlayingSettings,
}: {
  account: ReturnType<typeof useAccount>
  checkInModule: ReturnType<typeof useCheckIn>
  pointRedeemModule: ReturnType<typeof usePointRedeem>
  songRequestModule: ReturnType<typeof useSongRequestAutoAction>
  queueAutoActionModule: ReturnType<typeof useQueueAutoAction>
  onUserEvent: ReturnType<typeof useRealtimeTopic>['on']
  onLiveRequestEvent: ReturnType<typeof useRealtimeTopic>['on']
  onQueueEvent: ReturnType<typeof useRealtimeTopic>['on']
  nowPlayingSettings: ReturnType<typeof useNowPlayingSettings>
  autoActions: Ref<AutoActionItem[]>
  runtimeState: Ref<RuntimeState>
  enabledTriggerTypes: Ref<Record<TriggerType, boolean>>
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
            songRequestModule.processSongRequestTrigger(
              TriggerType.SONG_REQUEST,
              normalizeSongRequestEvent(item, waiting.length),
              autoActions.value,
              runtimeState.value,
            )
          }
        }
      }

      if (singing && singing.id !== lastSingingRequestId && enabledTriggerTypes.value?.[TriggerType.SONG_START]) {
        songRequestModule.processSongRequestTrigger(
          TriggerType.SONG_START,
          normalizeSongRequestEvent(singing, waiting.length),
          autoActions.value,
          runtimeState.value,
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
            queueAutoActionModule.processQueueTrigger(
              TriggerType.QUEUE_JOIN,
              normalizeQueueJoinEvent(item, waiting.length, teamSize),
              autoActions.value,
              runtimeState.value,
            )
          }
        }
      }

      const newlyStarted = progressing.filter((q) => !knownProgressingQueueIds.has(q.id))
      if (newlyStarted.length > 0 && enabledTriggerTypes.value?.[TriggerType.QUEUE_NEXT_BATCH]) {
        queueAutoActionModule.processQueueTrigger(
          TriggerType.QUEUE_NEXT_BATCH,
          normalizeQueueBatchEvent(newlyStarted, waiting, teamSize),
          autoActions.value,
          runtimeState.value,
        )
      }

      knownQueueIds = currentIds
      knownProgressingQueueIds = currentProgressingIds
    } catch {
      // 网络波动时忽略，等待下一次实时事件同步
    }
  }

  async function registerCheckInResultListener() {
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
    console.log('[AutoAction] Hub 事件监听器已注册.')
  }

  function onCheckInResult(payload: CheckInHubEvent) {
    checkInModule.processCheckInResult(payload, runtimeState.value)
  }

  function onPointOrderRedeemed(payload: PointOrderRedeemedHubEvent) {
    if (!enabledTriggerTypes.value?.[TriggerType.POINT_REDEEM]) return
    pointRedeemModule.processPointRedeem(payload, autoActions.value, runtimeState.value)
  }

  function resetRealtimeRegistration() {
    userEventsRegistered = false
  }

  return { registerCheckInResultListener, resetRealtimeRegistration }
}
