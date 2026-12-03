import { QueueFrom } from '@vtsuru/api/generated'
import type { SiteTemplateId, UserPagesSettings } from '@vtsuru/scene-core/user-page'
import { isValidSiteTemplateId } from '@vtsuru/scene-core/user-page'

import type {
  BiliProfile,
  PublicBiliDynamic,
  PublicBiliVideo,
  PublicCheckInRankItem,
  PublicForumComment,
  PublicForumInfo,
  PublicForumTopic,
  PublicPointCategory,
  PublicPointGood,
  PublicQuestionItem,
  PublicQueueState,
  PublicScheduleWeek,
  PublicSongItem,
  PublicSongRequestState,
  PublicUserIndexData,
  PublicUserInfo,
  PublicVideoCollectItem,
  PublicVideoSubmission,
  PublicVoteData,
  ViewerShippingAddress,
} from './types'

const now = Date.now()
const dayMs = 86_400_000

function getIsoWeekInfo(date: Date): { year: number; week: number } {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const dayNum = target.getUTCDay() || 7
  target.setUTCDate(target.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / dayMs + 1) / 7)
  return { year: target.getUTCFullYear(), week }
}

const currentIso = getIsoWeekInfo(new Date())
const nextWeekIso = getIsoWeekInfo(new Date(now + 7 * dayMs))

export const DEMO_USER_INFO: PublicUserInfo = {
  id: 10001,
  name: 'demo',
  biliId: 233333,
  biliRoomId: 21452505,
  faceUrl: '',
  description: '歌势 / 杂谈 / 深夜电台主播，每周固定日程与歌单持续更新。',
  enabledFunctions: [0, 1, 2, 3, 4, 5, 6, 7],
  streamerInfo: {
    name: '星野遥 Haruka',
    uId: 233333,
    faceUrl: '',
    coverUrl: '',
    title: '【歌回】深夜电台与精选曲目点唱',
    isStreaming: true,
    roomId: 21452505,
    area: '虚拟唱见',
    areaName: '虚拟唱见',
    online: 1842,
    lastLiveTime: now - 1800_000,
  },
  liveReserve: {
    sid: 9901,
    title: '周五深夜不插电歌回',
    planStart: Math.floor((now + 2 * dayMs) / 1000),
    total: 648,
    year: currentIso.year,
    week: currentIso.week,
    dayOfWeek: 5,
    time: '21:00',
  },
  extra: {
    enableFunctions: [0, 1, 2, 3, 4, 5, 6, 7],
    allowQuestionBoxUploadImage: true,
    allowQuestionBoxAnonymous: true,
    allowQuestionBoxUnregistedUser: true,
    showQuestionBoxPublicReplies: true,
    questionBoxDefaultPublic: true,
    questionBoxPaused: false,
    questionBoxNotice: '欢迎留下想听的歌、近况故事或直播建议，每周五电台回集中拆信。',
    questionBoxCooldownSeconds: 15,
    questionBoxMaxMessageLength: 2000,
  },
  hasForum: true,
  followers: 42800,
  isFollowing: false,
}

export const DEMO_BILI_PROFILE: BiliProfile = {
  name: '星野遥 Haruka',
  sign: '在深夜电台与你分享喜欢的歌与日常记录。合作联系见置顶公告。',
  fans: 42800,
  archive_count: 126,
  likes: 318900,
  level: 6,
  official: { title: 'bilibili 知名虚拟UP主' },
  nameplate: { name: '深夜电台常驻' },
}

export const DEMO_INDEX_DATA: PublicUserIndexData = {
  notification: '本周五 21:00 举办不插电歌回，欢迎提前在歌单挑选想听的曲目并在提问箱留下点歌故事。',
  ocTags: ['深夜电台', '不插电歌回', '声线清亮', '日语 / 国语', '周五固定回'],
  voices: [
    { id: 'v-greet', label: '晚间开播问候', category: '日常问候', durationSec: 2 },
    { id: 'v-goodnight', label: '电台晚安签收', category: '晚安语音', durationSec: 2 },
    { id: 'v-encore', label: '安可曲目预告', category: '歌回语音', durationSec: 2 },
    { id: 'v-thanks', label: '感谢舰长陪伴', category: '互动致谢', durationSec: 2 },
  ],
  links: {
    bilibili: 'https://space.bilibili.com/233333',
    live: 'https://live.bilibili.com/21452505',
    music: 'https://music.163.com',
    weibo: 'https://weibo.com',
  },
  linkOrder: ['live', 'bilibili', 'music', 'weibo'],
  videos: [
    {
      bvid: 'BV1xx411c7mD',
      title: '【翻唱】星辰大海 - 不插电钢琴版',
      description: '周年纪念录制，希望大家喜欢这版编曲。',
    },
    {
      bvid: 'BV1yy411c7mE',
      title: '【直播切片】深夜电台点歌精选合集 Vol.12',
      description: '收录上周歌回中呼声最高的六首曲目。',
    },
  ],
}

