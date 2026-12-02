export type UpdateNoteType = 'fix' | 'new' | 'optimize' | 'other'

interface UpdateNoteLink {
  label: string
  href: string
}

interface UpdateNoteImage {
  src: string
  alt: string
  compact?: boolean
}

interface UpdateNoteEntry {
  type: UpdateNoteType
  title?: string
  lines: readonly string[]
  links?: readonly UpdateNoteLink[]
  images?: readonly UpdateNoteImage[]
}

export interface UpdateNoteVersion {
  ver: number
  date: string
  items: readonly UpdateNoteEntry[]
}

export const UPDATE_NOTES: readonly UpdateNoteVersion[] = [
  {
    ver: 15,
    date: '2026.12.01',
    items: [
      {
        type: 'new',
        title: 'VTsuru React v2 多宿主工作台上线',
        lines: [
          '采用主控工作台、公开主页与 OBS 透明渲染层多宿主拆分架构，大幅压缩 OBS 浏览器源首屏体积。',
          '引入 @vtsuru/ui 统一设计令牌与明暗主题系统，同步支持播控台、场景编辑器与主页区块编辑器。',
        ],
      },
    ],
  },
  {
    ver: 14,
    date: '2026.11.22',
    items: [
      {
        type: 'new',
        title: '新增 OBS 组件：小猫打字',
        lines: [
          'OBS 组件库新增 3D 透明背景「小猫打字 (Typing Cat)」挂件，跟随键盘敲击与鼠标操作实时伸爪拍键、点亮键帽并弹出按键标签，同时支持接入 OBS 场景编辑器。',
          '内置 6 种花色与 5 套键鼠配色主题，支持部位独立改色、3D 配饰、体型比例微调、镜头视角调节以及直播间弹幕/礼物/舰长事件联动反应。',
        ],
        links: [{ label: '小猫打字控制台', href: '/manage/obs-store?component=typing-cat' }],
      },
    ],
  },
  {
    ver: 13,
    date: '2026.11.21',
    items: [
      {
        type: 'new',
        title: 'OBS 场景编辑器上线',
        lines: [
          '新增「OBS 场景编辑器」，可在网页画布中自由编排多个直播场景与全局常驻层，发布后通过单个 OBS 浏览器源即可实时切换画面。',
          '支持画布拖拽缩放旋转、圆角与异形遮罩、框选多选、图层分组以及与桌面端 OBS WebSocket 双向联动。',
        ],
        links: [{ label: 'OBS 场景编辑器', href: '/manage/obs-scene-editor' }],
      },
      {
        type: 'optimize',
        title: '字体库与组件字体',
        lines: ['重构字体选择器并补全完整字体库，支持为更多 OBS 组件自定义字体。'],
      },
      {
        type: 'fix',
        title: 'OBS 组件显示修复',
        lines: ['修复部分 OBS 组件主题切换不生效及透明/极简样式排版异常的问题。'],
      },
    ],
  },
  {
    ver: 11,
    date: '2026.05.27',
    items: [
      {
        type: 'new',
        title: 'MiMo TTS 自定义音色支持编辑',
        lines: [
          '支持修改已创建的自定义音色的导演指令、描述和参考音频，音频数据云端持久化。',
          '填写 API Key 后试听直连加速，音色选择下拉框可直接切换自定义音色。',
        ],
      },
    ],
  },
  {
    ver: 10,
    date: '2026.01.16',
    items: [
      {
        type: 'new',
        title: '自定义页面（区块编辑器）上线',
        lines: [
          '支持通过「自定义页面」使用 Bento 栅格与积木区块搭建个人介绍、图集展示、投稿页与赞助页，支持拖拽调整顺序与分组。',
        ],
        images: [
          {
            src: 'https://files.vtsuru.suki.club/updatelog/屏幕截图 2026-01-16 213146.png',
            alt: '自定义页面效果示例',
          },
        ],
        links: [
          { label: '自定义页面', href: '/manage/user-page-builder' },
          { label: '查看示例', href: '/@demo' },
        ],
      },
    ],
  },
  {
    ver: 9,
    date: '2025.11.17',
    items: [
      {
        type: 'new',
        title: 'VTsuru Client 新增直播管理功能',
        lines: ['支持直接开播下播并获取推流码配合 OBS 推流，不再依赖官方直播姬。'],
        images: [
          {
            src: 'https://files.vtsuru.suki.club/updatelog/QQ20251117-182002.png',
            alt: '客户端直播管理界面',
          },
        ],
      },
    ],
  },
  {
    ver: 8,
    date: '2025.10.16',
    items: [
      {
        type: 'new',
        title: '点播 OBS 组件简洁样式与每日互动积分',
        lines: [
          '点播 OBS 组件新增无背景简洁样式；积分系统新增每日首次发送弹幕/礼物自动发放积分功能。',
        ],
        images: [
          {
            src: 'https://files.vtsuru.suki.club/updatelog/7c8eab68-43d1-4a93-b927-57ebcdda0e5e.png',
            alt: '点播组件简洁样式',
          },
        ],
      },
    ],
  },
  {
    ver: 7,
    date: '2025.05.01',
    items: [
      {
        type: 'optimize',
        title: '礼物支持置顶和随机 Key · 签到排行榜',
        lines: ['积分礼物支持置顶与随机兑换 Key；签到功能新增排行榜与仅签到模式。'],
        images: [
          {
            src: 'https://files.vtsuru.suki.club/updatelog/25_5_1_1.png',
            alt: '签到排行榜',
          },
        ],
      },
    ],
  },
]

export interface TimelineRecord {
  type: 'info' | 'success' | 'warning'
  title: string
  content: string
  time: string
}

export const PROJECT_TIMELINE: readonly TimelineRecord[] = [
  {
    type: 'success',
    title: '架构升级',
    content: '上线 VTsuru React v2 多宿主前端',
    time: '2026-12-01',
  },
  { type: 'info', title: '功能更新', content: '新增歌单样式: 列表', time: '2025-03-31' },
  { type: 'success', title: '功能添加', content: '上线直播数据分析', time: '2025-03-18' },
  { type: 'info', title: '功能添加', content: '点歌允许从网页匿名点歌', time: '2025-03-18' },
  { type: 'success', title: '功能添加', content: '棉花糖添加内容审查功能', time: '2025-03-02' },
  {
    type: 'info',
    title: '功能更新',
    content: '棉花糖滚动条进度同步到 OBS 组件',
    time: '2024-11-23',
  },
  {
    type: 'info',
    title: '功能更新',
    content: '礼物兑换支持上舰用户免费兑换及专属门槛',
    time: '2024-04-23',
  },
  {
    type: 'info',
    title: '功能更新',
    content: '积分订单添加导出与积分用户管理',
    time: '2024-03-22',
  },
  {
    type: 'info',
    title: '功能更新',
    content: '棉花糖支持创建话题标签与展示页面',
    time: '2024-02-20',
  },
  { type: 'info', title: '功能更新', content: '读弹幕支持自定义 TTS API', time: '2023-12-25' },
  { type: 'success', title: '功能添加', content: '弹幕点播、读弹幕与直播记录', time: '2023-12-17' },
  {
    type: 'success',
    title: '功能添加',
    content: '排队、点歌、视频征集与舰长 SC 记录',
    time: '2023-11-20',
  },
  {
    type: 'success',
    title: '上架幻星平台',
    content: '接入 B 站直播开放平台幻星服务',
    time: '2023-11-04',
  },
  { type: 'info', title: '开始运行', content: 'VTsuru 项目正式上线运行', time: '2023-10-23' },
]
