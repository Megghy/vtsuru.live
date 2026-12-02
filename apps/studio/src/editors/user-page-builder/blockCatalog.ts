import {
  DEFAULT_CUSTOM_TSX_TEMPLATE,
  type BlockNode,
  type BlockType,
  type UserPagesSettings,
} from '@vtsuru/scene-core/user-page'

export type BlockCategory = '展示' | '互动' | '媒体' | '布局' | '代码'

export interface BlockDefinition {
  type: BlockType
  label: string
  category: BlockCategory
  description: string
}

export const BLOCK_CATEGORIES: readonly BlockCategory[] = [
  '展示',
  '互动',
  '媒体',
  '布局',
  '代码',
] as const

export const BLOCK_CATALOG: readonly BlockDefinition[] = [
  // 展示
  {
    type: 'profile',
    label: '主播名片',
    category: '展示',
    description: '头像、昵称、简介与直播状态头图',
  },
  { type: 'heading', label: '标题区块', category: '展示', description: '大号分组标题与副标题说明' },
  { type: 'text', label: '纯文本段落', category: '展示', description: '简洁说明文字或公告段落' },
  {
    type: 'richText',
    label: '富文本内容',
    category: '展示',
    description: 'Tiptap 图文混排、列表与链接',
  },
  {
    type: 'alert',
    label: '提示公告框',
    category: '展示',
    description: '高亮通知、开播提醒或规则说明',
  },
  { type: 'cardList', label: '信息卡片组', category: '展示', description: '多张图文卡片网格陈列' },
  {
    type: 'tags',
    label: '标签集合',
    category: '展示',
    description: '个人喜好、常玩游戏或技能标签',
  },
  {
    type: 'milestone',
    label: '里程碑时间轴',
    category: '展示',
    description: '出道纪念、百舰节点与成长记录',
  },
  {
    type: 'faq',
    label: '常见问题 FAQ',
    category: '展示',
    description: '折叠问答列表，解答观众常见疑问',
  },
  {
    type: 'quote',
    label: '名言 / 语录',
    category: '展示',
    description: '引用样式展示经典台词或座右铭',
  },
  {
    type: 'marquee',
    label: '滚动跑马灯',
    category: '展示',
    description: '横向循环滚动标语或欢迎词',
  },
  {
    type: 'countdown',
    label: '倒计时牌',
    category: '展示',
    description: '生日回、周年庆或新衣发布倒计时',
  },
  {
    type: 'ocProfile',
    label: '角色设定卡 (OC)',
    category: '展示',
    description: '身高、生日、设定背景与三视图属性',
  },
  {
    type: 'biliInfo',
    label: 'B 站主页数据',
    category: '展示',
    description: '粉丝数、舰长数与空间直达卡片',
  },
  {
    type: 'liveStatus',
    label: '实时开播状态',
    category: '展示',
    description: '开播状态、标题与直播间快捷入口',
  },
  {
    type: 'streamSchedule',
    label: '本周直播日程',
    category: '展示',
    description: '同步展示后台维护的排班计划',
  },
  {
    type: 'nowPlaying',
    label: '正在播放状态',
    category: '展示',
    description: '展示当前正在播放的曲目或活动',
  },
  {
    type: 'supporter',
    label: '应援与致谢',
    category: '展示',
    description: '画师、建模师、剪辑与制作人员名单',
  },

  // 互动
  {
    type: 'songList',
    label: '歌单预览',
    category: '互动',
    description: '嵌入可搜索的歌单列表与点歌入口',
  },
  {
    type: 'checkInRanking',
    label: '签到排行榜',
    category: '互动',
    description: '展示近期连续签到观众排行',
  },
  {
    type: 'featuredGoods',
    label: '精选积分兑换',
    category: '互动',
    description: '陈列积分商城可兑换礼物卡片',
  },
  {
    type: 'videoCollect',
    label: '视频征集入口',
    category: '互动',
    description: '展示视频征集活动与投稿入口',
  },
  {
    type: 'danmakuVote',
    label: '弹幕投票',
    category: '互动',
    description: '展示当前进行中的观众投票结果',
  },
  {
    type: 'queueStatus',
    label: '互动排队状态',
    category: '互动',
    description: '查看当前上麦/联机队列与人数',
  },
  {
    type: 'links',
    label: '外链导航列表',
    category: '互动',
    description: 'B 站、微博、网易云、QQ 群等外链',
  },
  { type: 'button', label: '主操作按钮', category: '互动', description: '单个醒目跳转或动作按钮' },
  { type: 'buttons', label: '按钮组', category: '互动', description: '并排多个快捷入口按钮' },
  {
    type: 'featureNav',
    label: '功能快捷导航',
    category: '互动',
    description: '一键直达歌单、提问箱、日程与积分',
  },
  {
    type: 'sectionNav',
    label: '页内锚点目录',
    category: '互动',
    description: '跳转本页各个锚点区块的导航条',
  },
  {
    type: 'feedback',
    label: '留言 / 提问入口',
    category: '互动',
    description: '引导观众向提问箱或留言板投递',
  },
  {
    type: 'commission',
    label: '约稿 / 商务信息',
    category: '互动',
    description: '合作范围、排期与联系方式卡片',
  },

  // 媒体
  { type: 'image', label: '单图展示', category: '媒体', description: '展示横幅海报、立绘或日程图' },
  {
    type: 'imageGallery',
    label: '多图画廊',
    category: '媒体',
    description: '多张作品集、表情包或二创图网格',
  },
  {
    type: 'qrcode',
    label: '二维码卡片',
    category: '媒体',
    description: 'QQ 粉丝群、微信或活动扫码名片',
  },
  {
    type: 'embed',
    label: '外部网页嵌入',
    category: '媒体',
    description: '嵌入外部播放器、表单或互动网页',
  },
  {
    type: 'musicPlayer',
    label: '音乐播放器',
    category: '媒体',
    description: '播放原创单曲或翻唱试听片段',
  },
  {
    type: 'voiceBoard',
    label: '语音按钮板',
    category: '媒体',
    description: '观众点击试听经典语音切片',
  },
  {
    type: 'biliVideos',
    label: 'B 站投稿视频',
    category: '媒体',
    description: '自动拉取最新或精选 B 站视频',
  },
  {
    type: 'videoList',
    label: '精选视频清单',
    category: '媒体',
    description: '手动整理的推荐回放与切片列表',
  },
  {
    type: 'biliDynamics',
    label: 'B 站动态流',
    category: '媒体',
    description: '同步展示近期 B 站空间动态',
  },

  // 布局
  {
    type: 'layout',
    label: '多栏布局容器',
    category: '布局',
    description: '2 栏或 3 栏横向响应式排布',
  },
  { type: 'divider', label: '分割线', category: '布局', description: '带可选居中文字的横向分割线' },
  { type: 'spacer', label: '留白间距', category: '布局', description: '自定义高度的垂直留白块' },
  { type: 'footer', label: '页脚版权栏', category: '布局', description: '底部版权声明与备案链接' },

  // 代码
  {
    type: 'customHtml',
    label: '自定义 TSX 组件',
    category: '代码',
    description: '在安全沙箱中运行 React .tsx 与 CSS',
  },
] as const