export const DEMO_SONGS: PublicSongItem[] = [
  {
    id: 1,
    key: 'xingchen',
    name: '星辰大海',
    author: ['黄霄雲'],
    tags: ['流行', '抒情', '热门'],
    language: ['国语'],
    proficiency: '拿手',
    description: '钢琴抒情版',
    requestCount: 64,
    options: { needJianzhang: false, scMinPrice: null },
  },
  {
    id: 2,
    key: 'yozora',
    name: '夜に駆ける',
    author: ['YOASOBI'],
    tags: ['JPOP', '快歌', '电音'],
    language: ['日语'],
    proficiency: '熟练',
    translateName: '奔向夜晚',
    keyShift: '原调',
    requestCount: 49,
    options: { needJianzhang: false, scMinPrice: 30 },
  },
  {
    id: 3,
    key: 'qinghua',
    name: '青花瓷',
    author: ['周杰伦'],
    tags: ['国风', '经典'],
    language: ['国语'],
    proficiency: '拿手',
    requestCount: 38,
    options: { needJianzhang: false },
  },
  {
    id: 4,
    key: 'lemon',
    name: 'Lemon',
    author: ['米津玄師'],
    tags: ['JPOP', '抒情'],
    language: ['日语'],
    proficiency: '熟练',
    keyShift: '+2',
    requestCount: 41,
    options: { needJianzhang: false },
  },
  {
    id: 5,
    key: 'fly-me',
    name: 'Fly Me to the Moon',
    author: ['Frank Sinatra'],
    tags: ['爵士', '翻唱'],
    language: ['英语'],
    proficiency: '拿手',
    requestCount: 27,
    options: { needJianzhang: true },
  },
  {
    id: 6,
    key: 'qilixiang',
    name: '七里香',
    author: ['周杰伦'],
    tags: ['流行', '经典'],
    language: ['国语'],
    proficiency: '熟练',
    requestCount: 31,
    options: { needJianzhang: false },
  },
  {
    id: 7,
    key: 'idol',
    name: 'アイドル',
    author: ['YOASOBI'],
    tags: ['动画', '快歌'],
    language: ['日语'],
    proficiency: '练习中',
    translateName: 'IDOL',
    requestCount: 19,
    options: { needJianzhang: false, scMinPrice: 50 },
  },
  {
    id: 8,
    key: 'guangnian',
    name: '光年之外',
    author: ['邓紫棋'],
    tags: ['流行', '高音'],
    language: ['国语'],
    proficiency: '拿手',
    requestCount: 52,
    options: { needJianzhang: false },
  },
  {
    id: 9,
    key: 'pretender',
    name: 'Pretender',
    author: ['Official髭男dism'],
    tags: ['JPOP', '摇滚'],
    language: ['日语'],
    proficiency: '熟练',
    requestCount: 23,
    options: { needJianzhang: false },
  },
  {
    id: 10,
    key: 'city-of-stars',
    name: 'City of Stars',
    author: ['Ryan Gosling', 'Emma Stone'],
    tags: ['爵士', '电影原声'],
    language: ['英语'],
    proficiency: '熟练',
    requestCount: 16,
    options: { needJianzhang: true },
  },
]

export const DEMO_SONG_REQUEST_STATE: PublicSongRequestState = {
  songs: [
    {
      id: 201,
      songName: '星辰大海',
      song: DEMO_SONGS[0],
      status: 1,
      createAt: now - 600_000,
      requestBy: '星尘观测员',
      user: { uid: 90001, name: '星尘观测员' },
    },
    {
      id: 202,
      songName: 'Lemon',
      song: DEMO_SONGS[3],
      status: 0,
      createAt: now - 300_000,
      requestBy: '深夜听众A',
      user: { uid: 90002, name: '深夜听众A' },
    },
  ],
  setting: {
    orderPrefix: '点歌',
    allowFromWeb: true,
    allowAnonymousFromWeb: true,
    enableOnStreaming: true,
    queueMaxSize: 15,
    enableWebCooldown: true,
    webCooldownSecond: 15,
    enablePointRequest: true,
    pointRequestCost: 50,
    allowPointPriority: true,
    pointPriorityCost: 150,
  },
}

