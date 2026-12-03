import type { ShippingAddressInfo } from '@vtsuru/api/generated'
import type { UserPagesSettings } from '@vtsuru/scene-core/user-page'

interface PublicStreamerInfo {
  name?: string
  uId?: number
  faceUrl?: string
  coverUrl?: string
  frameUrl?: string
  title?: string
  isStreaming?: boolean
  roomId?: number
  parentArea?: string
  area?: string
  areaName?: string
  online?: number
  lastStreamAt?: number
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

interface PublicUserInfoExtra {
  enableFunctions?: number[]
  templateTypes?: { schedule?: string | null; songlist?: string | null }
  allowQuestionBoxUploadImage?: boolean
  allowQuestionBoxAnonymous?: boolean
  allowQuestionBoxUnregistedUser?: boolean
  showQuestionBoxPublicReplies?: boolean
  questionBoxDefaultPublic?: boolean
  questionBoxPaused?: boolean
  questionBoxPauseMessage?: string | null
  questionBoxNotice?: string | null
  questionBoxCooldownSeconds?: number
  questionBoxMaxMessageLength?: number
  questionBoxAllowFollowUp?: boolean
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
  extra?: PublicUserInfoExtra | null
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

export interface PublicIndexVideo {
  bvid?: string
  title?: string
  cover?: string
  url?: string
  description?: string
}

export interface PublicVoiceSample {
  id: string
  label: string
  category?: string
  src?: string
  durationSec?: number
}

export interface PublicUserIndexData {
  links: Record<string, string>
  linkOrder?: string[]
  videos?: PublicIndexVideo[]
  notification?: string
  ocTags?: string[]
  voices?: PublicVoiceSample[]
}

interface PublicSongOptions {
  needJianzhang?: boolean
  needTidu?: boolean
  needZongdu?: boolean
  scMinPrice?: number | null
  fanMedalMinLevel?: number | null
  needWearFanMedal?: boolean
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
  externalUrl?: string | null
  createTime?: number
  updateTime?: number
  from?: number
  proficiency?: string | null
  keyShift?: string | null
  keyShiftSemitones?: number | null
  aliases?: string[]
  isDisabled?: boolean | null
  isPinned?: boolean | null
  requestCount?: number | null
  finishCount?: number | null
  options?: PublicSongOptions | null
}

export interface PublicSongRequestItem {
  id: number
  songName: string
  song?: PublicSongItem | null
  status: number
  from?: number
  createAt: number
  finishAt?: number | null
  requestBy?: string | null
  user?: {
    uid?: number
    name?: string
  } | null
  pointCost?: number
  priorityLevel?: number
}

interface PublicSongRequestSetting {
  orderPrefix: string
  allowFromWeb: boolean
  allowAnonymousFromWeb: boolean
  enableOnStreaming: boolean
  onlyAllowSongList?: boolean
  queueMaxSize: number
  needJianzhang?: boolean
  needTidu?: boolean
  needZongdu?: boolean
  fanMedalMinLevel?: number
  enableWebCooldown?: boolean
  webCooldownSecond?: number
  enablePointRequest?: boolean
  pointRequestCost?: number
  allowPointPriority?: boolean
  pointPriorityCost?: number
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

interface PublicPointSubItem {
  id: number
  name: string
  description?: string | null
  count?: number | null
  price: number
  originalPrice?: number
  type: number
  maxBuyCount?: number
  canFreeBuy?: boolean
  coverUrl?: string | null
}

interface PublicServiceField {
  id: string
  label: string
  type: number
  required?: boolean
  placeholder?: string | null
  options?: string[] | null
}

export interface PublicPointGood {
  id: number
  name: string
  description: string
  content?: string | null
  price: number
  originalPrice?: number
  isOnDiscount?: boolean
  count?: number | null
  tags: string[]
  categoryId?: number | null
  categoryName?: string | null
  status: number
  type: number
  coverUrl: string | null
  canPurchase: boolean
  cannotPurchaseReason: string | null
  allowGuardLevel?: number
  canFreeBuy?: boolean
  hasGuardFreePrivilege?: boolean
  isAllowRebuy?: boolean
  maxBuyCount?: number
  purchasedCount?: number
  soldCount?: number
  hasPurchased?: boolean
  maxSubItemSelections?: number | null
  subItems?: PublicPointSubItem[]
  serviceFields?: PublicServiceField[]
}

export interface PublicPointCategory {
  id: number
  name: string
  parentId?: number | null
  count?: number
}

export type ViewerShippingAddress = ShippingAddressInfo

export interface PublicPointOrderResult {
  id: number
  point: number
  type: number
  status: number
  remark?: string | null
  createAt: number
  goodsName: string
  goodsContent?: string | null
  virtualKeys?: string[] | null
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

export interface ViewerCheckInStatus {
  hasCheckedInToday: boolean
  consecutiveDays: number
  totalDays: number
  points: number
  todayRank?: number
  lastCheckInTime?: number
}

export interface PublicQueueEntry {
  id: number | string
  name: string
  avatar?: string
  status?: number
  from?: number
  joinAt: number
  note?: string
  uid?: number
  oid?: string
  priorityLevel?: number
  pointCost?: number
  batchNo?: number | null
}

export interface PublicQueueState {
  isOpen: boolean
  title?: string
  description?: string
  maxSize?: number
  teamSize?: number
  keyword?: string
  leaveKeyword?: string
  allowFromWeb?: boolean
  enableOnStreaming?: boolean
  needJianzhang?: boolean
  needTidu?: boolean
  needZongdu?: boolean
  fanMedalMinLevel?: number | null
  enablePointJoin?: boolean
  pointJoinCost?: number
  allowPointPriority?: boolean
  pointPriorityCost?: number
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
  duplicatePolicy?: number
  isFinish: boolean
}

export interface PublicVideoPreview {
  bvid: string
  title: string
  cover: string
  ownerName: string
  duration: number
  tname: string
  eligible: boolean
  ruleError?: string | null
  alreadyExists?: boolean
}

export interface PublicVideoSubmission {
  bvid: string
  title: string
  cover?: string
  status: number
  createAt: number
  description?: string | null
  rejectReason?: string | null
}

export interface PublicForumInfo {
  ownerId?: number
  name: string
  description?: string
  topicCount?: number
  level?: number
  isApplied?: boolean
  isMember?: boolean
  isAdmin?: boolean
  requireApply?: boolean
  allowedViewerLevel?: number
}

export interface PublicForumPage<T> {
  items: T[]
  total: number
  hasMore: boolean
}

interface PublicForumReply {
  id: number
  authorName: string
  authorAvatar?: string
  contentHtml: string
  createAt: number
  likeCount?: number
  replyToName?: string
}

export interface PublicForumComment {
  id: number
  authorName: string
  authorAvatar?: string
  contentHtml: string
  createAt: number
  likeCount: number
  liked?: boolean
  replies: PublicForumReply[]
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
  isLocked?: boolean
  liked?: boolean
  viewCount: number
  replyCount: number
  likeCount: number
  createAt: number
  updateAt?: number
  replies?: PublicForumReply[]
  comments?: PublicForumComment[]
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
  likes?: number
  comments?: number
  url: string
}

export interface PublicBootstrapBundle {
  userInfo: PublicUserInfo
  biliInfo: BiliProfile | null
  pagesSettings: UserPagesSettings
  isDemoFallback: boolean
}

export interface ViewerBiliIdentity {
  id: number
  userId: number
  openId?: string
  name: string
  face?: string
  guardInfo?: Record<number, number>
}
