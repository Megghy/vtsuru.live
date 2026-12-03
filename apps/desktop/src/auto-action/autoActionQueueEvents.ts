import { getDefaultRealtimeBus, unwrapOk } from '@vtsuru/api'
import {
  QueueFrom,
  QueueStatus,
  SongRequestFrom,
  SongRequestStatus,
  type DanmakuUserInfo,
  type ResponseQueueModel,
  type ResponseSongRequestModel,
} from '@vtsuru/api/generated'
import { getApiLiveRequestGetActive } from '@vtsuru/api/generated/live-request'
import { getApiQueueGetActiveAndSettings } from '@vtsuru/api/generated/queue'

import { TriggerType } from './types'

export type EmitAutoActionEvent = (trigger: TriggerType, event: Record<string, unknown>) => void

function subscribeToSnapshots<T>(
  topic: string,
  load: (signal: AbortSignal) => Promise<T>,
  onChange: (previous: T, current: T) => void,
  onError: (error: unknown) => void,
) {
  const controller = new AbortController()
  let previous: T | undefined
  let dirty = false
  let running = false

  async function loadPending() {
    running = true
    try {
      while (dirty && !controller.signal.aborted) {
        dirty = false
        try {
          const current = await load(controller.signal)
          if (controller.signal.aborted) return
          const snapshot = previous
          previous = current
          if (snapshot !== undefined) onChange(snapshot, current)
        } catch (error) {
          if (!controller.signal.aborted) onError(error)
        }
      }
    } finally {
      running = false
    }
  }

  function refresh() {
    dirty = true
    if (!running) void loadPending()
  }

  const unsubscribe = getDefaultRealtimeBus().subscribe(
    topic,
    'Changed',
    refresh,
    null,
    (connected) => {
      if (connected) refresh()
    },
  )
  return () => {
    controller.abort()
    unsubscribe()
  }
}

function userFields(user?: DanmakuUserInfo, defaultName = '观众') {
  return {
    uid: user?.uid ?? 0,
    uname: user?.name || defaultName,
    openId: user?.oid || '',
    guardLevel: user?.guard_level ?? 0,
    fansMedalLevel: user?.fans_medal_level ?? 0,
    fansMedalName: user?.fans_medal_name ?? '',
    fansMedalWearing: user?.fans_medal_wearing_status ?? false,
  }
}

const songSource = {
  [SongRequestFrom.SC]: 'SC点歌',
  [SongRequestFrom.Gift]: '礼物点歌',
  [SongRequestFrom.Web]: '网页歌单',
  [SongRequestFrom.Manual]: '主播添加',
} as Partial<Record<SongRequestFrom, string>>

const queueSource = {
  [QueueFrom.SC]: 'SC排队',
  [QueueFrom.Gift]: '礼物排队',
  [QueueFrom.Web]: '网页排队',
  [QueueFrom.Manual]: '主播添加',
} as Partial<Record<QueueFrom, string>>

function songEvent(item: ResponseSongRequestModel, queueCount: number) {
  const user = userFields(item.user, '主播自选')
  return {
    ...user,
    price: item.price ?? 0,
    song: {
      id: item.id,
      name: item.songName,
      author: item.song?.author?.filter(Boolean).join(' / ') ?? '',
      requester: user.uname,
      requesterUid: user.uid,
      requesterOpenId: user.openId,
      source: songSource[item.from] ?? '弹幕点歌',
      price: item.price ?? 0,
      isPriority: item.priorityLevel > 0,
      keyShift: item.song?.keyShift ?? '',
      queueCount,
    },
  }
}

function queueEvent(items: ResponseQueueModel[], waiting: ResponseQueueModel[], teamSize: number) {
  const first = items[0]!
  const user = userFields(first.user)
  const names = items.map((item) => item.user?.name || '观众').join('、')
  return {
    ...user,
    queue: {
      id: first.id,
      userName: user.uname,
      uid: user.uid,
      openId: user.openId,
      users: names,
      names,
      count: items.length,
      content: items
        .map((item) => item.content?.trim())
        .filter(Boolean)
        .join(' / '),
      source: queueSource[first.from] ?? '弹幕排队',
      waitingCount: waiting.length,
      batchNo: Math.max(...items.map((item) => item.batchNo ?? 0)),
      teamSize,
      nextNames: waiting
        .slice(0, teamSize)
        .map((item) => item.user?.name || '观众')
        .join('、'),
    },
  }
}

export function watchSongRequestEvents(
  ownerId: number,
  emit: EmitAutoActionEvent,
  onError: (error: unknown) => void,
) {
  return subscribeToSnapshots(
    `obs:display:live-request:${ownerId}`,
    async (signal) => {
      return unwrapOk(await getApiLiveRequestGetActive({ id: ownerId }, { signal })) ?? []
    },
    (previous, current) => {
      const before = new Map(previous.map((item) => [item.id, item.status]))
      const waiting = current.filter((item) => item.status === SongRequestStatus.Waiting).length
      for (const item of current) {
        if (!before.has(item.id)) emit(TriggerType.SONG_REQUEST, songEvent(item, waiting))
        if (
          item.status === SongRequestStatus.Singing &&
          before.get(item.id) !== SongRequestStatus.Singing
        ) {
          emit(TriggerType.SONG_START, songEvent(item, waiting))
        }
      }
    },
    onError,
  )
}

export function watchQueueEvents(
  ownerId: number,
  emit: EmitAutoActionEvent,
  onError: (error: unknown) => void,
) {
  return subscribeToSnapshots(
    `obs:display:queue:${ownerId}`,
    async (signal) => {
      const snapshot = unwrapOk(await getApiQueueGetActiveAndSettings({ id: ownerId }, { signal }))
      if (!snapshot) throw new Error('排队接口未返回队列状态')
      return snapshot
    },
    (previous, current) => {
      const before = new Map((previous.queue ?? []).map((item) => [item.id, item.status]))
      const waiting = (current.queue ?? []).filter((item) => item.status === QueueStatus.Waiting)
      const teamSize = Math.max(1, Math.round(current.setting?.teamSize ?? 1))
      const started: ResponseQueueModel[] = []
      for (const item of current.queue ?? []) {
        if (!before.has(item.id))
          emit(TriggerType.QUEUE_JOIN, queueEvent([item], waiting, teamSize))
        if (
          item.status === QueueStatus.Progressing &&
          before.get(item.id) !== QueueStatus.Progressing
        ) {
          started.push(item)
        }
      }
      if (started.length) emit(TriggerType.QUEUE_NEXT_BATCH, queueEvent(started, waiting, teamSize))
    },
    onError,
  )
}
