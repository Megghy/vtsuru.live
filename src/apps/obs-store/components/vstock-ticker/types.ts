import type { ObsWidgetTheme } from '@/apps/obs-store/components/shared/theme'
import type { VStockColorScheme, VStockWidgetData } from '@/shared/api/vstock'

export type { VStockColorScheme }
export type VStockTickerLayout = 'card' | 'ticker'

export interface VStockTickerState {
  roomId: number | null
  layout: VStockTickerLayout
  theme: ObsWidgetTheme
  accentColor: string
  colorScheme: VStockColorScheme
  showSparkline: boolean
  showClub: boolean
  showWatermark: boolean
  fontFamily: string
}

export type VStockTickerAction = Record<string, never>

export const DEFAULT_VSTOCK_TICKER_STATE: VStockTickerState = {
  roomId: null,
  layout: 'card',
  theme: 'card',
  accentColor: '#38bdf8',
  colorScheme: 'cn',
  showSparkline: true,
  showClub: true,
  showWatermark: true,
  fontFamily: '',
}

export const SAMPLE_VSTOCK_WIDGET_DATA: VStockWidgetData = {
  roomId: 22637261,
  anchorName: '示例主播',
  agency: '个人势',
  avatarUrl: null,
  medalName: '小股东',
  status: 'normal',
  isLiving: true,
  currentPrice: 14.82,
  previousClosePrice: 13.65,
  changePct: 8.57,
  nav: 13.2,
  pbRatio: 1.12,
  longShares: 4280,
  shortShares: 620,
  volume24h: 38420,
  sparkline: [12.9, 13.15, 13.4, 13.25, 13.65, 14.1, 14.55, 14.82],
  intradayPoints: [
    { time: 1, price: 13.65 },
    { time: 2, price: 13.72 },
    { time: 3, price: 13.9 },
    { time: 4, price: 13.84 },
    { time: 5, price: 14.15 },
    { time: 6, price: 14.32 },
    { time: 7, price: 14.28 },
    { time: 8, price: 14.6 },
    { time: 9, price: 14.82 },
  ],
  club: {
    level: 3,
    memberCount: 18,
    chiefName: '头号护盘手',
    chiefAvatarUrl: null,
    bannerSlogan: '全仓锁死绝不松手',
    liveSupportCount: 9,
  },
  stockUrl: 'https://vstock.icu/stock/22637261',
  updatedAt: new Date().toISOString(),
}
