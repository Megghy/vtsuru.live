import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { unwrapOk, getDefaultRealtimeBus, useSettingDraft } from '@vtsuru/api'
import type {
  GetApiQaGetCurrentAndSettingsParams,
  GetApiQaGetTagsParams,
  PostApiQaAddTagParams,
  PostApiQaApproveParams,
  PostApiQaBlacklistSenderParams,
  PostApiQaDeleteParams,
  PostApiQaDeleteTagParams,
  PostApiQaFavoriteParams,
  PostApiQaMarkAsNormalParams,
  PostApiQaPinParams,
  PostApiQaPublicParams,
  PostApiQaReadParams,
  PostApiQaSetCurrentParams,
  PostApiQaUnblockBiliUidParams,
  PostApiQaUpdateTagParams,
  PostApiQaUpdateTagVisibleParams,
  RequestBatchQAOperation,
  ResponseBatchQAOperationResult,
  ResponseCurrentQuestionAndSettingModel,
  ResponseQABlockedSenders,
  ResponseQAInfo,
  TempResponseRecievedQuestions,
} from '@vtsuru/api/generated'
import { postApiQaReply } from '@vtsuru/api/generated/qa'
import {
  Badge,
  Button,
  PageHeader,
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
  MessageSquareHeart,
  RefreshCw,
  Send,
  Share2,
  Settings2,
  ShieldBan,
  Trash2,
  Tv,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { AssistantTrigger } from '../../assistant/AssistantHost'
import { saveAccountSetting, studioGet, studioPost, withAsParam } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { buildObsUrl, getStudioOrigin } from './_helpers'
import { BlockedSendersDialog, QuestionReplyDialog } from './question-box/QuestionBoxDialogs'
import { QuestionBoxInboxTab } from './question-box/QuestionBoxInboxTab'
import { QuestionBoxSentTab } from './question-box/QuestionBoxSentTab'
import { QuestionBoxSettingsTab } from './question-box/QuestionBoxSettingsTab'
import { QuestionBoxTrashTab } from './question-box/QuestionBoxTrashTab'
import { QuestionExportCardDialog } from './question-box/QuestionExportCardDialog'
import { QuestionObsDialog, QuestionShareDialog } from './question-box/QuestionShareDialogs'
import {
  createDemoReceiveQuestions,
  DEMO_QA_TAGS,
  normalizeQuestionBoxSettings,
  type FullQuestionBoxSettings,
  type QABlockedSenders,
  type QAItem,
  type QATagInfo,
  toQuestionItem,
  type QuestionInbox,
} from './question-box/types'
import { createDemoQaList } from './user-center/userDemoData'

export default function QuestionBoxManagePage() {
  const navigate = useNavigate()
  const searchStr = useLocation({ select: (location) => location.searchStr })
  const queryClient = useQueryClient()
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const accountId = account?.id

  const [mainTab, setMainTab] = useState(() =>
    new URLSearchParams(searchStr).has('send') ? 'sent' : 'inbox',
  )
  const [shareOpen, setShareOpen] = useState(false)
  const [obsOpen, setObsOpen] = useState(false)

  const [demoQuestions, setDemoQuestions] = useState<QAItem[]>(createDemoReceiveQuestions)
  const [demoSentQuestions, setDemoSentQuestions] = useState(createDemoQaList)
  const [demoTags, setDemoTags] = useState<QATagInfo[]>(DEMO_QA_TAGS)
  const [demoBlocked, setDemoBlocked] = useState<QABlockedSenders>({
    anonymousHashCount: 1,
    blockedBiliUids: [88442211],
  })
  const [demoDisplayId, setDemoDisplayId] = useState<number | null>(1)
  const [liveDisplayId, setLiveDisplayId] = useState<number | null>(null)

  const [replyOpen, setReplyOpen] = useState(false)
  const [exportQuestion, setExportQuestion] = useState<QAItem | null>(null)
  const [replyTarget, setReplyTarget] = useState<QAItem | null>(null)
  const [replySaving, setReplySaving] = useState(false)
  const [blockedDialogOpen, setBlockedDialogOpen] = useState(false)
  const [updatingBlocked, setUpdatingBlocked] = useState(false)
  const [savingEmailKey, setSavingEmailKey] = useState<'recieveQA' | 'recieveQAReply' | null>(null)

  const receiveQuery = useQuery({
    queryKey: ['qa', 'receive', accountId, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return { questions: demoQuestions, reviewCount: 0 }
      const { questions, reviewCount } =
        await studioGet<TempResponseRecievedQuestions>('/api/qa/get-receive')
      return { questions: questions.map(toQuestionItem), reviewCount }
    },
    enabled: Boolean(accountId || isDemoMode),
    staleTime: 20_000,
  })

  const sentQuery = useQuery({
    queryKey: ['qa', 'send', accountId, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return demoSentQuestions
      return studioGet<ResponseQAInfo[]>('/api/qa/get-send')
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
        params: { id: String(accountId) } satisfies GetApiQaGetTagsParams,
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
      return studioGet<ResponseQABlockedSenders>('/api/qa/blocked-senders')
    },
    enabled: Boolean(accountId || isDemoMode),
    staleTime: 30_000,
  })

  const currentDisplayQuery = useQuery({
    queryKey: ['qa', 'current-and-settings', accountId, isDemoMode],
    queryFn: async () => {
      return studioGet<ResponseCurrentQuestionAndSettingModel>('/api/qa/get-current-and-settings', {
        params: { id: accountId ?? 0 } satisfies GetApiQaGetCurrentAndSettingsParams,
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
    : (liveDisplayId ?? currentDisplayQuery.data?.question?.id ?? null)

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } =
    useSettingDraft<FullQuestionBoxSettings>({
      source: normalizeQuestionBoxSettings(account?.settings.questionBox),
      normalize: normalizeQuestionBoxSettings,
      onSave: async (normalized) => {
        await saveAccountSetting('QuestionBox', normalized, isDemoMode)
        patchLocalSettings('questionBox', normalized)
        toast.success('提问箱规则设置已保存')
        return true
      },
    })

  const publicQaBase = `${getStudioOrigin()}/@${encodeURIComponent(account?.name || 'demo')}/question-box`
  const obsDisplayUrl = buildObsUrl('/obs/question-display', {
    id: account?.id || 10001,
  })

  const updateQuestionInCache = (id: number, patch: Partial<QAItem>) => {
    if (isDemoMode) {
      setDemoQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)))
      return
    }
    queryClient.setQueryData<QuestionInbox>(['qa', 'receive', accountId, isDemoMode], (prev) => {
      if (!prev) return prev
      return {
        ...prev,
        questions: prev.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
      }
    })
  }

  const removeQuestionFromCache = (ids: number[]) => {
    const idSet = new Set(ids)
    if (isDemoMode) {
      setDemoQuestions((prev) => prev.filter((q) => !idSet.has(q.id)))
      return
    }
    queryClient.setQueryData<QuestionInbox>(['qa', 'receive', accountId, isDemoMode], (prev) => {
      if (!prev) return prev
      return {
        ...prev,
        questions: prev.questions.filter((q) => !idSet.has(q.id)),
      }
    })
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
      await studioPost('/api/qa/set-current', undefined, {
        params: { id: item.id } satisfies PostApiQaSetCurrentParams,
      })
      setLiveDisplayId(item.id)
    }
    publishQaDisplay(item)
    toast.success('已设为当前投屏提问')
  }

  const handleClearCurrent = async () => {
    if (isDemoMode) {
      setDemoDisplayId(null)
    } else {
      await studioPost('/api/qa/set-current', undefined, {
        params: { id: 0 } satisfies PostApiQaSetCurrentParams,
      })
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
      const updated = unwrapOk(
        await postApiQaReply({ id, message, files }, withAsParam()),
        '回复失败',
      )
      updateQuestionInCache(id, toQuestionItem(updated))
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
        params: { id: item.id, read } satisfies PostApiQaReadParams,
      })
    }
    updateQuestionInCache(item.id, { isReaded: read })
  }

  const handleFavorite = async (item: QAItem, favorite: boolean) => {
    if (!isDemoMode) {
      await studioPost('/api/qa/favorite', undefined, {
        params: { id: item.id, favorite } satisfies PostApiQaFavoriteParams,
      })
    }
    updateQuestionInCache(item.id, { isFavorite: favorite })
  }

  const handlePin = async (item: QAItem, pin: boolean) => {
    if (!isDemoMode) {
      await studioPost('/api/qa/pin', undefined, {
        params: { id: item.id, pin } satisfies PostApiQaPinParams,
      })
    }
    updateQuestionInCache(item.id, { isPinned: pin })
    toast.success(pin ? '已置顶提问' : '已取消置顶')
  }

  const handleSetPublic = async (item: QAItem, isPublic: boolean, force: boolean) => {
    if (!isDemoMode) {
      await studioPost('/api/qa/public', undefined, {
        params: { id: item.id, public: isPublic, force } satisfies PostApiQaPublicParams,
      })
    }
    updateQuestionInCache(item.id, { isPublic })
    toast.success(isPublic ? '已公开到提问页' : '已设为私密')
  }

  const handleUpdateTag = async (item: QAItem, tag: string | null) => {
    if (!isDemoMode) {
      await studioPost('/api/qa/update-tag', undefined, {
        params: { id: item.id, tag: tag ?? '' } satisfies PostApiQaUpdateTagParams,
      })
    }
    updateQuestionInCache(item.id, { tag })
    toast.success(tag ? `已标记话题 #${tag}` : '已清除话题')
  }

  const handleApprove = async (item: QAItem, approve: boolean) => {
    if (!isDemoMode) {
      await studioPost('/api/qa/approve', undefined, {
        params: { id: item.id, approve } satisfies PostApiQaApproveParams,
      })
    }
    updateQuestionInCache(item.id, {
      reviewResult: { isApproved: approve },
    })
    toast.success(approve ? '已恢复至收件箱' : '已移入垃圾站')
  }

  const handleMarkNormal = async (item: QAItem) => {
    if (!isDemoMode) {
      await studioPost('/api/qa/mark-as-normal', undefined, {
        params: { id: item.id } satisfies PostApiQaMarkAsNormalParams,
      })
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
      await studioPost('/api/qa/blacklist-sender', undefined, {
        params: { id: item.id } satisfies PostApiQaBlacklistSenderParams,
      })
      await queryClient.invalidateQueries({ queryKey: ['qa', 'blocked-senders'] })
    }
    removeQuestionFromCache([item.id])
    toast.success('已拉黑发问来源并删除该提问')
  }

  const handleDelete = async (item: QAItem) => {
    if (!isDemoMode) {
      await studioPost('/api/qa/delete', undefined, {
        params: { id: item.id } satisfies PostApiQaDeleteParams,
      })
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
      const { affected, skipped } = await studioPost<ResponseBatchQAOperationResult>(
        '/api/qa/batch',
        { ids, action, tag } satisfies RequestBatchQAOperation,
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['qa', 'receive', accountId, isDemoMode] }),
        queryClient.invalidateQueries({
          queryKey: ['qa', 'current-and-settings', accountId, isDemoMode],
        }),
      ])
      if (skipped) toast.warning(`已批量处理 ${affected} 条提问，跳过 ${skipped} 条`)
      else toast.success(`已批量处理 ${affected} 条提问`)
      return
    }

    const selected = new Set(ids)
    if (action === 'delete') {
      removeQuestionFromCache(ids)
      if (demoDisplayId !== null && selected.has(demoDisplayId)) setDemoDisplayId(null)
    } else {
      const patches = {
        read: { isReaded: true },
        unread: { isReaded: false },
        public: { isPublic: true },
        private: { isPublic: false },
        favorite: { isFavorite: true },
        unfavorite: { isFavorite: false },
        reject: { reviewResult: { isApproved: false } },
        tag: { tag: tag ?? null },
      } satisfies Record<typeof action, Partial<QAItem>>
      const eligible = demoQuestions.filter(
        (q) => selected.has(q.id) && (action !== 'public' || q.senderAllowsPublic !== false),
      )
      const eligibleIds = new Set(eligible.map((q) => q.id))
      setDemoQuestions((prev) =>
        prev.map((q) => (eligibleIds.has(q.id) ? { ...q, ...patches[action] } : q)),
      )
      const skipped = ids.length - eligible.length
      if (skipped) toast.warning(`已批量处理 ${eligible.length} 条提问，跳过 ${skipped} 条`)
      else toast.success(`已批量处理 ${eligible.length} 条提问`)
      return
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
    await studioPost('/api/qa/add-tag', undefined, {
      params: { tag: name } satisfies PostApiQaAddTagParams,
    })
    toast.success(`已添加话题 #${name}`)
    await queryClient.invalidateQueries({ queryKey: ['qa', 'tags'] })
  }

  const handleToggleTagVisible = async (name: string, visiable: boolean) => {
    if (isDemoMode) {
      setDemoTags((prev) => prev.map((t) => (t.name === name ? { ...t, visiable } : t)))
      return
    }
    await studioPost('/api/qa/update-tag-visible', undefined, {
      params: { tag: name, visiable } satisfies PostApiQaUpdateTagVisibleParams,
    })
    await queryClient.invalidateQueries({ queryKey: ['qa', 'tags'] })
  }

  const handleDeleteTag = async (name: string) => {
    if (isDemoMode) {
      setDemoTags((prev) => prev.filter((t) => t.name !== name))
      toast.success(`已删除话题 #${name}`)
      return
    }
    await studioPost('/api/qa/delete-tag', undefined, {
      params: { tag: name } satisfies PostApiQaDeleteTagParams,
    })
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
      const next = await studioPost<ResponseQABlockedSenders>(
        '/api/qa/unblock-bili-uid',
        undefined,
        {
          params: { uid } satisfies PostApiQaUnblockBiliUidParams,
        },
      )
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
      const next = await studioPost<ResponseQABlockedSenders>('/api/qa/clear-blocked-senders')
      queryClient.setQueryData(['qa', 'blocked-senders', accountId, isDemoMode], next)
      toast.success('已清空匿名来源黑名单')
    } finally {
      setUpdatingBlocked(false)
    }
  }

  const handleToggleEmailNotify = async (key: 'recieveQA' | 'recieveQAReply', checked: boolean) => {
    if (savingEmailKey) return
    const current = account?.settings.sendEmail
    const next = {
      recieveQA: current?.recieveQA ?? true,
      recieveQAReply: current?.recieveQAReply ?? true,
      receiveOrder: current?.receiveOrder ?? true,
      [key]: checked,
    }
    setSavingEmailKey(key)
    try {
      await saveAccountSetting('SendEmail', next, isDemoMode)
      patchLocalSettings('sendEmail', next)
      toast.success('邮件通知设置已保存')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '通知设置保存失败')
    } finally {
      setSavingEmailKey(null)
    }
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
            <AssistantTrigger
              label="AI 整理/回复"
              tooltip="让 AI 助手批量查看未回复提问、分类打标或起草回复"
              docked
              entity={{ entityType: 'qa', entityLabel: '提问箱' }}
              prompt="帮我看看提问箱里还有哪些没回复的提问，按主题归类并给我起草回复建议"
            />
            <Button
              variant="outline"
              onClick={() => setShareOpen(true)}
            >
              <Share2 />
              分享提问箱
            </Button>
            <Button
              variant="outline"
              onClick={() => setObsOpen(true)}
            >
              <Tv />
              OBS 组件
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
            onExportCard={setExportQuestion}
            onReply={(item) => {
              setReplyTarget(item)
              setReplyOpen(true)
            }}
            onSetCurrent={(item) => void handleSetCurrent(item)}
            onClearCurrent={() => void handleClearCurrent()}
            onRead={(item, read) => void handleRead(item, read)}
            onFavorite={(item, fav) => void handleFavorite(item, fav)}
            onPin={(item, pin) => void handlePin(item, pin)}
            onSetPublic={(item, isPublic, force) => void handleSetPublic(item, isPublic, force)}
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
            error={sentQuery.error}
            isDemoMode={isDemoMode}
            onSent={(created) => {
              if (isDemoMode) setDemoSentQuestions((previous) => [...previous, created])
              else void sentQuery.refetch()
            }}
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
            receiveQuestionEmail={account?.settings.sendEmail.recieveQA ?? true}
            receiveQuestionReplyEmail={account?.settings.sendEmail.recieveQAReply ?? true}
            savingEmailKey={savingEmailKey}
            onUpdateDraft={updateDraft}
            onSaveDraft={saveDraft}
            onResetDraft={resetDraft}
            onAddTag={handleAddTag}
            onToggleTagVisible={handleToggleTagVisible}
            onDeleteTag={handleDeleteTag}
            onOpenBlockedDialog={() => setBlockedDialogOpen(true)}
            onUnblockUid={handleUnblockUid}
            onClearAnonymousBlocked={handleClearAnonBlocked}
            onToggleEmailNotify={(key, checked) => handleToggleEmailNotify(key, checked)}
          />
        </TabsContent>
      </Tabs>

      <QuestionShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        name={account?.name || 'VTsuru'}
        baseUrl={publicQaBase}
        tags={tags}
      />
      <QuestionObsDialog
        open={obsOpen}
        onOpenChange={setObsOpen}
        sourceUrl={obsDisplayUrl}
        onWorkbench={() => {
          setObsOpen(false)
          void navigate({ to: '/question-display' })
        }}
      />
      <QuestionExportCardDialog
        question={exportQuestion}
        accountName={account?.name || 'VTsuru'}
        onClose={() => setExportQuestion(null)}
      />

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
