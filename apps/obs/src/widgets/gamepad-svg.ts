import type { GamepadSkinOption } from '@vtsuru/scene-core/obs-scene'

// Map standard Gamepad API indices to the layer names in each VSCView asset.
const BUTTON_LAYERS: Record<GamepadSkinOption['type'], readonly (readonly string[])[]> = {
  xbox: [
    ['A Button'],
    ['B Button'],
    ['X Button'],
    ['Y Button'],
    ['Left Bumper'],
    ['Right Bumper'],
    ['Left Trigger'],
    ['Right Trigger', 'Right Triggers'],
    ['View Button'],
    ['Menu Button'],
    [],
    [],
    ['D-PAD Up'],
    ['D-PAD Down'],
    ['D-PAD Left'],
    ['D-PAD Right'],
    ['Xbox Guide Button'],
    ['Share Button'],
  ],
  ps: [
    ['Cross'],
    ['Circle'],
    ['Square'],
    ['Triangle'],
    ['L1'],
    ['R1'],
    ['Left Trigger', 'L2 Trigger', 'L2 Triggers'],
    ['Right Trigger', 'R2 Trigger'],
    ['Create Button', 'Share Button'],
    ['Option Button', 'Options Button'],
    [],
    [],
    ['D-PAD Up'],
    ['D-PAD Down'],
    ['D-PAD Left'],
    ['D-PAD Right'],
    ['PS Button'],
    ['Touchpad'],
    ['Mute'],
  ],
  nintendo: [
    ['B Button'],
    ['A Button'],
    ['Y Button'],
    ['X Button'],
    ['L Bumper'],
    ['R Bumper'],
    ['ZL Trigger'],
    ['ZR Trigger'],
    ['Minus'],
    ['Plus'],
    [],
    [],
    ['D-PAD Up'],
    ['D-PAD Down'],
    ['D-PAD Left'],
    ['D-PAD Right'],
    ['Home'],
    ['Capture'],
  ],
}

const STICK_LAYERS = [
  ['Left Stick', 'Left Joystick', 'Analog Stick Left', 'shared-Left Joystick'],
  ['Right Stick', 'Right Joystick', 'Analog Stick Right', 'shared-Right Joystick'],
]
const DPAD_LAYERS = [
  'Main D-PAD',
  'Xbox Series Controller D-PAD',
  'Directional Pads',
  'Directional Pad',
  'D-PAD',
]
const DPAD_BUTTONS = [12, 13, 14, 15]
const INKSCAPE_NS = 'http://www.inkscape.org/namespaces/inkscape'

export interface GamepadFrame {
  axes: ArrayLike<number>
  buttons: ArrayLike<number>
}

function layerLabel(element: Element) {
  return (element.getAttributeNS(INKSCAPE_NS, 'label') ?? '').trim().toLowerCase()
}

function indexLayers(svg: SVGSVGElement) {
  const layers = new Map<string, SVGElement[]>()
  for (const el of svg.querySelectorAll<SVGElement>('*')) {
    const label = layerLabel(el)
    if (!label) continue
    const matches = layers.get(label) ?? []
    matches.push(el)
    layers.set(label, matches)
  }
  const used = new Set<SVGElement>()
  return (aliases: readonly string[]) => {
    for (const alias of aliases) {
      const layer = layers.get(alias.toLowerCase())?.find((el) => !used.has(el))
      if (!layer) continue
      used.add(layer)
      return layer
    }
  }
}

function colorTargets(layer: SVGElement): SVGElement[] {
  const colors = Array.from(layer.querySelectorAll<SVGElement>('*')).filter((el) => {
    const label = layerLabel(el)
    return label.includes('color') && !label.includes('body color')
  })
  if (colors.length) return colors
  const shapes = Array.from(
    layer.querySelectorAll<SVGElement>('path, ellipse, circle, rect, polygon'),
  ).filter((el) => !/outline|text|icon|symbol|led|speaker/.test(layerLabel(el)))
  return shapes.length ? shapes : [layer]
}

