import { wcagContrast } from '@/shared/config/theme/culori'
import { describe, expect, it } from 'vitest'

import { parseRgb } from '@/shared/config/theme/contrast'

import { buttonAppearanceClass, buttonAppearanceStyle, normalizeButtonAppearance } from '../buttonAppearance'
import { normalizeTextAppearance, textAppearanceClass } from '../textAppearance'

describe('buttonAppearance', () => {
  it('defaults to default/solid/md/default/none and preserves custom colors', () => {
    const defaults = normalizeButtonAppearance({})
    expect(defaults.type).toBe('default')
    expect(defaults.variant).toBe('solid')
    expect(buttonAppearanceClass(defaults)).toContain('vtsuru-btn--type-default')
    expect(buttonAppearanceClass(defaults)).toContain('vtsuru-btn--variant-solid')

    const appearance = normalizeButtonAppearance({
      type: 'primary',
      variant: 'ghost',
      color: '#ff6688aa',
      textColor: '#ffffff',
      borderColor: '#112233',
      borderWidth: 2,
      opacity: 0.8,
      effect: 'pulse',
      effectIntensity: 'high',
      size: 'lg',
      radius: 'pill',
    })

    expect(appearance.type).toBe('primary')
    expect(appearance.variant).toBe('ghost')
    expect(appearance.size).toBe('lg')
    expect(appearance.radius).toBe('pill')
    expect(appearance.color).toBe('#ff6688aa')
    expect(appearance.textColor).toBe('#ffffff')
    expect(appearance.borderColor).toBe('#112233')
    expect(appearance.borderWidth).toBe(2)
    expect(appearance.opacity).toBe(0.8)
    expect(appearance.effect).toBe('pulse')
    expect(appearance.effectIntensity).toBe('high')

    const classes = buttonAppearanceClass(appearance, true)
    expect(classes).toContain('vtsuru-btn--type-primary')
    expect(classes).toContain('vtsuru-btn--variant-ghost')
    expect(classes).toContain('vtsuru-btn--custom')
    expect(classes).toContain('vtsuru-btn--effect-pulse')
    expect(classes).toContain('vtsuru-btn--bordered')
    expect(classes).toContain('vtsuru-btn--full')
    expect(classes).toContain('vtsuru-btn--size-lg')

    const style = buttonAppearanceStyle(appearance)
    expect(style.width).toBeUndefined()
    expect(style['--btn-bg']).toBe('#ff6688aa')
    expect(style['--btn-fg']).toBe('#ffffff')
    expect(style['--btn-opacity']).toBe('0.8')
  })

  it('derives readable foreground when custom color is set without textColor', () => {
    const lightBgStyle = buttonAppearanceStyle(normalizeButtonAppearance({ color: '#a3cff6' }))
    expect(wcagContrast(parseRgb(lightBgStyle['--btn-fg'])!, parseRgb('#a3cff6')!)).toBeGreaterThanOrEqual(4.5)

    const darkBgStyle = buttonAppearanceStyle(normalizeButtonAppearance({ color: '#18181b' }))
    expect(wcagContrast(parseRgb(darkBgStyle['--btn-fg'])!, parseRgb('#18181b')!)).toBeGreaterThanOrEqual(4.5)
  })

  it('ignores invalid colors and clamps opacity', () => {
    const appearance = normalizeButtonAppearance({
      type: 'unknown',
      variant: 'unknown',
      color: 'red',
      opacity: 2,
      borderWidth: 99,
    })
    expect(appearance.type).toBe('default')
    expect(appearance.variant).toBe('solid')
    expect(appearance.color).toBeUndefined()
    expect(appearance.opacity).toBe(1)
    expect(appearance.borderWidth).toBe(8)
  })
})

describe('textAppearance', () => {
  it('normalizes text effects', () => {
    const appearance = normalizeTextAppearance({ textEffect: 'rainbow', effectIntensity: 'low' })
    expect(appearance.effect).toBe('rainbow')
    expect(appearance.effectIntensity).toBe('low')
    expect(textAppearanceClass(appearance)).toEqual([
      'vtsuru-text-fx',
      'vtsuru-text-fx--rainbow',
      'vtsuru-text-fx--intensity-low',
    ])
  })
})
