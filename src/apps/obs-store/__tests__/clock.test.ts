import { describe, expect, it } from 'vitest'

import {
  MILLISECOND_SUPPORTED_THEMES,
  resolveClockBgCss,
  TRANSPARENT_CLOCK_THEMES,
} from '../components/clock/clockPresentation'
import { CLOCK_THEME_PRESETS, DEFAULT_CLOCK_STATE } from '../components/clock/types'
import { clockComponent } from '../registry/items/clock'

describe('OBS Clock & Timer Component', () => {
  describe('默认状态与类型契约', () => {
    it('DEFAULT_CLOCK_STATE 应具备合法的初始字段', () => {
      expect(DEFAULT_CLOCK_STATE.mode).toBe('clock')
      expect(DEFAULT_CLOCK_STATE.theme).toBe('casio')
      expect(DEFAULT_CLOCK_STATE.is24Hour).toBe(true)
      expect(DEFAULT_CLOCK_STATE.showSeconds).toBe(true)
      expect(DEFAULT_CLOCK_STATE.countdownDuration).toBeGreaterThan(0)
      expect(DEFAULT_CLOCK_STATE.timerRunning).toBe(false)
      expect(DEFAULT_CLOCK_STATE.bgOpacity).toBeGreaterThanOrEqual(0)
    })

    it('预设清单应包含 13 种完全不同的物理形态风格', () => {
      expect(CLOCK_THEME_PRESETS.length).toBe(13)
      const themeIds = CLOCK_THEME_PRESETS.map((p) => p.id)
      expect(themeIds).toContain('casio')
      expect(themeIds).toContain('flip')
      expect(themeIds).toContain('swiss')
      expect(themeIds).toContain('vintage')
      expect(themeIds).toContain('dotmatrix')
      expect(themeIds).toContain('calculator')
      expect(themeIds).toContain('nixie')
      expect(themeIds).toContain('tactical')
      expect(themeIds).toContain('pill')
      expect(themeIds).toContain('minimal')
      expect(themeIds).toContain('cute')
      expect(themeIds).toContain('fresh')
      expect(themeIds).toContain('pixel')

      for (const preset of CLOCK_THEME_PRESETS) {
        expect(preset.name).toBeTruthy()
        expect(preset.archetype).toBeTruthy()
        expect(preset.description).toBeTruthy()
        expect(preset.tag).toBeTruthy()
      }
    })
  })

  describe('背景色合成与主题能力常量', () => {
    it('resolveClockBgCss 应正确合成自定义 hex/rgb 背景与透明度', () => {
      expect(resolveClockBgCss('#ff0000', 50, '#000000')).toBe('rgba(255, 0, 0, 0.5)')
      expect(resolveClockBgCss('#0f0', 100, '#000000')).toBe('rgba(0, 255, 0, 1)')
      expect(resolveClockBgCss('rgb(10, 20, 30)', 80, '#000000')).toBe('rgba(10, 20, 30, 0.8)')
      expect(resolveClockBgCss('', 90, '#1e2024')).toBe('rgba(30, 32, 36, 0.9)')
      expect(resolveClockBgCss('rebeccapurple', 40, '#000000')).toBe('color-mix(in srgb, rebeccapurple 40%, transparent)')
    })

    it('应仅对支持毫秒与纯透明的主题声明对应集合', () => {
      expect([...MILLISECOND_SUPPORTED_THEMES].toSorted()).toEqual(['casio', 'minimal', 'tactical'])
      expect([...TRANSPARENT_CLOCK_THEMES].toSorted()).toEqual(['minimal', 'vintage'])
    })
  })

  describe('注册表元数据契约', () => {
    it('clockComponent 状态应为 ready 并包含完整路由与管理端组件', () => {
      expect(clockComponent.id).toBe('clock')
      expect(clockComponent.status).toBe('ready')
      expect(clockComponent.obsPath).toBe('/obs-store/clock')
      expect(clockComponent.managePath).toBe('/manage/obs-store?component=clock')
      expect(typeof clockComponent.manageComponent).toBe('function')
      expect(clockComponent.features.length).toBeGreaterThan(0)
    })
  })
})
