// 统一标准手柄逻辑按键定义
export const LogicalButtonsList = [
  'ACTION_DOWN', // Xbox A / PS Cross / Nintendo B
  'ACTION_RIGHT', // Xbox B / PS Circle / Nintendo A
  'ACTION_LEFT', // Xbox X / PS Square / Nintendo Y
  'ACTION_UP', // Xbox Y / PS Triangle / Nintendo X
  'LEFT_SHOULDER_1', // LB / L1 / L
  'RIGHT_SHOULDER_1', // RB / R1 / R
  'LEFT_SHOULDER_2', // LT / L2 / ZL (线性触发器)
  'RIGHT_SHOULDER_2', // RT / R2 / ZR (线性触发器)
  'SELECT', // Xbox View / PS Create/Share / Nintendo -
  'START', // Xbox Menu / PS Options / Nintendo +
  'LEFT_STICK_PRESS', // L3
  'RIGHT_STICK_PRESS', // R3
  'DPAD_UP', // 十字键 上
  'DPAD_DOWN', // 十字键 下
  'DPAD_LEFT', // 十字键 左
  'DPAD_RIGHT', // 十字键 右
  'HOME', // Guide / PS / Home
  'PS_TOUCHPAD', // PS 触摸板点击
  'NINTENDO_CAPTURE', // Switch 截图 / DualSense Mute
] as const

export type LogicalButton = (typeof LogicalButtonsList)[number]

export type LogicalStickName = 'LEFT_STICK' | 'RIGHT_STICK'

export type GamepadType = 'xbox' | 'ps' | 'nintendo'

export type GamepadModelId = 'xbox' | 'dualsense' | 'dualshock4' | 'switch-pro'

export const GamepadRenderStyles = ['flat', 'matte', 'cel', 'wireframe'] as const

export type GamepadRenderStyle = (typeof GamepadRenderStyles)[number]

export const GamepadStickIndicatorModes = ['both', 'tint', 'arc', 'none'] as const

export type GamepadStickIndicatorMode = (typeof GamepadStickIndicatorModes)[number]

export type GamepadGlyphKind =
  | 'A'
  | 'B'
  | 'X'
  | 'Y'
  | 'cross'
  | 'circle'
  | 'square'
  | 'triangle'
  | 'view'
  | 'menu'
  | 'minus'
  | 'plus'
  | 'ps'
  | 'xbox'
  | 'home'

export interface GamepadGlyphSpec {
  symbol: GamepadGlyphKind
  color: string
  activeColor?: string
}

export interface GamepadColorPalette {
  topShell: string
  bottomShell: string
  extra: string
  touchpad: string
  button: string
  dpad: string
  stick: string
  ring: string
  cap: string
  bumper: string
  trigger: string
  outline: string
  buttonOutline: string
  crease: string
  defaultAccent: string
  triggerAccent: string
  glyphs: Partial<Record<LogicalButton, GamepadGlyphSpec>>
}

export interface GamepadBodyOption {
  id: string
  name: string
  modelId: GamepadModelId
  palette: GamepadColorPalette
  aspectRatio: string
}

export interface GamepadConfig {
  name: string
  defaultModelId: GamepadModelId
  defaultBodyId: string
  aspectRatio: string
  triggerLabels: [string, string]
  bumperLabels: [string, string]
}

export type AllGamepadConfigs = Record<GamepadType, GamepadConfig>

// --- 输入状态模型 ---

export interface ButtonInputState {
  pressed: boolean
  value: number // 0.0 ~ 1.0 (线性量)
}

export interface StickInputState {
  x: number // -1.0 ~ 1.0
  y: number // -1.0 ~ 1.0
}

export type NormalizedButtonsInputState = Record<LogicalButton, ButtonInputState>

export interface NormalizedSticksInputState {
  LEFT_STICK: StickInputState
  RIGHT_STICK: StickInputState
}

export interface NormalizedGamepadState {
  buttons: NormalizedButtonsInputState
  sticks: NormalizedSticksInputState
}

export interface GamepadConnectionInfo {
  id: string
  mapping: string
  index: number
  detectedType: GamepadType
}
