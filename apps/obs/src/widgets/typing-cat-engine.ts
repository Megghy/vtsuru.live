import * as THREE from 'three'

import { createTypingCatKeyChips } from './typing-cat-key-chips'
import { createTypingCatKeyboard } from './typing-cat-keyboard'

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
  mouseHit: (button?: string) => void
  triggerAction: (type: string) => void
  destroy: () => void
}

function readColorHex(colors: Record<string, unknown>, key: string, fallback: string): string {
  const v = colors[key]
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim() : fallback
}

function readShapeNum(shape: Record<string, unknown>, key: string, fallback: number): number {
  const v = Number(shape[key])
  return Number.isFinite(v) ? v : fallback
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
  catGroup.add(bodyMesh)

  // Head group
  const headGroup = new THREE.Group()
  headGroup.position.set(0, 1.16, -0.1)
  catGroup.add(headGroup)

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.62, 26, 22), headMat)
  headMesh.scale.set(1.12, 0.94, 1.0)
  headGroup.add(headMesh)

  // Ears
  const earGeo = new THREE.ConeGeometry(0.24, 0.42, 4)
  const earL = new THREE.Mesh(earGeo, headMat)
  earL.position.set(-0.42, 0.52, -0.02)
  earL.rotation.set(0, 0.4, 0.35)
  const earR = new THREE.Mesh(earGeo, headMat)
  earR.position.set(0.42, 0.52, -0.02)
  earR.rotation.set(0, -0.4, -0.35)
  headGroup.add(earL, earR)

  const innerGeo = new THREE.ConeGeometry(0.14, 0.28, 4)
  const earInnerL = new THREE.Mesh(innerGeo, earInnerMat)
  earInnerL.position.set(-0.4, 0.5, 0.06)
  earInnerL.rotation.copy(earL.rotation)
  const earInnerR = new THREE.Mesh(innerGeo, earInnerMat)
  earInnerR.position.set(0.4, 0.5, 0.06)
  earInnerR.rotation.copy(earR.rotation)
  headGroup.add(earInnerL, earInnerR)

  // Eyes + Pupils + Blush
  const eyeGeo = new THREE.SphereGeometry(0.11, 16, 16)
  const eyeL = new THREE.Mesh(eyeGeo, eyeMatL)
  eyeL.position.set(-0.24, 0.06, 0.54)
  eyeL.scale.set(1, 1.15, 0.55)
  const eyeR = new THREE.Mesh(eyeGeo, eyeMatR)
  eyeR.position.set(0.24, 0.06, 0.54)
  eyeR.scale.set(1, 1.15, 0.55)

  const pupilGeo = new THREE.SphereGeometry(0.065, 12, 12)
  const pupilL = new THREE.Mesh(pupilGeo, pupilMat)
  pupilL.position.set(-0.24, 0.06, 0.59)
  pupilL.scale.set(0.8, 1.1, 0.5)
  const pupilR = new THREE.Mesh(pupilGeo, pupilMat)
  pupilR.position.set(0.24, 0.06, 0.59)
  pupilR.scale.set(0.8, 1.1, 0.5)

  const blushGeo = new THREE.SphereGeometry(0.09, 12, 12)
  const blushL = new THREE.Mesh(blushGeo, blushMat)
  blushL.position.set(-0.38, -0.08, 0.52)
  blushL.scale.set(1.2, 0.65, 0.35)
  const blushR = new THREE.Mesh(blushGeo, blushMat)
  blushR.position.set(0.38, -0.08, 0.52)
  blushR.scale.set(1.2, 0.65, 0.35)

  headGroup.add(eyeL, eyeR, pupilL, pupilR, blushL, blushR)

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

  // Paws
  const pawGeo = new THREE.CapsuleGeometry(0.14, 0.34, 8, 12)
  const pawL = new THREE.Mesh(pawGeo, pawMat)
  pawL.position.set(-0.42, 0.42, 0.48)
  pawL.rotation.x = Math.PI / 2.6
  const pawR = new THREE.Mesh(pawGeo, pawMat)
  pawR.position.set(0.42, 0.42, 0.48)
  pawR.rotation.x = Math.PI / 2.6
  catGroup.add(pawL, pawR)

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

  const applyOptions = (next: TypingCatOptions) => {
    opts = next
    const coat = COAT_PALETTES[next.coat] ?? COAT_PALETTES.tuxedo
    const desk = DESK_PALETTES[next.deskTheme] ?? DESK_PALETTES.classic

    headMat.color.set(readColorHex(next.colors, 'head', coat.head))
    bodyMat.color.set(readColorHex(next.colors, 'body', coat.body))
    pawMat.color.set(readColorHex(next.colors, 'paws', coat.paws))
    earInnerMat.color.set(readColorHex(next.colors, 'inner', coat.inner))
    tailMat.color.set(readColorHex(next.colors, 'tail', coat.tail))
    eyeMatL.color.set(readColorHex(next.colors, 'eye', coat.eye))
    eyeMatR.color.set(
      readColorHex(next.colors, 'eyeRight', readColorHex(next.colors, 'eye', coat.eyeRight)),
    )
    pupilMat.color.set(readColorHex(next.colors, 'pupil', coat.pupil))
    blushMat.color.set(readColorHex(next.colors, 'blush', coat.blush))

    deskMat.color.set(desk.base)
    keyMat.color.set(desk.plain)
    keyAccentMat.color.set(desk.accent)
    mouseMat.color.set(desk.mouse)

    const headScale = readShapeNum(next.shape, 'headSize', 0.86) / 0.86
    const bodyW = readShapeNum(next.shape, 'bodyW', 0.86) / 0.86
    const bodyH = readShapeNum(next.shape, 'bodyH', 0.98) / 0.98
    const eyeSize = readShapeNum(next.shape, 'eyeSize', 1.2) / 1.2
    headGroup.scale.setScalar(headScale)
    bodyMesh.scale.set(1.05 * bodyW, 0.88 * bodyH, 1.12)
    eyeL.scale.set(eyeSize, 1.15 * eyeSize, 0.55)
    eyeR.scale.set(eyeSize, 1.15 * eyeSize, 0.55)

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
  let mouseTap = 0
  let petRemain = 0
  let spinRemain = 0
  let pounceStartedAt = -Infinity
  let sleeping = false
  let lastInputAt = performance.now()
  let lastAutoTapAt = 0
  const hitTimes: number[] = []
  let leftKey: THREE.Mesh | undefined
  let rightKey: THREE.Mesh | undefined

  const recordTap = (code: string, hold = false) => {
    if (!code) return
    const now = performance.now()
    if (hold) {
      if ((heldKeys.get(code) ?? 0) > now) return
      heldKeys.set(code, now + 1400)
    }
    sleeping = false
    lastInputAt = now
    hitTimes.push(now)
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
    mouseTap = Math.max(0, mouseTap - dt * 6.5)
    petRemain = Math.max(0, petRemain - dt)
    spinRemain = Math.max(0, spinRemain - dt)

    const isTurbo = opts.turboTailTyping && hitTimes.length > 120
    const t = now / 1000

    pawL.position.y = 0.42 - leftTap * 0.22
    pawR.position.y = 0.42 - (rightTap || mouseTap) * 0.22
    pawL.position.x = THREE.MathUtils.lerp(-0.42, leftKey?.position.x ?? -0.42, leftTap)
    pawL.position.z = THREE.MathUtils.lerp(0.48, leftKey?.position.z ?? 0.48, leftTap)
    pawR.position.x =
      mouseTap > 0.05
        ? opts.leftMouse
          ? -1.1
          : 1.1
        : THREE.MathUtils.lerp(0.42, rightKey?.position.x ?? 0.42, rightTap)
    pawR.position.z = THREE.MathUtils.lerp(0.48, rightKey?.position.z ?? 0.48, rightTap)
    for (const { mesh } of keyboard.keys.values()) {
      const tapped = (leftTap > 0.2 && mesh === leftKey) || (rightTap > 0.2 && mesh === rightKey)
      mesh.position.y = tapped ? 0.11 : 0.14
    }
    for (const [code, expiresAt] of heldKeys) {
      if (now >= expiresAt) heldKeys.delete(code)
    }

    // Head / idle / sleep motion
    if (sleeping) {
      headGroup.position.y = 0.96
      headGroup.rotation.x = 0.35
      eyeL.scale.y = 0.12
      eyeR.scale.y = 0.12
    } else {
      const blink = Math.sin(t * 1.1) > 0.985
      eyeL.scale.y = blink || petRemain > 0 ? 0.14 : 1.15
      eyeR.scale.y = blink || petRemain > 0 ? 0.14 : 1.15
      headGroup.position.y = 1.16 + Math.sin(t * 2.4) * 0.025
      headGroup.rotation.x = petRemain > 0 ? -0.15 : Math.sin(t * 1.4) * 0.04
      headGroup.rotation.z = petRemain > 0 ? Math.sin(t * 8) * 0.09 : Math.sin(t * 0.9) * 0.03
    }

    blushMat.opacity = petRemain > 0 ? 0.75 : 0
    const pounce = Math.min(1, (now - pounceStartedAt) / 550)
    const jump = Math.sin(pounce * Math.PI)
    catGroup.position.y = jump * 0.32
    catGroup.position.z = jump * 0.38
    catGroup.rotation.y = spinRemain > 0 ? (1 - spinRemain) * Math.PI * 2 : 0
    tailGroup.rotation.z = Math.sin(t * (isTurbo ? 12 : 3.2)) * (isTurbo ? 0.48 : 0.25)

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
    mouseHit: () => {
      sleeping = false
      lastInputAt = performance.now()
      mouseTap = 1
    },
    triggerAction: (type: string) => {
      if (type === 'PET') petRemain = 1.8
      else if (type === 'SPIN') spinRemain = 1.0
      else if (type === 'POUNCE') {
        sleeping = false
        lastInputAt = performance.now()
        pounceStartedAt = lastInputAt
      } else if (type === 'SLEEP') sleeping = true
      else if (type === 'WAKE') {
        sleeping = false
        lastInputAt = performance.now()
      } else if (type === 'BURST') {
        recordTap('KeyF')
        scheduleBurstTap('KeyJ', 90)
        scheduleBurstTap('KeyD', 180)
      } else if (type === 'CLEAR') {
        hitTimes.length = 0
        heldKeys.clear()
        keyChips.clear()
        sleeping = false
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
