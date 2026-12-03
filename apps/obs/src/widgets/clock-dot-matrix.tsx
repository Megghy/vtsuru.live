import type { RefObject } from 'react'

const FONT: Readonly<Record<string, readonly number[]>> = {
  '0': [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  '1': [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  '2': [0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b01000, 0b11111],
  '3': [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
  '4': [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  '5': [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
  '6': [0b00110, 0b01000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110],
  '7': [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
  '8': [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
  '9': [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100],
  ':': [0b00000, 0b00100, 0b00100, 0b00000, 0b00100, 0b00100, 0b00000],
  '-': [0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b00000],
  ' ': [0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000],
  '.': [0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00100, 0b00100],
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  B: [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  C: [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  G: [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  I: [0b01110, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  V: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  W: [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
  J: [0b00111, 0b00010, 0b00010, 0b00010, 0b00010, 0b10010, 0b01100],
  K: [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  M: [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  Q: [0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101],
  X: [0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001],
  Y: [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  Z: [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111],
}

const pitch = 7
const matrixHeight = 7 * pitch

function dot(column: number, row: number) {
  return `M${column * pitch + 1},${row * pitch + 3.5}a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0`
}

function illuminatedDots(glyph: readonly number[], offset: number): string {
  return glyph
    .flatMap((bits, row) =>
      Array.from({ length: 5 }, (_, column) =>
        bits & (16 >> column) ? dot(offset + column, row) : '',
      ),
    )
    .join('')
}

function unlitDots(columns: number): string {
  return Array.from({ length: columns * 7 }, (_, i) =>
    dot(i % columns, Math.floor(i / columns)),
  ).join('')
}

export function updateClockMatrix(display: HTMLDivElement, text: string) {
  const svg = display.querySelector('svg')!
  const fallback = display.querySelector('span')!
  if (svg.getAttribute('aria-label') === text) return
  svg.setAttribute('aria-label', text)
  const chars = [...text.toUpperCase()]
  const useMatrix =
    chars.length > 0 && chars.length <= 12 && chars.every((char) => Object.hasOwn(FONT, char))
  svg.classList.toggle('hidden', !useMatrix)
  fallback.hidden = useMatrix
  fallback.textContent = useMatrix ? '' : text
  if (!useMatrix) return

  const columns = chars.length * 6 - 1
  const width = columns * pitch
  if (svg.getAttribute('width') !== String(width)) {
    svg.setAttribute('width', String(width))
    svg.setAttribute('viewBox', `0 0 ${width} ${matrixHeight}`)
    svg.querySelector('[data-unlit]')!.setAttribute('d', unlitDots(columns))
  }
  svg
    .querySelector('[data-lit]')!
    .setAttribute('d', chars.map((char, i) => illuminatedDots(FONT[char]!, i * 6)).join(''))
}

export function ClockDotMatrix({ displayRef }: { displayRef: RefObject<HTMLDivElement | null> }) {
  return (
    <div
      ref={displayRef}
      className="flex min-w-0 max-w-full items-center justify-center rounded border border-stone-800 bg-black px-2 py-1.5 text-(--clock-ink) shadow-inner"
    >
      <svg
        role="img"
        className="h-auto max-w-full"
        height={matrixHeight}
      >
        <path
          data-unlit
          className="fill-[#282810]"
        />
        <path
          data-lit
          className="fill-current drop-shadow-[0_0_2px_currentColor]"
        />
      </svg>
      <span
        hidden
        className="min-w-0 wrap-anywhere text-center font-bold"
      />
    </div>
  )
}
