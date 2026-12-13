import type { DanmakuModel } from '@/api/client-types'
import type { ResponseLiveInfoModel } from '@/api/generated/model'

export type LiveCaptureSource = 'web' | 'obs' | 'tauri' | 'client' | string
export type LiveCaptureEndReason =
  | 'live_end'
  | 'page_closed'
  | 'user_stopped'
  | 'switched_to_client'
  | 'disconnected'
  | string
export type LiveCaptureStatus = 'complete' | 'partial' | 'none' | 'unknown'

export interface LiveCaptureSegment {
  startedAt: number
  endedAt?: number | null
  source: LiveCaptureSource
  endReason?: LiveCaptureEndReason | null
}

export interface CaptureBadgeInfo {
  label: string
  detail: string
  variant: 'warning' | 'secondary'
}

export type CaptureTimelineMarkerKind = 'start' | 'interrupt' | 'resume'

export interface CaptureTimelineMarker {
  id: string
  time: number
  kind: CaptureTimelineMarkerKind
  label: string
  detail?: string
}

export type DanmakuTimelineEntry =
  | { kind: 'danmaku'; id: string; time: number; danmaku: DanmakuModel }
  | { kind: 'capture-marker'; id: string; time: number; marker: CaptureTimelineMarker }

const SEAMLESS_SWITCH_MAX_GAP_MS = 15_000
const START_END_TOLERANCE_MS = 30_000

/**
 * 仅当场次存在真实录制缺失或中断时返回 true；
 * 完整录制（complete）与未记录分段的历史老场次（unknown / undefined）返回 false，避免 UI 噪音。
 */
export function hasCaptureIssue(live?: Partial<Pick<ResponseLiveInfoModel, 'captureStatus'>> | null): boolean {
  return live?.captureStatus === 'partial' || live?.captureStatus === 'none'
}

export function formatCaptureSource(source?: string | null): string {
  switch (source) {
    case 'web':
      return '网页端'
    case 'obs':
      return 'OBS 浏览器源'
    case 'tauri':
      return '桌面客户端'
    case 'client':
      return '客户端'
    default:
      return source || '未知来源'
  }
}

export function formatCaptureEndReason(reason?: string | null): string {
  switch (reason) {
    case 'page_closed':
      return '网页关闭'
    case 'user_stopped':
      return '手动停止'
    case 'switched_to_client':
      return '切换至桌面客户端'
    case 'live_end':
      return '下播结束'
    case 'disconnected':
      return '连接断开'
    default:
      return '连接中断'
  }
}

