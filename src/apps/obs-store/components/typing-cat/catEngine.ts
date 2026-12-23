import * as THREE from 'three'

import { createCatFrame } from './catAnimation'
import { createCatDesk, KEY_TOP, type KeyEntry, type PawSide } from './catDesk'
import { clamp, rnd, V } from './catGeometry'
import { createCatAppearance, createCatMaterials } from './catMaterials'
import { createCatMesh, type PawState } from './catMesh'
import { createCatState, RISE } from './catState'
import { TYPING_CAT_COATS, TYPING_CAT_SHAPE_SPECS } from './types'
import type {
  TypingCatAccessories,
  TypingCatAutoMode,
  TypingCatCoatId,
  TypingCatCustomColors,
  TypingCatDeskThemeId,
  TypingCatIdleActivity,
  TypingCatShapeParams,
  TypingCatTurboSensitivity,
} from './types'
export interface TypingCatEngineOptions {
  coat?: TypingCatCoatId
  deskTheme?: TypingCatDeskThemeId
  showKeyboard?: boolean
  showMouse?: boolean
  leftMouse?: boolean
  followKeys?: boolean
  showKeyChips?: boolean
  showSpeedBadge?: boolean
  showOutline?: boolean
  cameraYaw?: number
  mirror?: boolean
  sleepMinutes?: number
  autoTyping?: TypingCatAutoMode
  idleActivity?: TypingCatIdleActivity
  loafOnIdle?: boolean
  allowPetting?: boolean
  turboTailTyping?: boolean
  turboSensitivity?: TypingCatTurboSensitivity
  accessories?: Partial<TypingCatAccessories>
  colors?: Partial<TypingCatCustomColors>
  shape?: Partial<TypingCatShapeParams>
}

export interface TypingCatEngine {
  readonly coats: readonly TypingCatCoatId[]
  setInput(keySet: ReadonlySet<string>, buttonSet: ReadonlySet<string>): void
  keyDown(code: string): void
  keyUp(code: string): void
  tapKey(code: string, durationMs?: number): void
  mouseDown(button?: string): void
  mouseUp(button?: string): void
  mouseMoved(dx?: number, dy?: number): void
  setOptions(options: TypingCatEngineOptions): void
  setShape(shape: Partial<TypingCatShapeParams>): void
  pet(durationMs?: number): void
  spin(): void
  sleep(): void
  wake(): void
  stretch(): void
  yawn(): void
  lick(): void
  pounce(): void
  loaf(): void
  burst(durationMs?: number): void
  clear(): void
  state(): 'sleeping' | 'petting' | 'typing' | 'mouse' | 'idle'
  destroy(): void
}

const AUTO_TYPING_WORDS = ['meow ', 'hello vtsuru ', 'typing cat ', 'good stream ', 'nya nya ', 'gg wp ']

const AUTO_PACE: Record<
  Exclude<TypingCatAutoMode, 'off'>,
  { hold: [number, number]; gap: [number, number]; rest: [number, number] }
> = {
  chill: { hold: [85, 140], gap: [150, 290], rest: [2600, 4600] },
  normal: { hold: [65, 115], gap: [75, 175], rest: [1600, 3200] },
  fast: { hold: [35, 65], gap: [25, 65], rest: [600, 1100] },
}

function charToCode(ch: string): string {
  if (ch === ' ') return 'Space'
  if (ch === '.') return 'Period'
  if (ch === ',') return 'Comma'
  return `Key${ch.toUpperCase()}`
}

