import { ensureContrastColor, mixHex, rgbaFromHex } from './colorExtract'
import {
  getLetterAspectSpec,
  getLetterSkin,
  LETTER_IDENTITY_OPTIONS,
  type AvatarFrameId,
  type ExclusiveLetterConfig,
  type LetterSkinMeta,
  type WaxSealId,
} from './types'

export interface LetterRenderAssets {
  recipientAvatar: HTMLImageElement | null
  streamerPortrait: HTMLImageElement | null
  hasAudio: boolean
  audioLevels?: number[]
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

function easeOutCubic(t: number): number {
  const p = 1 - clamp01(t)
  return 1 - p * p * p
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

function easeOutBack(t: number): number {
  const x = clamp01(t)
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}

function segment(t: number, start: number, end: number): number {
  if (end <= start) return t >= end ? 1 : 0
  return clamp01((t - start) / (end - start))
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  focusY = 0.25,
) {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  if (!iw || !ih) return
  const scale = Math.max(w / iw, h / ih)
  const sw = w / scale
  const sh = h / scale
  const sx = (iw - sw) / 2
  const sy = (ih - sh) * focusY
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
}

function wrapMixedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 12,
): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n')
  const lines: string[] = []

  for (const para of paragraphs) {
    if (!para.trim()) {
      if (lines.length > 0 && lines.length < maxLines) lines.push('')
      continue
    }
    let current = ''
    for (const ch of para) {
      const next = current + ch
      if (ctx.measureText(next).width > maxWidth && current) {
        lines.push(current)
        current = ch
        if (lines.length >= maxLines) return lines
      } else {
        current = next
      }
    }
    if (current) {
      lines.push(current)
      if (lines.length >= maxLines) return lines
    }
  }
  return lines
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

interface ResolvedPalette {
  skin: LetterSkinMeta
  accent: string
  accentText: string
  accentSoft: string
  sealColor: string
}

function resolvePalette(config: ExclusiveLetterConfig): ResolvedPalette {
  const skin = getLetterSkin(config.skinId)
  const rawAccent = config.useCustomAccent ? config.customAccent : skin.accent
  const accent = ensureContrastColor(
    rawAccent,
    skin.paper,
    3.0,
    skin.isDark ? 'lighter' : 'darker',
  )
  const accentText = ensureContrastColor(
    rawAccent,
    skin.paper,
    4.5,
    skin.isDark ? 'lighter' : 'darker',
  )
  return {
    skin,
    accent,
    accentText,
    accentSoft: rgbaFromHex(accent, skin.isDark ? 0.2 : 0.12),
    sealColor: config.sealColor || '#a6323c',
  }
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pal: ResolvedPalette,
  t: number,
  duration: number,
) {
  const { skin, accent } = pal
  const grad = ctx.createLinearGradient(0, 0, w * 0.4, h)
  grad.addColorStop(0, skin.bgStart)
  grad.addColorStop(1, skin.bgEnd)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  // Soft radial atmospheric glow
  const glow = ctx.createRadialGradient(
    w * 0.5,
    h * 0.46,
    Math.min(w, h) * 0.08,
    w * 0.5,
    h * 0.46,
    Math.max(w, h) * 0.72,
  )
  glow.addColorStop(0, rgbaFromHex(accent, skin.isDark ? 0.22 : 0.16))
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)

  // Subtle decorative corner vignette lines
  const inset = Math.round(Math.min(w, h) * 0.036)
  ctx.strokeStyle = rgbaFromHex(accent, skin.isDark ? 0.28 : 0.22)
  ctx.lineWidth = 2
  drawRoundedRect(ctx, inset, inset, w - inset * 2, h - inset * 2, 22)
  ctx.stroke()

