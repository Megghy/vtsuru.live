import { cn } from '@vtsuru/ui/lite'
import { useEffect, useRef, type CSSProperties } from 'react'

import { readBool, readNum, readStr } from '../lib/obs-params'
import { useWidgetGoogleFont, type ObsWidgetRenderProps } from './widget-types'

type KeycastPreset = 'wasd' | 'moba' | '60' | 'tkl'

interface KeyBox {
  code: string
  label: string
  x: number
  y: number
  w: number
  h: number
}

const KEY_ROWS_60: Array<Array<{ code: string; label: string; w: number; spacer?: boolean }>> = [
  [
    { code: 'Backquote', label: '`', w: 1 },
    { code: 'Digit1', label: '1', w: 1 },
    { code: 'Digit2', label: '2', w: 1 },
    { code: 'Digit3', label: '3', w: 1 },
    { code: 'Digit4', label: '4', w: 1 },
    { code: 'Digit5', label: '5', w: 1 },
    { code: 'Digit6', label: '6', w: 1 },
    { code: 'Digit7', label: '7', w: 1 },
    { code: 'Digit8', label: '8', w: 1 },
    { code: 'Digit9', label: '9', w: 1 },
    { code: 'Digit0', label: '0', w: 1 },
    { code: 'Minus', label: '-', w: 1 },
    { code: 'Equal', label: '=', w: 1 },
    { code: 'Backspace', label: 'Back', w: 2 },
  ],
  [
    { code: 'Tab', label: 'Tab', w: 1.5 },
    { code: 'KeyQ', label: 'Q', w: 1 },
    { code: 'KeyW', label: 'W', w: 1 },
    { code: 'KeyE', label: 'E', w: 1 },
    { code: 'KeyR', label: 'R', w: 1 },
    { code: 'KeyT', label: 'T', w: 1 },
    { code: 'KeyY', label: 'Y', w: 1 },
    { code: 'KeyU', label: 'U', w: 1 },
    { code: 'KeyI', label: 'I', w: 1 },
    { code: 'KeyO', label: 'O', w: 1 },
    { code: 'KeyP', label: 'P', w: 1 },
    { code: 'BracketLeft', label: '[', w: 1 },
    { code: 'BracketRight', label: ']', w: 1 },
    { code: 'Backslash', label: '\\', w: 1.5 },
  ],
  [
    { code: 'CapsLock', label: 'Caps', w: 1.75 },
    { code: 'KeyA', label: 'A', w: 1 },
    { code: 'KeyS', label: 'S', w: 1 },
    { code: 'KeyD', label: 'D', w: 1 },
    { code: 'KeyF', label: 'F', w: 1 },
    { code: 'KeyG', label: 'G', w: 1 },
    { code: 'KeyH', label: 'H', w: 1 },
    { code: 'KeyJ', label: 'J', w: 1 },
    { code: 'KeyK', label: 'K', w: 1 },
    { code: 'KeyL', label: 'L', w: 1 },
    { code: 'Semicolon', label: ';', w: 1 },
    { code: 'Quote', label: "'", w: 1 },
    { code: 'Enter', label: 'Enter', w: 2.25 },
  ],
  [
    { code: 'ShiftLeft', label: 'Shift', w: 2.25 },
    { code: 'KeyZ', label: 'Z', w: 1 },
    { code: 'KeyX', label: 'X', w: 1 },
    { code: 'KeyC', label: 'C', w: 1 },
    { code: 'KeyV', label: 'V', w: 1 },
    { code: 'KeyB', label: 'B', w: 1 },
    { code: 'KeyN', label: 'N', w: 1 },
    { code: 'KeyM', label: 'M', w: 1 },
    { code: 'Comma', label: ',', w: 1 },
    { code: 'Period', label: '.', w: 1 },
    { code: 'Slash', label: '/', w: 1 },
    { code: 'ShiftRight', label: 'Shift', w: 2.75 },
  ],
  [
    { code: 'ControlLeft', label: 'Ctrl', w: 1.25 },
    { code: 'MetaLeft', label: 'Win', w: 1.25 },
    { code: 'AltLeft', label: 'Alt', w: 1.25 },
    { code: 'Space', label: 'Space', w: 6.25 },
    { code: 'AltRight', label: 'Alt', w: 1.25 },
    { code: 'MetaRight', label: 'Fn', w: 1.25 },
    { code: 'ContextMenu', label: 'Menu', w: 1.25 },
    { code: 'ControlRight', label: 'Ctrl', w: 1.25 },
  ],
]

