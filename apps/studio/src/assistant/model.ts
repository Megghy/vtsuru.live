import type { AssistantHistoryMessageDto, AssistantProcessStepDto } from '@vtsuru/api/generated'

import type { AssistantStreamEvent, StreamDone } from './api'

type Reply = Pick<AssistantHistoryMessageDto, 'text' | 'process' | 'proposals'>

export function accumulateReply<T extends Reply>(
  reply: T,
  event: Exclude<AssistantStreamEvent, StreamDone | { type: 'error' }>,
): T {
  switch (event.type) {
    case 'text':
      return { ...reply, text: reply.text + event.delta }
    case 'proposal':
      return {
        ...reply,
        proposals: [
          ...(reply.proposals ?? []).filter((p) => p.id !== event.proposal.id),
          event.proposal,
        ],
      }
    case 'reasoning': {
      const steps = reply.process ?? []
      const last = steps.at(-1)
      const step = { kind: 'reasoning', text: event.delta }
      const process =
        last?.kind === 'reasoning'
          ? [...steps.slice(0, -1), { ...step, text: (last.text ?? '') + step.text }]
          : [...steps, step]
      return { ...reply, process }
    }
    case 'tool': {
      const steps = reply.process ?? []
      const step: AssistantProcessStepDto = { kind: 'tool', tool: event.tool }
      const process = steps.some((item) => item.tool?.id === event.tool.id)
        ? steps.map((item) => (item.tool?.id === event.tool.id ? step : item))
        : [...steps, step]
      return { ...reply, process }
    }
  }
}

export function proposalPermissions(status: string, canRollback: boolean) {
  const pending = status === 'requires_confirmation' || status === 'failed'
  return {
    review: pending || status === 'scheduled',
    edit: pending,
    cancelSchedule: status === 'scheduled',
    rollback: status === 'completed' && canRollback,
  }
}
