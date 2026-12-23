import { useEventListener, useRafFn } from '@vueuse/core'
import { defineStore } from 'pinia'
import { computed, reactive, ref } from 'vue'

import type {
  ButtonInputState,
  GamepadConnectionInfo,
  GamepadType,
  LogicalButton,
  LogicalStickName,
  NormalizedGamepadState,
} from '@/shared/types/gamepad'
import { LogicalButtonsList } from '@/shared/types/gamepad'

// 标准按钮映射：将浏览器 Gamepad API 的按键索引映射到逻辑按键
export const STANDARD_BUTTON_MAP: Partial<Record<number, LogicalButton>> = {
  0: 'ACTION_DOWN', // Xbox A / PS Cross / Nintendo B
  1: 'ACTION_RIGHT', // Xbox B / PS Circle / Nintendo A
  2: 'ACTION_LEFT', // Xbox X / PS Square / Nintendo Y
  3: 'ACTION_UP', // Xbox Y / PS Triangle / Nintendo X
  4: 'LEFT_SHOULDER_1', // LB / L1 / L
  5: 'RIGHT_SHOULDER_1', // RB / R1 / R
  6: 'LEFT_SHOULDER_2', // LT / L2 / ZL (线性触发器)
  7: 'RIGHT_SHOULDER_2', // RT / R2 / ZR (线性触发器)
  8: 'SELECT', // Xbox View / PS Create / Nintendo -
  9: 'START', // Xbox Menu / PS Options / Nintendo +
  10: 'LEFT_STICK_PRESS', // L3
  11: 'RIGHT_STICK_PRESS', // R3
  12: 'DPAD_UP', // 十字键 上
  13: 'DPAD_DOWN', // 十字键 下
  14: 'DPAD_LEFT', // 十字键 左
  15: 'DPAD_RIGHT', // 十字键 右
  16: 'HOME', // Xbox Guide / PS Button / Nintendo Home
  17: 'PS_TOUCHPAD', // DualSense 触摸板 / Xbox Series Share
  18: 'NINTENDO_CAPTURE', // DualSense Mute / Switch Capture
}

// 默认圆形径向死区大小
export const DEFAULT_AXIS_DEADZONE = 0.08

/**
 * 单轴死区重映射（保留用于单轴压力值与线性计算）
 */
export function applyAxisDeadzone(raw: number, deadzone = DEFAULT_AXIS_DEADZONE): number {
  const dz = Math.min(0.95, Math.max(0, deadzone))
  if (Math.abs(raw) < dz) return 0
  const sign = Math.sign(raw)
  const normalized = (Math.abs(raw) - dz) / (1 - dz)
  return sign * Math.min(1, Math.max(0, normalized))
}

/**
 * 圆形径向死区重映射（消除方形死区在斜角方向的十字吸附感）
 */
export function applyRadialDeadzone(x: number, y: number, deadzone = DEFAULT_AXIS_DEADZONE): { x: number; y: number } {
  const dz = Math.min(0.95, Math.max(0, deadzone))
  const mag = Math.hypot(x, y)
  if (mag <= dz || mag === 0) return { x: 0, y: 0 }
  const scaled = Math.min(1, (mag - dz) / (1 - dz))
  const ratio = scaled / mag
  return { x: x * ratio, y: y * ratio }
}

/**
 * 摇杆双轴圆周限幅（保证推杆在圆形轨道内，模长不超过 1）
 */
export function clampStickAxes(x: number, y: number): { x: number; y: number } {
  const mag = Math.hypot(x, y)
  if (mag <= 1) return { x, y }
  return { x: x / mag, y: y / mag }
}

/**
 * 根据浏览器 Gamepad.id 自动识别手柄体系
 */
