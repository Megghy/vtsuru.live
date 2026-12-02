import type { VfxLayer, VfxLayerConfig, VfxPresetId } from '@vtsuru/scene-core/obs-scene'
import { isSafeHttpUrl } from '@vtsuru/shared'
import { cn } from '@vtsuru/ui/lite'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { useObsStudio } from '../obs-layout'
import {
  detectVfxMediaFormat,
  mountLottiePlayer,
  mountPagPlayer,
  mountRivePlayer,
  mountSvgaPlayer,
  mountWebglKeyedVideo,
} from './vfx-players'

const CANVAS_PRESETS = new Set<VfxPresetId>([
  'film-grain',
  'vhs-glitch',
  'sakura',
  'snow',
  'rain',
  'sparkles',
  'bokeh',
  'speed-lines',
])

function isAllowedMediaUrl(url: string): boolean {
  const trimmed = url.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) return true
  return isSafeHttpUrl(trimmed)
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '')
  if (clean.length === 3) {
    const r = Number.parseInt((clean[0] ?? 'f') + (clean[0] ?? 'f'), 16)
    const g = Number.parseInt((clean[1] ?? 'f') + (clean[1] ?? 'f'), 16)
    const b = Number.parseInt((clean[2] ?? 'f') + (clean[2] ?? 'f'), 16)
    return [
      Number.isFinite(r) ? r : 255,
      Number.isFinite(g) ? g : 255,
      Number.isFinite(b) ? b : 255,
    ]
  }
  if (clean.length >= 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16)
    const g = Number.parseInt(clean.slice(2, 4), 16)
    const b = Number.parseInt(clean.slice(4, 6), 16)
    return [
      Number.isFinite(r) ? r : 255,
      Number.isFinite(g) ? g : 255,
      Number.isFinite(b) ? b : 255,
    ]
  }
  return [255, 255, 255]
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  phase: number
  rot: number
  vRot: number
  alpha: number
  colorIdx: 0 | 1
}

