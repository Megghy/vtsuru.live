import type {
  GamepadColorPalette,
  GamepadModelId,
  GamepadRenderStyle,
  GamepadStickIndicatorMode,
  GamepadType,
  LogicalButton,
} from '@/shared/types/gamepad'

export type GamepadPartRole =
  | 'top_shell'
  | 'bottom_shell'
  | 'extra'
  | 'touchpad'
  | 'face_button'
  | 'dpad'
  | 'bumper'
  | 'trigger'
  | 'system_button'
  | 'guide_button'
  | 'stick_ring'
  | 'stick_shaft'
  | 'stick_cap'

export interface GamepadPartUserData {
  filename?: string
  role?: GamepadPartRole
  logical?: LogicalButton | 'LEFT_STICK' | 'RIGHT_STICK' | null
  stickMax?: number
  triggerMax?: number
  travel?: [number, number, number]
  popupOffset?: [number, number, number]
  popupRotation?: [number, number, number]
}

export interface Gamepad3dEngineOptions {
  type: GamepadType
  modelId: GamepadModelId
  palette: GamepadColorPalette
  renderStyle: GamepadRenderStyle
  pressedColor: string | null
  stickSensitivity: number // 5 ~ 50, 默认 20（控制 3D 倾角倍数）
  triggerPopup: boolean
  cameraTilt: number // 0 ~ 35 度，默认 10
  stickIndicator: GamepadStickIndicatorMode
  showTriggerHud: boolean
}

export interface StickHudProjection {
  /** 归一化画布坐标 (0 ~ 1) */
  screenX: number
  screenY: number
  /** 归一化半径 (相对于画布高度) */
  radiusRatio: number
  x: number
  y: number
  pressed: boolean
}

export interface GamepadHudFrame {
  leftTrigger: number
  rightTrigger: number
  leftBumper: boolean
  rightBumper: boolean
  leftStick: StickHudProjection
  rightStick: StickHudProjection
  accentColor: string
  triggerColor: string
}
