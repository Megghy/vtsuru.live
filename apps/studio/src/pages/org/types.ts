import type {
  OrgAnalyzeResponse,
  OrgInfoModel,
  OrgInviteMemberListItem,
  OrgInvitePreviewModel,
  OrgInviteStreamerListItem,
  OrgPointGoodsItem,
  ResponseMyAuthorizedOrgModel,
  ResponseOrgAuditLogItem,
  ResponseOrgLiveInfoModel,
  ResponseOrgMemberModel,
  ResponseOrgStreamerDetailModel,
  ResponseOrgStreamerModel,
  ResponsePointOrder2OwnerModel,
  SettingPoint,
} from '@vtsuru/api/generated'
import {
  GoodsStatus,
  OrgInviteStatuses,
  OrgMemberRoles,
  OrgStreamerStatuses,
} from '@vtsuru/api/generated'

import { createDefaultSettingPoint } from '../../auth/account'
import { createDemoOrders } from '../manage/point/demoData'

export type OrgTab = 'analyze' | 'lives' | 'streamers' | 'members' | 'points' | 'orders' | 'audit'

export const VALID_ORG_TABS = new Set<OrgTab>([
  'analyze',
  'lives',
  'streamers',
  'members',
  'points',
  'orders',
  'audit',
])

export interface StreamerOption {
  label: string
  value: number
}

export function withImageSize(url: string | null | undefined, suffix: string): string {
  if (!url) return ''
  return url.includes('@') ? url : `${url}${suffix}`
}

export function roleLabel(role: number | null | undefined): string {
  if (role === OrgMemberRoles.Owner) return 'Owner'
  if (role === OrgMemberRoles.Admin) return 'Admin'
  return 'Member'
}

export function streamerStatusLabel(status: number): string {
  if (status === OrgStreamerStatuses.Pending) return '待确认'
  if (status === OrgStreamerStatuses.Active) return '已授权'
  if (status === OrgStreamerStatuses.Rejected) return '已拒绝'
  if (status === OrgStreamerStatuses.Removed) return '已移除'
  return String(status)
}

export function streamerStatusTone(status: number): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === OrgStreamerStatuses.Active) return 'success'
  if (status === OrgStreamerStatuses.Pending) return 'warning'
  if (status === OrgStreamerStatuses.Rejected) return 'danger'
  return 'neutral'
}

export function inviteStatusLabel(status: number): string {
  switch (status) {
    case OrgInviteStatuses.Active:
      return '有效'
    case OrgInviteStatuses.Used:
      return '已使用'
    case OrgInviteStatuses.Accepted:
      return '已接受'
    case OrgInviteStatuses.Rejected:
      return '已拒绝'
    case OrgInviteStatuses.Expired:
      return '已过期'
    case OrgInviteStatuses.Revoked:
      return '已撤销'
    default:
      return `未知(${status})`
  }
}

export function inviteStatusTone(
  status: number,
): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  switch (status) {
    case OrgInviteStatuses.Active:
      return 'success'
    case OrgInviteStatuses.Accepted:
      return 'info'
    case OrgInviteStatuses.Used:
      return 'info'
    case OrgInviteStatuses.Expired:
      return 'warning'
    case OrgInviteStatuses.Rejected:
    case OrgInviteStatuses.Revoked:
      return 'danger'
    default:
      return 'neutral'
  }
}

export function canRevokeInvite(status: number, isRevoked: boolean): boolean {
  if (isRevoked) return false
  return status === OrgInviteStatuses.Active || status === OrgInviteStatuses.Used
}

export function normalizeTsMs(timestamp: number | null | undefined): number {
  if (!timestamp) return 0
  return timestamp > 1e11 ? timestamp : timestamp * 1000
}

