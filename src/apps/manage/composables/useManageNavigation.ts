import {
  BookOpen as BookCoins20Filled,
  Bot as Bot24Regular,
  CalendarClock as CalendarClock24Filled,
  ChartLine as AnalyticsSharp,
  ChartNoAxesColumn as StatsChartOutline,
  CirclePlay as PlayCircleOutline,
  Clapperboard,
  Eye,
  Gift,
  History,
  IdCard,
  KeyRound,
  LayoutDashboard as Board24Regular,
  LayoutGrid as GridOutline,
  ListMusic,
  MessageCircleMore as ChatbubbleEllipsesOutline,
  MessageSquare as Chatbox,
  MessageSquareHeart,
  Music as MusicalNotesOutline,
  Music2 as MusicalNote,
  Palette as ColorPaletteOutline,
  Radio as Live24Filled,
  Receipt,
  Settings,
  Ship as VehicleShip24Filled,
  Store as StoreMicrosoft24Regular,
  Tablet as TabletSpeaker24Filled,
  Ticket as Lottery24Filled,
  User,
  Users,
  Users as PeopleQueue24Filled,
  Video as VideoAdd20Filled,
  Wallet,
} from 'lucide-vue-next'
import { computed, type Component, type Ref } from 'vue'

import { FunctionTypes, type ResponseAccountInfo } from '@/api/generated/model'
import { usePersistedStorage } from '@/shared/storage/persist'

export type UserNavGroupId = 'user-assets' | 'user-activity' | 'user-account'
export type StreamerNavGroupId = 'analytics' | 'engagement' | 'visual' | 'danmaku' | 'system'
export type ManageNavGroupId = 'favorites' | 'hidden' | 'user' | UserNavGroupId | StreamerNavGroupId
export type ManageNavGroupKey = `group-${ManageNavGroupId}`

export interface ManageNavItem {
  key: string
  label: string
  description?: string
  icon: Component
  to?: { name: string; query?: Record<string, string> }
  disabled?: boolean
  disabledReason?: string
  group: Exclude<ManageNavGroupId, 'favorites' | 'hidden'>
  accent?: 'brand'
  /** 已在侧边栏顶部拥有独立入口（如主页装修），不重复列在侧边栏分组列表中 */
  hideInSiderList?: boolean
  /** 锁定在侧边栏中始终可见，不允许隐藏（如功能与设置） */
  lockVisible?: boolean
  /** 关联的公开功能开关，供自定义侧栏提示与一键隐藏未开启功能 */
  functionType?: FunctionTypes
}

export type QuickAccessSource = 'favorite' | 'recent' | 'recommended'

export interface ManageQuickAccessEntry {
  item: ManageNavItem
  source: QuickAccessSource
}

export const STREAMER_NAV_GROUP_LABELS: Record<StreamerNavGroupId, string> = {
  analytics: '数据与粉丝',
  engagement: '粉丝互动',
  visual: '直播画面与工具',
  danmaku: '弹幕相关',
  system: '系统与扩展',
}

export const STREAMER_NAV_GROUP_ORDER: StreamerNavGroupId[] = [
  'analytics',
  'engagement',
  'visual',
  'danmaku',
  'system',
]

export const LOCKED_VISIBLE_MENU_KEYS = new Set<string>(['manage-settings'])

const QUICK_ACCESS_TARGET_COUNT = 8
const MAX_RECENT_ITEMS = 12

// 默认高频推荐顺序：未收藏满时按此补齐（含合并进来的主页装修入口）
const DEFAULT_RECOMMENDED_KEYS = [
  'manage-userPageBuilder',
  'manage-obsSceneEditor',
  'live-dashboard',
  'manage-danmuji',
  'manage-songList',
  'manage-questionBox',
  'manage-schedule',
  'manage-point',
  'manage-obsStore',
  'manage-liveRequest',
  'manage-musicRequest',
  'manage-live',
]

// 与侧边栏共用历史持久化 key，保证已有收藏无缝同步
export const favoriteMenuItems = usePersistedStorage<string[]>('Settings.FavoriteMenuItems', [])
export const recentMenuItems = usePersistedStorage<string[]>('vtsuru:settings:recent-manage-menu-items', [])
export const hiddenMenuItems = usePersistedStorage<string[]>('vtsuru:settings:hidden-manage-menu-items', [])

export function isFavoriteMenuItem(key: string): boolean {
  return (favoriteMenuItems.value ?? []).includes(key)
}