function VfxParticleCanvas({ preset }: { preset: VfxLayerConfig['preset'] }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const { visible, active } = useObsStudio()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = Math.max(1, canvas.clientWidth)
    let height = Math.max(1, canvas.clientHeight)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    const resize = () => {
      width = Math.max(1, canvas.clientWidth)
      height = Math.max(1, canvas.clientHeight)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    const densityFactor = Math.max(0.1, Math.min(4, preset.density || 1))
    const speedFactor = Math.max(0, Math.min(5, preset.speed || 1))
    const sizeFactor = Math.max(0.25, Math.min(4, preset.size || 1))
    const intensity = Math.max(0, Math.min(1, preset.intensity ?? 0.75))
    const rad = ((preset.angle ?? 0) * Math.PI) / 180
    const count = Math.max(12, Math.min(220, Math.round(52 * densityFactor)))

    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 28,
      vy: 24 + Math.random() * 55,
      r: (4 + Math.random() * 10) * sizeFactor,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 2.4,
      alpha: 0.35 + Math.random() * 0.65,
      colorIdx: Math.random() > 0.5 ? 1 : 0,
    }))

    let rafId = 0
    let lastTs = 0
    let elapsed = 0

    const drawFrame = (ts: number) => {
      if (!lastTs) lastTs = ts
      const dt = Math.min(0.05, (ts - lastTs) / 1000)
      lastTs = ts

      if (!visible || !active) {
        rafId = requestAnimationFrame(drawFrame)
        return
      }

      elapsed += dt * speedFactor
      ctx.clearRect(0, 0, width, height)
      ctx.globalAlpha = intensity

      const id = preset.id

      if (id === 'film-grain') {
        const grainCount = Math.min(900, Math.round(320 * densityFactor))
        const cell = Math.max(1, Math.round(2 * sizeFactor))
        for (let i = 0; i < grainCount; i += 1) {
          const x = Math.random() * width
          const y = Math.random() * height
          const bright = Math.random() > 0.5
          ctx.fillStyle = bright ? preset.color1 : preset.color2
          ctx.globalAlpha = intensity * (0.08 + Math.random() * 0.22)
          ctx.fillRect(x, y, cell, cell)
        }
      } else if (id === 'vhs-glitch') {
        const bands = Math.max(3, Math.round(8 * densityFactor))
        for (let i = 0; i < bands; i += 1) {
          if (Math.random() > 0.35) continue
          const y = Math.random() * height
          const h = (2 + Math.random() * 12) * sizeFactor
          const shift = (Math.random() - 0.5) * 28
          ctx.fillStyle = i % 2 === 0 ? preset.color1 : preset.color2
          ctx.globalAlpha = intensity * (0.14 + Math.random() * 0.32)
          ctx.fillRect(shift, y, width, h)
        }
        const scanY = ((elapsed * 140) % (height + 40)) - 20
        ctx.fillStyle = preset.color1
        ctx.globalAlpha = intensity * 0.16
        ctx.fillRect(0, scanY, width, 4 * sizeFactor)
      } else if (id === 'speed-lines') {
        const cx = width * 0.5
        const cy = height * 0.5
        const maxR = Math.hypot(cx, cy)
        const lines = Math.max(18, Math.round(48 * densityFactor))
        ctx.lineCap = 'round'
        for (let i = 0; i < lines; i += 1) {
          const a = (i / lines) * Math.PI * 2 + Math.sin(elapsed * 4 + i) * 0.04
          const inner = maxR * (0.48 + ((i * 37 + Math.floor(elapsed * 24)) % 10) * 0.025)
          const outer = maxR * 1.05
          ctx.strokeStyle = i % 2 === 0 ? preset.color1 : preset.color2
          ctx.lineWidth = (1 + (i % 3)) * sizeFactor
          ctx.globalAlpha = intensity * (0.35 + (i % 4) * 0.15)
          ctx.beginPath()
          ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner)
          ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer)
          ctx.stroke()
        }
      } else {
        for (const p of particles) {
          const color = p.colorIdx === 0 ? preset.color1 : preset.color2

          if (id === 'rain') {
            const spd = (360 + p.vy * 4) * speedFactor
            const dx = Math.sin(rad) * spd * dt
            const dy = Math.cos(rad) * spd * dt
            p.x = (p.x + dx + width) % width
            p.y = (p.y + dy + height) % height
            ctx.strokeStyle = color
            ctx.lineWidth = Math.max(1, 1.4 * sizeFactor)
            ctx.globalAlpha = intensity * p.alpha * 0.75
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x - Math.sin(rad) * 18 * sizeFactor, p.y - Math.cos(rad) * 18 * sizeFactor)
            ctx.stroke()
          } else if (id === 'sakura') {
            p.x += (Math.sin(elapsed + p.phase) * 26 + 18) * speedFactor * dt
            p.y += p.vy * 0.75 * speedFactor * dt
            p.rot += p.vRot * speedFactor * dt
            if (p.y > height + 20) {
              p.y = -20
              p.x = Math.random() * width
            }
            if (p.x > width + 20) p.x = -20
            ctx.save()
            ctx.translate(p.x, p.y)
            ctx.rotate(p.rot)
            ctx.fillStyle = color
            ctx.globalAlpha = intensity * p.alpha * 0.85
            ctx.beginPath()
            ctx.ellipse(0, 0, p.r * 0.65, p.r * 0.36, 0, 0, Math.PI * 2)
            ctx.fill()
            ctx.restore()
          } else if (id === 'snow') {
            p.x += Math.sin(elapsed * 0.9 + p.phase) * 18 * speedFactor * dt
            p.y += p.vy * 0.6 * speedFactor * dt
            if (p.y > height + 12) {
              p.y = -12
              p.x = Math.random() * width
            }
            ctx.fillStyle = color
            ctx.globalAlpha = intensity * p.alpha * 0.88
            ctx.beginPath()
            ctx.arc(p.x, p.y, Math.max(1.5, p.r * 0.34), 0, Math.PI * 2)
            ctx.fill()
          } else if (id === 'sparkles') {
            p.phase += dt * (2.2 + speedFactor * 1.4)
            const twinkle = Math.max(0, Math.sin(p.phase))
            const r = Math.max(2, p.r * 0.55 * twinkle)
            ctx.save()
            ctx.translate(p.x, p.y)
            ctx.fillStyle = color
            ctx.globalAlpha = intensity * twinkle
            ctx.beginPath()
            ctx.moveTo(0, -r)
            ctx.quadraticCurveTo(0, 0, r, 0)
            ctx.quadraticCurveTo(0, 0, 0, r)
            ctx.quadraticCurveTo(0, 0, -r, 0)
            ctx.quadraticCurveTo(0, 0, 0, -r)
            ctx.fill()
            ctx.restore()
          } else {
            // bokeh
            p.x = (p.x + p.vx * 0.35 * speedFactor * dt + width) % width
            p.y = (p.y - p.vy * 0.25 * speedFactor * dt + height) % height
            const radius = Math.max(8, p.r * 2.1)
            const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius)
            grad.addColorStop(0, color)
            grad.addColorStop(1, 'transparent')
            ctx.fillStyle = grad
            ctx.globalAlpha = intensity * p.alpha * 0.38
            ctx.beginPath()
            ctx.arc(p.x, p.y, radius, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }

      rafId = requestAnimationFrame(drawFrame)
    }

    rafId = requestAnimationFrame(drawFrame)
    return () => {
      cancelAnimationFrame(rafId)
      observer.disconnect()
    }
  }, [active, preset, visible])

  return (
    <canvas
      ref={canvasRef}
      className="block size-full"
    />
  )
}