export const DEMO_SCHEDULE_WEEKS: PublicScheduleWeek[] = [
  {
    year: currentIso.year,
    week: currentIso.week,
    version: '2',
    days: [
      [
        {
          id: 'd1-1',
          title: '周一杂谈与本周计划',
          tag: '杂谈',
          time: '20:00',
          tagColor: '#0ea5e9',
        },
      ],
      [{ id: 'd2-1', title: '独立游戏实况', tag: '游戏', time: '20:30', tagColor: '#8b5cf6' }],
      [],
      [{ id: 'd4-1', title: '新曲练歌房', tag: '歌回', time: '21:00', tagColor: '#ec4899' }],
      [
        {
          id: 'd5-1',
          title: '周五深夜不插电歌回',
          tag: '特别企划',
          time: '21:00',
          tagColor: '#f59e0b',
        },
      ],
      [{ id: 'd6-1', title: '观众联机互动夜', tag: '联动', time: '19:30', tagColor: '#10b981' }],
      [{ id: 'd7-1', title: '周日提问箱回信', tag: '电台', time: '20:00', tagColor: '#0ea5e9' }],
    ],
  },
  {
    year: nextWeekIso.year,
    week: nextWeekIso.week,
    version: '2',
    days: [
      [{ id: 'n1-1', title: '日语老歌清唱专场', tag: '歌回', time: '20:30', tagColor: '#ec4899' }],
      [],
      [{ id: 'n3-1', title: '观众点歌答疑回', tag: '电台', time: '20:00', tagColor: '#0ea5e9' }],
      [],
      [{ id: 'n5-1', title: '周末恐怖游戏试胆', tag: '游戏', time: '21:00', tagColor: '#8b5cf6' }],
      [{ id: 'n6-1', title: '双人合唱联动预演', tag: '联动', time: '20:00', tagColor: '#10b981' }],
      [],
    ],
  },
]

export const DEMO_QUESTIONS: PublicQuestionItem[] = [
  {
    id: 501,
    tag: '歌单建议',
    question: {
      message: '下一次不插电歌回可以安排一首安静一点的日语民谣吗？',
      createdAt: now - 2 * dayMs,
    },
    answer: { message: '已经加入候选曲目单啦，这周五晚上会先试唱一段。', createdAt: now - dayMs },
    sendAt: now - 2 * dayMs,
    isAnonymous: true,
    senderName: '匿名听众',
    likes: 28,
    questionImages: [],
    answerImages: [],
  },
  {
    id: 502,
    tag: '日常提问',
    question: { message: '平时录翻唱用的麦克风和声卡可以分享一下吗？', createdAt: now - 4 * dayMs },
    answer: {
      message: '主用电容麦配合独立声卡，房间做了基础吸音棉处理，后面会整理一篇设备清单放在资料页。',
      createdAt: now - 3 * dayMs,
    },
    sendAt: now - 4 * dayMs,
    isAnonymous: false,
    senderName: '清风徐来',
    likes: 41,
    questionImages: [],
    answerImages: [],
  },
  {
    id: 503,
    tag: '树洞',
    question: { message: '加班到深夜听歌回真的放松很多，谢谢陪伴！', createdAt: now - 5 * dayMs },
    answer: { message: '辛苦啦，记得早点休息，电台随时欢迎回来。', createdAt: now - 4 * dayMs },
    sendAt: now - 5 * dayMs,
    isAnonymous: true,
    senderName: '夜航船',
    likes: 64,
    questionImages: [],
    answerImages: [],
  },
]

export const DEMO_POINT_CATEGORIES: PublicPointCategory[] = [
  { id: 1, name: '限定周边', count: 2 },
  { id: 2, name: '直播互动', count: 2 },
]

