import { getDefaultApiClient, unwrapOk, type APIRoot } from '@vtsuru/api'
import {
  SupportTicketAuthorType,
  SupportTicketStatus,
  SupportTicketType,
  type APIFileModel,
  type CreateSupportTicketModel,
  type SupportTicketImageModel,
  type SupportTicketMessageModel,
  type SupportTicketModel,
} from '@vtsuru/api/generated'

export const SUPPORT_TICKET_STATUS_META: Record<
  SupportTicketStatus,
  { label: string; variant: 'default' | 'secondary' | 'outline' | 'success' | 'warning' }
> = {
  [SupportTicketStatus.Open]: { label: '待处理', variant: 'outline' },
  [SupportTicketStatus.InProgress]: { label: '处理中', variant: 'secondary' },
  [SupportTicketStatus.WaitingForUser]: { label: '等待回复', variant: 'warning' },
  [SupportTicketStatus.Resolved]: { label: '已解决', variant: 'success' },
}

export const SUPPORT_TICKET_TYPE_OPTIONS = [
  { label: '产品问题', value: SupportTicketType.Bug },
  { label: '功能建议', value: SupportTicketType.Feature },
  { label: '账号问题', value: SupportTicketType.Account },
  { label: '其他', value: SupportTicketType.Other },
] as const

export const SUPPORT_TICKET_STATUS_OPTIONS = [
  { label: '待处理', value: SupportTicketStatus.Open },
  { label: '处理中', value: SupportTicketStatus.InProgress },
  { label: '等待回复', value: SupportTicketStatus.WaitingForUser },
  { label: '已解决', value: SupportTicketStatus.Resolved },
] as const

export const SUPPORT_TICKET_MAX_IMAGES = 5

export function supportTicketTypeLabel(type: SupportTicketType): string {
  const found = SUPPORT_TICKET_TYPE_OPTIONS.find((opt) => opt.value === type)
  return found?.label ?? '其他'
}

export function filterSupportTickets(
  tickets: readonly SupportTicketModel[],
  query: { keyword?: string; status?: SupportTicketStatus | null; type?: SupportTicketType | null },
): SupportTicketModel[] {
  const keyword = query.keyword?.trim().toLowerCase() ?? ''
  return tickets.filter((ticket) => {
    if (query.status != null && ticket.status !== query.status) return false
    if (query.type != null && ticket.type !== query.type) return false
    if (!keyword) return true
    return ticket.title.toLowerCase().includes(keyword) || String(ticket.id).includes(keyword)
  })
}

export function imagesForMessage(
  ticket: SupportTicketModel | undefined,
  message: SupportTicketMessageModel,
  index: number,
): SupportTicketImageModel[] {
  if (!ticket) return []
  if (message.images?.length) return message.images
  const messages = ticket.messages ?? []
  const attachedIds = new Set(
    messages.flatMap((item) => item.images ?? []).map((image) => image.id),
  )
  const legacy = (ticket.images ?? []).filter((image) => !attachedIds.has(image.id))
  if (!legacy.length) return []
  const firstUserIndex = messages.findIndex(
    (item) => item.authorType === SupportTicketAuthorType.User,
  )
  return index === (firstUserIndex === -1 ? 0 : firstUserIndex) ? legacy : []
}

export async function uploadTicketImages(files: File[]): Promise<APIFileModel[]> {
  if (files.length === 0) return []
  const formData = new FormData()
  for (const file of files) {
    formData.append('files', file)
  }
  formData.append('store', 'tickets')
  const res = await getDefaultApiClient().request<APIRoot<APIFileModel[]>>('/api/files/upload', {
    method: 'POST',
    body: formData,
  })
  return unwrapOk(res, '图片上传失败')
}

export async function getMySupportTickets(): Promise<SupportTicketModel[]> {
  const res = await getDefaultApiClient().request<APIRoot<SupportTicketModel[]>>(
    '/api/support-tickets/mine',
    { method: 'GET' },
  )
  return unwrapOk(res, '无法获取我的工单')
}

export async function getPublicSupportTickets(): Promise<SupportTicketModel[]> {
  const res = await getDefaultApiClient().request<APIRoot<SupportTicketModel[]>>(
    '/api/support-tickets/public',
    { method: 'GET' },
  )
  return unwrapOk(res, '无法获取公开工单')
}

