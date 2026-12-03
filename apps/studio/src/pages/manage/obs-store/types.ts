export { GAMEPAD_BODY_OPTIONS } from '@vtsuru/scene-core/obs-scene'

import { DEFAULT_WHEEL_SEGMENTS, type WheelSegment } from '@vtsuru/shared'
import type { LucideIcon } from 'lucide-react'
import {
  Bell,
  Calendar,
  CheckSquare,
  Clock,
  Coins,
  Disc3,
  Film,
  Gamepad2,
  Gift,
  Keyboard,
  Layers,
  Mic,
  Music2,
  Package,
  Radio,
  Sparkles,
  Subtitles,
  Target,
  UserCheck,
  Wrench,
} from 'lucide-react'

export type ObsWidgetCategory = 'all' | 'widget' | 'input' | 'utility' | 'interactive'

export interface ObsCategoryMeta {
  id: ObsWidgetCategory
  name: string
  description: string
  icon: LucideIcon
}

export const OBS_CATEGORIES: ObsCategoryMeta[] = [
  { id: 'all', name: '全部组件', description: '查看所有独立 OBS 浏览器源挂件', icon: Layers },
  {
    id: 'widget',
    name: '画面挂件',
    description: '时钟、目标、日程、音乐、状态看板等视觉小部件',
    icon: Sparkles,
  },
  {
    id: 'input',
    name: '外设输入',
    description: '手柄、键盘按键、小猫打字等设备输入投屏',
    icon: Gamepad2,
  },
  { id: 'utility', name: '实用辅助', description: '计数器、待办清单等直播流程工具', icon: Wrench },
  {
    id: 'interactive',
    name: '直播互动',
    description: '事件播报、盲盒、转盘、表情热度、PNGTuber 等互动挂件',
    icon: Bell,
  },
]

export interface ObsWidgetCatalogMeta {
  id: string
  name: string
  category: Exclude<ObsWidgetCategory, 'all'>
  desc: string
  tags: string[]
  icon: LucideIcon
  urlOnly?: boolean
  supportsDanmaku?: boolean
}

export const OBS_WIDGET_CATALOG: ObsWidgetCatalogMeta[] = [
  {
    id: 'goal',
    name: '目标进度与耐久加钟',
    category: 'widget',
    desc: '支持普通目标条、耐久倒计时与组合模式，含阶段里程碑',
    tags: ['舰长', '耐久', '里程碑'],
    icon: Target,
    supportsDanmaku: true,
  },
  {
    id: 'alert-box',
    name: '事件播报提醒盒',
    category: 'interactive',
    desc: '新上舰、SC、礼物、积分兑换、签到与关注弹窗播报',
    tags: ['播报', '音效', '规则'],
    icon: Bell,
    supportsDanmaku: true,
  },
  {
    id: 'live-hud',
    name: '直播间状态看板',
    category: 'widget',
    desc: '实时聚合在线、点赞、粉丝、舰长数与开播时长',
    tags: ['数据', 'HUD', '状态'],
    icon: Radio,
    supportsDanmaku: true,
  },
  {
    id: 'gift-board',
    name: '本场感谢榜与舰长墙',
    category: 'widget',
    desc: '支持投喂排行、感谢流、大航海三榜与自动轮播',
    tags: ['榜单', '礼物', '大航海'],
    icon: Gift,
    supportsDanmaku: true,
  },
  {
    id: 'schedule',
    name: '直播日程表挂件',
    category: 'widget',
    desc: '在画面角落展示本周直播安排，支持清单、双列与 7 日条',
    tags: ['排班', '周表'],
    icon: Calendar,
  },
  {
    id: 'now-playing',
    name: '正在播放音乐与歌词条',
    category: 'widget',
    desc: '联动点歌机或手动编排曲目与 LRC 时间轴歌词',
    tags: ['音乐', '黑胶', 'LRC'],
    icon: Disc3,
  },
  {
    id: 'checklist',
    name: '直播话题与待办清单',
    category: 'utility',
    desc: '实时勾选当前议题状态，支持杂谈/歌回/游戏预设模板',
    tags: ['待办', '流程'],
    icon: CheckSquare,
  },
  {
    id: 'mystery-box',
    name: '盲盒拆盒与盈亏统计',
    category: 'interactive',
    desc: '实时记录盲盒开箱次数、总盈亏与欧皇榜',
    tags: ['盲盒', '盈亏', '排行'],
    icon: Package,
    supportsDanmaku: true,
  },
  {
    id: 'emote-hype',
    name: '氛围热度槽与表情喷泉',
    category: 'interactive',
    desc: '弹幕热词充能计数并触发全屏表情粒子喷泉',
    tags: ['热度', '热词', '粒子'],
    icon: Sparkles,
    supportsDanmaku: true,
  },
  {
    id: 'point-showcase',
    name: '积分商城与签到榜',
    category: 'interactive',
    desc: '自动轮播积分可兑换商品与连续签到排行',
    tags: ['积分', '商城', '签到'],
    icon: Coins,
  },
  {
    id: 'video-collect',
    name: '视频征集投稿角标',
    category: 'widget',
    desc: '展示当前茶话会鉴赏视频信息与征集活动进度',
    tags: ['征集', '鉴赏'],
    icon: Film,
  },
  {
    id: 'song-picker',
    name: '曲库展示与盲抽翻牌',
    category: 'interactive',
    desc: '按语种与标签筛选歌单，一键随机盲抽演唱曲目',
    tags: ['抽歌', '盲抽'],
    icon: Music2,
  },
  {
    id: 'voice-avatars',
    name: '连麦语音头像灯',
    category: 'interactive',
    desc: '最多 8 位连麦成员头像排列与语音说话高亮',
    tags: ['连麦', 'VAD'],
    icon: Mic,
  },
  {
    id: 'gamepad',
    name: '游戏手柄操作投屏',
    category: 'input',
    desc: '21 款 Xbox / PS / Switch Pro 皮肤，纯 URL 参数驱动 60fps 回显',
    tags: ['手柄', '60fps', 'URL'],
    icon: Gamepad2,
    urlOnly: true,
  },
  {
    id: 'keycast',
    name: '键鼠映射与按键投屏',
    category: 'input',
    desc: '支持悬浮按键条与桌面级键盘鼠标热力画布',
    tags: ['键盘', '鼠标', '热力图'],
    icon: Keyboard,
  },
  {
    id: 'typing-cat',
    name: '小猫打字 (3D 桌宠)',
    category: 'input',
    desc: 'Three.js 实时 3D 桌宠，支持 6 种毛色、19 项体型、配饰与摸头互动',
    tags: ['3D', '猫猫', '打字'],
    icon: Sparkles,
    supportsDanmaku: true,
  },
  {
    id: 'counter',
    name: '直播挑战计数器',
    category: 'utility',
    desc: '记录死亡次数、连胜或挑战目标，支持步长与进度条',
    tags: ['计数', '挑战'],
    icon: Sparkles,
  },
  {
    id: 'clock',
    name: '时钟与倒计时',
    category: 'widget',
    desc: '13 款高质感视觉主题，支持时钟、倒计时与秒表模式',
    tags: ['13主题', '倒计时', '秒表'],
    icon: Clock,
  },
  {
    id: 'wheel',
    name: '直播大转盘',
    category: 'interactive',
    desc: '自定义权重扇区与预设模板，物理阻尼动画同步开奖',
    tags: ['转盘', '抽奖', '权重'],
    icon: Sparkles,
  },
  {
    id: 'subtitle',
    name: '实时语音字幕条',
    category: 'widget',
    desc: '支持 Web Speech 实时语音识别推流与自定义描边排版',
    tags: ['字幕', '语音识别'],
    icon: Subtitles,
  },
  {
    id: 'pngtuber',
    name: 'PNGTuber 反应立绘',
    category: 'interactive',
    desc: '5 槽位立绘、配饰、VAD 阈值、.zip 模型包导入导出与多人联动房',
    tags: ['立绘', '联动房', '素材库'],
    icon: UserCheck,
  },
]

