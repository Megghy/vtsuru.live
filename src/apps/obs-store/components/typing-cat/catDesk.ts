import * as THREE from 'three'

import { V, createRoundedSlab } from './catGeometry'
import { flat, back } from './catMaterials'

export const KEY_TOP = 0.2
export type PawSide = 'L' | 'R'

export interface KeyEntry {
  code: string
  label: string
  mesh: THREE.Mesh<THREE.ExtrudeGeometry, THREE.MeshBasicMaterial>
  base: THREE.Color
  ox: number
  x: number
  z: number
  down: boolean
  glow: number
}

const KEYBOARD_ROWS: readonly (readonly [string, number, string])[][] = [
  [
    ['Backquote', 1, '`'],
    ['Digit1', 1, '1'],
    ['Digit2', 1, '2'],
    ['Digit3', 1, '3'],
    ['Digit4', 1, '4'],
    ['Digit5', 1, '5'],
    ['Digit6', 1, '6'],
    ['Digit7', 1, '7'],
    ['Digit8', 1, '8'],
    ['Digit9', 1, '9'],
    ['Digit0', 1, '0'],
    ['Minus', 1, '-'],
    ['Equal', 1, '='],
    ['Backspace', 2, '⌫'],
  ],
  [
    ['Tab', 1.5, '⇥'],
    ['KeyQ', 1, 'Q'],
    ['KeyW', 1, 'W'],
    ['KeyE', 1, 'E'],
    ['KeyR', 1, 'R'],
    ['KeyT', 1, 'T'],
    ['KeyY', 1, 'Y'],
    ['KeyU', 1, 'U'],
    ['KeyI', 1, 'I'],
    ['KeyO', 1, 'O'],
    ['KeyP', 1, 'P'],
    ['BracketLeft', 1, '['],
    ['BracketRight', 1, ']'],
    ['Backslash', 1.5, '\\'],
  ],
  [
    ['CapsLock', 1.75, '⇪'],
    ['KeyA', 1, 'A'],
    ['KeyS', 1, 'S'],
    ['KeyD', 1, 'D'],
    ['KeyF', 1, 'F'],
    ['KeyG', 1, 'G'],
    ['KeyH', 1, 'H'],
    ['KeyJ', 1, 'J'],
    ['KeyK', 1, 'K'],
    ['KeyL', 1, 'L'],
    ['Semicolon', 1, ';'],
    ['Quote', 1, "'"],
    ['Enter', 2.25, '⏎'],
  ],
  [
    ['ShiftLeft', 2.25, '⇧'],
    ['KeyZ', 1, 'Z'],
    ['KeyX', 1, 'X'],
    ['KeyC', 1, 'C'],
    ['KeyV', 1, 'V'],
    ['KeyB', 1, 'B'],
    ['KeyN', 1, 'N'],
    ['KeyM', 1, 'M'],
    ['Comma', 1, ','],
    ['Period', 1, '.'],
    ['Slash', 1, '/'],
    ['ShiftRight', 2.75, '⇧'],
  ],
  [
    ['ControlLeft', 1.25, '⌃'],
    ['AltLeft', 1.25, '⌥'],
    ['MetaLeft', 1.25, '⌘'],
    ['Space', 7.5, 'space'],
    ['MetaRight', 1.25, '⌘'],
    ['AltRight', 1.25, '⌥'],
    ['ControlRight', 1.25, '⌃'],
  ],
]

// Touch-typing hands: these keys belong to the owner's left hand (paw on screen right because the keyboard faces the cat).
const LEFT_HAND_KEYS = new Set([
  'Escape',
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'Backquote',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Tab',
  'KeyQ',
  'KeyW',
  'KeyE',
  'KeyR',
  'KeyT',
  'CapsLock',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyF',
  'KeyG',
  'ShiftLeft',
  'KeyZ',
  'KeyX',
  'KeyC',
  'KeyV',
  'KeyB',
  'ControlLeft',
  'AltLeft',
  'MetaLeft',
])

