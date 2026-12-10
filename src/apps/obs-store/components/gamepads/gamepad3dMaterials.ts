import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import type {
  GamepadColorPalette,
  GamepadGlyphKind,
  GamepadRenderStyle,
  LogicalButton,
} from '@/shared/types/gamepad'
import type { GamepadPartRole } from './gamepad3dTypes'

let cachedToonGradient: THREE.DataTexture | null = null

export function getToonGradientTexture(): THREE.DataTexture {
  if (cachedToonGradient) return cachedToonGradient
  const data = new Uint8Array([155, 155, 155, 255, 255, 255, 255, 255])
  const tex = new THREE.DataTexture(data, 2, 1, THREE.RGBAFormat)
  tex.minFilter = THREE.NearestFilter
  tex.magFilter = THREE.NearestFilter
  tex.needsUpdate = true
  cachedToonGradient = tex
  return tex
}

/**
 * 反转法线均匀外轮廓网格（Inverted Hull）：
 * 仅勾勒真实外边缘，避免曲面内部出现杂乱三角边线。
 */
export function createSmoothOutlineMesh(
  geometry: THREE.BufferGeometry,
  thickness: number,
  color: string | number,
): THREE.Mesh {
  const cloned = geometry.clone()
  cloned.deleteAttribute('uv')
  cloned.deleteAttribute('normal')
  const merged = mergeVertices(cloned, 1e-4)
  merged.computeVertexNormals()

  const pos = merged.attributes.position
  const norm = merged.attributes.normal
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) + norm.getX(i) * thickness,
      pos.getY(i) + norm.getY(i) * thickness,
      pos.getZ(i) + norm.getZ(i) * thickness,
    )
  }
  pos.needsUpdate = true

  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  })
  const mesh = new THREE.Mesh(merged, mat)
  mesh.userData.__isDecoration = true
  return mesh
}

/**
 * 在按键顶面绘制高对比矢量丝印贴片（支持常态与按下高亮两套纹理无缝切换）
 */
