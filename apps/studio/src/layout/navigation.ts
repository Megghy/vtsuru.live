import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  CalendarClock,
  Clapperboard,
  Coins,
  Eye,
  Gift,
  History,
  IdCard,
  LayoutDashboard,
  LayoutGrid,
  ListMusic,
  ListOrdered,
  MessageSquareHeart,
  MessageSquareMore,
  MessagesSquare,
  Music,
  Palette,
  PlayCircle,
  Radio,
  Receipt,
  Settings,
  Ship,
  Store,
  Ticket,
  Users,
  Video,
  Volume2,
  Vote,
  Wallet,
  Wrench,
} from 'lucide-react'

export type ManageWorkspaceKind = 'streamer' | 'user'

export interface ManageNavItem {
  id: string
  to: string
  label: string
  icon: LucideIcon
  requiresBiliVerified?: boolean
  requiresBiliAuth?: boolean
  badge?: string
}

export interface ManageNavGroup {
  id: string
  label: string
  items: ManageNavItem[]
}

export const STREAMER_TOP_ACTIONS: ManageNavItem[] = [
  { id: 'manage-index', to: '/manage', label: '控制台总览', icon: LayoutDashboard },
  {
    id: 'manage-user-page-builder',
    to: '/manage/user-page-builder',
    label: '主页装修',
    icon: Palette,
  },
  {
    id: 'manage-obs-scene-editor',
    to: '/manage/obs-scene-editor',
    label: 'OBS 场景编辑器',
    icon: LayoutGrid,
  },
]

export const STREAMER_NAV_GROUPS: ManageNavGroup[] = [
  {
    id: 'common',
    label: '常用',
    items: [
      { id: 'manage-history', to: '/manage/history', label: '粉丝与历史', icon: Activity },
      { id: 'manage-live', to: '/manage/live', label: '直播记录', icon: Radio },
      { id: 'manage-analyze', to: '/manage/analyze', label: '直播数据', icon: Eye },
      { id: 'org-index', to: '/org', label: '组织协作', icon: Building2 },
    ],
  },
  {
    id: 'data',
    label: '数据',
    items: [
      { id: 'manage-fans', to: '/manage/fans', label: '粉丝档案', icon: Users },
      { id: 'manage-event', to: '/manage/event', label: '舰长与 SC', icon: Ship },
      { id: 'manage-point', to: '/manage/point', label: '积分与商城', icon: Coins },
    ],
  },
  {
    id: 'tools',
    label: '互动与工具',
    items: [
      { id: 'manage-schedule', to: '/manage/schedule', label: '日程表', icon: CalendarClock },
      { id: 'manage-song-list', to: '/manage/song-list', label: '歌单管理', icon: Music },
      {
        id: 'manage-question-box',
        to: '/manage/question-box',
        label: '提问箱 (棉花糖)',
        icon: MessageSquareHeart,
      },
      { id: 'manage-video-collect', to: '/manage/video-collect', label: '视频征集', icon: Video },
      { id: 'manage-lottery', to: '/manage/lottery', label: '动态抽奖', icon: Ticket },
      { id: 'manage-forum', to: '/manage/forum', label: '粉丝讨论区', icon: MessagesSquare },
      { id: 'manage-obs-store', to: '/manage/obs-store', label: 'OBS 组件库', icon: Store },
      { id: 'manage-tools', to: '/manage/tools', label: '工具箱', icon: Wrench },
      { id: 'manage-qq-bot', to: '/manage/qq-bot', label: 'QQ 群机器人', icon: Bot },
    ],
  },
  {
    id: 'danmaku',
    label: '弹幕实时互动',
    items: [
      {
        id: 'live-dashboard',
        to: '/live-dashboard',
        label: '实时播控台',
        icon: BarChart3,
        requiresBiliVerified: true,
      },
      {
        id: 'manage-danmuji',
        to: '/manage/danmuji',
        label: '弹幕机',
        icon: MessageSquareMore,
        requiresBiliVerified: true,
      },
      {
        id: 'manage-live-request',
        to: '/manage/live-request',
        label: '弹幕点播',
        icon: PlayCircle,
        requiresBiliVerified: true,
      },
      {
        id: 'manage-music-request',
        to: '/manage/music-request',
        label: '点歌机',
        icon: ListMusic,
        requiresBiliVerified: true,
      },
      {
        id: 'manage-queue',
        to: '/manage/queue',
        label: '弹幕排队',
        icon: ListOrdered,
        requiresBiliVerified: true,
      },
      {
        id: 'manage-live-lottery',
        to: '/manage/live-lottery',
        label: '弹幕抽奖',
        icon: Gift,
        requiresBiliVerified: true,
      },
      {
        id: 'manage-vote',
        to: '/manage/vote',
        label: '弹幕投票',
        icon: Vote,
        requiresBiliVerified: true,
      },
      {
        id: 'manage-speech',
        to: '/manage/speech',
        label: '语音读弹幕',
        icon: Volume2,
        requiresBiliVerified: true,
      },
    ],
  },
]

export const USER_NAV_GROUPS: ManageNavGroup[] = [
  {
    id: 'user-assets',
    label: '资产与订单',
    items: [
      { id: 'user-points', to: '/manage/user/points', label: '我的积分', icon: Wallet },
      { id: 'user-grants', to: '/manage/user/grants', label: '待领取礼物', icon: Gift },
      { id: 'user-orders', to: '/manage/user/orders', label: '我的订单', icon: Receipt },
      { id: 'user-history', to: '/manage/user/history', label: '积分流水', icon: History },
    ],
  },
  {
    id: 'user-activity',
    label: '我的互动',
    items: [
      {
        id: 'user-qa',
        to: '/manage/user/qa',
        label: '我的棉花糖',
        icon: MessageSquareHeart,
        requiresBiliAuth: false,
      },
      {
        id: 'user-video-collect',
        to: '/manage/user/video-collect',
        label: '我的视频投稿',
        icon: Clapperboard,
      },
      {
        id: 'user-requests',
        to: '/manage/user/requests',
        label: '点播与排队',
        icon: ListMusic,
      },
    ],
  },
  {
    id: 'user-account',
    label: '账号',
    items: [
      { id: 'user-fan-card', to: '/manage/user/fan-card', label: '我的粉丝名片', icon: IdCard },
      {
        id: 'user-settings',
        to: '/manage/user/settings',
        label: '账户设置',
        icon: Settings,
        requiresBiliAuth: false,
      },
    ],
  },
]

export const FOOTER_LINKS = [
  { to: '/download', label: '桌面客户端', icon: Radio },
  { to: '/docs', label: '使用文档', icon: BookOpen },
  { to: '/feedback', label: '问题反馈', icon: MessageSquareMore },
  { to: '/about', label: '关于', icon: LayoutDashboard },
] as const

export function findNavTitleByPath(pathname: string): string {
  const all: ManageNavItem[] = [
    ...STREAMER_TOP_ACTIONS,
    ...STREAMER_NAV_GROUPS.flatMap((g) => g.items),
    ...USER_NAV_GROUPS.flatMap((g) => g.items),
  ]
  const exact = all.find((item) => item.to === pathname)
  if (exact) return exact.label
  const prefix = all
    .filter((item) => item.to !== '/manage' && pathname.startsWith(`${item.to}/`))
    .toSorted((a, b) => b.to.length - a.to.length)[0]
  return prefix?.label ?? 'VTsuru 工作台'
}
