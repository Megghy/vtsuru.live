import { describe, expect, it } from 'vitest'

import type { DailySnapshotRecord, HistoryLiveEvent, HistoryRecordItem } from '@/api/history'
import {
  computeLiveVsOffDayFanStats,
  computePeriodSummaryKpi,
  detectMilestones,
  generateDailySeries,
  groupLiveEventsByDay,
} from '../historyAnalytics'

function dayTs(dateStr: string, hour = 12): number {
  return new Date(`${dateStr}T${String(hour).padStart(2, '0')}:00:00`).getTime()
}

describe('historyAnalytics', () => {
  it('carries pre-range baseline and computes first-day delta accurately', () => {
    const records: HistoryRecordItem[] = [
      { time: dayTs('2026-12-01'), count: 1000 },
      { time: dayTs('2026-12-02'), count: 1020 },
      { time: dayTs('2026-12-03'), count: 1050 },
      { time: dayTs('2026-12-05'), count: 1040 },
    ]
    const series = generateDailySeries(records, new Date('2026-12-02'), new Date('2026-12-05'))

    expect(series.map((p) => ({ d: p.dateKey, c: p.count, delta: p.delta, exist: p.exist }))).toEqual([
      { d: '2026-12-02', c: 1020, delta: 20, exist: true },
      { d: '2026-12-03', c: 1050, delta: 30, exist: true },
      { d: '2026-12-04', c: 1050, delta: 0, exist: false },
      { d: '2026-12-05', c: 1040, delta: -10, exist: true },
    ])

    // 单日区间也应基于前日基线计算出准确增量
    const kpi = computePeriodSummaryKpi({
      fanRecords: records,
      guardRecords: [],
      upstatRecords: [],
      likeRecords: [],
      snapshots: [],
      liveEvents: [],
      startTime: new Date('2026-12-02'),
      endTime: new Date('2026-12-02'),
    })
    expect(kpi.fansDelta).toBe(20)
  })

  it('computes live-day vs off-day average fan growth excluding uncollected days', () => {
    const records: HistoryRecordItem[] = [
      { time: dayTs('2026-12-01'), count: 1000 },
      { time: dayTs('2026-12-02'), count: 1060 }, // 开播 +60
      { time: dayTs('2026-12-03'), count: 1050 }, // 停播 -10
      { time: dayTs('2026-12-04'), count: 1090 }, // 开播 +40
      { time: dayTs('2026-12-05'), count: 1080 }, // 停播 -10
    ]
    const lives: HistoryLiveEvent[] = [
      {
        id: '1',
        startTime: dayTs('2026-12-02', 20),
        title: '歌回',
        area: '虚拟主播',
        durationMinutes: 120,
        danmakuCount: 500,
        totalIncome: 100,
      },
      {
        id: '2',
        startTime: dayTs('2026-12-04', 21),
        title: '杂谈',
        area: '虚拟主播',
        durationMinutes: 90,
        danmakuCount: 300,
        totalIncome: 50,
      },
    ]

    const series = generateDailySeries(records, new Date('2026-12-01'), new Date('2026-12-05'))
    const stats = computeLiveVsOffDayFanStats(series, groupLiveEventsByDay(lives))

    expect(stats).toEqual({
      liveDayCount: 2,
      offDayCount: 2,
      liveDayAvgDelta: 50,
      offDayAvgDelta: -10,
    })
  })

  it('detects fan and guard milestones crossed after initial record', () => {
    const fans: HistoryRecordItem[] = [
      { time: dayTs('2026-01-01'), count: 800 },
      { time: dayTs('2026-02-10'), count: 1050 },
      { time: dayTs('2026-05-20'), count: 5200 },
    ]
    const guards: HistoryRecordItem[] = [
      { time: dayTs('2026-01-01'), count: 5 },
      { time: dayTs('2026-03-01'), count: 12 },
    ]

    const milestones = detectMilestones(fans, guards)
    expect(milestones.map((m) => `${m.label}@${m.dateKey}`)).toEqual([
      '5,000粉@2026-05-20',
      '10舰@2026-03-01',
      '1,000粉@2026-02-10',
    ])
  })

  it('aggregates period KPIs including fans club ratio and guard tiers', () => {
    const fans: HistoryRecordItem[] = [
      { time: dayTs('2026-12-01'), count: 2000 },
      { time: dayTs('2026-12-05'), count: 2200 },
    ]
    const guards: HistoryRecordItem[] = [
      { time: dayTs('2026-12-01'), count: 20 },
      { time: dayTs('2026-12-05'), count: 25 },
    ]
    const snapshots: DailySnapshotRecord[] = [
      {
        time: dayTs('2026-12-01', 0),
        fansClubCount: 200,
        guardTotal: 20,
        governorCount: 0,
        admiralCount: 2,
        captainCount: 18,
      },
      {
        time: dayTs('2026-12-05', 0),
        fansClubCount: 242,
        guardTotal: 25,
        governorCount: 1,
        admiralCount: 2,
        captainCount: 22,
        guardAvgAccompanyDays: 95,
        guardExpiring7dCount: 3,
        guardExpiring30dCount: 11,
        elecMonthCount: 18,
        elecTotalCount: 320,
        likeNum: 88000,
        archiveCount: 54,
        videoViews: 120000,
      },
    ]

    const kpi = computePeriodSummaryKpi({
      fanRecords: fans,
      guardRecords: guards,
      upstatRecords: [],
      likeRecords: [],
      snapshots,
      liveEvents: [],
      startTime: new Date('2026-12-01'),
      endTime: new Date('2026-12-05'),
    })

    expect(kpi.latestFans).toBe(2200)
    expect(kpi.fansDelta).toBe(200)
    expect(kpi.latestFansClub).toBe(242)
    expect(kpi.fansClubDelta).toBe(42)
    expect(kpi.fansClubRatio).toBe(11)
    expect(kpi.guardStructure).toEqual({
      total: 25,
      governor: 1,
      admiral: 2,
      captain: 22,
      avgAccompanyDays: 95,
      expiring7d: 3,
      expiring30d: 11,
      hasTierData: true,
    })
    expect(kpi.latestElecMonth).toBe(18)
    expect(kpi.latestVideoViews).toBe(120000)
    expect(kpi.latestLikeNum).toBe(88000)
    expect(kpi.latestArchiveCount).toBe(54)
  })
})
