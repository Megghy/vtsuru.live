import { unwrapOk } from '@vtsuru/api'
import {
  QueueSortType,
  SongRequestStatus,
  type ResponseSongRequestModel,
} from '@vtsuru/api/generated'
import {
  getApiLiveRequestGetActiveAndSettings,
  postApiLiveRequestFinishAndNext,
  postApiLiveRequestSinging,
} from '@vtsuru/api/generated/live-request'
import { postApiQueueFinishAndNextBatch, postApiQueueNextBatch } from '@vtsuru/api/generated/queue'
import { toast } from '@vtsuru/ui'

import { desktopAuthStore } from './desktopAuthStore'

type SongQueueAction = 'start' | 'finish-and-next'
type AudienceQueueAction = 'next' | 'finish-and-next'

function compareQueueRule(
  left: ResponseSongRequestModel,
  right: ResponseSongRequestModel,
  rule: QueueSortType,
): number {
  switch (rule) {
    case QueueSortType.GuardFirst:
      return (left.user?.guard_level || 4) - (right.user?.guard_level || 4)
    case QueueSortType.PaymentFist:
      return (right.price ?? 0) - (left.price ?? 0)
    case QueueSortType.FansMedalFirst:
      return (
        Number(Boolean(right.user?.fans_medal_wearing_status)) -
          Number(Boolean(left.user?.fans_medal_wearing_status)) ||
        (right.user?.fans_medal_level ?? 0) - (left.user?.fans_medal_level ?? 0)
      )
    default:
      return 0
  }
}

function compareWaitingSongs(
  left: ResponseSongRequestModel,
  right: ResponseSongRequestModel,
  rule: QueueSortType,
  reverse: boolean,
): number {
  const pinned = Number(right.isPinned) - Number(left.isPinned)
  const manual =
    (left.sortOrder ?? Number.MAX_SAFE_INTEGER) - (right.sortOrder ?? Number.MAX_SAFE_INTEGER)
  const priority = right.priorityLevel - left.priorityLevel
  const preference = compareQueueRule(left, right, rule) || left.createAt - right.createAt
  const direction = reverse && left.sortOrder == null && right.sortOrder == null ? -1 : 1
  return pinned || manual || priority || direction * preference
}

function requireAccountId(): number {
  const { account, isDemoMode } = desktopAuthStore.getState()
  if (isDemoMode || !account) throw new Error('请登录主播账号后操作队列')
  return account.id
}

const running = new Set<'song' | 'audience'>()

async function runQueueShortcut(
  queue: 'song' | 'audience',
  run: () => Promise<void>,
): Promise<void> {
  if (running.has(queue)) return
  running.add(queue)
  try {
    await run()
  } finally {
    running.delete(queue)
  }
}

export function runSongQueueShortcut(action: SongQueueAction): Promise<void> {
  return runQueueShortcut('song', async () => {
    const userId = requireAccountId()
    if (action === 'finish-and-next') {
      const result = unwrapOk(await postApiLiveRequestFinishAndNext(), '切歌失败')
      if (result?.next) toast.success(`已切至《${result.next.songName}》`)
      else if (result?.finishedId) toast.success('已完成当前曲目')
      else toast.info('当前待唱队列为空')
      return
    }

    const state = unwrapOk(
      await getApiLiveRequestGetActiveAndSettings({ id: userId }),
      '读取点播队列失败',
    )
    if (state.songs.some((song) => song.status === SongRequestStatus.Singing)) {
      toast.info('当前已有曲目正在演唱')
      return
    }
    const { sortType, isReverse } = state.setting
    const next = state.songs
      .filter((song) => song.status === SongRequestStatus.Waiting)
      .toSorted((left, right) => compareWaitingSongs(left, right, sortType, isReverse))[0]
    if (!next) {
      toast.info('当前待唱队列为空')
      return
    }
    if (desktopAuthStore.getState().account?.id !== userId) return
    unwrapOk(await postApiLiveRequestSinging({ id: next.id }), '开始演唱失败')
    toast.success(`已开始演唱《${next.songName}》`)
  })
}

export function runAudienceQueueShortcut(action: AudienceQueueAction): Promise<void> {
  return runQueueShortcut('audience', async () => {
    requireAccountId()
    const result = unwrapOk(
      await (action === 'next' ? postApiQueueNextBatch() : postApiQueueFinishAndNextBatch()),
      '叫号失败',
    )
    const finished = result?.finishedIds.length ?? 0
    const started = result?.started.length ?? 0
    if (finished && started) toast.success(`已完成 ${finished} 人，已叫号 ${started} 人`)
    else if (finished) toast.success(`已完成 ${finished} 人`)
    else if (started) toast.success(`已叫号 ${started} 人`)
    else toast.info('当前观众队列为空')
  })
}
