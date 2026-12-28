import { BellRing } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const alertBoxComponent: ObsComponentDefinition = {
  id: 'alert-box',
  liveEvents: ['gift', 'sc', 'guard', 'follow'],
  name: '重点播报与专属进场特效',
  shortDescription: '上舰、贵宾进场、SC、礼物、积分兑换与签到播报，支持全屏/Q版形态、自录语音与粉丝档案 VIP 绑定',
  description:
    '多形态实时重点播报与进场特效组件。支持经典卡片、16:9/9:16 全屏庆典与 Q 版立绘弹窗三种布局，覆盖上舰、贵宾进场、SC、礼物、积分兑换、签到与关注 7 类事件，支持 9 档分档特效、动图与自录语音上传、粉丝档案防改名 VIP 绑定以及当日生日/上舰纪念日自动进场庆贺。',
  category: 'interactive',
  status: 'ready',
  tags: ['重点播报', '进场特效', 'Q版弹窗', 'Alert Box', '上舰特效', 'VIP进场', '生日庆贺'],
  icon: BellRing,
  obsPath: '/obs-store/alert-box',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=alert-box',
  defaultResolution: { width: 540, height: 240, label: '经典卡片 (540×240 px)' },
  supportedResolutions: [
    { width: 540, height: 240, label: '经典卡片 (540×240 px)' },
    { width: 720, height: 720, label: 'Q 版立绘弹窗 (720×720 px)' },
    { width: 1920, height: 1080, label: '全屏横版庆典 (1920×1080 px)' },
    { width: 1080, height: 1920, label: '全屏竖版庆典 (1080×1920 px)' },
  ],
  features: [
    '支持经典卡片、全屏庆典（横/竖屏）与 Q 版立绘弹窗三种布局形态及浅色底自动适配',
    '支持最多 9 档分档特效，独立上传 PNG/WebP/APNG 动图与主播自录感谢语音，可等待语音播完再切下一条',
    '打通粉丝档案（OUID/UID 防改名绑定），为 VIP 观众和当日生日/纪念日粉丝触发专属进场特效与贺词',
    '内置和纸手账、线框星事、晴昼诗帧等 7 套外观，换皮肤热更新不换 OBS 链接',
  ],
  version: '2.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/alert-box/AlertBoxViewer.vue'),
}
