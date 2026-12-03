import type { AssistantProposalDto } from '@vtsuru/api/generated'

const listeners = new Set<(proposal: AssistantProposalDto) => void>()

export function subscribeToAssistantChanges(listener: (proposal: AssistantProposalDto) => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function notifyAssistantChange(proposal: AssistantProposalDto) {
  listeners.forEach((listener) => listener(proposal))
}