export function formatOrgDate(timestamp: number | null | undefined): string {
  const ms = normalizeTsMs(timestamp)
  if (!ms) return '-'
  const date = new Date(ms)
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`
}

export function formatOrgDateTime(timestamp: number | null | undefined): string {
  const ms = normalizeTsMs(timestamp)
  if (!ms) return '-'
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function formatShortDateTime(timestamp: number | null | undefined): string {
  const ms = normalizeTsMs(timestamp)
  if (!ms) return '-'
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function formatHHMM(timestamp: number | null | undefined): string {
  const ms = normalizeTsMs(timestamp)
  if (!ms) return ''
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function formatMinutes(minutes: number | null | undefined): string {
  const m = Math.max(0, Math.round(minutes ?? 0))
  if (m < 60) return `${m} 分钟`
  const h = Math.floor(m / 60)
  const rest = m % 60
  return rest > 0 ? `${h}h ${rest}m` : `${h}h`
}

export function exportOrgCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
): void {
  const escape = (v: string | number) => {
    const s = String(v ?? '')
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const content = [headers, ...rows].map((r) => r.map(escape).join(',')).join('\n')
  const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  URL.revokeObjectURL(link.href)
}

const ORG_AUDIT_ACTION_LABELS: Record<string, string> = {
  'org.create': '创建组织',
  'org.update': '更新组织信息',
  'org.rename': '重命名组织',
  'org.dissolve': '解散组织',
  'org.transfer-owner': '移交所有权',
  'org.member-leave': '成员退出',
  'org.member-remove': '移出成员',
  'org.member-role-update': '调整成员角色',
  'org.member-permission-update': '调整成员营收权限',
  'org.member-invite': '成员邀请',
  'org.member-joined': '成员加入',
  'org.member-rejected': '成员拒绝邀请',
  'org.streamer-invite': '主播邀请',
  'org.streamer-joined': '主播授权',
  'org.streamer-rejected': '主播拒绝授权',
  'org.streamer-remove': '解除主播绑定',
  'org.streamer-update': '更新主播信息',
  'org.streamer-revoke-self': '主播主动撤销授权',
  'org.streamer-permission-update': '主播调整代管权限',
  'org.invite-revoke': '撤销邀请',
  'points.orders.update-status': '更新订单状态',
  'points.orders.update-express': '更新快递信息',
  'points.orders.service-update': '处理服务订单',
  'points.settings.update': '更新积分规则',
}

export function getOrgAuditActionLabel(action: string): string {
  return ORG_AUDIT_ACTION_LABELS[action] ?? action
}

// --- Demo Data Builders ---

export function createDemoOrgs(): OrgInfoModel[] {
  return [
    {
      id: 101,
      name: '星轨虚拟社团',
      description: '统一管理社团主播日程、直播数据与积分商城代管。',
      ownerUserId: 10001,
      ownerName: '星野璃音',
      role: OrgMemberRoles.Owner,
      canViewRevenue: true,
      memberCount: 7,
      streamerCount: 4,
      liveStreamerCount: 1,
    },
    {
      id: 102,
      name: '深夜歌回联合会',
      description: '跨频道歌回联动与共享数据分析。',
      ownerUserId: 10020,
      ownerName: '白雾 Kirika',
      role: OrgMemberRoles.Member,
      canViewRevenue: false,
      memberCount: 11,
      streamerCount: 6,
      liveStreamerCount: 0,
    },
  ]
}

export function createDemoAuthorizedOrgs(): ResponseMyAuthorizedOrgModel[] {
  const now = Date.now()
  return [
    {
      orgId: 101,
      orgName: '星轨虚拟社团',
      orgDescription: '社团运营与积分商城代管',
      ownerUserId: 10001,
      ownerName: '星野璃音',
      allowPointManage: true,
      addedAt: now - 30 * 86_400_000,
      respondedAt: now - 29 * 86_400_000,
    },
  ]
}

export function createDemoAnalyze(days = 30): OrgAnalyzeResponse {
  const now = Date.now()
  const chartData: OrgAnalyzeResponse['chartData'] = {}
  for (let i = days - 1; i >= 0; i -= 1) {
    const dayTs = now - i * 86_400_000
    const wave = Math.sin(i * 0.45) * 0.4 + 1
    chartData[String(Math.floor(dayTs / 1000))] = {
      income: Math.round(680 * wave + (i % 5) * 140),
      interactionCount: Math.round(260 * wave + (i % 4) * 35),
      danmakuCount: Math.round(1450 * wave + (i % 3) * 210),
      payingUsers: Math.round(14 * wave + (i % 3) * 2),
      interactionUsers: Math.round(180 * wave + (i % 5) * 20),
      liveMinutes: Math.round(165 * (0.7 + (i % 4) * 0.25)),
    }
  }
  return {
    summary: {
      last7Days: {
        totalIncome: 6840,
        totalInteractions: 2140,
        totalDanmakuCount: 11850,
        totalLiveMinutes: 1420,
        incomeTrend: 12.4,
        interactionTrend: 8.6,
        danmakuTrend: -2.1,
      },
      last30Days: {
        totalIncome: 28450,
        totalInteractions: 9120,
        totalDanmakuCount: 48620,
        totalLiveMinutes: 6180,
        incomeTrend: 18.2,
        interactionTrend: 14.5,
        danmakuTrend: 9.8,
      },
    },
    chartData,
  }
}

export function createDemoStreamers(): ResponseOrgStreamerModel[] {
  const now = Date.now()
  return [
    {
      streamer: { id: 10001, name: '星野璃音', isBiliAuthed: true, faceUrl: '' },
      status: OrgStreamerStatuses.Active,
      allowPointManage: true,
      note: '歌回 / 主力档期 20:00',
      addedAt: now - 45 * 86_400_000,
      respondedAt: now - 44 * 86_400_000,
      addedByUserId: 10001,
    },
    {
      streamer: { id: 10002, name: '白雾 Kirika', isBiliAuthed: true, faceUrl: '' },
      status: OrgStreamerStatuses.Active,
      allowPointManage: true,
      note: '棉花糖与游戏联动',
      addedAt: now - 25 * 86_400_000,
      respondedAt: now - 24 * 86_400_000,
      addedByUserId: 10001,
    },
    {
      streamer: { id: 10003, name: '夜航船长', isBiliAuthed: false, faceUrl: '' },
      status: OrgStreamerStatuses.Pending,
      allowPointManage: false,
      note: '待主播确认授权',
      addedAt: now - 2 * 86_400_000,
      respondedAt: null,
      addedByUserId: 10001,
    },
  ]
}

export function createDemoLives(): ResponseOrgLiveInfoModel[] {
  const now = Date.now()
  return [
    {
      streamer: { id: 10001, name: '星野璃音', isBiliAuthed: true, faceUrl: '' },
      live: {
        liveId: 'demo-live-1',
        title: '晚间歌回点播场 · 新歌单测试',
        parentArea: '虚拟主播',
        area: '虚拟Singer',
        coverUrl: '',
        startAt: now - 2 * 3600_000,
        stopAt: null,
        isFinish: false,
        danmakusCount: 2480,
        interactionCount: 412,
        likeCount: 1650,
        totalIncome: 1180,
        totalIncomeWithGuard: 1594,
        paymentCount: 3,
      },
    },
    {
      streamer: { id: 10002, name: '白雾 Kirika', isBiliAuthed: true, faceUrl: '' },
      live: {
        liveId: 'demo-live-2',
        title: '棉花糖杂谈与新周表公布',
        parentArea: '虚拟主播',
        area: '虚拟日常',
        coverUrl: '',
        startAt: now - 26 * 3600_000,
        stopAt: now - 23 * 3600_000,
        isFinish: true,
        danmakusCount: 1840,
        interactionCount: 306,
        likeCount: 1120,
        totalIncome: 740,
        totalIncomeWithGuard: 1016,
        paymentCount: 2,
      },
    },
    {
      streamer: { id: 10001, name: '星野璃音', isBiliAuthed: true, faceUrl: '' },
      live: {
        liveId: 'demo-live-3',
        title: '周五深夜不插电清唱会',
        parentArea: '虚拟主播',
        area: '虚拟Singer',
        coverUrl: '',
        startAt: now - 5 * 86_400_000,
        stopAt: now - 5 * 86_400_000 + 3 * 3600_000,
        isFinish: true,
        danmakusCount: 3120,
        interactionCount: 520,
        likeCount: 2430,
        totalIncome: 1620,
        totalIncomeWithGuard: 2172,
        paymentCount: 4,
      },
    },
  ]
}

export function createDemoStreamerDetail(
  streamerUserId: number,
  days: number,
): ResponseOrgStreamerDetailModel {
  const streamer =
    createDemoStreamers().find((s) => s.streamer.id === streamerUserId) ?? createDemoStreamers()[0]!
  const now = Date.now()
  const heatmap = Array.from({ length: Math.min(days, 60) }, (_, idx) => ({
    date: now - (Math.min(days, 60) - 1 - idx) * 86_400_000,
    value: idx % 3 === 0 ? 180 : idx % 2 === 0 ? 95 : 0,
  }))
  const lives = createDemoLives()
    .filter((item) => item.streamer.id === streamer.streamer.id)
    .map((item) => item.live)
  return {
    streamer: streamer.streamer,
    status: streamer.status,
    allowPointManage: streamer.allowPointManage,
    note: streamer.note,
    addedAt: streamer.addedAt,
    respondedAt: streamer.respondedAt,
    summary: {
      totalIncomeWithGuard: 3766,
      uniquePayingUsers: 28,
      liveDurationMinutes: 840,
      liveCount: lives.length || 6,
      interactionCount: 932,
      uniqueInteractionUsers: 310,
      danmakuCount: 5600,
      likeCount: 4080,
      totalIncome: 2800,
      payCount: 19,
    },
    heatmap,
    lives,
    page: 1,
    pageSize: 20,
    totalLives: lives.length,
  }
}

export function createDemoMembers(): ResponseOrgMemberModel[] {
  const now = Date.now()
  return [
    {
      user: { id: 10001, name: '星野璃音', isBiliAuthed: true },
      role: OrgMemberRoles.Owner,
      canViewRevenue: true,
      joinedAt: now - 90 * 86_400_000,
    },
    {
      user: { id: 10010, name: '场控助理 A', isBiliAuthed: true },
      role: OrgMemberRoles.Admin,
      canViewRevenue: true,
      joinedAt: now - 45 * 86_400_000,
    },
    {
      user: { id: 10011, name: '数据分析师', isBiliAuthed: false },
      role: OrgMemberRoles.Member,
      canViewRevenue: false,
      joinedAt: now - 15 * 86_400_000,
    },
  ]
}

export function createDemoMemberInvites(): OrgInviteMemberListItem[] {
  const now = Date.now()
  return [
    {
      token: 'DEMO-MEM-INV-01',
      joinUrl: `${typeof window !== 'undefined' ? window.location.origin : 'https://vtsuru.live'}/join?type=member&token=DEMO-MEM-INV-01`,
      expiresAt: now + 7 * 86_400_000,
      status: OrgInviteStatuses.Active,
      role: OrgMemberRoles.Member,
      createdByUserId: 10001,
      createdByName: '星野璃音',
      targetUserId: null,
      targetUserName: null,
      usedCount: 1,
      maxUses: 5,
      lastUsedAt: now - 86_400_000,
      isRevoked: false,
    },
  ]
}

export function createDemoStreamerInvites(): OrgInviteStreamerListItem[] {
  const now = Date.now()
  return [
    {
      token: 'DEMO-STR-INV-01',
      joinUrl: `${typeof window !== 'undefined' ? window.location.origin : 'https://vtsuru.live'}/join?type=streamer&token=DEMO-STR-INV-01`,
      expiresAt: now + 7 * 86_400_000,
      status: OrgInviteStatuses.Active,
      createdByUserId: 10001,
      createdByName: '星野璃音',
      targetStreamerUserId: null,
      targetStreamerUserName: null,
      usedCount: 0,
      maxUses: 3,
      allowPointManage: true,
      lastUsedAt: null,
      isRevoked: false,
    },
  ]
}

export function createDemoOrgPointGoods(): OrgPointGoodsItem[] {
  return [
    {
      id: 201,
      name: '点歌插队券',
      description: '下次歌回直接置顶播放一首指定曲目',
      price: 500,
      stock: 18,
      streamerId: 10001,
      streamerName: '星野璃音',
      status: GoodsStatus.Normal,
    },
    {
      id: 202,
      name: '亲笔签名拍立得',
      description: '实体周边，需填写收件地址',
      price: 2200,
      stock: 5,
      streamerId: 10001,
      streamerName: '星野璃音',
      status: GoodsStatus.Normal,
    },
    {
      id: 203,
      name: '专属晚安语音定制',
      description: '1v1 服务类礼物，下单后填写称呼与台词',
      price: 1500,
      stock: 3,
      streamerId: 10002,
      streamerName: '白雾 Kirika',
      status: GoodsStatus.Normal,
    },
  ]
}

export function createDemoOrgOrders(): ResponsePointOrder2OwnerModel[] {
  return createDemoOrders().map((order, idx) => ({
    ...order,
    vTsuruId: idx % 2 === 0 ? 10001 : 10002,
  }))
}

export function createDemoOrgSettingPoint(): SettingPoint {
  return createDefaultSettingPoint()
}

export function createDemoOrgAudits(): ResponseOrgAuditLogItem[] {
  const now = Date.now()
  return [
    {
      id: 1,
      action: 'points.orders.update-status',
      detail: '批量更新订单 #498 为已发货',
      createdAt: now - 2 * 3600_000,
      userId: 10001,
      userName: '星野璃音',
    },
    {
      id: 2,
      action: 'org.streamer-joined',
      detail: '白雾 Kirika 已确认接入并开启积分代管',
      createdAt: now - 24 * 3600_000,
      userId: 10002,
      userName: '白雾 Kirika',
    },
    {
      id: 3,
      action: 'org.create',
      detail: '创建组织「星轨虚拟社团」',
      createdAt: now - 45 * 86_400_000,
      userId: 10001,
      userName: '星野璃音',
    },
  ]
}

export function createDemoInvitePreview(type: 'member' | 'streamer'): OrgInvitePreviewModel {
  return {
    type,
    orgId: 101,
    orgName: '星轨虚拟社团',
    orgDescription: '统一管理社团主播日程、直播数据与积分商城代管。',
    expiresAt: Date.now() + 7 * 86_400_000,
    role: OrgMemberRoles.Member,
    createdByUserId: 10001,
    createdByUserName: '星野璃音',
    allowPointManage: type === 'streamer' ? true : null,
  }
}