export function createGlyphTexture(symbol: GamepadGlyphKind, color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128)
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = 11
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    switch (symbol) {
      case 'cross':
        ctx.beginPath()
        ctx.moveTo(34, 34)
        ctx.lineTo(94, 94)
        ctx.moveTo(94, 34)
        ctx.lineTo(34, 94)
        ctx.stroke()
        break
      case 'circle':
        ctx.beginPath()
        ctx.arc(64, 64, 31, 0, Math.PI * 2)
        ctx.stroke()
        break
      case 'square':
        ctx.strokeRect(34, 34, 60, 60)
        break
      case 'triangle':
        ctx.beginPath()
        ctx.moveTo(64, 28)
        ctx.lineTo(98, 90)
        ctx.lineTo(30, 90)
        ctx.closePath()
        ctx.stroke()
        break
      case 'view':
        ctx.lineWidth = 8
        ctx.strokeRect(28, 30, 44, 38)
        ctx.strokeRect(56, 56, 44, 38)
        break
      case 'menu':
        ctx.lineWidth = 9
        ctx.beginPath()
        ctx.moveTo(30, 40)
        ctx.lineTo(98, 40)
        ctx.moveTo(30, 64)
        ctx.lineTo(98, 64)
        ctx.moveTo(30, 88)
        ctx.lineTo(98, 88)
        ctx.stroke()
        break
      case 'minus':
        ctx.lineWidth = 12
        ctx.beginPath()
        ctx.moveTo(32, 64)
        ctx.lineTo(96, 64)
        ctx.stroke()
        break
      case 'plus':
        ctx.lineWidth = 12
        ctx.beginPath()
        ctx.moveTo(32, 64)
        ctx.lineTo(96, 64)
        ctx.moveTo(64, 32)
        ctx.lineTo(64, 96)
        ctx.stroke()
        break
      case 'xbox':
        ctx.lineWidth = 9
        ctx.beginPath()
        ctx.arc(64, 64, 42, 0, Math.PI * 2)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(40, 40)
        ctx.quadraticCurveTo(64, 60, 88, 88)
        ctx.moveTo(88, 40)
        ctx.quadraticCurveTo(64, 60, 40, 88)
        ctx.stroke()
        break
      case 'ps':
        ctx.font = '800 56px system-ui, -apple-system, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('PS', 64, 66)
        break
      case 'home':
        ctx.lineWidth = 9
        ctx.beginPath()
        ctx.moveTo(28, 66)
        ctx.lineTo(64, 32)
        ctx.lineTo(100, 66)
        ctx.moveTo(42, 60)
        ctx.lineTo(42, 94)
        ctx.lineTo(86, 94)
        ctx.lineTo(86, 60)
        ctx.stroke()
        break
      default:
        ctx.font = '800 72px system-ui, -apple-system, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(symbol, 64, 68)
        break
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

export function resolveRoleBaseColor(role: GamepadPartRole, palette: GamepadColorPalette): string {
  switch (role) {
    case 'top_shell':
      return palette.topShell
    case 'bottom_shell':
      return palette.bottomShell
    case 'extra':
      return palette.extra
    case 'touchpad':
      return palette.touchpad
    case 'face_button':
    case 'system_button':
      return palette.button
    case 'guide_button':
      return palette.bottomShell
    case 'dpad':
      return palette.dpad
    case 'stick_shaft':
      return palette.stick
    case 'stick_ring':
      return palette.ring
    case 'stick_cap':
      return palette.cap
    case 'bumper':
      return palette.bumper
    case 'trigger':
      return palette.trigger
    default:
      return palette.topShell
  }
}

export interface StyledMeshRuntime {
  mesh: THREE.Mesh
  role: GamepadPartRole
  baseColor: THREE.Color
  material: THREE.MeshBasicMaterial | THREE.MeshLambertMaterial | THREE.MeshToonMaterial
  outlineMaterial: THREE.MeshBasicMaterial | null
  baseOutlineColor: THREE.Color | null
  edgeMaterial: THREE.LineBasicMaterial | null
  baseEdgeColor: THREE.Color | null
  baseOpacity: number
}

export interface GlyphDecalRuntime {
  mesh: THREE.Mesh
  normalTex: THREE.CanvasTexture
  activeTex: THREE.CanvasTexture
  material: THREE.MeshBasicMaterial
  isActive: boolean
}

/**
 * 为单个部件网格构造目标渲染风格的材质、描边与线框装饰。
 * 四种风格均为去油设计（零环境镜面油光反射）。
 */
export function applyPartStyle(
  mesh: THREE.Mesh,
  role: GamepadPartRole,
  palette: GamepadColorPalette,
  style: GamepadRenderStyle,
): StyledMeshRuntime {
  // 清理旧的装饰子节点（描边 / 线框）
  for (let i = mesh.children.length - 1; i >= 0; i--) {
    const child = mesh.children[i]
    if (child.userData.__isDecoration) {
      disposeDecoration(child)
      mesh.remove(child)
    }
  }

  if (!mesh.geometry.attributes.normal) {
    mesh.geometry.computeVertexNormals()
  }

  const isShell = role === 'top_shell' || role === 'bottom_shell' || role === 'extra'
  const isStickPart = role === 'stick_shaft' || role === 'stick_ring' || role === 'stick_cap'
  const baseHex = resolveRoleBaseColor(role, palette)
  const baseColor = new THREE.Color(baseHex)

  let material: THREE.MeshBasicMaterial | THREE.MeshLambertMaterial | THREE.MeshToonMaterial
  let outlineMaterial: THREE.MeshBasicMaterial | null = null
  let baseOutlineColor: THREE.Color | null = null
  let edgeMaterial: THREE.LineBasicMaterial | null = null
  let baseEdgeColor: THREE.Color | null = null
  let baseOpacity = 1

  if (style === 'flat') {
    if (isStickPart) {
      // 极简平面风中，唯独摇杆保留克制哑光 3D 立体明暗与边环，旋转时立体效果最清晰
      material = new THREE.MeshLambertMaterial({ color: baseColor.clone() })
      const edges = new THREE.EdgesGeometry(mesh.geometry, 32)
      baseEdgeColor = new THREE.Color('#94a3b8')
      edgeMaterial = new THREE.LineBasicMaterial({
        color: baseEdgeColor.clone(),
        transparent: true,
        opacity: 0.45,
      })
      const line = new THREE.LineSegments(edges, edgeMaterial)
      line.userData.__isDecoration = true
      mesh.add(line)
    } else {
      // 外壳、按键、十字键、肩键、扳机：纯平无光照色块 + 均匀外轮廓描边
      material = new THREE.MeshBasicMaterial({ color: baseColor.clone() })
      const thickness = isShell ? 0.011 : 0.0075
      const outHex = isShell ? palette.outline : palette.buttonOutline
      baseOutlineColor = new THREE.Color(outHex)
      const outlineMesh = createSmoothOutlineMesh(mesh.geometry, thickness, outHex)
      outlineMaterial = outlineMesh.material as THREE.MeshBasicMaterial
      mesh.add(outlineMesh)

      // 为非壳体部件（含触摸板、按键、十字键等）补充高阈值结构线，强化白壳十字键/按键层次
      if (!isShell) {
        const threshold = role === 'dpad' ? 30 : 40
        const edges = new THREE.EdgesGeometry(mesh.geometry, threshold)
        baseEdgeColor = new THREE.Color(role === 'dpad' ? palette.buttonOutline : palette.crease)
        edgeMaterial = new THREE.LineBasicMaterial({
          color: baseEdgeColor.clone(),
          transparent: true,
          opacity: role === 'dpad' ? 0.62 : 0.4,
        })
        const line = new THREE.LineSegments(edges, edgeMaterial)
        line.userData.__isDecoration = true
        mesh.add(line)
      }
    }
  } else if (style === 'matte') {
    // 纯哑光工业风：MeshLambertMaterial 零镜面油光 + 细腻轮廓线
    material = new THREE.MeshLambertMaterial({ color: baseColor.clone() })
    const edges = new THREE.EdgesGeometry(mesh.geometry, isShell ? 36 : 30)
    baseEdgeColor = new THREE.Color(isShell ? palette.crease : palette.buttonOutline)
    edgeMaterial = new THREE.LineBasicMaterial({
      color: baseEdgeColor.clone(),
      transparent: true,
      opacity: isShell ? 0.24 : 0.42,
    })
    const line = new THREE.LineSegments(edges, edgeMaterial)
    line.userData.__isDecoration = true
    mesh.add(line)
  } else if (style === 'cel') {
    // 2.5D 矢量赛璐璐风：两阶明暗 + 矢量结构描边
    material = new THREE.MeshToonMaterial({
      color: baseColor.clone(),
      gradientMap: getToonGradientTexture(),
    })
    const thickness = isShell ? 0.01 : 0.0065
    const outHex = isShell ? palette.outline : palette.buttonOutline
    baseOutlineColor = new THREE.Color(outHex)
    const outlineMesh = createSmoothOutlineMesh(mesh.geometry, thickness, outHex)
    outlineMaterial = outlineMesh.material as THREE.MeshBasicMaterial
    mesh.add(outlineMesh)

    const edges = new THREE.EdgesGeometry(mesh.geometry, 32)
    baseEdgeColor = new THREE.Color(isShell ? palette.outline : palette.buttonOutline)
    edgeMaterial = new THREE.LineBasicMaterial({
      color: baseEdgeColor.clone(),
      transparent: true,
      opacity: isShell ? 0.42 : 0.65,
    })
    const line = new THREE.LineSegments(edges, edgeMaterial)
    line.userData.__isDecoration = true
    mesh.add(line)
  } else {
    // 半透明科技线框风：高阈值 34° 去除握把曲面斜杂线
    baseOpacity = isShell ? 0.2 : 0.46
    const wireBase = new THREE.Color(isShell ? '#0f172a' : '#1e293b')
    material = new THREE.MeshLambertMaterial({
      color: wireBase,
      transparent: true,
      opacity: baseOpacity,
      depthWrite: !isShell,
    })
    const edges = new THREE.EdgesGeometry(mesh.geometry, isShell ? 35 : 28)
    baseEdgeColor = new THREE.Color(isShell ? '#64748b' : '#94a3b8')
    edgeMaterial = new THREE.LineBasicMaterial({
      color: baseEdgeColor.clone(),
      transparent: true,
      opacity: isShell ? 0.68 : 0.94,
    })
    const line = new THREE.LineSegments(edges, edgeMaterial)
    line.userData.__isDecoration = true
    mesh.add(line)
  }

  // 仅释放运行时创建的旧材质，避免误释放共享 GLB 模板自带材质
  if (mesh.userData.__ownsMaterial && mesh.material) {
    const oldMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const m of oldMats) m.dispose()
  }
  mesh.material = material
  mesh.userData.__ownsMaterial = true

  return {
    mesh,
    role,
    baseColor,
    material,
    outlineMaterial,
    baseOutlineColor,
    edgeMaterial,
    baseEdgeColor,
    baseOpacity,
  }
}

