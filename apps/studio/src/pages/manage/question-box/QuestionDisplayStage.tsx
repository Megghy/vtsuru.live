import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import {
  unwrapOk,
  getDefaultApiEndpoints,
  getDefaultRealtimeBus,
  useSettingDraft,
} from '@vtsuru/api'
import type {
  GetApiQaGetCurrentAndSettingsParams,
  GetApiQaGetTagsParams,
  PostApiQaFavoriteParams,
  PostApiQaReadParams,
  PostApiQaSetCurrentParams,
  ResponseCurrentQuestionAndSettingModel,
  TempResponseRecievedQuestions,
} from '@vtsuru/api/generated'
import { postApiQaReply } from '@vtsuru/api/generated/qa'
import {
  Badge,
  Button,
  Checkbox,
  CopyButton,
  Separator,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SimpleTooltip,
  Spin,
  toast,
} from '@vtsuru/ui'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  Heart,
  Image as ImageIcon,
  MessageSquareReply,
  PanelLeft,
  PanelLeftClose,
  PanelRight,
  PanelRightClose,
  Shuffle,
  Undo2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { saveAccountSetting, studioGet, studioPost, withAsParam } from '../../../auth/account'
import { useAccount } from '../../../auth/useAccount'
import { buildObsUrl } from '../_helpers'
import { QuestionReplyDialog } from './QuestionBoxDialogs'
import { QuestionDisplayQueuePanel } from './QuestionDisplayQueuePanel'
import { QuestionDisplaySettingsPanel } from './QuestionDisplaySettingsPanel'
import {
  createDemoReceiveQuestions,
  DEMO_QA_TAGS,
  formatColorWithOpacity,
  getQuestionSenderLabel,
  normalizeQuestionDisplaySetting,
  type FullQuestionDisplaySetting,
  type QAItem,
  type QATagInfo,
  toQuestionItem,
  type QuestionInbox,
} from './types'

const STORAGE_CARD_SIZE = 'vtsuru:studio:qa-display:card-size'
const STORAGE_PLAYLIST = 'vtsuru:studio:qa-display:playlist'

function readCardSize(): { width: number; height: number } {
  if (typeof localStorage === 'undefined') return { width: 720, height: 480 }
  try {
    const raw = localStorage.getItem(STORAGE_CARD_SIZE)
    if (!raw) return { width: 720, height: 480 }
    const parsed = JSON.parse(raw) as { width?: number; height?: number }
    return {
      width: Math.max(240, Math.min(3840, Number(parsed.width) || 720)),
      height: Math.max(180, Math.min(2160, Number(parsed.height) || 480)),
    }
  } catch {
    return { width: 720, height: 480 }
  }
}

function readPlaylist(): number[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_PLAYLIST)
    if (!raw) return []
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr.filter((n): n is number => typeof n === 'number') : []
  } catch {
    return []
  }
}