export function createCatDesk(scene: THREE.Scene) {
  // ---------- keyboard & mouse ----------
  const KB = { unit: 0.18, z0: 0.92 }
  const DESK_DX = 0.2825
  const board = new THREE.Group()
  scene.add(board)

  const boardBaseMat = flat('#22231f')
  const boardBase = new THREE.Mesh(createRoundedSlab(15 * KB.unit + 0.2, 5 * KB.unit + 0.2, 0.11, 0.1), boardBaseMat)
  boardBase.position.set(DESK_DX, 0, KB.z0 + 2.5 * KB.unit)
  board.add(boardBase)

  const KEYCAP = {
    plain: new THREE.Color('#fbfbf3'),
    mod: new THREE.Color('#e3dfce'),
    accent: new THREE.Color('#f2b25c'),
  }
  const keys = new Map<string, KeyEntry>()
  const capColor = new THREE.Color('#fbfbf3')
  const hitColor = new THREE.Color('#b9d36b')

  KEYBOARD_ROWS.forEach((row, r) => {
    let x = 0
    row.forEach(([code, w, label]) => {
      const wx = DESK_DX + (7.5 - (x + w / 2)) * KB.unit
      const wz = KB.z0 + (4 - r + 0.5) * KB.unit
      const base =
        code === 'Enter' || code === 'Backquote'
          ? KEYCAP.accent
          : (w > 1 && code !== 'Space') || /^(Alt|Meta|Control)/.test(code)
            ? KEYCAP.mod
            : KEYCAP.plain
      const mesh = new THREE.Mesh(createRoundedSlab(w * KB.unit - 0.03, KB.unit - 0.03, 0.035, 0.09), flat('#fbfbf3'))
      mesh.geometry.translate(0, -0.045, 0)
      mesh.position.set(wx, 0.145, wz)
      board.add(mesh)
      keys.set(code, { code, label, mesh, base, ox: wx - DESK_DX, x: wx, z: wz, down: false, glow: 0 })
      x += w
    })
  })

  const MOUSE_AT = V(-1.795 + DESK_DX, 0, 1.08)
  const mouseGroup = new THREE.Group()
  mouseGroup.position.copy(MOUSE_AT)
  scene.add(mouseGroup)

  let mousePaw: PawSide = 'L'
  let deskDir = 1
  function setHanded(leftMouse: boolean) {
    deskDir = leftMouse ? -1 : 1
    mousePaw = leftMouse ? 'R' : 'L'
    boardBase.position.x = DESK_DX * deskDir
    keys.forEach((k) => {
      k.x = DESK_DX * deskDir + k.ox
      k.mesh.position.x = k.x
    })
    MOUSE_AT.x = (-1.795 + DESK_DX) * deskDir
  }

  const pawFor = (code: string): PawSide => (LEFT_HAND_KEYS.has(code) ? 'R' : 'L')

  const mouseBodyMat = flat('#fbfbf3')
  const mouseBody = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16), mouseBodyMat)
  mouseBody.scale.set(0.7, 0.42, 1.2)
  mouseBody.position.y = 0.1
  mouseGroup.add(mouseBody)

  const mouseRim = new THREE.Mesh(mouseBody.geometry, back('#1c1d1a'))
  mouseRim.scale.set(0.77, 0.47, 1.27)
  mouseRim.position.y = 0.1
  mouseGroup.add(mouseRim)

  const mouseBtn = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.02, 0.16), flat('#1c1d1a'))
  mouseBtn.position.set(0, 0.215, 0.24)
  mouseGroup.add(mouseBtn)

  const mouseWheel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.09), flat('#f2b25c'))
  mouseWheel.position.set(0, 0.222, 0.16)
  mouseGroup.add(mouseWheel)

  const handedness = {
    get mousePaw() {
      return mousePaw
    },
    get deskDir() {
      return deskDir
    },
  }

  return {
    KB,
    board,
    boardBaseMat,
    boardBase,
    KEYCAP,
    keys,
    capColor,
    hitColor,
    MOUSE_AT,
    mouseGroup,
    handedness,
    setHanded,
    pawFor,
    mouseBodyMat,
  }
}
