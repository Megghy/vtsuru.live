import * as THREE from 'three'

import type { createCatDesk } from './catDesk'
import { clamp, mix, rnd, smooth, V } from './catGeometry'
import type { createCatMaterials } from './catMaterials'
import type { createCatMesh, PawState } from './catMesh'
import { FALL, RISE, STRIKE, type createCatState } from './catState'
import type { TypingCatAutoMode, TypingCatIdleActivity, TypingCatTurboSensitivity } from './types'
export function createCatFrame({
  stageEl,
  renderer,
  scene,
  camera,
  reduceMotion,
  display,
  isDead,
  isPaused,
  scheduleFrame,
  M,
  desk: { KB, board, boardBase, keys, capColor, hitColor, MOUSE_AT, mouseGroup, handedness, mouseBodyMat },
  rig: {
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
  },
  S,
  isSleeping,
  zzz,
  speedHud,
  land,
  landTail,
  proj,
  runAutoTyping,
  runBurst,
}: {
  stageEl: HTMLElement
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  reduceMotion: boolean
  display: {
    showSpeedBadge: boolean
    turboTailTyping: boolean
    turboSensitivity: TypingCatTurboSensitivity
    autoTyping: TypingCatAutoMode
    idleActivity: TypingCatIdleActivity
    loafOnIdle: boolean
    cameraYawRad: number
    sleepAfterMs: number
  }
  isDead: () => boolean
  isPaused: () => boolean
  scheduleFrame: (frame: FrameRequestCallback) => void
  M: ReturnType<typeof createCatMaterials>['M']
  desk: ReturnType<typeof createCatDesk>
  rig: ReturnType<typeof createCatMesh>
  S: ReturnType<typeof createCatState>
  isSleeping: (t: number) => boolean
  zzz: HTMLDivElement
  speedHud: HTMLDivElement
  land: (paw: PawState, t: number) => void
  landTail: (t: number) => void
  proj: THREE.Vector3
  runAutoTyping: (t: number) => void
  runBurst: (t: number) => void
}) {
  const CAM = V(0, 5.0, 10.2)
  const LOOK = V(0, 1.35, 0.45)
  let halfRate = false

  const shoulderW = V(0, 0, 0)
  const tmpGoal = V(0, 0, 0)

  function frame() {
    if (isDead() || isPaused() || (typeof document !== 'undefined' && document.hidden)) return
    const t = performance.now()
    const realDt = Math.min(1, (t - S.last) / 1000)
    const dt = Math.min(0.05, realDt)
    S.last = t
    const ease = (k: number) => 1 - Math.exp(-dt * k)

    runBurst(t)
    runAutoTyping(t)
    if (
      !S.sleepAt &&
      display.autoTyping === 'off' &&
      t >= S.burstUntil &&
      display.sleepAfterMs > 0 &&
      t - S.lastInput > display.sleepAfterMs
    ) {
      S.sleepAt = t
    }

    const typing = t - S.lastKey < 3000
    const hover = t - S.lastKey < 900
    const asleep = isSleeping(t)
    const happy = t < S.happyUntil

    const idleDuration = t - Math.max(S.lastKey, S.lastMouse, S.wokeAt || 0, S.lastInput || 0)
    const pendingScheduledBehavior =
      reduceMotion &&
      display.autoTyping === 'off' &&
      !asleep &&
      ((display.sleepAfterMs > 0 && t - S.lastInput <= display.sleepAfterMs) ||
        (display.loafOnIdle && !S.wantLoaf && t - S.lastInput <= 15_000))
    const fullySettledSleep =
      asleep &&
      S.tailDown > 0.99 &&
      S.lid > 0.99 &&
      !S.pet &&
      !S.act &&
      !S.spinning &&
      display.autoTyping === 'off' &&
      t >= S.burstUntil &&
      S.chips.length === 0
    const fullySettledReduceIdle =
      reduceMotion &&
      !pendingScheduledBehavior &&
      !typing &&
      !S.pet &&
      !S.act &&
      !S.spinning &&
      !happy &&
      display.autoTyping === 'off' &&
      t >= S.burstUntil &&
      S.chips.length === 0 &&
      idleDuration > 2800

    if (display.autoTyping !== 'off' && t < S.demoMouse) {
      S.lastMouse = t
      S.wigX = Math.sin(t / 170) * 0.12
      S.wigZ = Math.cos(t / 230) * 0.08
      S.mouseDown = S.demoMouse - t < 750 && S.demoMouse - t > 520
    }

    const mouseOn = mouseGroup.visible && t - S.lastMouse < 1600 && !asleep
    const mousing = mouseGroup.visible && t - S.lastMouse < 2200 && S.lastMouse > S.lastKey && !asleep
    S.wigX *= Math.exp(-dt * 5)
    S.wigZ *= Math.exp(-dt * 5)
    S.mouseLean += ((mousing ? 1 : 0) - S.mouseLean) * ease(6)
    mouseGroup.position.set(
      MOUSE_AT.x + (handedness.deskDir > 0 ? Math.min(S.wigX, 0.05) : Math.max(S.wigX, -0.05)),
      0,
      MOUSE_AT.z + S.wigZ,
    )
    mouseBodyMat.color.copy(capColor).lerp(hitColor, S.mouseDown && mouseOn ? 1 : 0)
    S.rate *= Math.exp(-dt * 1.2)
    const [fastLo, fastHi] =
      display.turboSensitivity === 'easy' ? [2.0, 4.2] : display.turboSensitivity === 'hard' ? [4.2, 7.6] : [2.8, 5.6]
    const fastTarget = display.turboTailTyping && !asleep && !happy ? smooth(fastLo, fastHi, S.rate) : 0
    S.fast += (fastTarget - S.fast) * ease(fastTarget > S.fast ? 10 : 3.2)
    const fast = S.fast
    S.thump *= Math.exp(-dt * 13)

    // Power saving: drop to 30fps while completely idle
    if (
      t - Math.max(S.lastKey, S.lastMouse, S.wokeAt || 0) > 2500 &&
      !S.pet &&
      !S.act &&
      t >= S.happyUntil &&
      !S.spinning &&
      (halfRate = !halfRate)
    ) {
      scheduleFrame(frame)
      return
    }

    const w = stageEl.clientWidth
    const h = stageEl.clientHeight
    if (!w || !h) {
      scheduleFrame(frame)
      return
    }
    zzz.style.fontSize = `${w * 0.063}px`
    const dpr = renderer.getPixelRatio()
    if (renderer.domElement.width !== Math.round(w * dpr) || renderer.domElement.height !== Math.round(h * dpr)) {
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.fov = w / h < 1 ? 38 : 31
      camera.updateProjectionMatrix()
    }

    if (S.spinning) {
      S.spin += dt * 2.4
      if (S.spin >= Math.PI * 2) {
        S.spin = 0
        S.spinning = false
      }
    }
    const camAngle = display.cameraYawRad + S.spin
    camera.position.set(
      Math.sin(camAngle) * CAM.z,
      CAM.y,
      Math.cos(camAngle) * CAM.z + (1 - Math.cos(camAngle)) * LOOK.z,
    )
    camera.lookAt(LOOK)

    // keys
    const jolt = 0.03 * Math.exp(-(t - S.jolt) / 55)
    board.position.y = -jolt
    keys.forEach((k) => {
      if (!k.down && k.glow > 0) k.glow = Math.max(0, k.glow - dt * 5)
      k.mesh.position.y = 0.145 - (k.down ? 0.045 : 0)
      k.mesh.material.color.copy(k.base).lerp(hitColor, k.glow)
    })

    // body
    S.phase += dt * (asleep ? 0.9 : 1.7 + Math.min(1.4, S.rate * 0.14))
    const breath = reduceMotion ? 0 : Math.sin(S.phase)
    const bounceE = (t - S.bounceAt) / 420
    const bounce = bounceE > 0 && bounceE < 1 ? Math.sin(Math.PI * bounceE) : 0
    const reach =
      (paws.L.pos.z > 0.86 ? paws.L.pos.x - REST.L.x : 0) + (paws.R.pos.z > 0.86 ? paws.R.pos.x - REST.R.x : 0)
    const act0 = S.act
    const stretching = act0 === 'stretch'
    const licking = act0 === 'lick'
    const yawning = act0 === 'yawn'
    const flicking = act0 === 'tail'
    const pouncing = act0 === 'pounce'
    const actLeft = S.actUntil - t
    const yawn = yawning ? Math.sin(clamp(1 - actLeft / 1900, 0, 1) * Math.PI) ** 0.7 : 0
    const crouch = pouncing && actLeft > 520
    const swat = pouncing && actLeft <= 520 && actLeft > 120
    if (pouncing && actLeft <= 520 && !S.pounced) {
      S.pounced = true
      S.bounceAt = t
    }
    if (!pouncing) S.pounced = false
    const idleForLoaf =
      !typing &&
      !mousing &&
      !asleep &&
      !happy &&
      !S.pet &&
      !S.act &&
      display.autoTyping === 'off' &&
      t >= S.burstUntil &&
      (S.wantLoaf || (display.loafOnIdle && t - S.lastInput > 15_000))
    S.loaf += ((idleForLoaf ? 1 : 0) - S.loaf) * ease(idleForLoaf ? 2.4 : 7.5)
    S.low += ((stretching ? 1 : crouch ? 0.55 : 0) - S.low) * ease(crouch ? 9 : 5)
    const loaf = S.loaf
    const squat = 1 - 0.4 * loaf - 0.16 * S.low
    torso.scale.set(
      P.bodyW * (1 + 0.14 * loaf + breath * (0.012 + 0.012 * loaf) - bounce * 0.03),
      P.bodyH * squat * (1 + breath * 0.012 + bounce * 0.05 - S.thump * (0.012 + 0.02 * fast)),
      1 + 0.1 * loaf + breath * 0.02,
    )

    let farZ = 0
    for (const sd of ['L', 'R'] as const) {
      const q = paws[sd]
      if (q.held || t - q.tapAt < 260) farZ = Math.max(farZ, q.to.z)
    }
    if (farZ) S.fwdGoal = clamp(0.14 + (farZ - KB.z0) * 0.32, 0.14, 0.42)
    S.fwd += ((asleep ? 0 : mousing ? 0.2 : hover ? S.fwdGoal : 0) - S.fwd) * ease(7)
    S.sx += (clamp(reach * 0.13, -0.2, 0.2) - handedness.deskDir * S.mouseLean * 0.24 - S.sx) * ease(9)
    const sx = S.sx + S.thump * S.thumpSide * 0.012 + (crouch ? Math.sin(t / 55) * 0.02 : 0)
    const fwd = S.fwd
    upper.matrix.set(1, sx, 0, 0, 0, 1 - fwd * fwd * 0.35, 0, 0, 0, fwd, 1, 0, 0, 0, 0, 1)

    S.tailDown += ((asleep ? 1 : 0) - S.tailDown) * ease(2.6)
    const tailTypingActive = display.turboTailTyping && board.visible && !asleep && fast > 0.12
    S.tailType += ((tailTypingActive ? smooth(0.12, 0.42, fast) : 0) - S.tailType) * ease(tailTypingActive ? 11 : 4.2)

    // Animate tail tip when participating in rapid typing
    const tailSince = t - tailPaw.tapAt
    if (tailSince < STRIKE) {
      const k = 1 - Math.pow(1 - Math.min(1, tailSince / 60), 3)
      tailPaw.pos.lerpVectors(tailPaw.from, tailPaw.to, k)
      tailPaw.pos.y =
        tailSince < RISE
          ? mix(tailPaw.from.y, Math.max(tailPaw.from.y, tailPaw.to.y + 0.78), tailSince / RISE)
          : mix(
              Math.max(tailPaw.from.y, tailPaw.to.y + 0.78),
              tailPaw.to.y - 0.02,
              Math.pow((tailSince - RISE) / FALL, 2),
            )
    } else {
      if (!tailPaw.landed) landTail(t)
      if (tailPaw.held || tailSince < STRIKE + 65) {
        tailPaw.pos.x += (tailPaw.to.x - tailPaw.pos.x) * ease(28)
        tailPaw.pos.z += (tailPaw.to.z - tailPaw.pos.z) * ease(28)
        tailPaw.pos.y += (tailPaw.to.y - 0.02 - tailPaw.pos.y) * ease(28)
      } else {
        const hoverSway = tailTypingActive ? S.tailType : 0
        tmpGoal.set(
          boardBase.position.x + 0.88 + Math.cos(t / 160) * 0.1 * hoverSway,
          1.04 + Math.sin(t / 120) * 0.09 * hoverSway,
          1.22,
        )
        tailPaw.pos.lerp(tmpGoal, ease(16))
      }
    }

    poseTail(
      S.tailDown < 0.003 ? 0 : S.tailDown > 0.997 ? 1 : S.tailDown,
      flicking
        ? Math.sin(t / 85) * Math.sin(clamp(1 - actLeft / 1400, 0, 1) * Math.PI)
        : crouch
          ? Math.sin(t / 60) * 0.5
          : 0,
      S.tailType < 0.003 ? 0 : S.tailType,
      tailPaw.pos,
    )
    S.tailPhase += dt * (6.25 + 4.8 * fast)
    tail.rotation.z =
      (Math.sin(t / 900) * 0.05 * (1 - S.tailDown) + (typing ? Math.sin(S.tailPhase) * (0.02 + 0.05 * fast) : 0)) *
      (1 - S.tailType * 0.94)
    tailRim.rotation.z = tail.rotation.z

    // head
    const calm = !typing && !asleep && !happy && !mousing
    if (S.wantStretch) {
      S.wantStretch = false
      if (!asleep && !reduceMotion) {
        S.act = 'stretch'
        S.actUntil = t + 1700
        S.manualAct = true
        S.nextAct = t + rnd(6000, 12000)
      }
    }
    if (calm && !reduceMotion && display.idleActivity !== 'off' && t > S.nextAct && !S.act) {
      const pool = ['lookL', 'lookR', 'tilt', 'ear', 'ear', 'lick', 'lick', 'yawn', 'yawn', 'tail', 'pounce']
      const picked = pool[Math.floor(Math.random() * pool.length)]
      S.act = picked
      S.manualAct = false
      S.actUntil =
        t +
        (picked === 'ear'
          ? 420
          : picked === 'lick'
            ? 3200
            : picked === 'yawn'
              ? 1900
              : picked === 'tail'
                ? 1400
                : picked === 'pounce'
                  ? 1150
                  : 1700)
      const [gapMin, gapMax] =
        display.idleActivity === 'quiet'
          ? [14_000, 26_000]
          : display.idleActivity === 'lively'
            ? [2500, 6000]
            : [6000, 14_000]
      S.nextAct = t + rnd(gapMin, gapMax)
    }
    if (S.act && (t > S.actUntil || (!calm && !S.manualAct) || asleep || typing)) {
      S.act = null
      S.manualAct = false
    }

    const looking = typing && t - S.lastKey < 1000
    const follow = mousing && S.pointer && !(display.autoTyping !== 'off' && t < S.demoMouse)
    let pdx = 0
    let pdy = 0
    if (follow && S.pointer) {
      proj.setFromMatrixPosition(head.matrixWorld).project(camera)
      pdx = S.pointer.x - proj.x
      pdy = S.pointer.y + proj.y
    }
    const turnT = asleep
      ? 0
      : follow
        ? clamp(pdx * 0.5, -0.4, 0.4)
        : mousing
          ? -0.36 * handedness.deskDir
          : looking
            ? S.lastSide === 'L'
              ? -0.3
              : 0.3
            : S.act === 'lookL'
              ? -0.45
              : S.act === 'lookR'
                ? 0.45
                : S.pointer && !typing
                  ? clamp(S.pointer.x, -1, 1) * 0.22
                  : 0
    const nodT = asleep
      ? 0.5
      : yawning
        ? -0.3 * yawn
        : crouch
          ? 0.16
          : happy
            ? -0.12
            : licking
              ? 0.34 + Math.sin(t / 140) * 0.09
              : stretching
                ? -0.18
                : looking
                  ? 0.3
                  : follow
                    ? clamp(pdy * 0.5, -0.28, 0.4)
                    : mousing
                      ? 0.22
                      : S.pointer && !typing
                        ? clamp(S.pointer.y * 0.2, -0.16, 0.2)
                        : 0
    const tiltT = asleep
      ? 0.16
      : licking
        ? -0.12
        : S.act === 'tilt'
          ? 0.2
          : happy
            ? (S.petSide || -1) * 0.1 + Math.sin(t / 330) * 0.06
            : 0
    S.turn += (turnT - S.turn) * ease(7)
    S.nod += (nodT - S.nod) * ease(6)
    S.tilt += (tiltT - S.tilt) * ease(5)
    const wakeW = (t - S.wokeAt) / 750
    S.shake = wakeW > 0.15 && wakeW < 1 ? Math.sin(wakeW * 26) * 0.16 * (1 - wakeW) : 0

    head.rotation.set(S.nod + S.thump * (0.05 + 0.05 * fast), S.turn + S.shake, S.tilt)
    head.position.z = 0.1 - fwd * 0.5 + 0.3 * loaf
    head.position.y =
      (2.3 * P.bodyH + P.neck) * (1 - 0.43 * loaf - 0.16 * S.low) +
      breath * 0.018 +
      bounce * 0.09 -
      (asleep ? 0.14 : 0) -
      S.thump * 0.02
    const py = head.position.y
    headFix.matrix.set(1, -sx, 0, sx * py, 0, 1, 0, 0, 0, -fwd, 1, fwd * py, 0, 0, 0, 1)
    accessoriesRig.updateCollarPose(head.position.y, head.position.z, P.bodyW, P.neckW, loaf)

    const flick = S.act === 'ear' ? Math.sin(((S.actUntil - t) / 420) * Math.PI * 2) * 0.28 : 0
    const relax = S.lidDir < 0 ? 0.2 * smooth(0.5, 1, S.lid) : 0
    ears[0].rotation.z = 0.24 + relax + flick
    ears[1].rotation.z = -0.24 - relax - flick * 0.5
    ears[0].rotation.x = ears[1].rotation.x = -0.32 * fast

    // eyes
    if (t > S.blinkAt) {
      S.blinkUntil = t + 130
      S.blinkAt = t + rnd(2600, 5600)
    }
    S.lidDir = happy ? -1 : 1
    const lidT = asleep || t < S.blinkUntil || happy || licking || stretching || yawn > 0.25 ? 1 : 0
    S.lid += (lidT - S.lid) * (1 - Math.exp(-realDt * (lidT > S.lid ? 34 : 16)))
    const gx = follow
      ? clamp(pdx * 2.2, -1, 1)
      : mousing
        ? -0.8 * handedness.deskDir
        : looking
          ? S.lastSide === 'L'
            ? -0.5
            : 0.5
          : S.pointer
            ? clamp(S.pointer.x * 1.2, -1, 1)
            : 0
    const gy = follow
      ? clamp(pdy * 2.2, -1, 1)
      : looking || mousing
        ? 1
        : S.pointer
          ? clamp(S.pointer.y * 1.3, -1, 1)
          : 0
    S.gazeX += (gx - S.gazeX) * ease(9)
    S.gazeY += (gy - S.gazeY) * ease(9)
    const widen = (looking ? 1.25 : pouncing ? 1.9 : 1) * (1 - 0.3 * fast)
    const ex = 0.37 * P.eyeSpread
    const ey = P.eyeY
    const er = 0.205 * P.eyeSize
    const iry = er * 0.74
    const lidProgress = S.lid
    const dir = S.lidDir

    const squint = fast * (asleep || happy ? 0 : 1)
    for (const e of eyes) {
      const pet = dir < 0
      const shut = lidProgress > 0.7
      const baseHEye = iry * mix(1, pet ? 0.7 : 0.3, smooth(0, 0.8, lidProgress))
      const hEye = shut ? baseHEye : baseHEye * (1 - 0.64 * squint)
      const eyc =
        ey + (dir * baseHEye * (pet ? 0.84 : 0.7) - iry) * smooth(0.35, 0.7, lidProgress) + (shut ? 0 : 0.015 * squint)
      const eyeTilt = e.s * (P.eyeTilt - (shut ? 0 : 0.22 * squint))
      e.iris.material = shut ? M.shut : e.s < 0 ? M.eyeL : M.eyeR
      fillPatch(e.iris, e.s * ex, eyc, er * (shut ? (pet ? 0.8 : 0.92) : 1 + 0.06 * squint), hEye, eyeTilt, 0.008)
      const prx = er * 0.3 * widen
      const dx = clamp(S.gazeX * er * 0.42, -(er * 0.9 - prx), er * 0.9 - prx)
      const room = hEye * Math.sqrt(Math.max(0, 1 - ((Math.abs(dx) + prx * 0.7) / er) ** 2))
      const pry = Math.min(er * 0.62, room * 0.72)
      const dy = clamp(-S.gazeY * iry * 0.34, -(room - pry), room - pry)
      fillPatch(e.pupil, e.s * ex + dx, eyc + dy, prx, pry, eyeTilt * 0.5, 0.013)
      e.pupil.visible = lidProgress < 0.45 && pry > 0.008
      e.lid.visible = shut
      if (shut) {
        fillPatch(
          e.lid,
          e.s * ex,
          eyc + dir * baseHEye * (pet ? 0.32 : 0.6),
          er * (pet ? 0.8 : 1.08),
          baseHEye,
          e.s * P.eyeTilt,
          0.018,
        )
      }
      const joy = pet ? smooth(0.5, 1, lidProgress) : 0
      e.blush.visible = joy > 0.02
      if (e.blush.visible) {
        fillPatch(e.blush, e.s * ex * 1.42, ey - er * 1.3, er * 0.46 * joy, er * 0.25 * joy, 0, 0.007)
      }
    }

    // paws
    for (const side of ['L', 'R'] as const) {
      const p = paws[side]
      const since = t - p.tapAt
      if (since < STRIKE) {
        const k = 1 - Math.pow(1 - Math.min(1, since / 60), 3)
        p.pos.lerpVectors(p.from, p.to, k)
        p.pos.y =
          since < RISE
            ? mix(p.from.y, Math.max(p.from.y, p.to.y + 0.7), since / RISE)
            : mix(Math.max(p.from.y, p.to.y + 0.7), p.to.y - 0.03, Math.pow((since - RISE) / FALL, 2))
      } else {
        if (!p.landed) land(p, t)
        if (p.held) {
          p.pos.x += (p.to.x - p.pos.x) * ease(30)
          p.pos.z += (p.to.z - p.pos.z) * ease(30)
          p.pos.y += (p.to.y - 0.04 - p.pos.y) * ease(30)
        } else if (side === handedness.mousePaw && mouseOn && since > STRIKE + 110) {
          p.mode = 'mouse'
          tmpGoal.copy(mouseGroup.position)
          tmpGoal.y = 0.3 - (S.mouseDown ? 0.05 : 0)
          tmpGoal.z += 0.02
          p.pos.lerp(tmpGoal, ease(16))
        } else if (licking && side === 'R' && since > STRIKE + 110) {
          p.mode = 'lick'
          head.getWorldPosition(tmpGoal)
          tmpGoal.x += 0.06
          tmpGoal.y += -0.5 * P.headSize - Math.sin(t / 140) * 0.06
          tmpGoal.z += 0.66 * P.headSize
          p.pos.lerp(tmpGoal, ease(12))
        } else if (swat && side === (S.pointer && S.pointer.x > 0 ? 'R' : 'L') && since > STRIKE + 110) {
          p.mode = 'swat'
          tmpGoal.set((side === 'L' ? -1 : 1) * 0.62, 1.25, 1.05)
          p.pos.lerp(tmpGoal, ease(26))
        } else if ((stretching || loaf > 0.05) && since > STRIKE + 110) {
          p.mode = 'rest'
          tmpGoal.copy(REST[side])
          if (stretching) {
            tmpGoal.z += 0.85
          } else {
            tmpGoal.x *= 1 - 0.35 * loaf
            tmpGoal.z += 0.14 * loaf
          }
          p.pos.lerp(tmpGoal, ease(8))
        } else if (since > STRIKE + 110) {
          p.mode = hover ? 'up' : 'rest'
          const goal = hover ? tmpGoal.copy(UP[side]) : REST[side]
          if (hover) goal.z += fwd * 0.6
          p.pos.lerp(goal, ease(hover ? 20 : 9))
          if (hover) p.pos.y += Math.sin(t / 240 + (side === 'L' ? 0 : 1.8)) * 0.004
        }
      }
      shoulderW.copy(SHOULDER[side])
      shoulderW.x += sx * shoulderW.y
      shoulderW.z += fwd * shoulderW.y
      shoulderW.y = shoulderW.y * (1 - fwd * fwd * 0.35) * squat + breath * 0.02 + bounce * 0.06
      drawLimb(p, shoulderW)
    }

    renderer.render(scene, camera)

    tongue.visible = licking && paws.R.mode === 'lick'
    if (tongue.visible) {
      const k = Math.sin(t / 140)
      tongue.position.y = -0.38 - 0.05 * k
      tongue.scale.set(0.06, 0.085 + 0.03 * k, 0.04)
    }
    mouth.visible = yawn > 0.04
    if (mouth.visible) fillPatch(mouth, 0, -0.29 - 0.05 * yawn, 0.03 + 0.085 * yawn, 0.01 + 0.14 * yawn, 0, 0.012)

    zzz.style.display = asleep ? 'block' : 'none'
    if (asleep) {
      head.getWorldPosition(proj)
      proj.x += 0.5
      proj.y += 0.5
      proj.project(camera)
      zzz.style.left = `${((proj.x + 1) / 2) * w}px`
      zzz.style.top = `${((1 - proj.y) / 2) * h}px`
    }

    speedHud.style.display = display.showSpeedBadge ? 'inline-flex' : 'none'
    if (display.showSpeedBadge && t - S.lastSpeedHud >= 220) {
      S.lastSpeedHud = t
      const cutoff = t - 5000
      while (S.keyTimes.length > 0 && S.keyTimes[0] < cutoff) S.keyTimes.shift()
      const kpm = Math.round((S.keyTimes.length / 5) * 60)
      speedHud.textContent = `${kpm} KPM · ${S.totalKeys} 键`
    }

    S.chips = S.chips.filter((c) => {
      const out = c.gone ? (t - c.gone) / 240 : 0
      if (out >= 1) {
        c.el.remove()
        return false
      }
      proj.set(c.k.x, 0.75, c.k.z).project(camera)
      c.el.style.left = `${((proj.x + 1) / 2) * w}px`
      c.el.style.top = `${((1 - proj.y) / 2) * h - out * 8}px`
      c.el.style.opacity = String(Math.min(1, (t - c.born) / 80) * (1 - out))
      return true
    })

    if (fullySettledSleep || fullySettledReduceIdle) {
      return
    }
    scheduleFrame(frame)
  }

  return frame
}
