import * as THREE from 'three'

import { createTypingCatAccessories } from './catAccessories'
import { KEY_TOP, type KeyEntry, type PawSide } from './catDesk'
import { clamp, mix, smooth, V, createParametricGeometry, createSplineLookup } from './catGeometry'
import type { createCatMaterials } from './catMaterials'
import { DEFAULT_TYPING_CAT_SHAPE } from './types'
import type { TypingCatShapeParams } from './types'
export interface PawState {
  side: PawSide
  rim: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  core: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  foot: THREE.Group
  root: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>
  pos: THREE.Vector3
  to: THREE.Vector3
  from: THREE.Vector3
  tapAt: number
  landed: boolean
  landedAt: number
  pending: KeyEntry | null
  held: number
  mode: 'rest' | 'up' | 'key' | 'mouse' | 'lick' | 'swat'
}

export function createCatMesh(scene: THREE.Scene, M: ReturnType<typeof createCatMaterials>['M']) {
  // ---------- the cat ----------
  const cat = new THREE.Group()
  cat.position.set(0, 0, 0.08)
  scene.add(cat)

  const ball = <TMat extends THREE.Material>(r: number, mat: TMat, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), mat)
    m.scale.set(sx, sy, sz)
    return m
  }
  const addMesh = <T extends THREE.Object3D>(parent: THREE.Object3D, mesh: T, x: number, y: number, z: number): T => {
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }

  const BODY_H = 2.5
  const halfW = createSplineLookup([
    [0, 0.86],
    [0.07, 0.9],
    [0.3, 1.0],
    [0.62, 1.03],
    [0.95, 0.93],
    [1.3, 0.75],
    [1.6, 0.58],
    [1.85, 0.47],
    [2.02, 0.41],
    [BODY_H, 0.37],
  ])
  const frontZ = createSplineLookup([
    [0, 0.4],
    [0.07, 0.43],
    [0.3, 0.5],
    [0.6, 0.54],
    [0.95, 0.52],
    [1.3, 0.48],
    [1.6, 0.46],
    [1.9, 0.42],
    [2.02, 0.4],
    [BODY_H, 0.36],
  ])
  const backZ = createSplineLookup([
    [0, -1.14],
    [0.07, -1.19],
    [0.3, -1.32],
    [0.6, -1.38],
    [0.95, -1.24],
    [1.3, -1.0],
    [1.6, -0.76],
    [1.9, -0.56],
    [2.02, -0.5],
    [BODY_H, -0.44],
  ])
  const halfD = (y: number) => (frontZ(y) - backZ(y)) / 2
  const midZ = (y: number) => (frontZ(y) + backZ(y)) / 2

  const upper = new THREE.Group()
  cat.add(upper)
  const torso = new THREE.Group()
  upper.add(torso)

  let neckW = 1
  let shoulderWidth = 1
  let builtNeck = -1
  const bodyMesh = new THREE.Mesh(new THREE.BufferGeometry(), M.body)
  torso.add(bodyMesh)

  function buildBody() {
    const sig = neckW + shoulderWidth * 100
    if (builtNeck === sig) return
    builtNeck = sig
    bodyMesh.geometry.dispose()
    bodyMesh.geometry = createParametricGeometry(
      (u, v, out) => {
        const y = v * BODY_H
        const a = u * Math.PI * 2
        const close = Math.sqrt(1 - (1 - Math.min(1, y / 0.12)) ** 2)
        const neckBoost = 1 + 0.34 * smooth(1.72, 2.2, y)
        const f =
          (1 + (neckW - 1) * smooth(1.15, 1.95, y)) *
          (1 + (shoulderWidth - 1) * smooth(0.55, 1.4, y) * (1 - smooth(1.6, 2.25, y))) *
          neckBoost
        const g = 1 + (f / neckBoost - 1) * 0.3
        const top = 1 - 0.8 * smooth(2.17, 2.46, y)
        out.set(
          Math.cos(a) * halfW(y) * f * close * top,
          y,
          midZ(y) + 0.1 * (1 - top) + Math.sin(a) * halfD(y) * g * close * top,
        )
      },
      56,
      44,
    )
  }

  const hindFeet = [-1, 1].map((s) => {
    const g = new THREE.Group()
    g.position.set(s * 0.6, 0.1, 0.25)
    cat.add(g)
    const rim = addMesh(g, ball(1, M.line, 0.216, 0.118, 0.325), 0, -0.012, 0.022)
    const foot = addMesh(g, ball(1, M.patch, 0.2, 0.11, 0.31), 0, 0, 0)
    foot.renderOrder = 1
    rim.renderOrder = 0
    return g
  })

  const HEAD_R = [0.86, 0.66, 0.7] as const
  upper.matrixAutoUpdate = false
  const headFix = new THREE.Group()
  headFix.matrixAutoUpdate = false
  upper.add(headFix)
  const head = new THREE.Group()
  head.position.set(0, 2.3, 0.1)
  headFix.add(head)

  const TEX = 256
  const mkTex = () => {
    const c = document.createElement('canvas')
    c.width = c.height = TEX
    const t = new THREE.CanvasTexture(c)
    // Match sRGB color interpretation of solid MeshBasicMaterial hex colors in Three.js r152+.
    t.colorSpace = THREE.SRGBColorSpace
    return { g: c.getContext('2d')!, t }
  }
  const bodyTex = mkTex()
  const headTex = mkTex()
  M.body.map = bodyTex.t
  M.head.map = headTex.t

  const paintBlob = (
    g: CanvasRenderingContext2D,
    u: number,
    v: number,
    ru: number,
    rv: number,
    color: string,
    rot = 0,
  ) => {
    g.fillStyle = color
    for (const du of [-1, 0, 1]) {
      g.beginPath()
      g.ellipse((u + du) * TEX, (1 - v) * TEX, ru * TEX, rv * TEX, rot, 0, Math.PI * 2 + 0.2)
      g.fill()
    }
  }

  addMesh(head, ball(1, M.head, HEAD_R[0], HEAD_R[1], HEAD_R[2]), 0, 0, 0)
  const tongue = addMesh(
    head,
    ball(1, new THREE.MeshBasicMaterial({ color: '#f08a98' }), 0.06, 0.085, 0.04),
    0.02,
    -0.36,
    0.6,
  )
  tongue.visible = false

  // Ears
  const earR = createSplineLookup([
    [0, 0.3],
    [0.12, 0.285],
    [0.32, 0.22],
    [0.48, 0.13],
    [0.56, 0.062],
    [0.588, 0],
  ])
  const EAR_H = 0.588
  const EAR_T = 0.5
  const earGeo = new THREE.LatheGeometry(
    Array.from({ length: 29 }, (_, i) => new THREE.Vector2(Math.max(0, earR((i / 28) * EAR_H)), (i / 28) * EAR_H)),
    32,
  )
  const earInnerGeo = createParametricGeometry(
    (u, v, out) => {
      const y = mix(0.1, 0.47, v)
      const r = earR(y)
      const a = (u - 0.5) * 2 * 0.72 * Math.sqrt(Math.max(0, 1 - v ** 5)) * (0.72 + 0.28 * Math.min(1, v * 6))
      out.set(r * Math.sin(a), y, r * Math.cos(a) * EAR_T + 0.007)
    },
    20,
    28,
  )
  const ears = [-1, 1].map((s) => {
    const g = new THREE.Group()
    g.position.set(s * 0.46, 0.3, -0.04)
    g.rotation.z = -s * 0.24
    head.add(g)
    const ear = new THREE.Mesh(earGeo, M.ear)
    ear.scale.z = EAR_T
    g.add(ear)
    const inner = new THREE.Mesh(earInnerGeo, M.inner)
    inner.renderOrder = 3
    g.add(inner)
    return g
  })

  // Surface-wrapped patches for eyes, eyelids, blush, stripes, mouth
  const PR = 6
  const PS = 32
  function makePatch(mat: THREE.MeshBasicMaterial, order: number) {
    const geo = new THREE.BufferGeometry()
    const index: number[] = []
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((1 + PR * PS) * 3), 3))
    for (let k = 0; k < PS; k++) index.push(0, 1 + k, 1 + ((k + 1) % PS))
    for (let r = 0; r < PR - 1; r++) {
      for (let k = 0; k < PS; k++) {
        const a = 1 + r * PS + k
        const b = 1 + r * PS + ((k + 1) % PS)
        const c = a + PS
        const d = b + PS
        index.push(a, c, b, b, c, d)
      }
    }
    geo.setIndex(index)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.renderOrder = order
    mesh.frustumCulled = false
    head.add(mesh)
    return mesh
  }

  const onHead = (x: number, y: number, z: number, lift: number, out: THREE.BufferAttribute, n: number) => {
    const k = 1 / Math.sqrt((x / HEAD_R[0]) ** 2 + (y / HEAD_R[1]) ** 2 + (z / HEAD_R[2]) ** 2)
    x *= k
    y *= k
    z *= k
    const nx = x / HEAD_R[0] ** 2
    const ny = y / HEAD_R[1] ** 2
    const nz = z / HEAD_R[2] ** 2
    const nl = Math.hypot(nx, ny, nz)
    out.setXYZ(n, x + (nx / nl) * lift, y + (ny / nl) * lift, z + (nz / nl) * lift)
  }

  function fillPatch(
    mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    turn: number,
    lift: number,
  ) {
    cx = clamp(cx, -0.78, 0.78)
    cy = clamp(cy, -0.58, 0.58)
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute
    const inside = Math.max(0.03, 1 - (cx / HEAD_R[0]) ** 2 - (cy / HEAD_R[1]) ** 2)
    const cz = HEAD_R[2] * Math.sqrt(inside)
    let ax = 1
    let az = -(cx / HEAD_R[0] ** 2) / (cz / HEAD_R[2] ** 2)
    const al = Math.hypot(ax, az)
    ax /= al
    az /= al
    let by = 1
    let bz = -(cy / HEAD_R[1] ** 2) / (cz / HEAD_R[2] ** 2)
    const bl = Math.hypot(by, bz)
    by /= bl
    bz /= bl
    const co = Math.cos(turn)
    const si = Math.sin(turn)
    onHead(cx, cy, cz, lift, pos, 0)
    for (let r = 1; r <= PR; r++) {
      for (let k = 0; k < PS; k++) {
        const a = (k / PS) * Math.PI * 2
        const u = (Math.cos(a) * rx * r) / PR
        const v = (Math.sin(a) * ry * r) / PR
        const lx = u * co - v * si
        const ly = u * si + v * co
        onHead(cx + ax * lx, cy + by * ly, cz + az * lx + bz * ly, lift, pos, 1 + (r - 1) * PS + k)
      }
    }
    pos.needsUpdate = true
  }

  const mouth = makePatch(M.mouth, 4)
  mouth.visible = false
  const eyes = [-1, 1].map((s) => ({
    s,
    iris: makePatch(s < 0 ? M.eyeL : M.eyeR, 3),
    pupil: makePatch(M.pupil, 4),
    lid: makePatch(M.lid, 5),
    blush: makePatch(M.blush, 2),
  }))
  const stripes = [-0.2, 0, 0.2].map((x) => ({ x, mesh: makePatch(M.stripe, 3) }))
  const accessoriesRig = createTypingCatAccessories(head, upper)

  const whiskers: { s: number; i: number; pivot: THREE.Group }[] = []
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group()
      head.add(pivot)
      const pts = new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(s * 0.24, 0.005, 0), V(s * 0.44, -0.075, 0)).getPoints(
        14,
      )
      pivot.add(
        new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.slice(0, 7)), 8, 0.008, 5), M.whisker),
      )
      pivot.add(
        new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.slice(6)), 10, 0.008, 5), M.whiskerOut),
      )
      whiskers.push({ s, i, pivot })
    }
  }

  // Sausage tubes for tail & forelimbs
  const SEG = 48
  const SIDES = 14
  const CAP = 5
  const RINGS = SEG + 1 + CAP
  function makeSausage(mat: THREE.MeshBasicMaterial, order: number) {
    const geo = new THREE.BufferGeometry()
    const index: number[] = []
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3))
    for (let r = 0; r < RINGS - 1; r++) {
      for (let k = 0; k < SIDES; k++) {
        const a = r * SIDES + k
        const b = r * SIDES + ((k + 1) % SIDES)
        const c = a + SIDES
        const d = b + SIDES
        index.push(a, b, c, b, d, c)
      }
    }
    geo.setIndex(index)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false
    mesh.renderOrder = order
    return mesh
  }

  const sP = V(0, 0, 0)
  const sT = V(0, 0, 0)
  const sN = V(0, 0, 0)
  const sB = V(0, 0, 0)
  const sPrevN = V(0, 0, 0)
  function shapeSausage(
    mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>,
    path: THREE.Curve<THREE.Vector3>,
    radius: (t: number) => number,
    ref: THREE.Vector3,
    parallelTransport = false,
  ) {
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute
    let n = 0
    let endR = 0
    for (let r = 0; r < RINGS; r++) {
      let rad: number
      if (r <= SEG) {
        const t = r / SEG
        path.getPoint(t, sP)
        path.getTangent(t, sT)
        rad = radius(t)
        if (r === SEG) endR = rad
      } else {
        const a = ((r - SEG) / CAP) * (Math.PI / 2)
        path.getPoint(1, sP)
        path.getTangent(1, sT)
        sP.addScaledVector(sT, endR * Math.sin(a))
        rad = endR * Math.cos(a)
      }
      const basisRef = parallelTransport && r > 0 ? sPrevN : ref
      sN.copy(basisRef).addScaledVector(sT, -basisRef.dot(sT))
      if (sN.lengthSq() < 1e-6) {
        sN.set(0, 1, 0).addScaledVector(sT, -sT.y)
        if (sN.lengthSq() < 1e-6) sN.set(1, 0, 0).addScaledVector(sT, -sT.x)
      }
      sN.normalize()
      if (parallelTransport) sPrevN.copy(sN)
      sB.crossVectors(sT, sN)
      for (let k = 0; k < SIDES; k++) {
        const a = (k / SIDES) * Math.PI * 2
        const c = Math.cos(a) * rad
        const d = Math.sin(a) * rad
        pos.setXYZ(n++, sP.x + sN.x * c + sB.x * d, sP.y + sN.y * c + sB.y * d, sP.z + sN.z * c + sB.z * d)
      }
    }
    pos.needsUpdate = true
  }

  const AX = V(1, 0, 0)
  const AZ = V(0, 0, 1)

  const tailCurve = new THREE.CatmullRomCurve3(
    [
      V(0.3, 0.36, -0.75),
      V(0.82, 0.2, -0.64),
      V(1.16, 0.3, -0.5),
      V(1.3, 0.58, -0.42),
      V(1.46, 0.8, -0.37),
      V(1.66, 0.87, -0.35),
    ],
    false,
    'catmullrom',
    0.5,
  )
  const tailRim = makeSausage(M.line, 1)
  tailRim.visible = false
  const tail = makeSausage(M.tail, 2)
  cat.add(tailRim, tail)
  let tailK = 1
  let tailTypeMix = 0
  const tailRadius = (t: number) => 0.16 * tailK * (1 + 0.7 * (1 - smooth(0, 0.16, t)) ** 2)
  const TAIL_RIM_W = 0.022
  const buildTail = (k: number) => {
    tailK = k
    shapeSausage(tail, tailCurve, tailRadius, AZ, true)
    const rimScale = clamp(tailTypeMix * 1.4, 0, 1)
    tailRim.visible = rimScale > 0.02
    if (tailRim.visible) {
      shapeSausage(tailRim, tailCurve, (t) => tailRadius(t) + TAIL_RIM_W * smooth(0.15, 0.45, t) * rimScale, AZ, true)
    }
  }
  buildTail(1)

  const TAIL_UP = tailCurve.points.map((q) => q.clone())
  const TAIL_DOWN = [
    V(0.3, 0.36, -0.75),
    V(0.84, 0.15, -0.62),
    V(1.22, 0.12, -0.42),
    V(1.44, 0.12, -0.1),
    V(1.46, 0.12, 0.26),
    V(1.3, 0.12, 0.52),
  ]
  const TAIL_TYPE_HOVER = V(1.16, 1.04, 1.22)
  const tailPaw = {
    pos: TAIL_TYPE_HOVER.clone(),
    from: TAIL_TYPE_HOVER.clone(),
    to: TAIL_TYPE_HOVER.clone(),
    tapAt: -1e9,
    landed: true,
    pending: null as KeyEntry | null,
    held: 0,
    strikeCount: 0,
  }
  const tailTypePts = Array.from({ length: 6 }, () => V(0, 0, 0))
  let tailDown = 0
  let tailWag = 0
  const lastTailTip = V(0, 0, 0)

  function poseTail(k: number, wag = 0, typeMix = 0, tip: THREE.Vector3 = TAIL_TYPE_HOVER) {
    const tipMoved = typeMix > 0.002 && tip.distanceToSquared(lastTailTip) > 1e-5
    if (
      Math.abs(k - tailDown) < 0.002 &&
      Math.abs(wag - tailWag) < 0.002 &&
      Math.abs(typeMix - tailTypeMix) < 0.002 &&
      !tipMoved
    ) {
      return
    }
    tailDown = k
    tailWag = wag
    tailTypeMix = typeMix
    lastTailTip.copy(tip)
    const e = k * k * (3 - 2 * k)
    const te = typeMix * typeMix * (3 - 2 * typeMix)
    const n = tailCurve.points.length

    if (te > 0.001) {
      const lift = clamp((tip.y - KEY_TOP) / 0.85, 0, 1)
      tailTypePts[0].set(0.3, 0.36, -0.75)
      tailTypePts[1].set(1.05, 0.36, -0.52)
      tailTypePts[2].set(1.62, 0.72, -0.1)
      tailTypePts[3].set(mix(1.7, tip.x + 0.62, 0.32), 1.12 + lift * 0.22, mix(0.45, tip.z - 0.35, 0.42))
      tailTypePts[4].set(
        mix(1.48, tip.x + 0.34, 0.58),
        Math.max(tip.y + 0.48, 0.82 + lift * 0.3),
        mix(0.95, tip.z - 0.06, 0.65),
      )
      tailTypePts[5].copy(tip)
    }

    tailCurve.points.forEach((q, i) => {
      q.lerpVectors(TAIL_UP[i], TAIL_DOWN[i], e)
      if (te > 0.001) {
        q.lerp(tailTypePts[i], te * (1 - e))
      }
      const tipWeight = Math.max(0, (i - (n - 3)) / 2)
      q.x += wag * 0.22 * tipWeight * tipWeight * (1 - te * 0.75)
      q.y += Math.abs(wag) * 0.05 * tipWeight * (1 - te * 0.75)
    })
    buildTail(tailK)
  }

  // Forelimbs
  const SHOULDER: Record<PawSide, THREE.Vector3> = { L: V(-0.25, 1.5, 0.19), R: V(0.25, 1.5, 0.19) }
  let legR = 0.16
  let footScale = 1
  const REST: Record<PawSide, THREE.Vector3> = { L: V(-0.23, 0.11, 0.76), R: V(0.23, 0.11, 0.76) }
  const UP: Record<PawSide, THREE.Vector3> = { L: V(-0.46, 1.1, 0.9), R: V(0.46, 1.1, 0.9) }
  const paws = {} as Record<PawSide, PawState>

  for (const side of ['L', 'R'] as const) {
    const rim = makeSausage(M.line, 1)
    const core = makeSausage(M.fur, 2)
    scene.add(rim, core)
    const root = ball(1, M.fur)
    scene.add(root)
    const foot = new THREE.Group()
    scene.add(foot)
    const fr = addMesh(foot, ball(1, M.line, 0.216, 0.118, 0.325), 0, -0.012, 0.022)
    const ff = addMesh(foot, ball(1, M.patch, 0.2, 0.11, 0.31), 0, 0, 0)
    fr.renderOrder = 2
    ff.renderOrder = 3
    paws[side] = {
      side,
      rim,
      core,
      foot,
      root,
      pos: REST[side].clone(),
      to: REST[side].clone(),
      from: V(0, 0, 0),
      tapAt: -1e9,
      landed: true,
      landedAt: -1e9,
      pending: null,
      held: 0,
      mode: 'rest',
    }
  }

  const tmpC = V(0, 0, 0)
  const limbCurve = new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(0, 0, 0), V(0, 0, 0))
  let rimW = 0.03
  const legRadius = (t: number) => legR * mix(1.6, 0.8, smooth(0, 0.8, t))
  const rimRadius = (t: number) => legRadius(t) + rimW * smooth(0.3, 0.6, t)

  function drawLimb(p: PawState, shoulder: THREE.Vector3) {
    const s = p.side === 'L' ? -1 : 1
    const tip = tmpC.copy(p.pos)
    p.foot.position.copy(p.pos)
    tip.y += 0.05 * footScale
    tip.z -= 0.1 * footScale
    const dx = tip.x - shoulder.x
    const dz = tip.z - shoulder.z
    const drop = shoulder.y - tip.y
    const slack = clamp(1 - drop / 1.25, 0, 1)
    const far = Math.hypot(dx, dz)
    limbCurve.v0.copy(shoulder)
    limbCurve.v2.copy(tip)
    limbCurve.v1.set(
      shoulder.x + dx * 0.5 + s * (0.1 * slack + 0.04 * far),
      tip.y + drop * (0.5 - 0.35 * slack) + 0.16 * far,
      shoulder.z + dz * 0.5 + 0.08 + 0.45 * slack + 0.1 * far,
    )
    const out = smooth(0.6, 1.0, far)
    const lifted = smooth(0.25, 0.7, p.pos.y)
    const fr = p.foot.children[0]
    fr.position.set(0, -0.012 - 0.024 * lifted, 0.022 * (1 - lifted))
    fr.scale.set(0.216 - 0.01 * lifted, 0.118, 0.325 - 0.01 * lifted)
    limbCurve.v1.z = mix(Math.max(limbCurve.v1.z, tip.z + 0.32), limbCurve.v1.z, Math.max(out, lifted))
    rimW = mix(0.03, 0.013, Math.max(out, lifted))
    shapeSausage(p.core, limbCurve, legRadius, AX)
    shapeSausage(p.rim, limbCurve, rimRadius, AX)
    p.root.position.copy(shoulder)
    p.root.scale.setScalar(legRadius(0) * 1.02)
  }

  // ---------- shape ----------
  const P: TypingCatShapeParams = { ...DEFAULT_TYPING_CAT_SHAPE }
  function applyShape() {
    head.scale.set(P.headSize * P.headW, P.headSize * P.headH, P.headSize)
    ears.forEach((g, i) => {
      const s = i ? 1 : -1
      g.position.x = s * 0.46 * P.earSpread
      g.scale.setScalar(P.earSize)
    })
    neckW = P.neckW
    shoulderWidth = P.shoulderW
    buildBody()
    stripes.forEach((st) =>
      fillPatch(st.mesh, st.x * 0.8, clamp(P.eyeY + 0.3, 0.34, 0.5) - Math.abs(st.x) * 0.25, 0.04, 0.09, 0, 0.006),
    )
    accessoriesRig.updateShape(P, HEAD_R)
    whiskers.forEach((w) => {
      const x = w.s * 0.4
      const y = P.eyeY * 0.35 - 0.2 + P.whiskY - w.i * 0.085
      const z = HEAD_R[2] * Math.sqrt(Math.max(0.03, 1 - (x / HEAD_R[0]) ** 2 - (y / HEAD_R[1]) ** 2))
      w.pivot.position.set(x, y, z + 0.008)
      w.pivot.rotation.set(0, -w.s * 0.52, w.s * (0.2 - w.i * 0.2))
    })
    hindFeet.forEach((g, i) => {
      g.position.x = (i ? 1 : -1) * 0.6 * P.bodyW
      g.scale.setScalar(P.footSize)
    })
    legR = 0.16 * P.legThick
    footScale = P.footSize
    paws.L.foot.scale.setScalar(P.footSize)
    paws.R.foot.scale.setScalar(P.footSize)
    for (const side of ['L', 'R'] as const) {
      const s = side === 'L' ? -1 : 1
      SHOULDER[side].x = s * Math.min(0.25 * P.legGap, 0.42 * P.bodyW)
      SHOULDER[side].y = 1.5 * P.bodyH
      REST[side].x = s * 0.23 * P.legGap
      UP[side].x = s * 0.46 * P.legGap
      UP[side].y = 1.1 * P.bodyH
    }
    buildTail(P.tailThick)
  }

  return {
    upper,
    torso,
    headFix,
    head,
    tongue,
    ears,
    fillPatch,
    mouth,
    eyes,
    accessoriesRig,
    tailRim,
    tail,
    tailPaw,
    poseTail,
    SHOULDER,
    REST,
    UP,
    paws,
    drawLimb,
    P,
    applyShape,
    bodyTex,
    headTex,
    TEX,
    paintBlob,
    whiskers,
  }
}
