import { resolveTypingCatShape } from '@vtsuru/shared'
import * as THREE from 'three'

import { createTypingCatKeyChips } from './typing-cat-key-chips'
import { createTypingCatKeyboard } from './typing-cat-keyboard'
import { createTypingCatIdle, createTypingCatPointer } from './typing-cat-motion'

export type TypingCatCoatId = 'tuxedo' | 'orange' | 'tabby' | 'calico' | 'white' | 'blue'
export type TypingCatDeskThemeId = 'classic' | 'dark' | 'sakura' | 'mint' | 'cyber'

interface CoatPalette {
  head: string
  body: string
  limbs: string
  ear: string
  inner: string
  tail: string
  paws: string
  eye: string
  eyeRight: string
  pupil: string
  blush: string
  whisker: string
  stripe: string
  line: string
}

const COAT_PALETTES: Record<TypingCatCoatId, CoatPalette> = {
  tuxedo: {
    head: '#151515',
    body: '#151515',
    limbs: '#151515',
    ear: '#151515',
    inner: '#151515',
    tail: '#151515',
    paws: '#f8f6ef',
    eye: '#e2b93b',
    eyeRight: '#e2b93b',
    pupil: '#0b0b0b',
    blush: '#f08f9c',
    whisker: '#f4f4ee',
    stripe: '#151515',
    line: '#8b8f86',
  },
  orange: {
    head: '#e9973f',
    body: '#e9973f',
    limbs: '#e9973f',
    ear: '#e9973f',
    inner: '#e9973f',
    tail: '#e9973f',
    paws: '#fbe8c9',
    eye: '#5c8a3a',
    eyeRight: '#5c8a3a',
    pupil: '#0b0b0b',
    blush: '#f08f9c',
    whisker: '#fffaf0',
    stripe: '#c26a1f',
    line: '#7a4312',
  },
  tabby: {
    head: '#a08a6c',
    body: '#a08a6c',
    limbs: '#a08a6c',
    ear: '#a08a6c',
    inner: '#d9a79a',
    tail: '#a08a6c',
    paws: '#a08a6c',
    eye: '#8fae4a',
    eyeRight: '#8fae4a',
    pupil: '#0b0b0b',
    blush: '#f08f9c',
    whisker: '#f4f0e4',
    stripe: '#4d3d2b',
    line: '#3f3324',
  },
  calico: {
    head: '#f8f6ef',
    body: '#f8f6ef',
    limbs: '#f8f6ef',
    ear: '#f8f6ef',
    inner: '#f2b9b0',
    tail: '#1d1c1a',
    paws: '#f8f6ef',
    eye: '#c79a2e',
    eyeRight: '#c79a2e',
    pupil: '#0b0b0b',
    blush: '#f08f9c',
    whisker: '#b5b1a2',
    stripe: '#f8f6ef',
    line: '#8a8676',
  },
  white: {
    head: '#f8f6ef',
    body: '#f8f6ef',
    limbs: '#f8f6ef',
    ear: '#f8f6ef',
    inner: '#f2b9b0',
    tail: '#f8f6ef',
    paws: '#f8f6ef',
    eye: '#5aa9c9',
    eyeRight: '#5aa9c9',
    pupil: '#0b0b0b',
    blush: '#f08f9c',
    whisker: '#b5b1a2',
    stripe: '#f8f6ef',
    line: '#8a8676',
  },
  blue: {
    head: '#8090a0',
    body: '#8090a0',
    limbs: '#8090a0',
    ear: '#8090a0',
    inner: '#c59aa0',
    tail: '#8090a0',
    paws: '#8090a0',
    eye: '#e0a63a',
    eyeRight: '#e0a63a',
    pupil: '#0b0b0b',
    blush: '#f08f9c',
    whisker: '#f4f4ee',
    stripe: '#667686',
    line: '#3c4650',
  },
}

