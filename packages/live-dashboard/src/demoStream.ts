import type { DashboardEvent, GuardLevel } from './types'

interface DemoUser {
  uid: number
  username: string
  medalName?: string
  medalLevel?: number
  guardLevel: GuardLevel
  isAdmin?: boolean
}

const DEMO_USERS: readonly DemoUser[] = [
  { uid: 102401, username: '夜航船长', medalName: '星海', medalLevel: 24, guardLevel: 2 },
  { uid: 102402, username: '青柠汽水', medalName: '星海', medalLevel: 16, guardLevel: 3 },
  {
    uid: 102403,
    username: '白昼观测者',
    medalName: '星海',
    medalLevel: 12,
    guardLevel: 0,
    isAdmin: true,
  },
  { uid: 102404, username: '雨声白噪音', medalName: '星海', medalLevel: 9, guardLevel: 0 },
  { uid: 102405, username: '折纸鹤', medalName: '星海', medalLevel: 21, guardLevel: 3 },
  { uid: 102406, username: '微风过境', medalName: '晴空', medalLevel: 7, guardLevel: 0 },
  { uid: 102407, username: '深海蓝鲸', medalName: '星海', medalLevel: 28, guardLevel: 1 },
  { uid: 102408, username: '林间小鹿', guardLevel: 0 },
]

const DEMO_DANMAKU_TEXTS: readonly string[] = [
  '晚上好呀！今天背景音乐很舒服',
  '好听！',
  '好听！',
  '再来一首',
  '请问这首歌叫什么名字？',
  '麦克风混响刚刚好，人声很清晰',
  '高音部分太稳了',
  '周末还会有歌回安排吗？',
  '打卡签到，准时前排报到',
  '刚才那段副歌可以切高光了',
  '能不能点一首稻香？',
  '声音稍微比伴奏大一点点更舒服',
  '再来一首',
  '请问下次联动直播是什么时候？',
]

const DEMO_SC_TEMPLATES: ReadonlyArray<{ price: number; message: string; duration: number }> = [
  { price: 30, message: '辛苦啦，点一首《夜空中最亮的星》，注意保护嗓子', duration: 60 },
  { price: 50, message: '从上次歌回追到现在，今天的音准状态特别在线', duration: 120 },
  { price: 100, message: '请问下周舰长回馈的定制壁纸什么时候发呀？', duration: 300 },
  { price: 500, message: '周年庆快乐！祝直播间越来越好，今年继续陪你唱歌', duration: 900 },
]

const DEMO_GIFT_TEMPLATES: ReadonlyArray<{
  giftName: string
  price: number
  costPrice?: number
  blindBoxName?: string
  giftCount: number
}> = [
  { giftName: '小花花', price: 0.1, giftCount: 10 },
  { giftName: '打call', price: 5.2, giftCount: 1 },
  { giftName: '星愿水晶', price: 128, costPrice: 50, blindBoxName: '星愿盲盒', giftCount: 1 },
  { giftName: '幸运小熊', price: 19.9, costPrice: 50, blindBoxName: '星愿盲盒', giftCount: 1 },
  { giftName: '浪漫城堡', price: 188, costPrice: 100, blindBoxName: '心动盲盒', giftCount: 1 },
  { giftName: '节奏风暴', price: 100, giftCount: 1 },
]

export interface SongRequestItem {
  id: string
  songName: string
  artist: string
  requester: string
  source: 'free' | 'sc' | 'guard'
  status: 'waiting' | 'singing' | 'done'
}

export interface QueueMemberItem {
  id: string
  uid: number
  username: string
  note: string
  status: 'waiting' | 'active' | 'done'
}

export interface VoteOptionItem {
  id: string
  label: string
  votes: number
}

export interface TodoItem {
  id: string
  text: string
  done: boolean
}

export interface QuestionBoxItem {
  id: string
  author: string
  content: string
  pinned: boolean
  answered: boolean
  createdAt: number
}

export interface PointRedeemItem {
  id: string
  username: string
  rewardName: string
  costPoints: number
  fulfilled: boolean
  createdAt: number
}

