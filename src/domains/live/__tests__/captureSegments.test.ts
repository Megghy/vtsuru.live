import { describe, expect, it } from 'vitest'

import type { DanmakuModel } from '@/api/client-types'
import { EventDataTypes } from '@/api/generated/model'

import {
  buildCaptureTimelineMarkers,
  getCaptureBadgeInfo,
  hasCaptureIssue,
  mergeDanmakusWithCaptureMarkers,
} from '../captureSegments'

function makeDanmaku(id: string, time: number): DanmakuModel {
  return {
    id,
    time,
    type: EventDataTypes.Message,
    uId: 1001,
    ouId: 'ou-1',
    uName: '测试观众',
    msg: `msg-${id}`,
    price: 0,
    isEmoji: false,
  } as DanmakuModel
}

describe('captureSegments', () => {
  it('suppresses badges and timeline markers for complete and legacy unknown lives', () => {
    expect(hasCaptureIssue({ captureStatus: 'complete' })).toBe(false)
    expect(hasCaptureIssue({ captureStatus: 'unknown' })).toBe(false)
    expect(hasCaptureIssue({})).toBe(false)
    expect(getCaptureBadgeInfo({ captureStatus: 'complete', captureCoverage: 1 })).toBeNull()
    expect(
      buildCaptureTimelineMarkers({
        startAt: 1000,
        stopAt: 61000,
        isFinish: true,
        captureStatus: 'complete',
        captureSegments: [{ startedAt: 1000, endedAt: 61000, source: 'web', endReason: 'live_end' }],
      }),
    ).toEqual([])
  })

  it('builds badge info for none and partial captures', () => {
    const noneBadge = getCaptureBadgeInfo({ captureStatus: 'none' })
    expect(noneBadge?.label).toBe('未录制')

    const partialBadge = getCaptureBadgeInfo({
      captureStatus: 'partial',
      captureCoverage: 0.784,
      captureInterruptCount: 2,
      captureSegments: [
        { startedAt: 1000, endedAt: 20000, source: 'web', endReason: 'page_closed' },
        { startedAt: 40000, endedAt: 60000, source: 'tauri', endReason: 'live_end' },
      ],
    })
    expect(partialBadge?.label).toBe('部分录制 · 78%')
    expect(partialBadge?.detail).toContain('录制中断 2 次')
    expect(partialBadge?.detail).toContain('网页端 / 桌面客户端')
  })

  it('emits start, interrupt, resume and early-stop markers while skipping seamless switches', () => {
    const startAt = 1_700_000_000_000
    const markers = buildCaptureTimelineMarkers({
      startAt,
      stopAt: startAt + 600_000,
      isFinish: true,
      captureStatus: 'partial',
      captureSegments: [
        { startedAt: startAt + 60_000, endedAt: startAt + 120_000, source: 'web', endReason: 'switched_to_client' },
        { startedAt: startAt + 125_000, endedAt: startAt + 240_000, source: 'tauri', endReason: 'page_closed' },
        { startedAt: startAt + 360_000, endedAt: startAt + 480_000, source: 'web', endReason: 'disconnected' },
      ],
    })

    expect(markers.map((m) => m.kind)).toEqual(['start', 'interrupt', 'resume', 'interrupt'])
    expect(markers[0].label).toContain('网页端')
    expect(markers[0].detail).toContain('延迟 1 分钟')
    expect(markers[1].label).toContain('网页关闭')
    expect(markers[1].detail).toContain('2 分钟')
    expect(markers[2].label).toContain('恢复录制')
    expect(markers[3].label).toContain('提前中断')
  })

  it('merges danmakus and capture markers cleanly in both ascending and descending orders', () => {
    const d1 = makeDanmaku('1', 1000)
    const d2 = makeDanmaku('2', 3000)
    const markers = [
      { id: 'm1', time: 500, kind: 'start' as const, label: '开始录制' },
      { id: 'm2', time: 2000, kind: 'interrupt' as const, label: '录制中断' },
    ]

    const asc = mergeDanmakusWithCaptureMarkers([d1, d2], markers, false)
    expect(asc.map((entry) => entry.id)).toEqual(['m1', '1', 'm2', '2'])

    const desc = mergeDanmakusWithCaptureMarkers([d2, d1], markers, true)
    expect(desc.map((entry) => entry.id)).toEqual(['2', 'm2', '1', 'm1'])
  })

  it('handles overlapping capture segments without emitting out-of-order markers', () => {
    const startAt = 1_700_000_000_000
    const markers = buildCaptureTimelineMarkers({
      startAt,
      stopAt: startAt + 600_000,
      isFinish: true,
      captureStatus: 'partial',
      captureSegments: [
        { startedAt: startAt, endedAt: startAt + 200_000, source: 'web', endReason: 'disconnected' },
        { startedAt: startAt + 150_000, endedAt: startAt + 300_000, source: 'tauri', endReason: 'disconnected' },
        { startedAt: startAt + 420_000, endedAt: startAt + 600_000, source: 'web', endReason: 'live_end' },
      ],
    })

    expect(markers.map((m) => m.kind)).toEqual(['start', 'interrupt', 'resume'])
    expect(markers[1].time).toBe(startAt + 300_000)
    expect(markers[2].time).toBe(startAt + 420_000)
  })
})
