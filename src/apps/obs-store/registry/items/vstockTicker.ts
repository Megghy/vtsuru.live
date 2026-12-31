import { TrendingUp } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const vstockTickerComponent: ObsComponentDefinition = {
  id: 'vstock-ticker',
  name: 'VStock 实时股价牌',
  shortDescription: '展示主播在 VStock 的实时股价、24h 涨跌幅、分时折线与股东会首席，每 20 秒自动刷新',
  description:
    'VStock 虚拟股市实时行情挂件。绑定 B 站直播间房间号后，OBS 浏览器源会自动拉取该主播的实时股价、涨跌幅、分时走势及皮套人股东会当值首席与开播应援人数，提供行情卡片与单行横条两种布局及多套主题。',
  category: 'widget',
  status: 'ready',
  tags: ['VStock', '股价', '行情', '股东会', '数据条', '直播挂件'],
  icon: TrendingUp,
  obsPath: '/obs-store/vstock-ticker',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=vstock-ticker',
  defaultResolution: { width: 380, height: 140, label: '行情卡片 (380×140 px)' },
  supportedResolutions: [
    { width: 380, height: 140, label: '行情卡片 (380×140 px)' },
    { width: 520, height: 64, label: '单行横条 (520×64 px)' },
  ],
  features: [
    '自动带入已绑定直播间房间号，OBS 浏览器源每 20 秒独立刷新，无需常开控制台',
    '支持行情卡片与单行横条 2 种布局、7 套外观风格与红涨绿跌 / 绿涨红跌配色切换',
    '支持显示分时走势折线、股东会当值首席与本场开播应援人数',
    '支持示例数据预览，未收录或调试样式时可随时调整排版',
  ],
  version: '1.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/vstock-ticker/VStockTickerViewer.vue'),
}
