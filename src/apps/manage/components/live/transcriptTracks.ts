import type { ResponseLiveTranscriptSegmentModel, ResponseLiveTranscriptSessionModel } from '@/api/generated/model'

export const MERGED_LIVE_TRACK_ID = '__merged_live__'
export const ACTIVE_TASK_PREVIEW_TRACK_ID = '__active_task_preview__'

export type TranscriptTrackKind = 'live' | 'replay-auto' | 'offline' | 'active-preview'

export interface TranscriptSegmentCorrectionItem {
  sequence: number
  text: string
}

export interface TranscriptTrack {
  id: string
  kind: TranscriptTrackKind
  sessions: ResponseLiveTranscriptSessionModel[]
  provider: string
  model: string
  language: string
  startedAt: number
  latestStartedAt: number
  utteranceCount: number
  hasOpenSession: boolean
}

export function isOfflineTranscriptProvider(provider: string | null | undefined): boolean {
  return provider === 'vtsuru-offline' || provider === 'vtsuru-replay-auto'
}

export function formatTranscriptProviderName(provider: string): string {
  if (provider === 'vtsuru-replay-auto') return '自动回放转写'
  if (provider === 'vtsuru-offline') return '本站离线转写'
  if (provider === 'vtsuru') return '本站提供'
  return provider === 'tencent' ? '腾讯云' : 'OpenAI'
}

/**
 * 将同一场直播的转写会话归并为用户视角的转写版本：
 * - 同一场直播的实时转写（含历史多次重连/重载分裂出的多段）始终归并为单一的直播转写版本；
 * - 离线上传补转写与自动回放补转写作为独立版本保留。
 */
export function buildTranscriptTracks(sessions: ResponseLiveTranscriptSessionModel[]): TranscriptTrack[] {
  if (!sessions.length) return []

  const realtimeAll: ResponseLiveTranscriptSessionModel[] = []
  const offlineAll: ResponseLiveTranscriptSessionModel[] = []
  for (const session of sessions) {
    if (isOfflineTranscriptProvider(session.provider)) {
      offlineAll.push(session)
    } else {
      realtimeAll.push(session)
    }
  }

  const tracks: TranscriptTrack[] = []

  if (realtimeAll.length > 0) {
    realtimeAll.sort((a, b) => a.startedAt - b.startedAt)
    const activeOrNonEmpty = realtimeAll.filter((s) => (s.utteranceCount ?? 0) > 0 || !s.endedAt)
    const effectiveRealtime = activeOrNonEmpty.length > 0 ? activeOrNonEmpty : [realtimeAll[realtimeAll.length - 1]]
    const latest = effectiveRealtime[effectiveRealtime.length - 1]
    const earliest = effectiveRealtime[0]
    tracks.push({
      id: effectiveRealtime.length === 1 ? latest.id : MERGED_LIVE_TRACK_ID,
      kind: 'live',
      sessions: effectiveRealtime,
      provider: latest.provider,
      model: latest.model,
      language: latest.language,
      startedAt: earliest.startedAt,
      latestStartedAt: latest.startedAt,
      utteranceCount: effectiveRealtime.reduce((sum, s) => sum + (s.utteranceCount ?? 0), 0),
      hasOpenSession: effectiveRealtime.some((s) => !s.endedAt),
    })
  }

  for (const session of offlineAll) {
    tracks.push({
      id: session.id,
      kind: session.provider === 'vtsuru-replay-auto' ? 'replay-auto' : 'offline',
      sessions: [session],
      provider: session.provider,
      model: session.model,
      language: session.language,
      startedAt: session.startedAt,
      latestStartedAt: session.startedAt,
      utteranceCount: session.utteranceCount ?? 0,
      hasOpenSession: !session.endedAt,
    })
  }

  tracks.sort((a, b) => b.latestStartedAt - a.latestStartedAt)
  return tracks
}

export function selectDefaultTranscriptTrack(
  tracks: TranscriptTrack[],
  preferSessionId?: string,
): TranscriptTrack | undefined {
  if (!tracks.length) return undefined
  if (preferSessionId) {
    const matched = tracks.find(
      (track) => track.id === preferSessionId || track.sessions.some((s) => s.id === preferSessionId),
    )
    if (matched) return matched
  }
  return tracks.find((track) => track.utteranceCount > 0 || track.hasOpenSession) ?? tracks[0]
}

/**
 * 合并轨道下各会话的字幕并对齐时间轴：
 * - 单会话内若历史数据因 WS 重连发生时钟归零，按前一句结束时间续偏保持单调；
 * - 跨多段历史实时会话时，按各段 startedAt 相对首段的偏移对齐，保证跨段连续不重叠。
 */
