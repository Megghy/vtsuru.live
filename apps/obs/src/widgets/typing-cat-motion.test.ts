import { describe, expect, it } from 'vitest'

import { createTypingCatIdle, createTypingCatPointer } from './typing-cat-motion'

describe('typing cat motion', () => {
  it('holds the mouse until all buttons are released and clears interrupted input', () => {
    const pointer = createTypingCatPointer()
    pointer.move(120, -120)
    pointer.down('left')
    pointer.down('right')
    expect(pointer.advance(1)).toEqual({ x: 0.22, z: -0.22, reach: 1, pressed: true })
    pointer.up('left')
    expect(pointer.advance(1).pressed).toBe(true)
    pointer.up('right')
    const rest = pointer.advance(0.5)
    expect(rest.x).toBeLessThan(0.02)
    expect(rest.reach).toBe(0)
    expect(rest.pressed).toBe(false)
    pointer.down('middle')
    pointer.clear()
    expect(pointer.advance(0)).toEqual({ x: 0, z: 0, reach: 0, pressed: false })
  })

  it('plays explicit poses with idle disabled and waits for the selected idle threshold', () => {
    const idle = createTypingCatIdle()
    const at = (now: number, activity: string, loafOnIdle = false) =>
      idle.advance(now, 0.05, 0, false, activity, loafOnIdle)
    expect(at(8000, 'off').stretch).toBe(0)
    expect(idle.action('YAWN', 8000)).toBe(true)
    expect(at(8950, 'off').yawn).toBeCloseTo(1)
    expect(at(10_000, 'off').yawn).toBe(0)
    expect(idle.action('LOAF', 10_000)).toBe(true)
    expect(at(10_100, 'off').loaf).toBeGreaterThan(0)
    idle.clear()
    expect(at(12_000, 'normal').stretch).toBe(0)
    at(17_501, 'normal')
    expect(at(18_226, 'normal', true).stretch).toBeCloseTo(1)
    expect(at(18_226, 'normal', true).loaf).toBeGreaterThan(0)
  })
})