export function formatCaptureGap(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds} 秒`
  const minutes = Math.floor(seconds / 60)
  const remSeconds = seconds % 60
  if (minutes < 60) {
    return remSeconds > 0 ? `${minutes} 分 ${remSeconds} 秒` : `${minutes} 分钟`
  }
  const hours = Math.floor(minutes / 60)
  const remMinutes = minutes % 60
  return remMinutes > 0 ? `${hours} 小时 ${remMinutes} 分` : `${hours} 小时`
}

export function getCaptureBadgeInfo(
  live?: Partial<
    Pick<ResponseLiveInfoModel, 'captureStatus' | 'captureCoverage' | 'captureInterruptCount' | 'captureSegments'>
  > | null,
): CaptureBadgeInfo | null {
  if (!live || !hasCaptureIssue(live)) return null

  if (live.captureStatus === 'none') {
    return {
      label: '未录制',
      detail: '本场直播未接入网页端或桌面客户端弹幕录制，可能缺少弹幕记录。',
      variant: 'secondary',
    }
  }

  const coveragePct =
    typeof live.captureCoverage === 'number' && Number.isFinite(live.captureCoverage)
      ? Math.max(0, Math.min(100, Math.round(live.captureCoverage * 100)))
      : null
  const interruptCount = Math.max(0, live.captureInterruptCount ?? 0)
  const sources = [...new Set((live.captureSegments ?? []).map((s) => formatCaptureSource(s.source)))]
  const sourceSummary = sources.length > 0 ? `（来源：${sources.join(' / ')}）` : ''

  const detailParts: string[] = []
  if (interruptCount > 0) {
    detailParts.push(`录制中断 ${interruptCount} 次`)
  } else {
    detailParts.push('开播后延迟接入或提前结束录制')
  }
  if (coveragePct !== null) {
    detailParts.push(`覆盖约 ${coveragePct}%`)
  }

  return {
    label: coveragePct !== null ? `部分录制 · ${coveragePct}%` : '部分录制',
    detail: `${detailParts.join('，')}${sourceSummary}，场次弹幕记录可能不完整。`,
    variant: 'warning',
  }
}

/**
 * 仅为存在录制缺失（partial）的场次生成弹幕流时间线分割标记。
 * 无缝切换（switched_to_client 且间隔 ≤ 15s）不显示为中断。
 */
export function buildCaptureTimelineMarkers(
  live?: Partial<
    Pick<ResponseLiveInfoModel, 'startAt' | 'stopAt' | 'isFinish' | 'captureStatus' | 'captureSegments'>
  > | null,
): CaptureTimelineMarker[] {
  if (!live || live.captureStatus !== 'partial') return []
  const segments = (live.captureSegments ?? [])
    .filter((seg) => Number.isFinite(seg.startedAt) && seg.startedAt > 0)
    .toSorted((a, b) => a.startedAt - b.startedAt)
  if (segments.length === 0) return []

  const markers: CaptureTimelineMarker[] = []
  const first = segments[0]
  const startDelay = (live.startAt ?? 0) > 0 ? first.startedAt - (live.startAt ?? 0) : 0
  markers.push({
    id: `capture-start-${first.startedAt}`,
    time: first.startedAt,
    kind: 'start',
    label: `开始录制 · ${formatCaptureSource(first.source)}`,
    detail: startDelay > START_END_TOLERANCE_MS ? `开播后延迟 ${formatCaptureGap(startDelay)} 接入` : undefined,
  })

  let activeEnd = first.endedAt ?? Number.POSITIVE_INFINITY
  let activeEndReason = first.endReason

  for (let i = 1; i < segments.length; i++) {
    const next = segments[i]
    const nextEnd = next.endedAt ?? Number.POSITIVE_INFINITY

    // 重叠分段不产生中断，仅向前推进覆盖终点
    if (next.startedAt <= activeEnd) {
      if (nextEnd > activeEnd) {
        activeEnd = nextEnd
        activeEndReason = next.endReason
      }
      continue
    }

    const gap = next.startedAt - activeEnd
    const isSeamlessSwitch =
      activeEndReason === 'switched_to_client' && gap <= SEAMLESS_SWITCH_MAX_GAP_MS
    if (!isSeamlessSwitch) {
      markers.push({
        id: `capture-interrupt-${i}-${activeEnd}`,
        time: activeEnd,
        kind: 'interrupt',
        label: `录制中断 · ${formatCaptureEndReason(activeEndReason)}`,
        detail: gap > SEAMLESS_SWITCH_MAX_GAP_MS ? `缺失约 ${formatCaptureGap(gap)}` : undefined,
      })
      markers.push({
        id: `capture-resume-${i}-${next.startedAt}`,
        time: next.startedAt,
        kind: 'resume',
        label: `恢复录制 · ${formatCaptureSource(next.source)}`,
      })
    }

    activeEnd = nextEnd
    activeEndReason = next.endReason
  }

  if (
    live.isFinish &&
    Number.isFinite(activeEnd) &&
    live.stopAt &&
    activeEndReason !== 'live_end' &&
    live.stopAt - activeEnd > START_END_TOLERANCE_MS
  ) {
    markers.push({
      id: `capture-early-stop-${activeEnd}`,
      time: activeEnd,
      kind: 'interrupt',
      label: `录制提前中断 · ${formatCaptureEndReason(activeEndReason)}`,
      detail: `距下播缺失约 ${formatCaptureGap(live.stopAt - activeEnd)}`,
    })
  }

  return markers.toSorted((a, b) => a.time - b.time)
}

/**
 * 将已按时间排好序的弹幕列表与录制分段标记稳定归并，用于虚拟列表展示。
 */
export function mergeDanmakusWithCaptureMarkers(
  danmakus: DanmakuModel[],
  markers: CaptureTimelineMarker[],
  orderDecreasing: boolean,
): DanmakuTimelineEntry[] {
  const danmakuEntries: DanmakuTimelineEntry[] = danmakus.map((danmaku, index) => ({
    kind: 'danmaku',
    id: String(danmaku.id ?? `dm-${danmaku.time}-${index}`),
    time: danmaku.time,
    danmaku,
  }))

  if (markers.length === 0) return danmakuEntries

  const orderedMarkers = orderDecreasing ? markers.toReversed() : markers
  const markerEntries: DanmakuTimelineEntry[] = orderedMarkers.map((marker) => ({
    kind: 'capture-marker',
    id: marker.id,
    time: marker.time,
    marker,
  }))

  const merged: DanmakuTimelineEntry[] = []
  let dIdx = 0
  let mIdx = 0

  while (dIdx < danmakuEntries.length && mIdx < markerEntries.length) {
    const d = danmakuEntries[dIdx]
    const m = markerEntries[mIdx]
    const markerBeforeDanmaku = orderDecreasing ? m.time >= d.time : m.time <= d.time
    if (markerBeforeDanmaku) {
      merged.push(m)
      mIdx++
    } else {
      merged.push(d)
      dIdx++
    }
  }

  while (dIdx < danmakuEntries.length) merged.push(danmakuEntries[dIdx++])
  while (mIdx < markerEntries.length) merged.push(markerEntries[mIdx++])

  return merged
}
