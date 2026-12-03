import { useQueryClient } from '@tanstack/react-query'
import { getDefaultAuthSession } from '@vtsuru/api'
import type { AssistantHistoryMessageDto, AssistantProposalDto } from '@vtsuru/api/generated'
import { toast } from '@vtsuru/ui'
import { useEffect, useRef, useState } from 'react'

import { changeProposal, type ProposalAction } from './api'
import { notifyAssistantChange } from './proposal-events'
import { assistantKey, historyKey } from './useAssistantChat'

export function useProposalAction(scope: number, conversationId: number | null) {
  const queryClient = useQueryClient()
  const active = useRef<AbortController>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => () => active.current?.abort(), [])

  async function run(proposal: AssistantProposalDto, action: ProposalAction) {
    if (active.current || conversationId === null) return false
    const abort = new AbortController()
    active.current = abort
    const token = getDefaultAuthSession().token
    setBusy(true)
    const key = historyKey(scope, conversationId)
    try {
      const updated = await changeProposal(proposal.id, action, abort.signal)
      await queryClient.cancelQueries({ queryKey: key, exact: true })
      if (getDefaultAuthSession().token !== token || abort.signal.aborted) return false
      queryClient.setQueryData<AssistantHistoryMessageDto[]>(key, (list) =>
        list?.map((message) => ({
          ...message,
          proposals: message.proposals?.map((item) => (item.id === updated.id ? updated : item)),
        })),
      )
      if (updated.status === 'completed' || updated.status === 'rolled_back') {
        notifyAssistantChange(updated)
        if (updated.kind === 'schedule.change')
          void queryClient.invalidateQueries({ queryKey: ['schedule', 'list'] })
        if (updated.kind.startsWith('setting.'))
          void queryClient.invalidateQueries({ queryKey: ['account', 'self'] })
        if (updated.kind.startsWith('assistant.persona.'))
          void queryClient.invalidateQueries({ queryKey: [...assistantKey(scope), 'persona'] })
        if (updated.kind === 'qa.reply' || updated.kind === 'qa.manage')
          void queryClient.invalidateQueries({ queryKey: ['qa', 'receive'] })
        void queryClient.invalidateQueries({ queryKey: [...assistantKey(scope), 'digest'] })
      }
      return true
    } catch (error) {
      if (!abort.signal.aborted) {
        toast.error(error instanceof Error ? error.message : '更新提案失败')
        void queryClient.invalidateQueries({ queryKey: key })
      }
      return false
    } finally {
      active.current = null
      setBusy(false)
    }
  }

  return { run, busy }
}
