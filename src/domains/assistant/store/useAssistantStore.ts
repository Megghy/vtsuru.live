import { defineStore } from 'pinia'
import { computed, reactive, ref } from 'vue'

import { GetSelfAccount } from '@/api/account'
import { QueryRequestError } from '@/api/query'
import { toast } from '@/shared/utils'

import type {
  AssistantContext,
  AssistantConversation,
  AssistantHistoryMessage,
  AssistantPersona,
  AssistantPreviewItem,
  AssistantProposal,
  AssistantQuota,
  AssistantTextAttachment,
  AssistantTokenUsage,
  AssistantToolEvent,
  ProposalEditItem,
} from '../api/assistant'
import {
  approveAction,
  cancelScheduleAction,
  deleteConversation,
  getConversationMessages,
  getPersona,
  getQuota,
  listConversations,
  rejectAction,
  renameConversation,
  rollbackAction,
  savePersona,
  scheduleAction,
  streamMessage,
  updateAction,
} from '../api/assistant'
import { emitAssistantProposalExecuted, resolveProposalDomain } from '../events/assistantEvents'
import type { MessageRole, MessageStatus } from '../schemas/assistant'

let seq = 0
const nextId = () => `m_${Date.now()}_${++seq}`
const serverMessageId = (id: string) => {
  if (!id.startsWith('s_')) return null
  const parsed = Number(id.slice(2))
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
}

const SIDEBAR_COLLAPSED_KEY = 'vtsuru.assistant.sidebarCollapsed'

export interface AssistantOpenOptions {
  /** 预填到输入框的提示词 */
  prompt?: string
  /** 是否在打开后自动发送预填提示词 */
  autoSend?: boolean
  /** 是否强制新开一段对话 */
  newChat?: boolean
}

/** 单条操作卡片 (审批卡片), proposal 即服务端提案 */
export interface AssistantAction {
  id: string
  proposal: AssistantProposal
}

/**
 * 答复前"工作过程"的有序片段: 思考文本与只读工具调用按到达时序交错。
 */
export type AssistantProcessStep = { kind: 'reasoning'; text: string } | { kind: 'tool'; tool: AssistantToolEvent }

/** 单条聊天消息 */
export interface AssistantMessage {
  id: string
  role: MessageRole
  text: string
  process: AssistantProcessStep[]
  reasoningDone?: boolean
  usage?: AssistantTokenUsage
  status: MessageStatus
  actions: AssistantAction[]
  error?: string
  images?: string[]
  hasImage?: boolean
  /** 本条消息随附的文本/表格文件名列表 (用于用户消息回显) */
  attachmentNames?: string[]
  sourcePrompt?: string
  sourceImages?: string[]
  sourceAttachments?: AssistantTextAttachment[]
}

function readStoredSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

