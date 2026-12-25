import { describe, expect, it } from 'vitest'

import { createExpression, DEFAULT_PNGTUBER_STATE } from '../types'
import { deriveSimpleCloseThreshold, hasAdvancedPngtuberConfig } from '../uiMode'

describe('hasAdvancedPngtuberConfig', () => {
  it('returns false for default state and simple-mode edits', () => {
    const state = structuredClone(DEFAULT_PNGTUBER_STATE)
    state.expressions[0].idleImage = 'https://example.com/idle.png'
    state.expressions[0].speakingImage = 'https://example.com/talk.png'
    state.expressions[0].idleBlinkImage = 'https://example.com/blink.png'
    state.threshold = 30
    state.closeThreshold = 21
    state.noiseSuppression = true
    state.speakingAnimation = 'jelly'
    state.idleAnimation = 'float'
    state.intensity = 'energetic'
    state.scale = 1.2
    state.flipH = true
    state.idleDim = true
    state.showGlow = false
    state.blinkEnabled = false

    expect(hasAdvancedPngtuberConfig(state)).toBe(false)
  })

  it('returns false when shoutThreshold only rises to match a higher threshold', () => {
    const state = structuredClone(DEFAULT_PNGTUBER_STATE)
    state.threshold = 85
    state.closeThreshold = deriveSimpleCloseThreshold(85)
    state.shoutThreshold = 85

    expect(hasAdvancedPngtuberConfig(state)).toBe(false)
  })

  it('detects non-default channel, multi-expression, accessories, shout image, hotkeys and advanced fields', () => {
    const base = () => structuredClone(DEFAULT_PNGTUBER_STATE)

    expect(hasAdvancedPngtuberConfig(base(), 'sub')).toBe(true)

    const multiExpr = base()
    multiExpr.expressions.push(createExpression('开心', 'happy'))
    expect(hasAdvancedPngtuberConfig(multiExpr)).toBe(true)

    const withAccessory = base()
    withAccessory.expressions[0].accessories.push({
      id: 'hat',
      name: '帽子',
      image: 'https://example.com/hat.png',
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      visible: 'always',
      front: true,
    })
    expect(hasAdvancedPngtuberConfig(withAccessory)).toBe(true)

    const withShout = base()
    withShout.expressions[0].shoutImage = 'https://example.com/shout.png'
    expect(hasAdvancedPngtuberConfig(withShout)).toBe(true)

    const withHotkey = base()
    withHotkey.expressions[0].hotkey = 'KeyA'
    expect(hasAdvancedPngtuberConfig(withHotkey)).toBe(true)

    const withCanvas = base()
    withCanvas.canvasWidth = 600
    expect(hasAdvancedPngtuberConfig(withCanvas)).toBe(true)

    const withGain = base()
    withGain.gain = 1.5
    expect(hasAdvancedPngtuberConfig(withGain)).toBe(true)

    const withCustomClose = base()
    withCustomClose.threshold = 30
    withCustomClose.closeThreshold = 5
    expect(hasAdvancedPngtuberConfig(withCustomClose)).toBe(true)
  })
})