export interface VideoCollectItem {
  id: string
  title: string
  author: string
  bvid: string
  duration: string
  status: 'pending' | 'approved' | 'rejected'
}

export interface ChecklistItem {
  id: string
  label: string
  group: string
  checked: boolean
}

export interface TranscriptLine {
  id: string
  timestamp: number
  text: string
  marked?: boolean
}

let seq = 1

function nextId(prefix: string): string {
  seq += 1
  return `${prefix}-${Date.now()}-${seq}`
}

export function createSeedDemoEvents(now = Date.now()): DashboardEvent[] {
  const u0 = DEMO_USERS[0]!
  const u1 = DEMO_USERS[1]!
  const u2 = DEMO_USERS[2]!
  const u3 = DEMO_USERS[3]!
  const u4 = DEMO_USERS[4]!
  const u5 = DEMO_USERS[5]!
  const u6 = DEMO_USERS[6]!

  return [
    {
      id: 'seed-1',
      type: 'enter',
      timestamp: now - 95_000,
      uid: u5.uid,
      username: u5.username,
      medalName: u5.medalName,
      medalLevel: u5.medalLevel,
      guardLevel: u5.guardLevel,
    },
    {
      id: 'seed-2',
      type: 'danmaku',
      timestamp: now - 82_000,
      uid: u2.uid,
      username: u2.username,
      medalName: u2.medalName,
      medalLevel: u2.medalLevel,
      guardLevel: u2.guardLevel,
      isAdmin: u2.isAdmin,
      message: '房管已就位，音频和画面目前都很正常',
    },
    {
      id: 'seed-3',
      type: 'sc',
      timestamp: now - 68_000,
      uid: u0.uid,
      username: u0.username,
      medalName: u0.medalName,
      medalLevel: u0.medalLevel,
      guardLevel: u0.guardLevel,
      price: 50,
      scDuration: 120,
      message: '今晚状态真好，想听一首《晴天》可以吗？',
    },
    {
      id: 'seed-4',
      type: 'gift',
      timestamp: now - 54_000,
      uid: u1.uid,
      username: u1.username,
      medalName: u1.medalName,
      medalLevel: u1.medalLevel,
      guardLevel: u1.guardLevel,
      giftName: '星愿水晶',
      blindBoxName: '星愿盲盒',
      giftCount: 1,
      price: 128,
      costPrice: 50,
    },
    {
      id: 'seed-5',
      type: 'danmaku',
      timestamp: now - 40_000,
      uid: u3.uid,
      username: u3.username,
      medalName: u3.medalName,
      medalLevel: u3.medalLevel,
      guardLevel: u3.guardLevel,
      message: '好听！',
    },
    {
      id: 'seed-6',
      type: 'danmaku',
      timestamp: now - 36_000,
      uid: u4.uid,
      username: u4.username,
      medalName: u4.medalName,
      medalLevel: u4.medalLevel,
      guardLevel: u4.guardLevel,
      message: '好听！',
    },
    {
      id: 'seed-7',
      type: 'guard',
      timestamp: now - 28_000,
      uid: u4.uid,
      username: u4.username,
      medalName: u4.medalName,
      medalLevel: u4.medalLevel,
      guardLevel: 3,
      price: 198,
      giftName: '舰长',
      giftCount: 1,
      message: '续费了 1 个月舰长',
    },
    {
      id: 'seed-8',
      type: 'danmaku',
      timestamp: now - 16_000,
      uid: u5.uid,
      username: u5.username,
      medalName: u5.medalName,
      medalLevel: u5.medalLevel,
      guardLevel: u5.guardLevel,
      message: '请问今天歌单会在哪里同步呀？',
    },
    {
      id: 'seed-9',
      type: 'gift',
      timestamp: now - 11_000,
      uid: u6.uid,
      username: u6.username,
      medalName: u6.medalName,
      medalLevel: u6.medalLevel,
      guardLevel: u6.guardLevel,
      giftName: '幸运小熊',
      blindBoxName: '星愿盲盒',
      giftCount: 1,
      price: 19.9,
      costPrice: 50,
    },
    {
      id: 'seed-10',
      type: 'follow',
      timestamp: now - 6_000,
      uid: 102408,
      username: '林间小鹿',
      guardLevel: 0,
    },
    {
      id: 'seed-11',
      type: 'like',
      timestamp: now - 3_000,
      uid: u1.uid,
      username: u1.username,
      medalName: u1.medalName,
      medalLevel: u1.medalLevel,
      guardLevel: u1.guardLevel,
    },
  ]
}