export const DEMO_POINT_GOODS: PublicPointGood[] = [
  {
    id: 301,
    name: '插队点歌券',
    description: '直播期间兑换后可将指定歌曲置顶至当前歌单队列首位。',
    content: '兑换码：VTS-DEMO-VIP-01（在直播间向房管或主播出示订单号即可生效）',
    price: 500,
    originalPrice: 600,
    isOnDiscount: true,
    count: 12,
    tags: ['直播互动', '热门'],
    categoryId: 2,
    categoryName: '直播互动',
    status: 1,
    type: 1,
    coverUrl: null,
    canPurchase: true,
    cannotPurchaseReason: null,
    isAllowRebuy: true,
    maxBuyCount: 5,
    purchasedCount: 0,
    soldCount: 42,
  },
  {
    id: 302,
    name: '定制晚安语音',
    description: '由主播录制一段 20 秒内的定制称呼晚安语音（兑换后填写称呼与寄语要求）。',
    price: 1200,
    count: 5,
    tags: ['直播互动', '语音'],
    categoryId: 2,
    categoryName: '直播互动',
    status: 1,
    type: 2,
    coverUrl: null,
    canPurchase: true,
    cannotPurchaseReason: null,
    isAllowRebuy: true,
    maxBuyCount: 2,
    purchasedCount: 0,
    soldCount: 18,
    serviceFields: [
      {
        id: 'nickname',
        label: '希望被称呼的名字',
        type: 0,
        required: true,
        placeholder: '例如：小明同学',
      },
      {
        id: 'tone',
        label: '偏好风格',
        type: 1,
        required: true,
        options: ['温柔电台', '元气鼓励', '轻声助眠'],
      },
    ],
  },
  {
    id: 303,
    name: '深夜电台亚克力立牌',
    description: '15cm 双面覆膜立牌，含纪念明信片一张，每月统一寄出。',
    price: 3600,
    count: 8,
    tags: ['限定周边'],
    categoryId: 1,
    categoryName: '限定周边',
    status: 1,
    type: 0,
    coverUrl: null,
    canPurchase: true,
    cannotPurchaseReason: null,
    isAllowRebuy: true,
    maxBuyCount: 2,
    purchasedCount: 0,
    soldCount: 24,
    subItems: [
      { id: 3031, name: '常规常服款', price: 3600, count: 5, type: 0 },
      { id: 3032, name: '周年演出礼服款', price: 3900, count: 3, type: 0 },
    ],
  },
  {
    id: 304,
    name: '手写纪念色纸',
    description: '季度限定签绘色纸，本期库存已兑换完毕。',
    price: 6800,
    count: 0,
    tags: ['限定周边', '售罄'],
    categoryId: 1,
    categoryName: '限定周边',
    status: 1,
    type: 0,
    coverUrl: null,
    canPurchase: false,
    cannotPurchaseReason: '库存不足',
    soldCount: 10,
  },
]

export const DEMO_VIEWER_ADDRESSES: ViewerShippingAddress[] = [
  {
    id: 'addr-demo-1',
    name: '星尘观测员',
    phone: 13800138000,
    province: '上海市',
    city: '上海市',
    district: '徐汇区',
    street: '漕河泾街道',
    address: '桂平路 391 号 A 座',
  },
]

export const DEMO_CHECKIN_RANKING: PublicCheckInRankItem[] = [
  {
    ouId: 'ou-1',
    name: '观测站一号',
    consecutiveDays: 42,
    points: 4820,
    lastCheckInTime: now - 3600_000,
    isAuthed: true,
    monthlyCheckInCount: 28,
    totalCheckInCount: 164,
  },
  {
    ouId: 'ou-2',
    name: '星海漫游者',
    consecutiveDays: 31,
    points: 3910,
    lastCheckInTime: now - 7200_000,
    isAuthed: true,
    monthlyCheckInCount: 26,
    totalCheckInCount: 132,
  },
  {
    ouId: 'ou-3',
    name: '凌晨三点半',
    consecutiveDays: 19,
    points: 2840,
    lastCheckInTime: now - 10800_000,
    monthlyCheckInCount: 22,
    totalCheckInCount: 98,
  },
  {
    ouId: 'ou-4',
    name: '白茶清欢',
    consecutiveDays: 14,
    points: 2150,
    lastCheckInTime: now - 18000_000,
    monthlyCheckInCount: 19,
    totalCheckInCount: 76,
  },
  {
    ouId: 'ou-5',
    name: '纸飞机信箱',
    consecutiveDays: 9,
    points: 1640,
    lastCheckInTime: now - 28000_000,
    monthlyCheckInCount: 15,
    totalCheckInCount: 54,
  },
]