export async function getSupportTicketDetail(id: number): Promise<SupportTicketModel> {
  const res = await getDefaultApiClient().request<APIRoot<SupportTicketModel>>(
    `/api/support-tickets/${id}`,
    { method: 'GET' },
  )
  return unwrapOk(res, '无法获取工单详情')
}

export async function createSupportTicket(
  request: CreateSupportTicketModel,
): Promise<SupportTicketModel> {
  const res = await getDefaultApiClient().request<APIRoot<SupportTicketModel>>(
    '/api/support-tickets',
    {
      method: 'POST',
      body: request,
    },
  )
  return unwrapOk(res, '创建工单失败')
}

export async function addSupportTicketMessage(
  id: number,
  content: string,
  imageFileIds: number[] = [],
): Promise<SupportTicketMessageModel> {
  const res = await getDefaultApiClient().request<APIRoot<SupportTicketMessageModel>>(
    `/api/support-tickets/${id}/messages`,
    {
      method: 'POST',
      body: { content, imageFileIds },
    },
  )
  return unwrapOk(res, '发送回复失败')
}

export async function updateSupportTicketPreferences(
  id: number,
  preferences: { isPublic: boolean; emailOnStaffReply: boolean },
): Promise<void> {
  const res = await getDefaultApiClient().request<APIRoot<unknown>>(
    `/api/support-tickets/${id}/preferences`,
    {
      method: 'PATCH',
      body: preferences,
    },
  )
  unwrapOk(res, '保存工单设置失败')
}

export async function resolveSupportTicket(id: number): Promise<void> {
  const res = await getDefaultApiClient().request<APIRoot<unknown>>(
    `/api/support-tickets/${id}/resolve`,
    { method: 'POST' },
  )
  unwrapOk(res, '更新工单状态失败')
}

export function createDemoTickets(): SupportTicketModel[] {
  const now = Date.now()
  return [
    {
      id: 1024,
      title: 'OBS 场景编辑器切场景时透明图层闪烁一次',
      type: SupportTicketType.Bug,
      status: SupportTicketStatus.WaitingForUser,
      source: 0,
      isPublic: true,
      emailOnStaffReply: true,
      createTime: now - 86_400_000 * 2,
      updateTime: now - 3_600_000 * 4,
      lastMessageTime: now - 3_600_000 * 4,
      userLastReadMessageId: 1,
      lastMessageId: 2,
      images: [],
      messages: [
        {
          id: 1,
          authorType: SupportTicketAuthorType.User,
          content: '在 OBS 30.2 切到游戏子场景时，全局图层有大约 1 帧的透明闪烁。',
          createTime: now - 86_400_000 * 2,
          images: [],
        },
        {
          id: 2,
          authorType: SupportTicketAuthorType.Staff,
          content:
            '请确认 OBS 浏览器源是否勾选了「不可见时关闭源」，取消勾选后通常即可消除切场重载闪烁。',
          createTime: now - 3_600_000 * 4,
          images: [],
        },
      ],
    },
    {
      id: 1019,
      title: '建议点歌机支持限制单首最大时长',
      type: SupportTicketType.Feature,
      status: SupportTicketStatus.Resolved,
      source: 0,
      isPublic: true,
      emailOnStaffReply: false,
      createTime: now - 86_400_000 * 7,
      updateTime: now - 86_400_000 * 5,
      lastMessageTime: now - 86_400_000 * 5,
      userLastReadMessageId: 4,
      lastMessageId: 4,
      images: [],
      messages: [
        {
          id: 3,
          authorType: SupportTicketAuthorType.User,
          content: '希望在点歌机配置中增加单曲最大时长限制，避免长串烧占队列。',
          createTime: now - 86_400_000 * 7,
          images: [],
        },
        {
          id: 4,
          authorType: SupportTicketAuthorType.Staff,
          content: '已在工作台「点歌机设置」中上线「单曲最大时长」配置项，感谢反馈。',
          createTime: now - 86_400_000 * 5,
          images: [],
        },
      ],
    },
  ]
}
