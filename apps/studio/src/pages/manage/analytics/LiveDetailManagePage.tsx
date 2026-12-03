import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from '@tanstack/react-router'
import { useRealtimeTopic } from '@vtsuru/api'
import type {
  ExtractLiveFactsRequest,
  FanDetailResponse,
  GetApiBiliRoomEmoticonsParams,
  GetApiLiveGetParams,
  ResolveCandidateFactRequest,
} from '@vtsuru/api/generated'
import {
  EventDataTypes,
  type BiliRoomEmoticonsResult,
  type DanmakuModel,
  type ExtractLiveFactsResponse,
  type LiveEmojiResponse,
  type ResponseLiveDetailModel,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Empty,
  PageHeader,
  Skeleton,
  StatusBadge,
  SurfaceCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import {
  ArrowLeft,
  Check,
  Film,
  Loader2,
  MessageSquare,
  Mic,
  PieChart,
  Sparkles,
  UserRoundSearch,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioGet, studioPost } from '../../../auth/account'
import { useAccount } from '../../../auth/useAccount'
import { DanmakuPanel } from './DanmakuPanel'
import type { EmojiMap } from './danmakuUtils'
import { getDemoLiveDetail } from './demoData'
import { LiveInfoCard } from './LiveInfoCard'
import { LiveOverviewPanel } from './LiveOverviewPanel'
import { LiveReplayPanel } from './LiveReplayPanel'
import { LiveTranscriptPanel } from './LiveTranscriptPanel'
import { formatDurationText } from './utils'

type LiveDetailTab = 'overview' | 'danmaku' | 'transcript' | 'replay'

export function LiveDetailManagePage() {
  const params = useParams({ strict: false }) as { id?: string }
  const liveId = params.id ?? ''
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { account, isDemoMode } = useAccount()

  const [activeTab, setActiveTab] = useState<LiveDetailTab>('overview')
  const [extractDialogOpen, setExtractDialogOpen] = useState(false)
  const [extractingFacts, setExtractingFacts] = useState(false)
  const [extractResult, setExtractResult] = useState<ExtractLiveFactsResponse | null>(null)
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false)

  const detailQueryKey = useMemo(
    () => ['analytics', 'live-detail', liveId, isDemoMode] as const,
    [isDemoMode, liveId],
  )

  const detailQuery = useQuery({
    queryKey: detailQueryKey,
    enabled: Boolean(liveId),
    queryFn: async (): Promise<ResponseLiveDetailModel> => {
      if (isDemoMode || liveId.startsWith('demo-live-')) {
        return getDemoLiveDetail(liveId)
      }
      return studioGet<ResponseLiveDetailModel>('/api/live/get', {
        params: {
          id: liveId,
          useEmoji: true,
          includeDanmakus: true,
        } satisfies GetApiLiveGetParams,
      })
    },
  })

  const roomId = account?.biliRoomId ?? account?.roomId ?? 0

  const emojiQuery = useQuery({
    queryKey: ['analytics', 'live-emojis', roomId, isDemoMode],
    enabled: !isDemoMode,
    staleTime: 30 * 60_000,
    queryFn: async (): Promise<EmojiMap> => {
      const [baseRes, roomRes] = await Promise.allSettled([
        studioGet<LiveEmojiResponse>('/api/vtsuru/client/live-emoji'),
        roomId > 0
          ? studioGet<BiliRoomEmoticonsResult>('/api/bili/room-emoticons', {
              params: { roomId } satisfies GetApiBiliRoomEmoticonsParams,
            })
          : Promise.resolve(null),
      ])
      const map: EmojiMap = {}
      if (baseRes.status === 'fulfilled' && baseRes.value) {
        Object.assign(map, baseRes.value.plain ?? {}, baseRes.value.inline ?? {})
      }
      if (roomRes.status === 'fulfilled' && roomRes.value?.room) {
        Object.assign(map, roomRes.value.room)
      }
      return map
    },
  })

  const liveInfo = detailQuery.data
  const isLiveFinished = liveInfo?.live?.isFinish === true
  const userEventsTopic =
    !isDemoMode && !isLiveFinished && account?.id && account.id > 0
      ? `user:events:${account.id}`
      : null

  useRealtimeTopic(
    userEventsTopic,
    'NewDanmaku',
    (payload) => {
      const event = payload as DanmakuModel
      queryClient.setQueryData<ResponseLiveDetailModel | undefined>(detailQueryKey, (prev) => {
        if (!prev || prev.live.isFinish) return prev
        const nextIncome =
          event.price && event.price > 0
            ? prev.live.totalIncome + event.price
            : prev.live.totalIncome
        const nextDanmakusCount =
          event.type === EventDataTypes.Message
            ? prev.live.danmakusCount + 1
            : prev.live.danmakusCount
        return {
          live: {
            ...prev.live,
            totalIncome: nextIncome,
            danmakusCount: nextDanmakusCount,
          },
          danmakus: [...prev.danmakus, event],
        }
      })
    },
    { enabled: Boolean(userEventsTopic) },
  )

  const handleExtractFanFacts = async () => {
    if (!liveInfo || extractingFacts) return
    setExtractingFacts(true)
    setExtractDialogOpen(true)
    try {
      if (isDemoMode) {
        setExtractResult({
          liveId: liveInfo.live.liveId,
          scannedMessages: liveInfo.danmakus.length,
          newFactsCount: 1,
          items: [
            {
              canonicalOUId: 'ouid-100202',
              uId: 100202,
              fanName: '白雾',
              fact: {
                id: 'demo-fact-1',
                kind: 'likes',
                label: '喜欢的曲风',
                value: '《群青》等日系流行曲',
                evidence: '点一首群青，祝直播顺利！',
                sourceLiveId: liveInfo.live.liveId,
                createdAt: new Date().toISOString(),
              },
            },
          ],
        })
        return
      }
      const data = await studioPost<ExtractLiveFactsResponse>('/api/fan-profile/ai/extract-live', {
        liveId: liveInfo.live.liveId,
      } satisfies ExtractLiveFactsRequest)
      if (data) {
        setExtractResult(data)
        if (data.newFactsCount > 0) {
          toast.success(
            `从本场 ${data.scannedMessages} 条样本中挖掘出 ${data.newFactsCount} 条新线索`,
          )
        } else {
          toast.info(`已扫描 ${data.scannedMessages} 条互动，本场暂无新的个人情报`)
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '情报挖掘失败')
    } finally {
      setExtractingFacts(false)
    }
  }

  const handleResolveExtractedFact = async (ouid: string, factId: string, accept: boolean) => {
    try {
      if (!isDemoMode) {
        await studioPost<FanDetailResponse>('/api/fan-profile/fact/resolve', {
          ouId: ouid,
          factId,
          accept,
        } satisfies ResolveCandidateFactRequest)
      }
      setExtractResult((prev) =>
        prev ? { ...prev, items: prev.items.filter((item) => item.fact.id !== factId) } : prev,
      )
      toast.success(accept ? '已采纳写入粉丝档案' : '已忽略该线索')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败')
    }
  }

  const pageTitle = liveInfo?.live?.title || '直播详情'
  const pageDescription = liveInfo
    ? `场次 ID: ${liveInfo.live.liveId}${
        liveInfo.live.area
          ? ` · ${liveInfo.live.parentArea ? `${liveInfo.live.parentArea} / ` : ''}${liveInfo.live.area}`
          : ''
      }`
    : undefined

  const reviewPromptText = liveInfo
    ? `请帮我复盘这场直播「${liveInfo.live.title || ''}」（liveId=${liveInfo.live.liveId}），时长 ${formatDurationText(liveInfo.live.startAt, liveInfo.live.stopAt, liveInfo.live.isFinish)}，累计弹幕 ${liveInfo.live.danmakusCount} 条，总收益 ¥${liveInfo.live.totalIncome.toFixed(1)}，互动 ${liveInfo.live.interactionCount} 次。请结合弹幕热点与语音转写总结本场亮点与录播时间轴章节。`
    : ''

  return (
    <div className="space-y-4 w-full">
      <PageHeader
        title={pageTitle}
        description={pageDescription}
        badge={
          liveInfo ? (
            <StatusBadge
              tone={isLiveFinished ? 'neutral' : 'danger'}
              pulse={!isLiveFinished}
            >
              {isLiveFinished ? '历史归档' : '实时直播中'}
            </StatusBadge>
          ) : null
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {liveInfo ? (
              <Button
                variant="outline"
                onClick={() => setReviewDialogOpen(true)}
              >
                <Sparkles className="text-brand" />
                AI 复盘本场
              </Button>
            ) : null}

            {liveInfo && (isLiveFinished || isDemoMode) && liveInfo.live.danmakusCount > 0 ? (
              <Button
                variant="outline"
                disabled={extractingFacts}
                onClick={() => void handleExtractFanFacts()}
              >
                {extractingFacts ? <Loader2 className="animate-spin" /> : <Sparkles />}
                AI 提取粉丝档案
              </Button>
            ) : null}

            <Button
              variant="outline"
              onClick={() => void navigate({ to: '/manage/live' })}
            >
              <ArrowLeft />
              返回列表
            </Button>
          </div>
        }
      />

      {detailQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 rounded-lg" />
          <Skeleton className="h-80 rounded-lg" />
        </div>
      ) : liveInfo ? (
        <>
          <LiveInfoCard
            live={liveInfo.live}
            showActions={false}
          />

          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as LiveDetailTab)}
          >
            <TabsList className="flex-wrap">
              <TabsTrigger value="overview">
                <PieChart />
                本场复盘
              </TabsTrigger>
              <TabsTrigger value="danmaku">
                <MessageSquare />
                弹幕互动
              </TabsTrigger>
              <TabsTrigger value="transcript">
                <Mic />
                语音转写
              </TabsTrigger>
              <TabsTrigger value="replay">
                <Film />
                录播与空降
              </TabsTrigger>
            </TabsList>

            <TabsContent
              value="overview"
              className="pt-2"
            >
              <LiveOverviewPanel
                live={liveInfo.live}
                danmakus={liveInfo.danmakus ?? []}
                isDemoMode={isDemoMode}
              />
            </TabsContent>

            <TabsContent
              value="danmaku"
              className="pt-2"
            >
              <DanmakuPanel
                currentLive={liveInfo.live}
                danmakus={liveInfo.danmakus ?? []}
                emojiMap={emojiQuery.data ?? {}}
                account={account}
              />
            </TabsContent>

            <TabsContent
              value="transcript"
              className="pt-2"
            >
              <LiveTranscriptPanel
                liveId={liveInfo.live.liveId}
                enabled={activeTab === 'transcript'}
                isDemoMode={isDemoMode}
              />
            </TabsContent>

            <TabsContent
              value="replay"
              className="pt-2"
            >
              <LiveReplayPanel
                liveId={liveInfo.live.liveId}
                isDemoMode={isDemoMode}
              />
            </TabsContent>
          </Tabs>
        </>
      ) : (
        <SurfaceCard
          padding="lg"
          className="flex-col-center gap-3 py-12"
        >
          <Empty description="未找到对应场次的直播数据" />
          <Button
            variant="brand"
            onClick={() => void detailQuery.refetch()}
          >
            重新加载
          </Button>
        </SurfaceCard>
      )}

      <Dialog
        open={reviewDialogOpen}
        onOpenChange={setReviewDialogOpen}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-1.5">
              <Sparkles className="size-4 text-brand" />
              本场直播复盘摘要
            </DialogTitle>
            <DialogDescription>
              已为您整理本场直播的核心统计摘要与复盘提示词，可一键复制用于 AI 复盘与录播时间轴整理。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <SurfaceCard
              padding="sm"
              variant="muted"
              className="leading-relaxed text-foreground"
            >
              {reviewPromptText}
            </SurfaceCard>
            <div className="flex items-center justify-end gap-2">
              <CopyButton
                text={reviewPromptText}
                label="复制复盘提示词"
                toastMessage="复盘提示词已复制"
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={extractDialogOpen}
        onOpenChange={setExtractDialogOpen}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-1.5">
              <Sparkles className="size-4 text-primary" />
              本场 AI 粉丝情报挖掘
            </DialogTitle>
            <DialogDescription>
              自动扫描本场
              SC、高价值互动与长弹幕，提取粉丝生日、考试、职业、喜好等候选事实；采纳后写入对应粉丝档案。
            </DialogDescription>
          </DialogHeader>

          {extractingFacts ? (
            <div className="py-8 flex-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              正在分析本场互动记录…
            </div>
          ) : extractResult ? (
            <div className="space-y-2.5 max-h-96 overflow-y-auto scrollbar-thin">
              <div className="text-[11px] text-muted-foreground tabular-nums">
                已扫描 {extractResult.scannedMessages} 条样本，待审核线索{' '}
                {extractResult.items.length} 条
              </div>

              {extractResult.items.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted-foreground">暂无待审核线索</div>
              ) : (
                extractResult.items.map((item) => (
                  <div
                    key={item.fact.id}
                    className="rounded-md border border-border bg-card p-2.5 space-y-1.5"
                  >
                    <div className="flex-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-semibold truncate">{item.fanName}</span>
                        <Badge
                          variant="outline"
                          size="xs"
                        >
                          {item.fact.label}
                        </Badge>
                        <span className="text-xs text-foreground truncate">{item.fact.value}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={() =>
                            void navigate({
                              to: '/manage/fans',
                              search: { ouid: item.canonicalOUId } as never,
                            })
                          }
                        >
                          <UserRoundSearch />
                        </Button>
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() =>
                            void handleResolveExtractedFact(item.canonicalOUId, item.fact.id, true)
                          }
                        >
                          <Check />
                          采纳
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          className="text-muted-foreground"
                          onClick={() =>
                            void handleResolveExtractedFact(item.canonicalOUId, item.fact.id, false)
                          }
                        >
                          忽略
                        </Button>
                      </div>
                    </div>
                    {item.fact.evidence ? (
                      <p className="text-[11px] text-muted-foreground break-words">
                        「{item.fact.evidence}」
                      </p>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