export const DEMO_QUEUE_STATE: PublicQueueState = {
  title: '周五联机水友赛排队',
  description: '在直播间发送排队口令或通过网页自助加入，轮到时会按顺序语音通知。',
  maxSize: 20,
  teamSize: 4,
  keyword: '排队',
  leaveKeyword: '退队',
  allowFromWeb: true,
  enableOnStreaming: true,
  enablePointJoin: true,
  pointJoinCost: 20,
  allowPointPriority: true,
  pointPriorityCost: 100,
  items: [
    {
      id: 'q1',
      name: '观测站一号',
      status: 1,
      from: QueueFrom.Danmaku,
      joinAt: now - 1200_000,
      note: '辅助位 / 语音中',
      batchNo: 1,
    },
    {
      id: 'q2',
      name: '星海漫游者',
      status: 0,
      from: QueueFrom.Web,
      joinAt: now - 900_000,
      note: '可补位',
      priorityLevel: 1,
      pointCost: 100,
    },
    {
      id: 'q3',
      name: '白茶清欢',
      status: 0,
      from: QueueFrom.Danmaku,
      joinAt: now - 420_000,
      note: '输出位',
    },
  ],
}

export const DEMO_VIDEO_COLLECTS: PublicVideoCollectItem[] = [
  {
    id: 'vc-demo-1',
    shortId: 'haruka-anniv',
    name: '二周年二创与切片征集',
    description: '欢迎投稿直播高能切片、手书动画或翻唱混剪，入选作品将在周年纪念回播放。',
    createAt: now - 10 * dayMs,
    startAt: now - 7 * dayMs,
    endAt: now + 14 * dayMs,
    videoCount: 18,
    maxVideoCount: 60,
    minVideoDuration: 15,
    maxVideoDuration: 420,
    allowedPartitions: ['音乐', '虚拟UP主', '鬼畜'],
    allowUnregisteredUser: true,
    maxVideoPerUser: 3,
    requireDescription: true,
    duplicatePolicy: 0,
    isFinish: false,
  },
]

export const DEMO_VIDEO_SUBMISSIONS: PublicVideoSubmission[] = [
  {
    bvid: 'BV1xx411c7mD',
    title: '【二周年贺图手书】星辰大海纪念剪辑',
    status: 1,
    createAt: now - 2 * dayMs,
    description: '整理了近半年最喜欢的歌回片段，祝二周年快乐。',
  },
]

export const DEMO_FORUM_INFO: PublicForumInfo = {
  ownerId: 10001,
  name: '星野遥公开讨论区',
  description: '直播反馈、歌单推荐、二创分享与活动公告汇总。',
  topicCount: 2,
  level: 1,
  requireApply: false,
  allowedViewerLevel: 0,
}

const DEMO_TOPIC_101_COMMENTS: PublicForumComment[] = [
  {
    id: 1,
    authorName: '观测站一号',
    contentHtml: '<p>推荐《City of Stars》和《晴天》不插电版！</p>',
    createAt: now - 2 * dayMs,
    likeCount: 12,
    replies: [
      {
        id: 11,
        authorName: '星野遥 Haruka',
        contentHtml: '收到，这两首都有练过伴奏版本！',
        createAt: now - dayMs,
      },
    ],
  },
  {
    id: 2,
    authorName: '夜航船',
    contentHtml: '<p>期待日语抒情翻唱，周五一定准时来听。</p>',
    createAt: now - dayMs,
    likeCount: 8,
    replies: [],
  },
]

const DEMO_TOPIC_102_COMMENTS: PublicForumComment[] = [
  {
    id: 3,
    authorName: '白茶清欢',
    contentHtml: '<p>感谢时间轴整理，马上补录播！</p>',
    createAt: now - 4 * dayMs,
    likeCount: 5,
    replies: [],
  },
]

