import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { getDefaultRealtimeBus, useSettingDraft } from '@vtsuru/api'
import {
  Badge,
  Button,
  CopyButton,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  StatMetric,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import {
  ExternalLink,
  MessageSquareHeart,
  RefreshCw,
  Send,
  Settings2,
  ShieldBan,
  Trash2,
  Tv,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { saveAccountSetting, studioGet, studioPost } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { buildObsUrl, getStudioOrigin } from './_helpers'
import { BlockedSendersDialog, QuestionReplyDialog } from './question-box/QuestionBoxDialogs'
import { QuestionBoxInboxTab } from './question-box/QuestionBoxInboxTab'
import { QuestionBoxSentTab, QuestionBoxTrashTab } from './question-box/QuestionBoxSentAndTrashTabs'
import { QuestionBoxSettingsTab } from './question-box/QuestionBoxSettingsTab'
import {
  createDemoReceiveQuestions,
  DEMO_QA_TAGS,
  normalizeQuestionBoxSettings,
  type FullQuestionBoxSettings,
  type QABlockedSenders,
  type QAItem,
  type QATagInfo,
} from './question-box/types'

export default function QuestionBoxManagePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const accountId = account?.id

  const [mainTab, setMainTab] = useState('inbox')
  const [selectedShareTag, setSelectedShareTag] = useState('__none__')

  const [demoQuestions, setDemoQuestions] = useState<QAItem[]>(createDemoReceiveQuestions)
  const [demoSentQuestions] = useState<QAItem[]>([])
  const [demoTags, setDemoTags] = useState<QATagInfo[]>(DEMO_QA_TAGS)
  const [demoBlocked, setDemoBlocked] = useState<QABlockedSenders>({
    anonymousHashCount: 1,
    blockedBiliUids: [88442211],
  })
  const [demoDisplayId, setDemoDisplayId] = useState<number | null>(1)
  const [liveDisplayId, setLiveDisplayId] = useState<number | null>(null)

  const [replyOpen, setReplyOpen] = useState(false)
  const [replyTarget, setReplyTarget] = useState<QAItem | null>(null)
  const [replySaving, setReplySaving] = useState(false)
  const [blockedDialogOpen, setBlockedDialogOpen] = useState(false)
  const [updatingBlocked, setUpdatingBlocked] = useState(false)

  const receiveQuery = useQuery({
    queryKey: ['qa', 'receive', accountId, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return { questions: demoQuestions, reviewCount: 0 }
      return studioGet<{ questions: QAItem[]; reviewCount: number }>('/api/qa/get-receive')
    },
    enabled: Boolean(accountId || isDemoMode),
    staleTime: 20_000,
  })

  const sentQuery = useQuery({
    queryKey: ['qa', 'send', accountId, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return demoSentQuestions
      const list = await studioGet<QAItem[]>('/api/qa/get-send')
      return Array.isArray(list) ? list : []
    },
    enabled: mainTab === 'sent' && Boolean(accountId || isDemoMode),
    staleTime: 30_000,
  })

  const tagsQuery = useQuery({
    queryKey: ['qa', 'tags', accountId, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return demoTags
      if (!accountId) return []
      const list = await studioGet<QATagInfo[]>('/api/qa/get-tags', {
        params: { id: String(accountId) },
      })
      return Array.isArray(list) ? list : []
    },
    enabled: Boolean(accountId || isDemoMode),
    staleTime: 60_000,
  })

  const blockedQuery = useQuery({
    queryKey: ['qa', 'blocked-senders', accountId, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return demoBlocked
      return studioGet<QABlockedSenders>('/api/qa/blocked-senders')
    },
    enabled: Boolean(accountId || isDemoMode),
    staleTime: 30_000,
  })

  const currentDisplayQuery = useQuery({
    queryKey: ['qa', 'current-and-settings', accountId, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return { current: null as QAItem | null }
      return studioGet<{ current?: QAItem | null }>('/api/qa/get-current-and-settings', {
        params: { id: String(accountId ?? '') },
      })
    },
    enabled: Boolean(accountId && !isDemoMode),
    staleTime: 15_000,
  })

  const allQuestions = useMemo(
    () => (isDemoMode ? demoQuestions : (receiveQuery.data?.questions ?? [])),
    [demoQuestions, isDemoMode, receiveQuery.data?.questions],
  )
  const normalQuestions = useMemo(
    () => allQuestions.filter((q) => !q.reviewResult || q.reviewResult.isApproved === true),
    [allQuestions],
  )
  const trashQuestions = useMemo(
    () => allQuestions.filter((q) => q.reviewResult && q.reviewResult.isApproved === false),
    [allQuestions],
  )
  const tags = isDemoMode ? demoTags : (tagsQuery.data ?? [])
  const blockedSenders = isDemoMode
    ? demoBlocked
    : (blockedQuery.data ?? { anonymousHashCount: 0, blockedBiliUids: [] })

  const displayQuestionId = isDemoMode
    ? demoDisplayId
    : (liveDisplayId ?? currentDisplayQuery.data?.current?.id ?? null)

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } =
    useSettingDraft<FullQuestionBoxSettings>({
      source: account?.settings.questionBox as unknown as FullQuestionBoxSettings | undefined,
      normalize: normalizeQuestionBoxSettings,
      onSave: async (normalized) => {
        await saveAccountSetting('QuestionBox', normalized, isDemoMode)
        patchLocalSettings(
          'questionBox',
          normalized as unknown as typeof account extends { settings: infer S }
            ? S extends { questionBox: infer Q }
              ? Q
              : never
            : never,
        )
        toast.success('提问箱规则设置已保存')
        return true
      },
    })

  const publicQaBase = `${getStudioOrigin()}/@${encodeURIComponent(account?.name || 'demo')}/question-box`
  const publicQaUrl =
    selectedShareTag && selectedShareTag !== '__none__'
      ? `${publicQaBase}?tag=${encodeURIComponent(selectedShareTag)}`
      : publicQaBase

  const obsDisplayUrl = buildObsUrl('/obs/question-display', {
    id: account?.id || 10001,
    token: account?.token || undefined,
  })

  const updateQuestionInCache = (id: number, patch: Partial<QAItem>) => {
    if (isDemoMode) {
      setDemoQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)))
      return
    }
    queryClient.setQueryData<{ questions: QAItem[]; reviewCount: number }>(
      ['qa', 'receive', accountId, isDemoMode],
      (prev) => {
        if (!prev) return prev
        return {
          ...prev,
          questions: prev.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
        }
      },
    )
  }

  const removeQuestionFromCache = (ids: number[]) => {
    const idSet = new Set(ids)
    if (isDemoMode) {
      setDemoQuestions((prev) => prev.filter((q) => !idSet.has(q.id)))
      return
    }
    queryClient.setQueryData<{ questions: QAItem[]; reviewCount: number }>(
      ['qa', 'receive', accountId, isDemoMode],
      (prev) => {
        if (!prev) return prev
        return {
          ...prev,
          questions: prev.questions.filter((q) => !idSet.has(q.id)),
        }
      },
    )
  }

  const publishQaDisplay = (payload: QAItem | null) => {
    if (accountId && !isDemoMode) {
      void getDefaultRealtimeBus()
        .publish(`obs:display:qa:${accountId}`, 'SetCurrent', payload)
        .catch(() => {})
    }
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('vtsuru:obs:question-display')
      bc.postMessage({ eventName: 'SetCurrent', payload })
      bc.close()
    }
  }

  const handleSetCurrent = async (item: QAItem) => {
    if (isDemoMode) {
      setDemoDisplayId(item.id)
    } else {
      await studioPost('/api/qa/set-current', undefined, { params: { id: item.id } })
      setLiveDisplayId(item.id)
    }
    publishQaDisplay(item)
    toast.success('已设为当前投屏提问')
  }

  const handleClearCurrent = async () => {
    if (isDemoMode) {
      setDemoDisplayId(null)
    } else {
      await studioPost('/api/qa/set-current', undefined, { params: { id: 0 } })
      setLiveDisplayId(0)
    }
    publishQaDisplay(null)
    toast.info('已清空当前投屏')
  }

  const handleReplySubmit = async (id: number, message: string, files: File[]) => {
    setReplySaving(true)
    try {
      if (isDemoMode) {
        updateQuestionInCache(id, {
          answer: { message, createdAt: Math.floor(Date.now() / 1000) },
          isReaded: true,
        })
        toast.success('回复已保存')
        return true
      }
      const formData = new FormData()
      formData.append('id', String(id))
      formData.append('message', message)
      for (const f of files) formData.append('files', f)
      const updated = await studioPost<QAItem>('/api/qa/reply', formData)
      updateQuestionInCache(id, updated?.answer ? updated : { answer: { message }, isReaded: true })
      toast.success('回复已保存')
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '回复失败')
      return false
    } finally {
      setReplySaving(false)
    }
  }

  const handleRead = async (item: QAItem, read: boolean) => {
    if (!isDemoMode) {
      await studioPost('/api/qa/read', undefined, {
        params: { id: item.id, read: read ? 'true' : 'false' },
      })
    }
    updateQuestionInCache(item.id, { isReaded: read })
  }

  const handleFavorite = async (item: QAItem, favorite: boolean) => {
    if (!isDemoMode) {
      await studioPost('/api/qa/favorite', undefined, { params: { id: item.id, favorite } })
    }
    updateQuestionInCache(item.id, { isFavorite: favorite })
  }

  const handlePin = async (item: QAItem, pin: boolean) => {
    if (!isDemoMode) {
      await studioPost('/api/qa/pin', undefined, { params: { id: item.id, pin } })
    }
    updateQuestionInCache(item.id, { isPinned: pin })
    toast.success(pin ? '已置顶提问' : '已取消置顶')
  }

  const handleSetPublic = async (item: QAItem, isPublic: boolean) => {
    if (!isDemoMode) {
      await studioPost('/api/qa/public', undefined, {
        params: { id: item.id, isPublic },
      })
    }
    updateQuestionInCache(item.id, { isPublic })
    toast.success(isPublic ? '已公开到提问页' : '已设为私密')
  }

  const handleUpdateTag = async (item: QAItem, tag: string | null) => {
    if (!isDemoMode) {
      await studioPost('/api/qa/update-tag', undefined, {
        params: { id: item.id, tag: tag ?? '' },
      })
    }
    updateQuestionInCache(item.id, { tag })
    toast.success(tag ? `已标记话题 #${tag}` : '已清除话题')
  }

  const handleApprove = async (item: QAItem, approve: boolean) => {
    if (!isDemoMode) {
      await studioPost('/api/qa/approve', undefined, {
        params: { id: item.id, approve },
      })
    }
    updateQuestionInCache(item.id, {
      reviewResult: { isApproved: approve },
    })
    toast.success(approve ? '已恢复至收件箱' : '已移入垃圾站')
  }

  const handleMarkNormal = async (item: QAItem) => {
    if (!isDemoMode) {
      await studioPost('/api/qa/mark-as-normal', undefined, { params: { id: item.id } })
    }
    updateQuestionInCache(item.id, { reviewResult: { isApproved: true } })
    toast.success('已标记为正常提问')
  }

  const handleBlacklist = async (item: QAItem) => {
    if (isDemoMode) {
      setDemoBlocked((prev) => ({
        anonymousHashCount: item.isAnonymous
          ? prev.anonymousHashCount + 1
          : prev.anonymousHashCount,
        blockedBiliUids:
          !item.isAnonymous && item.sender?.id
            ? Array.from(new Set([...prev.blockedBiliUids, item.sender.id]))
            : prev.blockedBiliUids,
      }))
    } else {
      await studioPost('/api/qa/blacklist-sender', undefined, { params: { id: item.id } })
      await queryClient.invalidateQueries({ queryKey: ['qa', 'blocked-senders'] })
    }
    removeQuestionFromCache([item.id])
    toast.success('已拉黑发问来源并删除该提问')
  }

  const handleDelete = async (item: QAItem) => {
    if (!isDemoMode) {
      await studioPost('/api/qa/delete', undefined, { params: { id: item.id } })
    }
    removeQuestionFromCache([item.id])
    if (displayQuestionId === item.id) {
      if (isDemoMode) setDemoDisplayId(null)
      else setLiveDisplayId(0)
    }
    toast.success('提问已彻底删除')
  }

  const handleBatchAction = async (
    ids: number[],
    action:
      | 'read'
      | 'unread'
      | 'public'
      | 'private'
      | 'favorite'
      | 'unfavorite'
      | 'reject'
      | 'delete'
      | 'tag',
    tag?: string | null,
  ) => {
    if (ids.length === 0) return
    if (!isDemoMode) {
      const opMap: Record<string, { operation: number; value?: string }> = {
        read: { operation: 0, value: 'true' },
        unread: { operation: 0, value: 'false' },
        public: { operation: 1, value: 'true' },
        private: { operation: 1, value: 'false' },
        favorite: { operation: 2, value: 'true' },
        unfavorite: { operation: 2, value: 'false' },
        delete: { operation: 3 },
        reject: { operation: 4 },
        tag: { operation: 5, value: tag ?? '' },
      }
      const mapped = opMap[action]
      if (mapped) {
        await studioPost('/api/qa/batch', {
          ids,
          operation: mapped.operation,
          value: mapped.value,
        })
      }
    }
    if (action === 'delete') {
      removeQuestionFromCache(ids)
    } else {
      for (const id of ids) {
        if (action === 'read') updateQuestionInCache(id, { isReaded: true })
        else if (action === 'unread') updateQuestionInCache(id, { isReaded: false })
        else if (action === 'public') updateQuestionInCache(id, { isPublic: true })
        else if (action === 'private') updateQuestionInCache(id, { isPublic: false })
        else if (action === 'favorite') updateQuestionInCache(id, { isFavorite: true })
        else if (action === 'unfavorite') updateQuestionInCache(id, { isFavorite: false })
        else if (action === 'reject')
          updateQuestionInCache(id, { reviewResult: { isApproved: false } })
        else if (action === 'tag') updateQuestionInCache(id, { tag: tag ?? null })
      }
    }
    toast.success(`已批量处理 ${ids.length} 条提问`)
  }

  const handleAddTag = async (name: string) => {
    if (isDemoMode) {
      if (demoTags.some((t) => t.name === name)) {
        toast.warning('该话题已存在')
        return
      }
      setDemoTags((prev) => [{ name, visiable: true, createAt: Date.now() }, ...prev])
      toast.success(`已添加话题 #${name}`)
      return
    }
    await studioPost('/api/qa/add-tag', undefined, { params: { tag: name } })
    toast.success(`已添加话题 #${name}`)
    await queryClient.invalidateQueries({ queryKey: ['qa', 'tags'] })
  }

  const handleToggleTagVisible = async (name: string, visiable: boolean) => {
    if (isDemoMode) {
      setDemoTags((prev) => prev.map((t) => (t.name === name ? { ...t, visiable } : t)))
      return
    }
    await studioPost('/api/qa/update-tag-visible', undefined, { params: { tag: name, visiable } })
    await queryClient.invalidateQueries({ queryKey: ['qa', 'tags'] })
  }

  const handleDeleteTag = async (name: string) => {
    if (isDemoMode) {
      setDemoTags((prev) => prev.filter((t) => t.name !== name))
      toast.success(`已删除话题 #${name}`)
      return
    }
    await studioPost('/api/qa/delete-tag', undefined, { params: { tag: name } })
    toast.success(`已删除话题 #${name}`)
    await queryClient.invalidateQueries({ queryKey: ['qa', 'tags'] })
  }

  const handleUnblockUid = async (uid: number) => {
    setUpdatingBlocked(true)
    try {
      if (isDemoMode) {
        setDemoBlocked((prev) => ({
          ...prev,
          blockedBiliUids: prev.blockedBiliUids.filter((u) => u !== uid),
        }))
        toast.success(`已解除 UID ${uid} 的拉黑`)
        return
      }
      const next = await studioPost<QABlockedSenders>('/api/qa/unblock-bili-uid', undefined, {
        params: { uid },
      })
      queryClient.setQueryData(['qa', 'blocked-senders', accountId, isDemoMode], next)
      toast.success(`已解除 UID ${uid} 的拉黑`)
    } finally {
      setUpdatingBlocked(false)
    }
  }

  const handleClearAnonBlocked = async () => {
    setUpdatingBlocked(true)
    try {
      if (isDemoMode) {
        setDemoBlocked((prev) => ({ ...prev, anonymousHashCount: 0 }))
        toast.success('已清空匿名来源黑名单')
        return
      }
      const next = await studioPost<QABlockedSenders>('/api/qa/clear-blocked-senders')
      queryClient.setQueryData(['qa', 'blocked-senders', accountId, isDemoMode], next)
      toast.success('已清空匿名来源黑名单')
    } finally {
      setUpdatingBlocked(false)
    }
  }

  const handleToggleEmailNotify = async (checked: boolean) => {
    if (!isDemoMode) {
      await saveAccountSetting(
        'SendEmail',
        { ...account?.settings.sendEmail, receiveQuestion: checked },
        isDemoMode,
      )
    }
    patchLocalSettings('sendEmail', {
      receiveOrder: account?.settings.sendEmail.receiveOrder ?? true,
      receiveQuestion: checked,
    })
    toast.success('邮件通知设置已保存')
  }

  const unreadCount = normalQuestions.filter((q) => !q.isReaded).length
  const unrepliedCount = normalQuestions.filter((q) => !q.answer).length
  const publicCount = normalQuestions.filter((q) => q.isPublic).length

  return (
    <div className="space-y-4">
      <PageHeader
        title="提问箱管理"
        description="审阅观众棉花糖投递、撰写回复、管理话题标签与黑名单，并一键推送到独立投屏与 OBS。"
        badge={
          <StatusBadge tone={!draft.pauseAccepting ? 'success' : 'neutral'}>
            {!draft.pauseAccepting ? '接收投递中' : '已暂停接收'}
          </StatusBadge>
        }
        actions={
          <>
            <Select
              value={selectedShareTag}
              onValueChange={(v) => {
                if (v) setSelectedShareTag(v)
              }}
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">不附加话题</SelectItem>
                {tags
                  .filter((t) => t.visiable)
                  .map((t) => (
                    <SelectItem
                      key={t.name}
                      value={t.name}
                    >
                      #{t.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <CopyButton
              text={publicQaUrl}
              label="复制提问箱链接"
              toastMessage="提问箱地址已复制"
            />
            <CopyButton
              text={obsDisplayUrl}
              label="复制 OBS 投屏"
              toastMessage="OBS 投屏地址已复制"
            />
            <Button
              variant="outline"
              onClick={() => window.open(obsDisplayUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              预览 OBS
            </Button>
            <Button
              variant="brand"
              onClick={() => void navigate({ to: '/question-display' })}
            >
              <Tv className="size-3.5" />
              投屏控制台
            </Button>
            <SimpleTooltip content="管理已屏蔽来源">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="管理已屏蔽来源"
                onClick={() => setBlockedDialogOpen(true)}
              >
                <ShieldBan className="size-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="刷新提问箱">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="刷新提问箱"
                onClick={() => {
                  void receiveQuery.refetch()
                  if (mainTab === 'sent') void sentQuery.refetch()
                }}
              >
                <RefreshCw
                  className={`size-3.5 ${receiveQuery.isFetching ? 'animate-spin' : ''}`}
                />
              </Button>
            </SimpleTooltip>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="收件总数"
          value={normalQuestions.length}
          icon={<MessageSquareHeart className="size-3.5" />}
        />
        <StatMetric
          label="未读提问"
          value={unreadCount}
        />
        <StatMetric
          label="待回复"
          value={unrepliedCount}
        />
        <StatMetric
          label="已公开展示"
          value={publicCount}
        />
      </div>

      <Tabs
        value={mainTab}
        onValueChange={(v) => setMainTab(String(v))}
      >
        <TabsList>
          <TabsTrigger value="inbox">
            <MessageSquareHeart className="size-3.5" />
            收到的提问 ({normalQuestions.length})
          </TabsTrigger>
          <TabsTrigger value="sent">
            <Send className="size-3.5" />
            我发送的
          </TabsTrigger>
          <TabsTrigger value="trash">
            <Trash2 className="size-3.5" />
            垃圾站
            {trashQuestions.length > 0 ? (
              <Badge variant="warning">{trashQuestions.length}</Badge>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="settings">
            <Settings2 className="size-3.5" />
            规则与标签设置
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="inbox"
          className="pt-2"
        >
          <QuestionBoxInboxTab
            questions={normalQuestions}
            tags={tags}
            isLoading={receiveQuery.isLoading}
            reviewingCount={receiveQuery.data?.reviewCount ?? 0}
            displayQuestionId={displayQuestionId}
            onRefresh={() => void receiveQuery.refetch()}
            onOpenDisplayConsole={() => void navigate({ to: '/question-display' })}
            onReply={(item) => {
              setReplyTarget(item)
              setReplyOpen(true)
            }}
            onSetCurrent={(item) => void handleSetCurrent(item)}
            onClearCurrent={() => void handleClearCurrent()}
            onRead={(item, read) => void handleRead(item, read)}
            onFavorite={(item, fav) => void handleFavorite(item, fav)}
            onPin={(item, pin) => void handlePin(item, pin)}
            onSetPublic={(item, isPublic) => void handleSetPublic(item, isPublic)}
            onUpdateTag={(item, tag) => void handleUpdateTag(item, tag)}
            onApprove={(item, approve) => void handleApprove(item, approve)}
            onBlacklist={(item) => void handleBlacklist(item)}
            onDelete={(item) => void handleDelete(item)}
            onBatchAction={handleBatchAction}
          />
        </TabsContent>

        <TabsContent
          value="sent"
          className="pt-2"
        >
          <QuestionBoxSentTab
            questions={isDemoMode ? demoSentQuestions : (sentQuery.data ?? [])}
            isLoading={sentQuery.isLoading}
          />
        </TabsContent>

        <TabsContent
          value="trash"
          className="pt-2"
        >
          <QuestionBoxTrashTab
            questions={trashQuestions}
            isLoading={receiveQuery.isLoading}
            onMarkNormal={(item) => void handleMarkNormal(item)}
            onBlacklist={(item) => void handleBlacklist(item)}
            onDelete={(item) => void handleDelete(item)}
          />
        </TabsContent>

        <TabsContent
          value="settings"
          className="pt-2"
        >
          <QuestionBoxSettingsTab
            draft={draft}
            isDirty={isDirty}
            isSaving={isSaving}
            tags={tags}
            blockedSenders={blockedSenders}
            updatingBlocked={updatingBlocked}
            receiveQuestionEmail={account?.settings.sendEmail.receiveQuestion ?? true}
            onUpdateDraft={updateDraft}
            onSaveDraft={saveDraft}
            onResetDraft={resetDraft}
            onAddTag={handleAddTag}
            onToggleTagVisible={handleToggleTagVisible}
            onDeleteTag={handleDeleteTag}
            onOpenBlockedDialog={() => setBlockedDialogOpen(true)}
            onUnblockUid={handleUnblockUid}
            onClearAnonymousBlocked={handleClearAnonBlocked}
            onToggleEmailNotify={handleToggleEmailNotify}
          />
        </TabsContent>
      </Tabs>

      <QuestionReplyDialog
        open={replyOpen}
        onOpenChange={setReplyOpen}
        question={replyTarget}
        saving={replySaving}
        onSubmit={handleReplySubmit}
      />

      <BlockedSendersDialog
        open={blockedDialogOpen}
        onOpenChange={setBlockedDialogOpen}
        blockedSenders={blockedSenders}
        updating={updatingBlocked}
        onUnblockUid={handleUnblockUid}
        onClearAnonymous={handleClearAnonBlocked}
      />
    </div>
  )
}
