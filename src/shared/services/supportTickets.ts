import type { SupportTicketDetail, SupportTicketSummary } from '@/api/client-types'
import type { CreateSupportTicketModel } from '@/api/generated/model'
import {
  getApiSupportTicketsId,
  getApiSupportTicketsMine,
  getApiSupportTicketsPublic,
  patchApiSupportTicketsIdPreferences,
  postApiSupportTickets,
  postApiSupportTicketsIdMessages,
  postApiSupportTicketsIdResolve,
} from '@/api/generated/support-ticket/support-ticket'
import { unwrapOk } from '@/api/query'

export async function getMySupportTickets(): Promise<SupportTicketSummary[]> {
  return unwrapOk(await getApiSupportTicketsMine(), '无法获取我的工单') as SupportTicketSummary[]
}

export async function getPublicSupportTickets(): Promise<SupportTicketSummary[]> {
  return unwrapOk(await getApiSupportTicketsPublic(), '无法获取公开工单') as SupportTicketSummary[]
}

export async function getSupportTicket(id: number): Promise<SupportTicketDetail> {
  return unwrapOk(await getApiSupportTicketsId(id), '无法获取工单详情') as SupportTicketDetail
}

export async function createSupportTicket(request: CreateSupportTicketModel): Promise<SupportTicketDetail> {
  return unwrapOk(await postApiSupportTickets(request), '创建工单失败') as SupportTicketDetail
}

export async function addSupportTicketMessage(id: number, content: string, imageFileIds: number[] = []) {
  return unwrapOk(await postApiSupportTicketsIdMessages(id, { content, imageFileIds }), '回复失败')
}

export async function updateSupportTicketPreferences(
  id: number,
  preferences: { isPublic: boolean; emailOnStaffReply: boolean },
) {
  unwrapOk(await patchApiSupportTicketsIdPreferences(id, preferences), '保存偏好失败')
}

export async function resolveSupportTicket(id: number) {
  unwrapOk(await postApiSupportTicketsIdResolve(id), '更新工单状态失败')
}
