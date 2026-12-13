import { describe, expect, it } from 'vitest'

import type { SupportTicketSummary } from '@/api/client-types'
import type { SupportTicketMessageModel } from '@/api/generated/model'
import {
  SupportTicketAuthorType,
  SupportTicketSource,
  SupportTicketStatus,
  SupportTicketType,
} from '@/api/generated/model'
import {
  extractPastedImageFiles,
  filterSupportTickets,
  formatTicketRelativeTime,
  hasUnreadSupportTicket,
  imagesForMessage,
  isOwnTicketMessage,
  remainingReplyImageSlots,
  SUPPORT_TICKET_MAX_IMAGES,
} from '@/shared/supportTicket'

function ticket(partial: Partial<SupportTicketSummary> = {}): SupportTicketSummary {
  return {
    id: 7,
    title: '弹幕延迟',
    type: SupportTicketType.Bug,
    status: SupportTicketStatus.Open,
    source: SupportTicketSource.User,
    isPublic: false,
    emailOnStaffReply: false,
    createTime: 1,
    updateTime: 1,
    lastMessageTime: 1,
    images: [],
    preview: '',
    messageCount: 0,
    isOwner: true,
    ...partial,
  }
}

function message(partial: Partial<SupportTicketMessageModel> = {}): SupportTicketMessageModel {
  return {
    id: 1,
    authorType: SupportTicketAuthorType.User,
    content: '第一条',
    createTime: 1,
    images: [],
    ...partial,
  }
}

describe('support ticket presentation', () => {
  it('filters by status, type, title, id and preview', () => {
    const tickets = [
      ticket({ preview: 'OBS 挂件在切换场景后卡顿' }),
      ticket({
        id: 8,
        title: '积分没到账',
        preview: '昨天晚上上舰没有增加积分',
        type: SupportTicketType.Account,
        status: SupportTicketStatus.Resolved,
      }),
    ]

    expect(filterSupportTickets(tickets, { status: SupportTicketStatus.Resolved }).map((item) => item.id)).toEqual([8])
    expect(filterSupportTickets(tickets, { type: SupportTicketType.Bug }).map((item) => item.id)).toEqual([7])
    expect(filterSupportTickets(tickets, { keyword: '积分' }).map((item) => item.id)).toEqual([8])
    expect(filterSupportTickets(tickets, { keyword: '7' }).map((item) => item.id)).toEqual([7])
    expect(filterSupportTickets(tickets, { keyword: 'obs 挂件' }).map((item) => item.id)).toEqual([7])
  })

  it('tracks unread state only for unresolved tickets with newer messages', () => {
    expect(hasUnreadSupportTicket(ticket({ lastMessageId: 5, userLastReadMessageId: 4 }))).toBe(true)
    expect(hasUnreadSupportTicket(ticket({ lastMessageId: 5, userLastReadMessageId: 5 }))).toBe(false)
    expect(
      hasUnreadSupportTicket(
        ticket({ status: SupportTicketStatus.Resolved, lastMessageId: 6, userLastReadMessageId: 4 }),
      ),
    ).toBe(false)
  })

  it('extracts pasted image files within remaining slot limit', () => {
    const img1 = new File(['a'], 'a.png', { type: 'image/png' })
    const img2 = new File(['b'], 'b.png', { type: 'image/png' })
    const fakeEvent = {
      clipboardData: {
        items: [
          { kind: 'string', type: 'text/plain', getAsFile: () => null },
          { kind: 'file', type: 'image/png', getAsFile: () => img1 },
          { kind: 'file', type: 'image/png', getAsFile: () => img2 },
        ],
      },
    } as unknown as ClipboardEvent

    expect(extractPastedImageFiles(fakeEvent, 0)).toEqual({ files: [img1, img2], truncated: false })
    expect(extractPastedImageFiles(fakeEvent, 4)).toEqual({ files: [img1], truncated: true })
    expect(extractPastedImageFiles(fakeEvent, 5)).toEqual({ files: [], truncated: true })
  })

  it('keeps legacy ticket images on the first user message until messages carry their own', () => {
    const image = { id: 3, path: '/a.png', name: 'a.png', size: 10 }
    const current = ticket({
      images: [image],
      messages: [message(), message({ id: 2, authorType: SupportTicketAuthorType.Staff, content: '收到' })],
    })

    expect(imagesForMessage(current, current.messages![0], 0)).toEqual([image])
    expect(imagesForMessage(current, current.messages![1], 1)).toEqual([])

    const attached = message({ images: [image] })
    expect(imagesForMessage(ticket({ images: [image], messages: [attached] }), attached, 0)).toEqual([image])

    const added = { id: 4, path: '/b.png', name: 'b.png', size: 11 }
    const reply = message({ id: 2, images: [added] })
    const mixed = ticket({ images: [image, added], messages: [message(), reply] })
    expect(imagesForMessage(mixed, mixed.messages![0], 0)).toEqual([image])
    expect(imagesForMessage(mixed, reply, 1)).toEqual([added])
  })

  it('caps reply images per message instead of the whole ticket', () => {
    expect(SUPPORT_TICKET_MAX_IMAGES).toBe(5)
    expect(remainingReplyImageSlots(0)).toBe(5)
    expect(remainingReplyImageSlots(3)).toBe(2)
    expect(remainingReplyImageSlots(5)).toBe(0)
    expect(remainingReplyImageSlots(8)).toBe(0)
  })

  it('omits invalid or zero legacy timestamps', () => {
    expect(formatTicketRelativeTime(0)).toBe('')
    expect(formatTicketRelativeTime(undefined)).toBe('')
    expect(formatTicketRelativeTime(Date.now() - 60_000)).not.toBe('')
  })

  it('treats only the owner view of a user message as their own', () => {
    expect(isOwnTicketMessage(true, SupportTicketAuthorType.User)).toBe(true)
    expect(isOwnTicketMessage(true, SupportTicketAuthorType.Staff)).toBe(false)
    expect(isOwnTicketMessage(false, SupportTicketAuthorType.User)).toBe(false)
  })
})