export const BLOCK_CATALOG_MAP: Record<BlockType, BlockDefinition> = Object.fromEntries(
  BLOCK_CATALOG.map((item) => [item.type, item]),
) as Record<BlockType, BlockDefinition>

export function generateBlockId(prefix = 'blk'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
}

export function createDefaultBlock(type: BlockType): BlockNode {
  const id = generateBlockId()
  switch (type) {
    case 'profile':
      return {
        id,
        type,
        props: {
          name: 'VTsuru 主播',
          subtitle: '每周五晚八点固定歌回与杂谈',
          bio: '喜欢唱歌、独立游戏与弹幕互动，欢迎使用歌单和提问箱。',
          avatarUrl: '',
          showLiveBadge: true,
        },
      }
    case 'heading':
      return {
        id,
        type,
        props: { text: '分组标题', subtext: '简要介绍这一部分的内容', level: 2, align: 'left' },
      }
    case 'text':
      return { id, type, props: { content: '在这里填写一段简洁明了的介绍文字。', align: 'left' } }
    case 'richText':
      return {
        id,
        type,
        props: {
          html: '<h3>关于直播间</h3><p>欢迎来到我的个人主页。你可以在顶部导航查看<strong>实时歌单</strong>、<strong>本周日程</strong>或向提问箱投递问题。</p><ul><li>直播时间：每周三、五、日 20:00</li><li>常玩类型：剧情向独立游戏、音游、歌回</li></ul>',
        },
      }
    case 'alert':
      return {
        id,
        type,
        props: {
          title: '开播提醒',
          content: '本周五晚 20:00 将举行新衣纪念歌回，欢迎预约！',
          tone: 'info',
        },
      }
    case 'cardList':
      return {
        id,
        type,
        props: {
          columns: 2,
          items: [
            { title: '每周歌回', description: '收录超过 120 首华语与日语曲目，支持弹幕实时点歌。' },
            { title: '棉花糖杂谈', description: '随时投递匿名问题，周末杂谈回集中翻牌回复。' },
          ],
        },
      }
    case 'tags':
      return {
        id,
        type,
        props: {
          title: '关键词标签',
          items: ['歌势', '独立游戏', '深夜杂谈', '互动点歌', '弹幕联动'],
        },
      }
    case 'milestone':
      return {
        id,
        type,
        props: {
          title: '频道里程碑',
          items: [
            { date: '2025-05-01', title: '初配信首播', description: '正式开启直播活动' },
            {
              date: '2025-11-18',
              title: '达成百舰纪念',
              description: '感谢每一位观众的支持与陪伴',
            },
          ],
        },
      }
    case 'faq':
      return {
        id,
        type,
        props: {
          title: '常见问题',
          items: [
            {
              q: '怎么在直播间点歌？',
              a: '前往歌单页挑选喜欢的曲目，点击一键复制或在弹幕发送「点歌 歌名」。',
            },
            { q: '商务或联动怎么联系？', a: '请通过主页下方邮箱发送来意与时间安排。' },
          ],
        },
      }
    case 'quote':
      return {
        id,
        type,
        props: { text: '把每一次直播都当成认真准备的小型演出。', author: '频道寄语' },
      }
    case 'marquee':
      return {
        id,
        type,
        props: {
          items: ['欢迎来到个人主页', '支持歌单检索与匿名提问', '记得点击关注不迷路'],
          speed: 40,
        },
      }
    case 'countdown':
      return { id, type, props: { title: '周年纪念直播倒计时', targetDate: '2026-12-31T20:00:00' } }
    case 'ocProfile':
      return {
        id,
        type,
        props: {
          name: '角色设定档案',
          height: '162 cm',
          birthday: '10 月 24 日',
          species: '星航观测员',
          summary: '随身携带便携录音机，记录深夜电台与每一段旋律。',
        },
      }
    case 'image':
      return { id, type, props: { url: '', caption: '图片说明', rounded: true } }
    case 'imageGallery':
      return { id, type, props: { title: '作品与纪念画廊', columns: 3, images: [] } }
    case 'qrcode':
      return {
        id,
        type,
        props: {
          title: '粉丝交流群',
          value: 'https://vtsuru.live',
          description: '扫码加入交流群获取开播通知',
        },
      }
    case 'embed':
      return { id, type, props: { title: '外部嵌入内容', url: '', height: 320 } }
    case 'musicPlayer':
      return { id, type, props: { title: '精选翻唱试听', artist: 'VTsuru 主播', audioUrl: '' } }
    case 'voiceBoard':
      return {
        id,
        type,
        props: {
          title: '语音按钮板',
          voices: [
            { label: '晚上好！', url: '' },
            { label: '谢谢老板！', url: '' },
            { label: '晚安好梦', url: '' },
          ],
        },
      }
    case 'links':
      return {
        id,
        type,
        props: {
          title: '传送门与社交链接',
          items: [
            {
              label: 'Bilibili 直播间',
              url: 'https://live.bilibili.com',
              description: '点击进入直播间',
            },
            {
              label: '网易云音乐电台',
              url: 'https://music.163.com',
              description: '翻唱合集与歌单',
            },
          ],
        },
      }
    case 'button':
      return {
        id,
        type,
        props: { label: '前往提问箱投递', url: './question-box', variant: 'brand' },
      }
    case 'buttons':
      return {
        id,
        type,
        props: {
          items: [
            { label: '查看歌单', url: './song-list' },
            { label: '本周日程', url: './schedule' },
            { label: '投递提问', url: './question-box' },
          ],
        },
      }
    case 'featureNav':
      return { id, type, props: { title: '频道功能导航', layout: 'grid' } }
    case 'sectionNav':
      return {
        id,
        type,
        props: {
          items: [
            { label: '个人介绍', anchor: 'intro' },
            { label: '频道日程', anchor: 'schedule' },
          ],
        },
      }
    case 'divider':
      return { id, type, props: { label: '' } }
    case 'spacer':
      return { id, type, props: { height: 32 } }
    case 'layout':
      return { id, type, props: { columns: 2, gap: 16 }, children: [] }
    case 'footer':
      return { id, type, props: { text: 'Powered by VTsuru · 感谢每一位支持者' } }
    case 'customHtml':
      return {
        id,
        type,
        props: {
          tsxSource: DEFAULT_CUSTOM_TSX_TEMPLATE,
          cssSource:
            '.custom-card { padding: 20px; border-radius: 12px; border: 1px solid rgba(148,163,184,0.25); }',
          heightMode: 'auto',
          height: 360,
          maxHeight: 1600,
          assets: [],
          framed: true,
          backgrounded: true,
          immersive: false,
        },
      }
    default:
      return {
        id,
        type,
        props: {
          title: BLOCK_CATALOG_MAP[type].label,
          limit: 6,
          description: BLOCK_CATALOG_MAP[type].description,
        },
      }
  }
}