export const OBS_WIDGET_THEME_OPTIONS = [
  { label: '悬浮卡片', value: 'card' },
  { label: '极简透明', value: 'minimal' },
  { label: '赛博霓虹', value: 'neon' },
  { label: '玻璃拟态', value: 'glass' },
] as const

export const CLOCK_THEME_PRESETS = [
  { id: 'casio', name: '复古电子表 (Casio)' },
  { id: 'flip', name: '机械翻页钟 (Flip)' },
  { id: 'swiss', name: '瑞士现代版式 (Swiss)' },
  { id: 'tactical', name: '赛博战术 HUD (Tactical)' },
  { id: 'pill', name: '灵动悬浮胶囊 (Pill)' },
  { id: 'minimal', name: '纯字极简无框 (Minimal)' },
  { id: 'cute', name: '软萌猫耳气泡 (Cute)' },
  { id: 'vintage', name: '纯透连笔花体 (Vintage)' },
  { id: 'fresh', name: '清新日系微风 (Fresh)' },
  { id: 'pixel', name: '8-Bit 像素街机 (Pixel)' },
  { id: 'dotmatrix', name: 'LED 点阵屏 (Dot Matrix)' },
  { id: 'calculator', name: '太阳能计算器 (Calculator)' },
  { id: 'nixie', name: '真空辉光管 (Nixie)' },
] as const

export const WHEEL_PRESETS: Record<
  string,
  {
    name: string
    title: string
    segments: readonly WheelSegment[]
  }
> = {
  punish: {
    name: '整活惩罚转盘',
    title: '惩罚大转盘',
    segments: DEFAULT_WHEEL_SEGMENTS,
  },
  song: {
    name: '歌回随机盲抽',
    title: '今天唱哪首',
    segments: [
      { id: 's1', label: '拿手曲目', color: '#ec4899', weight: 3 },
      { id: 's2', label: '二次元燃曲', color: '#6366f1', weight: 3 },
      { id: 's3', label: '抒情慢歌', color: '#14b8a6', weight: 2 },
      { id: 's4', label: '挑战高难度', color: '#f97316', weight: 1 },
      { id: 's5', label: '清唱一段', color: '#8b5cf6', weight: 2 },
    ],
  },
  gift: {
    name: '福利抽奖转盘',
    title: '舰长福利池',
    segments: [
      { id: 'g1', label: '感谢参与', color: '#64748b', weight: 5 },
      { id: 'g2', label: '手写签名卡', color: '#f43f5e', weight: 2 },
      { id: 'g3', label: '点歌特权一次', color: '#3b82f6', weight: 3 },
      { id: 'g4', label: '定制语音条', color: '#10b981', weight: 2 },
      { id: 'g5', label: '神秘周边一份', color: '#eab308', weight: 1 },
    ],
  },
}

