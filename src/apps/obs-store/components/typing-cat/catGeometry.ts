import * as THREE from 'three'

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const rnd = (a: number, b: number) => a + Math.random() * (b - a)
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

export function createParametricGeometry(
  func: (u: number, v: number, target: THREE.Vector3) => void,
  slices: number,
  stacks: number,
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry()
  const vertices: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const p = new THREE.Vector3()

  for (let i = 0; i <= stacks; i++) {
    const v = i / stacks
    for (let j = 0; j <= slices; j++) {
      const u = j / slices
      func(u, v, p)
      vertices.push(p.x, p.y, p.z)
      uvs.push(u, v)
    }
  }

  const sliceCount = slices + 1
  for (let i = 0; i < stacks; i++) {
    for (let j = 0; j < slices; j++) {
      const a = i * sliceCount + j
      const b = i * sliceCount + j + 1
      const c = (i + 1) * sliceCount + j + 1
      const d = (i + 1) * sliceCount + j
      indices.push(a, b, d, b, c, d)
    }
  }

  geo.setIndex(indices)
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.computeVertexNormals()
  return geo
}

export function createRoundedSlab(w: number, d: number, r: number, hgt: number): THREE.ExtrudeGeometry {
  const sh = new THREE.Shape()
  const x = w / 2
  const y = d / 2
  sh.moveTo(-x + r, -y)
  sh.lineTo(x - r, -y)
  sh.quadraticCurveTo(x, -y, x, -y + r)
  sh.lineTo(x, y - r)
  sh.quadraticCurveTo(x, y, x - r, y)
  sh.lineTo(-x + r, y)
  sh.quadraticCurveTo(-x, y, -x, y - r)
  sh.lineTo(-x, -y + r)
  sh.quadraticCurveTo(-x, -y, -x + r, -y)
  const g = new THREE.ExtrudeGeometry(sh, { depth: hgt, bevelEnabled: false, curveSegments: 6 })
  g.rotateX(-Math.PI / 2)
  return g
}

export function createSplineLookup(pts: readonly [number, number][]): (y: number) => number {
  const curve = new THREE.SplineCurve(pts.map(([a, b]) => new THREE.Vector2(a, b)))
  const table = curve.getPoints(120)
  return (y: number) => {
    let k = 0
    while (k < table.length - 2 && table[k + 1].x < y) k++
    const a = table[k]
    const b = table[k + 1]
    const f = clamp((y - a.x) / Math.max(1e-6, b.x - a.x), 0, 1)
    return a.y + (b.y - a.y) * f
  }
}