export function mergeTrackSegments(
  track: TranscriptTrack,
  segmentsBySession: ReadonlyMap<string, ResponseLiveTranscriptSegmentModel[]>,
): ResponseLiveTranscriptSegmentModel[] {
  if (!track.sessions.length) return []

  const orderedSessions = track.sessions.toSorted((a, b) => a.startedAt - b.startedAt)
  const baseStartedAt = orderedSessions[0].startedAt
  const merged: ResponseLiveTranscriptSegmentModel[] = []
  let globalMaxEndMs = 0

  for (const session of orderedSessions) {
    const rawList = segmentsBySession.get(session.id)
    if (!rawList?.length) continue

    const orderedSegments = rawList.toSorted((a, b) => a.sequence - b.sequence)
    const sessionWallOffsetMs = Math.max(0, session.startedAt - baseStartedAt)
    const sessionBaseOffsetMs = Math.max(sessionWallOffsetMs, globalMaxEndMs)

    const allowReconnectSmoothing = !isOfflineTranscriptProvider(session.provider)
    let intraOffsetMs = 0
    let prevAdjustedEndMs = 0
    let prevRawStartMs = -1
    let prevRawEndMs = -1

    for (const seg of orderedSegments) {
      const rawStartMs = Math.max(0, seg.startMs)
      const rawEndMs = Math.max(rawStartMs, seg.endMs)

      if (allowReconnectSmoothing && prevRawStartMs >= 0 && rawStartMs < prevRawStartMs && rawEndMs < prevRawEndMs) {
        intraOffsetMs = prevAdjustedEndMs
      }

      const adjustedStartMs = rawStartMs + intraOffsetMs
      const adjustedEndMs = Math.max(adjustedStartMs, rawEndMs + intraOffsetMs)
      prevRawStartMs = rawStartMs
      prevRawEndMs = rawEndMs
      prevAdjustedEndMs = Math.max(prevAdjustedEndMs, adjustedEndMs)

      const startMs = sessionBaseOffsetMs + adjustedStartMs
      const endMs = Math.max(startMs, sessionBaseOffsetMs + adjustedEndMs)
      globalMaxEndMs = Math.max(globalMaxEndMs, endMs)

      merged.push({
        ...seg,
        startMs,
        endMs,
      })
    }
  }

  return merged
}

export function upsertTranscriptSession(
  sessions: ResponseLiveTranscriptSessionModel[],
  incoming: ResponseLiveTranscriptSessionModel,
): ResponseLiveTranscriptSessionModel[] {
  const idx = sessions.findIndex((s) => s.id === incoming.id)
  if (idx === -1) {
    return [...sessions, incoming]
  }
  const existing = sessions[idx]
  const next = [...sessions]
  next[idx] = {
    ...existing,
    ...incoming,
    utteranceCount: Math.max(existing.utteranceCount ?? 0, incoming.utteranceCount ?? 0),
  }
  return next
}

export function markTranscriptSessionEnded(
  sessions: ResponseLiveTranscriptSessionModel[],
  sessionId: string,
  endedAt: number,
): ResponseLiveTranscriptSessionModel[] {
  const idx = sessions.findIndex((s) => s.id === sessionId)
  if (idx === -1) return sessions
  const next = [...sessions]
  next[idx] = {
    ...next[idx],
    endedAt,
  }
  return next
}

export function mergeIncrementalSessionSegments(
  existing: ResponseLiveTranscriptSegmentModel[] | undefined,
  incoming: ResponseLiveTranscriptSegmentModel[],
): ResponseLiveTranscriptSegmentModel[] {
  if (!incoming.length) return existing ?? []
  const bySeq = new Map<number, ResponseLiveTranscriptSegmentModel>()
  if (existing) {
    for (const seg of existing) {
      bySeq.set(seg.sequence, seg)
    }
  }
  for (const seg of incoming) {
    bySeq.set(seg.sequence, seg)
  }
  return Array.from(bySeq.values()).toSorted((a, b) => a.sequence - b.sequence)
}

export function applyTranscriptSegmentCorrections(
  segments: ResponseLiveTranscriptSegmentModel[],
  sessionId: string,
  corrections: TranscriptSegmentCorrectionItem[],
): ResponseLiveTranscriptSegmentModel[] {
  if (!segments.length || !corrections.length) return segments
  const map = new Map<number, string>()
  for (const item of corrections) {
    map.set(item.sequence, item.text)
  }
  let changed = false
  const next = segments.map((seg) => {
    if (seg.sessionId !== sessionId) return seg
    const correctedText = map.get(seg.sequence)
    if (correctedText === undefined || correctedText === seg.text) return seg
    changed = true
    return {
      ...seg,
      text: correctedText,
    }
  })
  return changed ? next : segments
}
