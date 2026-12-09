import type {
  ThankYouBlindBoxMode,
  ThankYouSortBy,
  ThankYouSummaryResponse,
  ThankYouUserEntry,
} from '@/api/thank-you'

export type ThankYouTemplateId =
  | 'washi-receipt'
  | 'cyanotype-chart'
  | 'playbill-opera'
  | 'risograph-zine'
  | 'letterpress-floral'

export interface ThankYouTemplateMeta {
  id: ThankYouTemplateId
  name: string
  tagline: string
  swatches: [string, string, string]
  defaultTitle: string
  defaultSubtitle: string
  defaultClosing: string
  defaultStamp: string
  fonts: string[]
}

export const THANK_YOU_TEMPLATES: ThankYouTemplateMeta[] = [
  {
    id: 'washi-receipt',
    name: '和纸心意回执',
    tagline: '温润宣纸 · 手账明细 · 朱砂圆印',
    swatches: ['#F7F4EC', '#2D2620', '#B84B39'],
    defaultTitle: '谢谢你来过',
    defaultSubtitle: '心意回执',
    defaultClosing: '谢谢这段时间的陪伴，热闹散场后，也请好好休息。',
    defaultStamp: '心意\n已收好',
    fonts: ['Noto+Serif+SC:wght@400;600;700', 'JetBrains+Mono:wght@400;500'],
  },
  {
    id: 'cyanotype-chart',
    name: '蓝晒星图观测录',
    tagline: '普鲁士蓝晒 · 经纬星表 · 银白显影',
    swatches: ['#10263F', '#E8F0F8', '#E5C98B'],
    defaultTitle: '星夜来信录',
    defaultSubtitle: '蓝晒观测志',
    defaultClosing: '每一束亮起的光，都被记录在这一季的星图里。',
    defaultStamp: '星图\n已归档',
    fonts: ['Noto+Serif+SC:wght@400;600;700', 'JetBrains+Mono:wght@400;500'],
  },
  {
    id: 'playbill-opera',
    name: '剧场谢幕节目单',
    tagline: '沉墨场刊 · 鎏金领衔 · 演出鸣谢',
    swatches: ['#161413', '#F2E9DA', '#C8A86B'],
    defaultTitle: '谢幕致谢',
    defaultSubtitle: '演出鸣谢录',
    defaultClosing: '灯光渐暗，掌声仍在回响。感谢你坐进这一场相遇。',
    defaultStamp: '谢幕\n留念',
    fonts: ['Noto+Serif+SC:wght@400;600;700', 'Cormorant+Garamond:wght@500;600;700'],
  },
  {
    id: 'risograph-zine',
    name: '孔版印刷小报',
    tagline: 'Riso 钴蓝珊瑚 · 双色错版 · 独立刊物',
    swatches: ['#F4EFE2', '#1C449C', '#E8543E'],
    defaultTitle: '感谢投喂',
    defaultSubtitle: '特刊回执',
    defaultClosing: '每一次互动和打赏都已印进本期特刊，下次开播再见。',
    defaultStamp: '印制\n完成',
    fonts: ['Noto+Sans+SC:wght@500;700;900', 'JetBrains+Mono:wght@500;700'],
  },
  {
    id: 'letterpress-floral',
    name: '花笺书信手记',
    tagline: '青瓷宣纸 · 题签竖栏 · 素雅书信',
    swatches: ['#F3F5F0', '#2B3D38', '#C25B56'],
    defaultTitle: '见字如晤',
    defaultSubtitle: '心意花笺',
    defaultClosing: '山海自有归期，风雨自有相逢，感谢这一程的偏爱。',
    defaultStamp: '珍重\n收存',
    fonts: ['Noto+Serif+SC:wght@400;600;700', 'ZCOOL+XiaoWei'],
  },
]

export function getThankYouTemplateMeta(id: ThankYouTemplateId): ThankYouTemplateMeta {
  return THANK_YOU_TEMPLATES.find((item) => item.id === id) ?? THANK_YOU_TEMPLATES[0]
}

export interface ThankYouPosterSettings {
  templateId: ThankYouTemplateId
  title: string
  subtitle: string
  closing: string
  stampText: string
  showAvatar: boolean
  showRankNumber: boolean
  showFooterSerial: boolean
  showStreamerBadge: boolean
  limit: number
  sortBy: ThankYouSortBy
  includeFreeGifts: boolean
  includeGuard: boolean
  includeSc: boolean
  blindBoxMode: ThankYouBlindBoxMode
}

export interface ThankYouRenderModel {
  summary: ThankYouSummaryResponse
  users: ThankYouUserEntry[]
  settings: ThankYouPosterSettings
  streamerName: string
  streamerAvatar: string
  periodShort: string
  periodFull: string
  generatedDateText: string
  serialNumber: string
  audienceLabel: string
  totalShownItems: number
}
