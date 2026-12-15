import type { Transition } from 'motion-v'

export const MOTION_EASE_OUT = [0.22, 1, 0.36, 1] as const
export const MOTION_EASE_IN_OUT = [0.4, 0, 0.2, 1] as const

export const MOTION_SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
  mass: 0.8,
}

export const MOTION_SPRING_GENTLE: Transition = {
  type: 'spring',
  stiffness: 280,
  damping: 26,
  mass: 0.9,
}

export const MOTION_TAB_SPRING: Transition = {
  type: 'spring',
  stiffness: 480,
  damping: 36,
  mass: 0.75,
}

export const MOTION_SWAP_TRANSITION: Transition = {
  duration: 0.2,
  ease: MOTION_EASE_OUT,
}

export type RevealPresetName = 'card' | 'row' | 'section' | 'fade' | 'pop'

export interface RevealPresetConfig {
  y: number
  scale: number
  duration: number
  step: number
  maxStagger: number
}

export const REVEAL_PRESETS: Record<RevealPresetName, RevealPresetConfig> = {
  card: {
    y: 16,
    scale: 0.985,
    duration: 360,
    step: 32,
    maxStagger: 10,
  },
  row: {
    y: 10,
    scale: 1,
    duration: 280,
    step: 22,
    maxStagger: 12,
  },
  section: {
    y: 18,
    scale: 0.992,
    duration: 400,
    step: 44,
    maxStagger: 6,
  },
  fade: {
    y: 0,
    scale: 1,
    duration: 280,
    step: 26,
    maxStagger: 8,
  },
  pop: {
    y: 12,
    scale: 0.955,
    duration: 340,
    step: 28,
    maxStagger: 10,
  },
}
