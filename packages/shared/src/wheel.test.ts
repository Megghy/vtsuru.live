import { describe, expect, it } from 'vitest'

import { drawWheel, wheelArcs } from './wheel'

const segments = [
  { id: 'a', label: 'A', color: '#f00', weight: 1 },
  { id: 'b', label: 'B', color: '#00f', weight: 3 },
]

function normalizedPointer(angle: number) {
  return ((-angle % 360) + 360) % 360
}

describe('wheel draws', () => {
  it.each([true, false])('uses weighted odds with proportional arcs set to %s', (proportional) => {
    expect(drawWheel(segments, proportional, 140, () => 0.249)?.targetIndex).toBe(0)
    const spin = drawWheel(segments, proportional, 140, () => 0.25)!
    expect(spin.targetIndex).toBe(1)
    const sector = wheelArcs(segments, proportional)[1]!
    expect(sector.start).toBe(proportional ? 90 : 180)
    expect(normalizedPointer(spin.targetAngleDeg)).toBeGreaterThan(sector.start)
    expect(normalizedPointer(spin.targetAngleDeg)).toBeLessThan(sector.end)
    expect(spin.targetAngleDeg - spin.startAngleDeg).toBeGreaterThanOrEqual(2160)
  })

  it('draws a full circle for one choice and rejects an empty wheel', () => {
    expect(wheelArcs(segments.slice(0, 1), true)[0]).toMatchObject({ start: 0, end: 360 })
    expect(drawWheel(segments.slice(0, 1), true, 0, () => 0.9999)?.winnerLabel).toBe('A')
    expect(drawWheel([], true, 0)).toBeNull()
  })
})