const DESK_PALETTES: Record<
  TypingCatDeskThemeId,
  { base: string; plain: string; accent: string; mouse: string; hit: string }
> = {
  classic: {
    base: '#22231f',
    plain: '#fbfbf3',
    accent: '#f2b25c',
    mouse: '#fbfbf3',
    hit: '#38bdf8',
  },
  dark: { base: '#13151a', plain: '#2a2e39', accent: '#6366f1', mouse: '#2a2e39', hit: '#38bdf8' },
  sakura: {
    base: '#7a4b5c',
    plain: '#fff5f8',
    accent: '#f472b6',
    mouse: '#fff5f8',
    hit: '#fb7185',
  },
  mint: { base: '#31524a', plain: '#f5fbf8', accent: '#34d399', mouse: '#f5fbf8', hit: '#10b981' },
  cyber: { base: '#171126', plain: '#2b2044', accent: '#f43f5e', mouse: '#2b2044', hit: '#22d3ee' },
}

export interface TypingCatOptions {
  coat: TypingCatCoatId
  deskTheme: TypingCatDeskThemeId
  showKeyboard: boolean
  followKeys: boolean
  showKeyChips: boolean
  showMouse: boolean
  leftMouse: boolean
  showOutline: boolean
  mirror: boolean
  cameraYaw: number
  sleepMinutes: number
  autoTyping: string
  idleActivity: string
  loafOnIdle: boolean
  allowPetting: boolean
  turboTailTyping: boolean
  turboSensitivity: string
  accessories: {
    headphones: boolean
    collar: boolean
    glasses: boolean
    crown: boolean
  }
  colors: Record<string, unknown>
  shape: Record<string, unknown>
}

export interface TypingCatController {
  setOptions: (opts: TypingCatOptions) => void
  tapKey: (code: string) => void
  keyDown: (code: string) => void
  keyUp: (code: string) => void
  mouseDown: (button: string) => void
  mouseUp: (button: string) => void
  mouseMove: (dx: number, dy: number) => void
  clearInput: () => void
  triggerAction: (type: string) => void
  destroy: () => void
}

function readColorHex(colors: Record<string, unknown>, key: string, fallback: string): string {
  const v = colors[key]
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim() : fallback
}

function faceDepth(x: number, y: number) {
  return 0.62 * Math.sqrt(Math.max(0, 1 - (x / 0.6944) ** 2 - (y / 0.5828) ** 2))
}

function outlineFilter(color: THREE.Color) {
  const luminance = color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722
  const outline = luminance > 0.72 ? '#b5b1a2' : '#f1eee2'
  return [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]
    .map(([x, y]) => `drop-shadow(${x}px ${y}px 0 ${outline})`)
    .join(' ')
}

