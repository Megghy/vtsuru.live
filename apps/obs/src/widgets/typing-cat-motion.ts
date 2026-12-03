import { MathUtils } from 'three'

export function createTypingCatPointer() {
  const pressed = new Set<string>()
  let x = 0
  let z = 0
  let activity = 0

  return {
    down(button: string) {
      pressed.add(button)
      activity = 1
    },
    up(button: string) {
      pressed.delete(button)
    },
    move(dx: number, dy: number) {
      if (dx === 0 && dy === 0) return
      x = MathUtils.clamp(x + dx * 0.003, -0.22, 0.22)
      z = MathUtils.clamp(z + dy * 0.003, -0.22, 0.22)
      activity = 1
    },
    advance(dt: number) {
      const ease = 1 - Math.exp(-dt * 7)
      if (pressed.size === 0) {
        activity = Math.max(0, activity - dt * 4)
        x *= 1 - ease
        z *= 1 - ease
      }
      return { x, z, reach: activity, pressed: pressed.size > 0 }
    },
    clear() {
      pressed.clear()
      x = 0
      z = 0
      activity = 0
    },
  }
}

const reactions = {
  STRETCH: 1450,
  YAWN: 1900,
  LICK: 1300,
}

type ReactionType = keyof typeof reactions

const idleActions: ReactionType[] = ['STRETCH', 'YAWN', 'LICK']

function idleDelay(activity: string) {
  if (activity === 'off') return Infinity
  if (activity === 'quiet' || activity === 'calm') return 20_000
  if (activity === 'lively') return 5000
  return 9500
}

export function createTypingCatIdle() {
  let active: { type: ReactionType; startedAt: number } | null = null
  let lastReactionAt = 0
  let forceLoaf = false
  let loaf = 0
  let next = 0

  function trigger(type: ReactionType, at: number) {
    lastReactionAt = at
    active = { type, startedAt: at }
  }

  return {
    action(type: string, at: number) {
      if (type === 'LOAF') forceLoaf = true
      else if (Object.hasOwn(reactions, type)) trigger(type as ReactionType, at)
      else return false
      return true
    },
    clear() {
      active = null
      forceLoaf = false
    },
    advance(
      now: number,
      dt: number,
      lastInput: number,
      sleeping: boolean,
      activity: string,
      loafOnIdle: boolean,
    ) {
      const elapsed = now - lastInput
      const resting = forceLoaf || (loafOnIdle && elapsed >= 15_000)
      loaf = MathUtils.lerp(loaf, resting ? 1 : 0, 1 - Math.exp(-dt * 6))
      if (active && now - active.startedAt >= reactions[active.type]) active = null
      if (
        !sleeping &&
        !active &&
        !forceLoaf &&
        now - Math.max(lastInput, lastReactionAt) >= idleDelay(activity)
      ) {
        trigger(idleActions[next++ % idleActions.length]!, now)
      }
      const pose = active
        ? Math.sin((Math.PI * (now - active.startedAt)) / reactions[active.type])
        : 0
      return {
        loaf,
        stretch: active?.type === 'STRETCH' ? pose : 0,
        yawn: active?.type === 'YAWN' ? pose : 0,
        lick: active?.type === 'LICK' ? pose : 0,
      }
    },
  }
}
