import { getDefaultApiClient, getDefaultAuthSession, unwrapOk } from '@vtsuru/api'
import type {
  AssistantMessageRequest,
  AssistantProposalDto,
  AssistantTokenUsageDto,
  AssistantToolEventDto,
  ProposalEditItem,
  ResponseResultOfAssistantProposalDto,
} from '@vtsuru/api/generated'
import {
  getPostApiAssistantActionsIdApproveUrl,
  getPostApiAssistantActionsIdCancelScheduleUrl,
  getPostApiAssistantActionsIdRejectUrl,
  getPostApiAssistantActionsIdRollbackUrl,
  getPostApiAssistantActionsIdScheduleUrl,
  getPostApiAssistantActionsIdUpdateUrl,
  getPostApiAssistantMessageUrl,
} from '@vtsuru/api/generated/assistant'

export type ProposalAction =
  | { kind: 'approve' | 'reject' | 'rollback' | 'cancel-schedule' }
  | { kind: 'schedule'; scheduledTime: number }
  | { kind: 'update'; items: ProposalEditItem[] }

const proposalUrls = {
  approve: getPostApiAssistantActionsIdApproveUrl,
  reject: getPostApiAssistantActionsIdRejectUrl,
  rollback: getPostApiAssistantActionsIdRollbackUrl,
  'cancel-schedule': getPostApiAssistantActionsIdCancelScheduleUrl,
  schedule: getPostApiAssistantActionsIdScheduleUrl,
  update: getPostApiAssistantActionsIdUpdateUrl,
}

export async function changeProposal(id: string, action: ProposalAction, signal: AbortSignal) {
  const body =
    action.kind === 'schedule'
      ? { scheduledTime: action.scheduledTime }
      : action.kind === 'update'
        ? { items: action.items }
        : undefined
  // Keep the server's decimal ID intact rather than rounding a 64-bit value through Number.
  if (!/^\d+$/.test(id)) throw new Error('无效的提案编号')
  const url = proposalUrls[action.kind](0).replace('/0/', `/${id}/`)
  return unwrapOk(
    await getDefaultApiClient().request<ResponseResultOfAssistantProposalDto>(url, {
      method: 'POST',
      body,
      signal,
      retryOnFailover: false,
    }),
  )
}

export type StreamDone = {
  type: 'done'
  conversationId: number
  messageId: number
  userMessageId: number
  title?: string | null
  usage?: AssistantTokenUsageDto
}

export type AssistantStreamEvent =
  | StreamDone
  | { type: 'reasoning' | 'text'; delta: string }
  | { type: 'tool'; tool: AssistantToolEventDto }
  | { type: 'proposal'; proposal: AssistantProposalDto }
  | { type: 'error'; message: string }

export async function* readAssistantEvents(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      buffer += done ? `${decoder.decode()}\n\n` : decoder.decode(value, { stream: true })
      const frames = buffer.split(/\r?\n\r?\n/)
      buffer = frames.pop()!
      for (const frame of frames) {
        const data = frame
          .split(/\r?\n/)
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n')
        if (data) yield JSON.parse(data) as AssistantStreamEvent
      }
      if (done) return
    }
  } finally {
    void reader.cancel().catch(() => undefined)
  }
}

export async function* streamAssistantMessage(
  request: AssistantMessageRequest,
  signal: AbortSignal,
) {
  const auth = getDefaultAuthSession()
  const token = auth.token
  if (!token) throw new Error('请先登录再使用 AI 助手')
  // The generated message operation returns void. Consume the POST response body as SSE.
  const url = new URL(getPostApiAssistantMessageUrl(), getDefaultApiClient().baseUrl)
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(request),
    signal,
  })
  if (response.status === 401 && auth.token === token) auth.clear('unauthorized')
  if (!response.ok) throw new Error(`AI 服务请求失败（${response.status}）`)
  if (!response.body || !response.headers.get('Content-Type')?.startsWith('text/event-stream')) {
    throw new Error('AI 服务未返回对话流')
  }
  for await (const event of readAssistantEvents(response.body)) {
    if (event.type === 'error') throw new Error(event.message || 'AI 服务异常')
    yield event
    if (event.type === 'done') return
  }
  throw new Error('回复中断，请重试')
}
