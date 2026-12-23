export type ClockMode = 'clock' | 'countdown' | 'stopwatch'

export type ClockTheme =
  | 'casio' // 复古电子表 / 卡西欧 LCD
  | 'flip' // 拟物机械翻页钟
  | 'swiss' // 瑞士现代杂志版式
  | 'tactical' // 赛博战术 HUD 仪表
  | 'pill' // 灵动悬浮胶囊条
  | 'minimal' // 极简纯字无框
  | 'cute' // 萌系猫耳 / 治愈气泡
  | 'vintage' // 纯透连笔花体字 (Script / Cursive)
  | 'fresh' // 清新自然 / 日系微风
  | 'pixel' // 8-Bit 复古街机像素
  | 'dotmatrix' // 工业 LED 点阵屏
  | 'calculator' // 太阳能学生科学计算器
  | 'nixie' // 辉光管 / 命运石之门世界线变动率

export interface ClockState {
  mode: ClockMode
  theme: ClockTheme

  // 自定义颜色与外观控制
  accentColor: string // 强调色（指针/发光/高亮）
  textColor: string // 自定义文字色（空字符串表示遵循主题默认）
  bgColor: string // 自定义背景底色（空字符串表示遵循主题默认）
  bgOpacity: number // 背景不透明度 0 ~ 100
  fontFamily?: string // 自定义字体（空字符串表示遵循主题默认）

  // 文本内容
  title: string
  subtitle: string

  // 格式开关
  is24Hour: boolean
  showSeconds: boolean
  showMilliseconds: boolean
  showDate: boolean
  showDayOfWeek: boolean
  showProgress: boolean

  // 倒计时与计时器数据
  countdownDuration: number // 倒计时总秒数 (例如 300 = 5分钟)
  targetTimestamp: number // 绝对目标截止时间戳
  timerRunning: boolean // 计时器是否运行中
  timerStartTime: number // 启动时间戳
  timerElapsed: number // 已耗费毫秒数
  timerEndText: string // 倒计时归零文案
}

export type ClockAction =
  | { type: 'START_TIMER'; timestamp?: number }
  | { type: 'PAUSE_TIMER'; elapsed?: number }
  | { type: 'RESET_TIMER'; duration?: number }
  | { type: 'SET_COUNTDOWN'; seconds: number }
  | { type: 'QUICK_ADD_TIME'; seconds: number }

export const DEFAULT_CLOCK_STATE: ClockState = {
  mode: 'clock',
  theme: 'casio',
  accentColor: '#38bdf8',
  textColor: '',
  bgColor: '',
  bgOpacity: 90,
  fontFamily: '',
  title: '',
  subtitle: '',

  is24Hour: true,
  showSeconds: true,
  showMilliseconds: false,
  showDate: true,
  showDayOfWeek: true,
  showProgress: true,

  countdownDuration: 300,
  targetTimestamp: 0,
  timerRunning: false,
  timerStartTime: 0,
  timerElapsed: 0,
  timerEndText: 'LIVE NOW',
}

export interface ClockPresetOption {
  id: ClockTheme
  name: string
  archetype: string
  description: string
  tag: string
}

export const CLOCK_THEME_PRESETS: ClockPresetOption[] = [
  {
    id: 'casio',
    name: '复古电子表',
    archetype: 'Digital LCD Watch',
    description: '双层液晶屏、点阵星期框、7 段数码管暗底发光与斜切表壳',
    tag: '经典 / 电子表',
  },
  {
    id: 'flip',
    name: '机械翻页钟',
    archetype: 'Split-Flap 3D',
    description: '折叠翻牌时钟，每位数字为独立翻页卡片',
    tag: '拟物 / 机械',
  },
  {
    id: 'swiss',
    name: '瑞士现代版式',
    archetype: 'Editorial Grid',
    description: '无衬线大字时间，细线与双行排版呈现日期与星期',
    tag: '极简 / 设计感',
  },
  {
    id: 'vintage',
    name: '纯透连笔花体',
    archetype: 'Pure Script Cursive',
    description: '透明无背景的连笔花体字，适合电台、绘画与自习',
    tag: '文艺 / 花体字',
  },
  {
    id: 'dotmatrix',
    name: 'LED 点阵屏',
    archetype: 'Industrial Dot LED',
    description: '发光圆点阵列与暗点底纹',
    tag: '点阵 / 工业',
  },
  {
    id: 'calculator',
    name: '太阳能计算器',
    archetype: 'Solar Scientific LCD',
    description: '太阳能板装饰、黄灰反射液晶与倾斜 7 段数码管',
    tag: '复古 / 计算器',
  },
  {
    id: 'nixie',
    name: '真空辉光管',
    archetype: 'Steampunk Divergence',
    description: '圆柱玻璃罩、金属丝网与暖橙辉光数字',
    tag: '复古 / 辉光管',
  },
  {
    id: 'tactical',
    name: '赛博战术',
    archetype: 'Cyber Interface',
    description: '战术角标、细扫描线与等宽数字显示',
    tag: '电竞 / 战术',
  },
  {
    id: 'pill',
    name: '灵动悬浮胶囊',
    archetype: 'Floating Island',
    description: '圆角胶囊组件：开播呼吸状态灯与水平排版，适合放在画面顶栏或摄像头边缘',
    tag: '灵动 / 胶囊',
  },
  {
    id: 'minimal',
    name: '纯字极简无框',
    archetype: 'Pure Typo',
    description: '无边框、无背景的等宽文字与细腻投影',
    tag: '纯净 / 透明',
  },
  {
    id: 'cute',
    name: '软萌猫耳气泡',
    archetype: 'Kawaii Pastel Neko',
    description: '猫耳轮廓、柔和圆角气泡与心形状态灯',
    tag: '萌系 / 治愈',
  },
  {
    id: 'fresh',
    name: '清新日系微风',
    archetype: 'Botanical Zen',
    description: '淡雅水绿色调与叶片微动效',
    tag: '清新 / 日系',
  },
  {
    id: 'pixel',
    name: '8-Bit 像素街机',
    archetype: 'Retro 8-Bit Arcade',
    description: '像素描边、阶梯阴影与跳动红心图标',
    tag: '复古 / 像素',
  },
]