export function createNextDemoEvent(tick: number): DashboardEvent {
  const user = DEMO_USERS[tick % DEMO_USERS.length] ?? DEMO_USERS[0]!
  const roll = tick % 11
  const now = Date.now()

  if (roll === 3) {
    const sc = DEMO_SC_TEMPLATES[tick % DEMO_SC_TEMPLATES.length] ?? DEMO_SC_TEMPLATES[0]!
    return {
      id: nextId('demo-sc'),
      type: 'sc',
      timestamp: now,
      uid: user.uid,
      username: user.username,
      medalName: user.medalName,
      medalLevel: user.medalLevel,
      guardLevel: user.guardLevel,
      price: sc.price,
      scDuration: sc.duration,
      message: sc.message,
    }
  }

  if (roll === 6) {
    const gift = DEMO_GIFT_TEMPLATES[tick % DEMO_GIFT_TEMPLATES.length] ?? DEMO_GIFT_TEMPLATES[0]!
    return {
      id: nextId('demo-gift'),
      type: 'gift',
      timestamp: now,
      uid: user.uid,
      username: user.username,
      medalName: user.medalName,
      medalLevel: user.medalLevel,
      guardLevel: user.guardLevel,
      giftName: gift.giftName,
      giftCount: gift.giftCount,
      price: gift.price,
      costPrice: gift.costPrice,
      blindBoxName: gift.blindBoxName,
    }
  }

  if (roll === 9) {
    const guardLevel: GuardLevel = tick % 2 === 0 ? 3 : 2
    return {
      id: nextId('demo-guard'),
      type: 'guard',
      timestamp: now,
      uid: user.uid,
      username: user.username,
      medalName: user.medalName,
      medalLevel: user.medalLevel,
      guardLevel,
      price: guardLevel === 2 ? 1998 : 198,
      giftName: guardLevel === 2 ? '提督' : '舰长',
      giftCount: 1,
      message: guardLevel === 2 ? '开通了提督' : '开通了舰长',
    }
  }

  if (roll === 4) {
    return {
      id: nextId('demo-enter'),
      type: 'enter',
      timestamp: now,
      uid: user.uid,
      username: user.username,
      medalName: user.medalName,
      medalLevel: user.medalLevel,
      guardLevel: user.guardLevel,
    }
  }

  if (roll === 8) {
    return {
      id: nextId('demo-like'),
      type: tick % 2 === 0 ? 'like' : 'follow',
      timestamp: now,
      uid: user.uid,
      username: user.username,
      medalName: user.medalName,
      medalLevel: user.medalLevel,
      guardLevel: user.guardLevel,
    }
  }

  const text = DEMO_DANMAKU_TEXTS[tick % DEMO_DANMAKU_TEXTS.length] ?? '好听！'
  return {
    id: nextId('demo-dm'),
    type: 'danmaku',
    timestamp: now,
    uid: user.uid,
    username: user.username,
    medalName: user.medalName,
    medalLevel: user.medalLevel,
    guardLevel: user.guardLevel,
    isAdmin: user.isAdmin,
    message: text,
  }
}

export const INITIAL_SONGS: SongRequestItem[] = [
  {
    id: 'song-1',
    songName: '晴天',
    artist: '周杰伦',
    requester: '夜航船长',
    source: 'sc',
    status: 'singing',
  },
  {
    id: 'song-2',
    songName: '夜空中最亮的星',
    artist: '逃跑计划',
    requester: '折纸鹤',
    source: 'guard',
    status: 'waiting',
  },
  {
    id: 'song-3',
    songName: '稻香',
    artist: '周杰伦',
    requester: '青柠汽水',
    source: 'free',
    status: 'waiting',
  },
]