const VERTEX_SHADER_SRC = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

function buildFragmentSource(userCode: string): string {
  const trimmed = userCode.trim()
  const hasMain = /\bvoid\s+main\s*\(/.test(trimmed)
  const header = `precision highp float;
uniform float iTime;
uniform vec2 iResolution;
uniform vec4 iMouse;
uniform float uSpeed;
uniform float uIntensity;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform float uParam1;
uniform float uParam2;
uniform float uParam3;
uniform float uParam4;
`
  if (hasMain) {
    return `${header}\n${trimmed}\n`
  }
  return `${header}
${trimmed}

void main() {
  vec4 outCol = vec4(0.0);
  mainImage(outCol, gl_FragCoord.xy);
  gl_FragColor = outCol;
}
`
}

function WebglShaderCanvas({ shader }: { shader: VfxLayerConfig['shader'] }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const { visible, active } = useObsStudio()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !shader.fragmentCode.trim()) return

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
    })
    if (!gl) return

    const compile = (type: number, source: string): WebGLShader | null => {
      const sh = gl.createShader(type)
      if (!sh) return null
      gl.shaderSource(sh, source)
      gl.compileShader(sh)
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh)
        return null
      }
      return sh
    }

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER_SRC)
    const fs = compile(gl.FRAGMENT_SHADER, buildFragmentSource(shader.fragmentCode))
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs)
      if (fs) gl.deleteShader(fs)
      return
    }

    const program = gl.createProgram()
    if (!program) {
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      return
    }
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    gl.deleteShader(vs)
    gl.deleteShader(fs)

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program)
      return
    }

    const quadBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

    const activateProgram = gl.useProgram.bind(gl)
    activateProgram(program)
    const posLoc = gl.getAttribLocation(program, 'aPos')
    if (posLoc >= 0) {
      gl.enableVertexAttribArray(posLoc)
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)
    }

    const loc = {
      iTime: gl.getUniformLocation(program, 'iTime'),
      iResolution: gl.getUniformLocation(program, 'iResolution'),
      iMouse: gl.getUniformLocation(program, 'iMouse'),
      uSpeed: gl.getUniformLocation(program, 'uSpeed'),
      uIntensity: gl.getUniformLocation(program, 'uIntensity'),
      uColor1: gl.getUniformLocation(program, 'uColor1'),
      uColor2: gl.getUniformLocation(program, 'uColor2'),
      uParam1: gl.getUniformLocation(program, 'uParam1'),
      uParam2: gl.getUniformLocation(program, 'uParam2'),
      uParam3: gl.getUniformLocation(program, 'uParam3'),
      uParam4: gl.getUniformLocation(program, 'uParam4'),
    }

    const [r1, g1, b1] = hexToRgbTuple(shader.color1 || '#38bdf8')
    const [r2, g2, b2] = hexToRgbTuple(shader.color2 || '#c084fc')
    const p = shader.params ?? [0.5, 0.5, 0.5, 0.5]

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr))
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      gl.viewport(0, 0, w, h)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    const startTime = performance.now()
    let rafId = 0

    const render = (now: number) => {
      if (visible && active) {
        const sec = ((now - startTime) / 1000) * (shader.speed ?? 1)
        gl.clearColor(0, 0, 0, 0)
        gl.clear(gl.COLOR_BUFFER_BIT)
        if (loc.iTime) gl.uniform1f(loc.iTime, sec)
        if (loc.iResolution) gl.uniform2f(loc.iResolution, canvas.width, canvas.height)
        if (loc.iMouse) gl.uniform4f(loc.iMouse, 0, 0, 0, 0)
        if (loc.uSpeed) gl.uniform1f(loc.uSpeed, shader.speed ?? 1)
        if (loc.uIntensity) gl.uniform1f(loc.uIntensity, shader.intensity ?? 0.8)
        if (loc.uColor1) gl.uniform3f(loc.uColor1, r1 / 255, g1 / 255, b1 / 255)
        if (loc.uColor2) gl.uniform3f(loc.uColor2, r2 / 255, g2 / 255, b2 / 255)
        if (loc.uParam1) gl.uniform1f(loc.uParam1, p[0] ?? 0.5)
        if (loc.uParam2) gl.uniform1f(loc.uParam2, p[1] ?? 0.5)
        if (loc.uParam3) gl.uniform1f(loc.uParam3, p[2] ?? 0.5)
        if (loc.uParam4) gl.uniform1f(loc.uParam4, p[3] ?? 0.5)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      rafId = requestAnimationFrame(render)
    }

    rafId = requestAnimationFrame(render)
    return () => {
      cancelAnimationFrame(rafId)
      observer.disconnect()
      gl.deleteBuffer(quadBuffer)
      gl.deleteProgram(program)
    }
  }, [active, shader, visible])

  return (
    <canvas
      ref={canvasRef}
      className="block size-full"
    />
  )
}