export function isHiddenMenuItem(key: string): boolean {
  if (LOCKED_VISIBLE_MENU_KEYS.has(key)) return false
  return (hiddenMenuItems.value ?? []).includes(key)
}

export function setMenuItemHidden(key: string, hidden: boolean) {
  setMenuItemsHidden([key], hidden)
}

export function setMenuItemsHidden(keys: string[], hidden: boolean) {
  const validKeys = hidden ? keys.filter((key) => !LOCKED_VISIBLE_MENU_KEYS.has(key)) : keys
  if (validKeys.length === 0) return
  const keySet = new Set(validKeys)
  const current = hiddenMenuItems.value ?? []
  if (hidden) {
    const next = [...current]
    for (const key of keySet) {
      if (!next.includes(key)) next.push(key)
    }
    hiddenMenuItems.value = next
    const favorites = favoriteMenuItems.value ?? []
    if (favorites.some((key) => keySet.has(key))) {
      favoriteMenuItems.value = favorites.filter((key) => !keySet.has(key))
    }
  } else {
    const next = current.filter((key) => !keySet.has(key))
    if (next.length !== current.length) {
      hiddenMenuItems.value = next
    }
  }
}

export function toggleHiddenMenuItem(key: string) {
  setMenuItemHidden(key, !isHiddenMenuItem(key))
}

export function resetHiddenMenuItems() {
  hiddenMenuItems.value = []
}

export function toggleFavoriteMenuItem(key: string) {
  const list = [...(favoriteMenuItems.value ?? [])]
  const idx = list.indexOf(key)
  if (idx === -1) {
    list.unshift(key)
    setMenuItemHidden(key, false)
  } else {
    list.splice(idx, 1)
  }
  favoriteMenuItems.value = list
}

export function moveFavoriteMenuItem(key: string, direction: -1 | 1) {
  const list = [...(favoriteMenuItems.value ?? [])]
  const idx = list.indexOf(key)
  const targetIdx = idx + direction
  if (idx === -1 || targetIdx < 0 || targetIdx >= list.length) return
  ;[list[idx], list[targetIdx]] = [list[targetIdx], list[idx]]
  favoriteMenuItems.value = list
}

export function clearFavoriteMenuItems() {
  favoriteMenuItems.value = []
}

export function recordRecentMenuItem(key: string) {
  if (!key || key === 'manage-index') return
  const list = (recentMenuItems.value ?? []).filter((item) => item !== key)
  list.unshift(key)
  if (list.length > MAX_RECENT_ITEMS) list.length = MAX_RECENT_ITEMS
  recentMenuItems.value = list
}

const USER_WORKSPACE_ITEMS: ManageNavItem[] = [
  {
    key: 'bili-user-points',
    label: '我的积分',
    description: '各频道积分余额与打卡连签',
    icon: Wallet,
    to: { name: 'bili-user-points' },
    group: 'user-assets',
  },
  {
    key: 'bili-user-grants',
    label: '待领取礼物',
    description: '上舰自动发放与主播定向赠礼',
    icon: Gift,
    to: { name: 'bili-user-grants' },
    group: 'user-assets',
  },
  {
    key: 'bili-user-orders',
    label: '我的订单',
    description: '礼物兑换与服务委托订单',
    icon: Receipt,
    to: { name: 'bili-user-orders' },
    group: 'user-assets',
  },
  {
    key: 'bili-user-history',
    label: '积分记录',
    description: '各频道积分获取与消耗流水',
    icon: History,
    to: { name: 'bili-user-history' },
    group: 'user-assets',
  },
  {
    key: 'bili-user-qa',
    label: '我的提问',
    description: '已发送的提问、回复与追问',
    icon: MessageSquareHeart,
    to: { name: 'bili-user-qa' },
    group: 'user-activity',
  },
  {
    key: 'bili-user-video-collect',
    label: '我的视频投稿',
    description: '视频征集投稿进度与撤回',
    icon: Clapperboard,
    to: { name: 'bili-user-video-collect' },
    group: 'user-activity',
  },
  {
    key: 'bili-user-requests',
    label: '点播与排队',
    description: '点歌与排队历史及自助撤回',
    icon: ListMusic,
    to: { name: 'bili-user-requests' },
    group: 'user-activity',
  },
  {
    key: 'bili-user-fan-card',
    label: '我的粉丝名片',
    description: '生日、称呼读音模板与投递管理',
    icon: IdCard,
    to: { name: 'bili-user-fan-card' },
    group: 'user-account',
  },
  {
    key: 'org-index',
    label: '组织',
    description: '多主播协作与组织管理',
    icon: PeopleQueue24Filled,
    to: { name: 'org-index' },
    group: 'user-account',
  },
  {
    key: 'bili-user-settings',
    label: '账户设置',
    description: '收货地址、密码与 B站绑定',
    icon: Settings,
    to: { name: 'bili-user-settings' },
    group: 'user-account',
  },
]