export const CHECKLIST_TEMPLATES = [
  {
    id: 'talk',
    name: '杂谈话题',
    title: '今日杂谈清单',
    subtitle: 'TALK TOPICS',
    items: [
      { id: 't1', text: '开场闲聊与近况分享', status: 'done' },
      { id: 't2', text: '读棉花糖 & 弹幕互动', status: 'active' },
      { id: 't3', text: '本周趣事与热点吐槽', status: 'pending' },
      { id: 't4', text: '下播预告与晚安环节', status: 'pending' },
    ],
  },
  {
    id: 'singing',
    name: '歌回流程',
    title: '今晚歌回安排',
    subtitle: 'SINGING STREAM',
    items: [
      { id: 's1', text: '开嗓热身曲 2 首', status: 'done' },
      { id: 's2', text: '观众点歌自由演唱', status: 'active' },
      { id: 's3', text: '歌单盲抽挑战环节', status: 'pending' },
      { id: 's4', text: '舰长专属加歌', status: 'pending' },
    ],
  },
  {
    id: 'gaming',
    name: '游戏挑战',
    title: '今晚通关目标',
    subtitle: 'GAME CHALLENGE',
    items: [
      { id: 'g1', text: '整理配装与路线规划', status: 'done' },
      { id: 'g2', text: '推进主线章节', status: 'active' },
      { id: 'g3', text: '单挑隐藏 Boss', status: 'pending' },
      { id: 'g4', text: '通关复盘与惩罚结算', status: 'pending' },
    ],
  },
] as const

export const TYPING_CAT_COATS = [
  { id: 'tuxedo', name: '奶牛猫' },
  { id: 'orange', name: '橘猫' },
  { id: 'tabby', name: '狸花猫' },
  { id: 'calico', name: '三花猫' },
  { id: 'white', name: '白猫' },
  { id: 'blue', name: '蓝灰猫' },
] as const

export const TYPING_CAT_DESK_THEMES = [
  { id: 'classic', name: '经典复古' },
  { id: 'dark', name: '暗黑机械' },
  { id: 'sakura', name: '樱花粉甜' },
  { id: 'mint', name: '薄荷奶油' },
  { id: 'cyber', name: '赛博霓虹' },
] as const

export const TYPING_CAT_SHAPE_SPECS = [
  { key: 'headSize', label: '头的大小', min: 0.75, max: 1.5, defaultValue: 0.86 },
  { key: 'headW', label: '头的宽度', min: 0.8, max: 1.35, defaultValue: 0.94 },
  { key: 'headH', label: '头的高度', min: 0.75, max: 1.25, defaultValue: 1.01 },
  { key: 'neck', label: '头的高低', min: -0.3, max: 0.3, defaultValue: 0.02 },
  { key: 'neckW', label: '脖子宽度', min: 0.8, max: 2.2, defaultValue: 1.31 },
  { key: 'earSize', label: '耳朵大小', min: 0.5, max: 1.6, defaultValue: 1.05 },
  { key: 'earSpread', label: '耳朵间距', min: 0.6, max: 1.4, defaultValue: 0.95 },
  { key: 'eyeSize', label: '眼睛大小', min: 0.6, max: 1.8, defaultValue: 1.2 },
  { key: 'eyeSpread', label: '眼睛间距', min: 0.6, max: 1.5, defaultValue: 0.9 },
  { key: 'eyeY', label: '眼睛高低', min: -0.25, max: 0.4, defaultValue: 0.31 },
  { key: 'eyeTilt', label: '眼睛角度', min: -0.7, max: 0.7, defaultValue: -0.08 },
  { key: 'bodyW', label: '身体宽度', min: 0.7, max: 1.5, defaultValue: 0.86 },
  { key: 'bodyH', label: '身体高度', min: 0.8, max: 1.3, defaultValue: 0.98 },
  { key: 'legThick', label: '腿的粗细', min: 0.5, max: 1.7, defaultValue: 0.97 },
  { key: 'legGap', label: '两腿间距', min: 0.5, max: 1.8, defaultValue: 1 },
  { key: 'footSize', label: '脚的大小', min: 0.6, max: 1.7, defaultValue: 0.89 },
  { key: 'tailThick', label: '尾巴粗细', min: 0.4, max: 1.7, defaultValue: 0.73 },
  { key: 'shoulderW', label: '肩颈宽度', min: 0.8, max: 1.6, defaultValue: 1.15 },
  { key: 'whiskY', label: '胡子高低', min: -0.15, max: 0.25, defaultValue: 0.08 },
] as const
