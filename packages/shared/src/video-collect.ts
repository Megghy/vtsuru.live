interface VideoCollectTiming {
  isFinish: boolean
  startAt: number
  endAt: number
  videoCount: number
  maxVideoCount: number
}

export function videoCollectTimestamp(time: number): number {
  return time < 1e11 ? time * 1000 : time
}

type VideoCollectLifecycleState = 'upcoming' | 'active' | 'full' | 'finished'

export function getVideoCollectLifecycleState(
  table: VideoCollectTiming,
  nowMs = Date.now(),
): VideoCollectLifecycleState {
  const startMs = videoCollectTimestamp(table.startAt)
  const endMs = videoCollectTimestamp(table.endAt)
  if (table.isFinish || endMs <= nowMs) return 'finished'
  if (startMs > nowMs) return 'upcoming'
  if (table.videoCount >= table.maxVideoCount) return 'full'
  return 'active'
}

export function getVideoCollectLifecycleLabel(state: VideoCollectLifecycleState): string {
  switch (state) {
    case 'upcoming':
      return '未开始'
    case 'full':
      return '名额已满'
    case 'finished':
      return '已结束'
    default:
      return '进行中'
  }
}

export function getVideoCollectLifecycleTone(
  state: VideoCollectLifecycleState,
): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  switch (state) {
    case 'active':
      return 'success'
    case 'upcoming':
      return 'info'
    case 'full':
      return 'warning'
    default:
      return 'neutral'
  }
}
