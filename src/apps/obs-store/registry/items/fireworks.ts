import { Sparkles } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const fireworksComponent: ObsComponentDefinition = {
  id: 'fireworks',
  liveEvents: ['gift', 'sc', 'guard'],
  name: '礼物与节点烟花',
  shortDescription: '全屏透明物理 Canvas 烟花引擎，支持单次/累计/循环触发、观众铭牌与 10 秒节点倒计时金色粒子文字',
  description:
    '高性能全屏透明 Canvas 烟花庆典挂件。具备真实重力、阻尼与尾迹渲染，支持单次达标、累计目标齐放与每满循环触发 3 种模式；烟花绽放后浮现观众专属铭牌（头像、徽章、礼物与祝福），并内置节日/生日/周年 10 秒节点倒计时环绕与归零金色粒子点阵文字拼装特效。',
  category: 'interactive',
  status: 'ready',
  tags: ['烟花特效', '节点倒计时', '粒子文字', '礼物庆典', '跨年', '生日纪念'],
  icon: Sparkles,
  obsPath: '/obs-store/fireworks',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=fireworks',
  defaultResolution: { width: 1920, height: 1080, label: '全屏透明 (1920×1080 px)' },
  supportedResolutions: [
    { width: 1920, height: 1080, label: '全屏横屏 (1920×1080 px)' },
    { width: 1280, height: 720, label: '720p 横屏 (1280×720 px)' },
    { width: 1080, height: 1920, label: '全屏竖屏 (1080×1920 px)' },
  ],
  features: [
    '全屏透明 Canvas 物理烟花引擎（无事件时完全透明），支持自定义粒子规模、尾迹长度、5 套色盘与合成升空/绽放音效',
    '支持单次门槛、本场累计目标齐放与每满循环触发 3 种模式，并在控制台实时显示累计进度',
    '绽放位置浮现柔和光晕观众铭牌，展示头像、大航海/粉丝徽章、昵称、礼物名与祝福语',
    '内置节日/生日/周年 10 秒节点倒计时与观众头像环形节点，归零齐放并拼出金色粒子点阵文字',
  ],
  version: '1.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/fireworks/FireworksViewer.vue'),
}