export function mountTypingCatScene(
  container: HTMLElement,
  initialOpts: TypingCatOptions,
  onKpmChange?: (kpm: number) => void,
): TypingCatController {
  let opts = initialOpts
  const width = Math.max(220, container.clientWidth || 360)
  const height = Math.max(200, container.clientHeight || 280)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50)
  camera.position.set(0, 2.55, 5.2)
  camera.lookAt(0, 0.45, 0)

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(width, height)
  renderer.setClearColor(0x000000, 0)
  container.innerHTML = ''
  container.appendChild(renderer.domElement)

  const ambientLight = new THREE.AmbientLight(0xffffff, 1.15)
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.9)
  dirLight.position.set(2.5, 4.5, 3.5)
  scene.add(ambientLight, dirLight)

  const rootGroup = new THREE.Group()
  scene.add(rootGroup)

  const catGroup = new THREE.Group()
  rootGroup.add(catGroup)

  // Materials
  const headMat = new THREE.MeshToonMaterial()
  const bodyMat = new THREE.MeshToonMaterial()
  const pawMat = new THREE.MeshToonMaterial()
  const earMat = new THREE.MeshToonMaterial()
  const limbMat = new THREE.MeshToonMaterial()
  const whiskerMat = new THREE.MeshBasicMaterial()
  const earInnerMat = new THREE.MeshToonMaterial()
  const eyeMatL = new THREE.MeshBasicMaterial()
  const eyeMatR = new THREE.MeshBasicMaterial()
  const pupilMat = new THREE.MeshBasicMaterial()
  const blushMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 })
  const tailMat = new THREE.MeshToonMaterial()
  const deskMat = new THREE.MeshToonMaterial()
  const keyMat = new THREE.MeshToonMaterial()
  const keyAccentMat = new THREE.MeshToonMaterial()
  const mouseMat = new THREE.MeshToonMaterial()
  const accMat = new THREE.MeshToonMaterial({ color: '#f59e0b' })
  const phoneMat = new THREE.MeshToonMaterial({ color: '#38bdf8' })
  const glassMat = new THREE.MeshBasicMaterial({ color: '#1e293b' })

  // Cat body
  const bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(0.72, 24, 20), bodyMat)
  bodyMesh.scale.set(1.05, 0.88, 1.12)
  bodyMesh.position.set(0, 0.45, -0.35)
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 16), bodyMat)
  shoulders.position.set(0, 0.82, -0.16)
  const neckMesh = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 16), bodyMat)
  neckMesh.position.set(0, 0.99, -0.13)
  catGroup.add(bodyMesh, shoulders, neckMesh)

  // Head group
  const headGroup = new THREE.Group()
  headGroup.position.set(0, 1.16, -0.1)
  catGroup.add(headGroup)

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.62, 26, 22), headMat)
  headMesh.scale.set(1.12, 0.94, 1.0)
  headGroup.add(headMesh)

  const earGeo = new THREE.ConeGeometry(0.24, 0.42, 4)
  const innerGeo = new THREE.ConeGeometry(0.14, 0.28, 4)
  const ears = [-1, 1].map((side) => {
    const group = new THREE.Group()
    const outer = new THREE.Mesh(earGeo, earMat)
    outer.rotation.set(0, -side * 0.4, -side * 0.35)
    const inner = new THREE.Mesh(innerGeo, earInnerMat)
    inner.position.set(-side * 0.02, -0.02, 0.08)
    inner.rotation.copy(outer.rotation)
    group.add(outer, inner)
    headGroup.add(group)
    return { side, group }
  })

  const eyeGeo = new THREE.SphereGeometry(0.11, 16, 16)
  const pupilGeo = new THREE.SphereGeometry(0.065, 12, 12)
  const eyes = [eyeMatL, eyeMatR].map((material, index) => {
    const group = new THREE.Group()
    const iris = new THREE.Mesh(eyeGeo, material)
    iris.scale.set(1, 1.15, 0.55)
    const pupil = new THREE.Mesh(pupilGeo, pupilMat)
    pupil.position.z = 0.05
    pupil.scale.set(0.8, 1.1, 0.5)
    group.add(iris, pupil)
    headGroup.add(group)
    return { side: index === 0 ? -1 : 1, group }
  })

  const blushGeo = new THREE.SphereGeometry(0.09, 12, 12)
  const blushL = new THREE.Mesh(blushGeo, blushMat)
  blushL.position.set(-0.38, -0.08, 0.52)
  blushL.scale.set(1.2, 0.65, 0.35)
  const blushR = new THREE.Mesh(blushGeo, blushMat)
  blushR.position.set(0.38, -0.08, 0.52)
  blushR.scale.set(1.2, 0.65, 0.35)

  headGroup.add(blushL, blushR)

  const whiskerGeo = new THREE.CapsuleGeometry(0.009, 0.25, 4, 8)
  const whiskers = [-1, 1].flatMap((side) =>
    [-1, 0, 1].map((row) => {
      const mesh = new THREE.Mesh(whiskerGeo, whiskerMat)
      mesh.rotation.set(0, 0, side * (Math.PI / 2 - row * 0.18))
      headGroup.add(mesh)
      return { side, row, mesh }
    }),
  )

  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), glassMat)
  mouth.position.set(0, -0.23, 0.56)
  mouth.visible = false
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), blushMat.clone())
  tongue.material.transparent = false
  tongue.material.opacity = 1
  tongue.position.set(0.1, -0.28, 0.56)
  tongue.visible = false
  headGroup.add(mouth, tongue)

  // Accessories
  const headphonesGroup = new THREE.Group()
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.06, 10, 28, Math.PI), phoneMat)
  band.position.set(0, 0.14, 0)
  const cupGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 18)
  const cupL = new THREE.Mesh(cupGeo, phoneMat)
  cupL.rotation.z = Math.PI / 2
  cupL.position.set(-0.68, 0.08, 0)
  const cupR = new THREE.Mesh(cupGeo, phoneMat)
  cupR.rotation.z = Math.PI / 2
  cupR.position.set(0.68, 0.08, 0)
  headphonesGroup.add(band, cupL, cupR)
  headGroup.add(headphonesGroup)

  const glassesGroup = new THREE.Group()
  const rimGeo = new THREE.TorusGeometry(0.15, 0.018, 8, 24)
  const rimL = new THREE.Mesh(rimGeo, glassMat)
  rimL.position.set(-0.24, 0.06, 0.62)
  const rimR = new THREE.Mesh(rimGeo, glassMat)
  rimR.position.set(0.24, 0.06, 0.62)
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.02), glassMat)
  bridge.position.set(0, 0.08, 0.62)
  glassesGroup.add(rimL, rimR, bridge)
  headGroup.add(glassesGroup)

  const crownGroup = new THREE.Group()
  const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.16, 6), accMat)
  crownBase.position.set(0, 0.64, 0)
  crownGroup.add(crownBase)
  headGroup.add(crownGroup)

  const collarGroup = new THREE.Group()
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.055, 10, 28), accMat)
  collarRing.rotation.x = Math.PI / 2
  collarRing.position.set(0, 0.78, -0.1)
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), accMat)
  bell.position.set(0, 0.7, 0.35)
  collarGroup.add(collarRing, bell)
  catGroup.add(collarGroup)

  const limbGeo = new THREE.CapsuleGeometry(0.14, 0.31, 8, 12)
  const toeGeo = new THREE.SphereGeometry(0.15, 16, 12)
  const paws = [-1, 1].map((side) => {
    const group = new THREE.Group()
    const limb = new THREE.Mesh(limbGeo, limbMat)
    limb.position.y = 0.19
    const foot = new THREE.Mesh(toeGeo, pawMat)
    foot.scale.set(1, 0.85, 1.08)
    group.rotation.x = Math.PI / 2.6
    group.add(limb, foot)
    catGroup.add(group)
    return { side, group, limb, foot }
  })
  const [pawL, pawR] = paws.map(({ group }) => group) as [THREE.Group, THREE.Group]

  // Tail
  const tailGroup = new THREE.Group()
  tailGroup.position.set(0, 0.36, -0.98)
  const tailMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.65, 8, 12), tailMat)
  tailMesh.position.set(0, 0.32, -0.15)
  tailMesh.rotation.x = -0.65
  tailGroup.add(tailMesh)
  catGroup.add(tailGroup)

  const keyboard = createTypingCatKeyboard(deskMat, keyMat, keyAccentMat)
  const keyChips = createTypingCatKeyChips(container)
  const heldKeys = new Map<string, number>()
  rootGroup.add(keyboard.group)

  const mouseGroup = new THREE.Group()
  const mouseMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.24, 8, 14), mouseMat)
  mouseMesh.rotation.x = Math.PI / 2
  mouseMesh.scale.set(1.05, 1, 0.62)
  mouseMesh.position.set(1.25, 0.09, 0.78)
  mouseGroup.add(mouseMesh)
  rootGroup.add(mouseGroup)

  const baseShape = resolveTypingCatShape({})
  let previousShape: Record<string, unknown> | undefined
  let shape = baseShape
  let bodyScaleY = 0.88
  let eyeSize = 1
  let pawOffset = 0.42
  let headOffset = 0

  function applyShape(input: Record<string, unknown>) {
    shape = resolveTypingCatShape(input)
    const headScale = shape.headSize / baseShape.headSize
    const bodyWidth = shape.bodyW / baseShape.bodyW
    bodyScaleY = (0.88 * shape.bodyH) / baseShape.bodyH
    eyeSize = shape.eyeSize / baseShape.eyeSize
    pawOffset = (0.42 * shape.legGap) / baseShape.legGap
    headOffset = shape.neck - baseShape.neck
    headGroup.scale.set(
      (headScale * shape.headW) / baseShape.headW,
      (headScale * shape.headH) / baseShape.headH,
      headScale,
    )
    bodyMesh.scale.x = 1.05 * bodyWidth
    shoulders.scale.x = (bodyWidth * shape.shoulderW) / baseShape.shoulderW
    neckMesh.scale.x = shape.neckW / baseShape.neckW
    collarGroup.scale.x = neckMesh.scale.x
    const eyeY = 0.06 + shape.eyeY - baseShape.eyeY
    for (const { side, group } of eyes) {
      const x = (side * 0.24 * shape.eyeSpread) / baseShape.eyeSpread
      group.position.set(x, eyeY, faceDepth(x, eyeY))
      group.rotation.z = side * (shape.eyeTilt - baseShape.eyeTilt)
    }
    for (const { side, group } of ears) {
      group.position.set((side * 0.42 * shape.earSpread) / baseShape.earSpread, 0.52, -0.02)
      group.scale.setScalar(shape.earSize / baseShape.earSize)
    }
    for (const { side, row, mesh } of whiskers) {
      const y = -0.13 + (eyeY - 0.06) * 0.35 + shape.whiskY - baseShape.whiskY + row * 0.045
      mesh.position.set(side * 0.5, y, faceDepth(side * 0.39, y))
    }
    for (const { limb, foot } of paws) {
      const thick = shape.legThick / baseShape.legThick
      const size = shape.footSize / baseShape.footSize
      limb.scale.set(thick, 1, thick)
      foot.scale.set(size, size * 0.85, size * 1.08)
    }
    const tailWidth = shape.tailThick / baseShape.tailThick
    tailMesh.scale.set(tailWidth, 1, tailWidth)
  }

  const applyOptions = (next: TypingCatOptions) => {
    opts = next
    const coat = COAT_PALETTES[next.coat] ?? COAT_PALETTES.tuxedo
    const desk = DESK_PALETTES[next.deskTheme] ?? DESK_PALETTES.classic

    headMat.color.set(readColorHex(next.colors, 'head', coat.head))
    bodyMat.color.set(readColorHex(next.colors, 'body', coat.body))
    earMat.color.set(readColorHex(next.colors, 'ear', coat.ear))
    limbMat.color.set(readColorHex(next.colors, 'limbs', coat.limbs))
    whiskerMat.color.set(readColorHex(next.colors, 'whisker', coat.whisker))
    pawMat.color.set(readColorHex(next.colors, 'paws', readColorHex(next.colors, 'paw', coat.paws)))
    earInnerMat.color.set(
      readColorHex(next.colors, 'inner', readColorHex(next.colors, 'earInner', coat.inner)),
    )
    tailMat.color.set(readColorHex(next.colors, 'tail', coat.tail))
    eyeMatL.color.set(readColorHex(next.colors, 'eye', coat.eye))
    eyeMatR.color.set(
      readColorHex(next.colors, 'eyeRight', readColorHex(next.colors, 'eye', coat.eyeRight)),
    )
    pupilMat.color.set(readColorHex(next.colors, 'pupil', coat.pupil))
    blushMat.color.set(readColorHex(next.colors, 'blush', coat.blush))

    deskMat.color.set(readColorHex(next.colors, 'deskTop', desk.base))
    keyMat.color.set(readColorHex(next.colors, 'keycap', desk.plain))
    keyAccentMat.color.set(desk.accent)
    mouseMat.color.set(readColorHex(next.colors, 'mouseBody', desk.mouse))

    renderer.domElement.style.filter = next.showOutline ? outlineFilter(bodyMat.color) : ''
    if (next.shape !== previousShape) {
      previousShape = next.shape
      applyShape(next.shape)
    }

    headphonesGroup.visible = next.accessories.headphones
    collarGroup.visible = next.accessories.collar
    glassesGroup.visible = next.accessories.glasses
    crownGroup.visible = next.accessories.crown

    keyboard.group.visible = next.showKeyboard
    mouseGroup.visible = next.showMouse
    mouseGroup.position.x = next.leftMouse ? -2.5 : 0
    rootGroup.scale.x = next.mirror ? -1 : 1
    rootGroup.rotation.y = (next.cameraYaw * Math.PI) / 180
    if (!next.showKeyChips || !next.followKeys) keyChips.clear()
  }

  applyOptions(initialOpts)

  let leftTap = 0
  let rightTap = 0
  const pointer = createTypingCatPointer()
  const idle = createTypingCatIdle()
  let petRemain = 0
  let spinRemain = 0
  let pounceStartedAt = -Infinity
  let sleeping = false
  let lastInputAt = performance.now()
  let lastAutoTapAt = 0
  const hitTimes: number[] = []
  let typingRate = 0
  let tailSpeed = 0
  let tailPhase = 0
  let leftKey: THREE.Mesh | undefined
  let rightKey: THREE.Mesh | undefined

  const wakeForInput = (now: number) => {
    sleeping = false
    lastInputAt = now
    idle.clear()
  }

  const clearInput = () => {
    heldKeys.clear()
    keyChips.clear()
    pointer.clear()
    leftTap = 0
    rightTap = 0
  }

  const recordTap = (code: string, hold = false) => {
    if (!code) return
    const now = performance.now()
    if (hold) {
      if ((heldKeys.get(code) ?? 0) > now) return
      heldKeys.set(code, now + 1400)
    }
    wakeForInput(now)
    hitTimes.push(now)
    typingRate++
    const key = keyboard.keys.get(code)
    const isRight = /Key[YUIOHJKLMNP]|Enter|Backspace|ShiftRight/i.test(code)
    if (isRight) {
      rightTap = 1
      rightKey = opts.followKeys ? key?.mesh : undefined
    } else {
      leftTap = 1
      leftKey = opts.followKeys ? key?.mesh : undefined
    }
    if (key && opts.followKeys && opts.showKeyChips) keyChips.show(code, key.label, key.mesh, hold)
  }

  const releaseKey = (code: string) => {
    heldKeys.delete(code)
    keyChips.release(code)
  }

  const onResize = () => {
    const w = Math.max(220, container.clientWidth || 360)
    const h = Math.max(200, container.clientHeight || 280)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
  }
  const ro = new ResizeObserver(onResize)
  ro.observe(container)

  const onClick = () => {
    if (opts.allowPetting) petRemain = 1.6
  }
  renderer.domElement.addEventListener('click', onClick)

  const mousePawTarget = new THREE.Vector3()
  let rafId = 0
  let lastTs = performance.now()
  let lastKpmEmit = 0
  const burstTimers = new Set<number>()
  const scheduleBurstTap = (code: string, delay: number) => {
    const timer = window.setTimeout(() => {
      burstTimers.delete(timer)
      recordTap(code)
    }, delay)
    burstTimers.add(timer)
  }

  const animate = (now: number) => {
    const dt = Math.min(0.05, (now - lastTs) / 1000)
    lastTs = now

    // Auto typing demo
    if (!sleeping && opts.autoTyping !== 'off') {
      const interval = opts.autoTyping === 'fast' ? 110 : opts.autoTyping === 'normal' ? 220 : 420
      if (now - lastAutoTapAt >= interval) {
        lastAutoTapAt = now
        recordTap(Math.random() > 0.5 ? 'KeyF' : 'KeyJ')
      }
    }

    // Sleep check
    if (opts.sleepMinutes > 0 && now - lastInputAt > opts.sleepMinutes * 60_000) {
      sleeping = true
    }

    // KPM tracking
    while (hitTimes.length > 0 && now - hitTimes[0]! > 60_000) {
      hitTimes.shift()
    }
    if (now - lastKpmEmit > 500) {
      lastKpmEmit = now
      onKpmChange?.(hitTimes.length)
    }

    leftTap = Math.max(0, leftTap - dt * 6.5)
    rightTap = Math.max(0, rightTap - dt * 6.5)
    const mouse = pointer.advance(dt)
    petRemain = Math.max(0, petRemain - dt)
    spinRemain = Math.max(0, spinRemain - dt)

    typingRate *= Math.exp(-dt * 1.2)
    const bounds =
      opts.turboSensitivity === 'easy'
        ? [2, 4.2]
        : opts.turboSensitivity === 'hard'
          ? [4.2, 7.6]
          : [2.8, 5.6]
    const targetSpeed =
      opts.turboTailTyping && !sleeping
        ? THREE.MathUtils.smoothstep(typingRate, bounds[0]!, bounds[1]!)
        : 0
    tailSpeed = THREE.MathUtils.lerp(tailSpeed, targetSpeed, 1 - Math.exp(-dt * 6))
    const t = now / 1000

    const pose = idle.advance(now, dt, lastInputAt, sleeping, opts.idleActivity, opts.loafOnIdle)
    const poseHeight = 1 - pose.loaf * 0.32 - pose.stretch * 0.15
    bodyMesh.scale.y = bodyScaleY * poseHeight
    mouth.visible = pose.yawn > 0.05
    mouth.scale.set(0.65, pose.yawn * 0.8, 0.25)
    tongue.visible = pose.lick > 0.05
    tongue.scale.set(0.8, pose.lick, 0.3)

    const mouseX = opts.leftMouse ? -1.25 : 1.25
    mouseMesh.position.set(1.25 + mouse.x, mouse.pressed ? 0.055 : 0.09, 0.78 + mouse.z)
    const mouseReach = opts.showMouse ? mouse.reach : 0
    shoulders.position.y = 0.82 * poseHeight
    neckMesh.position.y = 0.99 * poseHeight + headOffset * 0.5
    const pawZ = 0.48 + pose.stretch * 0.32 - pose.loaf * 0.21
    pawL.position.set(
      THREE.MathUtils.lerp(-pawOffset, leftKey?.position.x ?? -pawOffset, leftTap),
      0.42 - leftTap * 0.22,
      THREE.MathUtils.lerp(pawZ, leftKey?.position.z ?? pawZ, leftTap),
    )
    pawR.position.set(
      THREE.MathUtils.lerp(pawOffset, rightKey?.position.x ?? pawOffset, rightTap),
      0.42 - rightTap * 0.22 + pose.lick * 0.46,
      THREE.MathUtils.lerp(pawZ, rightKey?.position.z ?? pawZ, rightTap),
    )
    const mousePaw = opts.leftMouse ? pawL : pawR
    mousePaw.position.lerp(
      mousePawTarget.set(mouseX + mouse.x, mouse.pressed ? 0.21 : 0.28, 0.78 + mouse.z),
      mouseReach,
    )
    for (const { mesh } of keyboard.keys.values()) {
      const tapped = (leftTap > 0.2 && mesh === leftKey) || (rightTap > 0.2 && mesh === rightKey)
      mesh.position.y = tapped ? 0.11 : 0.14
    }
    for (const [code, expiresAt] of heldKeys) {
      if (now >= expiresAt) heldKeys.delete(code)
    }

    // Head / idle / sleep motion
    if (sleeping) {
      headGroup.position.y = 0.96 + headOffset
      headGroup.rotation.x = 0.35
      for (const { group } of eyes) group.scale.set(eyeSize, eyeSize * 0.105, 1)
    } else {
      const blink = Math.sin(t * 1.1) > 0.985
      const openness = blink || petRemain > 0 ? 0.12 : 1
      for (const { group } of eyes) group.scale.set(eyeSize, eyeSize * openness, 1)
      headGroup.position.y =
        1.16 + headOffset + Math.sin(t * 2.4) * 0.025 - pose.loaf * 0.22 - pose.stretch * 0.19
      headGroup.rotation.x =
        (petRemain > 0 ? -0.15 : Math.sin(t * 1.4) * 0.04) - pose.yawn * 0.19 + pose.lick * 0.22
      headGroup.rotation.z = petRemain > 0 ? Math.sin(t * 8) * 0.09 : Math.sin(t * 0.9) * 0.03
    }

    blushMat.opacity = petRemain > 0 ? 0.75 : 0
    const pounce = Math.min(1, (now - pounceStartedAt) / 550)
    const jump = Math.sin(pounce * Math.PI)
    catGroup.position.y = jump * 0.32
    catGroup.position.z = jump * 0.38
    catGroup.rotation.y = spinRemain > 0 ? (1 - spinRemain) * Math.PI * 2 : 0
    tailPhase += dt * THREE.MathUtils.lerp(3.2, 12, tailSpeed)
    tailGroup.rotation.z = Math.sin(tailPhase) * THREE.MathUtils.lerp(0.25, 0.48, tailSpeed)

    renderer.render(scene, camera)
    keyChips.update(now, camera, renderer)
    rafId = requestAnimationFrame(animate)
  }

  rafId = requestAnimationFrame(animate)

  return {
    setOptions: applyOptions,
    tapKey: (code) => recordTap(code),
    keyDown: (code) => recordTap(code, true),
    keyUp: releaseKey,
    mouseDown: (button) => {
      wakeForInput(performance.now())
      pointer.down(button)
    },
    mouseUp: pointer.up,
    mouseMove: (dx, dy) => {
      if (!dx && !dy) return
      wakeForInput(performance.now())
      pointer.move(dx, dy)
    },
    clearInput,
    triggerAction: (type: string) => {
      if (type === 'PET') petRemain = 1.8
      else if (type === 'SPIN') spinRemain = 1.0
      else if (type === 'POUNCE') {
        pounceStartedAt = performance.now()
        wakeForInput(pounceStartedAt)
      } else if (type === 'SLEEP') {
        idle.clear()
        sleeping = true
      } else if (type === 'WAKE') wakeForInput(performance.now())
      else if (type === 'BURST') {
        recordTap('KeyF')
        scheduleBurstTap('KeyJ', 90)
        scheduleBurstTap('KeyD', 180)
      } else if (type === 'CLEAR') {
        for (const timer of burstTimers) window.clearTimeout(timer)
        burstTimers.clear()
        hitTimes.length = 0
        typingRate = 0
        clearInput()
        wakeForInput(performance.now())
      } else {
        const now = performance.now()
        if (!idle.action(type, now)) return
        sleeping = false
        lastInputAt = now
      }
    },
    destroy: () => {
      cancelAnimationFrame(rafId)
      for (const timer of burstTimers) window.clearTimeout(timer)
      ro.disconnect()
      renderer.domElement.removeEventListener('click', onClick)
      keyChips.clear()
      keyboard.dispose()
      renderer.dispose()
      container.innerHTML = ''
    },
  }
}
