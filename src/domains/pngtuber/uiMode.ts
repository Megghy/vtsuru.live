import { DEFAULT_PNGTUBER_STATE } from './types'
import type { PngtuberState } from './types'

export type PngtuberUiMode = 'simple' | 'advanced'

export const PNGTUBER_UI_MODE_STORAGE_KEY = 'pngtuber:ui-mode'

export function readStoredPngtuberUiMode(): PngtuberUiMode | null {
  try {
    const raw = window.localStorage.getItem(PNGTUBER_UI_MODE_STORAGE_KEY)
    return raw === 'simple' || raw === 'advanced' ? raw : null
  } catch {
    return null
  }
}

export function writeStoredPngtuberUiMode(mode: PngtuberUiMode) {
  try {
    window.localStorage.setItem(PNGTUBER_UI_MODE_STORAGE_KEY, mode)
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

export function deriveSimpleCloseThreshold(threshold: number): number {
  return Math.max(0, Math.min(threshold, Math.round(threshold * 0.7)))
}

export function isDefaultLikeCloseThreshold(threshold: number, closeThreshold: number): boolean {
  if (
    threshold === DEFAULT_PNGTUBER_STATE.threshold &&
    closeThreshold === DEFAULT_PNGTUBER_STATE.closeThreshold
  ) {
    return true
  }
  const minExpected = Math.max(0, Math.floor(threshold * 0.65) - 1)
  const maxExpected = Math.min(threshold, Math.ceil(threshold * 0.78) + 1)
  return closeThreshold >= minExpected && closeThreshold <= maxExpected
}

export function hasAdvancedPngtuberConfig(state: PngtuberState, channel = 'default'): boolean {
  if (channel !== 'default') return true
  if (state.expressions.length > 1) return true
  if (state.awayExpressionId) return true

  for (const expr of state.expressions) {
    if (
      expr.shoutImage ||
      expr.accessories.length > 0 ||
      expr.hotkey ||
      expr.speakingAnimation !== '' ||
      expr.idleAnimation !== '' ||
      expr.playback !== 'continue'
    ) {
      return true
    }
  }

  const expectedShoutThreshold = Math.max(DEFAULT_PNGTUBER_STATE.shoutThreshold, state.threshold)
  if (
    !isDefaultLikeCloseThreshold(state.threshold, state.closeThreshold) ||
    state.shoutThreshold !== expectedShoutThreshold ||
    state.gain !== DEFAULT_PNGTUBER_STATE.gain ||
    state.attackDelay !== DEFAULT_PNGTUBER_STATE.attackDelay ||
    state.releaseDelay !== DEFAULT_PNGTUBER_STATE.releaseDelay
  ) {
    return true
  }

  if (
    state.motionMode !== DEFAULT_PNGTUBER_STATE.motionMode ||
    state.transitionMs !== DEFAULT_PNGTUBER_STATE.transitionMs ||
    state.canvasWidth !== DEFAULT_PNGTUBER_STATE.canvasWidth ||
    state.canvasHeight !== DEFAULT_PNGTUBER_STATE.canvasHeight ||
    state.padding !== DEFAULT_PNGTUBER_STATE.padding ||
    state.blinkMin !== DEFAULT_PNGTUBER_STATE.blinkMin ||
    state.blinkMax !== DEFAULT_PNGTUBER_STATE.blinkMax ||
    state.blinkDuration !== DEFAULT_PNGTUBER_STATE.blinkDuration ||
    state.pixelated !== DEFAULT_PNGTUBER_STATE.pixelated
  ) {
    return true
  }

  return false
}