function getObjectFitClass(fit: 'contain' | 'cover' | 'fill'): string {
  if (fit === 'contain') return 'object-contain'
  if (fit === 'fill') return 'object-fill'
  return 'object-cover'
}

function mount2dFallbackKeyedVideo(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  media: VfxLayerConfig['media'],
  isActive: () => boolean,
): () => void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return () => {}

  const [kr, kg, kb] = hexToRgbTuple(media.keyColor || '#000000')
  const threshold = Math.max(0.01, Math.min(1, media.keyThreshold ?? 0.15)) * 255
  const smoothness = Math.max(0.01, Math.min(1, media.keySmoothness ?? 0.12)) * 255

  let rafId = 0
  const processFrame = () => {
    if (isActive() && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      try {
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const data = img.data
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i] ?? 0
          const g = data[i + 1] ?? 0
          const b = data[i + 2] ?? 0
          const metric =
            media.alphaMode === 'luma-key'
              ? 0.299 * r + 0.587 * g + 0.114 * b
              : Math.hypot(r - kr, g - kg, b - kb)
          if (metric <= threshold) {
            data[i + 3] = 0
          } else if (metric < threshold + smoothness) {
            const alphaFactor = (metric - threshold) / smoothness
            data[i + 3] = Math.round((data[i + 3] ?? 255) * alphaFactor)
          }
        }
        ctx.putImageData(img, 0, 0)
      } catch {
        // Cross-origin frame without CORS headers cannot be read via getImageData
      }
    }
    rafId = requestAnimationFrame(processFrame)
  }

  rafId = requestAnimationFrame(processFrame)
  return () => cancelAnimationFrame(rafId)
}