export function createTypingCatEngine(
  stageEl: HTMLElement,
  initialOptions: TypingCatEngineOptions = {},
): TypingCatEngine | null {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  } catch {
    return null
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.width = '100%'
  renderer.domElement.style.height = '100%'
  stageEl.appendChild(renderer.domElement)

  const offs: (() => void)[] = []
  const timers = new Set<ReturnType<typeof setTimeout>>()
  const on = <K extends keyof WindowEventMap>(
    type: K,
    fn: (event: WindowEventMap[K]) => void,
    opt?: boolean | AddEventListenerOptions,
  ) => {
    window.addEventListener(type, fn, opt)
    offs.push(() => window.removeEventListener(type, fn, opt))
  }

  let dead = false
  let contextLost = false
  let raf = 0
  let followKeys = initialOptions.followKeys ?? true
  let showKeyChips = initialOptions.showKeyChips ?? true
  const display = {
    showSpeedBadge: initialOptions.showSpeedBadge ?? false,
    showOutline: initialOptions.showOutline ?? true,
    turboTailTyping: initialOptions.turboTailTyping ?? true,
    turboSensitivity: initialOptions.turboSensitivity ?? 'normal',
    autoTyping: initialOptions.autoTyping ?? 'off',
    idleActivity: initialOptions.idleActivity ?? 'normal',
    loafOnIdle: initialOptions.loafOnIdle ?? true,
    mirror: initialOptions.mirror ?? false,
    cameraYawRad: ((initialOptions.cameraYaw ?? 0) * Math.PI) / 180,
    sleepAfterMs: initialOptions.sleepMinutes === 0 ? 0 : clamp(initialOptions.sleepMinutes ?? 5, 1, 120) * 60_000,
  } satisfies {
    showSpeedBadge: boolean
    showOutline: boolean
    turboTailTyping: boolean
    turboSensitivity: TypingCatTurboSensitivity
    autoTyping: TypingCatAutoMode
    idleActivity: TypingCatIdleActivity
    loafOnIdle: boolean
    mirror: boolean
    cameraYawRad: number
    sleepAfterMs: number
  }
  let allowPetting = initialOptions.allowPetting ?? true

  const reduceMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(29, 1, 0.1, 100)
  const { M } = createCatMaterials()
  const desk = createCatDesk(scene)
  const { KB, board, boardBase, keys, mouseGroup, handedness, pawFor, setHanded } = desk
  const rig = createCatMesh(scene, M)
  const { head, tailPaw, UP, paws, P, applyShape, accessoriesRig, bodyTex, headTex } = rig
  const { applyDeskTheme, applyCoat, applyOutlineFilter, coat } = createCatAppearance({
    renderer,
    M,
    desk,
    rig,
    initialOptions,
    display,
  })
  const S = createCatState()

  const isSleeping = (t: number) => Boolean(S.sleepAt && t > S.sleepAt)

  const zzz = document.createElement('div')
  zzz.className = 'typing-cat-zzz'
  zzz.innerHTML = '<span>Z</span><span>Z</span><span>Z</span>'
  stageEl.appendChild(zzz)

  const speedHud = document.createElement('div')
  speedHud.className = 'typing-cat-speed'
  speedHud.style.display = 'none'
  stageEl.appendChild(speedHud)

  function scheduleNextFrame(nextFrame: FrameRequestCallback) {
    if (dead || contextLost || (typeof document !== 'undefined' && document.hidden)) {
      raf = 0
      return
    }
    raf = requestAnimationFrame((ts) => {
      raf = 0
      nextFrame(ts)
    })
  }

  function wakeLoop() {
    if (dead || contextLost || (typeof document !== 'undefined' && document.hidden)) return
    if (!raf) {
      S.last = performance.now()
      scheduleNextFrame(frame)
    }
  }

  const handleContextLost = (event: Event) => {
    event.preventDefault()
    contextLost = true
    if (raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
  }
  let currentDeskTheme = initialOptions.deskTheme
  const handleContextRestored = () => {
    if (dead) return
    contextLost = false
    applyDeskTheme(currentDeskTheme)
    applyCoat(coat.id)
    wakeLoop()
  }
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost)
  renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored)

  const handleVisibilityChange = () => {
    if (typeof document === 'undefined') return
    if (document.hidden) {
      if (raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
    } else {
      wakeLoop()
    }
  }
  document.addEventListener('visibilitychange', handleVisibilityChange)
  offs.push(() => document.removeEventListener('visibilitychange', handleVisibilityChange))

  const wake = (t = performance.now()) => {
    if (S.sleepAt) {
      S.sleepAt = 0
      S.blinkUntil = t + 320
      S.blinkAt = t + 620
      S.wokeAt = t
      S.bounceAt = t + 150
    }
    S.wantLoaf = false
    S.lastInput = t
    wakeLoop()
  }

  function recordKeystroke(t: number) {
    S.totalKeys++
    S.keyTimes.push(t)
    if (S.keyTimes.length > 160) S.keyTimes.splice(0, S.keyTimes.length - 160)
  }

  function triggerIdleAction(name: 'stretch' | 'yawn' | 'lick' | 'pounce', durationMs: number) {
    const t = performance.now()
    wake(t)
    if (reduceMotion) return
    S.lastKey = -1e9
    S.lastMouse = -1e9
    S.act = name
    S.actUntil = t + durationMs
    S.manualAct = true
    S.nextAct = t + rnd(6000, 12000)
  }

  function scheduleTimeout(fn: () => void, ms: number) {
    const id = setTimeout(() => {
      timers.delete(id)
      if (!dead) fn()
    }, ms)
    timers.add(id)
    return id
  }

  function addChip(k: KeyEntry) {
    if (!showKeyChips || !followKeys) return
    const el = document.createElement('div')
    el.className = 'typing-cat-chip'
    el.textContent = k.label
    stageEl.appendChild(el)
    S.chips.push({ el, k, code: k.code, born: performance.now(), gone: 0 })
  }

  function land(p: PawState, t: number) {
    p.landed = true
    p.landedAt = t
    S.thump = 1
    S.thumpSide = p.side === 'L' ? -1 : 1
    S.jolt = t
    const k = p.pending
    p.pending = null
    if (!k) return
    k.glow = 1
    k.down = S.down.has(k.code)
    addChip(k)
    if (!k.down && showKeyChips && followKeys && S.chips.length > 0) {
      const c = S.chips[S.chips.length - 1]
      scheduleTimeout(() => {
        c.gone = performance.now()
      }, 160)
    }
  }

  function strike(side: PawSide, x: number, z: number, t: number, key: KeyEntry | null) {
    const p = paws[side]
    if (!p.landed) land(p, t)
    if (p.mode === 'up') p.pos.copy(UP[side])
    p.from.copy(p.pos)
    p.to.set(x, KEY_TOP + 0.09, z)
    p.tapAt = p.mode === 'up' ? t - RISE : t
    p.landed = false
    p.pending = key
    p.mode = 'key'
    S.lastKey = t
    S.rate = Math.min(12, S.rate + 1)
    S.lastSide = side
    recordKeystroke(t)
  }

  function landTail(t: number) {
    tailPaw.landed = true
    S.thump = 1
    S.thumpSide = 1
    S.jolt = t
    const k = tailPaw.pending
    tailPaw.pending = null
    if (!k) return
    k.glow = 1
    k.down = S.down.has(k.code)
    addChip(k)
    if (!k.down && showKeyChips && followKeys && S.chips.length > 0) {
      const c = S.chips[S.chips.length - 1]
      scheduleTimeout(() => {
        c.gone = performance.now()
      }, 160)
    }
  }

  function strikeTail(x: number, z: number, t: number, key: KeyEntry | null) {
    if (!tailPaw.landed) landTail(t)
    tailPaw.from.copy(tailPaw.pos)
    tailPaw.to.set(x, KEY_TOP + 0.04, z - 0.08)
    tailPaw.tapAt = t
    tailPaw.landed = false
    tailPaw.pending = key
    S.lastKey = t
    S.rate = Math.min(12, S.rate + 1)
    S.lastSide = 'R'
    recordKeystroke(t)
  }

  function keyDownInternal(code: string, t = performance.now()) {
    if (S.down.has(code)) return
    wake(t)
    const side: PawSide =
      code === 'Space' && t - S.lastMouse < 1600 ? (handedness.mousePaw === 'L' ? 'R' : 'L') : pawFor(code)

    if (!followKeys) {
      if (
        display.turboTailTyping &&
        board.visible &&
        S.fast > 0.22 &&
        t - tailPaw.tapAt > 95 &&
        ++tailPaw.strikeCount % 3 === 0
      ) {
        S.down.set(code, 'TAIL')
        strikeTail(boardBase.position.x + rnd(0.55, 1.18), KB.z0 + rnd(0.28, 0.74), t, null)
        tailPaw.held = 1
        return
      }
      S.down.set(code, side)
      strike(side, (side === 'L' ? -1 : 1) * rnd(0.45, 1.0), KB.z0 + rnd(0.35, 0.7), t, null)
      paws[side].held = 1
      return
    }

    const k = keys.get(code) ?? null
    let x: number
    let z: number
    if (k) {
      x = k.x
      z = k.z
      if (code === 'Space') x += (side === 'L' ? -1 : 1) * 0.3
    } else {
      x = (side === 'L' ? -1 : 1) * 0.8
      z = KB.z0 + 0.55
    }

    // When hammering keys fast, let the tail swing in over the right side of the keyboard
    if (display.turboTailTyping && board.visible && S.fast > 0.22) {
      const relX = x - boardBase.position.x
      if (relX >= 0.35 && t - tailPaw.tapAt > 85 && (++tailPaw.strikeCount % 2 === 0 || relX >= 0.78)) {
        S.down.set(code, 'TAIL')
        strikeTail(x, z, t, k)
        tailPaw.held = 1
        return
      }
      if (S.fast > 0.38 && t - tailPaw.tapAt > 125) {
        strikeTail(boardBase.position.x + rnd(0.58, 1.22), KB.z0 + rnd(0.26, 0.74), t, null)
      }
    }

    S.down.set(code, side)
    strike(side, x, z, t, k)
    paws[side].held = 1
  }

  function keyUpInternal(code: string) {
    const side = S.down.get(code)
    if (!side) return
    S.down.delete(code)
    const k = keys.get(code)
    if (k) k.down = false
    if (side === 'TAIL') {
      if (![...S.down.values()].includes('TAIL')) tailPaw.held = 0
    } else if (![...S.down.values()].includes(side)) {
      paws[side].held = 0
    }
    const c = S.chips.find((item) => item.code === code && !item.gone)
    if (c) c.gone = performance.now()
  }

  // Pointer & petting interaction
  let lastPointer: { x: number; y: number } | null = null
  const petRay = new THREE.Raycaster()
  const petAt = new THREE.Vector2()
  const proj = V(0, 0, 0)

  const onHeadAt = (e: PointerEvent) => {
    if (!allowPetting) return 0
    const target = e.target as HTMLElement | null
    if (!target || !stageEl.contains(target) || target.closest('button, input, a')) return 0
    const r = renderer.domElement.getBoundingClientRect()
    if (!r.width || !r.height) return 0
    const rawNdcX = ((e.clientX - r.left) / r.width) * 2 - 1
    const ndcX = display.mirror ? -rawNdcX : rawNdcX
    petAt.set(ndcX, -(((e.clientY - r.top) / r.height) * 2 - 1))
    petRay.setFromCamera(petAt, camera)
    if (!petRay.intersectObject(head, true).length) return 0
    proj.setFromMatrixPosition(head.matrixWorld).project(camera)
    return petAt.x > proj.x ? -1 : 1
  }

  on('pointermove', (e) => {
    const r = stageEl.getBoundingClientRect()
    if (!r.width || !r.height) return
    const rawNdcX = ((e.clientX - r.left) / r.width) * 2 - 1
    S.pointer = {
      x: display.mirror ? -rawNdcX : rawNdcX,
      y: ((e.clientY - r.top) / r.height) * 2 - 1,
    }
    if (e.pointerType === 'touch') return
    if (lastPointer && stageEl.contains(e.target as Node | null)) {
      const dx = (e.clientX - lastPointer.x) * (display.mirror ? -1 : 1)
      const dy = e.clientY - lastPointer.y
      if (Math.abs(dx) + Math.abs(dy) > 2) {
        const t = performance.now()
        wake(t)
        S.lastMouse = t
        S.wigX = clamp(S.wigX + dx * 0.004, -0.16, 0.16)
        S.wigZ = clamp(S.wigZ + dy * 0.004, -0.12, 0.12)
      }
    }
    lastPointer = { x: e.clientX, y: e.clientY }
    wakeLoop()
  })

  on('pointerdown', (e) => {
    const side = onHeadAt(e)
    if (side) {
      const t = performance.now()
      wake(t)
      S.pet = true
      S.petSide = side
      S.happyUntil = 1e15
    }
  })

  on('pointerout', (e) => {
    if (!e.relatedTarget) S.pointer = null
  })

  const endPet = () => {
    if (S.pet) {
      S.pet = false
      S.happyUntil = performance.now() + 900
    }
  }
  on('pointerup', endPet)
  on('pointercancel', endPet)

  // Auto-typing engine (for OBS autonomous mode)
  let autoWordIdx = 0
  let autoCharIdx = 0
  let autoNext = performance.now() + 800
  let autoHeldCode: string | null = null
  let autoRest = false
  let lastManualInputAt = -1e9

  function releaseAutoKey() {
    if (autoHeldCode) {
      keyUpInternal(autoHeldCode)
      autoHeldCode = null
    }
  }

  function runAutoTyping(t: number) {
    if (display.autoTyping === 'off' || reduceMotion) {
      releaseAutoKey()
      return
    }
    // Pause briefly if manual input occurred recently
    if (t - lastManualInputAt < 2500) {
      releaseAutoKey()
      return
    }
    if (t < autoNext) return

    const pace = AUTO_PACE[display.autoTyping]
    if (autoHeldCode) {
      keyUpInternal(autoHeldCode)
      autoHeldCode = null
      if (autoRest) {
        autoRest = false
        const restMs = rnd(pace.rest[0], pace.rest[1])
        autoNext = t + restMs
        if (mouseGroup.visible && Math.random() < 0.55) {
          S.demoMouse = t + Math.min(restMs * 0.75, 2400)
          S.lastMouse = t
        }
      } else {
        autoNext = t + rnd(pace.gap[0], pace.gap[1])
      }
      return
    }

    const word = AUTO_TYPING_WORDS[autoWordIdx % AUTO_TYPING_WORDS.length]
    const ch = word[autoCharIdx++]
    const code = charToCode(ch)
    keyDownInternal(code, t)
    autoHeldCode = code
    autoNext = t + rnd(pace.hold[0], pace.hold[1])
    if (autoCharIdx >= word.length) {
      autoCharIdx = 0
      autoWordIdx = (autoWordIdx + 1) % AUTO_TYPING_WORDS.length
      autoRest = true
    }
  }

  const BURST_KEYS = [
    'KeyQ',
    'KeyJ',
    'KeyA',
    'KeyK',
    'KeyD',
    'KeyW',
    'KeyL',
    'KeyS',
    'KeyF',
    'KeyZ',
    'KeyP',
    'KeyE',
    'Digit2',
    'KeyN',
    'Space',
    'KeyM',
    'KeyR',
  ]
  let burstIdx = 0

  function runBurst(t: number) {
    if (t >= S.burstUntil) {
      if (S.burstHeld) {
        keyUpInternal(S.burstHeld)
        S.burstHeld = null
      }
      return
    }
    if (t < S.burstNext) return
    if (S.burstHeld) {
      keyUpInternal(S.burstHeld)
      S.burstHeld = null
    }
    const code = BURST_KEYS[burstIdx++ % BURST_KEYS.length]
    keyDownInternal(code, t)
    S.burstHeld = code
    S.burstNext = t + rnd(55, 82)
  }

  const frame = createCatFrame({
    stageEl,
    renderer,
    scene,
    camera,
    reduceMotion,
    display,
    isDead: () => dead,
    isPaused: () => contextLost,
    scheduleFrame: scheduleNextFrame,
    M,
    desk,
    rig,
    S,
    isSleeping,
    zzz,
    speedHud,
    land,
    landTail,
    proj,
    runAutoTyping,
    runBurst,
  })

  // Stuck-key guard（仅在存在按住键鼠时运行，无活动立即停止）
  let shownKeys = new Set<string>()
  const activeButtons = new Set<string>()
  let buttonsAt = 0
  const HOLD_MAX = 1400
  const downAt = new Map<string, number>()
  let letGo: ReturnType<typeof setInterval> | undefined

  function stopLetGoTimer() {
    if (letGo !== undefined) {
      clearInterval(letGo)
      letGo = undefined
    }
  }

  function ensureLetGoTimer() {
    if (letGo !== undefined) return
    letGo = setInterval(() => {
      const t = performance.now()
      for (const [code, at] of downAt) {
        if (t - at > HOLD_MAX) {
          keyUpInternal(code)
          downAt.delete(code)
          shownKeys.delete(code)
        }
      }
      if (S.mouseDown && buttonsAt && t - buttonsAt > HOLD_MAX) {
        S.mouseDown = false
        activeButtons.clear()
        buttonsAt = 0
      }
      if (downAt.size === 0 && activeButtons.size === 0 && !S.mouseDown) {
        stopLetGoTimer()
      }
    }, 200)
  }

  function setOptions(o: TypingCatEngineOptions) {
    if ('showKeyboard' in o) board.visible = Boolean(o.showKeyboard)
    if ('showMouse' in o) mouseGroup.visible = Boolean(o.showMouse)
    if ('followKeys' in o) {
      followKeys = Boolean(o.followKeys)
      if (!followKeys) {
        ;[...S.down.keys()].forEach(keyUpInternal)
        shownKeys = new Set()
        downAt.clear()
      }
    }
    if ('showKeyChips' in o) {
      showKeyChips = Boolean(o.showKeyChips)
      if (!showKeyChips) {
        S.chips.forEach((c) => c.el.remove())
        S.chips = []
      }
    }
    if ('showOutline' in o) {
      display.showOutline = Boolean(o.showOutline)
      applyOutlineFilter()
    }
    if ('showSpeedBadge' in o) {
      display.showSpeedBadge = Boolean(o.showSpeedBadge)
      speedHud.style.display = display.showSpeedBadge ? 'inline-flex' : 'none'
    }
    if ('cameraYaw' in o) {
      display.cameraYawRad = (clamp(Number(o.cameraYaw) || 0, -30, 30) * Math.PI) / 180
    }
    if ('mirror' in o) {
      display.mirror = Boolean(o.mirror)
    }
    if ('allowPetting' in o) allowPetting = Boolean(o.allowPetting)
    if ('turboTailTyping' in o) display.turboTailTyping = Boolean(o.turboTailTyping)
    if ('turboSensitivity' in o && o.turboSensitivity) display.turboSensitivity = o.turboSensitivity
    if ('idleActivity' in o && o.idleActivity) {
      display.idleActivity = o.idleActivity
      if (display.idleActivity === 'off' && !S.manualAct) S.act = null
    }
    if ('loafOnIdle' in o) {
      display.loafOnIdle = Boolean(o.loafOnIdle)
      if (!display.loafOnIdle) S.wantLoaf = false
    }
    if ('leftMouse' in o) setHanded(Boolean(o.leftMouse))
    if ('deskTheme' in o && o.deskTheme) {
      currentDeskTheme = o.deskTheme
      applyDeskTheme(o.deskTheme)
    }
    if ('accessories' in o && o.accessories) accessoriesRig.setAccessories(o.accessories)
    if ('coat' in o || 'colors' in o) {
      applyCoat(o.coat ?? coat.id, 'colors' in o ? (o.colors ?? {}) : undefined)
    }
    if ('sleepMinutes' in o) {
      display.sleepAfterMs = o.sleepMinutes === 0 ? 0 : clamp(Number(o.sleepMinutes) || 5, 1, 120) * 60_000
    }
    if ('autoTyping' in o && o.autoTyping) {
      const prev = display.autoTyping
      display.autoTyping = o.autoTyping
      if (display.autoTyping === 'off') {
        releaseAutoKey()
      } else if (prev === 'off') {
        wake()
        autoNext = performance.now() + 260
      }
    }
    if ('shape' in o && o.shape) {
      setShape(o.shape)
    }
    wakeLoop()
  }

  function setShape(nextShape: Partial<TypingCatShapeParams>) {
    for (const spec of TYPING_CAT_SHAPE_SPECS) {
      const val = nextShape[spec.key]
      P[spec.key] = typeof val === 'number' && Number.isFinite(val) ? clamp(val, spec.min, spec.max) : spec.defaultValue
    }
    applyShape()
  }

  // Initial setup
  applyDeskTheme(initialOptions.deskTheme)
  applyCoat(initialOptions.coat, initialOptions.colors)
  if (initialOptions.accessories) accessoriesRig.setAccessories(initialOptions.accessories)
  if (initialOptions.shape) setShape(initialOptions.shape)
  else applyShape()
  setOptions(initialOptions)
  wakeLoop()

  return {
    coats: TYPING_CAT_COATS.map((c) => c.id),
    setInput(keySet, buttonSet) {
      const t = performance.now()
      lastManualInputAt = t
      for (const code of shownKeys) {
        if (!keySet.has(code)) {
          keyUpInternal(code)
          downAt.delete(code)
        }
      }
      for (const code of keySet) {
        if (!shownKeys.has(code)) {
          keyDownInternal(code, t)
          downAt.set(code, t)
        }
      }
      shownKeys = new Set(keySet)
      const prevDown = S.mouseDown
      const nextDown = buttonSet.size > 0
      if (nextDown !== prevDown) {
        wake(t)
        S.lastMouse = t
        S.mouseDown = nextDown
        buttonsAt = nextDown ? t : 0
      }
      if (downAt.size > 0 || S.mouseDown) ensureLetGoTimer()
      else stopLetGoTimer()
    },
    keyDown(code) {
      const t = performance.now()
      lastManualInputAt = t
      shownKeys.add(code)
      downAt.set(code, t)
      ensureLetGoTimer()
      keyDownInternal(code, t)
    },
    keyUp(code) {
      shownKeys.delete(code)
      downAt.delete(code)
      keyUpInternal(code)
      if (downAt.size === 0 && activeButtons.size === 0 && !S.mouseDown) stopLetGoTimer()
    },
    tapKey(code, durationMs = 130) {
      const t = performance.now()
      lastManualInputAt = t
      keyDownInternal(code, t)
      downAt.set(code, t)
      ensureLetGoTimer()
      scheduleTimeout(() => {
        keyUpInternal(code)
        downAt.delete(code)
        shownKeys.delete(code)
        if (downAt.size === 0 && activeButtons.size === 0 && !S.mouseDown) stopLetGoTimer()
      }, durationMs)
    },
    mouseDown(button = 'left') {
      const t = performance.now()
      lastManualInputAt = t
      activeButtons.add(button)
      wake(t)
      S.lastMouse = t
      S.mouseDown = true
      buttonsAt = t
      ensureLetGoTimer()
    },
    mouseUp(button = 'left') {
      activeButtons.delete(button)
      if (activeButtons.size === 0) {
        S.mouseDown = false
        buttonsAt = 0
        if (downAt.size === 0) stopLetGoTimer()
      }
    },
    mouseMoved(dx, dy) {
      const t = performance.now()
      lastManualInputAt = t
      wake(t)
      S.lastMouse = t
      const stepX = typeof dx === 'number' ? clamp(dx * 0.004, -0.09, 0.09) : rnd(-0.07, 0.07)
      const stepZ = typeof dy === 'number' ? clamp(dy * 0.004, -0.08, 0.08) : rnd(-0.06, 0.06)
      S.wigX = clamp(S.wigX + stepX, -0.16, 0.16)
      S.wigZ = clamp(S.wigZ + stepZ, -0.12, 0.12)
    },
    setOptions,
    setShape,
    pet(durationMs = 1500) {
      const t = performance.now()
      wake(t)
      S.petSide = Math.random() < 0.5 ? -1 : 1
      S.happyUntil = t + durationMs
    },
    spin() {
      wake()
      S.spinning = true
      S.spin = 0
    },
    sleep() {
      releaseAutoKey()
      S.sleepAt = performance.now() + 80
      S.lastKey = -1e9
      S.lastMouse = -1e9
      wakeLoop()
    },
    wake() {
      wake()
    },
    stretch() {
      triggerIdleAction('stretch', 1700)
    },
    yawn() {
      triggerIdleAction('yawn', 1900)
    },
    lick() {
      triggerIdleAction('lick', 3200)
    },
    pounce() {
      triggerIdleAction('pounce', 1150)
    },
    loaf() {
      const t = performance.now()
      wake(t)
      S.act = null
      S.manualAct = false
      S.lastKey = -1e9
      S.lastMouse = -1e9
      S.wantLoaf = true
    },
    burst(durationMs = 3000) {
      const t = performance.now()
      wake(t)
      S.burstUntil = t + durationMs
      S.burstNext = t
      S.rate = Math.max(S.rate, 6.8)
      S.fast = Math.max(S.fast, 0.45)
    },
    clear() {
      S.burstUntil = 0
      if (S.burstHeld) {
        keyUpInternal(S.burstHeld)
        S.burstHeld = null
      }
      releaseAutoKey()
      ;[...S.down.keys()].forEach(keyUpInternal)
      shownKeys = new Set()
      downAt.clear()
      activeButtons.clear()
      buttonsAt = 0
      S.mouseDown = false
      stopLetGoTimer()
    },
    state() {
      const t = performance.now()
      if (isSleeping(t)) return 'sleeping'
      if (S.pet || t < S.happyUntil) return 'petting'
      if (t - S.lastKey < 3000) return 'typing'
      if (mouseGroup.visible && t - S.lastMouse < 2200) return 'mouse'
      return 'idle'
    },
    destroy() {
      dead = true
      stopLetGoTimer()
      timers.forEach((id) => clearTimeout(id))
      timers.clear()
      if (raf) cancelAnimationFrame(raf)
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost)
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored)
      offs.forEach((f) => f())
      S.chips.forEach((c) => c.el.remove())
      S.chips = []
      zzz.remove()
      speedHud.remove()

      const disposedGeos = new Set<THREE.BufferGeometry>()
      const disposedMats = new Set<THREE.Material>()
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (obj.geometry && !disposedGeos.has(obj.geometry)) {
            disposedGeos.add(obj.geometry)
            obj.geometry.dispose()
          }
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
          for (const mat of mats) {
            if (mat && !disposedMats.has(mat)) {
              disposedMats.add(mat)
              mat.dispose()
            }
          }
        }
      })
      bodyTex.t.dispose()
      headTex.t.dispose()
      renderer.domElement.remove()
      renderer.dispose()
    },
  }
}
