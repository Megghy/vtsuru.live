import type { AssistantProposal } from '../api/assistant'

export type AssistantProposalDomain =
  | 'schedule'
  | 'qa'
  | 'song'
  | 'point'
  | 'video_collect'
  | 'fan'
  | 'setting'
  | 'guard'
  | 'user_page'
  | 'obs_store'
  | 'auto_action'
  | 'persona'
  | 'other'

export interface AssistantProposalExecutedEvent {
  kind: string
  domain: AssistantProposalDomain
  action: 'approved' | 'rolled_back'
  proposal: AssistantProposal
}

type Listener = (event: AssistantProposalExecutedEvent) => void

const listeners = new Set<Listener>()

export function resolveProposalDomain(kind: string): AssistantProposalDomain {
  if (kind.startsWith('schedule.')) return 'schedule'
  if (kind.startsWith('qa.')) return 'qa'
  if (kind.startsWith('song.')) return 'song'
  if (kind.startsWith('point.')) return 'point'
  if (kind.startsWith('videocollect.')) return 'video_collect'
  if (kind.startsWith('fan.')) return 'fan'
  if (kind.startsWith('setting.')) return 'setting'
  if (kind.startsWith('guard.')) return 'guard'
  if (kind.startsWith('userpage.')) return 'user_page'
  if (kind.startsWith('obs.')) return 'obs_store'
  if (kind.startsWith('client.auto_action.')) return 'auto_action'
  if (kind.startsWith('assistant.persona.')) return 'persona'
  return 'other'
}

export function emitAssistantProposalExecuted(
  proposal: AssistantProposal,
  action: 'approved' | 'rolled_back' = 'approved',
) {
  const payload: AssistantProposalExecutedEvent = {
    kind: proposal.kind,
    domain: resolveProposalDomain(proposal.kind),
    action,
    proposal,
  }
  for (const fn of listeners) {
    try {
      fn(payload)
    } catch (err) {
      console.warn('[assistant] proposal event listener error', err)
    }
  }
}

/**
 * 订阅 AI 助手提案执行/回滚事件, 供各管理页面按领域自动刷新列表数据。
 * 返回取消订阅函数 (建议在 onUnmounted 中调用)。
 */
export function onAssistantProposalExecuted(
  domains: AssistantProposalDomain | AssistantProposalDomain[],
  handler: (event: AssistantProposalExecutedEvent) => void,
): () => void {
  const set = new Set(Array.isArray(domains) ? domains : [domains])
  const wrapped: Listener = (ev) => {
    if (set.has(ev.domain)) {
      handler(ev)
    }
  }
  listeners.add(wrapped)
  return () => {
    listeners.delete(wrapped)
  }
}