export function createDemoUserPagesSettings(): UserPagesSettings {
  return {
    version: 2,
    siteTemplate: 'broadcast-hud',
    customCss: '/* 可在此补充自定义样式（上限 64 KiB） */\n',
    theme: {
      pageThemeMode: 'dark',
      primaryColor: '#22d3ee',
      fontFamily: 'Noto Sans SC',
      radius: 10,
      borderStrength: 'normal',
      borderStyle: 'solid',
      shadowLevel: 'subtle',
      surfaceOpacity: 88,
      spacing: 'normal',
      controlSize: 'normal',
      pageMaxWidth: '900px',
      autoTextContrast: true,
    },
    background: {
      pageBackgroundType: 'color',
      pageBackgroundColor: '#090d14',
      pageBackgroundBlurMode: 'none',
      pageBackgroundBlur: 12,
      pageBackgroundScrimMode: 'auto',
      pageBackgroundScrimStrength: 35,
      pageBackgroundCoverSidebar: true,
    },
    home: {
      mode: 'block',
      title: '频道首页',
      description: '歌单、直播日程、互动提问箱与频道档案。',
      navVisible: true,
      navOrder: 0,
      block: {
        version: 1,
        blocks: [
          createDefaultBlock('profile'),
          createDefaultBlock('liveStatus'),
          createDefaultBlock('featureNav'),
          createDefaultBlock('richText'),
          createDefaultBlock('songList'),
          createDefaultBlock('streamSchedule'),
          createDefaultBlock('links'),
          createDefaultBlock('footer'),
        ],
      },
    },
    pages: {
      about: {
        mode: 'block',
        title: '角色档案',
        description: '详细设定、频道里程碑与常见问题解答。',
        navVisible: true,
        navOrder: 1,
        block: {
          version: 1,
          blocks: [
            createDefaultBlock('heading'),
            createDefaultBlock('ocProfile'),
            createDefaultBlock('milestone'),
            createDefaultBlock('faq'),
          ],
        },
      },
      stage: {
        mode: 'custom',
        title: '特别舞台 (TSX)',
        description: '使用 React .tsx 编写的定制互动专题页。',
        navVisible: true,
        navOrder: 2,
        custom: {
          tsxSource: DEFAULT_CUSTOM_TSX_TEMPLATE,
          cssSource:
            '.custom-card { padding: 24px; border-radius: 14px; background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(34, 211, 238, 0.35); }\n.custom-card h2 { margin: 0 0 8px; font-size: 20px; }\n',
          heightMode: 'auto',
          height: 460,
          maxHeight: 2400,
          assets: [],
          framed: true,
          backgrounded: true,
          immersive: false,
        },
      },
    },
  }
}
