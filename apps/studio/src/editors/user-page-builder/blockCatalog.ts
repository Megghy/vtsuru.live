import {
  BLOCK_TYPES,
  DEFAULT_CUSTOM_TSX_TEMPLATE,
  USER_FEATURE_DEFINITIONS,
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
  keywords: readonly string[]
}

export const BLOCK_CATEGORIES: readonly BlockCategory[] = [
  '展示',
  '互动',
  '媒体',
  '布局',
  '代码',
] as const

export const SOCIAL_PLATFORM_OPTIONS = [
  { value: 'bilibili', label: '哔哩哔哩' },
  { value: 'weibo', label: '微博' },
  { value: 'xiaohongshu', label: '小红书' },
  { value: 'douyin', label: '抖音' },
  { value: 'kuaishou', label: '快手' },
  { value: 'wechat', label: '微信' },
  { value: 'zhihu', label: '知乎' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'x', label: 'X (Twitter)' },
  { value: 'discord', label: 'Discord' },
  { value: 'twitch', label: 'Twitch' },
  { value: 'qqgroup', label: 'QQ 群' },
  { value: 'github', label: 'GitHub' },
  { value: 'website', label: '个人网站' },
  { value: 'netease', label: '网易云音乐' },
  { value: 'spotify', label: 'Spotify' },
  { value: 'other', label: '其他平台' },
] as const

export const SOCIAL_PLATFORM_LABEL_MAP: Record<string, string> = Object.fromEntries(
  SOCIAL_PLATFORM_OPTIONS.map((item) => [item.value, item.label]),
)

