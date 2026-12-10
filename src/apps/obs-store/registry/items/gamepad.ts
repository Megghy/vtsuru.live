import { Gamepad2 as GameControllerOutline } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const gamepadComponent: ObsComponentDefinition = {
  id: 'gamepad',
  name: '手柄操作投屏 (Gamepad)',
  shortDescription: '实时投射 Xbox、PlayStation、Switch Pro 手柄输入，支持摇杆立体旋转、压感扳机进度条与多风格切换',
  description:
    '基于浏览器 Gamepad API 与轻量拆件 3D 渲染引擎的纯前端手柄投屏组件。支持 Xbox、PS5 DualSense、PS4 DualShock 4 与 Switch Pro，提供极简平面、哑光 3D、2.5D 赛璐璐与半透明线框四种渲染风格，具备摇杆全向立体旋转、肩键/压感扳机弹出与线性进度条 HUD、圆形死区与多设备切换。',
  category: 'input',
  status: 'ready',
  tags: ['Gamepad', 'Xbox', 'PS5', 'Switch', '3D摇杆', '压感扳机', '60+ FPS'],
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
    '支持 Xbox、PS5 DualSense、PS4 DualShock 4 与 Switch Pro 四款拆件模型及多套官色',
    '提供极简平面、哑光 3D、2.5D 赛璐璐与半透明线框四种无油光风格一键切换',
    '摇杆按偏移方向真实 3D 球铰立体旋转，可选叠加外圈方向光弧指示',
    '肩键与压感扳机支持顶部弹出、物理轴旋转与 0~100% 线性压力条 HUD',
    '单 RAF 采样、圆形径向死区、静止按需渲染与全参数 URL 透传',
  ],
  version: '3.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/gamepads/GamepadViewer.vue'),
}
