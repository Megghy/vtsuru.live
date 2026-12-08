import type { ObsDisplayCurrent, ObsDisplayFooterTag, ObsDisplayItem } from '@/apps/obs/components/shared/obsDisplay'
import type { ObsWidgetModuleId } from '@/apps/obs/core/obsWidgetConfig'

export interface ObsListDemoData {
  title: string
  countText: string
  current: ObsDisplayCurrent
  items: ObsDisplayItem[]
  footerTags: ObsDisplayFooterTag[]
}

export function getObsListDemoData(moduleId: ObsWidgetModuleId): ObsListDemoData {
  const now = Date.now()
  switch (moduleId) {
    case 'live-request':
      return {
        title: '弹幕点播',
        countText: '已有 4 首',
        current: {
          active: true,
          title: '群青',
          subtitle: '星野观测站',
          emptyText: '暂无处理中项目',
          badges: [{ text: 'SC ¥30', tone: 'accent' }],
          progress: {
            currentMs: 92000,
            durationMs: 245000,
            isPlaying: true,
            receivedAtMs: now,
          },
        },
        items: [
          {
            id: 'demo-lr-1',
            primary: 'lemon',
            secondary: '米津玄师 · 轻快版本',
            badges: [
              { text: 'SC ¥50', tone: 'accent' },
              { text: '白露未晞', tone: 'muted' },
              { text: '小行星 12', tone: 'muted' },
            ],
          },
          {
            id: 'demo-lr-2',
            primary: '晴天',
            secondary: '周杰伦',
            badges: [{ text: '云端守望', tone: 'muted' }],
          },
          {
            id: 'demo-lr-3',
            primary: '夜に駆ける',
            secondary: 'YOASOBI · 升半调',
            badges: [{ text: '主播添加', tone: 'accent' }],
          },
          {
            id: 'demo-lr-4',
            primary: '光るなら',
            secondary: 'Goose house',
            badges: [{ text: '小橘子', tone: 'muted' }],
          },
        ],
        footerTags: [
          { type: 'prefix', label: '前缀', value: '点歌' },
          { type: 'allow', label: '允许', value: '所有弹幕' },
          { type: 'sc', label: 'SC点歌', value: '> ¥30' },
          { type: 'medal', label: '粉丝牌', value: '佩戴' },
        ],
      }

    case 'live-request-today':
      return {
        title: '今日已唱',
        countText: '已唱 3 首',
        current: {
          active: true,
          title: '打上花火',
          subtitle: '星野观测站 · 最新完成',
          emptyText: '今日暂无已唱曲目',
        },
        items: [
          {
            id: 'demo-lrt-1',
            primary: '打上花火',
            secondary: 'DAOKO × 米津玄师',
            timestampText: '20:42',
            badges: [
              { text: 'SC ¥30', tone: 'accent' },
              { text: '星野观测站', tone: 'muted' },
            ],
          },
          {
            id: 'demo-lrt-2',
            primary: '小半',
            secondary: '陈粒',
            timestampText: '20:31',
            badges: [{ text: '小橘子', tone: 'muted' }],
          },
          {
            id: 'demo-lrt-3',
            primary: 'Lemon',
            secondary: '米津玄师',
            timestampText: '20:15',
            badges: [{ text: '主播添加', tone: 'accent' }],
          },
        ],
        footerTags: [],
      }

    case 'music-request':
      return {
        title: '点歌机',
        countText: '待播 3 首',
        current: {
          active: true,
          title: 'アイドル (Idol)',
          subtitle: '小橘子',
          emptyText: '暂无点歌',
          badges: [{ text: 'YOASOBI', tone: 'muted' }],
          lyric: '無敵の笑顔で荒らすメディア',
          progress: {
            currentMs: 68000,
            durationMs: 213000,
            isPlaying: true,
            receivedAtMs: now,
          },
        },
        items: [
          {
            id: 'demo-mr-1',
            primary: 'KICK BACK',
            secondary: '米津玄师',
            badges: [
              { text: '置顶', tone: 'accent' },
              { text: '云端守望', tone: 'default' },
            ],
          },
          {
            id: 'demo-mr-2',
            primary: '花海',
            secondary: '周杰伦',
            badges: [{ text: '白露未晞', tone: 'default' }],
          },
          {
            id: 'demo-mr-3',
            primary: '怪物',
            secondary: 'YOASOBI',
            badges: [{ text: '主播添加', tone: 'default' }],
          },
        ],
        footerTags: [],
      }

    case 'queue':
    default:
      return {
        title: '排队 · 4人车',
        countText: '等待 5 人 · 2 车',
        current: {
          active: true,
          title: '本局车队（3/4）',
          subtitle: '第 2 车进行中 · 缺 1 人',
          hideAvatar: true,
          emptyText: '等待发车',
          members: [
            { id: 'm1', name: '星野观测站', subtitle: '辅助位' },
            { id: 'm2', name: '白露未晞', subtitle: '输出位' },
            { id: 'm3', name: '小橘子', subtitle: '自由位' },
          ],
        },
        items: [
          {
            id: 'demo-q-1',
            primary: '云端守望',
            secondary: '可补任何位置',
            badges: [
              { text: '下一车', tone: 'success' },
              { text: 'SC ¥30', tone: 'warning' },
            ],
          },
          {
            id: 'demo-q-2',
            primary: '青空之约',
            secondary: '只玩奶妈',
            badges: [
              { text: '下一车', tone: 'success' },
              { text: '星屑 15', tone: 'muted' },
            ],
          },
          {
            id: 'demo-q-3',
            primary: '月见草',
            badges: [{ text: '舰长', tone: 'danger' }],
          },
        ],
        footerTags: [
          { type: 'prefix', label: '弹幕', value: '排队' },
          { type: 'allow', label: '允许', value: '所有弹幕' },
          { type: 'medal', label: '粉丝牌', value: '无需' },
        ],
      }
  }
}
