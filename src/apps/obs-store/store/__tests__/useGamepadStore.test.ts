import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  applyAxisDeadzone,
  applyRadialDeadzone,
  clampStickAxes,
  createInitialNormalizedState,
  detectGamepadTypeFromId,
  STANDARD_BUTTON_MAP,
  useGamepadStore,
} from '../useGamepadStore'

function createMockGamepad(options: {
  index: number
  id?: string
  connected?: boolean
  buttonCount?: number
  pressedIndices?: Record<number, number>
  axes?: number[]
}): Gamepad {
  const buttons = Array.from({ length: options.buttonCount ?? 18 }, (_, i) => {
    const val = options.pressedIndices?.[i] ?? 0
    return { pressed: val > 0, touched: val > 0, value: val } as GamepadButton
  })
  return {
    id: options.id ?? 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',
    index: options.index,
    connected: options.connected ?? true,
    mapping: 'standard',
    axes: options.axes ?? [0, 0, 0, 0],
    buttons,
    timestamp: 0,
    hapticActuators: [],
    vibrationActuator: null,
  } as unknown as Gamepad
}

describe('useGamepadStore 算法与状态测试', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('applyAxisDeadzone 死区计算', () => {
    it('在死区阈值内应过滤为 0', () => {
      expect(applyAxisDeadzone(0, 0.08)).toBe(0)
      expect(applyAxisDeadzone(0.05, 0.08)).toBe(0)
      expect(applyAxisDeadzone(-0.07, 0.08)).toBe(0)
    })

    it('超出死区阈值后应线性平滑输出至 1', () => {
      expect(applyAxisDeadzone(1.0, 0.08)).toBeCloseTo(1.0, 5)
      expect(applyAxisDeadzone(-1.0, 0.08)).toBeCloseTo(-1.0, 5)
      const mid = applyAxisDeadzone(0.54, 0.08)
      expect(mid).toBeGreaterThan(0)
      expect(mid).toBeLessThan(1)
    })
  })

  describe('applyRadialDeadzone 圆形径向死区', () => {
    it('向量模长在死区内时双轴归零', () => {
      expect(applyRadialDeadzone(0.04, 0.04, 0.08)).toEqual({ x: 0, y: 0 })
    })

    it('斜向微偏移超出死区后保持精确方向角且无十字吸附', () => {
      const res = applyRadialDeadzone(0.5, 0.03, 0.08)
      expect(res.x).toBeGreaterThan(0)
      // 传统方形死区会把 0.03 强行截断为 0，径向死区应保留方向分量
      expect(res.y).toBeGreaterThan(0)
      expect(res.y / res.x).toBeCloseTo(0.03 / 0.5, 5)
    })

    it('超出单位圆时限幅在半径 1 内', () => {
      const res = applyRadialDeadzone(1, 1, 0.08)
      expect(Math.hypot(res.x, res.y)).toBeCloseTo(1, 5)
    })
  })

  describe('clampStickAxes 圆周限幅', () => {
    it('模长小于等于 1 时保持原样', () => {
      const res = clampStickAxes(0.5, 0.5)
      expect(res.x).toBe(0.5)
      expect(res.y).toBe(0.5)
    })

    it('模长大于 1 时归一化至单位圆内', () => {
      const res = clampStickAxes(1.0, 1.0)
      expect(Math.hypot(res.x, res.y)).toBeCloseTo(1.0, 5)
      expect(res.x).toBeCloseTo(Math.SQRT1_2, 5)
      expect(res.y).toBeCloseTo(Math.SQRT1_2, 5)
    })
  })

  describe('detectGamepadTypeFromId 型号自动识别', () => {
    it('能够识别 PS5 / PS4 / Nintendo / Xbox 设备 ID 且不把 Xbox Wireless Controller 误判为 PS', () => {
      expect(detectGamepadTypeFromId('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe('ps')
      expect(detectGamepadTypeFromId('Wireless Controller (Vendor: 054c Product: 09cc)')).toBe('ps')
      expect(detectGamepadTypeFromId('Nintendo Switch Pro Controller (Vendor: 057e Product: 2009)')).toBe('nintendo')
      expect(detectGamepadTypeFromId('Wireless Controller (Vendor: 057e Product: 2009)')).toBe('nintendo')
      expect(detectGamepadTypeFromId('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBe('xbox')
      expect(detectGamepadTypeFromId('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)')).toBe('xbox')
      expect(detectGamepadTypeFromId('Microsoft Wireless Controller (045e)')).toBe('xbox')
    })
  })

  describe('标准按键映射完整性', () => {
    it('应包含主要的标准游戏按键', () => {
      expect(STANDARD_BUTTON_MAP[0]).toBe('ACTION_DOWN')
      expect(STANDARD_BUTTON_MAP[1]).toBe('ACTION_RIGHT')
      expect(STANDARD_BUTTON_MAP[2]).toBe('ACTION_LEFT')
      expect(STANDARD_BUTTON_MAP[3]).toBe('ACTION_UP')
      expect(STANDARD_BUTTON_MAP[6]).toBe('LEFT_SHOULDER_2')
      expect(STANDARD_BUTTON_MAP[7]).toBe('RIGHT_SHOULDER_2')
      expect(STANDARD_BUTTON_MAP[10]).toBe('LEFT_STICK_PRESS')
      expect(STANDARD_BUTTON_MAP[11]).toBe('RIGHT_STICK_PRESS')
    })
  })

  describe('Store 模拟、交互测试与状态重置', () => {
    it('初始状态所有按键和摇杆均为零', () => {
      const store = useGamepadStore()
      expect(store.normalizedGamepadState.buttons.ACTION_DOWN.pressed).toBe(false)
      expect(store.normalizedGamepadState.buttons.ACTION_DOWN.value).toBe(0)
      expect(store.normalizedGamepadState.sticks.LEFT_STICK.x).toBe(0)
      expect(store.normalizedGamepadState.sticks.LEFT_STICK.y).toBe(0)
    })

    it('手动模拟单个按键、摇杆与交互测试态切换', () => {
      const store = useGamepadStore()
      store.setInteractiveTesting(true)
      expect(store.isGamepadConnected).toBe(true)

      store.simulateButton('ACTION_DOWN', true, 1)
      expect(store.normalizedGamepadState.buttons.ACTION_DOWN.pressed).toBe(true)
      expect(store.normalizedGamepadState.buttons.ACTION_DOWN.value).toBe(1)

      store.simulateStick('LEFT_STICK', 0.8, -0.6)
      expect(store.normalizedGamepadState.sticks.LEFT_STICK.x).toBeCloseTo(0.8, 5)
      expect(store.normalizedGamepadState.sticks.LEFT_STICK.y).toBeCloseTo(-0.6, 5)

      store.setInteractiveTesting(false)
      expect(store.normalizedGamepadState.buttons.ACTION_DOWN.pressed).toBe(false)
      expect(store.normalizedGamepadState.sticks.LEFT_STICK.x).toBe(0)
    })

    it('启动与停止模拟演示模式', () => {
      const store = useGamepadStore()
      store.startSimulation()
      expect(store.isSimulating).toBe(true)
      expect(store.isGamepadConnected).toBe(true)

      store.stopSimulation()
      expect(store.isSimulating).toBe(false)
    })

    it('切到更少按键设备或拔出最后一台手柄时应清零残余按键状态', () => {
      const store = useGamepadStore()
      const padFull = createMockGamepad({
        index: 0,
        buttonCount: 19,
        pressedIndices: { 0: 1, 17: 1, 18: 1 },
      })
      const padShort = createMockGamepad({
        index: 0,
        buttonCount: 12,
        pressedIndices: { 1: 1 },
      })

      let currentPads: (Gamepad | null)[] = [padFull]
      Object.defineProperty(navigator, 'getGamepads', {
        configurable: true,
        value: () => currentPads,
      })

      store.pollHardwareGamepads()
      expect(store.normalizedGamepadState.buttons.PS_TOUCHPAD.pressed).toBe(true)
      expect(store.normalizedGamepadState.buttons.NINTENDO_CAPTURE.pressed).toBe(true)

      currentPads = [padShort]
      store.pollHardwareGamepads()
      expect(store.normalizedGamepadState.buttons.ACTION_RIGHT.pressed).toBe(true)
      expect(store.normalizedGamepadState.buttons.ACTION_DOWN.pressed).toBe(false)
      expect(store.normalizedGamepadState.buttons.PS_TOUCHPAD.pressed).toBe(false)
      expect(store.normalizedGamepadState.buttons.NINTENDO_CAPTURE.pressed).toBe(false)

      // 拔出最后一台手柄后应彻底清零
      currentPads = [null]
      store.pollHardwareGamepads()
      expect(store.activeGamepadIndex).toBeNull()
      expect(store.normalizedGamepadState.buttons.ACTION_RIGHT.pressed).toBe(false)
    })

    it('支持多显示实例按独立 deadzone 与指定 gamepadIndex 采样，并兼容晚连接与重连恢复', () => {
      const store = useGamepadStore()
      const pad0 = createMockGamepad({
        index: 0,
        axes: [0.15, 0, 0, 0],
        pressedIndices: { 0: 1 },
      })
      const pad1 = createMockGamepad({
        index: 1,
        id: 'DualSense Wireless Controller (054c)',
        axes: [0.8, 0, 0, 0],
        pressedIndices: { 3: 1 },
      })

      let currentPads: (Gamepad | null)[] = [pad0, null]
      Object.defineProperty(navigator, 'getGamepads', {
        configurable: true,
        value: () => currentPads,
      })

      // 先锁定尚未连接的 1 号槽位
      store.selectGamepad(1)
      store.pollHardwareGamepads()
      expect(store.activeGamepadIndex).toBeNull()

      // 实例 A 读 0 号手柄低死区，实例 B 读 0 号手柄高死区，实例 C 读尚未连接的 1 号手柄
      const stateA = createInitialNormalizedState()
      const stateB = createInitialNormalizedState()
      const stateC = createInitialNormalizedState()
      expect(store.sampleDisplayState(stateA, { deadzone: 0.05, gamepadIndex: 0 })).toBe(true)
      expect(store.sampleDisplayState(stateB, { deadzone: 0.25, gamepadIndex: 0 })).toBe(true)
      expect(store.sampleDisplayState(stateC, { deadzone: 0.08, gamepadIndex: 1 })).toBe(false)

      expect(stateA.sticks.LEFT_STICK.x).toBeGreaterThan(0)
      expect(stateB.sticks.LEFT_STICK.x).toBe(0)
      expect(stateC.buttons.ACTION_UP.pressed).toBe(false)

      // 1 号手柄晚连接后应自动激活并被实例 C 采样到
      currentPads = [pad0, pad1]
      store.pollHardwareGamepads()
      expect(store.activeGamepadIndex).toBe(1)
      expect(store.sampleDisplayState(stateC, { deadzone: 0.08, gamepadIndex: 1 })).toBe(true)
      expect(stateC.buttons.ACTION_UP.pressed).toBe(true)
      expect(stateC.sticks.LEFT_STICK.x).toBeGreaterThan(0.7)

      // 切回自动模式后应解除槽位锁定
      store.selectGamepad(null)
      expect(store.preferredGamepadIndex).toBeNull()
      expect(store.activeGamepadIndex).toBe(0)
    })
  })
})
