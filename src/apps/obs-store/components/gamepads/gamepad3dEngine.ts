import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

import { loadGamepadModelUrl } from '@/apps/obs-store/data/gamepadConfigs'
import type { GamepadModelId, LogicalButton, NormalizedGamepadState } from '@/shared/types/gamepad'
import { LogicalButtonsList } from '@/shared/types/gamepad'
import {
  applyPartStyle,
  attachButtonGlyphDecal,
  disposeDecoration,
  type GlyphDecalRuntime,
  type StyledMeshRuntime,
} from './gamepad3dMaterials'
import type {
  Gamepad3dEngineOptions,
  GamepadHudFrame,
  GamepadPartRole,
  GamepadPartUserData,
} from './gamepad3dTypes'

const gltfLoader = new GLTFLoader()
const modelTemplateCache = new Map<GamepadModelId, Promise<THREE.Group>>()

function loadModelTemplate(modelId: GamepadModelId): Promise<THREE.Group> {
  const cached = modelTemplateCache.get(modelId)
  if (cached) return cached
  const task = loadGamepadModelUrl(modelId)
    .then(
      (url) =>
        new Promise<THREE.Group>((resolve, reject) => {
          gltfLoader.load(
            url,
            (gltf) => {
              resolve(gltf.scene)
            },
            undefined,
            reject,
          )
        }),
    )
    .catch((err) => {
      modelTemplateCache.delete(modelId)
      throw err
    })
  modelTemplateCache.set(modelId, task)
  return task
}

interface PartRuntime {
  group: THREE.Object3D
  role: GamepadPartRole
  logical: LogicalButton | 'LEFT_STICK' | 'RIGHT_STICK' | null
  basePos: THREE.Vector3
  baseRot: THREE.Euler
  stickMax: number
  triggerMax: number
  travel: THREE.Vector3
  popupOffset: THREE.Vector3
  meshes: StyledMeshRuntime[]
  decal: GlyphDecalRuntime | null
}

export interface Gamepad3dEngine {
  setOptions(next: Partial<Gamepad3dEngineOptions>): void
  update(state: NormalizedGamepadState, connected: boolean): GamepadHudFrame | null
  hitTestInteractive(clientX: number, clientY: number): LogicalButton | 'LEFT_STICK' | 'RIGHT_STICK' | null
  markDirty(): void
  dispose(): void
}

const WHITE_COLOR = new THREE.Color('#ffffff')
const BLACK_COLOR = new THREE.Color('#000000')
const WIREFRAME_SHELL_COLOR = new THREE.Color('#0f172a')
const WIREFRAME_PART_COLOR = new THREE.Color('#1e293b')
const TMP_COLOR = new THREE.Color()
const TMP_VEC = new THREE.Vector3()
const TMP_VEC_EDGE = new THREE.Vector3()