const KEY_ROWS_WASD: Array<Array<{ code: string; label: string; w: number; spacer?: boolean }>> = [
  [
    { code: 'Escape', label: 'Esc', w: 1 },
    { code: 'Digit1', label: '1', w: 1 },
    { code: 'Digit2', label: '2', w: 1 },
    { code: 'Digit3', label: '3', w: 1 },
    { code: 'Digit4', label: '4', w: 1 },
    { code: 'Digit5', label: '5', w: 1 },
  ],
  [
    { code: 'Tab', label: 'Tab', w: 1.25 },
    { code: 'KeyQ', label: 'Q', w: 1 },
    { code: 'KeyW', label: 'W', w: 1 },
    { code: 'KeyE', label: 'E', w: 1 },
    { code: 'KeyR', label: 'R', w: 1 },
    { code: '', label: '', w: 0.75, spacer: true },
  ],
  [
    { code: 'CapsLock', label: 'Caps', w: 1.5 },
    { code: 'KeyA', label: 'A', w: 1 },
    { code: 'KeyS', label: 'S', w: 1 },
    { code: 'KeyD', label: 'D', w: 1 },
    { code: 'KeyF', label: 'F', w: 1 },
    { code: '', label: '', w: 0.5, spacer: true },
  ],
  [
    { code: 'ShiftLeft', label: 'Shift', w: 1.75 },
    { code: 'KeyZ', label: 'Z', w: 1 },
    { code: 'KeyX', label: 'X', w: 1 },
    { code: 'KeyC', label: 'C', w: 1 },
    { code: 'KeyV', label: 'V', w: 1 },
    { code: '', label: '', w: 0.25, spacer: true },
  ],
  [
    { code: 'ControlLeft', label: 'Ctrl', w: 1.25 },
    { code: 'AltLeft', label: 'Alt', w: 1.25 },
    { code: 'Space', label: 'Space', w: 3.5 },
  ],
]

const KEY_ROWS_MOBA: Array<Array<{ code: string; label: string; w: number; spacer?: boolean }>> = [
  [
    { code: 'Digit1', label: '1', w: 1 },
    { code: 'Digit2', label: '2', w: 1 },
    { code: 'Digit3', label: '3', w: 1 },
    { code: 'Digit4', label: '4', w: 1 },
    { code: 'Digit5', label: '5', w: 1 },
    { code: 'Digit6', label: '6', w: 1 },
  ],
  [
    { code: 'Tab', label: 'Tab', w: 1 },
    { code: 'KeyQ', label: 'Q', w: 1 },
    { code: 'KeyW', label: 'W', w: 1 },
    { code: 'KeyE', label: 'E', w: 1 },
    { code: 'KeyR', label: 'R', w: 1 },
    { code: 'KeyB', label: 'B', w: 1 },
  ],
  [
    { code: 'CapsLock', label: 'Caps', w: 1.25 },
    { code: 'KeyA', label: 'A', w: 1 },
    { code: 'KeyS', label: 'S', w: 1 },
    { code: 'KeyD', label: 'D', w: 1 },
    { code: 'KeyF', label: 'F', w: 1 },
    { code: 'KeyG', label: 'G', w: 0.75 },
  ],
  [
    { code: 'ShiftLeft', label: 'Shift', w: 1.5 },
    { code: 'KeyZ', label: 'Z', w: 1 },
    { code: 'KeyX', label: 'X', w: 1 },
    { code: 'KeyC', label: 'C', w: 1 },
    { code: 'KeyV', label: 'V', w: 1 },
    { code: 'KeyP', label: 'P', w: 0.5 },
  ],
  [
    { code: 'ControlLeft', label: 'Ctrl', w: 1.25 },
    { code: 'AltLeft', label: 'Alt', w: 1.25 },
    { code: 'Space', label: 'Space', w: 3.5 },
  ],
]

