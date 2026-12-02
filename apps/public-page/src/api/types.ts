import type { UserPagesSettings } from '@vtsuru/scene-core/user-page'

interface PublicStreamerInfo {
  name?: string
  faceUrl?: string
  coverUrl?: string
  title?: string
  isStreaming?: boolean
  roomId?: number
  areaName?: string
  online?: number
  lastLiveTime?: number
}

export interface PublicLiveReserve {
  sid: number
  title: string
  planStart: number
  expire?: number
  total?: number
  year?: number
  week?: number
  dayOfWeek?: number
  time?: string
}

export interface PublicUserInfo {
  id: number
  name: string
  biliId?: number
  biliRoomId?: number
  faceUrl?: string
  description?: string
  enabledFunctions?: number[]
  streamerInfo?: PublicStreamerInfo | null
  liveReserve?: PublicLiveReserve | null
  hasForum?: boolean
  followers?: number
  isFollowing?: boolean
}

export interface BiliProfile {
  name?: string
  face?: string
  sign?: string
  top_photo?: string
  top_photo_v2?: string
  fans?: number
  follower?: number
  follower_count?: number
  attention?: number
  friend?: number
  archive_count?: number
  video?: number
  likes?: number
  like_num?: number
  level?: number
  pendant?: {
    image?: string
    image_enhance?: string
    image_enhance_frame?: string
  }
  nameplate?: {
    image?: string
    name?: string
  }
  level_info?: {
    current_level?: number
  }
  official?: {
    title?: string
    desc?: string
  }
  Official?: {
    title?: string
    desc?: string
  }
  official_verify?: {
    desc?: string
  }
  vip?: {
    label?: {
      text?: string
    }
  }
}

interface PublicIndexVideo {
  bvid?: string
  title?: string
  cover?: string
  url?: string
  description?: string
}

export interface PublicUserIndexData {
  links: Record<string, string>
  linkOrder?: string[]
  videos?: PublicIndexVideo[]
  notification?: string
}

interface PublicSongOptions {
  needJianzhang?: boolean
  needTidu?: boolean
  needZongdu?: boolean
  scMinPrice?: number | null
  fanMedalMinLevel?: number | null
}

export interface PublicSongItem {
  id: number
  key: string
  name: string
  author: string[]
  tags: string[]
  language?: string[] | null
  translateName?: string | null
  description?: string | null
  cover?: string | null
  url?: string | null
  createTime?: number
  updateTime?: number
  from?: number
  options?: PublicSongOptions | null
}

interface PublicSongRequestItem {
  id: number
  songName: string
  song?: PublicSongItem | null
  status: number
  from?: number
  createAt: number
  finishAt?: number | null
  requestBy?: string | null
}

interface PublicSongRequestSetting {
  orderPrefix: string
  allowFromWeb: boolean
  allowAnonymousFromWeb: boolean
  enableOnStreaming: boolean
  queueMaxSize: number
  songListBackgroundUrl?: string
}

export interface PublicSongRequestState {
  songs: PublicSongRequestItem[]
  setting: PublicSongRequestSetting | null
}

interface PublicScheduleEntry {
  id?: string | null
  title?: string | null
  tag?: string | null
  time?: string | null
  tagColor?: string | null
  description?: string | null
}

export interface PublicScheduleWeek {
  year: number
  week: number
  version?: string
  days: PublicScheduleEntry[][]
}

interface PublicQuestionImage {
  path: string
}

export interface PublicQuestionItem {
  id: number
  tag?: string | null
  question: {
    message: string
    createdAt?: number
  }
  answer?: {
    message: string
    createdAt?: number
  } | null
  sendAt: number
  isAnonymous: boolean
  senderName: string
  likes?: number
  liked?: boolean
  questionImages: PublicQuestionImage[]
  answerImages: PublicQuestionImage[]
}

export interface PublicPointGood {
  id: number
  name: string
  description: string
  price: number
  count?: number | null
  tags: string[]
  categoryId?: number | null
  categoryName?: string | null
  status: number
  type: number
  coverUrl: string | null
  canPurchase: boolean
  cannotPurchaseReason: string | null
}

export interface PublicPointCategory {
  id: number
  name: string
  count?: number
}

export interface PublicCheckInRankItem {
  ouId?: string
  name: string
  avatar?: string
  consecutiveDays: number
  points: number
  lastCheckInTime: number
  isAuthed?: boolean
  monthlyCheckInCount: number
  totalCheckInCount: number
}

interface PublicQueueEntry {
  id: number | string
  name: string
  avatar?: string
  status?: number
  joinAt: number
  note?: string
}

export interface PublicQueueState {
  isOpen: boolean
  title?: string
  description?: string
  maxSize?: number
  keyword?: string
  items: PublicQueueEntry[]
}

export interface PublicVideoCollectItem {
  id: string
  shortId: string
  name: string
  description: string
  createAt: number
  startAt: number
  endAt: number
  videoCount: number
  maxVideoCount: number
  minVideoDuration: number
  maxVideoDuration: number
  allowedPartitions: string[]
  allowUnregisteredUser: boolean
  maxVideoPerUser: number
  requireDescription: boolean
  isFinish: boolean
}

export interface PublicForumInfo {
  id: number
  name: string
  description?: string
  topicCount?: number
  allowAnonymous?: boolean
}

export interface PublicForumTopic {
  id: number
  title: string
  summary?: string
  contentHtml?: string
  authorName: string
  authorAvatar?: string
  tags?: string[]
  pinned?: boolean
  viewCount: number
  replyCount: number
  likeCount: number
  createAt: number
  updateAt?: number
  replies?: PublicForumReply[]
}

interface PublicForumReply {
  id: number
  authorName: string
  authorAvatar?: string
  contentHtml: string
  createAt: number
  likeCount?: number
}

interface PublicVoteOption {
  id: string | number
  label: string
  count: number
  color?: string
}

export interface PublicVoteData {
  active: boolean
  title: string
  totalVotes: number
  endAt?: number
  options: PublicVoteOption[]
}

export interface PublicBiliVideo {
  bvid: string
  title: string
  pic: string
  play: number
  danmaku?: number
  length?: string
  created: number
  description?: string
}

export interface PublicBiliDynamic {
  id: string
  text: string
  images: string[]
  publishTime: number
  likes: number
  comments: number
  url: string
}

export interface PublicBootstrapBundle {
  userInfo: PublicUserInfo
  biliInfo: BiliProfile | null
  pagesSettings: UserPagesSettings
  isDemoFallback: boolean
}