function VfxMediaView({
  media,
  mode,
}: {
  media: VfxLayerConfig['media']
  mode: 'edit' | 'preview' | 'live'
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const keyedCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const lottieRef = useRef<HTMLDivElement | null>(null)
  const riveCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const svgaCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const pagCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const { visible, active } = useObsStudio()
  const activeStateRef = useRef(visible && active)

  useEffect(() => {
    activeStateRef.current = visible && active
  }, [active, visible])

  const [runtimeError, setRuntimeError] = useState('')

  const safe = isAllowedMediaUrl(media.url)
  const resolvedFormat = safe ? detectVfxMediaFormat(media.url, media.format) : 'image'
  const isVideo = resolvedFormat === 'video'
  const needsKeying =
    isVideo && (media.alphaMode === 'luma-key' || media.alphaMode === 'chroma-key')

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.playbackRate = Math.max(0.25, Math.min(4, media.playbackRate || 1))
  }, [media.playbackRate])

  useEffect(() => {
    if (!safe) return
    const url = media.url.trim()
    if (!url) return

    if (resolvedFormat === 'lottie' && lottieRef.current) {
      return mountLottiePlayer(
        lottieRef.current,
        url,
        {
          loop: media.loop !== false,
          objectFit: media.objectFit,
          playbackRate: media.playbackRate || 1,
        },
        setRuntimeError,
      )
    }

    if (resolvedFormat === 'rive' && riveCanvasRef.current) {
      return mountRivePlayer(
        riveCanvasRef.current,
        url,
        {
          objectFit: media.objectFit,
          artboard: media.riveArtboard,
          stateMachine: media.riveStateMachine,
        },
        setRuntimeError,
      )
    }

    if (resolvedFormat === 'svga' && svgaCanvasRef.current) {
      return mountSvgaPlayer(
        svgaCanvasRef.current,
        url,
        { loop: media.loop !== false },
        setRuntimeError,
      )
    }

    if (resolvedFormat === 'pag' && pagCanvasRef.current) {
      return mountPagPlayer(
        pagCanvasRef.current,
        url,
        { loop: media.loop !== false },
        setRuntimeError,
      )
    }

    if (needsKeying && videoRef.current && keyedCanvasRef.current) {
      const cleanupWebgl = mountWebglKeyedVideo(
        videoRef.current,
        keyedCanvasRef.current,
        () => ({
          alphaMode: media.alphaMode === 'chroma-key' ? 'chroma-key' : 'luma-key',
          keyColor: media.keyColor || '#000000',
          keyThreshold: media.keyThreshold ?? 0.15,
          keySmoothness: media.keySmoothness ?? 0.12,
          tintColor: media.tintColor || '#ffffff',
          tintStrength: media.tintStrength ?? 0,
          active: activeStateRef.current,
        }),
        setRuntimeError,
      )
      if (cleanupWebgl) return cleanupWebgl
      return mount2dFallbackKeyedVideo(
        videoRef.current,
        keyedCanvasRef.current,
        media,
        () => activeStateRef.current,
      )
    }
  }, [media, needsKeying, resolvedFormat, safe])

  if (!safe) return null

  const fitClass = getObjectFitClass(media.objectFit)

  return (
    <div className="relative size-full overflow-hidden">
      {isVideo ? (
        <>
          <video
            ref={videoRef}
            src={media.url}
            autoPlay
            playsInline
            loop={media.loop !== false}
            muted={media.muted !== false}
            crossOrigin={needsKeying ? 'anonymous' : undefined}
            className={cn('size-full', fitClass, needsKeying && 'hidden')}
          />
          {needsKeying && (
            <canvas
              ref={keyedCanvasRef}
              className={cn('size-full', fitClass)}
            />
          )}
        </>
      ) : resolvedFormat === 'lottie' ? (
        <div
          ref={lottieRef}
          className="size-full"
        />
      ) : resolvedFormat === 'rive' ? (
        <canvas
          ref={riveCanvasRef}
          className="block size-full"
        />
      ) : resolvedFormat === 'svga' ? (
        <canvas
          ref={svgaCanvasRef}
          className={cn('block size-full', fitClass)}
        />
      ) : resolvedFormat === 'pag' ? (
        <canvas
          ref={pagCanvasRef}
          className={cn('block size-full', fitClass)}
        />
      ) : (
        <img
          src={media.url}
          alt=""
          className={cn('size-full', fitClass)}
        />
      )}
      {!needsKeying && media.tintStrength > 0 && media.tintColor && (
        <div
          className="pointer-events-none absolute inset-0 mix-blend-color"
          style={{ backgroundColor: media.tintColor, opacity: Math.min(1, media.tintStrength) }}
        />
      )}
      {runtimeError && mode === 'edit' && (
        <div className="absolute inset-2 overflow-auto rounded bg-rose-950/85 p-2 text-xs text-rose-100">
          {runtimeError}
        </div>
      )}
    </div>
  )
}

export interface VfxLayerViewProps {
  layer: VfxLayer
  mode?: 'edit' | 'preview' | 'live'
}