function rgb(color: string): number[] {
  const hex = /^#([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.exec(color)?.[1]
  if (hex) {
    return (hex.length === 3 ? Array.from(hex, (value) => value + value) : hex.match(/../g)!)
      .slice(0, 3)
      .map((value) => Number.parseInt(value, 16))
  }
  const channels = /^rgba?\((\d+)[, ]+\s*(\d+)[, ]+\s*(\d+)/.exec(color)
  return channels ? channels.slice(1, 4).map(Number) : [56, 189, 248]
}

function bindFill(element: SVGElement, pressedColor: string) {
  const original = element.style.getPropertyValue('fill')
  const priority = element.style.getPropertyPriority('fill')
  const idle = getComputedStyle(element).fill
  const base = rgb(idle)
  const dark = base[0]! * 0.299 + base[1]! * 0.587 + base[2]! * 0.114 < 100
  const highlight = pressedColor || (dark || idle === 'none' ? '#38bdf8' : '#0284c7')
  const active = rgb(highlight)

  return (amount: number) => {
    if (amount === 0) {
      if (original) element.style.setProperty('fill', original, priority)
      else element.style.removeProperty('fill')
      return
    }
    const color =
      amount === 1
        ? highlight
        : `rgb(${base.map((value, i) => Math.round(value + (active[i]! - value) * amount)).join(', ')})`
    element.style.setProperty('fill', color, priority)
  }
}

function bindLayer(layer: SVGElement, pressedColor: string) {
  const original = layer.getAttribute('transform')
  const updateFills = colorTargets(layer).map((el) => bindFill(el, pressedColor))
  let lastX = 0
  let lastY = 0
  let lastAmount = 0
  return (amount: number, x = 0, y = 0) => {
    if (x !== lastX || y !== lastY) {
      lastX = x
      lastY = y
      if (x || y) {
        layer.setAttribute(
          'transform',
          `translate(${x.toFixed(2)}, ${y.toFixed(2)}) ${original ?? ''}`.trim(),
        )
      } else if (original === null) {
        layer.removeAttribute('transform')
      } else {
        layer.setAttribute('transform', original)
      }
    }
    if (amount === lastAmount) return
    lastAmount = amount
    for (const updateFill of updateFills) updateFill(amount)
  }
}

export function bindGamepadSvg(
  svg: SVGSVGElement,
  type: GamepadSkinOption['type'],
  pressedColor: string,
  sensitivity: number,
  deadzone: number,
) {
  const findLayer = indexLayers(svg)
  const bind = (names: readonly string[]) => {
    const layer = findLayer(names)
    return layer ? bindLayer(layer, pressedColor) : undefined
  }
  const buttons = BUTTON_LAYERS[type].map(bind)
  const sticks = STICK_LAYERS.map(bind)
  const dpad = bind(DPAD_LAYERS)
  const independentDpad = DPAD_BUTTONS.some((index) => buttons[index])
  const scale = svg.viewBox.baseVal.width / 1000

  return (frame: GamepadFrame) => {
    const isPressed = (index: number) => Number((frame.buttons[index] ?? 0) > 0.5)
    const axis = (index: number) => {
      const value = frame.axes[index] ?? 0
      return (Math.abs(value) < deadzone ? 0 : value) * sensitivity * scale
    }
    buttons.forEach((update, index) => {
      if (index === 6 || index === 7) {
        const value = Math.min(1, Math.max(0, frame.buttons[index] ?? 0))
        const travel = value > 0.01 ? value : 0
        update?.(travel, 0, travel * 20 * scale)
      } else {
        update?.(isPressed(index))
      }
    })
    sticks.forEach((update, index) => {
      update?.(isPressed(10 + index), axis(index * 2), axis(index * 2 + 1))
    })
    const dpadAmount = Number(!independentDpad && DPAD_BUTTONS.some(isPressed))
    dpad?.(
      dpadAmount,
      (isPressed(15) - isPressed(14)) * 5 * scale,
      (isPressed(13) - isPressed(12)) * 5 * scale,
    )
  }
}
