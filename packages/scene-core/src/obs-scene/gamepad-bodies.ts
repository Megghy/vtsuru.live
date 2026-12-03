export interface GamepadSkinOption {
  type: 'xbox' | 'ps' | 'nintendo'
  id: string
  name: string
  defaultViewBox: string
}

export const GAMEPAD_BODY_OPTIONS: GamepadSkinOption[] = [
  {
    type: 'xbox',
    id: 'xsx-black',
    name: 'Xbox Series X 经典黑',
    defaultViewBox: '0 0 1534.73 954.01',
  },
  {
    type: 'xbox',
    id: 'xsx-white',
    name: 'Xbox Series X 冰雪白',
    defaultViewBox: '0 0 1534.73 954.01',
  },
  {
    type: 'xbox',
    id: 'xsx-blue',
    name: 'Xbox Series X 极光蓝',
    defaultViewBox: '0 0 1534.73 954.01',
  },
  {
    type: 'xbox',
    id: 'xsx-red',
    name: 'Xbox Series X 脉冲红',
    defaultViewBox: '0 0 1534.73 954.01',
  },
  { type: 'xbox', id: 'xb1-black', name: 'Xbox One 黑色', defaultViewBox: '0 0 1543.24 956.31' },
  { type: 'xbox', id: 'xb1-white', name: 'Xbox One 白色', defaultViewBox: '0 0 1543.24 956.31' },
  { type: 'xbox', id: 'xb1s-blue', name: 'Xbox One S 蓝色', defaultViewBox: '0 0 1543.24 956.31' },
  { type: 'xbox', id: 'xb1s-red', name: 'Xbox One S 红色', defaultViewBox: '0 0 1543.24 956.31' },
  {
    type: 'ps',
    id: 'ps5-white',
    name: 'PS5 DualSense 经典白',
    defaultViewBox: '0 0 544.707 302.911',
  },
  {
    type: 'ps',
    id: 'ps5-black',
    name: 'PS5 DualSense 午夜黑',
    defaultViewBox: '0 0 544.707 302.911',
  },
  {
    type: 'ps',
    id: 'ps5-red',
    name: 'PS5 DualSense 星云红',
    defaultViewBox: '0 0 544.707 302.911',
  },
  {
    type: 'ps',
    id: 'ps5-purple',
    name: 'PS5 DualSense 星河紫',
    defaultViewBox: '0 0 544.707 302.911',
  },
  {
    type: 'ps',
    id: 'ps5-pink',
    name: 'PS5 DualSense 新星粉',
    defaultViewBox: '0 0 544.707 302.911',
  },
  { type: 'ps', id: 'ps4-black', name: 'PS4 黑色', defaultViewBox: '0 0 1542.63 824.295' },
  { type: 'ps', id: 'ps4-front', name: 'PS4 正面视图', defaultViewBox: '0 0 361.476 321.995' },
  { type: 'ps', id: 'ps4-v2-black', name: 'PS4 V2 黑色', defaultViewBox: '0 0 1542.63 824.295' },
  { type: 'ps', id: 'ps4-v2-white', name: 'PS4 V2 冰川白', defaultViewBox: '0 0 1542.63 824.295' },
  { type: 'ps', id: 'ps4-v2-red', name: 'PS4 V2 熔岩红', defaultViewBox: '0 0 1542.63 824.295' },
  { type: 'ps', id: 'ps4-v2-blue', name: 'PS4 V2 午夜蓝', defaultViewBox: '0 0 1542.63 824.295' },
  { type: 'ps', id: 'ps4-v2-gold', name: 'PS4 V2 金色', defaultViewBox: '0 0 1542.63 824.295' },
  {
    type: 'nintendo',
    id: 'switch-pro',
    name: 'Switch Pro 经典黑',
    defaultViewBox: '0 0 419.127 304.546',
  },
]

export function resolveGamepadBody(type: string, bodyId: string): GamepadSkinOption {
  return (
    GAMEPAD_BODY_OPTIONS.find((body) => body.id === bodyId || body.name === bodyId) ??
    GAMEPAD_BODY_OPTIONS.find((body) => body.type === type) ??
    GAMEPAD_BODY_OPTIONS[0]!
  )
}

export function normalizeStoredGamepadViewBox(body: GamepadSkinOption, viewBox: string): string {
  // Older settings persisted the schematic coordinates or a shared family viewBox as defaults.
  if (viewBox === '0 0 320 200') return ''
  if (body.id.startsWith('ps4-') && viewBox === '0 0 544.707 302.911') return ''
  if (body.type === 'nintendo' && viewBox === '0 0 1200 780') return ''
  return viewBox
}