export const BLOCK_CATALOG: readonly BlockDefinition[] = [
  // 展示
  {
    type: 'profile',
    label: '主播名片',
    category: '展示',
    description: '头像、昵称、简介、头图与直播状态标签',
    keywords: ['头像', '简介', '个人资料'],
  },
  {
    type: 'heading',
    label: '标题区块',
    category: '展示',
    description: '分组标题、副标题与对齐样式',
    keywords: ['标题', 'heading', '章节'],
  },
  {
    type: 'text',
    label: '纯文本段落',
    category: '展示',
    description: '简洁说明文字或公告段落',
    keywords: ['文字', '段落', '文本'],
  },
  {
    type: 'richText',
    label: '富文本内容',
    category: '展示',
    description: 'Tiptap 图文混排、列表与链接',
    keywords: ['html', '富文本', '排版'],
  },
  {
    type: 'alert',
    label: '提示公告框',
    category: '展示',
    description: '高亮通知、开播提醒或规则说明',
    keywords: ['通知', '公告', '警告'],
  },
  {
    type: 'cardList',
    label: '信息卡片组',
    category: '展示',
    description: '多张图文卡片网格或列表陈列',
    keywords: ['作品集', '卡片', '周边'],
  },
  {
    type: 'tags',
    label: '标签集合',
    category: '展示',
    description: '个人喜好、常玩游戏或技能标签',
    keywords: ['标签', '关键词', 'tag'],
  },
  {
    type: 'milestone',
    label: '里程碑时间轴',
    category: '展示',
    description: '出道纪念、百舰节点与成长记录',
    keywords: ['时间线', '经历', '纪念'],
  },
  {
    type: 'faq',
    label: '常见问题 FAQ',
    category: '展示',
    description: '折叠问答列表，解答观众常见疑问',
    keywords: ['问答', 'faq', '折叠'],
  },
  {
    type: 'quote',
    label: '名言 / 语录',
    category: '展示',
    description: '引用样式展示经典台词或座右铭',
    keywords: ['引用', '语录', '台词'],
  },
  {
    type: 'marquee',
    label: '滚动跑马灯',
    category: '展示',
    description: '横向循环滚动标语或欢迎词',
    keywords: ['走马灯', '滚动', '公告'],
  },
  {
    type: 'countdown',
    label: '倒计时牌',
    category: '展示',
    description: '生日回、周年庆或新衣发布倒计时',
    keywords: ['计时', '日期', '纪念'],
  },
  {
    type: 'ocProfile',
    label: '角色设定卡 (OC)',
    category: '展示',
    description: '立绘三视图、官方色卡、设定参数与画师署名',
    keywords: ['人设', 'oc', '立绘', '色卡'],
  },
  {
    type: 'biliInfo',
    label: 'B 站主页数据',
    category: '展示',
    description: '粉丝数、投稿数、获赞与空间直达卡片',
    keywords: ['bilibili', 'b站', '粉丝'],
  },
  {
    type: 'liveStatus',
    label: '实时开播状态',
    category: '展示',
    description: '开播状态、分区、标题与直播间快捷入口',
    keywords: ['开播', '直播间', 'live'],
  },
  {
    type: 'streamSchedule',
    label: '本周直播日程',
    category: '展示',
    description: '同步展示后台维护的排班计划与 ICS 订阅',
    keywords: ['日历', '排期', '日程'],
  },
  {
    type: 'nowPlaying',
    label: '正在播放 / 点歌队列',
    category: '展示',
    description: '展示当前演唱曲目与待唱点歌队列',
    keywords: ['点歌', '队列', '正在演唱'],
  },
  {
    type: 'supporter',
    label: '应援与致谢',
    category: '展示',
    description: '支持平台、制作人员与致谢名单',
    keywords: ['赞助', '支持', '爱发电'],
  },

  // 互动
  {
    type: 'songList',
    label: '歌单预览',
    category: '互动',
    description: '嵌入可搜索的歌单列表与快捷点歌入口',
    keywords: ['歌曲', '点歌', '搜索'],
  },
  {
    type: 'checkInRanking',
    label: '签到排行榜',
    category: '互动',
    description: '展示月度或累计连续签到观众排行',
    keywords: ['签到', '排行', '榜单'],
  },
  {
    type: 'featuredGoods',
    label: '精选积分兑换',
    category: '互动',
    description: '陈列积分商城指定或置顶可兑换礼物卡片',
    keywords: ['积分', '兑换', '商品'],
  },
  {
    type: 'videoCollect',
    label: '视频征集入口',
    category: '互动',
    description: '展示进行中的视频征集活动与投稿进度',
    keywords: ['视频', '征集', '投稿'],
  },
  {
    type: 'danmakuVote',
    label: '弹幕投票',
    category: '互动',
    description: '展示当前进行中的观众弹幕投票结果',
    keywords: ['投票', '弹幕投票', '互动'],
  },
  {
    type: 'queueStatus',
    label: '互动排队状态',
    category: '互动',
    description: '查看当前上麦/联机队列与等待人数',
    keywords: ['排队', '队列', '联机'],
  },
  {
    type: 'links',
    label: '外链导航列表',
    category: '互动',
    description: '带标题与副标题的外链或站内入口列表',
    keywords: ['网址', '导航', '链接'],
  },
  {
    type: 'socialLinks',
    label: '社交平台图标组',
    category: '互动',
    description: 'B 站、微博、小红书、Discord 等平台社交图标栏',
    keywords: ['社交', '平台', '图标', 'social'],
  },
  {
    type: 'button',
    label: '主操作按钮',
    category: '互动',
    description: '支持站内跳转、外链、一键复制与返回上页',
    keywords: ['按钮', '跳转', '复制'],
  },
  {
    type: 'buttons',
    label: '按钮组',
    category: '互动',
    description: '并排多个自定义外观与动作按钮',
    keywords: ['按钮组', '导航', '入口'],
  },
  {
    type: 'featureNav',
    label: '功能快捷导航',
    category: '互动',
    description: '自定义顺序与显隐的频道功能快捷入口',
    keywords: ['歌单', '提问箱', '日程', '积分'],
  },
  {
    type: 'sectionNav',
    label: '页内锚点目录',
    category: '互动',
    description: '按标题级别自动生成本页锚点跳转目录',
    keywords: ['目录', '锚点', '章节'],
  },
  {
    type: 'feedback',
    label: '留言 / 提问入口',
    category: '互动',
    description: '站内提问箱内嵌或外链表单快捷入口',
    keywords: ['提问箱', '留言', '表单'],
  },
  {
    type: 'commission',
    label: '约稿 / 商务信息',
    category: '互动',
    description: '接稿状态、排期、价目档位与联系方式卡片',
    keywords: ['约稿', '商务', '价目表'],
  },

  // 媒体
  {
    type: 'image',
    label: '单图展示',
    category: '媒体',
    description: '上传或外链展示横幅海报、立绘或日程图',
    keywords: ['图片', '海报', '封面'],
  },
  {
    type: 'imageGallery',
    label: '多图画廊',
    category: '媒体',
    description: '网格、瀑布流或轮播展示多张作品集',
    keywords: ['相册', '轮播', '画廊'],
  },
  {
    type: 'qrcode',
    label: '二维码卡片',
    category: '媒体',
    description: '支持自定义配色与纠错等级的扫码名片',
    keywords: ['扫码', '二维码', 'qq群'],
  },
  {
    type: 'embed',
    label: '外部网页嵌入',
    category: '媒体',
    description: '嵌入 Bilibili / YouTube / 网易云等白名单页面',
    keywords: ['iframe', '嵌入', '视频'],
  },
  {
    type: 'musicPlayer',
    label: '音乐播放器',
    category: '媒体',
    description: '支持网易云、Spotify 或自定义音频试听',
    keywords: ['音乐', '网易云', '音频'],
  },
  {
    type: 'voiceBoard',
    label: '语音按钮板',
    category: '媒体',
    description: '上传或外链音频，观众点击试听经典语音切片',
    keywords: ['语音', '声按钮', '音频'],
  },
  {
    type: 'biliVideos',
    label: 'B 站投稿视频',
    category: '媒体',
    description: '自动同步最新投稿或指定合集视频',
    keywords: ['b站', '投稿', '合集'],
  },
  {
    type: 'videoList',
    label: '精选视频清单',
    category: '媒体',
    description: '手动整理推荐回放与切片列表或同步主页视频',
    keywords: ['视频', '回放', '切片'],
  },
  {
    type: 'biliDynamics',
    label: 'B 站动态流',
    category: '媒体',
    description: '同步展示近期 B 站空间动态',
    keywords: ['b站', '动态', '空间'],
  },

  // 布局
  {
    type: 'layout',
    label: '多栏布局容器',
    category: '布局',
    description: '网格、横向或纵向嵌套容器，支持 Bento 跨列',
    keywords: ['分组', '网格', '容器', 'bento'],
  },
  {
    type: 'divider',
    label: '分割线',
    category: '布局',
    description: '带可选文字与上下边距的横向分割线',
    keywords: ['分割线', '间隔'],
  },
  {
    type: 'spacer',
    label: '留白间距',
    category: '布局',
    description: '自定义高度的垂直留白块',
    keywords: ['留白', '空白', '间距'],
  },
  {
    type: 'footer',
    label: '页脚版权栏',
    category: '布局',
    description: '底部版权声明与副标题说明',
    keywords: ['页脚', '版权'],
  },

  // 代码
  {
    type: 'customHtml',
    label: '自定义 TSX 组件',
    category: '代码',
    description: '在安全沙箱中运行 React .tsx 与 CSS',
    keywords: ['tsx', 'react', '代码', '沙箱'],
  },
] as const

