import type { ResponseLiveInfoModel } from '@/api/generated/model/responseLiveInfoModel'
import type { ResponseOrgStreamerDetailModel } from '@/api/generated/model/responseOrgStreamerDetailModel'

export const OrgPermissions = {
  None: 0,
  ViewRevenue: 1 << 0,
  ManageOrders: 1 << 1,
  ManagePoints: 1 << 2,
  ManageStreamers: 1 << 3,
  ManageMembers: 1 << 4,
  ViewAudit: 1 << 5,
  ManageSchedule: 1 << 6,
  ManageOrg: 1 << 7,
  All: (1 << 8) - 1,
} as const

export type OrgPermissionFlag = (typeof OrgPermissions)[keyof typeof OrgPermissions]

export function hasOrgPermission(perms: number, flag: number): boolean {
  if (flag === 0) return true
  return (perms & flag) === flag
}

export interface UserBasicInfo {
  name: string
  id: number
  isBiliAuthed: boolean
  faceUrl?: string
}

export interface OrgInfoModel {
  id: number
  name: string
  description?: string | null
  ownerUserId: number
  ownerName?: string | null
  role: number
  canViewRevenue?: boolean
  memberCount?: number
  streamerCount?: number
  liveStreamerCount?: number
  permissions?: number
  presetKey?: string | null
  allowedGroupIds?: number[] | null
  slug?: string | null
  avatarUrl?: string | null
  isPublic?: boolean
}

export interface MyAuthorizedOrgItem {
  orgId: number
  orgName: string
  orgDescription?: string | null
  ownerUserId: number
  ownerName?: string | null
  allowPointManage: boolean
  allowScheduleManage?: boolean
  addedAt: number
  respondedAt?: number | null
}

export interface ChartItem {
  income: number
  incomeWithGuard?: number
  giftIncome?: number
  scIncome?: number
  guardIncome?: number
  interactionCount: number
  danmakuCount: number
  payingUsers: number
  interactionUsers: number
  liveMinutes: number
}

export interface SummaryRangeData {
  totalIncome: number
  totalIncomeWithGuard?: number
  totalGiftIncome?: number
  totalSCIncome?: number
  totalGuardIncome?: number
  totalInteractions: number
  totalDanmakuCount: number
  totalLiveMinutes: number
  totalLives?: number
  incomeTrend: number
  incomeWithGuardTrend?: number
  interactionTrend: number
  danmakuTrend: number
}

export interface Summary {
  last7Days: SummaryRangeData
  last30Days: SummaryRangeData
  customRange?: SummaryRangeData | null
}

export interface OrgAnalyzeStreamerRankItem {
  streamerId: number
  name: string
  faceUrl?: string | null
  groupId?: number | null
  isLiving: boolean
  totalIncome: number
  totalIncomeWithGuard: number
  totalGiftIncome: number
  totalSCIncome: number
  totalGuardIncome: number
  danmakuCount: number
  interactionCount: number
  liveMinutes: number
  liveCount: number
  effectiveDays: number
}

export interface AnalyzeData {
  summary: Summary
  chartData: Record<number, ChartItem>
  streamerRanking?: OrgAnalyzeStreamerRankItem[]
}

export type SummaryRange = 'last7Days' | 'last30Days' | 'customRange'

export type LiveInfoModel = ResponseLiveInfoModel & {
  totalGiftIncome?: number
  totalSCIncome?: number
  totalGuardIncome?: number
}

export interface OrgLiveItem {
  streamer: UserBasicInfo
  live: LiveInfoModel
}

export interface OrgLiveEventItem {
  time: number
  name: string
  message: string
  type: number
  num: number
  price: number
}

export interface OrgLiveDetailModel {
  streamer: UserBasicInfo
  live: LiveInfoModel
  paidEvents: OrgLiveEventItem[]
  recentDanmakus: OrgLiveEventItem[]
}

export interface OrgGroupItem {
  id: number
  name: string
  color?: string | null
  description?: string | null
  sortOrder: number
  streamerCount?: number
}

export interface OrgStreamerItem {
  streamer: UserBasicInfo
  status: number
  allowPointManage?: boolean
  allowScheduleManage?: boolean
  note?: string | null
  groupId?: number | null
  tags?: string | null
  monthlyTargetDays?: number | null
  monthlyTargetMinutes?: number | null
  isLiving?: boolean
  addedAt: number
  respondedAt: number | null
  addedByUserId: number
}

export interface OrgMemberItem {
  user: UserBasicInfo
  role: number
  canViewRevenue?: boolean
  permissions?: number
  presetKey?: string | null
  allowedGroupIds?: number[] | null
  joinedAt: number
}

export type OrgStreamerDetailModel = ResponseOrgStreamerDetailModel & {
  totalLives?: number
  allowPointManage?: boolean
}

export interface OrgInviteResponseModel {
  token: string
  expiresAt: number
  joinUrl: string
}

export interface OrgInviteMemberListItem {
  token: string
  joinUrl: string
  expiresAt: number
  status: number
  role: number
  createdByUserId: number
  createdByName?: string | null
  createdByUserName?: string | null
  targetUserId: number | null
  targetUserName: string | null
  usedCount: number
  maxUses?: number | null
  lastUsedAt: number | null
  isRevoked: boolean
}

export interface OrgInviteStreamerListItem {
  token: string
  joinUrl: string
  expiresAt: number
  status: number
  createdByUserId: number
  createdByName?: string | null
  createdByUserName?: string | null
  targetStreamerUserId: number | null
  targetStreamerUserName: string | null
  usedCount: number
  maxUses?: number | null
  allowPointManage?: boolean
  lastUsedAt: number | null
  isRevoked: boolean
}