export function detectGamepadTypeFromId(id: string): GamepadType {
  const lower = (id || '').toLowerCase()
  if (
    lower.includes('xbox') ||
    lower.includes('xinput') ||
    lower.includes('microsoft') ||
    lower.includes('045e')
  ) {
    return 'xbox'
  }
  if (
    lower.includes('nintendo') ||
    lower.includes('pro controller') ||
    lower.includes('joy-con') ||
    lower.includes('joycon') ||
    lower.includes('057e')
  ) {
    return 'nintendo'
  }
  if (
    lower.includes('dualsense') ||
    lower.includes('dualshock') ||
    lower.includes('playstation') ||
    lower.includes('054c') ||
    lower.includes('wireless controller')
  ) {
    return 'ps'
  }
  return 'xbox'
}

export function createInitialButtonStates(): Record<LogicalButton, ButtonInputState> {
  return LogicalButtonsList.reduce(
    (acc, key) => {
      acc[key] = { pressed: false, value: 0 }
      return acc
    },
    {} as Record<LogicalButton, ButtonInputState>,
  )
}

export function createInitialNormalizedState(): NormalizedGamepadState {
  return {
    buttons: createInitialButtonStates(),
    sticks: {
      LEFT_STICK: { x: 0, y: 0 },
      RIGHT_STICK: { x: 0, y: 0 },
    },
  }
}

function resetStateInPlace(target: NormalizedGamepadState) {
  for (const key of LogicalButtonsList) {
    target.buttons[key].pressed = false
    target.buttons[key].value = 0
  }
  target.sticks.LEFT_STICK.x = 0
  target.sticks.LEFT_STICK.y = 0
  target.sticks.RIGHT_STICK.x = 0
  target.sticks.RIGHT_STICK.y = 0
}

function writeGamepadToState(gamepad: Gamepad, target: NormalizedGamepadState, axisDeadzone: number) {
  // 全量重置后覆盖写入，避免切到按键数更少的设备时残留旧按下态
  for (const key of LogicalButtonsList) {
    target.buttons[key].pressed = false
    target.buttons[key].value = 0
  }

  for (let i = 0; i < gamepad.buttons.length; i++) {
    const button = gamepad.buttons[i]
    const logicalKey = STANDARD_BUTTON_MAP[i]
    if (logicalKey && target.buttons[logicalKey]) {
      const val = button.value ?? (button.pressed ? 1 : 0)
      target.buttons[logicalKey].pressed = button.pressed || val > 0.15
      target.buttons[logicalKey].value = val
    }
  }

  const filteredL = applyRadialDeadzone(gamepad.axes[0] ?? 0, gamepad.axes[1] ?? 0, axisDeadzone)
  target.sticks.LEFT_STICK.x = filteredL.x
  target.sticks.LEFT_STICK.y = filteredL.y

  const filteredR = applyRadialDeadzone(gamepad.axes[2] ?? 0, gamepad.axes[3] ?? 0, axisDeadzone)
  target.sticks.RIGHT_STICK.x = filteredR.x
  target.sticks.RIGHT_STICK.y = filteredR.y
}

function copyStateInPlace(source: NormalizedGamepadState, target: NormalizedGamepadState) {
  for (const key of LogicalButtonsList) {
    target.buttons[key].pressed = source.buttons[key].pressed
    target.buttons[key].value = source.buttons[key].value
  }
  target.sticks.LEFT_STICK.x = source.sticks.LEFT_STICK.x
  target.sticks.LEFT_STICK.y = source.sticks.LEFT_STICK.y
  target.sticks.RIGHT_STICK.x = source.sticks.RIGHT_STICK.x
  target.sticks.RIGHT_STICK.y = source.sticks.RIGHT_STICK.y
}