export const BLOCK_CATALOG_MAP: Record<BlockType, BlockDefinition> = Object.fromEntries(
  BLOCK_CATALOG.map((item) => [item.type, item]),
) as Record<BlockType, BlockDefinition>

if (BLOCK_CATALOG.length !== BLOCK_TYPES.length) {
  throw new Error(
    `BLOCK_CATALOG (${BLOCK_CATALOG.length}) must cover all BLOCK_TYPES (${BLOCK_TYPES.length})`,
  )
}

export function generateBlockId(prefix = 'blk'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
}

export function getBlockTitleHint(block: BlockNode): string {
  const p = block.props
  if (block.name?.trim()) return block.name.trim()
  const candidates = [p.title, p.text, p.displayName, p.characterName, p.name, p.label, p.content]
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) {
      return val.trim().slice(0, 48)
    }
  }
  return ''
}

export function createDefaultBlock(type: BlockType): BlockNode {
  const id = generateBlockId()
  switch (type) {
    case 'profile':
      return {
        id,
        type,
        props: {
          displayName: 'VTsuru 主播',
          subtitle: '每周五晚八点固定歌回与杂谈',
          bio: '喜欢唱歌、独立游戏与弹幕互动，欢迎使用歌单和提问箱。',
          avatarUrl: '',
          bannerUrl: '',
          align: 'left',
          showLiveBadge: true,
          framed: true,
          backgrounded: true,
        },
      }
    case 'heading':
      return {
        id,
        type,
        props: { text: '分组标题', subtitle: '简要介绍这一部分的内容', level: 2, align: 'left' },
      }
    case 'text':
      return {
        id,
        type,
        props: {
          content: '在这里填写一段简洁明了的介绍文字。',
          align: 'left',
          framed: false,
          backgrounded: false,
        },
      }
    case 'richText':
      return {
        id,
        type,
        props: {
          html: '<h3>关于直播间</h3><p>欢迎来到我的个人主页。你可以在顶部导航查看<strong>实时歌单</strong>、<strong>本周日程</strong>或向提问箱投递问题。</p><ul><li>直播时间：每周三、五、日 20:00</li><li>常玩类型：剧情向独立游戏、音游、歌回</li></ul>',
          imagesFile: [],
          framed: true,
          backgrounded: true,
        },
      }
    case 'alert':
      return {
        id,
        type,
        props: {
          title: '开播提醒',
          content: '本周五晚 20:00 将举行新衣纪念歌回，欢迎预约！',
          variant: 'info',
          showIcon: true,
          bordered: false,
        },
      }
    case 'cardList':
      return {
        id,
        type,
        props: {
          title: '频道专栏',
          layout: 'grid',
          columns: 2,
          items: [
            {
              id: generateBlockId('crd'),
              title: '每周歌回',
              subtitle: '每周五 20:00',
              description: '收录超过 120 首华语与日语曲目，支持弹幕实时点歌。',
              badge: '固定栏目',
              tags: ['歌回', '点歌'],
            },
            {
              id: generateBlockId('crd'),
              title: '棉花糖杂谈',
              subtitle: '随时投递',
              description: '匿名提问箱常驻开放，周末杂谈回集中翻牌回复。',
              badge: '互动',
              tags: ['杂谈', '提问箱'],
            },
          ],
        },
      }
    case 'tags':
      return {
        id,
        type,
        props: {
          title: '关键词标签',
          size: 'medium',
          rounded: true,
          items: ['歌势', '独立游戏', '深夜杂谈', '互动点歌', '弹幕联动'],
          framed: true,
          backgrounded: true,
        },
      }
    case 'milestone':
      return {
        id,
        type,
        props: {
          title: '频道里程碑',
          mode: 'timeline',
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
          accordion: true,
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
        props: {
          text: '把每一次直播都当成认真准备的小型演出。',
          author: '频道寄语',
          align: 'left',
        },
      }
    case 'marquee':
      return {
        id,
        type,
        props: {
          items: ['欢迎来到个人主页', '支持歌单检索与匿名提问', '记得点击关注不迷路'],
          direction: 'left',
          durationSec: 18,
          pauseOnHover: true,
        },
      }
    case 'countdown':
      return {
        id,
        type,
        props: {
          title: '周年纪念直播倒计时',
          targetDate: '2026-12-31T20:00:00',
          style: 'cards',
          showSeconds: true,
          completedText: '目标时间已到达',
        },
      }
    case 'ocProfile':
      return {
        id,
        type,
        props: {
          title: 'OC 设定档案',
          name: '星见露娜',
          subtitle: '星航观测员 · 162 cm · 10 月 24 日',
          description: '随身携带便携录音机，记录深夜电台与每一段旋律。',
          images: [],
          palette: [
            { name: '主色调', hex: '#38bdf8' },
            { name: '点缀色', hex: '#f472b6' },
          ],
          attributes: [
            { label: '身高', value: '162 cm' },
            { label: '生日', value: '10 月 24 日' },
            { label: '种族', value: '星航观测员' },
            { label: '发色', value: '月白渐变蓝' },
          ],
          credits: [{ role: '立绘 / Live2D', name: '待署名', url: '' }],
        },
      }
    case 'image':
      return {
        id,
        type,
        props: {
          url: '',
          alt: '',
          caption: '图片说明',
          shape: 'rounded',
          framed: false,
          backgrounded: false,
        },
      }
    case 'imageGallery':
      return {
        id,
        type,
        props: {
          title: '作品与纪念画廊',
          layout: 'grid',
          columns: 3,
          gap: 12,
          fit: 'cover',
          images: [],
          framed: true,
          backgrounded: true,
        },
      }
    case 'qrcode':
      return {
        id,
        type,
        props: {
          title: '粉丝交流群',
          value: 'https://vtsuru.live',
          description: '扫码加入交流群获取开播通知',
          size: 160,
          level: 'M',
        },
      }
    case 'embed':
      return {
        id,
        type,
        props: { title: '外部嵌入内容', url: '', height: 360 },
      }
    case 'musicPlayer':
      return {
        id,
        type,
        props: {
          title: '精选翻唱试听',
          artist: 'VTsuru 主播',
          provider: 'custom',
          url: '',
          height: 300,
          compact: false,
        },
      }
    case 'voiceBoard':
      return {
        id,
        type,
        props: {
          title: '语音按钮板',
          description: '点击即可试听语音片段',
          columns: 3,
          allowOverlap: false,
          items: [
            { label: '晚上好！', subtitle: '', tag: '问候', url: '' },
            { label: '谢谢老板！', subtitle: '', tag: '感谢', url: '' },
            { label: '晚安好梦', subtitle: '', tag: '告别', url: '' },
          ],
        },
      }
    case 'biliVideos':
      return {
        id,
        type,
        props: {
          title: 'B 站最新投稿',
          keyword: '',
          seasonId: 0,
          limit: 4,
          columns: 2,
          framed: true,
          backgrounded: true,
        },
      }
    case 'biliInfo':
      return {
        id,
        type,
        props: {
          title: 'B 站频道概览',
          variant: 'card',
          showAvatar: true,
          showName: true,
          showSign: true,
          showStats: true,
          showButtons: true,
          showLiveRoom: true,
          spaceUrl: '',
        },
      }
    case 'biliDynamics':
      return {
        id,
        type,
        props: {
          title: 'B 站最新动态',
          limit: 3,
          showImages: true,
        },
      }
    case 'videoList':
      return {
        id,
        type,
        props: {
          title: '推荐视频列表',
          source: 'manual',
          layout: 'grid',
          columns: 2,
          maxItems: 6,
          showTitle: true,
          items: [],
        },
      }
    case 'songList':
      return {
        id,
        type,
        props: {
          title: '精选歌单',
          variant: 'compact',
          limit: 8,
          showSearch: true,
          showRequestStatus: true,
          allowQuickRequest: true,
        },
      }
    case 'checkInRanking':
      return {
        id,
        type,
        props: {
          title: '签到排行',
          limit: 5,
          showMonthly: true,
          showTotal: false,
        },
      }
    case 'featuredGoods':
      return {
        id,
        type,
        props: {
          title: '推荐积分商品',
          limit: 4,
          selection: 'pinned',
          goodsIds: [],
          showDescription: true,
          showStock: true,
        },
      }
    case 'videoCollect':
      return {
        id,
        type,
        props: {
          title: '进行中的视频征集',
          count: 3,
          showDescription: true,
          showProgress: true,
        },
      }
    case 'nowPlaying':
      return {
        id,
        type,
        props: {
          title: '当前点歌队列',
          showRequester: true,
          showQueue: true,
          queueLimit: 5,
        },
      }
    case 'liveStatus':
      return {
        id,
        type,
        props: {
          title: '直播间状态',
          variant: 'card',
          showTitle: true,
          showArea: true,
          showCover: true,
          showButtons: true,
        },
      }
    case 'streamSchedule':
      return {
        id,
        type,
        props: {
          title: '本周直播日程',
          layout: 'list',
          weeksCount: 1,
          showIcsAction: true,
          highlightToday: true,
          showTag: true,
        },
      }
    case 'danmakuVote':
      return {
        id,
        type,
        props: {
          title: '弹幕实时投票',
          theme: 'glass',
          maxDisplay: 6,
          showWhenIdle: true,
          idleText: '当前暂无进行中的弹幕投票',
        },
      }
    case 'queueStatus':
      return {
        id,
        type,
        props: {
          title: '实时排队状态',
          showLink: true,
          showWaitingCount: true,
          compact: false,
        },
      }
    case 'links':
      return {
        id,
        type,
        props: {
          title: '传送门与外链导航',
          items: [
            {
              id: generateBlockId('lnk'),
              label: 'Bilibili 直播间',
              url: 'https://live.bilibili.com',
              description: '点击进入直播间',
            },
            {
              id: generateBlockId('lnk'),
              label: '网易云音乐电台',
              url: 'https://music.163.com',
              description: '翻唱合集与歌单',
            },
          ],
        },
      }
    case 'socialLinks':
      return {
        id,
        type,
        props: {
          title: '社交平台',
          size: 'md',
          variant: 'round',
          showLabel: true,
          items: [
            {
              id: generateBlockId('soc'),
              platform: 'bilibili',
              label: '哔哩哔哩',
              url: 'https://space.bilibili.com',
            },
            {
              id: generateBlockId('soc'),
              platform: 'weibo',
              label: '微博',
              url: 'https://weibo.com',
            },
          ],
        },
      }
    case 'button':
      return {
        id,
        type,
        props: {
          label: '前往提问箱投递',
          url: 'question-box',
          variant: 'default',
          align: 'left',
          fullWidth: false,
        },
      }
    case 'buttons':
      return {
        id,
        type,
        props: {
          direction: 'horizontal',
          align: 'left',
          gap: 8,
          items: [
            { label: '查看歌单', url: 'song-list', variant: 'default' },
            { label: '本周日程', url: 'schedule', variant: 'outline' },
            { label: '投递提问', url: 'question-box', variant: 'outline' },
          ],
        },
      }
    case 'featureNav':
      return {
        id,
        type,
        props: {
          title: '频道功能入口',
          items: USER_FEATURE_DEFINITIONS.filter((f) => f.showInDefaultNav).map((f) => ({
            key: f.key,
          })),
        },
      }
    case 'sectionNav':
      return {
        id,
        type,
        props: {
          title: '页面目录',
          layout: 'horizontal',
          levels: [2, 3],
          showNumbers: false,
        },
      }
    case 'feedback':
      return {
        id,
        type,
        props: {
          title: '快速留言 / 提问',
          placeholder: '写下想说的话或建议...',
          description: '',
          buttonText: '提交留言',
          url: '',
          embed: false,
          embedMode: 'questionBox',
          height: 520,
          defaultTag: '',
          showPublicQuestions: false,
        },
      }
    case 'supporter':
      return {
        id,
        type,
        props: {
          title: '鸣谢与支持',
          description: '感谢制作人员与观众朋友的支持',
          items: [
            { name: '爱发电主页', tier: '支持平台', platform: 'afdian', url: 'https://afdian.com' },
          ],
        },
      }
    case 'commission':
      return {
        id,
        type,
        props: {
          title: '约稿 / 委托价目表',
          status: 'open',
          statusText: '',
          turnaround: '预计 7-14 天',
          notice: '',
          contact: '',
          contactLabel: '复制联系方式',
          contactCopyText: '',
          contactUrl: '',
          items: [
            {
              name: '头像 / 胸像',
              price: '¥200 起',
              description: '含简单背景与透明底 PNG',
              tags: ['含透明底'],
              featured: false,
            },
          ],
        },
      }
    case 'layout':
      return {
        id,
        type,
        props: {
          direction: 'grid',
          columns: 2,
          gap: 16,
          wrap: true,
          justify: 'start',
          align: 'stretch',
          framed: false,
          backgrounded: false,
          borderTitle: '',
        },
        children: [],
      }
    case 'divider':
      return {
        id,
        type,
        props: { label: '', titlePlacement: 'center', marginTop: 8, marginBottom: 8 },
      }
    case 'spacer':
      return { id, type, props: { height: 32 } }
    case 'footer':
      return {
        id,
        type,
        props: { text: 'Powered by VTsuru · 感谢每一位支持者', subtext: '' },
      }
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
          createDefaultBlock('socialLinks'),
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
