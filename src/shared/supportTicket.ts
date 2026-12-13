import { formatDistanceToNow } from 'date-fns'
import { zhCN } from 'date-fns/locale'

import type { SupportTicketSummary } from '@/api/client-types'
import type { SupportTicketMessageModel, SupportTicketModel } from '@/api/generated/model'
import { SupportTicketAuthorType, SupportTicketStatus, SupportTicketType } from '@/api/generated/model'
import type { BadgeVariants } from '@/shared/ui/badge'

export const supportTicketStatusMeta: Record<
  SupportTicketStatus,
  { label: string; type: 'default' | 'info' | 'warning' | 'success'; badgeVariant: NonNullable<BadgeVariants['variant']> }
> = {
  [SupportTicketStatus.Open]: { label: '待处理', type: 'default', badgeVariant: 'brand' },
  [SupportTicketStatus.InProgress]: { label: '处理中', type: 'info', badgeVariant: 'secondary' },
  [SupportTicketStatus.WaitingForUser]: { label: '等待回复', type: 'warning', badgeVariant: 'warning' },
  [SupportTicketStatus.Resolved]: { label: '已解决', type: 'success', badgeVariant: 'success' },
}

export const supportTicketTypeOptions = [
  { label: '产品问题', value: SupportTicketType.Bug },
  { label: '功能建议', value: SupportTicketType.Feature },
  { label: '账号问题', value: SupportTicketType.Account },
  { label: '其他', value: SupportTicketType.Other },
]

export const supportTicketStatusOptions = (
  Object.values(SupportTicketStatus).filter((value) => typeof value === 'number') as SupportTicketStatus[]
).map((value) => ({ label: supportTicketStatusMeta[value].label, value }))

const typeLabels = Object.fromEntries(supportTicketTypeOptions.map((option) => [option.value, option.label])) as Record<
  SupportTicketType,
  string
>

export function supportTicketTypeLabel(type: SupportTicketType) {
  return typeLabels[type]
}

export function hasUnreadSupportTicket(ticket: SupportTicketSummary) {
  return (
    ticket.status !== SupportTicketStatus.Resolved && (ticket.lastMessageId ?? 0) > (ticket.userLastReadMessageId ?? 0)
  )
}

export function filterSupportTickets<T extends SupportTicketSummary>(
  tickets: T[],
  query: { keyword?: string; status?: SupportTicketStatus | null; type?: SupportTicketType | null },
) {
  const keyword = query.keyword?.trim().toLowerCase() ?? ''
  return tickets.filter((ticket) => {
    if (query.status != null && ticket.status !== query.status) return false
    if (query.type != null && ticket.type !== query.type) return false
    if (!keyword) return true
    return (
      ticket.title.toLowerCase().includes(keyword) ||
      String(ticket.id).includes(keyword) ||
      (ticket.preview?.toLowerCase().includes(keyword) ?? false)
    )
  })
}

export const SUPPORT_TICKET_MAX_IMAGES = 5

export function remainingReplyImageSlots(draftCount: number) {
  return Math.max(0, SUPPORT_TICKET_MAX_IMAGES - draftCount)
}

export function extractPastedImageFiles(
  event: ClipboardEvent,
  currentCount: number,
  maxFiles = SUPPORT_TICKET_MAX_IMAGES,
): { files: File[]; truncated: boolean } {
  const items = event.clipboardData?.items
  if (!items?.length) return { files: [], truncated: false }

  const imageFiles: File[] = []
  for (const item of Array.from(items)) {
    if (item.kind !== 'file' || !item.type.startsWith('image/')) continue
    const file = item.getAsFile()
    if (file) imageFiles.push(file)
  }
  if (!imageFiles.length) return { files: [], truncated: false }

  const slots = Math.max(0, maxFiles - currentCount)
  return {
    files: imageFiles.slice(0, slots),
    truncated: imageFiles.length > slots,
  }
}

export function imagesForMessage(
  ticket: SupportTicketModel | undefined,
  message: SupportTicketMessageModel,
  index: number,
) {
  if (!ticket || message.images?.length) return message.images ?? []
  const messages = ticket.messages ?? []
  const attachedIds = new Set(messages.flatMap((item) => item.images ?? []).map((image) => image.id))
  const legacy = ticket.images.filter((image) => !attachedIds.has(image.id))
  if (!legacy.length) return []
  const firstUserIndex = messages.findIndex((item) => item.authorType === SupportTicketAuthorType.User)
  return index === (firstUserIndex === -1 ? 0 : firstUserIndex) ? legacy : []
}

const MIN_VALID_TICKET_TIME_MS = Date.UTC(2000, 0, 1)

export function formatTicketRelativeTime(time: number | null | undefined): string {
  if (!time || !Number.isFinite(time) || time < MIN_VALID_TICKET_TIME_MS) return ''
  try {
    return formatDistanceToNow(new Date(time), { addSuffix: true, locale: zhCN })
  } catch {
    return ''
  }
}

export function isOwnTicketMessage(editable: boolean, authorType: SupportTicketAuthorType) {
  return editable && authorType === SupportTicketAuthorType.User
}