function buildKeyboardBoxes(preset: KeycastPreset): {
  width: number
  height: number
  keys: KeyBox[]
} {
  const unit = 36
  const gap = 4
  const pad = 10
  const rows = preset === 'wasd' ? KEY_ROWS_WASD : preset === 'moba' ? KEY_ROWS_MOBA : KEY_ROWS_60

  const keys: KeyBox[] = []
  let maxRight = 0
  let y = pad

  for (const row of rows) {
    let x = pad
    for (const k of row) {
      const w = k.w * unit + Math.max(0, k.w - 1) * gap
      if (!k.spacer && k.code) {
        keys.push({ code: k.code, label: k.label, x, y, w, h: unit })
      }
      x += w + gap
    }
    maxRight = Math.max(maxRight, x - gap)
    y += unit + gap
  }

  return {
    width: Math.ceil(maxRight + pad),
    height: Math.ceil(y - gap + pad),
    keys,
  }
}

function normalizeLayoutPreset(raw: string): KeycastPreset {
  const v = raw.trim().toLowerCase()
  if (v === 'moba') return 'moba'
  if (v === '60' || v === 'compact') return '60'
  if (v === 'tkl' || v === 'full') return 'tkl'
  return 'wasd'
}

export function KeycastWidget({ config, subscribeFrame, subscribeAction }: ObsWidgetRenderProps) {
  const displayMode = readStr(config, ['displayMode'], 'overlay').toLowerCase()
  const layoutPreset = normalizeLayoutPreset(readStr(config, ['keyboardLayout'], 'wasd'))
  const showMouse = readBool(config, ['showMouse'], true)
  const showKeyCount = readBool(config, ['showKeyCount'], false)
  const pressEffect = readStr(config, ['pressEffect'], 'ripple')
  const colorMode = readStr(config, ['colorMode'], 'solid')
  const afterglowMs = Math.max(0, readNum(config, ['afterglowMs'], 340))
  const enableHeatmap = readBool(config, ['enableHeatmap'], false)
  const theme = readStr(config, ['theme'], 'mechanical')
  const direction = readStr(config, ['direction'], 'row')
  const maxKeys = Math.max(2, Math.min(12, readNum(config, ['maxKeys'], 6)))
  const fadeDelayMs = Math.max(400, readNum(config, ['fadeDelayMs'], 2200))
  const showApm = readBool(config, ['showApm'], true)
  const accent = readStr(config, ['accentColor', 'pressedColor'], '#38bdf8')
  const fontSize = Math.max(11, Math.min(28, readNum(config, ['fontSize'], 15)))
  const opacity = Math.max(20, Math.min(100, readNum(config, ['opacity'], 100)))
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  if (displayMode !== 'stream') {
    return (
      <KeycastKeyboardCanvas
        layoutPreset={layoutPreset}
        showMouse={showMouse}
        showKeyCount={showKeyCount}
        pressEffect={pressEffect}
        colorMode={colorMode}
        afterglowMs={afterglowMs}
        enableHeatmap={enableHeatmap}
        theme={theme}
        accent={accent}
        opacity={opacity}
        fontCss={fontCss}
        subscribeFrame={subscribeFrame}
        subscribeAction={subscribeAction}
      />
    )
  }

  return (
    <KeycastStreamChips
      direction={direction}
      maxKeys={maxKeys}
      fadeDelayMs={fadeDelayMs}
      showApm={showApm}
      theme={theme}
      accent={accent}
      fontSize={fontSize}
      opacity={opacity}
      fontCss={fontCss}
      subscribeFrame={subscribeFrame}
      subscribeAction={subscribeAction}
    />
  )
}