export function createGamepad3dEngine(
  container: HTMLElement,
  initialOptions: Gamepad3dEngineOptions,
  onLoaded?: () => void,
  onError?: (err: unknown) => void,
): Gamepad3dEngine | null {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  } catch {
    return null
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.width = '100%'
  renderer.domElement.style.height = '100%'
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(18, 1, 0.05, 60)

  // 去油纯漫反射摄影棚布光（无 RoomEnvironment 镜面油光）
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.25)
  keyLight.position.set(2.2, 5.5, 4.2)
  scene.add(keyLight)

  const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.92)
  scene.add(hemiLight)

  const rimLight = new THREE.DirectionalLight(0x94a3b8, 0.38)
  rimLight.position.set(-4.0, 2.8, -4.0)
  scene.add(rimLight)

  const modelPivot = new THREE.Group()
  scene.add(modelPivot)

  let options: Gamepad3dEngineOptions = { ...initialOptions }
  let currentModelRoot: THREE.Group | null = null
  let currentModelId: GamepadModelId | null = null
  let parts: PartRuntime[] = []
  let leftStickRing: PartRuntime | null = null
  let rightStickRing: PartRuntime | null = null
  let disposed = false
  let loadSerial = 0
  let dirty = true

  // 内部平滑插值状态，赋予扳机/摇杆/肩键高级机械阻尼手感
  const smooth = {
    lx: 0,
    ly: 0,
    rx: 0,
    ry: 0,
    lt: 0,
    rt: 0,
    lb: 0,
    rb: 0,
    l3: 0,
    r3: 0,
    buttons: Object.fromEntries(LogicalButtonsList.map((b) => [b, 0])) as Record<LogicalButton, number>,
  }

  const raycaster = new THREE.Raycaster()
  const pointerNdc = new THREE.Vector2()

  function updateLightsAndCamera() {
    const isFlat = options.renderStyle === 'flat'
    const isCel = options.renderStyle === 'cel'

    camera.fov = isFlat ? 18 : 26
    camera.updateProjectionMatrix()

    if (isCel) {
      keyLight.intensity = 1.35
      hemiLight.intensity = 0.65
      rimLight.intensity = 0.15
    } else if (isFlat) {
      keyLight.intensity = 1.15
      hemiLight.intensity = 0.95
      rimLight.intensity = 0.25
    } else {
      keyLight.intensity = 1.3
      hemiLight.intensity = 0.9
      rimLight.intensity = 0.42
    }

    // 控制手柄俯仰角（flat 模式默认略平直接近正视图，matte/cel/wireframe 略带立体俯角）
    const baseTiltRad = isFlat ? Math.PI * 0.43 : Math.PI * 0.35
    const userTiltOffset = ((options.cameraTilt - 10) * Math.PI) / 180
    modelPivot.rotation.x = Math.max(Math.PI * 0.16, Math.min(Math.PI * 0.49, baseTiltRad - userTiltOffset))

    fitCamera()
    dirty = true
  }

  function fitCamera() {
    const w = Math.max(1, container.clientWidth)
    const h = Math.max(1, container.clientHeight)
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()

    // 根据容器宽高比自适应距离，为顶部压感扳机 HUD 预留舒适留白
    const fovRad = (camera.fov * Math.PI) / 180
    const halfHeight = 0.92
    const halfWidth = 1.18
    const distByH = halfHeight / Math.tan(fovRad / 2)
    const distByW = halfWidth / (Math.tan(fovRad / 2) * Math.max(0.4, camera.aspect))
    const dist = Math.max(distByH, distByW) * (options.showTriggerHud ? 1.12 : 1.03)
    const yOffset = options.showTriggerHud ? 0.12 : 0.02
    camera.position.set(0, yOffset, dist)
    camera.lookAt(0, yOffset * 0.55, 0)
  }

  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          if (disposed) return
          fitCamera()
          dirty = true
        })
      : null
  resizeObserver?.observe(container)

  const handleContextLost = (event: Event) => {
    event.preventDefault()
  }
  const handleContextRestored = () => {
    if (disposed) return
    dirty = true
  }
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost)
  renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored)

  function disposeCurrentModel() {
    if (!currentModelRoot) return
    for (const part of parts) {
      if (part.decal) {
        part.group.remove(part.decal.mesh)
        part.decal.normalTex.dispose()
        part.decal.activeTex.dispose()
        part.decal.material.dispose()
        part.decal.mesh.geometry.dispose()
        part.decal = null
      }
    }
    currentModelRoot.traverse((obj) => {
      if (obj.userData.__isDecoration) {
        disposeDecoration(obj)
      } else if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose()
        if (obj.userData.__ownsMaterial && obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
          for (const m of mats) m.dispose()
        }
      }
    })
    modelPivot.remove(currentModelRoot)
    currentModelRoot = null
    parts = []
    leftStickRing = null
    rightStickRing = null
  }

  function rebuildStylesOnly() {
    if (!currentModelRoot) return
    for (const part of parts) {
      // 先移除旧丝印
      if (part.decal) {
        part.group.remove(part.decal.mesh)
        part.decal.normalTex.dispose()
        part.decal.activeTex.dispose()
        part.decal.material.dispose()
        part.decal.mesh.geometry.dispose()
        part.decal = null
      }

      const rawMeshes: THREE.Mesh[] = []
      for (const child of part.group.children) {
        if (child instanceof THREE.Mesh && !child.userData.__isDecoration) {
          rawMeshes.push(child)
        }
      }
      part.meshes = rawMeshes.map((m) => applyPartStyle(m, part.role, options.palette, options.renderStyle))

      if (part.logical && part.logical !== 'LEFT_STICK' && part.logical !== 'RIGHT_STICK') {
        part.decal = attachButtonGlyphDecal(part.group, part.logical, options.palette, options.renderStyle)
      }
    }
    updateLightsAndCamera()
    dirty = true
  }

  async function mountModel(modelId: GamepadModelId) {
    const ticket = ++loadSerial
    try {
      const template = await loadModelTemplate(modelId)
      if (disposed || ticket !== loadSerial) return

      disposeCurrentModel()
      const cloned = template.clone(true)
      // 克隆几何体以便销毁时独立释放且不污染缓存模板
      cloned.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry = obj.geometry.clone()
        }
      })

      currentModelRoot = cloned
      currentModelId = modelId
      modelPivot.add(cloned)

      const collected: PartRuntime[] = []
      cloned.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) return
        const ud = obj.userData as GamepadPartUserData
        if (!ud || !ud.role) return

        const rawMeshes: THREE.Mesh[] = []
        for (const child of obj.children) {
          if (child instanceof THREE.Mesh && !child.userData.__isDecoration) {
            rawMeshes.push(child)
          }
        }
        const styledMeshes = rawMeshes.map((m) => applyPartStyle(m, ud.role!, options.palette, options.renderStyle))

        let decal: GlyphDecalRuntime | null = null
        if (ud.logical && ud.logical !== 'LEFT_STICK' && ud.logical !== 'RIGHT_STICK') {
          decal = attachButtonGlyphDecal(obj, ud.logical, options.palette, options.renderStyle)
        }

        const runtime: PartRuntime = {
          group: obj,
          role: ud.role,
          logical: ud.logical ?? null,
          basePos: obj.position.clone(),
          baseRot: obj.rotation.clone(),
          stickMax: ud.stickMax || 0.38,
          triggerMax: ud.triggerMax || 0.52,
          travel: new THREE.Vector3(...(ud.travel ?? [0, 0, 0])),
          popupOffset: new THREE.Vector3(...(ud.popupOffset ?? [0, 0, 0])),
          meshes: styledMeshes,
          decal,
        }
        collected.push(runtime)

        if (ud.role === 'stick_ring' && ud.logical === 'LEFT_STICK') leftStickRing = runtime
        if (ud.role === 'stick_ring' && ud.logical === 'RIGHT_STICK') rightStickRing = runtime
      })

      parts = collected
      updateLightsAndCamera()
      dirty = true
      onLoaded?.()
    } catch (err) {
      if (disposed || ticket !== loadSerial) return
      console.error('[gamepad3dEngine] 模型加载失败:', modelId, err)
      disposeCurrentModel()
      currentModelId = null
      renderer.clear()
      onError?.(err)
    }
  }

  function applyColorFeedback(part: PartRuntime, intensity: number, activeHex: string) {
    const activeColor = TMP_COLOR.set(activeHex)
    const isWire = options.renderStyle === 'wireframe'
    const isMatteOrCel = options.renderStyle === 'matte' || options.renderStyle === 'cel'

    for (const m of part.meshes) {
      if (isWire) {
        const restColor = m.role === 'top_shell' || m.role === 'bottom_shell' || m.role === 'extra'
          ? WIREFRAME_SHELL_COLOR
          : WIREFRAME_PART_COLOR
        m.material.color.copy(restColor).lerp(activeColor, intensity)
        m.material.opacity = m.baseOpacity + (0.82 - m.baseOpacity) * intensity
        if ('emissive' in m.material) {
          m.material.emissive.copy(intensity > 0.02 ? activeColor : BLACK_COLOR)
          m.material.emissiveIntensity = intensity * 0.65
        }
        if (m.edgeMaterial && m.baseEdgeColor) {
          m.edgeMaterial.color.copy(m.baseEdgeColor).lerp(WHITE_COLOR, intensity * 0.85)
        }
      } else {
        m.material.color.copy(m.baseColor).lerp(activeColor, intensity)
        if ('emissive' in m.material) {
          m.material.emissive.copy(intensity > 0.02 ? activeColor : BLACK_COLOR)
          m.material.emissiveIntensity = isMatteOrCel ? intensity * 0.34 : intensity * 0.22
        }
        if (m.outlineMaterial && m.baseOutlineColor) {
          m.outlineMaterial.color.copy(m.baseOutlineColor).lerp(activeColor, intensity * 0.5)
        }
        if (m.edgeMaterial && m.baseEdgeColor) {
          m.edgeMaterial.color.copy(m.baseEdgeColor).lerp(WHITE_COLOR, intensity * 0.65)
        }
      }
    }

    if (part.decal) {
      const nextActive = intensity > 0.45
      if (part.decal.isActive !== nextActive) {
        part.decal.isActive = nextActive
        part.decal.material.map = nextActive ? part.decal.activeTex : part.decal.normalTex
        part.decal.material.needsUpdate = true
      }
    }
  }

  function projectStickHud(
    ring: PartRuntime | null,
    x: number,
    y: number,
    pressed: boolean,
  ): GamepadHudFrame['leftStick'] {
    if (!ring || !currentModelRoot) {
      return { screenX: 0.35, screenY: 0.55, radiusRatio: 0.08, x, y, pressed }
    }
    // 将投影点抬升至摇杆帽中心高度（局部 +Y 约 0.14），使光弧圆环精准包裹摇杆帽
    TMP_VEC.set(0, 0.14, 0)
    ring.group.localToWorld(TMP_VEC)
    TMP_VEC_EDGE.copy(TMP_VEC)
    TMP_VEC_EDGE.x += 0.21

    TMP_VEC.project(camera)
    TMP_VEC_EDGE.project(camera)

    const screenX = (TMP_VEC.x + 1) * 0.5
    const screenY = (1 - TMP_VEC.y) * 0.5
    const edgeScreenX = (TMP_VEC_EDGE.x + 1) * 0.5
    const radiusRatio = Math.max(0.055, Math.min(0.16, Math.abs(edgeScreenX - screenX) * camera.aspect))
    return { screenX, screenY, radiusRatio, x, y, pressed }
  }

  function lerpStep(current: number, target: number, alpha: number): [number, boolean] {
    const diff = target - current
    if (Math.abs(diff) < 0.0008) {
      return [target, current !== target]
    }
    return [current + diff * alpha, true]
  }

  function update(state: NormalizedGamepadState, connected: boolean): GamepadHudFrame | null {
    if (disposed || !currentModelRoot) return null

    const accentHex = options.pressedColor || options.palette.defaultAccent
    const triggerHex = options.pressedColor || options.palette.triggerAccent
    const sensitivityScale = Math.max(0.5, Math.min(2.2, options.stickSensitivity / 18))

    const targetLx = connected ? state.sticks.LEFT_STICK.x : 0
    const targetLy = connected ? state.sticks.LEFT_STICK.y : 0
    const targetRx = connected ? state.sticks.RIGHT_STICK.x : 0
    const targetRy = connected ? state.sticks.RIGHT_STICK.y : 0
    const targetLt = connected ? state.buttons.LEFT_SHOULDER_2.value : 0
    const targetRt = connected ? state.buttons.RIGHT_SHOULDER_2.value : 0
    const targetLb = connected && state.buttons.LEFT_SHOULDER_1.pressed ? 1 : 0
    const targetRb = connected && state.buttons.RIGHT_SHOULDER_1.pressed ? 1 : 0
    const targetL3 = connected && state.buttons.LEFT_STICK_PRESS.pressed ? 1 : 0
    const targetR3 = connected && state.buttons.RIGHT_STICK_PRESS.pressed ? 1 : 0

    let changed = dirty
    let c = false
    ;[smooth.lx, c] = lerpStep(smooth.lx, targetLx, 0.42); changed ||= c
    ;[smooth.ly, c] = lerpStep(smooth.ly, targetLy, 0.42); changed ||= c
    ;[smooth.rx, c] = lerpStep(smooth.rx, targetRx, 0.42); changed ||= c
    ;[smooth.ry, c] = lerpStep(smooth.ry, targetRy, 0.42); changed ||= c
    ;[smooth.lt, c] = lerpStep(smooth.lt, targetLt, 0.45); changed ||= c
    ;[smooth.rt, c] = lerpStep(smooth.rt, targetRt, 0.45); changed ||= c
    ;[smooth.lb, c] = lerpStep(smooth.lb, targetLb, 0.55); changed ||= c
    ;[smooth.rb, c] = lerpStep(smooth.rb, targetRb, 0.55); changed ||= c
    ;[smooth.l3, c] = lerpStep(smooth.l3, targetL3, 0.55); changed ||= c
    ;[smooth.r3, c] = lerpStep(smooth.r3, targetR3, 0.55); changed ||= c

    for (const btn of LogicalButtonsList) {
      const targetVal = connected && state.buttons[btn]?.pressed ? 1 : 0
      ;[smooth.buttons[btn], c] = lerpStep(smooth.buttons[btn], targetVal, 0.58)
      changed ||= c
    }

    let nextTiltY = 0
    if (options.renderStyle !== 'flat') {
      const tiltTargetY = (smooth.lx + smooth.rx) * 0.035
      ;[nextTiltY, c] = lerpStep(modelPivot.rotation.y, tiltTargetY, 0.2)
      changed ||= c
    } else if (modelPivot.rotation.y !== 0) {
      changed = true
    }

    if (!changed) return null
    dirty = false

    const popupFactor = options.triggerPopup ? 0.72 : 0.14
    const enableStickTint = options.stickIndicator === 'tint' || options.stickIndicator === 'both'
    const leftMag = Math.min(1, Math.hypot(smooth.lx, smooth.ly))
    const rightMag = Math.min(1, Math.hypot(smooth.rx, smooth.ry))
    const leftTint = enableStickTint && leftMag > 0.01 ? Math.pow(leftMag, 0.85) : 0
    const rightTint = enableStickTint && rightMag > 0.01 ? Math.pow(rightMag, 0.85) : 0

    for (const part of parts) {
      if (part.role === 'stick_ring' && part.logical === 'LEFT_STICK') {
        const maxAngle = part.stickMax * sensitivityScale
        // 绕球铰 X/Z 轴按偏移方向真实 3D 倾转（+x 向右推对应绕 -Z 旋转，+y 向下拉对应绕 +X 旋转）
        part.group.rotation.set(
          part.baseRot.x + smooth.ly * maxAngle,
          part.baseRot.y,
          part.baseRot.z - smooth.lx * maxAngle,
        )
        // L3 下压沿摇杆轴向沉降
        part.group.position.set(part.basePos.x, part.basePos.y - smooth.l3 * 0.045, part.basePos.z)
        applyColorFeedback(part, Math.max(smooth.l3, leftTint * 0.92), accentHex)
      } else if (part.role === 'stick_ring' && part.logical === 'RIGHT_STICK') {
        const maxAngle = part.stickMax * sensitivityScale
        part.group.rotation.set(
          part.baseRot.x + smooth.ry * maxAngle,
          part.baseRot.y,
          part.baseRot.z - smooth.rx * maxAngle,
        )
        part.group.position.set(part.basePos.x, part.basePos.y - smooth.r3 * 0.045, part.basePos.z)
        applyColorFeedback(part, Math.max(smooth.r3, rightTint * 0.92), accentHex)
      } else if (part.role === 'stick_shaft' && part.logical === 'LEFT_STICK') {
        // 下方球形底座保持原色，不随偏移或按下染色
        applyColorFeedback(part, 0, accentHex)
      } else if (part.role === 'stick_shaft' && part.logical === 'RIGHT_STICK') {
        applyColorFeedback(part, 0, accentHex)
      } else if (part.role === 'stick_cap' && part.logical === 'LEFT_STICK_PRESS') {
        applyColorFeedback(part, Math.max(smooth.l3, leftTint * 0.78), accentHex)
      } else if (part.role === 'stick_cap' && part.logical === 'RIGHT_STICK_PRESS') {
        applyColorFeedback(part, Math.max(smooth.r3, rightTint * 0.78), accentHex)
      } else if (part.role === 'trigger') {
        const val = part.logical === 'LEFT_SHOULDER_2' ? smooth.lt : smooth.rt
        const popX = part.popupOffset.x * popupFactor
        const popY = part.popupOffset.y * popupFactor
        const popZ = part.popupOffset.z * popupFactor
        // 压下时同时有微下沉 + 绕物理转轴顺滑旋转
        part.group.position.set(
          part.basePos.x + popX,
          part.basePos.y + popY - val * 0.035,
          part.basePos.z + popZ + val * 0.06,
        )
        part.group.rotation.set(part.baseRot.x + val * part.triggerMax, part.baseRot.y, part.baseRot.z)
        applyColorFeedback(part, val, triggerHex)
      } else if (part.role === 'bumper') {
        const val = part.logical === 'LEFT_SHOULDER_1' ? smooth.lb : smooth.rb
        const popFactor = options.triggerPopup ? 0.55 : 0.08
        part.group.position.set(
          part.basePos.x + part.popupOffset.x * popFactor,
          part.basePos.y + part.popupOffset.y * popFactor - val * 0.02,
          part.basePos.z + part.popupOffset.z * popFactor + val * 0.065,
        )
        applyColorFeedback(part, val, accentHex)
      } else if (part.logical && part.logical !== 'LEFT_STICK' && part.logical !== 'RIGHT_STICK') {
        const val = smooth.buttons[part.logical] ?? 0
        // 保持按键下沉幅度在壳面之上，确保实心模式下按下高亮色清晰可见
        const pressDepth = part.role === 'touchpad' ? 0.008 : 0.012
        part.group.position.set(
          part.basePos.x + part.travel.x * val,
          part.basePos.y - pressDepth * val,
          part.basePos.z + part.travel.z * val,
        )
        applyColorFeedback(part, val, accentHex)
      }
    }

    // 根据摇杆合力让整个手柄产生极其克制的微倾呼吸感（极简平面风保持稳固零晃动）
    modelPivot.rotation.y = options.renderStyle !== 'flat' ? nextTiltY : 0

    modelPivot.updateMatrixWorld(true)
    renderer.render(scene, camera)

    return {
      leftTrigger: smooth.lt,
      rightTrigger: smooth.rt,
      leftBumper: smooth.lb > 0.35,
      rightBumper: smooth.rb > 0.35,
      leftStick: projectStickHud(leftStickRing, smooth.lx, smooth.ly, smooth.l3 > 0.35),
      rightStick: projectStickHud(rightStickRing, smooth.rx, smooth.ry, smooth.r3 > 0.35),
      accentColor: accentHex,
      triggerColor: triggerHex,
    }
  }

  function hitTestInteractive(clientX: number, clientY: number): LogicalButton | 'LEFT_STICK' | 'RIGHT_STICK' | null {
    if (!currentModelRoot) return null
    const rect = renderer.domElement.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointerNdc, camera)

    const hits = raycaster.intersectObjects(modelPivot.children, true)
    for (const hit of hits) {
      let cur: THREE.Object3D | null = hit.object
      while (cur && cur !== modelPivot) {
        const ud = cur.userData as GamepadPartUserData | undefined
        if (ud?.logical) {
          if (ud.logical === 'LEFT_STICK_PRESS') return 'LEFT_STICK'
          if (ud.logical === 'RIGHT_STICK_PRESS') return 'RIGHT_STICK'
          return ud.logical
        }
        cur = cur.parent
      }
    }
    return null
  }

  function setOptions(next: Partial<Gamepad3dEngineOptions>) {
    const prevModelId = options.modelId
    const prevStyle = options.renderStyle
    const prevPalette = options.palette
    options = { ...options, ...next }

    if (options.modelId !== prevModelId || !currentModelId) {
      void mountModel(options.modelId)
      return
    }
    if (options.renderStyle !== prevStyle || options.palette !== prevPalette) {
      rebuildStylesOnly()
      return
    }
    updateLightsAndCamera()
  }

  function markDirty() {
    dirty = true
  }

  function dispose() {
    disposed = true
    resizeObserver?.disconnect()
    renderer.domElement.removeEventListener('webglcontextlost', handleContextLost)
    renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored)
    disposeCurrentModel()
    renderer.dispose()
    renderer.domElement.remove()
  }

  // 启动首次模型挂载
  void mountModel(options.modelId)

  return {
    setOptions,
    update,
    hitTestInteractive,
    markDirty,
    dispose,
  }
}
