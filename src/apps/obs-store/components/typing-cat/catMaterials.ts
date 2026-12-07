import * as THREE from 'three'

import type { createCatDesk } from './catDesk'
import type { TypingCatEngineOptions } from './catEngine'
import type { createCatMesh } from './catMesh'
import { resolveTypingCatColors, TYPING_CAT_COATS, TYPING_CAT_DESK_THEMES } from './types'
import type {
  TypingCatCoatId,
  TypingCatCoatPreset,
  TypingCatCustomColors,
  TypingCatDeskTheme,
  TypingCatDeskThemeId,
} from './types'
export const flat = (color: THREE.ColorRepresentation) => new THREE.MeshBasicMaterial({ color })
export const back = (color: THREE.ColorRepresentation) => new THREE.MeshBasicMaterial({ color, side: THREE.BackSide })
export function createCatMaterials() {
  const onFace = (color: THREE.ColorRepresentation, k: number) =>
    new THREE.MeshBasicMaterial({
      color,
      polygonOffset: true,
      polygonOffsetFactor: -4 * k,
      polygonOffsetUnits: -4 * k,
    })

  // Materials recoloured by coat presets
  const M = {
    lid: onFace('#101010', 3),
    blush: flat('#f08f9c'),
    shut: onFace('#8b8f86', 1),
    fur: flat('#101010'),
    patch: flat('#101010'),
    line: back('#8b8f86'),
    eyeL: onFace('#b9d36b', 1),
    eyeR: onFace('#b9d36b', 1),
    pupil: onFace('#0b0b0b', 2),
    whisker: flat('#f4f4ee'),
    whiskerOut: flat('#101010'),
    stripe: onFace('#101010', 1),
    inner: flat('#101010'),
    body: new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
    head: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    ear: new THREE.MeshBasicMaterial({ color: 0x101010, side: THREE.DoubleSide }),
    tail: flat('#101010'),
    mouth: onFace('#d8667c', 2),
  }
  M.eyeL.side = THREE.DoubleSide
  M.eyeR.side = THREE.DoubleSide
  M.pupil.side = THREE.DoubleSide
  M.stripe.side = THREE.DoubleSide
  M.inner.side = THREE.DoubleSide

  return { M }
}

