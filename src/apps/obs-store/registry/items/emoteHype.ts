import { Flame } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const emoteHypeComponent: ObsComponentDefinition = {
  id: 'emote-hype',
  liveEvents: ['danmaku', 'gift', 'sc', 'like'],
  name: '氛围热度槽与表情喷泉',
  shortDescription: '由弹幕、热词与礼物驱动的热度充能槽与抛物线表情喷泉，满槽触发高能脉冲',
  description:
    '直播间氛围热度槽与表情热词喷泉组件。自动响应弹幕、自定义热词、表情图、礼物与 SC 充能，热度随时间自然回落，达到满槽时触发 FEVER 脉冲与粒子爆发。',
  category: 'interactive',
  status: 'ready',
  tags: ['热度槽', '表情喷泉', '弹幕互动', 'FEVER', '热词'],
  icon: Flame,
  obsPath: '/obs-store/emote-hype',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=emote-hype',
  defaultResolution: { width: 540, height: 240, label: '标准组合 (540×240 px)' },
  supportedResolutions: [
    { width: 540, height: 240, label: '标准组合 (540×240 px)' },
    { width: 640, height: 320, label: '宽幅高空喷泉 (640×320 px)' },
    { width: 460, height: 120, label: '紧凑纯热度槽 (460×120 px)' },
  ],
  features: [
    '支持「热度槽 + 喷泉」「仅热度槽」「仅表情喷泉」三种呈现模式',
    '热词命中双倍充能，并从底部以抛物线弹出词条气泡或自定义表情图',
    '满槽时触发 FEVER 脉冲与粒子爆发，支持自定义衰减与充能速率',
    '高帧率绘制且性能开销低，支持 4 套视觉主题与自定义字体',
  ],
  version: '1.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/emote-hype/EmoteHypeViewer.vue'),
}