function KeycastStreamChips({
  direction,
  maxKeys,
  fadeDelayMs,
  showApm,
  theme,
  accent,
  fontSize,
  opacity,
  fontCss,
  subscribeFrame,
  subscribeAction,
}: {
  direction: string
  maxKeys: number
  fadeDelayMs: number
  showApm: boolean
  theme: string
  accent: string
  fontSize: number
  opacity: number
  fontCss?: string
  subscribeFrame?: ObsWidgetRenderProps['subscribeFrame']
  subscribeAction?: ObsWidgetRenderProps['subscribeAction']
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const apmRef = useRef<HTMLSpanElement | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const activeKeys = new Map<string, { el: HTMLSpanElement; releaseTimer?: number }>()
    const pressTimestamps: number[] = []

    const updateApm = () => {
      if (!apmRef.current) return
      const now = Date.now()
      while (pressTimestamps.length > 0 && now - pressTimestamps[0]! > 60_000) {
        pressTimestamps.shift()
      }
      apmRef.current.textContent = `${pressTimestamps.length} KPM`
    }

    const formatKey = (raw: string): string => {
      if (raw === ' ') return 'Space'
      if (raw === 'Control') return 'Ctrl'
      if (raw === 'Escape') return 'Esc'
      if (raw.length === 1) return raw.toUpperCase()
      return raw
    }

    const triggerKey = (rawKey: string, pressed: boolean) => {
      const label = formatKey(rawKey)
      if (!label) return

      const existing = activeKeys.get(label)
      if (pressed) {
        pressTimestamps.push(Date.now())
        updateApm()
        if (existing) {
          if (existing.releaseTimer) window.clearTimeout(existing.releaseTimer)
          existing.releaseTimer = undefined
          existing.el.style.transform = 'translate3d(0, 0, 0) scale(1.06)'
          existing.el.style.borderColor = accent
          return
        }

        if (activeKeys.size >= maxKeys) {
          const oldestKey = activeKeys.keys().next().value
          if (oldestKey !== undefined) {
            const oldest = activeKeys.get(oldestKey)
            if (oldest?.releaseTimer) window.clearTimeout(oldest.releaseTimer)
            oldest?.el.remove()
            activeKeys.delete(oldestKey)
          }
        }

        const el = document.createElement('span')
        el.textContent = label
        el.className = cn(
          'inline-flex h-10 min-w-[42px] items-center justify-center rounded-[10px] border-[1.5px] px-3 font-bold shadow-md transition-[transform,opacity,background-color] duration-150',
          theme === 'minimal'
            ? 'bg-transparent text-white [text-shadow:0_2px_6px_rgba(0,0,0,0.9)]'
            : theme === 'glass'
              ? 'bg-slate-900/55 text-slate-50 backdrop-blur-md'
              : 'bg-slate-900/90 text-slate-50',
        )
        el.style.borderColor = accent
        el.style.fontSize = `${fontSize}px`
        el.style.transform = 'translate3d(0, 0, 0) scale(1.04)'
        container.append(el)
        activeKeys.set(label, { el })
      } else if (existing) {
        existing.el.style.transform = 'translate3d(0, 0, 0) scale(0.96)'
        existing.el.style.borderColor = 'rgba(148, 163, 184, 0.35)'
        existing.releaseTimer = window.setTimeout(() => {
          existing.el.style.opacity = '0'
          window.setTimeout(() => {
            existing.el.remove()
            activeKeys.delete(label)
          }, 160)
        }, fadeDelayMs)
      }
    }

    const onKeyDown = (e: KeyboardEvent) => triggerKey(e.key, true)
    const onKeyUp = (e: KeyboardEvent) => triggerKey(e.key, false)

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)

    const unsubFrame = subscribeFrame?.((payload) => {
      const key = typeof payload.key === 'string' ? payload.key : ''
      if (key) triggerKey(key, payload.pressed !== false)
    })

    const unsubAction = subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      if (t === 'KEY_PRESS') {
        const p = action.payload as { label?: string } | undefined
        if (p?.label) {
          triggerKey(p.label, true)
          window.setTimeout(() => triggerKey(p.label!, false), 220)
        }
      } else if (t === 'KEY_DOWN') {
        const code = readStr(action, ['code'])
        if (code) triggerKey(code, true)
      } else if (t === 'KEY_UP') {
        const code = readStr(action, ['code'])
        if (code) triggerKey(code, false)
      } else if (t === 'CLEAR') {
        for (const item of activeKeys.values()) {
          if (item.releaseTimer) window.clearTimeout(item.releaseTimer)
          item.el.remove()
        }
        activeKeys.clear()
      }
    })

    const apmTimer = window.setInterval(updateApm, 1000)

    return () => {
      window.clearInterval(apmTimer)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      unsubFrame?.()
      unsubAction?.()
      for (const item of activeKeys.values()) {
        if (item.releaseTimer) window.clearTimeout(item.releaseTimer)
        item.el.remove()
      }
      activeKeys.clear()
    }
  }, [accent, fadeDelayMs, fontSize, maxKeys, subscribeAction, subscribeFrame, theme])

  const rootStyle: CSSProperties = {
    opacity: opacity / 100,
    ...(fontCss ? { fontFamily: fontCss } : {}),
  }

  return (
    <div
      className="flex min-h-14 flex-col gap-1.5 p-2"
      style={rootStyle}
    >
      {showApm && (
        <span
          ref={apmRef}
          className="self-start rounded-full bg-slate-900/70 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300"
        >
          0 KPM
        </span>
      )}
      <div
        ref={containerRef}
        className={cn(
          'flex min-h-10.5 items-center gap-2',
          direction === 'column' ? 'flex-col items-start' : 'flex-row',
        )}
      />
    </div>
  )
}