export function VfxLayerView({ layer, mode = 'live' }: VfxLayerViewProps) {
  const { vfx } = layer
  const { preset } = vfx

  const wrapperStyle: CSSProperties | undefined =
    vfx.blendMode !== 'normal' ? { mixBlendMode: vfx.blendMode } : undefined

  const renderBody = () => {
    if (vfx.mode === 'shader') {
      return <WebglShaderCanvas shader={vfx.shader} />
    }
    if (vfx.mode === 'media') {
      return (
        <VfxMediaView
          media={vfx.media}
          mode={mode}
        />
      )
    }
    if (CANVAS_PRESETS.has(preset.id)) {
      return <VfxParticleCanvas preset={preset} />
    }
    if (preset.id === 'vignette') {
      const innerStop = Math.round(Math.max(15, 72 - preset.size * 24))
      return (
        <div
          className="size-full"
          style={{
            background: `radial-gradient(ellipse at center, transparent ${innerStop}%, ${preset.color1} 100%)`,
            opacity: preset.intensity,
          }}
        />
      )
    }
    if (preset.id === 'crt-scanlines') {
      const gap = Math.max(2, Math.round(3 * preset.size))
      const stripe = Math.max(1, Math.round(1.5 * preset.size))
      const dur = preset.speed > 0.05 ? `${(6 / preset.speed).toFixed(2)}s` : '0s'
      return (
        <div
          className="obs-vfx-crt size-full"
          style={
            {
              backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${gap}px, ${preset.color1} ${gap}px, ${preset.color1} ${gap + stripe}px)`,
              opacity: preset.intensity * 0.75,
              '--vfx-crt-duration': dur,
            } as CSSProperties
          }
        />
      )
    }
    if (preset.id === 'light-leak') {
      const dur = preset.speed > 0.05 ? `${(10 / preset.speed).toFixed(2)}s` : '0s'
      return (
        <div
          className="obs-vfx-leak size-full"
          style={
            {
              background: `radial-gradient(circle at 14% 22%, ${preset.color1} 0%, transparent 48%), radial-gradient(circle at 86% 78%, ${preset.color2} 0%, transparent 52%)`,
              opacity: preset.intensity * 0.85,
              transform: `rotate(${preset.angle}deg) scale(1.25)`,
              '--vfx-leak-duration': dur,
            } as CSSProperties
          }
        />
      )
    }
    if (preset.id === 'letterbox') {
      const pct = `${Math.min(35, Math.max(2, 11.5 * preset.size)).toFixed(2)}%`
      return (
        <div
          className="relative size-full"
          style={{ opacity: preset.intensity }}
        >
          <div
            className="absolute inset-x-0 top-0"
            style={{ height: pct, backgroundColor: preset.color1 }}
          />
          <div
            className="absolute inset-x-0 bottom-0"
            style={{ height: pct, backgroundColor: preset.color1 }}
          />
        </div>
      )
    }
    if (preset.id === 'color-tint') {
      return (
        <div
          className="size-full"
          style={{
            background: `linear-gradient(${preset.angle}deg, ${preset.color1} 0%, ${preset.color2} 100%)`,
            opacity: preset.intensity,
          }}
        />
      )
    }

    const parts: string[] = []
    if (preset.backdropBlur > 0) parts.push(`blur(${preset.backdropBlur}px)`)
    if (preset.backdropBrightness !== 100) parts.push(`brightness(${preset.backdropBrightness}%)`)
    if (preset.backdropContrast !== 100) parts.push(`contrast(${preset.backdropContrast}%)`)
    if (preset.backdropSaturate !== 100) parts.push(`saturate(${preset.backdropSaturate}%)`)
    if (preset.backdropHueRotate !== 0) parts.push(`hue-rotate(${preset.backdropHueRotate}deg)`)
    if (preset.backdropGrayscale > 0) parts.push(`grayscale(${preset.backdropGrayscale}%)`)
    if (preset.backdropSepia > 0) parts.push(`sepia(${preset.backdropSepia}%)`)
    const filterValue = parts.length > 0 ? parts.join(' ') : 'none'

    return (
      <div
        className="size-full"
        style={{
          backdropFilter: filterValue,
          WebkitBackdropFilter: filterValue,
        }}
      />
    )
  }

  return (
    <div
      className="pointer-events-none relative size-full overflow-hidden"
      style={wrapperStyle}
    >
      {renderBody()}
    </div>
  )
}