  // Floating starlight / petal bokeh particles
  const rand = seededRand(202612)
  const count = skin.id === 'sakura-blossom' ? 32 : 42
  const driftPhase = (t / Math.max(1, duration)) * Math.PI * 2
  for (let i = 0; i < count; i++) {
    const bx = rand() * w
    const by = rand() * h
    const size = 2.2 + rand() * 5.2
    const speed = 0.6 + rand() * 1.4
    const alphaBase = 0.16 + rand() * 0.46
    const twinkle = 0.55 + 0.45 * Math.sin(driftPhase * speed + i * 1.7)
    const x = (bx + Math.sin(driftPhase * 0.5 * speed + i) * 26 + w) % w
    const y = (by - t * (10 + speed * 14) + h * 4) % h

    ctx.save()
    ctx.globalAlpha = alphaBase * twinkle
    ctx.fillStyle = skin.particleColor
    if (skin.id === 'sakura-blossom' && i % 2 === 0) {
      ctx.translate(x, y)
      ctx.rotate(t * 0.4 + i)
      ctx.beginPath()
      ctx.ellipse(0, 0, size * 1.6, size * 0.85, 0, 0, Math.PI * 2)
      ctx.fill()
    } else if (skin.isDark && i % 5 === 0) {
      ctx.translate(x, y)
      ctx.beginPath()
      ctx.moveTo(0, -size * 1.9)
      ctx.quadraticCurveTo(0, 0, size * 1.9, 0)
      ctx.quadraticCurveTo(0, 0, 0, size * 1.9)
      ctx.quadraticCurveTo(0, 0, -size * 1.9, 0)
      ctx.quadraticCurveTo(0, 0, 0, -size * 1.9)
      ctx.fill()
    } else {
      ctx.beginPath()
      ctx.arc(x, y, size, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
}

function drawWaxEmblem(
  ctx: CanvasRenderingContext2D,
  sealId: WaxSealId,
  r: number,
  color: string,
) {
  ctx.save()
  ctx.fillStyle = color
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(2, r * 0.085)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  switch (sealId) {
    case 'crown': {
      ctx.beginPath()
      ctx.moveTo(-r * 0.46, r * 0.28)
      ctx.lineTo(-r * 0.52, -r * 0.16)
      ctx.lineTo(-r * 0.2, r * 0.04)
      ctx.lineTo(0, -r * 0.36)
      ctx.lineTo(r * 0.2, r * 0.04)
      ctx.lineTo(r * 0.52, -r * 0.16)
      ctx.lineTo(r * 0.46, r * 0.28)
      ctx.closePath()
      ctx.fill()
      ctx.fillRect(-r * 0.44, r * 0.34, r * 0.88, r * 0.1)
      break
    }
    case 'rose': {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        ctx.beginPath()
        ctx.arc(Math.cos(a) * r * 0.22, Math.sin(a) * r * 0.22, r * 0.2, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = mixHex(color, '#ffffff', 0.3)
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'star': {
      ctx.beginPath()
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? r * 0.5 : r * 0.18
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2
        const px = Math.cos(a) * rad
        const py = Math.sin(a) * rad
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'ribbon': {
      ctx.beginPath()
      ctx.ellipse(-r * 0.26, -r * 0.06, r * 0.26, r * 0.16, -0.35, 0, Math.PI * 2)
      ctx.ellipse(r * 0.26, -r * 0.06, r * 0.26, r * 0.16, 0.35, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(-r * 0.08, r * 0.02)
      ctx.lineTo(-r * 0.28, r * 0.44)
      ctx.lineTo(-r * 0.04, r * 0.34)
      ctx.closePath()
      ctx.moveTo(r * 0.08, r * 0.02)
      ctx.lineTo(r * 0.28, r * 0.44)
      ctx.lineTo(r * 0.04, r * 0.34)
      ctx.closePath()
      ctx.fill()
      ctx.beginPath()
      ctx.arc(0, -r * 0.04, r * 0.11, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'anchor': {
      ctx.beginPath()
      ctx.arc(0, -r * 0.3, r * 0.11, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, -r * 0.18)
      ctx.lineTo(0, r * 0.38)
      ctx.moveTo(-r * 0.28, -r * 0.04)
      ctx.lineTo(r * 0.28, -r * 0.04)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(0, r * 0.04, r * 0.38, 0.2, Math.PI - 0.2)
      ctx.stroke()
      break
    }
    case 'moon': {
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.38, 0.35 * Math.PI, 1.65 * Math.PI)
      ctx.arc(r * 0.16, -r * 0.04, r * 0.3, 1.48 * Math.PI, 0.52 * Math.PI, true)
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'note': {
      ctx.beginPath()
      ctx.ellipse(-r * 0.18, r * 0.26, r * 0.16, r * 0.12, -0.3, 0, Math.PI * 2)
      ctx.ellipse(r * 0.2, r * 0.18, r * 0.16, r * 0.12, -0.3, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(-r * 0.04, r * 0.22)
      ctx.lineTo(-r * 0.04, -r * 0.34)
      ctx.lineTo(r * 0.34, -r * 0.42)
      ctx.lineTo(r * 0.34, r * 0.14)
      ctx.stroke()
      break
    }
    case 'wing-heart': {
      ctx.beginPath()
      ctx.moveTo(0, r * 0.32)
      ctx.bezierCurveTo(-r * 0.36, r * 0.06, -r * 0.32, -r * 0.28, 0, -r * 0.08)
      ctx.bezierCurveTo(r * 0.32, -r * 0.28, r * 0.36, r * 0.06, 0, r * 0.32)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(-r * 0.22, 0)
      ctx.quadraticCurveTo(-r * 0.56, -r * 0.24, -r * 0.52, r * 0.14)
      ctx.moveTo(r * 0.22, 0)
      ctx.quadraticCurveTo(r * 0.56, -r * 0.24, r * 0.52, r * 0.14)
      ctx.stroke()
      break
    }
  }
  ctx.restore()
}

function drawWaxSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  sealId: WaxSealId,
  sealColor: string,
  crackProgress: number,
  alpha: number,
) {
  if (alpha <= 0.01) return
  const baseDark = mixHex(sealColor, '#1a0b0e', 0.42)
  const baseLight = mixHex(sealColor, '#ffffff', 0.22)
  const emblemColor = mixHex(sealColor, '#fff6e8', 0.65)

  const splitOffset = easeOutCubic(crackProgress) * radius * 0.55
  const rot = easeOutCubic(crackProgress) * 0.18

  const drawHalf = (side: -1 | 1) => {
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(cx + side * splitOffset, cy - crackProgress * radius * 0.12)
    ctx.rotate(side * rot)

    if (crackProgress > 0.02) {
      ctx.beginPath()
      if (side === -1) {
        ctx.rect(-radius * 1.4, -radius * 1.4, radius * 1.4, radius * 2.8)
      } else {
        ctx.rect(0, -radius * 1.4, radius * 1.4, radius * 2.8)
      }
      ctx.clip()
    }

    // Irregular melted outer rim
    ctx.shadowColor = 'rgba(0,0,0,0.34)'
    ctx.shadowBlur = 18
    ctx.shadowOffsetY = 8
    ctx.beginPath()
    const lobes = 18
    for (let i = 0; i <= lobes; i++) {
      const a = (i / lobes) * Math.PI * 2
      const wobble = 1 + 0.065 * Math.sin(a * 5 + 0.4) + 0.035 * Math.cos(a * 7)
      const px = Math.cos(a) * radius * wobble
      const py = Math.sin(a) * radius * wobble
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    const waxGrad = ctx.createRadialGradient(-radius * 0.28, -radius * 0.3, radius * 0.1, 0, 0, radius * 1.1)
    waxGrad.addColorStop(0, baseLight)
    waxGrad.addColorStop(0.58, sealColor)
    waxGrad.addColorStop(1, baseDark)
    ctx.fillStyle = waxGrad
    ctx.fill()

    // Inner debossed rim
    ctx.shadowColor = 'transparent'
    ctx.beginPath()
    ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2)
    ctx.strokeStyle = rgbaFromHex(baseDark, 0.55)
    ctx.lineWidth = Math.max(2, radius * 0.07)
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(0, 0, radius * 0.67, 0, Math.PI * 2)
    ctx.strokeStyle = rgbaFromHex(baseLight, 0.4)
    ctx.lineWidth = Math.max(1.5, radius * 0.03)
    ctx.stroke()

    drawWaxEmblem(ctx, sealId, radius * 0.56, emblemColor)
    ctx.restore()
  }

  drawHalf(-1)
  drawHalf(1)

  // Crack burst particles
  if (crackProgress > 0.05 && crackProgress < 0.98) {
    const rand = seededRand(9981)
    ctx.save()
    ctx.globalAlpha = (1 - crackProgress) * alpha
    for (let i = 0; i < 16; i++) {
      const angle = rand() * Math.PI * 2
      const dist = radius * (0.5 + crackProgress * (1.2 + rand() * 1.4))
      const px = cx + Math.cos(angle) * dist
      const py = cy + Math.sin(angle) * dist
      const sz = 2.5 + rand() * 5.5
      ctx.fillStyle = i % 2 === 0 ? '#f6d88b' : baseLight
      ctx.beginPath()
      ctx.arc(px, py, sz * (1 - crackProgress * 0.5), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
}

function drawEnvelope(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  envW: number,
  envH: number,
  pal: ResolvedPalette,
  config: ExclusiveLetterConfig,
  t: number,
) {
  const arrive = easeOutBack(segment(t, 0, 0.85))
  const sealFade = 1 - easeInOutCubic(segment(t, 1.85, 2.5))
  const crack = segment(t, 1.25, 2.35)
  const flapOpen = easeInOutCubic(segment(t, 1.95, 2.95))
  const sinkAway = easeInOutCubic(segment(t, 2.9, 4.3))
  const envAlpha = 1 - easeInOutCubic(segment(t, 3.6, 4.45))

  if (envAlpha <= 0.01) return

  const scale = 0.72 + 0.28 * arrive - sinkAway * 0.06
  const yOffset = (1 - arrive) * 90 + sinkAway * envH * 0.52

  ctx.save()
  ctx.globalAlpha = envAlpha
  ctx.translate(cx, cy + yOffset)
  ctx.scale(scale, scale)

  const x0 = -envW / 2
  const y0 = -envH / 2

  // Drop shadow
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.28)'
  ctx.shadowBlur = 44
  ctx.shadowOffsetY = 22
  drawRoundedRect(ctx, x0, y0, envW, envH, 18)
  ctx.fillStyle = pal.skin.envelopeInner
  ctx.fill()
  ctx.restore()

  // Inner subtle paper peeking out as flap opens
  if (flapOpen > 0.1) {
    const peekLift = easeOutCubic(segment(t, 2.3, 3.9)) * envH * 0.42
    ctx.save()
    drawRoundedRect(ctx, x0 + envW * 0.05, y0 + 18 - peekLift, envW * 0.9, envH * 0.88, 12)
    ctx.fillStyle = pal.skin.paper
    ctx.fill()
    ctx.strokeStyle = pal.skin.paperEdge
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.restore()
  }

  // Front envelope flaps (left, right, bottom triangles)
  ctx.save()
  drawRoundedRect(ctx, x0, y0, envW, envH, 18)
  ctx.clip()

  ctx.fillStyle = pal.skin.envelopeOuter
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.lineTo(0, envH * 0.08)
  ctx.lineTo(x0, y0 + envH)
  ctx.closePath()
  ctx.fill()

  ctx.beginPath()
  ctx.moveTo(x0 + envW, y0)
  ctx.lineTo(0, envH * 0.08)
  ctx.lineTo(x0 + envW, y0 + envH)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = mixHex(pal.skin.envelopeOuter, pal.skin.envelopeInner, 0.22)
  ctx.beginPath()
  ctx.moveTo(x0, y0 + envH)
  ctx.lineTo(0, -envH * 0.02)
  ctx.lineTo(x0 + envW, y0 + envH)
  ctx.closePath()
  ctx.fill()

  ctx.strokeStyle = rgbaFromHex(pal.accent, 0.35)
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x0, y0 + envH)
  ctx.lineTo(0, -envH * 0.02)
  ctx.lineTo(x0 + envW, y0 + envH)
  ctx.stroke()
  ctx.restore()

  // Top flap rotating upward in 2.5D
  const flapScaleY = Math.cos(flapOpen * Math.PI)
  ctx.save()
  ctx.translate(0, y0)
  ctx.scale(1, flapScaleY)
  ctx.beginPath()
  ctx.moveTo(x0 + 6, 0)
  ctx.lineTo(0, envH * 0.56)
  ctx.lineTo(x0 + envW - 6, 0)
  ctx.closePath()
  ctx.fillStyle = flapScaleY >= 0 ? pal.skin.envelopeFlap : pal.skin.envelopeInner
  ctx.fill()
  ctx.strokeStyle = rgbaFromHex(pal.accent, 0.42)
  ctx.lineWidth = 2.5
  ctx.stroke()

  // Subtle foil shimmer before seal breaks
  if (t > 0.4 && t < 1.8 && flapScaleY > 0.5) {
    const sh = (t - 0.4) / 1.4
    const shGrad = ctx.createLinearGradient(x0 + sh * envW * 1.4 - envW * 0.3, 0, x0 + sh * envW * 1.4, envH * 0.45)
    shGrad.addColorStop(0, 'rgba(255,255,255,0)')
    shGrad.addColorStop(0.5, 'rgba(255,255,255,0.28)')
    shGrad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = shGrad
    ctx.fill()
  }
  ctx.restore()

  // Wax seal on center flap tip
  const sealRadius = Math.round(envH * 0.145)
  const pulse = t < 1.25 ? 1 + Math.sin(t * 5) * 0.035 : 1
  drawWaxSeal(
    ctx,
    0,
    envH * 0.06,
    sealRadius * pulse,
    config.sealId,
    pal.sealColor,
    crack,
    sealFade * envAlpha,
  )

  ctx.restore()
}

function drawFramedAvatar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  frameId: AvatarFrameId,
  img: HTMLImageElement | null,
  fallbackName: string,
  pal: ResolvedPalette,
) {
  const half = size / 2
  ctx.save()
  ctx.translate(cx, cy)

  const renderInner = () => {
    if (img) {
      drawCoverImage(ctx, img, -half, -half, size, size, 0.28)
    } else {
      ctx.fillStyle = pal.accentSoft
      ctx.fillRect(-half, -half, size, size)
      ctx.fillStyle = pal.accentText
      ctx.font = `700 ${Math.round(size * 0.38)}px "Noto Serif SC", Georgia, serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText((fallbackName || '你').slice(0, 1), 0, 2)
    }
  }

  switch (frameId) {
    case 'polaroid': {
      ctx.rotate(-0.04)
      ctx.shadowColor = 'rgba(0,0,0,0.2)'
      ctx.shadowBlur = 20
      ctx.shadowOffsetY = 8
      ctx.fillStyle = '#fffdf8'
      ctx.fillRect(-half - 14, -half - 14, size + 28, size + 48)
      ctx.shadowColor = 'transparent'
      ctx.save()
      ctx.beginPath()
      ctx.rect(-half, -half, size, size)
      ctx.clip()
      renderInner()
      ctx.restore()
      ctx.strokeStyle = 'rgba(0,0,0,0.08)'
      ctx.lineWidth = 2
      ctx.strokeRect(-half, -half, size, size)
      break
    }
    case 'stamp': {
      const outer = size + 26
      const oHalf = outer / 2
      ctx.shadowColor = 'rgba(0,0,0,0.18)'
      ctx.shadowBlur = 16
      ctx.shadowOffsetY = 6
      ctx.fillStyle = '#fffdf8'
      ctx.beginPath()
      const step = 18
      ctx.moveTo(-oHalf, -oHalf)
      for (let x = -oHalf; x < oHalf; x += step) {
        ctx.arc(x + step / 2, -oHalf, 5, Math.PI, 0, true)
      }
      for (let y = -oHalf; y < oHalf; y += step) {
        ctx.arc(oHalf, y + step / 2, 5, -Math.PI / 2, Math.PI / 2, true)
      }
      for (let x = oHalf; x > -oHalf; x -= step) {
        ctx.arc(x - step / 2, oHalf, 5, 0, Math.PI, true)
      }
      for (let y = oHalf; y > -oHalf; y -= step) {
        ctx.arc(-oHalf, y - step / 2, 5, Math.PI / 2, -Math.PI / 2, true)
      }
      ctx.closePath()
      ctx.fill()
      ctx.shadowColor = 'transparent'
      ctx.save()
      ctx.beginPath()
      ctx.rect(-half, -half, size, size)
      ctx.clip()
      renderInner()
      ctx.restore()
      ctx.strokeStyle = rgbaFromHex(pal.accent, 0.5)
      ctx.lineWidth = 2
      ctx.strokeRect(-half, -half, size, size)
      break
    }
    case 'diamond': {
      ctx.save()
      ctx.rotate(Math.PI / 4)
      ctx.shadowColor = 'rgba(0,0,0,0.22)'
      ctx.shadowBlur = 20
      ctx.shadowOffsetY = 8
      drawRoundedRect(ctx, -half * 0.88 - 8, -half * 0.88 - 8, size * 0.88 + 16, size * 0.88 + 16, 16)
      ctx.fillStyle = pal.accent
      ctx.fill()
      ctx.shadowColor = 'transparent'
      drawRoundedRect(ctx, -half * 0.88, -half * 0.88, size * 0.88, size * 0.88, 10)
      ctx.clip()
      ctx.rotate(-Math.PI / 4)
      renderInner()
      ctx.restore()
      break
    }
    case 'wreath': {
      // Botanical wreath leaves around circle
      const leaves = 18
      for (let i = 0; i < leaves; i++) {
        const a = (i / leaves) * Math.PI * 2
        if (Math.abs(Math.sin(a + Math.PI / 2)) < 0.08 && a > Math.PI * 0.25 && a < Math.PI * 0.75) continue
        ctx.save()
        ctx.rotate(a)
        ctx.translate(0, -(half + 15))
        ctx.fillStyle = i % 3 === 0 ? pal.skin.accentSecondary : pal.accent
        ctx.beginPath()
        ctx.ellipse(-6, 0, 9, 4.5, -0.5, 0, Math.PI * 2)
        ctx.ellipse(6, 0, 9, 4.5, 0.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
      ctx.save()
      ctx.beginPath()
      ctx.arc(0, 0, half + 5, 0, Math.PI * 2)
      ctx.fillStyle = pal.skin.paper
      ctx.fill()
      ctx.lineWidth = 3
      ctx.strokeStyle = pal.accent
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(0, 0, half, 0, Math.PI * 2)
      ctx.clip()
      renderInner()
      ctx.restore()
      break
    }
    case 'gold-circle':
    default: {
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.22)'
      ctx.shadowBlur = 22
      ctx.shadowOffsetY = 8
      ctx.beginPath()
      ctx.arc(0, 0, half + 9, 0, Math.PI * 2)
      ctx.strokeStyle = pal.accent
      ctx.lineWidth = 4
      ctx.stroke()
      ctx.shadowColor = 'transparent'
      ctx.beginPath()
      ctx.arc(0, 0, half + 2, 0, Math.PI * 2)
      ctx.fillStyle = pal.skin.paper
      ctx.fill()
      ctx.beginPath()
      ctx.arc(0, 0, half, 0, Math.PI * 2)
      ctx.clip()
      renderInner()
      ctx.restore()
      break
    }
  }

  ctx.restore()
}

export function renderLetterFrame(
  ctx: CanvasRenderingContext2D,
  config: ExclusiveLetterConfig,
  assets: LetterRenderAssets,
  t: number,
  duration: number,
) {
  const spec = getLetterAspectSpec(config.aspectRatio)
  const w = spec.width
  const h = spec.height
  const isWide = config.aspectRatio === '16:9'
  const pal = resolvePalette(config)

  ctx.save()
  ctx.clearRect(0, 0, w, h)
  drawBackground(ctx, w, h, pal, t, duration)

  // Act 1 + Act 2 transition: envelope
  const envW = isWide ? Math.round(w * 0.42) : Math.round(w * 0.72)
  const envH = Math.round(envW * 0.62)
  drawEnvelope(ctx, w / 2, h / 2, envW, envH, pal, config, t)

  // Act 2 + Act 3: Letter card unfolding
  const cardProgress = easeOutCubic(segment(t, 2.55, 4.45))
  if (cardProgress > 0.01) {
    const cardW = isWide ? Math.round(w * 0.84) : Math.round(w * 0.84)
    const cardH = isWide ? Math.round(h * 0.78) : config.aspectRatio === '3:4' ? Math.round(h * 0.8) : Math.round(h * 0.78)
    const cx = w / 2
    const cy = h / 2 + (1 - cardProgress) * 140
    const scale = 0.82 + 0.18 * cardProgress

    ctx.save()
    ctx.globalAlpha = cardProgress
    ctx.translate(cx, cy)
    ctx.scale(scale, scale)

    const x0 = -cardW / 2
    const y0 = -cardH / 2

    // Paper sheet shadow & surface
    ctx.save()
    ctx.shadowColor = pal.skin.isDark ? 'rgba(0,0,0,0.48)' : 'rgba(42,28,20,0.18)'
    ctx.shadowBlur = 46
    ctx.shadowOffsetY = 20
    drawRoundedRect(ctx, x0, y0, cardW, cardH, 24)
    ctx.fillStyle = pal.skin.paper
    ctx.fill()
    ctx.restore()

    // Outer & inner foil borders
    ctx.strokeStyle = pal.skin.paperEdge
    ctx.lineWidth = 3
    drawRoundedRect(ctx, x0, y0, cardW, cardH, 24)
    ctx.stroke()

    ctx.strokeStyle = rgbaFromHex(pal.accent, 0.35)
    ctx.lineWidth = 1.5
    drawRoundedRect(ctx, x0 + 18, y0 + 18, cardW - 36, cardH - 36, 16)
    ctx.stroke()

    // Top serial & kicker
    const headerAlpha = easeOutCubic(segment(t, 4.15, 4.85))
    const serialStr = `NO. ${String(Math.max(1, config.serialNumber)).padStart(3, '0')}`
    const identityOpt = LETTER_IDENTITY_OPTIONS.find((o) => o.value === config.identity)

    ctx.save()
    ctx.globalAlpha = headerAlpha * cardProgress
    ctx.font = '600 22px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillStyle = pal.skin.mutedInk
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText(serialStr, x0 + 48, y0 + 44)

    ctx.textAlign = 'right'
    ctx.font = '600 20px "Noto Sans SC", "Microsoft YaHei", sans-serif'
    ctx.fillStyle = pal.accentText
    ctx.fillText(config.title || 'EXCLUSIVE LETTER', x0 + cardW - 48, y0 + 44)
    ctx.restore()

    // Split geometry for wide 16:9 vs portrait 9:16 & 3:4
    const contentAlpha = easeOutCubic(segment(t, 3.6, 4.65))
    const avatarSize = isWide ? 220 : config.aspectRatio === '3:4' ? 190 : 210

    if (isWide) {
      // Wide layout: Left portrait/avatar showcase + Right letter body
      const leftCx = x0 + Math.round(cardW * 0.28)
      const leftCy = -10

      if (assets.streamerPortrait) {
        ctx.save()
        ctx.globalAlpha = contentAlpha * cardProgress
        const portW = Math.round(cardW * 0.34)
        const portH = Math.round(cardH * 0.72)
        const px = x0 + 54
        const py = -portH / 2 + 12
        drawRoundedRect(ctx, px, py, portW, portH, 18)
        ctx.save()
        ctx.clip()
        drawCoverImage(ctx, assets.streamerPortrait, px, py, portW, portH, 0.2)
        const fadeBottom = ctx.createLinearGradient(0, py + portH * 0.6, 0, py + portH)
        fadeBottom.addColorStop(0, 'rgba(0,0,0,0)')
        fadeBottom.addColorStop(1, rgbaFromHex(pal.skin.paper, 0.85))
        ctx.fillStyle = fadeBottom
        ctx.fillRect(px, py, portW, portH)
        ctx.restore()
        ctx.strokeStyle = rgbaFromHex(pal.accent, 0.4)
        ctx.lineWidth = 2
        drawRoundedRect(ctx, px, py, portW, portH, 18)
        ctx.stroke()

        // Recipient avatar nested at corner
        drawFramedAvatar(
          ctx,
          px + portW - 48,
          py + portH - 58,
          144,
          config.frameId,
          assets.recipientAvatar,
          config.recipientName,
          pal,
        )
        ctx.restore()
      } else {
        ctx.save()
        ctx.globalAlpha = contentAlpha * cardProgress
        drawFramedAvatar(
          ctx,
          leftCx,
          leftCy - 40,
          avatarSize,
          config.frameId,
          assets.recipientAvatar,
          config.recipientName,
          pal,
        )
        ctx.font = '600 22px "Noto Serif SC", Georgia, serif'
        ctx.fillStyle = pal.skin.mutedInk
        ctx.textAlign = 'center'
        ctx.fillText('致 · 珍贵的你', leftCx, leftCy + avatarSize / 2 + 48)
        ctx.restore()
      }

      // Right text column
      const textX = x0 + Math.round(cardW * 0.46)
      const textW = x0 + cardW - 68 - textX
      const textTop = y0 + 132
      drawLetterTypography(ctx, config, identityOpt, pal, textX, textTop, textW, y0 + cardH - 80, t, duration, assets, 'left')
    } else {
      // Portrait 9:16 & 3:4 layout
      const topZoneY = y0 + (config.aspectRatio === '3:4' ? 110 : 126)

      if (assets.streamerPortrait) {
        // Duo visual composition: portrait backdrop card + recipient avatar overlapping
        const portW = cardW - 112
        const portH = config.aspectRatio === '3:4' ? 300 : 410
        const px = -portW / 2
        ctx.save()
        ctx.globalAlpha = contentAlpha * cardProgress
        drawRoundedRect(ctx, px, topZoneY, portW, portH, 18)
        ctx.save()
        ctx.clip()
        drawCoverImage(ctx, assets.streamerPortrait, px, topZoneY, portW, portH, 0.22)
        const fade = ctx.createLinearGradient(0, topZoneY + portH * 0.52, 0, topZoneY + portH)
        fade.addColorStop(0, 'rgba(0,0,0,0)')
        fade.addColorStop(1, rgbaFromHex(pal.skin.paper, 0.78))
        ctx.fillStyle = fade
        ctx.fillRect(px, topZoneY, portW, portH)
        ctx.restore()
        ctx.strokeStyle = rgbaFromHex(pal.accent, 0.35)
        ctx.lineWidth = 2
        drawRoundedRect(ctx, px, topZoneY, portW, portH, 18)
        ctx.stroke()

        drawFramedAvatar(
          ctx,
          0,
          topZoneY + portH - 22,
          avatarSize * 0.86,
          config.frameId,
          assets.recipientAvatar,
          config.recipientName,
          pal,
        )
        ctx.restore()

        const textTop = topZoneY + portH + avatarSize * 0.48 + 34
        drawLetterTypography(ctx, config, identityOpt, pal, 0, textTop, cardW - 128, y0 + cardH - 80, t, duration, assets, 'center')
      } else {
        const avatarY = topZoneY + avatarSize / 2 + 24
        ctx.save()
        ctx.globalAlpha = contentAlpha * cardProgress
        drawFramedAvatar(
          ctx,
          0,
          avatarY,
          avatarSize,
          config.frameId,
          assets.recipientAvatar,
          config.recipientName,
          pal,
        )
        ctx.restore()

        const textTop = avatarY + avatarSize / 2 + 54
        drawLetterTypography(ctx, config, identityOpt, pal, 0, textTop, cardW - 128, y0 + cardH - 80, t, duration, assets, 'center')
      }
    }

    // Small decorative wax seal corner mark at bottom-left/right
    const markAlpha = easeOutCubic(segment(t, 4.9, 5.7))
    drawWaxSeal(
      ctx,
      x0 + cardW - 96,
      y0 + cardH - 96,
      44,
      config.sealId,
      pal.sealColor,
      0,
      markAlpha * cardProgress * 0.92,
    )

    ctx.restore()
  }

  ctx.restore()
}

function drawLetterTypography(
  ctx: CanvasRenderingContext2D,
  config: ExclusiveLetterConfig,
  identityOpt: (typeof LETTER_IDENTITY_OPTIONS)[number] | undefined,
  pal: ResolvedPalette,
  anchorX: number,
  startY: number,
  maxWidth: number,
  bottomY: number,
  t: number,
  duration: number,
  assets: LetterRenderAssets,
  align: 'left' | 'center',
) {
  let cursorY = startY
  ctx.textAlign = align
  ctx.textBaseline = 'top'

  // Identity badge
  const badgeAlpha = easeOutCubic(segment(t, 4.4, 5.0))
  if (identityOpt && identityOpt.value !== 'none' && identityOpt.tagText) {
    ctx.save()
    ctx.globalAlpha = badgeAlpha
    ctx.font = '700 20px "Noto Sans SC", "Microsoft YaHei", sans-serif'
    const labelW = ctx.measureText(identityOpt.tagText).width
    const pillW = labelW + 40
    const pillH = 38
    const pillX = align === 'center' ? anchorX - pillW / 2 : anchorX
    const pillColor = ensureContrastColor(
      identityOpt.color,
      pal.skin.paper,
      3.5,
      pal.skin.isDark ? 'lighter' : 'darker',
    )
    drawRoundedRect(ctx, pillX, cursorY, pillW, pillH, 999)
    ctx.fillStyle = rgbaFromHex(pillColor, pal.skin.isDark ? 0.22 : 0.12)
    ctx.fill()
    ctx.strokeStyle = rgbaFromHex(pillColor, 0.55)
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.fillStyle = pillColor
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(identityOpt.tagText, pillX + pillW / 2, cursorY + pillH / 2 + 1)
    ctx.restore()
    cursorY += 58
  }

  // Recipient name
  const nameAlpha = easeOutCubic(segment(t, 4.55, 5.2))
  ctx.save()
  ctx.globalAlpha = nameAlpha
  ctx.fillStyle = pal.skin.ink
  ctx.font = '700 50px "Noto Serif SC", "Source Han Serif SC", Georgia, serif'
  ctx.textAlign = align
  ctx.textBaseline = 'top'
  const dearText = `Dear ${config.recipientName.trim() || '珍贵的你'}`
  ctx.fillText(dearText, anchorX, cursorY, maxWidth)
  ctx.restore()
  cursorY += 72

  // Ornament rule
  const ruleProg = easeOutCubic(segment(t, 4.8, 5.45))
  ctx.save()
  ctx.globalAlpha = ruleProg
  ctx.strokeStyle = pal.accent
  ctx.lineWidth = 2.5
  const ruleW = Math.min(260, maxWidth * 0.6) * ruleProg
  const ruleX0 = align === 'center' ? anchorX - ruleW / 2 : anchorX
  ctx.beginPath()
  ctx.moveTo(ruleX0, cursorY)
  ctx.lineTo(ruleX0 + ruleW, cursorY)
  ctx.stroke()
  ctx.restore()
  cursorY += 32

  // Message lines revealed sequentially in Act 3
  const msgFontSize = maxWidth > 720 ? 31 : 29
  const lineHeight = Math.round(msgFontSize * 1.72)
  ctx.font = `500 ${msgFontSize}px "Noto Serif SC", "Source Han Serif SC", Georgia, serif`
  const availableH = Math.max(120, bottomY - cursorY - 125)
  const maxLines = Math.max(3, Math.floor(availableH / lineHeight))
  const lines = wrapMixedText(
    ctx,
    config.message.trim() || '谢谢你一直以来的温柔陪伴，往后的每一段旅程，都希望能与你继续同行。',
    maxWidth,
    maxLines,
  )

  const revealStart = 5.0
  const revealSpan = Math.max(1.8, Math.min(4.2, duration - 6.0))
  const perLine = revealSpan / Math.max(1, lines.length)

  lines.forEach((line, idx) => {
    const lp = easeOutCubic(segment(t, revealStart + idx * perLine, revealStart + idx * perLine + 0.65))
    if (lp <= 0.01) return
    ctx.save()
    ctx.globalAlpha = lp
    ctx.fillStyle = pal.skin.ink
    ctx.font = `500 ${msgFontSize}px "Noto Serif SC", "Source Han Serif SC", Georgia, serif`
    ctx.textAlign = align
    ctx.textBaseline = 'top'
    ctx.fillText(line, anchorX, cursorY + idx * lineHeight + (1 - lp) * 14, maxWidth)
    ctx.restore()
  })

  // Audio waveform indicator if voice track attached
  if (assets.hasAudio) {
    const waveAlpha = easeOutCubic(segment(t, 4.9, 5.5))
    const bars = 26
    const barW = 5
    const gap = 6
    const totalW = bars * barW + (bars - 1) * gap
    const wx0 = align === 'center' ? anchorX - totalW / 2 : anchorX
    const wy = bottomY - 124
    ctx.save()
    ctx.globalAlpha = waveAlpha * 0.72
    ctx.fillStyle = pal.accent
    for (let i = 0; i < bars; i++) {
      const staticEnv = 0.25 + 0.65 * Math.sin((i / (bars - 1)) * Math.PI)
      const dynamic = t < duration - 0.1
        ? 0.45 + 0.55 * Math.abs(Math.sin(t * 7.5 + i * 0.65))
        : 0.25
      const level = assets.audioLevels?.[i] ?? staticEnv * dynamic
      const bh = Math.max(6, Math.round(level * 30))
      drawRoundedRect(ctx, wx0 + i * (barW + gap), wy - bh / 2, barW, bh, 3)
      ctx.fill()
    }
    ctx.restore()
  }

  // Signature & date
  const signAlpha = easeOutCubic(segment(t, Math.min(duration - 1.2, revealStart + revealSpan * 0.7), Math.min(duration - 0.2, revealStart + revealSpan + 0.4)))
  ctx.save()
  ctx.globalAlpha = signAlpha
  ctx.fillStyle = pal.accentText
  ctx.font = '700 30px "Noto Serif SC", "Source Han Serif SC", Georgia, serif'
  ctx.textAlign = align
  ctx.textBaseline = 'bottom'
  ctx.fillText(`—— ${config.senderName.trim() || 'VTsuru 主播'}`, anchorX, bottomY - 38, maxWidth)

  if (config.dateText.trim()) {
    ctx.fillStyle = pal.skin.mutedInk
    ctx.font = '500 20px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillText(config.dateText.trim(), anchorX, bottomY - 4, maxWidth)
  }
  ctx.restore()
}