export function useManageNavigation(accountInfo: Ref<ResponseAccountInfo | null | undefined>) {
  const isBiliVerified = computed(() => Boolean(accountInfo.value?.isBiliVerified))
  const needsEmailVerified = computed(() => accountInfo.value?.isEmailVerified === false)

  const streamerItems = computed<ManageNavItem[]>(() => {
    const emailDisabled = needsEmailVerified.value
    const biliDisabled = !isBiliVerified.value
    const biliReason = biliDisabled ? '需要完成B站认证后才能使用' : undefined

    return [
      // 数据与粉丝
      {
        key: 'manage-live',
        label: '直播记录',
        description: '查看各场直播详情与复盘',
        icon: Live24Filled,
        to: { name: 'manage-live' },
        disabled: emailDisabled,
        group: 'analytics',
      },
      {
        key: 'manage-analyze',
        label: '直播数据',
        description: '统计直播趋势与观众活跃',
        icon: Eye,
        to: { name: 'manage-analyze' },
        disabled: emailDisabled,
        group: 'analytics',
      },
      {
        key: 'manage-history',
        label: '涨粉趋势',
        description: '回溯粉丝与大航海人数变化',
        icon: AnalyticsSharp,
        to: { name: 'manage-history' },
        disabled: emailDisabled,
        group: 'analytics',
      },
      {
        key: 'manage-event',
        label: '事件记录',
        description: '弹幕、礼物、SC 与上舰记录',
        icon: VehicleShip24Filled,
        to: { name: 'manage-event' },
        disabled: emailDisabled,
        group: 'analytics',
      },
      {
        key: 'manage-fans',
        label: '粉丝档案',
        description: '粉丝称呼手记、AI 画像与生日提醒',
        icon: Users,
        to: { name: 'manage-fans' },
        disabled: emailDisabled,
        group: 'analytics',
      },

      // 粉丝互动
      {
        key: 'manage-schedule',
        label: '日程',
        description: '编辑并发布直播日程表',
        icon: CalendarClock24Filled,
        to: { name: 'manage-schedule' },
        disabled: emailDisabled,
        group: 'engagement',
        functionType: FunctionTypes.Schedule,
      },
      {
        key: 'manage-songList',
        label: '歌单',
        description: '维护曲库与观众点歌列表',
        icon: MusicalNote,
        to: { name: 'manage-songList' },
        disabled: emailDisabled,
        group: 'engagement',
        functionType: FunctionTypes.SongList,
      },
      {
        key: 'manage-questionBox',
        label: '提问箱',
        description: '收集回复与 OBS 展示提问',
        icon: Chatbox,
        to: { name: 'manage-questionBox' },
        disabled: emailDisabled,
        group: 'engagement',
        functionType: FunctionTypes.QuestionBox,
      },
      {
        key: 'manage-videoCollect',
        label: '视频征集',
        description: '向观众征集投稿与审核',
        icon: VideoAdd20Filled,
        to: { name: 'manage-videoCollect' },
        disabled: emailDisabled,
        group: 'engagement',
        functionType: FunctionTypes.VideoCollect,
      },
      {
        key: 'manage-point',
        label: '积分商城',
        description: '积分规则与礼物兑换管理',
        icon: BookCoins20Filled,
        to: { name: 'manage-point' },
        disabled: emailDisabled,
        group: 'engagement',
        functionType: FunctionTypes.Point,
      },
      {
        key: 'manage-lottery',
        label: '动态抽奖',
        description: '按动态评论转发抽取中奖',
        icon: Lottery24Filled,
        to: { name: 'manage-lottery' },
        disabled: emailDisabled,
        group: 'engagement',
      },

      // 直播画面与工具
      {
        key: 'manage-userPageBuilder',
        label: '主页装修',
        description: '定制主页壁纸、主题与区块',
        icon: ColorPaletteOutline,
        to: { name: 'manage-userPageBuilder' },
        disabled: emailDisabled,
        group: 'visual',
        accent: 'brand',
        hideInSiderList: true,
      },
      {
        key: 'manage-obsSceneEditor',
        label: 'OBS 场景编辑器',
        description: '画布编排多场景与 OBS 联动',
        icon: Board24Regular,
        to: { name: 'manage-obsSceneEditor' },
        disabled: emailDisabled,
        group: 'visual',
        hideInSiderList: true,
      },
      {
        key: 'manage-obsStore',
        label: 'OBS 组件库',
        description: '配置时钟、字幕、键显等 OBS 组件',
        icon: StoreMicrosoft24Regular,
        to: { name: 'manage-obsStore' },
        disabled: emailDisabled,
        group: 'visual',
      },
      {
        key: 'manage-pngtuber',
        label: 'PNGTuber',
        description: '反应立绘、表情热键与多人联动',
        icon: User,
        to: { name: 'manage-pngtuber' },
        disabled: emailDisabled,
        group: 'visual',
      },
      {
        key: 'manage-tools-dashboard',
        label: '工具箱',
        description: '封面制作、抠图等实用工具',
        icon: GridOutline,
        to: { name: 'manage-tools-dashboard' },
        disabled: emailDisabled,
        group: 'visual',
      },

      // 弹幕相关
      {
        key: 'live-dashboard',
        label: '中控台',
        description: '实时监控直播间数据与互动',
        icon: Board24Regular,
        to: { name: 'live-dashboard' },
        disabled: biliDisabled,
        disabledReason: biliReason,
        group: 'danmaku',
        hideInSiderList: true,
      },
      {
        key: 'manage-danmuji',
        label: '弹幕机',
        description: '自定义直播弹幕样式与展示',
        icon: ChatbubbleEllipsesOutline,
        to: { name: 'manage-danmuji' },
        disabled: biliDisabled,
        disabledReason: biliReason,
        group: 'danmaku',
      },
      {
        key: 'manage-liveRequest',
        label: '弹幕点播',
        description: '观众弹幕、SC 与网页点播队列管理',
        icon: PlayCircleOutline,
        to: { name: 'manage-liveRequest' },
        disabled: biliDisabled,
        disabledReason: biliReason,
        group: 'danmaku',
        functionType: FunctionTypes.SongRequest,
      },
      {
        key: 'manage-liveLottery',
        label: '弹幕抽奖',
        description: '按实时弹幕口令发起抽奖',
        icon: Lottery24Filled,
        to: { name: 'manage-liveLottery' },
        disabled: biliDisabled,
        disabledReason: biliReason,
        group: 'danmaku',
      },
      {
        key: 'manage-musicRequest',
        label: 'BGM 点歌机',
        description: '直播间背景音乐自动点播与连播',
        icon: MusicalNotesOutline,
        to: { name: 'manage-musicRequest' },
        disabled: biliDisabled,
        disabledReason: biliReason,
        group: 'danmaku',
      },
      {
        key: 'manage-liveQueue',
        label: '排队',
        description: '车队/连麦等观众弹幕排队',
        icon: PeopleQueue24Filled,
        to: { name: 'manage-liveQueue' },
        disabled: biliDisabled,
        disabledReason: biliReason,
        group: 'danmaku',
        functionType: FunctionTypes.Queue,
      },
      {
        key: 'manage-speech',
        label: '读弹幕',
        description: 'TTS 语音播报弹幕与礼物',
        icon: TabletSpeaker24Filled,
        to: { name: 'manage-speech' },
        disabled: biliDisabled,
        disabledReason: biliReason,
        group: 'danmaku',
      },
      {
        key: 'manage-danmakuVote',
        label: '弹幕投票',
        description: '实时收集弹幕选项并统计',
        icon: StatsChartOutline,
        to: { name: 'manage-danmakuVote' },
        disabled: biliDisabled,
        disabledReason: biliReason,
        group: 'danmaku',
      },

      // 系统与扩展
      {
        key: 'manage-settings',
        label: '功能与设置',
        description: '总开关、通知、隐私与黑名单',
        icon: Settings,
        to: { name: 'manage-index', query: { tab: 'setting' } },
        disabled: emailDisabled,
        group: 'system',
        lockVisible: true,
      },
      {
        key: 'org-index',
        label: '组织',
        description: '多主播协作与组织管理',
        icon: PeopleQueue24Filled,
        to: { name: 'org-index' },
        disabled: emailDisabled,
        group: 'system',
      },
      {
        key: 'manage-qqBot',
        label: 'QQ 群机器人',
        description: '开播推送与群内互动指令',
        icon: Bot24Regular,
        to: { name: 'manage-qqBot' },
        disabled: emailDisabled,
        group: 'system',
      },
      {
        key: 'manage-apiKeys',
        label: 'API 与推送',
        description: 'API Key、WebSocket 与 Webhook 推送',
        icon: KeyRound,
        to: { name: 'manage-apiKeys' },
        disabled: emailDisabled,
        group: 'system',
      },
    ]
  })

  const streamerItemMap = computed(() => new Map(streamerItems.value.map((item) => [item.key, item])))

  const favoriteItems = computed<ManageNavItem[]>(() => {
    const map = streamerItemMap.value
    return (favoriteMenuItems.value ?? [])
      .map((key) => map.get(key))
      .filter((item): item is ManageNavItem => Boolean(item))
  })

  // 主页快捷入口：主播收藏全部置顶；不足 8 项时按「最近访问 → 默认推荐」去重补齐
  const quickAccessEntries = computed<ManageQuickAccessEntry[]>(() => {
    const map = streamerItemMap.value
    const seen = new Set<string>()
    const result: ManageQuickAccessEntry[] = []

    const pushEntry = (key: string, source: QuickAccessSource) => {
      if (seen.has(key)) return
      const item = map.get(key)
      if (!item) return
      seen.add(key)
      result.push({ item, source })
    }

    for (const key of favoriteMenuItems.value ?? []) {
      pushEntry(key, 'favorite')
    }

    if (result.length < QUICK_ACCESS_TARGET_COUNT) {
      for (const key of recentMenuItems.value ?? []) {
        if (result.length >= QUICK_ACCESS_TARGET_COUNT) break
        pushEntry(key, 'recent')
      }
    }

    if (result.length < QUICK_ACCESS_TARGET_COUNT) {
      // 默认推荐兜底时，优先推荐当前账号立即可用且未被侧栏隐藏的功能
      const availableRecommended = DEFAULT_RECOMMENDED_KEYS.filter((key) => !isHiddenMenuItem(key))
      const orderedRecommended = [
        ...availableRecommended.filter((key) => {
          const item = map.get(key)
          return item && !item.disabled
        }),
        ...availableRecommended.filter((key) => {
          const item = map.get(key)
          return item && item.disabled
        }),
      ]
      for (const key of orderedRecommended) {
        if (result.length >= QUICK_ACCESS_TARGET_COUNT) break
        pushEntry(key, 'recommended')
      }
    }

    return result
  })

  const groupedStreamerItems = computed(() =>
    STREAMER_NAV_GROUP_ORDER.map((groupId) => ({
      id: groupId,
      label: STREAMER_NAV_GROUP_LABELS[groupId],
      items: streamerItems.value.filter((item) => item.group === groupId),
    })).filter((group) => group.items.length > 0),
  )

  const siderStreamerGroups = computed(() =>
    STREAMER_NAV_GROUP_ORDER.map((groupId) => ({
      id: groupId,
      label: STREAMER_NAV_GROUP_LABELS[groupId],
      items: streamerItems.value.filter((item) => item.group === groupId && !item.hideInSiderList),
    })).filter((group) => group.items.length > 0),
  )

  return {
    isBiliVerified,
    needsEmailVerified,
    userItems: USER_WORKSPACE_ITEMS,
    streamerItems,
    streamerItemMap,
    favoriteMenuItems,
    recentMenuItems,
    hiddenMenuItems,
    favoriteItems,
    quickAccessEntries,
    groupedStreamerItems,
    siderStreamerGroups,
    isFavorite: isFavoriteMenuItem,
    isHidden: isHiddenMenuItem,
    toggleFavorite: toggleFavoriteMenuItem,
    moveFavorite: moveFavoriteMenuItem,
    clearFavorites: clearFavoriteMenuItems,
    setItemHidden: setMenuItemHidden,
    setItemsHidden: setMenuItemsHidden,
    toggleHidden: toggleHiddenMenuItem,
    resetHidden: resetHiddenMenuItems,
    recordRecent: recordRecentMenuItem,
  }
}
