import { Gamepad2 as GameControllerOutline } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const gamepadComponent: ObsComponentDefinition = {
  id: 'gamepad',
  name: '手柄操作投屏',
  shortDescription: '实时投射 Xbox、PlayStation、Switch Pro 手柄输入，支持摇杆立体旋转、扳机压力条与多风格切换',
  description:
    '本地运行的手柄操作投屏组件。支持 Xbox、PS5 DualSense、PS4 DualShock 4 与 Switch Pro，提供极简平面、哑光 3D、2.5D 赛璐璐与半透明线框四种风格，具备摇杆立体旋转、肩键与压感扳机进度条、圆形死区与多设备切换。',
  category: 'input',
  status: 'ready',
  tags: ['Gamepad', 'Xbox', 'PS5', 'Switch', '摇杆', '压感扳机', '手柄投屏'],
  icon: GameControllerOutline,
  obsPath: '/obs-store/gamepad',
  requiresAccount: false,
  managePath: '/manage/obs-store?component=gamepad',
  defaultResolution: { width: 800, height: 500, label: '标准比例 (800×500 px)' },
  supportedResolutions: [
    { width: 800, height: 500, label: '标准尺寸 (800×500 px)' },
    { width: 640, height: 400, label: '紧凑尺寸 (640×400 px)' },
    { width: 1000, height: 625, label: '超清大图 (1000×625 px)' },
  ],
  features: [
    '支持 Xbox、PS5 DualSense、PS4 DualShock 4 与 Switch Pro 四款模型及多套官方配色',
    '提供极简平面、哑光 3D、2.5D 赛璐璐与半透明线框四种风格切换',
    '摇杆按偏移方向进行 3D 立体旋转，可选外圈方向光弧指示',
    '肩键与压感扳机支持顶部弹出、按键旋转与 0~100% 线性压力条',
    '支持圆形死区、低功耗按需刷新与 OBS 源链接参数配置',
  ],
  version: '3.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/gamepads/GamepadViewer.vue'),
}
