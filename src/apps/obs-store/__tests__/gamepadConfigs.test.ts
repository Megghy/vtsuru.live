import { describe, expect, it } from 'vitest'

import {
  controllerBodies,
  GAMEPAD_RENDER_STYLE_OPTIONS,
  GAMEPAD_STICK_INDICATOR_OPTIONS,
  gamepadConfigs,
  resolveGamepadBody,
} from '../data/gamepadConfigs'

describe('gamepadConfigs 配置完整性测试', () => {
  const types = ['xbox', 'ps', 'nintendo'] as const

  it('所有手柄类型都应具备名称、默认模型、默认外观与肩键/扳机标签', () => {
    for (const type of types) {
      const config = gamepadConfigs[type]
      expect(config).toBeDefined()
      expect(config.name).toBeTruthy()
      expect(config.defaultModelId).toBeTruthy()
      expect(config.defaultBodyId).toBeTruthy()
      expect(config.aspectRatio).toMatch(/\d+(\.\d+)?\s*\/\s*\d+(\.\d+)?/)
      expect(config.triggerLabels).toHaveLength(2)
      expect(config.bumperLabels).toHaveLength(2)
    }
  })

  it('所有手柄外观主题都应具备合法模型、色板与丝印配置', () => {
    for (const type of types) {
      const bodies = controllerBodies[type]
      expect(Array.isArray(bodies)).toBe(true)
      expect(bodies.length).toBeGreaterThanOrEqual(1)

      for (const body of bodies) {
        expect(body.id).toBeTruthy()
        expect(body.name).toBeTruthy()
        expect(body.modelId).toBeTruthy()
        expect(body.palette.topShell).toMatch(/^#[0-9a-f]{6}$/i)
        expect(body.palette.defaultAccent).toMatch(/^#[0-9a-f]{6}$/i)
        expect(body.palette.triggerAccent).toMatch(/^#[0-9a-f]{6}$/i)
        expect(Object.keys(body.palette.glyphs).length).toBeGreaterThanOrEqual(4)
      }
    }
  })

  it('应向后兼容旧版 bodyId 别名并保留 PS4 机型映射', () => {
    expect(resolveGamepadBody('xbox', 'xb1-black').id).toBe('xsx-black')
    expect(resolveGamepadBody('ps', 'ps4-front').id).toBe('ps4-v2-black')
    const ps4Red = resolveGamepadBody('ps', 'ps4-v2-red')
    expect(ps4Red.id).toBe('ps4-v2-red')
    expect(ps4Red.modelId).toBe('dualshock4')
    expect(resolveGamepadBody('nintendo', 'unknown-id').id).toBe('switch-pro')
  })

  it('应提供四种渲染风格与四种摇杆方向指示选项', () => {
    expect(GAMEPAD_RENDER_STYLE_OPTIONS.map((o) => o.value)).toEqual(['flat', 'matte', 'cel', 'wireframe'])
    expect(GAMEPAD_STICK_INDICATOR_OPTIONS.map((o) => o.value)).toEqual(['both', 'tint', 'arc', 'none'])
  })
})
