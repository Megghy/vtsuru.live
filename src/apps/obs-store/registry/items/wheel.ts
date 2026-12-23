import { Sparkles as Sparkle24Regular } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const wheelComponent: ObsComponentDefinition = {
  id: 'wheel',
  name: '直播大转盘',
  shortDescription: '物理阻尼大转盘，支持权重配置、预设切换与跨端同步开奖动效',
  description:
    '用于直播惩罚、歌回盲抽与福利抽奖的大转盘组件。控制端先抽取结果再广播目标角度，将开奖结果与减速动画实时同步至 OBS 源链接。',
  category: 'interactive',
  status: 'ready',
  tags: ['大转盘', '互动惩罚', '盲抽', '概率权重', '实时同步'],
  icon: Sparkle24Regular,
  obsPath: '/obs-store/wheel',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=wheel',
  defaultResolution: { width: 480, height: 540, label: '标准方形 (480×540 px)' },
  supportedResolutions: [
    { width: 480, height: 540, label: '标准尺寸 (480×540 px)' },
    { width: 600, height: 660, label: '高清大图 (600×660 px)' },
    { width: 360, height: 420, label: '紧凑悬浮 (360×420 px)' },
  ],
  features: [
    '高清绘制转盘，支持按权重比例或等分绘制扇区',
    '内置平滑减速缓动、过界指针震颤与合成拨片音效',
    '控制台先抽取结果再广播目标角度，确保控制台与 OBS 画面停在同一选项',
    '内置整活惩罚转盘、歌回随机盲抽、福利抽奖转盘 3 种预设，支持自由增删选项与配色',
  ],
  version: '1.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/wheel/WheelViewer.vue'),
}
