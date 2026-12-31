// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { wcagContrast } from '@/shared/config/theme/culori'
import { describe, expect, it } from 'vitest'

import { compositeOpaque, ensureTextContrast, parseRgb } from '@/shared/config/theme/contrast'

import { getUserPageThemeCssVars, resolveGlobalUserPageBackground } from '../background'
import BlockCard from '../block/BlockCard.vue'
import { isUserPageColorDark, resolveUserPageTextPalette } from '../theme'
import { resolveGlobalUserPageTheme, resolveUserPageRadiusTokens } from '../themeConfig'
import type { UserPagesSettings } from '../types'

/** 用户页暗色表面（无壁纸默认暗色卡片/画布） */
const DARK_SURFACE = 'rgb(24, 24, 27)'
const LIGHT_SURFACE = 'rgb(255, 255, 255)'

function sameColor(a: string, b: string) {
  const left = parseRgb(a)
  const right = parseRgb(b)
  expect(left).toBeDefined()
  expect(right).toBeDefined()
  return Math.abs(left!.r - right!.r) < 0.01 && Math.abs(left!.g - right!.g) < 0.01 && Math.abs(left!.b - right!.b) < 0.01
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
    expect(contrast(vars, '--vtsuru-page-primary', 'rgb(255, 210, 210)')).toBeGreaterThanOrEqual(4.5)
  })

  it('浅底黑字加浅蓝主色（/@GBBER 类配置）在暗色与亮色模式下均保持高对比且保真主色', () => {
    const gbberTheme = {
      backgroundColor: '#ffffff',
      textColor: '#030303',
      primaryColor: '#a3cff6',
      radius: 28,
      spacing: 'compact',
    }

    const darkVars = getUserPageThemeCssVars(gbberTheme, true)
    expect(isUserPageColorDark(darkVars['--background'])).toBe(true)
    expect(contrast(darkVars, '--foreground', darkVars['--card'])).toBeGreaterThanOrEqual(10)
    expect(contrast(darkVars, '--vtsuru-page-text', darkVars['--background'])).toBeGreaterThanOrEqual(10)
    expect(sameColor(darkVars['--primary'], '#a3cff6')).toBe(true)
    expect(sameColor(darkVars['--vtsuru-primary-fill'], '#a3cff6')).toBe(true)
    expect(
      wcagContrast(parseRgb(darkVars['--vtsuru-primary-fill-foreground'])!, parseRgb(darkVars['--vtsuru-primary-fill'])!),
    ).toBeGreaterThanOrEqual(10)

    const lightVars = getUserPageThemeCssVars(gbberTheme, false)
    expect(sameColor(lightVars['--background'], '#ffffff')).toBe(true)
    expect(sameColor(lightVars['--foreground'], '#030303')).toBe(true)
    expect(sameColor(lightVars['--vtsuru-page-text'], '#030303')).toBe(true)
    expect(contrast(lightVars, '--primary', LIGHT_SURFACE)).toBeGreaterThanOrEqual(4.5)
    const lightPrimary = parseRgb(lightVars['--primary'])!
    expect(lightPrimary.b).toBeGreaterThan(lightPrimary.g)
    expect(lightPrimary.g).toBeGreaterThan(lightPrimary.r)
    expect(sameColor(lightVars['--vtsuru-primary-fill'], '#a3cff6')).toBe(true)
    expect(
      wcagContrast(parseRgb(lightVars['--vtsuru-primary-fill-foreground'])!, parseRgb(lightVars['--vtsuru-primary-fill'])!),
    ).toBeGreaterThanOrEqual(10)
  })

  it('自定义背景色在无壁纸时实色呈现、有壁纸时保持磨砂半透明且不洗掉色相', () => {
    const lightSolid = getUserPageThemeCssVars({ backgroundColor: '#fff1f5' }, false)
    const bgSolid = parseRgb(lightSolid['--background'])
    const popoverSolid = parseRgb(lightSolid['--popover'])

    expect(bgSolid).toBeDefined()
    expect(sameColor(lightSolid['--background'], '#fff1f5')).toBe(true)
    expect(bgSolid!.alpha ?? 1).toBeCloseTo(1, 2)
    expect(popoverSolid).toBeDefined()
    expect(sameColor(lightSolid['--popover'], '#fff1f5')).toBe(true)
    expect(popoverSolid!.alpha).toBeGreaterThanOrEqual(0.92)

    const lightGlass = getUserPageThemeCssVars({ backgroundColor: '#fff1f5' }, false, undefined, {
      hasPageBackground: true,
    })
    const bgGlass = parseRgb(lightGlass['--background'])
    expect(bgGlass).toBeDefined()
    expect(sameColor(lightGlass['--background'], '#fff1f5')).toBe(true)
    expect(bgGlass!.alpha).toBeCloseTo(0.52, 2)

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

  it('低透明卡片遇反极性壁纸时 --popover-foreground 与 --secondary/--muted 仍保持高对比', () => {
    const scenarios = [
      { isDark: false, canvas: '#000000' },
      { isDark: true, canvas: '#ffffff' },
    ]

    for (const { isDark, canvas } of scenarios) {
      const vars = getUserPageThemeCssVars({ surfaceOpacity: 15 }, isDark, canvas, { hasPageBackground: true })
      const backdrop = parseRgb(canvas)!

      const popoverBg = compositeOpaque(parseRgb(vars['--popover'])!, backdrop)
      const popoverFg = parseRgb(vars['--popover-foreground'])!
      expect(wcagContrast(popoverFg, popoverBg)).toBeGreaterThanOrEqual(4.5)

      const secondaryBg = compositeOpaque(parseRgb(vars['--secondary'])!, backdrop)
      const secondaryFg = parseRgb(vars['--secondary-foreground'])!
      expect(wcagContrast(secondaryFg, secondaryBg)).toBeGreaterThanOrEqual(4.5)

      const mutedBg = compositeOpaque(parseRgb(vars['--muted'])!, backdrop)
      const mutedFg = parseRgb(vars['--muted-foreground'])!
      expect(wcagContrast(mutedFg, mutedBg)).toBeGreaterThanOrEqual(4.5)
    }

    // 临界对比度文字色（如白底 #767676）在向文字色偏移的 --secondary / --accent 上仍须 >= 4.5
    const edgeLight = getUserPageThemeCssVars({ backgroundColor: '#ffffff', textColor: '#767676' }, false)
    const edgeLightSecondaryBg = compositeOpaque(parseRgb(edgeLight['--secondary'])!, parseRgb('#ffffff')!)
    expect(wcagContrast(parseRgb(edgeLight['--secondary-foreground'])!, edgeLightSecondaryBg)).toBeGreaterThanOrEqual(
      4.5,
    )
    expect(wcagContrast(parseRgb(edgeLight['--accent-foreground'])!, edgeLightSecondaryBg)).toBeGreaterThanOrEqual(4.5)

    const edgeDark = getUserPageThemeCssVars({ backgroundColor: '#18181b', textColor: '#858585' }, true)
    const edgeDarkSecondaryBg = compositeOpaque(parseRgb(edgeDark['--secondary'])!, parseRgb('#18181b')!)
    expect(wcagContrast(parseRgb(edgeDark['--secondary-foreground'])!, edgeDarkSecondaryBg)).toBeGreaterThanOrEqual(4.5)
  })

  it('8-bit RGB 量化后确保正文与次级文字对比度不跌破 4.5', () => {
    const white = parseRgb('#ffffff')!
    const dark = parseRgb('#18181b')!

    for (const [input, surface, isDark] of [
      ['#777777', white, false],
      ['#888888', white, false],
      ['#666666', dark, true],
      ['#737373', dark, true],
    ] as const) {
      const resolved = ensureTextContrast(input, surface, isDark)
      expect(wcagContrast(parseRgb(resolved.color)!, surface)).toBeGreaterThanOrEqual(4.5)
    }

    for (const [textColor, surfaceStr, isDark] of [
      ['#000000', '#ffffff', false],
      ['#ffffff', '#18181b', true],
      ['#3b82f6', '#ffffff', false],
    ] as const) {
      const surface = parseRgb(surfaceStr)!
      const palette = resolveUserPageTextPalette({ textColor }, isDark, surfaceStr)
      expect(wcagContrast(parseRgb(palette.color)!, surface)).toBeGreaterThanOrEqual(4.5)
      expect(wcagContrast(parseRgb(palette.muted)!, surface)).toBeGreaterThanOrEqual(4.5)
      expect(wcagContrast(parseRgb(palette.subtle)!, surface)).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('全站主题继承与无底卡片文字映射', () => {
  it('resolveGlobalUserPageTheme 完整继承旧版 home.block.theme 且优先使用显式 settings.theme', () => {
    const legacySettings = {
      version: 2,
      background: { pageBackgroundType: 'none' },
      home: {
        mode: 'block',
        block: {
          version: 1,
          blocks: [],
          theme: {
            radius: 28,
            spacing: 'compact',
            textColor: '#030303',
            primaryColor: '#a3cff6',
            backgroundColor: '#ffffff',
            pageThemeMode: 'light',
            pageBackgroundType: 'color',
            pageBackgroundColor: '#ff0000',
          },
        },
      },
    } as unknown as UserPagesSettings

    expect(resolveGlobalUserPageTheme(legacySettings)).toEqual({
      radius: 28,
      spacing: 'compact',
      textColor: '#030303',
      primaryColor: '#a3cff6',
      backgroundColor: '#ffffff',
      pageThemeMode: 'light',
    })
    // 显式 settings.background.pageBackgroundType='none' 不被旧版 home.block.theme 背景覆盖
    expect(resolveGlobalUserPageBackground(legacySettings)).toBeNull()

    const overriddenSettings: UserPagesSettings = {
      ...legacySettings,
      theme: {
        primaryColor: '#ec4899',
        pageThemeMode: 'dark',
      },
    }
    expect(resolveGlobalUserPageTheme(overriddenSettings)).toMatchObject({
      primaryColor: '#ec4899',
      pageThemeMode: 'dark',
      backgroundColor: '#ffffff',
      radius: 28,
    })
  })

  it('无底 BlockCard 将前景与主色映射为画布变量且不覆写 --card-foreground', () => {
    const wrapper = mount(BlockCard, {
      props: { framed: false, backgrounded: false },
      slots: { default: '<span>hello</span>' },
    })
    const style = wrapper.element.getAttribute('style') ?? ''
    expect(style).toContain('--foreground: var(--vtsuru-page-text)')
    expect(style).toContain('--muted-foreground: var(--vtsuru-page-text-muted)')
    expect(style).toContain('--primary: var(--vtsuru-page-primary)')
    expect(style).not.toContain('--card-foreground')
    wrapper.unmount()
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
