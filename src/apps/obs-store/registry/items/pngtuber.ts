import { User as PersonOutline } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const pngtuberComponent: ObsComponentDefinition = {
  id: 'pngtuber',
  name: 'PNGtuber 反应立绘',
  shortDescription: '麦克风驱动的反应立绘，支持单人及 6 位房间码多人组队同屏展示',
  description:
    '支持静止、说话、静止眨眼、说话眨眼与大声喊话共 5 张图片槽位（后 3 张可选），由麦克风音量自动切换。支持多套表情与快捷键、配件贴饰，以及弹跳、果冻、摇摆等说话动效与呼吸、漂浮待机。支持 6 位房间码多人组队同屏，在同一 OBS 画面内自适应排版并高亮当前说话成员。',
  category: 'interactive',
  status: 'ready',
  tags: ['PNGtuber', '反应立绘', '麦克风', '弹跳', '多人组队', '房间码联动'],
  icon: PersonOutline,
  obsPath: '/obs-store/pngtuber',
  requiresAccount: true,
  managesOwnObsUrl: true,
  standaloneRouteName: 'manage-pngtuber',
  defaultResolution: { width: 400, height: 500, label: '标准半身立绘 (400×500 px)' },
  supportedResolutions: [
    { width: 400, height: 500, label: '标准半身 (400×500 px)' },
    { width: 500, height: 650, label: '大尺寸 (500×650 px)' },
    { width: 320, height: 380, label: '迷你 Q 版 (320×380 px)' },
  ],
  features: [
    '支持 6 位房间码多人组队同屏，自适应排版并高亮当前说话成员',
    '按麦克风音量切换静止、说话、眨眼与大声喊话立绘（共 5 个槽位）',
    '支持弹跳、果冻、摇摆等说话动效，可按需关闭',
    '支持待机呼吸与漂浮效果',
    '支持音量电平监测与阈值调节',
    '素材支持 PNG/APNG/GIF/WebP 上传（不超过 16 MB）或外链，支持镜像与阴影',
  ],
  version: '1.1.0',
  manageComponent: async () => import('@/apps/obs-store/components/pngtuber/PngtuberViewer.vue'),
}