export const INITIAL_QUEUE: QueueMemberItem[] = [
  { id: 'q-1', uid: 102401, username: '夜航船长', note: '联机房号已就绪', status: 'active' },
  { id: 'q-2', uid: 102402, username: '青柠汽水', note: '等下一局进队', status: 'waiting' },
  { id: 'q-3', uid: 102405, username: '折纸鹤', note: '候补位', status: 'waiting' },
]

export const INITIAL_VOTE_OPTIONS: VoteOptionItem[] = [
  { id: 'v-1', label: '继续点歌加唱两首', votes: 34 },
  { id: 'v-2', label: '切杂谈念提问箱', votes: 21 },
  { id: 'v-3', label: '联机水友赛', votes: 14 },
]

export const INITIAL_TODOS: TodoItem[] = [
  { id: 'todo-1', text: '21:30 口播下周日程与歌回预告', done: false },
  { id: 'todo-2', text: '核对本场新上舰名单并登记礼盒', done: false },
  { id: 'todo-3', text: '测试 OBS 切场转场音效音量', done: true },
]

export const INITIAL_QUESTIONS: QuestionBoxItem[] = [
  {
    id: 'qb-1',
    author: '匿名观众',
    content: '平时练声大概会做哪些开嗓练习？有没有适合新手的推荐',
    pinned: true,
    answered: false,
    createdAt: Date.now() - 180_000,
  },
  {
    id: 'qb-2',
    author: '雨声白噪音',
    content: '今年夏天还会做翻唱合唱企划吗？',
    pinned: false,
    answered: false,
    createdAt: Date.now() - 420_000,
  },
]

export const INITIAL_REDEEMS: PointRedeemItem[] = [
  {
    id: 'rd-1',
    username: '青柠汽水',
    rewardName: '指定换装表情 5 分钟',
    costPoints: 500,
    fulfilled: false,
    createdAt: Date.now() - 240_000,
  },
  {
    id: 'rd-2',
    username: '折纸鹤',
    rewardName: '定制早安语音一条',
    costPoints: 1200,
    fulfilled: true,
    createdAt: Date.now() - 600_000,
  },
]

export const INITIAL_VIDEOS: VideoCollectItem[] = [
  {
    id: 'vid-1',
    title: '【手书】星海巡航三分钟混剪',
    author: '白昼观测者',
    bvid: 'BV1xx411c7mD',
    duration: '03:18',
    status: 'pending',
  },
  {
    id: 'vid-2',
    title: '上周歌回高光切片合集',
    author: '微风过境',
    bvid: 'BV1ab411k7zP',
    duration: '05:42',
    status: 'approved',
  },
]

export const INITIAL_CHECKLIST: ChecklistItem[] = [
  { id: 'chk-1', label: '确认麦克风与伴奏轨电平无爆音', group: '音频', checked: true },
  { id: 'chk-2', label: '确认 OBS 推流码率与录屏回放缓存开启', group: '画面', checked: true },
  { id: 'chk-3', label: '确认桌面敏感通知已静音', group: '隐私', checked: false },
  { id: 'chk-4', label: '确认弹幕机与礼物提示浏览器源在线', group: '组件', checked: false },
]

export const INITIAL_TRANSCRIPTS: TranscriptLine[] = [
  {
    id: 'tr-1',
    timestamp: Date.now() - 75_000,
    text: '大家晚上好，先试一下今天的伴奏音量合不合适。',
  },
  {
    id: 'tr-2',
    timestamp: Date.now() - 42_000,
    text: '第一首歌先唱《晴天》，唱完之后来看一下提问箱。',
  },
  {
    id: 'tr-3',
    timestamp: Date.now() - 12_000,
    text: '感谢折纸鹤续费舰长，也感谢大家的点歌支持。',
  },
]