export function createCatAppearance({
  renderer,
  M,
  desk: { boardBaseMat, KEYCAP, capColor, hitColor },
  rig: { bodyTex, headTex, TEX, paintBlob, whiskers, accessoriesRig },
  initialOptions,
  display,
}: {
  renderer: THREE.WebGLRenderer
  M: ReturnType<typeof createCatMaterials>['M']
  desk: ReturnType<typeof createCatDesk>
  rig: ReturnType<typeof createCatMesh>
  initialOptions: TypingCatEngineOptions
  display: { showOutline: boolean }
}) {
  let currentCoat: TypingCatCoatPreset = TYPING_CAT_COATS[0]
  let currentDeskTheme: TypingCatDeskTheme = TYPING_CAT_DESK_THEMES[0]
  let customColors: Partial<TypingCatCustomColors> = initialOptions.colors ? { ...initialOptions.colors } : {}
  let resolvedColors: TypingCatCustomColors = resolveTypingCatColors(initialOptions.coat, customColors)
  function paintCoat(c: TypingCatCoatPreset, colors: TypingCatCustomColors) {
    const b = bodyTex.g
    const h = headTex.g
    const pat = c.pattern || ''
    b.fillStyle = colors.body
    b.fillRect(0, 0, TEX, TEX)
    h.fillStyle = colors.head
    h.fillRect(0, 0, TEX, TEX)
    if (pat.includes('tabby')) {
      const leaf = (g: CanvasRenderingContext2D, u0: number, v0: number, u1: number, v1: number, th: number) => {
        g.fillStyle = colors.stripe
        for (const du of [-1, 0, 1]) {
          const x0 = (u0 + du) * TEX
          const y0 = (1 - v0) * TEX
          const x1 = (u1 + du) * TEX
          const y1 = (1 - v1) * TEX
          const mx = (x0 + x1) / 2
          const my = (y0 + y1) / 2
          const len = Math.hypot(x1 - x0, y1 - y0)
          const nx = (-(y1 - y0) / len) * th * TEX
          const ny = ((x1 - x0) / len) * th * TEX
          g.beginPath()
          g.moveTo(x0, y0)
          g.quadraticCurveTo(mx + nx, my + ny, x1, y1)
          g.quadraticCurveTo(mx - nx * 0.9, my - ny * 0.9, x0, y0)
          g.fill()
        }
      }
      const marks: readonly [number, number, number][] = [
        [0.2, 0.17, 0.05],
        [0.285, 0.1, 0.03],
        [0.37, 0.19, 0.06],
        [0.455, 0.12, 0.035],
        [0.54, 0.16, 0.05],
        [0.62, 0.09, 0.03],
      ]
      for (const [v, len, droop] of marks) {
        leaf(b, 0.86, v + 0.02, 0.86 + len + 0.12, v - droop, 0.02)
        leaf(b, 0.64, v + 0.02, 0.64 - len - 0.12, v - droop, 0.02)
      }
      leaf(b, 0.75, 0.12, 0.75, 0.7, 0.02)
      leaf(h, 0.75, 0.35, 0.75, 0.85, 0.022)
      leaf(h, 0.68, 0.45, 0.62, 0.72, 0.016)
      leaf(h, 0.82, 0.45, 0.88, 0.72, 0.016)
    }
    if (pat.includes('calico')) {
      paintBlob(b, 0.04, 0.42, 0.15, 0.2, colors.patchA)
      paintBlob(b, 0.56, 0.22, 0.13, 0.13, colors.patchB)
      paintBlob(b, 0.78, 0.5, 0.16, 0.22, colors.patchB)
      paintBlob(b, 0.5, 0.56, 0.1, 0.12, colors.patchA)
      paintBlob(h, 0.11, 0.7, 0.13, 0.24, colors.patchA, 0.3)
      paintBlob(h, 0.42, 0.72, 0.11, 0.22, colors.patchB, -0.3)
      paintBlob(h, 0.75, 0.5, 0.2, 0.3, colors.patchB)
    }
    bodyTex.t.needsUpdate = true
    headTex.t.needsUpdate = true
    M.tail.color.set(colors.tail)
  }

  // ---------- coat & outline ----------
  const lumColor = new THREE.Color()
  function colorLuminance(hex: string) {
    lumColor.set(hex)
    return 0.2126 * lumColor.r + 0.7152 * lumColor.g + 0.0722 * lumColor.b
  }

  function applyOutlineFilter() {
    if (!display.showOutline) {
      renderer.domElement.style.filter = 'none'
      return
    }
    const pale = colorLuminance(resolvedColors.body) > 0.72
    const o = pale ? '#b5b1a2' : '#f1eee2'
    const w = pale ? 0.7 : 1
    renderer.domElement.style.filter = [
      [w, 0],
      [-w, 0],
      [0, w],
      [0, -w],
    ]
      .map(([x, y]) => `drop-shadow(${x}px ${y}px 0 ${o})`)
      .join(' ')
  }

  function applyDeskTheme(themeId?: TypingCatDeskThemeId) {
    const theme = TYPING_CAT_DESK_THEMES.find((item) => item.id === themeId) ?? TYPING_CAT_DESK_THEMES[0]
    currentDeskTheme = theme
    boardBaseMat.color.set(theme.base)
    KEYCAP.plain.set(theme.plain)
    KEYCAP.mod.set(theme.mod)
    KEYCAP.accent.set(theme.accent)
    capColor.set(theme.mouse)
    hitColor.set(theme.hit ?? resolvedColors.eye)
  }

  function applyCoat(coatId?: TypingCatCoatId, nextColors?: Partial<TypingCatCustomColors>) {
    const preset = TYPING_CAT_COATS.find((c) => c.id === coatId) ?? TYPING_CAT_COATS[0]
    currentCoat = preset
    if (nextColors !== undefined) {
      customColors = { ...nextColors }
    }
    const colors = resolveTypingCatColors(preset.id, customColors)
    resolvedColors = colors
    M.fur.color.set(colors.limbs)
    M.patch.color.set(colors.paws)
    M.line.color.set(colors.line)
    M.eyeL.color.set(colors.eye)
    M.eyeR.color.set(colors.eyeRight)
    M.pupil.color.set(colors.pupil)
    M.blush.color.set(colors.blush)
    M.whisker.color.set(colors.whisker)
    M.stripe.color.set(colors.stripe)
    M.inner.color.set(colors.inner)
    M.body.color.set('#ffffff')
    M.ear.color.set(colors.ear)
    M.lid.color.set(colors.head)
    paintCoat(preset, colors)
    whiskers.forEach((w) => w.pivot.scale.setScalar(0.78))
    applyOutlineFilter()
    M.shut.color.set(colorLuminance(colors.head) < 0.05 ? colors.eye : colors.line)
    M.whiskerOut.color.set(customColors.whisker ? colors.whisker : preset.whiskerOut || colors.line)
    hitColor.set(currentDeskTheme.hit ?? colors.eye)
    accessoriesRig.setAccentColor(colors.eye)
  }

  const coat = {
    get id() {
      return currentCoat.id
    },
  }

  return { applyDeskTheme, applyCoat, applyOutlineFilter, coat }
}