export interface OrgPointGoodsItem {
  id: number
  name: string
  description?: string | null
  price: number
  stock: number
  streamerId?: number
  streamerName?: string | null
  status?: number
  type?: number
  coverUrl?: string | null
  count?: number | null
}

export interface OrgAuditItem {
  id: number
  action: string
  detail: string
  createdAt: number
  userId: number
  userName?: string | null
}

export interface OrgAuditListResult {
  items: OrgAuditItem[]
  total: number
}

export type StreamerOption = {
  label: string
  value: number
}

export interface OrgMonthlyReportSummary {
  totalStreamers: number
  activeStreamers: number
  targetAchievedStreamers: number
  totalEffectiveDays: number
  totalLives: number
  totalLiveMinutes: number
  totalIncome: number
  totalIncomeWithGuard: number
  totalGiftIncome: number
  totalSCIncome: number
  totalGuardIncome: number
  totalDanmakuCount: number
  totalInteractionCount: number
  totalPayingUsers: number
}

export interface OrgMonthlyReportRow {
  streamer: UserBasicInfo
  groupId?: number | null
  groupName?: string | null
  tags?: string | null
  isLiving: boolean
  liveCount: number
  activeDays: number
  effectiveDays: number
  liveMinutes: number
  targetDays?: number | null
  targetMinutes?: number | null
  daysAchieved?: boolean | null
  minutesAchieved?: boolean | null
  totalIncome: number
  totalIncomeWithGuard: number
  totalGiftIncome: number
  totalSCIncome: number
  totalGuardIncome: number
  payingUsers: number
  danmakuCount: number
  interactionCount: number
  lastLiveAt?: number | null
  idleDays?: number | null
}

export interface OrgMonthlyReportModel {
  year: number
  month: number
  from: number
  to: number
  minEffectiveMinutes: number
  summary: OrgMonthlyReportSummary
  items: OrgMonthlyReportRow[]
}

export interface OrgGuardsSummary {
  totalGuards: number
  governorCount: number
  admiralCount: number
  captainCount: number
  monthGuardIncome: number
}

export interface OrgStreamerGuardSummary {
  streamer: UserBasicInfo
  groupId?: number | null
  groupName?: string | null
  totalGuards: number
  governorCount: number
  admiralCount: number
  captainCount: number
  monthGuardIncome: number
  lastSyncAt?: number | null
}

export interface OrgGuardMemberItem {
  streamerId: number
  streamerName: string
  username: string
  guardLevel: number
  accompanyDays: number
  lastUpdateTime: number
}

export interface OrgGuardsOverviewModel {
  summary: OrgGuardsSummary
  byStreamer: OrgStreamerGuardSummary[]
  members: OrgGuardMemberItem[]
}

export interface OrgPointUserItem {
  streamerId: number
  streamerName?: string | null
  oUId: string
  authId?: number | null
  biliUid?: number | null
  name: string
  point: number
  lastUpdateAt?: number | null
}

export interface OrgScheduleDayItem {
  id?: string | null
  title?: string | null
  tag?: string | null
  time?: string | null
  tagColor?: string | null
}

export interface OrgStreamerScheduleRow {
  streamer: UserBasicInfo
  groupId?: number | null
  groupName?: string | null
  groupColor?: string | null
  allowScheduleManage: boolean
  version: string
  days: OrgScheduleDayItem[][]
}

export interface OrgWeekScheduleModel {
  year: number
  week: number
  streamers: OrgStreamerScheduleRow[]
}

export interface OrgSettingsModel {
  orgId: number
  slug?: string | null
  isPublic: boolean
  avatarUrl?: string | null
  bannerUrl?: string | null
  publicTagline?: string | null
  publicNotice?: string | null
  showPublicSchedule: boolean
  showPublicLiveStatus: boolean
  webhookUrl?: string | null
  hasWebhookSecret: boolean
  webhookNotifyLiveStart: boolean
  webhookNotifyLiveStop: boolean
  webhookNotifyDailySummary: boolean
  webhookRelayConfigured?: boolean
}

export interface OrgWebhookResult {
  ok: boolean
  statusCode: number
  message: string
}

export interface OrgPublicStreamerItem {
  id: number
  name: string
  faceUrl?: string | null
  biliUid?: number | null
  biliRoomId?: number | null
  groupId?: number | null
  groupName?: string | null
  groupColor?: string | null
  tags?: string | null
  isLiving: boolean
  liveTitle?: string | null
  liveCoverUrl?: string | null
  liveArea?: string | null
  liveStartAt?: number | null
}

export interface OrgPublicScheduleItem {
  streamerId: number
  streamerName: string
  streamerFaceUrl?: string | null
  groupId?: number | null
  dayOfWeek: number
  time?: string | null
  title?: string | null
  tag?: string | null
  tagColor?: string | null
}

export interface OrgPublicPageModel {
  id: number
  name: string
  slug?: string | null
  description?: string | null
  avatarUrl?: string | null
  bannerUrl?: string | null
  publicTagline?: string | null
  publicNotice?: string | null
  showPublicLiveStatus: boolean
  showPublicSchedule: boolean
  scheduleYear: number
  scheduleWeek: number
  groups: OrgGroupItem[]
  streamers: OrgPublicStreamerItem[]
  scheduleItems: OrgPublicScheduleItem[]
}
