import type { KeyEntry, PawSide } from './catDesk'
interface KeyChipItem {
  el: HTMLDivElement
  k: KeyEntry
  code: string
  born: number
  gone: number
}

export const RISE = 30
export const FALL = 46
export const STRIKE = RISE + FALL

export function createCatState() {
  const now0 = performance.now()
  return {
    last: now0,
    lastKey: -1e9,
    lastMouse: -1e9,
    lastInput: now0,
    wokeAt: -1e9,
    sleepAt: 0,
    down: new Map<string, PawSide | 'TAIL'>(),
    thump: 0,
    thumpSide: 0,
    jolt: -1e9,
    rate: 0,
    fast: 0,
    tailType: 0,
    burstUntil: 0,
    burstNext: 0,
    burstHeld: null as string | null,
    turn: 0,
    nod: 0,
    tilt: 0,
    lid: 0,
    blinkAt: now0 + 2500,
    blinkUntil: 0,
    happyUntil: 0,
    bounceAt: -1e9,
    act: null as string | null,
    actUntil: 0,
    nextAct: now0 + 6000,
    gazeX: 0,
    gazeY: 0,
    pointer: null as { x: number; y: number } | null,
    phase: 0,
    tailPhase: 0,
    lastSide: 'L' as PawSide,
    spin: 0,
    spinning: false,
    mouseDown: false,
    wigX: 0,
    wigZ: 0,
    lidDir: 1,
    mouseLean: 0,
    sx: 0,
    fwd: 0,
    fwdGoal: 0,
    demoMouse: 0,
    pet: false,
    petSide: -1,
    wantStretch: false,
    manualAct: false,
    wantLoaf: false,
    pounced: false,
    loaf: 0,
    low: 0,
    tailDown: 0,
    shake: 0,
    keyTimes: [] as number[],
    totalKeys: 0,
    lastSpeedHud: 0,
    chips: [] as KeyChipItem[],
  }
}