function KeycastKeyboardCanvas({
  layoutPreset,
  showMouse,
  showKeyCount,
  pressEffect,
  colorMode,
  afterglowMs,
  enableHeatmap,
  theme,
  accent,
  opacity,
  fontCss,
  subscribeFrame,
  subscribeAction,
}: {
  layoutPreset: KeycastPreset
  showMouse: boolean
  showKeyCount: boolean
  pressEffect: string
  colorMode: string
  afterglowMs: number
  enableHeatmap: boolean
  theme: string
  accent: string
  opacity: number
  fontCss?: string
  subscribeFrame?: ObsWidgetRenderProps['subscribeFrame']
  subscribeAction?: ObsWidgetRenderProps['subscribeAction']
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const geom = buildKeyboardBoxes(layoutPreset)
    const mouseW = showMouse ? 112 : 0
    const totalW = geom.width + (showMouse ? mouseW + 12 : 0)
    const totalH = Math.max(geom.height, showMouse ? 196 : 0)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    canvas.width = totalW * dpr
    canvas.height = totalH * dpr
    canvas.style.width = `${totalW}px`
    canvas.style.height = `${totalH}px`
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const downAt = new Map<string, number>()
    const releaseAt = new Map<string, number>()
    const keyCounts = new Map<string, number>()
    const ripples: Array<{ x: number; y: number; born: number; color: string }> = []
    const mouseButtons = new Set<string>()

    const getKeyColor = (idx: number): string => {
      if (colorMode === 'rainbow') {
        return `hsl(${(idx * 28) % 360}, 85%, 62%)`
      }
      if (colorMode === 'zone') {
        return idx % 3 === 0 ? accent : idx % 3 === 1 ? '#a855f7' : '#34d399'
      }
      return accent
    }

    const triggerDown = (code: string) => {
      if (!downAt.has(code)) {
        downAt.set(code, performance.now())
        keyCounts.set(code, (keyCounts.get(code) ?? 0) + 1)
        const box = geom.keys.find((k) => k.code === code)
        if (box && pressEffect !== 'none') {
          ripples.push({
            x: box.x + box.w / 2,
            y: box.y + box.h / 2,
            born: performance.now(),
            color: accent,
          })
        }
      }
    }

    const triggerUp = (code: string) => {
      if (downAt.has(code)) {
        downAt.delete(code)
        releaseAt.set(code, performance.now())
      }
    }

    const onKeyDown = (e: KeyboardEvent) => triggerDown(e.code || e.key)
    const onKeyUp = (e: KeyboardEvent) => triggerUp(e.code || e.key)
    const onMouseDown = (e: MouseEvent) => {
      mouseButtons.add(e.button === 0 ? 'left' : e.button === 2 ? 'right' : 'middle')
    }
    const onMouseUp = (e: MouseEvent) => {
      mouseButtons.delete(e.button === 0 ? 'left' : e.button === 2 ? 'right' : 'middle')
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('mousedown', onMouseDown)
    window.addEventListener('mouseup', onMouseUp)

    const unsubFrame = subscribeFrame?.((payload) => {
      const code = readStr(payload, ['code', 'key'])
      if (code) {
        if (payload.pressed !== false) triggerDown(code)
        else triggerUp(code)
      }
    })

    const unsubAction = subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      if (t === 'KEY_DOWN') triggerDown(readStr(action, ['code']))
      else if (t === 'KEY_UP') triggerUp(readStr(action, ['code']))
      else if (t === 'KEY_PRESS') {
        const p = action.payload as { code?: string } | undefined
        if (p?.code) {
          triggerDown(p.code)
          window.setTimeout(() => triggerUp(p.code!), 180)
        }
      } else if (t === 'MOUSE_DOWN') {
        mouseButtons.add(readStr(action, ['button'], 'left'))
      } else if (t === 'MOUSE_UP') {
        mouseButtons.delete(readStr(action, ['button'], 'left'))
      } else if (t === 'CLEAR') {
        downAt.clear()
        releaseAt.clear()
        mouseButtons.clear()
      }
    })

    let rafId = 0
    const draw = () => {
      const now = performance.now()
      ctx.clearRect(0, 0, totalW, totalH)

      // Keyboard frame
      ctx.fillStyle = theme === 'minimal' ? 'rgba(15, 23, 42, 0.28)' : 'rgba(15, 23, 42, 0.82)'
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.roundRect(0, 0, geom.width, geom.height, 12)
      ctx.fill()
      ctx.stroke()

      geom.keys.forEach((box, idx) => {
        const isDown = downAt.has(box.code)
        const rel = releaseAt.get(box.code)
        const glowRatio = isDown
          ? 1
          : rel !== undefined && afterglowMs > 0
            ? Math.max(0, 1 - (now - rel) / afterglowMs)
            : 0

        const keyCol = getKeyColor(idx)
        const heatRatio = enableHeatmap ? Math.min(0.65, (keyCounts.get(box.code) ?? 0) * 0.04) : 0

        ctx.save()
        if (isDown) ctx.translate(0, 1.5)
        ctx.fillStyle = isDown ? keyCol : 'rgba(30, 41, 59, 0.92)'
        ctx.strokeStyle = glowRatio > 0 ? keyCol : 'rgba(148, 163, 184, 0.28)'
        ctx.lineWidth = glowRatio > 0 ? 1.8 : 1
        ctx.beginPath()
        ctx.roundRect(box.x, box.y, box.w, box.h, 6)
        ctx.fill()
        if (!isDown && (glowRatio > 0 || heatRatio > 0)) {
          ctx.globalAlpha = Math.max(glowRatio * 0.45, heatRatio)
          ctx.fillStyle = keyCol
          ctx.fill()
          ctx.globalAlpha = 1
        }
        ctx.stroke()

        ctx.fillStyle = isDown ? '#020617' : '#f8fafc'
        ctx.font = `600 11px ${fontCss || 'system-ui, sans-serif'}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(box.label, box.x + box.w / 2, box.y + box.h / 2)

        if (showKeyCount && (keyCounts.get(box.code) ?? 0) > 0) {
          ctx.fillStyle = isDown ? '#0f172a' : 'rgba(148, 163, 184, 0.85)'
          ctx.font = '500 8px monospace'
          ctx.fillText(String(keyCounts.get(box.code)), box.x + box.w - 8, box.y + box.h - 6)
        }
        ctx.restore()
      })

      // Press ripples
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const rp = ripples[i]!
        const age = (now - rp.born) / 420
        if (age >= 1) {
          ripples.splice(i, 1)
          continue
        }
        ctx.save()
        ctx.strokeStyle = rp.color
        ctx.globalAlpha = (1 - age) * 0.75
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(rp.x, rp.y, 10 + age * 28, 0, Math.PI * 2)
        ctx.stroke()
        ctx.restore()
      }

      // Mouse overlay
      if (showMouse) {
        const mx = geom.width + 12
        const my = 4
        const mw = mouseW
        const mh = 180
        ctx.fillStyle = 'rgba(15, 23, 42, 0.84)'
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.roundRect(mx, my, mw, mh, 42)
        ctx.fill()
        ctx.stroke()

        // LMB
        ctx.fillStyle = mouseButtons.has('left') ? accent : 'rgba(30, 41, 59, 0.9)'
        ctx.beginPath()
        ctx.roundRect(mx + 8, my + 8, mw / 2 - 11, 68, [32, 6, 6, 6])
        ctx.fill()

        // RMB
        ctx.fillStyle = mouseButtons.has('right') ? accent : 'rgba(30, 41, 59, 0.9)'
        ctx.beginPath()
        ctx.roundRect(mx + mw / 2 + 3, my + 8, mw / 2 - 11, 68, [6, 32, 6, 6])
        ctx.fill()

        // Wheel
        ctx.fillStyle = mouseButtons.has('middle') ? accent : '#64748b'
        ctx.beginPath()
        ctx.roundRect(mx + mw / 2 - 5, my + 24, 10, 26, 5)
        ctx.fill()
      }

      rafId = requestAnimationFrame(draw)
    }

    rafId = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mouseup', onMouseUp)
      unsubFrame?.()
      unsubAction?.()
    }
  }, [
    accent,
    afterglowMs,
    colorMode,
    enableHeatmap,
    fontCss,
    layoutPreset,
    pressEffect,
    showKeyCount,
    showMouse,
    subscribeAction,
    subscribeFrame,
    theme,
  ])

  return (
    <canvas
      ref={canvasRef}
      className="block"
      style={{ opacity: opacity / 100 }}
    />
  )
}
