import { wcagContrast } from '@/shared/config/theme/culori'
import { describe, expect, it } from 'vitest'

import { parseRgb } from '@/shared/config/theme/contrast'

import { getUserPageThemeCssVars } from '../background'
import { resolveUserPageRadiusTokens } from '../themeConfig'

/** 用户页暗色表面（surfaceOpacity 默认 70% 叠在 #09090b 画布上） */
const DARK_SURFACE = 'rgb(24, 24, 27)'
const LIGHT_SURFACE = 'rgb(255, 255, 255)'

function sameColor(a: string, b: string) {
  const left = parseRgb(a)
  const right = parseRgb(b)
  expect(left).toBeDefined()
  expect(right).toBeDefined()
  return Math.abs(left!.r - right!.r) < 1 && Math.abs(left!.g - right!.g) < 1 && Math.abs(left!.b - right!.b) < 1
}

function contrast(vars: Record<string, string>, key: string, surface: string) {
  const fg = parseRgb(vars[key])
  const bg = parseRgb(surface)
  expect(fg, `${key} 无法解析`).toBeDefined()
  return wcagContrast(fg!, bg!)
}

describe('getUserPageThemeCssVars 主色', () => {
  it('暗色模式下把用户黑色主色修正为可读主色', () => {
    const vars = getUserPageThemeCssVars({ primaryColor: '#000000' }, true)

    expect(contrast(vars, '--primary', DARK_SURFACE)).toBeGreaterThanOrEqual(4.5)
    expect(sameColor(vars['--brand'], vars['--primary'])).toBe(true)
  })

  it('暗色模式下不改动仍然可读的主色', () => {
    const vars = getUserPageThemeCssVars({ primaryColor: '#4ea1ff' }, true)

    expect(sameColor(vars['--primary'], '#4ea1ff')).toBe(true)
  })

  it('亮色模式下黑色主色保持原样', () => {
    const vars = getUserPageThemeCssVars({ primaryColor: '#000000' }, false)

    expect(sameColor(vars['--primary'], '#000000')).toBe(true)
    expect(contrast(vars, '--primary', LIGHT_SURFACE)).toBeGreaterThanOrEqual(4.5)
  })

  it('主色前景与主色底保持可读对比度', () => {
    const light = getUserPageThemeCssVars({}, false)
    const dark = getUserPageThemeCssVars({}, true)

    expect(
      wcagContrast(parseRgb(light['--primary-foreground'])!, parseRgb(light['--primary'])!),
    ).toBeGreaterThanOrEqual(4.5)
    expect(wcagContrast(parseRgb(dark['--primary-foreground'])!, parseRgb(dark['--primary'])!)).toBeGreaterThanOrEqual(
      4.5,
    )
  })

  it('浅色画布在暗色主题下让铺在背景上的文字用深色', () => {
    const vars = getUserPageThemeCssVars({}, true, 'rgb(255, 210, 210)')

    expect(vars['--vtsuru-page-text']).not.toBe(vars['--foreground'])
    expect(contrast(vars, '--vtsuru-page-text', 'rgb(255, 210, 210)')).toBeGreaterThanOrEqual(4.5)
  })

  it('自定义背景色透传给控件 --background 与浮层 --popover 而不被混白洗掉', () => {
    const lightVars = getUserPageThemeCssVars({ backgroundColor: '#fff1f5' }, false)
    const bgLight = parseRgb(lightVars['--background'])
    const popoverLight = parseRgb(lightVars['--popover'])

    expect(bgLight).toBeDefined()
    expect(sameColor(lightVars['--background'], '#fff1f5')).toBe(true)
    expect(bgLight!.alpha).toBeCloseTo(0.52, 2)
    expect(popoverLight).toBeDefined()
    expect(sameColor(lightVars['--popover'], '#fff1f5')).toBe(true)
    expect(popoverLight!.alpha).toBeGreaterThanOrEqual(0.92)

    const darkVars = getUserPageThemeCssVars({ backgroundColor: '#1e1b2e' }, true)
    expect(sameColor(darkVars['--background'], '#1e1b2e')).toBe(true)
    expect(sameColor(darkVars['--popover'], '#1e1b2e')).toBe(true)
  })

  it('次级按钮 --secondary 在亮暗默认及自定义背景色下均与 --popover 拉开清晰色阶', () => {
    const cases = [
      getUserPageThemeCssVars({}, false),
      getUserPageThemeCssVars({}, true),
      getUserPageThemeCssVars({ backgroundColor: '#fff1f5' }, false),
      getUserPageThemeCssVars({ backgroundColor: '#1e1b2e' }, true),
    ]

    for (const vars of cases) {
      const secondary = parseRgb(vars['--secondary'])
      const popover = parseRgb(vars['--popover'])
      expect(secondary).toBeDefined()
      expect(popover).toBeDefined()
      const maxChannelDelta = Math.max(
        Math.abs(secondary!.r - popover!.r),
        Math.abs(secondary!.g - popover!.g),
        Math.abs(secondary!.b - popover!.b),
      )
      expect(maxChannelDelta).toBeGreaterThanOrEqual(0.08)
    }
  })
})

describe('用户页多级圆角派生', () => {
  it('在 0–32px 全区间保持单调递减层级且控制小元件与控件上限', () => {
    for (const spacing of [10, 16, 20]) {
      let prev = resolveUserPageRadiusTokens(0, spacing)
      expect(prev).toEqual({ surface: 0, inner: 0, control: 0, small: 0 })

      for (let r = 1; r <= 32; r++) {
        const curr = resolveUserPageRadiusTokens(r, spacing)
        expect(curr.surface).toBe(r)
        expect(curr.surface).toBeGreaterThanOrEqual(curr.inner)
        expect(curr.inner).toBeGreaterThanOrEqual(curr.control)
        expect(curr.control).toBeGreaterThanOrEqual(curr.small)
        expect(curr.inner).toBeGreaterThanOrEqual(prev.inner)
        expect(curr.control).toBeGreaterThanOrEqual(prev.control)
        expect(curr.small).toBeGreaterThanOrEqual(prev.small)
        expect(curr.control).toBeLessThanOrEqual(12)
        expect(curr.small).toBeLessThanOrEqual(5)
        prev = curr
      }
    }
  })

  it('32px 大圆角配合 relaxed 间距导出同心内层圆角且不拍平小圆角', () => {
    const vars = getUserPageThemeCssVars({ radius: 32, spacing: 'relaxed' }, false)
    expect(vars['--radius']).toBe('32px')
    expect(vars['--radius-inner']).toBe('12px')
    expect(vars['--radius-control']).toBe('12px')
    expect(vars['--radius-small']).toBe('5px')

    const sharpVars = getUserPageThemeCssVars({ radius: 0 }, false)
    expect(sharpVars['--radius']).toBe('0px')
    expect(sharpVars['--radius-inner']).toBe('0px')
    expect(sharpVars['--radius-control']).toBe('0px')
    expect(sharpVars['--radius-small']).toBe('0px')

    expect(resolveUserPageRadiusTokens(0.4, 16)).toEqual({
      surface: 0.4,
      inner: 0.4,
      control: 0.4,
      small: 0.4,
    })
  })
})