export const DEMO_FORUM_TOPICS: PublicForumTopic[] = [
  {
    id: 101,
    title: '【公告】本月不插电歌回主题曲目征集帖',
    summary: '欢迎在回复区留下你最想听的三首歌和简短推荐理由。',
    contentHtml:
      '<p>本月特别企划主题为<strong>「深夜城市民谣与不插电抒情」</strong>。</p><p>每位听众可以在本帖下方推荐 1~3 首曲目，统计后会在周四公布最终排期。</p><ul><li>支持国语、日语、英语曲目</li><li>请尽量附带原唱歌手名，方便检索伴奏</li></ul>',
    authorName: '星野遥 Haruka',
    tags: ['公告', '歌回'],
    pinned: true,
    viewCount: 842,
    replyCount: 3,
    likeCount: 95,
    createAt: now - 3 * dayMs,
    comments: DEMO_TOPIC_101_COMMENTS,
  },
  {
    id: 102,
    title: '上周游戏回高能片段整理（附时间轴）',
    summary: '整理了上周独立游戏实况中的 5 个名场面时间点，方便回看。',
    contentHtml:
      '<p>整理了一下上周实况里最有意思的几个片段：</p><ol><li>00:24:15 第一次触发隐藏结局</li><li>01:12:40 深夜即兴清唱</li><li>01:48:05 压哨通关瞬间</li></ol>',
    authorName: '星海漫游者',
    tags: ['切片', '安利'],
    pinned: false,
    viewCount: 316,
    replyCount: 1,
    likeCount: 37,
    createAt: now - 5 * dayMs,
    comments: DEMO_TOPIC_102_COMMENTS,
  },
]

export const DEMO_VOTE_DATA: PublicVoteData = {
  active: true,
  title: '周五加演安可曲投票',
  totalVotes: 312,
  endAt: now + 2 * dayMs,
  options: [
    { id: 1, label: '星辰大海（钢琴版）', count: 146 },
    { id: 2, label: 'Lemon（吉他不插电）', count: 98 },
    { id: 3, label: 'City of Stars', count: 68 },
  ],
}

export const DEMO_BILI_VIDEOS: PublicBiliVideo[] = [
  {
    bvid: 'BV1xx411c7mD',
    title: '【翻唱】星辰大海 - 不插电钢琴版',
    pic: '',
    play: 48200,
    danmaku: 612,
    length: '04:12',
    created: Math.floor((now - 6 * dayMs) / 1000),
    description: '周年纪念翻唱作品',
  },
  {
    bvid: 'BV1yy411c7mE',
    title: '【直播切片】深夜电台点歌精选 Vol.12',
    pic: '',
    play: 21500,
    danmaku: 308,
    length: '12:45',
    created: Math.floor((now - 12 * dayMs) / 1000),
    description: '歌回高光集锦',
  },
]

export const DEMO_BILI_DYNAMICS: PublicBiliDynamic[] = [
  {
    id: 'dyn-1',
    text: '今晚 21:00 不插电歌回准时开播，新准备了三首日文慢歌，直播间见。',
    images: [],
    publishTime: now - 6 * 3600_000,
    likes: 412,
    comments: 56,
    url: 'https://t.bilibili.com',
  },
  {
    id: 'dyn-2',
    text: '二周年视频征集还剩两周截止，已经收到好多精彩切片，谢谢大家！',
    images: [],
    publishTime: now - 2 * dayMs,
    likes: 628,
    comments: 89,
    url: 'https://t.bilibili.com',
  },
]

const DEMO_TSX_SOURCE = `import React, { useEffect, useState } from 'react'

export default function CustomShowcase() {
  const [ctx, setCtx] = useState(null)
  const [songs, setSongs] = useState([])
  const [copied, setCopied] = useState('')

  useEffect(() => {
    window.vtsuru.getContext().then(setCtx).catch(() => {})
    window.vtsuru.getSongs({ limit: 4 }).then((res) => setSongs(res.items || [])).catch(() => {})
  }, [])

  const handleCopy = async (name) => {
    const ok = await window.vtsuru.copyText('点歌 ' + name)
    if (ok) {
      setCopied(name)
      window.vtsuru.toast('已复制点歌指令：点歌 ' + name, 'success')
    }
  }

  return (
    <div className="sandbox-shell">
      <div className="sandbox-head">
        <span className="sandbox-badge">TSX SANDBOX LIVE</span>
        <h2>{ctx?.streamer?.name || '星野遥 Haruka'} · 互动精选台</h2>
        <p>{ctx?.streamer?.title || '运行在隔离沙箱中的单文件 TSX 展示组件'}</p>
      </div>
      <div className="sandbox-grid">
        {songs.map((song) => (
          <div key={song.id} className="sandbox-item">
            <div>
              <strong>{song.name}</strong>
              <div className="sandbox-sub">{(song.author || []).join(' / ')}</div>
            </div>
            <button type="button" className="sandbox-btn" onClick={() => handleCopy(song.name)}>
              {copied === song.name ? '已复制' : '复制点歌'}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
`

