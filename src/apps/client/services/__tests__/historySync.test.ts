import { describe, expect, it } from 'vitest'

import { countGuardExpiring, mergePandectSeries } from '../historySync'

describe('historySync helpers', () => {
  it('merges multi-type pandect series by date_key sorted ascending', () => {
    const merged = mergePandectSeries({
      views: [
        { date_key: 1797004800, total_inc: 11 },
        { date_key: 1796918400, total_inc: 5 },
      ],
      likes: [{ date_key: 1797004800, total_inc: 3 }],
      coins: [
        { date_key: 1796918400, total_inc: 2 },
        { date_key: -1, total_inc: 10 },
      ],
    })

    expect(merged).toEqual([
      { dateKey: 1796918400, views: 5, coins: 2 },
      { dateKey: 1797004800, views: 11, likes: 3 },
    ])
  })

  it('counts guards expiring within 7 and 30 days accurately', () => {
    const counts = countGuardExpiring([
      { daysLeft: 1 },
      { daysLeft: 7 },
      { daysLeft: 8 },
      { daysLeft: 30 },
      { daysLeft: 45 },
      { daysLeft: null },
      { daysLeft: -1 },
    ])

    expect(counts).toEqual({ expiring7d: 2, expiring30d: 4 })
  })
})