export const useAssistantStore = defineStore('assistant', () => {
  const visible = ref(false)
  const hasOpened = ref(false)
  const sidebarCollapsed = ref(readStoredSidebarCollapsed())
  const context = ref<AssistantContext>({ routeName: '', title: '', path: '' })
  const messages = ref<AssistantMessage[]>([])
  const sending = ref(false)
  let abort: AbortController | null = null

  /** 页面情境引导传入的待消费预填提示词 */
  const pendingPrompt = ref<string | null>(null)
  const pendingAutoSend = ref(false)
  const pendingPromptNonce = ref(0)

  /** 输入框草稿态（关闭重开期间保留，避免丢失输入与附件） */
  const draftText = ref('')
  const draftImages = ref<string[]>([])
  const draftAttachments = ref<AssistantTextAttachment[]>([])

  /** 左侧会话列表 */
  const conversations = ref<AssistantConversation[]>([])
  const currentConversationId = ref<number | null>(null)
  const conversationsLoading = ref(false)
  const messagesLoading = ref(false)
  const CONV_PAGE_SIZE = 20
  const conversationsPage = ref(0)
  const conversationsHasMore = ref(true)
  const conversationsLoadingMore = ref(false)

  /** 每日配额与主播人设偏好 */
  const quota = ref<AssistantQuota | null>(null)
  const persona = ref<AssistantPersona | null>(null)
  const personaLoading = ref(false)

  const lastError = computed(() => {
    const last = messages.value[messages.value.length - 1]
    return last?.status === 'error' ? last : null
  })

  const hasPersona = computed(() => {
    const p = persona.value
    if (!p) return false
    return Boolean(
      p.style.trim() ||
        p.fanTitle.trim() ||
        p.catchphrases.trim() ||
        p.taboos.trim() ||
        p.signature.trim() ||
        p.customNotes.trim(),
    )
  })

  function setSidebarCollapsed(collapsed: boolean) {
    sidebarCollapsed.value = collapsed
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0')
    } catch {
      // ignore storage quota errors
    }
  }

  function toggleSidebar() {
    setSidebarCollapsed(!sidebarCollapsed.value)
  }

  function clearEntityContext() {
    context.value = {
      routeName: context.value.routeName,
      title: context.value.title,
      path: context.value.path,
    }
  }

  function open(ctx: AssistantContext, options?: AssistantOpenOptions) {
    context.value = { ...ctx }
    if (options?.newChat && !sending.value) {
      newConversation()
    }
    if (options?.prompt) {
      pendingPrompt.value = options.prompt
      pendingAutoSend.value = !!options.autoSend
      pendingPromptNonce.value++
    }
    hasOpened.value = true
    visible.value = true
    void loadConversations()
    void loadQuota()
    if (!persona.value) {
      void loadPersona()
    }
  }

  function consumePendingPrompt(): { prompt: string; autoSend: boolean } | null {
    const p = pendingPrompt.value
    if (!p) return null
    const autoSend = pendingAutoSend.value
    pendingPrompt.value = null
    pendingAutoSend.value = false
    return { prompt: p, autoSend }
  }

  function close() {
    visible.value = false
  }

  function abortPending() {
    abort?.abort()
    abort = null
    sending.value = false
  }

  async function loadQuota() {
    try {
      quota.value = await getQuota()
    } catch (e) {
      console.warn('[assistant] 加载配额失败', e)
    }
  }

  async function loadPersona() {
    personaLoading.value = true
    try {
      persona.value = await getPersona()
    } catch (e) {
      console.warn('[assistant] 加载人设偏好失败', e)
    } finally {
      personaLoading.value = false
    }
  }

  async function updatePersona(next: AssistantPersona): Promise<AssistantPersona> {
    const saved = await savePersona(next)
    persona.value = saved
    return saved
  }

  /** 拉取会话列表 (首页, 重置分页) */
  async function loadConversations() {
    conversationsLoading.value = true
    conversationsPage.value = 0
    try {
      const list = await listConversations(0, CONV_PAGE_SIZE)
      conversations.value = list
      conversationsHasMore.value = list.length >= CONV_PAGE_SIZE
    } catch (e) {
      console.warn('[assistant] 加载会话列表失败', e)
    } finally {
      conversationsLoading.value = false
    }
  }

  /** 加载下一页会话, 追加到列表尾部 */
  async function loadMoreConversations() {
    if (conversationsLoadingMore.value || !conversationsHasMore.value || conversationsLoading.value) return
    conversationsLoadingMore.value = true
    try {
      const next = conversationsPage.value + 1
      const list = await listConversations(next, CONV_PAGE_SIZE)
      const existing = new Set(conversations.value.map((c) => c.id))
      conversations.value.push(...list.filter((c) => !existing.has(c.id)))
      conversationsPage.value = next
      conversationsHasMore.value = list.length >= CONV_PAGE_SIZE
    } catch (e) {
      console.warn('[assistant] 加载更多会话失败', e)
    } finally {
      conversationsLoadingMore.value = false
    }
  }

  /** 把后端历史消息映射为本地消息结构 */
  function mapHistory(history: AssistantHistoryMessage[]): AssistantMessage[] {
    return history.map((h) => ({
      id: `s_${h.id}`,
      role: h.role,
      text: h.text,
      status: 'done',
      process: (h.process ?? []).filter(
        (s): s is AssistantProcessStep =>
          (s.kind === 'reasoning' && typeof s.text === 'string') || (s.kind === 'tool' && !!s.tool),
      ),
      reasoningDone: true,
      usage: h.usage,
      actions: (h.proposals ?? []).map((p) => ({ id: nextId(), proposal: p })),
      images: h.images,
      hasImage: h.hasImage || !!h.images?.length,
    }))
  }

  async function switchConversation(id: number) {
    if (id === currentConversationId.value || sending.value) return
    abortPending()
    currentConversationId.value = id
    messages.value = []
    messagesLoading.value = true
    try {
      messages.value = mapHistory(await getConversationMessages(id))
    } catch (e) {
      console.warn('[assistant] 加载会话消息失败', e)
    } finally {
      messagesLoading.value = false
    }
  }

  function newConversation() {
    if (sending.value) return
    abortPending()
    currentConversationId.value = null
    messages.value = []
  }

  async function renameConversationById(id: number, title: string) {
    await renameConversation(id, title)
    const target = conversations.value.find((c) => c.id === id)
    if (target) target.title = title
  }

  async function deleteConversationById(id: number) {
    await deleteConversation(id)
    conversations.value = conversations.value.filter((c) => c.id !== id)
    if (id === currentConversationId.value) newConversation()
  }

  async function runReply(
    assistantMsg: AssistantMessage,
    prompt: string,
    images?: string[],
    options: { editMessageId?: number; sourceUserMsg?: AssistantMessage; attachments?: AssistantTextAttachment[] } = {},
  ) {
    assistantMsg.status = 'sending'
    assistantMsg.text = ''
    assistantMsg.process = []
    assistantMsg.reasoningDone = false
    assistantMsg.usage = undefined
    assistantMsg.actions = []
    assistantMsg.error = undefined
    sending.value = true
    abort = new AbortController()

    try {
      let gotDone = false
      await streamMessage(
        prompt,
        context.value,
        currentConversationId.value,
        images,
        options.editMessageId,
        {
          onReasoning: (d) => {
            const last = assistantMsg.process[assistantMsg.process.length - 1]
            if (last?.kind === 'reasoning') last.text += d
            else assistantMsg.process.push({ kind: 'reasoning', text: d })
          },
          onText: (d) => {
            if (!assistantMsg.reasoningDone) assistantMsg.reasoningDone = true
            assistantMsg.text += d
          },
          onTool: (tool) => {
            const existing = assistantMsg.process.find(
              (s): s is Extract<AssistantProcessStep, { kind: 'tool' }> => s.kind === 'tool' && s.tool.id === tool.id,
            )
            if (existing) Object.assign(existing.tool, tool)
            else assistantMsg.process.push({ kind: 'tool', tool })
          },
          onProposal: (p) => {
            assistantMsg.actions.push({ id: nextId(), proposal: p })
          },
          onDone: (e) => {
            gotDone = true
            currentConversationId.value = e.conversationId
            if (e.userMessageId && options.sourceUserMsg) {
              options.sourceUserMsg.id = `s_${e.userMessageId}`
            }
            assistantMsg.id = `s_${e.messageId}`
            assistantMsg.reasoningDone = true
            assistantMsg.usage = e.usage
            assistantMsg.status = 'done'
          },
        },
        abort.signal,
        options.attachments,
      )
      if (!gotDone) assistantMsg.status = 'done'
      void loadConversations()
      void loadQuota()
    } catch (e) {
      if (
        (e instanceof QueryRequestError && e.kind === 'aborted') ||
        (e instanceof DOMException && e.name === 'AbortError')
      ) {
        assistantMsg.status = 'done'
        assistantMsg.text = assistantMsg.text || '已取消'
      } else {
        assistantMsg.status = 'error'
        assistantMsg.error = e instanceof Error ? e.message : String(e)
      }
    } finally {
      assistantMsg.reasoningDone = true
      sending.value = false
      abort = null
    }
  }

  async function send(prompt: string, images?: string[], attachments?: AssistantTextAttachment[]) {
    const trimmed = prompt.trim()
    const imgs = images && images.length ? images : undefined
    const atts = attachments && attachments.length ? attachments : undefined
    if ((!trimmed && !imgs && !atts) || sending.value) return

    const finalPrompt = trimmed || (atts ? `请分析我上传的文件：${atts.map((a) => a.name).join('、')}` : '')

    const userMsg: AssistantMessage = reactive({
      id: nextId(),
      role: 'user',
      text: finalPrompt,
      status: 'done',
      process: [],
      actions: [],
      images: imgs,
      attachmentNames: atts?.map((a) => a.name),
    })
    const assistantMsg: AssistantMessage = reactive({
      id: nextId(),
      role: 'assistant',
      text: '',
      status: 'sending',
      process: [],
      actions: [],
      sourcePrompt: finalPrompt,
      sourceImages: imgs,
      sourceAttachments: atts,
    })
    messages.value.push(userMsg, assistantMsg)
    await runReply(assistantMsg, finalPrompt, imgs, { sourceUserMsg: userMsg, attachments: atts })
  }

  async function retry(messageId: string) {
    const msg = messages.value.find((m) => m.id === messageId)
    if (!msg || msg.role !== 'assistant' || (!msg.sourcePrompt && !msg.sourceImages?.length && !msg.sourceAttachments?.length)) return
    await runReply(msg, msg.sourcePrompt ?? '', msg.sourceImages, { attachments: msg.sourceAttachments })
  }

  async function rerun(messageId: string) {
    if (sending.value) return
    const index = messages.value.findIndex((m) => m.id === messageId)
    if (index < 0) return
    const source = messages.value
      .slice(0, index)
      .toReversed()
      .find((m) => m.role === 'user' && (m.text || m.images?.length || m.hasImage))
    if (!source) return
    await editAndRerun(source.id, source.text)
  }

  async function editAndRerun(messageId: string, nextText: string) {
    if (sending.value) return
    const index = messages.value.findIndex((m) => m.id === messageId)
    const msg = messages.value[index]
    const editMessageId = serverMessageId(messageId)
    if (!msg || msg.role !== 'user' || !editMessageId) return

    const text = nextText.trim()
    const hasImages = !!msg.images?.length || !!msg.hasImage
    if (!text && !hasImages) return

    msg.text = text
    msg.status = 'done'
    msg.error = undefined
    messages.value.splice(index + 1)

    const assistantMsg: AssistantMessage = reactive({
      id: nextId(),
      role: 'assistant',
      text: '',
      status: 'sending',
      process: [],
      actions: [],
      sourcePrompt: text,
      sourceImages: msg.images,
    })
    messages.value.push(assistantMsg)
    await runReply(assistantMsg, text, undefined, { editMessageId, sourceUserMsg: msg })
  }

  function findAction(messageId: string, actionId: string): AssistantAction | undefined {
    return messages.value.find((m) => m.id === messageId)?.actions.find((a) => a.id === actionId)
  }

  /** 对特殊提案做前端侧同步联动 (如自动操作本地规则落盘、账户设置刷新、人设刷新) */
  async function handlePostProposalSideEffects(proposal: AssistantProposal, actionType: 'approved' | 'rolled_back') {
    const domain = resolveProposalDomain(proposal.kind)

    if (actionType === 'approved' && proposal.kind === 'client.auto_action.draft') {
      const ruleJson = proposal.preview[0]?.note
      if (ruleJson) {
        try {
          const rule = JSON.parse(ruleJson)
          const { useAutoAction } = await import('@/apps/client/store/useAutoAction')
          const autoActionStore = useAutoAction()
          rule.id = `ai_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
          autoActionStore.autoActions.push(rule)
          autoActionStore.syncScheduledTimers?.()
          toast.success(`已导入本地自动操作规则「${rule.name || '未命名规则'}」`)
        } catch (err) {
          console.warn('[assistant] 导入自动操作规则失败', err)
          toast.error('写入本地自动操作规则失败，可复制规则 JSON 手动导入')
        }
      }
    }

    if (domain === 'setting') {
      void GetSelfAccount()
    }
    if (domain === 'persona') {
      void loadPersona()
    }

    emitAssistantProposalExecuted(proposal, actionType)
  }

  const confirmingMessages = new Set<string>()
  const confirmingAllPending = ref(false)

  function isActionPending(action: AssistantAction): boolean {
    return action.proposal.status === 'draft' || action.proposal.status === 'requires_confirmation'
  }

  const pendingActions = computed(() =>
    messages.value.flatMap((msg) => msg.actions.filter(isActionPending)),
  )
  const pendingActionsCount = computed(() => pendingActions.value.length)
  const pendingMessageCount = computed(
    () => messages.value.filter((msg) => msg.actions.some(isActionPending)).length,
  )
  const hasHighRiskPending = computed(() =>
    pendingActions.value.some((action) => action.proposal.risk === 'high'),
  )

  async function executeProposal(action: AssistantAction): Promise<boolean> {
    action.proposal.status = 'running'
    action.proposal.error = undefined
    try {
      const result = await approveAction(action.proposal.id)
      action.proposal = result
      await handlePostProposalSideEffects(result, 'approved')
      return true
    } catch (e) {
      action.proposal.status = 'failed'
      action.proposal.error = e instanceof Error ? e.message : String(e)
      return false
    }
  }

  async function confirmAction(messageId: string, actionId: string) {
    const action = findAction(messageId, actionId)
    if (!action) return
    const isClientDraft = action.proposal.kind === 'client.auto_action.draft'
    const ok = await executeProposal(action)
    if (ok && !isClientDraft) toast.success('操作已执行')
    else if (!ok && action.proposal.error) toast.error(action.proposal.error)
  }

  async function confirmAllActions(messageId: string) {
    if (confirmingMessages.has(messageId) || confirmingAllPending.value) return
    const msg = messages.value.find((m) => m.id === messageId)
    if (!msg) return
    const pending = msg.actions.filter(isActionPending)
    if (pending.length === 0) return
    confirmingMessages.add(messageId)
    let ok = 0
    let failed = 0
    try {
      for (const action of pending) {
        if (await executeProposal(action)) ok++
        else failed++
      }
    } finally {
      confirmingMessages.delete(messageId)
    }
    if (failed === 0) toast.success(`已执行 ${ok} 项`)
    else toast.warning(`已执行 ${ok} 项，${failed} 项失败`)
  }

  async function confirmAllPendingInConversation() {
    if (confirmingAllPending.value) return
    const pending = pendingActions.value
    if (pending.length === 0) return
    confirmingAllPending.value = true
    let ok = 0
    let failed = 0
    try {
      for (const action of pending) {
        if (await executeProposal(action)) ok++
        else failed++
      }
    } finally {
      confirmingAllPending.value = false
    }
    if (failed === 0) toast.success(`已执行 ${ok} 项`)
    else toast.warning(`已执行 ${ok} 项，${failed} 项失败`)
  }

  async function rejectActionById(messageId: string, actionId: string) {
    const action = findAction(messageId, actionId)
    if (!action) return
    try {
      action.proposal = await rejectAction(action.proposal.id)
    } catch {
      action.proposal.status = 'rejected'
    }
  }

  async function rollbackActionById(messageId: string, actionId: string) {
    const action = findAction(messageId, actionId)
    if (!action) return
    action.proposal.status = 'running'
    try {
      const rolled = await rollbackAction(action.proposal.id)
      action.proposal = rolled
      await handlePostProposalSideEffects(rolled, 'rolled_back')
      toast.success('已回滚到执行前状态')
    } catch (e) {
      action.proposal.status = 'completed'
      const msg = e instanceof Error ? e.message : String(e)
      toast.error(msg)
    }
  }

  async function saveActionEdit(messageId: string, actionId: string, items: ProposalEditItem[]) {
    const action = findAction(messageId, actionId)
    if (!action) return
    action.proposal = await updateAction(action.proposal.id, items)
  }

  async function scheduleActionById(messageId: string, actionId: string, scheduledTime: number) {
    const action = findAction(messageId, actionId)
    if (!action) return
    try {
      action.proposal = await scheduleAction(action.proposal.id, scheduledTime)
      toast.success('已设定定时执行')
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      toast.error(msg)
    }
  }

  async function cancelScheduleById(messageId: string, actionId: string) {
    const action = findAction(messageId, actionId)
    if (!action) return
    try {
      action.proposal = await cancelScheduleAction(action.proposal.id)
      toast.info('已取消定时执行')
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      toast.error(msg)
    }
  }

  function reset() {
    newConversation()
  }

  return {
    visible,
    hasOpened,
    sidebarCollapsed,
    context,
    messages,
    sending,
    lastError,
    conversations,
    currentConversationId,
    conversationsLoading,
    conversationsHasMore,
    conversationsLoadingMore,
    messagesLoading,
    pendingPrompt,
    pendingAutoSend,
    pendingPromptNonce,
    draftText,
    draftImages,
    draftAttachments,
    quota,
    persona,
    personaLoading,
    hasPersona,
    setSidebarCollapsed,
    toggleSidebar,
    clearEntityContext,
    open,
    consumePendingPrompt,
    close,
    send,
    retry,
    rerun,
    editAndRerun,
    abortPending,
    confirmAction,
    confirmAllActions,
    confirmAllPendingInConversation,
    pendingActionsCount,
    pendingMessageCount,
    hasHighRiskPending,
    confirmingAllPending,
    rejectActionById,
    rollbackActionById,
    saveActionEdit,
    scheduleActionById,
    cancelScheduleById,
    reset,
    loadConversations,
    loadMoreConversations,
    switchConversation,
    newConversation,
    renameConversationById,
    deleteConversationById,
    loadQuota,
    loadPersona,
    updatePersona,
  }
})

export type { AssistantPreviewItem }