export default function QuestionDisplayPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const accountId = account?.id

  const [demoQuestions, setDemoQuestions] = useState<QAItem[]>(createDemoReceiveQuestions)
  const [selectedDisplayId, setDisplayId] = useState<number | null | undefined>(undefined)

  const [queueCollapsed, setQueueCollapsed] = useState(false)
  const [settingsCollapsed, setSettingsCollapsed] = useState(false)
  const [mobileQueueOpen, setMobileQueueOpen] = useState(false)
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false)

  const [searchKeyword, setSearchKeyword] = useState('')
  const [filterTag, setFilterTag] = useState('all')
  const [onlyUnread, setOnlyUnread] = useState(false)
  const [onlyFavorite, setOnlyFavorite] = useState(false)
  const [onlyUnreplied, setOnlyUnreplied] = useState(false)
  const [onlyPlaylist, setOnlyPlaylist] = useState(false)
  const [playlistIds, setPlaylistIds] = useState<number[]>(readPlaylist)

  const [autoMarkRead, setAutoMarkRead] = useState(false)
  const [syncImagePreview, setSyncImagePreview] = useState(true)
  const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null)
  const [cardSize, setCardSize] = useState(readCardSize)
  const [replyOpen, setReplyOpen] = useState(false)

  const stageViewportRef = useRef<HTMLDivElement | null>(null)
  const cardBodyRef = useRef<HTMLDivElement | null>(null)
  const lastScrollPublishRef = useRef(0)
  const [viewportSize, setViewportSize] = useState({ width: 720, height: 500 })

  useEffect(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_CARD_SIZE, JSON.stringify(cardSize))
    }
  }, [cardSize])

  useEffect(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_PLAYLIST, JSON.stringify(playlistIds))
    }
  }, [playlistIds])

  useEffect(() => {
    const el = stageViewportRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect) setViewportSize({ width: rect.width, height: rect.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const receiveQuery = useQuery({
    queryKey: ['qa', 'receive', accountId, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return { questions: demoQuestions, reviewCount: 0 }
      const resp = await studioGet<TempResponseRecievedQuestions>('/api/qa/get-receive')
      return { questions: resp.questions.map(toQuestionItem), reviewCount: resp.reviewCount }
    },
    enabled: Boolean(accountId || isDemoMode),
    staleTime: 20_000,
  })

  const tagsQuery = useQuery({
    queryKey: ['qa', 'tags', accountId, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return DEMO_QA_TAGS
      if (!accountId) return []
      const list = await studioGet<QATagInfo[]>('/api/qa/get-tags', {
        params: { id: String(accountId) } satisfies GetApiQaGetTagsParams,
      })
      return Array.isArray(list) ? list : []
    },
    enabled: Boolean(accountId || isDemoMode),
    staleTime: 60_000,
  })

  // 加载当前正在投屏的提问 ID
  const currentQuery = useQuery({
    queryKey: ['qa', 'current-and-settings', accountId, isDemoMode],
    queryFn: async () => {
      return studioGet<ResponseCurrentQuestionAndSettingModel>('/api/qa/get-current-and-settings', {
        params: { id: accountId ?? 0 } satisfies GetApiQaGetCurrentAndSettingsParams,
      })
    },
    enabled: Boolean(accountId && !isDemoMode),
    staleTime: 10_000,
  })

  const displayId =
    selectedDisplayId !== undefined
      ? selectedDisplayId
      : isDemoMode
        ? 1
        : (currentQuery.data?.question?.id ?? null)

  const questions = useMemo(
    () => (isDemoMode ? demoQuestions : (receiveQuery.data?.questions ?? [])),
    [demoQuestions, isDemoMode, receiveQuery.data],
  )
  const tags = isDemoMode ? DEMO_QA_TAGS : (tagsQuery.data ?? [])

  const filteredQuestions = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase()
    const base = questions.filter((item) => {
      if (item.reviewResult && item.reviewResult.isApproved === false) return false
      if (onlyFavorite && !item.isFavorite) return false
      if (onlyUnread && item.isReaded) return false
      if (onlyUnreplied && item.answer) return false
      if (filterTag !== 'all' && item.tag !== filterTag) return false
      if (!kw) return true
      return (
        item.question.message.toLowerCase().includes(kw) ||
        getQuestionSenderLabel(item).toLowerCase().includes(kw)
      )
    })

    if (onlyPlaylist) {
      const orderMap = new Map(playlistIds.map((id, idx) => [id, idx]))
      return base
        .filter((item) => orderMap.has(item.id))
        .toSorted((a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0))
    }

    return base.toSorted(
      (a, b) =>
        Number(b.isPinned) - Number(a.isPinned) ||
        Number(Boolean(a.isReaded)) - Number(Boolean(b.isReaded)) ||
        b.sendAt - a.sendAt,
    )
  }, [
    filterTag,
    onlyFavorite,
    onlyPlaylist,
    onlyUnreplied,
    onlyUnread,
    playlistIds,
    questions,
    searchKeyword,
  ])

  const displayQuestion = useMemo(
    () => questions.find((q) => q.id === displayId) ?? null,
    [displayId, questions],
  )

  const { draft, isDirty, isSaving, updateDraft, resetDraft, saveDraft } =
    useSettingDraft<FullQuestionDisplaySetting>({
      source: normalizeQuestionDisplaySetting(account?.settings.questionDisplay),
      normalize: normalizeQuestionDisplaySetting,
      onSave: async (normalized) => {
        await saveAccountSetting('QuestionDisplay', normalized, isDemoMode)
        patchLocalSettings('questionDisplay', normalized)
        toast.success('投屏样式设置已保存并同步')
        return true
      },
    })

  const obsUrl = buildObsUrl('/obs/question-display', {
    id: account?.id || 10001,
    token: account?.token || undefined,
  })

  const qaTopic = accountId && !isDemoMode ? `obs:display:qa:${accountId}` : null

  const publishRealtimeEvent = useCallback(
    (eventName: string, payload: unknown) => {
      if (qaTopic) {
        void getDefaultRealtimeBus()
          .publish(qaTopic, eventName, payload)
          .catch(() => {})
      }
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('vtsuru:obs:question-display')
        bc.postMessage({ eventName, payload })
        bc.close()
      }
    },
    [qaTopic],
  )

  const updateLocalQuestion = useCallback(
    (id: number, patch: Partial<QAItem>) => {
      if (isDemoMode) {
        setDemoQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)))
        return
      }
      queryClient.setQueryData<QuestionInbox>(['qa', 'receive', accountId, isDemoMode], (prev) => {
        if (!prev?.questions) return prev
        return {
          ...prev,
          questions: prev.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
        }
      })
    },
    [accountId, isDemoMode, queryClient],
  )

  const handleRead = useCallback(
    async (item: QAItem, read: boolean) => {
      if (!isDemoMode) {
        await studioPost('/api/qa/read', undefined, {
          params: { id: item.id, read } satisfies PostApiQaReadParams,
        })
      }
      updateLocalQuestion(item.id, { isReaded: read })
    },
    [isDemoMode, updateLocalQuestion],
  )

  const handleFavorite = useCallback(
    async (item: QAItem, fav: boolean) => {
      if (!isDemoMode) {
        await studioPost('/api/qa/favorite', undefined, {
          params: { id: item.id, favorite: fav } satisfies PostApiQaFavoriteParams,
        })
      }
      updateLocalQuestion(item.id, { isFavorite: fav })
    },
    [isDemoMode, updateLocalQuestion],
  )

  const showQuestion = useCallback(
    async (item: QAItem) => {
      setDisplayId(item.id)
      setActiveImageIndex(null)
      if (!isDemoMode) {
        await studioPost('/api/qa/set-current', undefined, {
          params: { id: item.id } satisfies PostApiQaSetCurrentParams,
        }).catch(() => {})
      }
      publishRealtimeEvent('SetCurrent', item)
      if (autoMarkRead && !item.isReaded) {
        void handleRead(item, true)
      }
      setMobileQueueOpen(false)
    },
    [autoMarkRead, handleRead, isDemoMode, publishRealtimeEvent],
  )

  const clearCurrentQuestion = useCallback(async () => {
    setDisplayId(null)
    setActiveImageIndex(null)
    if (!isDemoMode) {
      await studioPost('/api/qa/set-current', undefined, {
        params: { id: 0 } satisfies PostApiQaSetCurrentParams,
      }).catch(() => {})
    }
    publishRealtimeEvent('SetCurrent', null)
  }, [isDemoMode, publishRealtimeEvent])

  const stepAdjacent = useCallback(
    (delta: -1 | 1) => {
      if (filteredQuestions.length === 0) return
      const idx = displayId ? filteredQuestions.findIndex((q) => q.id === displayId) : -1
      const targetIdx =
        idx === -1
          ? delta > 0
            ? 0
            : filteredQuestions.length - 1
          : (idx + delta + filteredQuestions.length) % filteredQuestions.length
      const target = filteredQuestions[targetIdx]
      if (target) void showQuestion(target)
    },
    [displayId, filteredQuestions, showQuestion],
  )

  const nextUnread = useCallback(() => {
    if (filteredQuestions.length === 0) return
    const idx = displayId ? filteredQuestions.findIndex((q) => q.id === displayId) : -1
    const start = idx >= 0 ? idx : -1
    const ordered = [
      ...filteredQuestions.slice(start + 1),
      ...filteredQuestions.slice(0, Math.max(0, start + 1)),
    ]
    const target = ordered.find((q) => !q.isReaded && q.id !== displayId)
    if (target) {
      void showQuestion(target)
    } else {
      toast.info('当前筛选范围内没有更多未读提问')
    }
  }, [displayId, filteredQuestions, showQuestion])

  const randomQuestion = useCallback(() => {
    const pool = filteredQuestions.filter((q) => q.id !== displayId)
    const candidates = pool.length > 0 ? pool : filteredQuestions
    if (candidates.length === 0) {
      toast.info('当前筛选范围内没有可抽取的提问')
      return
    }
    const picked = candidates[Math.floor(Math.random() * candidates.length)]
    if (picked) void showQuestion(picked)
  }, [displayId, filteredQuestions, showQuestion])

  const currentImages = useMemo(
    () =>
      (displayQuestion?.questionImages ?? [])
        .filter((img) => Boolean(img.path))
        .map((img) => ({
          ...img,
          resolvedPath: getDefaultApiEndpoints().resolveFileUrl(img.path),
        })),
    [displayQuestion?.questionImages],
  )

  const setActiveImageSynced = useCallback(
    (index: number | null) => {
      setActiveImageIndex(index)
      if (!syncImagePreview) return
      const img = index !== null ? currentImages[index] : null
      publishRealtimeEvent('ImagePreview', {
        questionId: displayQuestion?.id ?? null,
        index,
        url: img?.resolvedPath ?? null,
        open: index !== null,
      })
    },
    [currentImages, displayQuestion?.id, publishRealtimeEvent, syncImagePreview],
  )

  // 键盘快捷键
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (replyOpen) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        if (isDirty && !isSaving) void saveDraft()
        return
      }
      if (activeImageIndex !== null) {
        if (event.key === 'Escape') {
          event.preventDefault()
          setActiveImageSynced(null)
          return
        }
        if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && currentImages.length > 1) {
          event.preventDefault()
          const delta = event.key === 'ArrowRight' ? 1 : -1
          setActiveImageSynced(
            (activeImageIndex + delta + currentImages.length) % currentImages.length,
          )
          return
        }
      }
      if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'k') {
        event.preventDefault()
        stepAdjacent(-1)
      } else if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'j') {
        event.preventDefault()
        stepAdjacent(1)
      } else if (event.key.toLowerCase() === 'n') {
        event.preventDefault()
        nextUnread()
      } else if (event.key.toLowerCase() === 'x') {
        event.preventDefault()
        randomQuestion()
      } else if (event.key === 'Escape') {
        event.preventDefault()
        void clearCurrentQuestion()
      } else if (event.key === ' ' || event.code === 'Space') {
        event.preventDefault()
        if (displayQuestion) {
          void clearCurrentQuestion()
        } else if (filteredQuestions[0]) {
          void showQuestion(filteredQuestions[0])
        }
      } else if (event.key.toLowerCase() === 'r' && displayQuestion) {
        event.preventDefault()
        void handleRead(displayQuestion, !displayQuestion.isReaded)
      } else if (event.key.toLowerCase() === 'f' && displayQuestion) {
        event.preventDefault()
        void handleFavorite(displayQuestion, !displayQuestion.isFavorite)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    activeImageIndex,
    clearCurrentQuestion,
    currentImages.length,
    displayQuestion,
    filteredQuestions,
    handleFavorite,
    handleRead,
    isDirty,
    isSaving,
    nextUnread,
    randomQuestion,
    replyOpen,
    saveDraft,
    setActiveImageSynced,
    showQuestion,
    stepAdjacent,
  ])

  const autoFitScale = Math.max(
    0.15,
    Math.min(
      1,
      Math.min(
        Math.max(120, viewportSize.width - 40) / Math.max(100, cardSize.width),
        Math.max(120, viewportSize.height - 40) / Math.max(100, cardSize.height),
      ),
    ),
  )

  const handleSubmitReply = async (id: number, message: string, files: File[]) => {
    if (isDemoMode) {
      updateLocalQuestion(id, {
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
    updateLocalQuestion(id, toQuestionItem(updated))
    toast.success('回复已保存')
    return true
  }

  const queueContent = (
    <QuestionDisplayQueuePanel
      filteredQuestions={filteredQuestions}
      tags={tags}
      displayId={displayId}
      isFetching={receiveQuery.isFetching}
      searchKeyword={searchKeyword}
      filterTag={filterTag}
      onlyUnread={onlyUnread}
      onlyFavorite={onlyFavorite}
      onlyUnreplied={onlyUnreplied}
      onlyPlaylist={onlyPlaylist}
      playlistIds={playlistIds}
      onRefresh={() => void receiveQuery.refetch()}
      onSearchKeywordChange={setSearchKeyword}
      onFilterTagChange={setFilterTag}
      onOnlyUnreadChange={setOnlyUnread}
      onOnlyFavoriteChange={setOnlyFavorite}
      onOnlyUnrepliedChange={setOnlyUnreplied}
      onToggleOnlyPlaylist={() => setOnlyPlaylist((v) => !v)}
      onClearPlaylist={() => {
        setPlaylistIds([])
        setOnlyPlaylist(false)
      }}
      onTogglePlaylistItem={(id) =>
        setPlaylistIds((prev) =>
          prev.includes(id) ? prev.filter((existing) => existing !== id) : [...prev, id],
        )
      }
      onSelectQuestion={(item) => void showQuestion(item)}
      onClearCurrent={() => void clearCurrentQuestion()}
      onToggleFavorite={(item) => void handleFavorite(item, !item.isFavorite)}
    />
  )

  const settingsContent = (
    <QuestionDisplaySettingsPanel
      draft={draft}
      isDirty={isDirty}
      isSaving={isSaving}
      obsUrl={obsUrl}
      cardSize={cardSize}
      syncImagePreview={syncImagePreview}
      onUpdateDraft={updateDraft}
      onSaveDraft={saveDraft}
      onResetDraft={resetDraft}
      onCardSizeChange={setCardSize}
      onSyncImagePreviewChange={setSyncImagePreview}
    />
  )

  const shadowCss =
    draft.shadow === 2
      ? '0 16px 48px rgb(0 0 0 / 35%)'
      : draft.shadow === 1
        ? '0 8px 24px rgb(0 0 0 / 18%)'
        : 'none'
  const textShadowCss =
    draft.textShadow === 2
      ? '0 2px 8px rgb(0 0 0 / 55%), 0 0 1px rgb(0 0 0 / 45%)'
      : draft.textShadow === 1
        ? '0 1px 3px rgb(0 0 0 / 40%)'
        : 'none'
  const textAlignCss = draft.align === 2 ? 'right' : draft.align === 1 ? 'center' : 'left'
  const justifyCss =
    draft.verticalAlign === 2 ? 'flex-end' : draft.verticalAlign === 1 ? 'center' : 'flex-start'

  return (
    <div className="flex w-full h-dvh min-h-0 overflow-hidden bg-background text-foreground">
      {/* 桌面端左栏队列 */}
      {!queueCollapsed ? (
        <aside className="hidden lg:block w-80 shrink-0 h-full min-h-0 border-r border-border">
          {queueContent}
        </aside>
      ) : null}

      {/* 中央投屏舞台 */}
      <section className="flex-1 grid grid-rows-[auto_minmax(0,1fr)_auto] min-w-0 min-h-0">
        <header className="flex-between min-h-14 px-3.5 gap-2 bg-card border-b border-border flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <SimpleTooltip content="返回提问箱管理">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="返回提问箱管理"
                onClick={() => void navigate({ to: '/manage/question-box' })}
              >
                <ArrowLeft className="size-4" />
              </Button>
            </SimpleTooltip>
            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden lg:inline-flex"
              aria-label="折叠或展开左侧队列"
              onClick={() => setQueueCollapsed((c) => !c)}
            >
              {queueCollapsed ? (
                <PanelLeft className="size-4" />
              ) : (
                <PanelLeftClose className="size-4" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              aria-label="打开提问队列"
              onClick={() => setMobileQueueOpen(true)}
            >
              <PanelLeft className="size-4" />
            </Button>
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">独立投屏控制台</div>
              <div className="text-[11px] text-muted-foreground font-mono tabular-nums">
                {cardSize.width} × {cardSize.height} ({Math.round(autoFitScale * 100)}%)
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {currentImages.length > 0 ? (
              activeImageIndex !== null ? (
                <Button
                  size="xs"
                  variant="brand"
                  onClick={() => setActiveImageSynced(null)}
                >
                  <ImageIcon className="size-3.5" />
                  附图放大中 {activeImageIndex + 1}/{currentImages.length}
                  <X className="size-3" />
                </Button>
              ) : (
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => setActiveImageSynced(0)}
                >
                  <ImageIcon className="size-3.5" />
                  放大附图 ({currentImages.length})
                </Button>
              )
            ) : null}

            <CopyButton
              text={obsUrl}
              label="复制 OBS 链接"
              toastMessage="OBS 投屏链接已复制"
            />
            <Button
              variant="outline"
              onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              预览 OBS
            </Button>
            <Badge variant={displayQuestion ? 'brand' : 'secondary'}>
              {displayQuestion ? '正在投屏' : '画面已清空'}
            </Badge>
            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden lg:inline-flex"
              aria-label="折叠或展开右侧设置"
              onClick={() => setSettingsCollapsed((c) => !c)}
            >
              {settingsCollapsed ? (
                <PanelRight className="size-4" />
              ) : (
                <PanelRightClose className="size-4" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              aria-label="打开展示设置"
              onClick={() => setMobileSettingsOpen(true)}
            >
              <PanelRight className="size-4" />
            </Button>
          </div>
        </header>

        {/* 中央画布视口 */}
        <div
          ref={stageViewportRef}
          className="relative flex-1 min-h-0 p-5 flex-center overflow-hidden bg-muted/25"
        >
          {receiveQuery.isLoading && !isDemoMode ? (
            <Spin label="正在加载提问箱数据..." />
          ) : (
            <div
              className="relative flex-center"
              style={{
                width: `${Math.round(cardSize.width * autoFitScale)}px`,
                height: `${Math.round(cardSize.height * autoFitScale)}px`,
              }}
            >
              <div
                className="relative origin-center flex flex-col overflow-hidden transition-all duration-150"
                style={{
                  width: `${cardSize.width}px`,
                  height: `${cardSize.height}px`,
                  transform: `scale(${autoFitScale})`,
                  background: formatColorWithOpacity(
                    draft.backgroundColor,
                    draft.backgroundOpacity,
                  ),
                  borderColor: draft.borderWidth ? `#${draft.borderColor}` : 'transparent',
                  borderWidth: `${draft.borderWidth}px`,
                  borderStyle: 'solid',
                  borderRadius: `${draft.borderRadius}px`,
                  padding: `${draft.contentPadding}px`,
                  boxShadow: shadowCss,
                  color: `#${draft.fontColor}`,
                }}
              >
                {displayQuestion ? (
                  <>
                    {draft.showUserName ? (
                      <div
                        className="shrink-0 pb-2.5 mb-3 border-b border-current/20 truncate"
                        style={{
                          color: `#${draft.nameFontColor}`,
                          fontSize: `${draft.nameFontSize}px`,
                          fontWeight: draft.nameFontWeight,
                          fontFamily: draft.nameFont || undefined,
                          textAlign: textAlignCss,
                          textShadow: textShadowCss,
                        }}
                      >
                        {getQuestionSenderLabel(displayQuestion)}
                      </div>
                    ) : null}

                    <div
                      ref={cardBodyRef}
                      onScroll={() => {
                        const el = cardBodyRef.current
                        if (!el || !draft.syncScroll) return
                        const now = Date.now()
                        if (now - lastScrollPublishRef.current < 100) return
                        lastScrollPublishRef.current = now
                        const range = el.scrollHeight - el.clientHeight
                        publishRealtimeEvent('Scroll', {
                          ratio: range > 0 ? el.scrollTop / range : 0,
                        })
                      }}
                      className="flex-1 min-h-0 overflow-y-auto scrollbar-thin flex flex-col gap-3"
                      style={{
                        justifyContent: justifyCss,
                        fontSize: `${draft.fontSize}px`,
                        fontWeight: draft.fontWeight,
                        fontFamily: draft.font || undefined,
                        lineHeight: draft.lineHeight,
                        textAlign: textAlignCss,
                        textShadow: textShadowCss,
                      }}
                    >
                      <div className="whitespace-pre-wrap break-words">
                        {displayQuestion.question.message}
                      </div>

                      {draft.showImage && currentImages.length > 0 ? (
                        <div className="flex flex-wrap gap-2.5 pt-1">
                          {currentImages.map((img, idx) => (
                            <Button
                              key={`${displayQuestion.id}-stage-img-${img.id ?? img.resolvedPath}`}
                              variant="ghost"
                              className="h-auto p-0 rounded-lg overflow-hidden"
                              onClick={() => setActiveImageSynced(idx)}
                            >
                              <img
                                src={img.resolvedPath}
                                alt={img.name ?? '提问附图'}
                                className="max-w-full rounded-lg object-contain"
                                style={{ maxHeight: `${draft.imageMaxHeight}px` }}
                              />
                            </Button>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    {draft.showBrand ? (
                      <div className="shrink-0 pt-2 text-right text-[11px] opacity-40 select-none">
                        vtsuru.live
                      </div>
                    ) : null}

                    {activeImageIndex !== null && currentImages[activeImageIndex] ? (
                      <div className="absolute inset-0 z-20 flex-center bg-slate-950/85 p-5 backdrop-blur-sm">
                        <img
                          src={currentImages[activeImageIndex]!.resolvedPath}
                          alt="附图同步放大"
                          className="max-h-full max-w-full rounded-lg object-contain"
                        />
                        <Button
                          size="icon-sm"
                          variant="secondary"
                          className="absolute top-3 right-3 rounded-full"
                          aria-label="关闭同步大图"
                          onClick={() => setActiveImageSynced(null)}
                        >
                          <X className="size-4" />
                        </Button>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <div className="flex-1 flex-center opacity-60 text-sm">
                    当前画面已清空，点击左侧列表或下方按钮开始投屏
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 底部播控工具栏 */}
        <footer className="flex-between gap-2 flex-wrap p-3 bg-card border-t border-border text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <SimpleTooltip content="上一条 (← / K)">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="上一条"
                onClick={() => stepAdjacent(-1)}
              >
                <ArrowLeft className="size-4" />
              </Button>
            </SimpleTooltip>
            <Button
              variant="outline"
              className="text-destructive"
              disabled={!displayQuestion}
              onClick={() => void clearCurrentQuestion()}
            >
              <X className="size-3.5" />
              清屏 (Space)
            </Button>
            <Button
              variant="brand"
              onClick={nextUnread}
            >
              下一条未读 (N)
              <ArrowRight className="size-3.5" />
            </Button>
            <SimpleTooltip content="下一条 (→ / J)">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="下一条"
                onClick={() => stepAdjacent(1)}
              >
                <ArrowRight className="size-4" />
              </Button>
            </SimpleTooltip>
            <Button
              variant="outline"
              disabled={filteredQuestions.length === 0}
              onClick={randomQuestion}
            >
              <Shuffle className="size-3.5" />
              随机抽题 (X)
            </Button>
            <Separator
              orientation="vertical"
              className="h-4 mx-0.5 hidden sm:block"
            />
            <Button
              variant="outline"
              disabled={!displayQuestion}
              onClick={() =>
                displayQuestion && void handleRead(displayQuestion, !displayQuestion.isReaded)
              }
            >
              {displayQuestion?.isReaded ? (
                <Undo2 className="size-3.5 text-amber-500" />
              ) : (
                <Check className="size-3.5" />
              )}
              {displayQuestion?.isReaded ? '退回未读 (R)' : '标已读 (R)'}
            </Button>
            <Button
              variant="outline"
              disabled={!displayQuestion}
              onClick={() =>
                displayQuestion && void handleFavorite(displayQuestion, !displayQuestion.isFavorite)
              }
            >
              <Heart
                className={`size-3.5 ${displayQuestion?.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`}
              />
              {displayQuestion?.isFavorite ? '已收藏 (F)' : '收藏 (F)'}
            </Button>
            <Button
              variant="outline"
              disabled={!displayQuestion}
              onClick={() => setReplyOpen(true)}
            >
              <MessageSquareReply className="size-3.5" />
              {displayQuestion?.answer ? '修改回复' : '快捷回复'}
            </Button>
          </div>

          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <Checkbox
              checked={autoMarkRead}
              onCheckedChange={(v) => setAutoMarkRead(Boolean(v))}
            />
            <span>展示自动已读</span>
          </label>
        </footer>
      </section>

      {/* 桌面端右栏设置 */}
      {!settingsCollapsed ? (
        <aside className="hidden lg:block w-80 shrink-0 h-full min-h-0 border-l border-border">
          {settingsContent}
        </aside>
      ) : null}

      <Sheet
        open={mobileQueueOpen}
        onOpenChange={setMobileQueueOpen}
      >
        <SheetContent
          side="left"
          className="p-0 w-80 max-w-[88vw]"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>提问队列</SheetTitle>
          </SheetHeader>
          {queueContent}
        </SheetContent>
      </Sheet>

      <Sheet
        open={mobileSettingsOpen}
        onOpenChange={setMobileSettingsOpen}
      >
        <SheetContent
          side="right"
          className="p-0 w-80 max-w-[90vw]"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>投屏样式设置</SheetTitle>
          </SheetHeader>
          {settingsContent}
        </SheetContent>
      </Sheet>

      <QuestionReplyDialog
        open={replyOpen}
        onOpenChange={setReplyOpen}
        question={displayQuestion}
        saving={false}
        onSubmit={handleSubmitReply}
      />
    </div>
  )
}