export const useGamepadStore = defineStore('gamepad', () => {
  const gamepads = ref<(Gamepad | null)[]>([])
  // 非响应式实时帧快照，供多图层以各自 deadzone / gamepadIndex 独立采样
  let latestRawGamepads: (Gamepad | null)[] = []
  const preferredGamepadIndex = ref<number | null>(null)
  const activeGamepadIndex = ref<number | null>(null)
  const deadzone = ref<number>(DEFAULT_AXIS_DEADZONE)

  // 自动演示仿真 & 预览舞台手动交互测试
  const isSimulating = ref(false)
  const isInteractiveTesting = ref(false)

  const normalizedGamepadState = reactive<NormalizedGamepadState>(createInitialNormalizedState())

  const connectedGamepadsList = computed<GamepadConnectionInfo[]>(() => {
    return gamepads.value
      .filter((gp): gp is Gamepad => Boolean(gp && gp.connected))
      .map((gp) => ({
        id: gp.id,
        mapping: gp.mapping,
        index: gp.index,
        detectedType: detectGamepadTypeFromId(gp.id),
      }))
  })

  function getGamepadInfoByIndex(index: number | null): GamepadConnectionInfo | null {
    const resolvedIndex = index !== null ? index : activeGamepadIndex.value
    if (resolvedIndex === null) return null
    const gp = gamepads.value[resolvedIndex]
    if (!gp || !gp.connected) return null
    return {
      id: gp.id,
      mapping: gp.mapping,
      index: gp.index,
      detectedType: detectGamepadTypeFromId(gp.id),
    }
  }

  const connectedGamepadInfo = computed<GamepadConnectionInfo | null>(() => getGamepadInfoByIndex(null))

  const isGamepadConnected = computed(
    () =>
      isSimulating.value ||
      isInteractiveTesting.value ||
      (activeGamepadIndex.value !== null && Boolean(gamepads.value[activeGamepadIndex.value]?.connected)),
  )

  function resetNormalizedState() {
    resetStateInPlace(normalizedGamepadState)
  }

  function updateFromGamepad(gamepad: Gamepad | undefined | null) {
    if (isSimulating.value || isInteractiveTesting.value) return
    if (!gamepad || !gamepad.connected) {
      resetNormalizedState()
      return
    }
    writeGamepadToState(gamepad, normalizedGamepadState, deadzone.value)
  }

  function selectGamepad(index: number | null) {
    preferredGamepadIndex.value = index
    if (index === null) {
      const first = connectedGamepadsList.value[0]
      activeGamepadIndex.value = first ? first.index : null
      if (activeGamepadIndex.value !== null) {
        updateFromGamepad(latestRawGamepads[activeGamepadIndex.value] ?? gamepads.value[activeGamepadIndex.value])
      } else {
        resetNormalizedState()
      }
      return
    }
    const gp = latestRawGamepads[index] ?? gamepads.value[index]
    if (gp?.connected) {
      activeGamepadIndex.value = index
      updateFromGamepad(gp)
    } else {
      activeGamepadIndex.value = null
      resetNormalizedState()
    }
  }

  function pollHardwareGamepads() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return
    const rawList = navigator.getGamepads()
    const next: (Gamepad | null)[] = []
    let firstConnected: number | null = null
    let metaChanged = rawList.length !== gamepads.value.length

    for (let i = 0; i < rawList.length; i++) {
      const gp = rawList[i] ?? null
      next.push(gp)
      if (gp?.connected && firstConnected === null) firstConnected = gp.index
      const prev = gamepads.value[i] ?? null
      if ((prev?.id ?? null) !== (gp?.id ?? null) || Boolean(prev?.connected) !== Boolean(gp?.connected)) {
        metaChanged = true
      }
    }

    latestRawGamepads = next
    if (metaChanged) {
      gamepads.value = next
    }

    // 若用户显式锁定了手柄槽位，仅在该槽位在线时激活（支持晚连接与断线重连恢复）
    if (preferredGamepadIndex.value !== null) {
      activeGamepadIndex.value = next[preferredGamepadIndex.value]?.connected ? preferredGamepadIndex.value : null
    } else if (activeGamepadIndex.value === null || !next[activeGamepadIndex.value]?.connected) {
      activeGamepadIndex.value = firstConnected
    }

    if (!isSimulating.value && !isInteractiveTesting.value) {
      const active = activeGamepadIndex.value !== null ? next[activeGamepadIndex.value] : null
      if (active?.connected) {
        updateFromGamepad(active)
      } else {
        resetNormalizedState()
      }
    }
  }

  /**
   * 为单个渲染实例独立采样手柄状态，避免多场景图层共享同一 deadzone 或 gamepadIndex 互相覆盖。
   */
  function sampleDisplayState(
    target: NormalizedGamepadState,
    opts?: { deadzone?: number; gamepadIndex?: number | null },
  ): boolean {
    if (isSimulating.value || isInteractiveTesting.value) {
      copyStateInPlace(normalizedGamepadState, target)
      return true
    }

    const reqIndex = opts?.gamepadIndex
    const targetIndex = reqIndex !== undefined && reqIndex !== null ? reqIndex : activeGamepadIndex.value
    const gp = targetIndex !== null ? (latestRawGamepads[targetIndex] ?? gamepads.value[targetIndex]) : null

    if (!gp || !gp.connected) {
      resetStateInPlace(target)
      return false
    }

    writeGamepadToState(gp, target, opts?.deadzone ?? deadzone.value)
    return true
  }

  // 单 RAF 循环：仅在存在活跃消费者或模拟中运行时开启，避免后台空转
  let consumerCount = 0
  let simulationTick = 0
  let idleFrameCounter = 0

  const { pause: pausePolling, resume: resumePolling } = useRafFn(
    () => {
      if (isSimulating.value) {
        simulationTick += 0.032

        // 双摇杆错相圆周与椭圆轨迹，展示全向立体旋转
        normalizedGamepadState.sticks.LEFT_STICK.x = Math.cos(simulationTick) * 0.92
        normalizedGamepadState.sticks.LEFT_STICK.y = Math.sin(simulationTick) * 0.92
        normalizedGamepadState.sticks.RIGHT_STICK.x = Math.cos(-simulationTick * 0.72) * 0.78
        normalizedGamepadState.sticks.RIGHT_STICK.y = Math.sin(-simulationTick * 0.72) * 0.78

        // 左右压感扳机平滑渐变按压
        const leftTrig = (Math.sin(simulationTick * 1.45) + 1) / 2
        const rightTrig = (Math.sin(simulationTick * 1.45 + Math.PI * 0.85) + 1) / 2
        normalizedGamepadState.buttons.LEFT_SHOULDER_2.value = leftTrig
        normalizedGamepadState.buttons.LEFT_SHOULDER_2.pressed = leftTrig > 0.12
        normalizedGamepadState.buttons.RIGHT_SHOULDER_2.value = rightTrig
        normalizedGamepadState.buttons.RIGHT_SHOULDER_2.pressed = rightTrig > 0.12

        // 左右肩键周期交替按下
        const shoulderCycle = Math.floor(simulationTick * 1.5) % 4
        normalizedGamepadState.buttons.LEFT_SHOULDER_1.pressed = shoulderCycle === 0
        normalizedGamepadState.buttons.LEFT_SHOULDER_1.value = shoulderCycle === 0 ? 1 : 0
        normalizedGamepadState.buttons.RIGHT_SHOULDER_1.pressed = shoulderCycle === 2
        normalizedGamepadState.buttons.RIGHT_SHOULDER_1.value = shoulderCycle === 2 ? 1 : 0

        // 四面键循环按下
        const faceCycle = Math.floor(simulationTick * 2.1) % 4
        normalizedGamepadState.buttons.ACTION_DOWN.pressed = faceCycle === 0
        normalizedGamepadState.buttons.ACTION_DOWN.value = faceCycle === 0 ? 1 : 0
        normalizedGamepadState.buttons.ACTION_RIGHT.pressed = faceCycle === 1
        normalizedGamepadState.buttons.ACTION_RIGHT.value = faceCycle === 1 ? 1 : 0
        normalizedGamepadState.buttons.ACTION_LEFT.pressed = faceCycle === 2
        normalizedGamepadState.buttons.ACTION_LEFT.value = faceCycle === 2 ? 1 : 0
        normalizedGamepadState.buttons.ACTION_UP.pressed = faceCycle === 3
        normalizedGamepadState.buttons.ACTION_UP.value = faceCycle === 3 ? 1 : 0

        // 十字键四向轮播
        const dpadCycle = Math.floor(simulationTick * 1.4) % 4
        normalizedGamepadState.buttons.DPAD_UP.pressed = dpadCycle === 0
        normalizedGamepadState.buttons.DPAD_UP.value = dpadCycle === 0 ? 1 : 0
        normalizedGamepadState.buttons.DPAD_RIGHT.pressed = dpadCycle === 1
        normalizedGamepadState.buttons.DPAD_RIGHT.value = dpadCycle === 1 ? 1 : 0
        normalizedGamepadState.buttons.DPAD_DOWN.pressed = dpadCycle === 2
        normalizedGamepadState.buttons.DPAD_DOWN.value = dpadCycle === 2 ? 1 : 0
        normalizedGamepadState.buttons.DPAD_LEFT.pressed = dpadCycle === 3
        normalizedGamepadState.buttons.DPAD_LEFT.value = dpadCycle === 3 ? 1 : 0

        // 周期性 L3 / R3 按下演示
        const stickClick = Math.floor(simulationTick * 0.75) % 6
        normalizedGamepadState.buttons.LEFT_STICK_PRESS.pressed = stickClick === 1
        normalizedGamepadState.buttons.LEFT_STICK_PRESS.value = stickClick === 1 ? 1 : 0
        normalizedGamepadState.buttons.RIGHT_STICK_PRESS.pressed = stickClick === 4
        normalizedGamepadState.buttons.RIGHT_STICK_PRESS.value = stickClick === 4 ? 1 : 0
        return
      }

      if (isInteractiveTesting.value) return

      // 无硬件连接时降频轮询（每 15 帧查一次），任一手柄连接后每帧满速采样
      if (connectedGamepadsList.value.length === 0) {
        idleFrameCounter = (idleFrameCounter + 1) % 15
        if (idleFrameCounter !== 0) return
      }
      pollHardwareGamepads()
    },
    { immediate: false },
  )

  function acquirePolling() {
    consumerCount++
    if (consumerCount === 1) {
      pollHardwareGamepads()
      resumePolling()
    }
  }

  function releasePolling() {
    consumerCount = Math.max(0, consumerCount - 1)
    if (consumerCount === 0 && !isSimulating.value) {
      pausePolling()
    }
  }

  if (typeof window !== 'undefined') {
    useEventListener(window, 'gamepadconnected', () => {
      pollHardwareGamepads()
    })
    useEventListener(window, 'gamepaddisconnected', () => {
      pollHardwareGamepads()
    })
  }

  function startSimulation() {
    isInteractiveTesting.value = false
    isSimulating.value = true
    simulationTick = 0
    resumePolling()
  }

  function stopSimulation() {
    isSimulating.value = false
    resetNormalizedState()
    if (consumerCount === 0) {
      pausePolling()
    }
  }

  function setInteractiveTesting(active: boolean) {
    if (active && isSimulating.value) {
      isSimulating.value = false
    }
    isInteractiveTesting.value = active
    if (!active) resetNormalizedState()
  }

  function simulateButton(key: LogicalButton, pressed: boolean, value?: number) {
    if (!normalizedGamepadState.buttons[key]) return
    normalizedGamepadState.buttons[key].pressed = pressed
    normalizedGamepadState.buttons[key].value = value ?? (pressed ? 1 : 0)
  }

  function simulateStick(stick: LogicalStickName, x: number, y: number) {
    const clamped = clampStickAxes(x, y)
    normalizedGamepadState.sticks[stick].x = clamped.x
    normalizedGamepadState.sticks[stick].y = clamped.y
  }

  return {
    gamepads,
    connectedGamepadsList,
    connectedGamepadInfo,
    preferredGamepadIndex,
    activeGamepadIndex,
    isGamepadConnected,
    deadzone,
    isSimulating,
    isInteractiveTesting,
    normalizedGamepadState,
    getGamepadInfoByIndex,
    sampleDisplayState,
    selectGamepad,
    pollHardwareGamepads,
    acquirePolling,
    releasePolling,
    resetNormalizedState,
    updateFromGamepad,
    startSimulation,
    stopSimulation,
    setInteractiveTesting,
    simulateButton,
    simulateStick,
  }
})
