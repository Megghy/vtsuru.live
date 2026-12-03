import type { Ref } from 'react'

const HALF = 'block h-1/2 overflow-hidden'
const TOP = 'rounded-t-lg bg-zinc-800'
const BOTTOM = 'rounded-b-lg bg-zinc-900'

type FlipValues = {
  hours: string
  minutes: string
  seconds: string
  fraction: string
  period: string
}

type FlipGroup = 'hours' | 'minutes' | 'seconds'

function FlipHalf({ top, flap = false }: { top: boolean; flap?: boolean }) {
  const style = top ? TOP : BOTTOM
  const position = top ? 'top-0 origin-bottom' : 'bottom-0 origin-top'
  const layer = flap ? `absolute inset-x-0 ${position} z-10 opacity-0` : 'relative'
  return (
    <span className={`${HALF} ${style} ${layer}`}>
      <span className={`absolute inset-x-0 ${top ? 'top-0' : 'bottom-0'} leading-[1.55em]`}>
        00
      </span>
    </span>
  )
}

function FlipCard({ group }: { group: FlipGroup }) {
  return (
    <span
      className="grid min-w-0 gap-1 text-center"
      data-flip-group={group}
    >
      <span
        className="relative block h-[1.55em] min-w-[1.65em] rounded-lg font-black shadow-md ring-1 ring-white/12 [perspective:8em]"
        data-flip-card
      >
        <span
          aria-hidden="true"
          className="invisible block h-0 px-[0.22em]"
        >
          00
        </span>
        <FlipHalf top />
        <FlipHalf top={false} />
        <FlipHalf
          top
          flap
        />
        <FlipHalf
          top={false}
          flap
        />
        <span className="pointer-events-none absolute inset-x-0 top-1/2 z-20 h-px -translate-y-1/2 bg-black/60" />
      </span>
      <span className="font-sans text-[9px] font-semibold uppercase tracking-widest opacity-65">
        {group}
      </span>
    </span>
  )
}

function Divider() {
  return <span className="mt-[0.18em] font-mono text-(--clock-accent)">:</span>
}

export function ClockFlipFace({
  faceRef,
  showSeconds,
}: {
  faceRef: Ref<HTMLDivElement>
  showSeconds: boolean
}) {
  return (
    <div
      ref={faceRef}
      role="img"
      className="inline-flex max-w-full items-start justify-center gap-1.5 text-[min(9vw,2.5rem)] tabular-nums"
    >
      <span
        data-flip-hour-prefix
        aria-hidden="true"
      >
        <span className="flex items-start gap-1.5">
          <FlipCard group="hours" />
          <Divider />
        </span>
      </span>
      <span
        className="contents"
        aria-hidden="true"
      >
        <FlipCard group="minutes" />
        {showSeconds && (
          <>
            <Divider />
            <FlipCard group="seconds" />
          </>
        )}
        <span className="mt-[1.1em] grid gap-1 text-center text-[0.32em] font-semibold">
          <span data-flip-fraction />
          <span
            data-flip-period
            className="text-(--clock-accent)"
          />
        </span>
      </span>
    </div>
  )
}

function flipHalf(half: Element, frames: Keyframe[]): Animation {
  return half.animate(frames, { duration: 200, easing: 'linear' })
}

function updateCard(card: HTMLElement, next: string): void {
  const previous = card.dataset.value
  if (previous === next) return
  card.dataset.value = next

  const size = card.children.item(0)!
  const top = card.children.item(1)!
  const bottom = card.children.item(2)!
  const topFlap = card.children.item(3)!
  const bottomFlap = card.children.item(4)!
  size.textContent = next
  for (const flap of [topFlap, bottomFlap]) {
    for (const animation of flap.getAnimations()) animation.cancel()
  }
  top.firstElementChild!.textContent = next
  if (previous === undefined || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    bottom.firstElementChild!.textContent = next
    return
  }

  bottom.firstElementChild!.textContent = previous
  topFlap.firstElementChild!.textContent = previous
  bottomFlap.firstElementChild!.textContent = next
  // Each half covers the static card only on its side of the hinge.
  flipHalf(topFlap, [
    { transform: 'rotateX(0deg)', opacity: 1 },
    { transform: 'rotateX(-90deg)', opacity: 1, offset: 0.5 },
    { transform: 'rotateX(-90deg)', opacity: 0 },
  ])
  flipHalf(bottomFlap, [
    { transform: 'rotateX(90deg)', opacity: 0 },
    { transform: 'rotateX(90deg)', opacity: 1, offset: 0.5 },
    { transform: 'rotateX(0deg)', opacity: 1 },
  ]).onfinish = () => {
    bottom.firstElementChild!.textContent = next
  }
}

export function updateClockFlip(
  face: HTMLDivElement,
  { hours, minutes, seconds, fraction, period }: FlipValues,
): void {
  const digits = [hours, minutes, seconds].filter(Boolean).join(':') + fraction
  const label = period ? `${digits} ${period}` : digits
  if (face.getAttribute('aria-label') === label) return
  face.setAttribute('aria-label', label)
  const hourPrefix = face.querySelector<HTMLElement>('[data-flip-hour-prefix]')!
  hourPrefix.hidden = !hours
  face.querySelector('[data-flip-fraction]')!.textContent = fraction
  face.querySelector('[data-flip-period]')!.textContent = period
  const values = { hours, minutes, seconds }
  for (const group of Object.keys(values) as FlipGroup[]) {
    const card = face.querySelector<HTMLElement>(`[data-flip-group="${group}"] [data-flip-card]`)
    if (card && values[group]) updateCard(card, values[group])
  }
}