const DEMO_TSX_CSS = `
.sandbox-shell {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.sandbox-head {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.sandbox-badge {
  display: inline-block;
  width: fit-content;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  padding: 2px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--primary) 18%, transparent);
  color: var(--primary);
}
.sandbox-head h2 {
  margin: 0;
  font-size: 18px;
}
.sandbox-head p {
  margin: 0;
  font-size: 13px;
  color: var(--muted-foreground);
}
.sandbox-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
}
.sandbox-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px;
  border-radius: var(--radius, 8px);
  border: 1px solid var(--border);
  background: var(--card);
}
.sandbox-sub {
  font-size: 12px;
  color: var(--muted-foreground);
  margin-top: 2px;
}
.sandbox-btn {
  border: 1px solid var(--border);
  background: var(--primary);
  color: var(--primary-foreground, #fff);
  border-radius: 6px;
  padding: 5px 10px;
  font-size: 12px;
  cursor: pointer;
}
`

export function buildDemoPagesSettings(
  templateOverride?: string,
  modeOverride?: string,
): UserPagesSettings {
  const siteTemplate: SiteTemplateId = isValidSiteTemplateId(templateOverride)
    ? templateOverride
    : 'default'
  const demoBlockProject = {
    version: 1 as const,
    blocks: [
      {
        id: 'b-profile',
        type: 'profile' as const,
        props: {
          displayName: '星野遥 Haruka',
          subtitle: '歌势 · 深夜电台主理人',
          bio: '欢迎来到区块化个人主页演示，涵盖日程、歌单、统计、FAQ 与互动模块。',
          showLiveBadge: true,
        },
      },
      {
        id: 'b-alert',
        type: 'alert' as const,
        props: {
          variant: 'info',
          title: '本周特别企划',
          content: '周五 21:00 不插电歌回开放提前点歌，可在下方歌单或提问箱提交。',
        },
      },
      {
        id: 'b-layout',
        type: 'layout' as const,
        props: { columns: 2, gap: 16 },
        children: [
          {
            id: 'b-live',
            type: 'liveStatus' as const,
            props: { title: '直播间状态' },
          },
          {
            id: 'b-tags',
            type: 'tags' as const,
            props: {
              title: '频道标签',
              items: ['深夜电台', '不插电歌回', '国语流行', 'JPOP', '独立游戏'],
            },
          },
        ],
      },
      {
        id: 'b-schedule',
        type: 'streamSchedule' as const,
        props: { title: '本周直播日程' },
      },
      {
        id: 'b-songs',
        type: 'songList' as const,
        props: { title: '热门歌单预览', limit: 6 },
      },
      {
        id: 'b-faq',
        type: 'faq' as const,
        props: {
          title: '常见问题',
          items: [
            {
              question: '直播间怎么点歌？',
              answer: '在歌单页点击任意歌曲即可复制点歌指令，在直播间弹幕发送即可。',
            },
            {
              question: '商务或联动合作如何联系？',
              answer: '请通过简介中的公开联系渠道或站内提问箱留言说明来意。',
            },
          ],
        },
      },
      {
        id: 'b-footer',
        type: 'footer' as const,
        props: { text: 'VTsuru 公开展示页 · 区块引擎渲染' },
      },
    ],
  }

  const demoCustomConfig = {
    tsxSource: DEMO_TSX_SOURCE,
    cssSource: DEMO_TSX_CSS,
    heightMode: 'auto' as const,
    height: 420,
    maxHeight: 1600,
    assets: [],
    framed: true,
    backgrounded: true,
    immersive: false,
  }

  const resolvedMode =
    modeOverride === 'block' || modeOverride === 'custom' || modeOverride === 'legacy'
      ? modeOverride
      : 'legacy'

  return {
    version: 2,
    siteTemplate,
    home: {
      mode: resolvedMode,
      title: '星野遥 Haruka',
      description: '歌势 / 深夜电台公开展示页',
      ...(resolvedMode === 'block' ? { block: demoBlockProject } : {}),
      ...(resolvedMode === 'custom' ? { custom: demoCustomConfig } : {}),
    },
    pages: {
      blocks: {
        mode: 'block',
        title: '区块展示',
        navVisible: true,
        navOrder: 1,
        block: demoBlockProject,
      },
      sandbox: {
        mode: 'custom',
        title: 'TSX 沙箱',
        navVisible: true,
        navOrder: 2,
        custom: demoCustomConfig,
      },
    },
  }
}
