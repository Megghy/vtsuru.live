import { Cat } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const typingCatComponent: ObsComponentDefinition = {
  id: 'typing-cat',
  liveEvents: ['danmaku', 'gift', 'sc', 'guard'],
  name: '小猫打字',
  shortDescription: '3D 桌面打字小猫组件，跟随键盘敲击与鼠标操作实时伸爪，支持 6 种花色、摸头互动与自动打字模式',
  description:
    '透明背景 3D 小猫打字组件。按键时会用对应爪子拍击并点亮键帽、弹出按键标签；使用鼠标时也会伸爪跟随移动。支持 6 种猫咪花色、左手鼠标布局、隐私盲打模式、自动打盹呼噜、按住头部抚摸互动以及自主打字模式。仅捕获浏览器窗口焦点内的键鼠输入。',
  category: 'input',
  status: 'ready',
  tags: ['小猫打字', '桌宠', '键盘', '鼠标', '3D', '透明背景'],
  icon: Cat,
  obsPath: '/obs-store/typing-cat',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=typing-cat',
  defaultResolution: { width: 420, height: 360, label: '标准桌宠比例 (420×360 px)' },
  supportedResolutions: [
    { width: 420, height: 360, label: '标准桌宠比例 (420×360 px)' },
    { width: 520, height: 440, label: '高清大尺寸 (520×440 px)' },
    { width: 320, height: 280, label: '紧凑尺寸 (320×280 px)' },
  ],
  features: [
    '仅捕获当前浏览器窗口焦点内的键盘与鼠标输入',
    '透明 3D 小猫配 5 行键盘与联动鼠标，左右手分区拍键，带键帽高亮、按键浮标与实时 KPM 统计',
    '内置 6 种花色与 5 套键鼠配色主题，支持 16 项部位改色（含异瞳）、4 款穿戴配饰与 19 项体型比例微调',
    '支持隐私盲打、左手鼠标、视角偏航、水平镜像与配置导入导出',
    '支持待机动作、高速敲击助阵、摸头互动、打盹呼噜及直播间弹幕/礼物/舰长联动反应',
  ],
  version: '1.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/typing-cat/TypingCatViewer.vue'),
}