export function attachButtonGlyphDecal(
  partGroup: THREE.Object3D,
  logical: LogicalButton,
  palette: GamepadColorPalette,
  style: GamepadRenderStyle,
): GlyphDecalRuntime | null {
  const spec = palette.glyphs[logical]
  if (!spec) return null

  const box = new THREE.Box3()
  for (const child of partGroup.children) {
    if (child instanceof THREE.Mesh && !child.userData.__isDecoration) {
      child.geometry.computeBoundingBox()
      if (child.geometry.boundingBox) {
        box.union(child.geometry.boundingBox)
      }
    }
  }
  if (box.isEmpty()) return null

  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  const span = Math.min(size.x, size.z)
  const decalSize = Math.max(0.055, Math.min(0.11, span * 0.72))

  const normalColor = style === 'wireframe' ? '#e2e8f0' : spec.color
  const activeColor = spec.activeColor ?? '#ffffff'
  const normalTex = createGlyphTexture(spec.symbol, normalColor)
  const activeTex = createGlyphTexture(spec.symbol, activeColor)

  const mat = new THREE.MeshBasicMaterial({
    map: normalTex,
    transparent: true,
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  })
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(decalSize, decalSize), mat)
  plane.rotation.x = -Math.PI / 2
  plane.position.set(center.x, box.max.y + 0.008, center.z)
  plane.userData.__isDecoration = true
  partGroup.add(plane)

  return {
    mesh: plane,
    normalTex,
    activeTex,
    material: mat,
    isActive: false,
  }
}

export function disposeDecoration(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
      child.geometry.dispose()
      const mats = Array.isArray(child.material) ? child.material : [child.material]
      for (const m of mats) {
        if ('map' in m && m.map && m.map instanceof THREE.Texture) {
          m.map.dispose()
        }
        m.dispose()
      }
    }
  })
}
