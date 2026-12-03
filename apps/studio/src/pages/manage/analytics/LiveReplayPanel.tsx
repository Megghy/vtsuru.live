import { useQuery } from '@tanstack/react-query'
import type {
  GetApiLiveReplayChaptersParams,
  GetApiLiveReplayMatchParams,
  GetApiLiveReplayParams,
  RequestSaveLiveReplay,
  ResponseLiveReplayInfo,
  ResponseLiveReplayMatchCandidate,
  ResponseLiveTimelineChapter,
  ResponseLiveTimelineChapters,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  CopyButton,
  Empty,
  FormField,
  Input,
  NumberField,
  SurfaceCard,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { ExternalLink, Film, Link2, Loader2, Sparkles, Wand2 } from 'lucide-react'
import { useState } from 'react'

import { studioGet, studioPost } from '../../../auth/account'
import { DEMO_REPLAY_CANDIDATES, DEMO_REPLAY_CHAPTERS, DEMO_REPLAY_INFO } from './demoData'

export interface LiveReplayPanelProps {
  liveId: string
  isDemoMode: boolean
}

export function LiveReplayPanel({ liveId, isDemoMode }: LiveReplayPanelProps) {
  const [replayBvid, setReplayBvid] = useState<string | null>(null)
  const [replayAid, setReplayAid] = useState<number | null>(null)
  const [replayTitle, setReplayTitle] = useState<string | null>(null)
  const [replayOffsetSeconds, setReplayOffsetSeconds] = useState<number | null>(null)

  const [saving, setSaving] = useState(false)
  const [matching, setMatching] = useState(false)
  const [candidates, setCandidates] = useState<ResponseLiveReplayMatchCandidate[]>([])

  const [generating, setGenerating] = useState(false)
  const [chapters, setChapters] = useState<ResponseLiveTimelineChapter[]>([])
  const [commentDraft, setCommentDraft] = useState('')

  const replayQuery = useQuery({
    queryKey: ['analytics', 'live-replay', liveId, isDemoMode],
    enabled: Boolean(liveId),
    queryFn: async (): Promise<ResponseLiveReplayInfo | null> => {
      if (isDemoMode) return DEMO_REPLAY_INFO
      try {
        return await studioGet<ResponseLiveReplayInfo>('/api/live/replay', {
          params: { liveId } satisfies GetApiLiveReplayParams,
        })
      } catch {
        return null
      }
    },
  })

  const effectiveBvid = replayBvid ?? replayQuery.data?.replayBvid ?? ''
  const effectiveAid = replayAid ?? replayQuery.data?.replayAid ?? 0
  const effectiveTitle = replayTitle ?? replayQuery.data?.replayTitle ?? ''
  const effectiveOffset = replayOffsetSeconds ?? replayQuery.data?.replayOffsetSeconds ?? 0

  const replayJumpBaseUrl = effectiveBvid.trim()
    ? `https://www.bilibili.com/video/${effectiveBvid.trim()}`
    : ''

  const buildJumpUrl = (offsetSec: number) => {
    if (!replayJumpBaseUrl) return ''
    const sec = Math.max(0, Math.floor(offsetSec - effectiveOffset))
    return `${replayJumpBaseUrl}?t=${sec}`
  }

  const saveReplay = async (override?: { bvid?: string; aid?: number; title?: string }) => {
    const bvid = (override?.bvid ?? effectiveBvid).trim()
    if (!bvid) {
      toast.error('请填写 B 站录播 BV 号')
      return
    }
    const aid = override?.aid ?? effectiveAid
    const title = (override?.title ?? effectiveTitle).trim()

    setSaving(true)
    try {
      if (!isDemoMode) {
        const payload: RequestSaveLiveReplay = {
          liveId,
          replayBvid: bvid,
          replayAid: aid || undefined,
          replayTitle: title || undefined,
          replayOffsetSeconds: effectiveOffset,
        }
        const saved = await studioPost<ResponseLiveReplayInfo>(
          '/api/live/replay',
          payload satisfies RequestSaveLiveReplay,
        )
        setReplayBvid(saved?.replayBvid ?? bvid)
        setReplayAid(saved?.replayAid ?? aid)
        setReplayTitle(saved?.replayTitle ?? title)
      } else {
        setReplayBvid(bvid)
        setReplayAid(aid)
        setReplayTitle(title)
      }
      toast.success('已保存本场录播关联')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存录播关联失败')
    } finally {
      setSaving(false)
    }
  }

  const handleAutoMatch = async () => {
    setMatching(true)
    try {
      if (isDemoMode) {
        setCandidates(DEMO_REPLAY_CANDIDATES)
        return
      }
      const list = await studioGet<ResponseLiveReplayMatchCandidate[]>('/api/live/replay/match', {
        params: { liveId } satisfies GetApiLiveReplayMatchParams,
      })
      const safeList = list ?? []
      setCandidates(safeList)
      if (safeList.length === 0) {
        toast.info('未在主播近期投稿中找到时间接近的录播视频')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '自动匹配录播失败')
    } finally {
      setMatching(false)
    }
  }

  const handleGenerateChapters = async () => {
    setGenerating(true)
    try {
      if (isDemoMode) {
        setChapters(DEMO_REPLAY_CHAPTERS.chapters)
        setCommentDraft(DEMO_REPLAY_CHAPTERS.commentText)
        return
      }
      const data = await studioGet<ResponseLiveTimelineChapters>('/api/live/replay/chapters', {
        params: { liveId } satisfies GetApiLiveReplayChaptersParams,
      })
      setChapters(data?.chapters ?? [])
      setCommentDraft(data?.commentText ?? '')
      if ((data?.chapters ?? []).length === 0) {
        toast.info('本场弹幕样本较少，未检测到明显波峰时间点')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '生成空降目录失败')
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="space-y-4">
      <SurfaceCard
        padding="md"
        className="space-y-3"
      >
        <div className="flex-between flex-wrap gap-2 pb-3 border-b border-border">
          <div>
            <div className="text-sm font-semibold flex items-center gap-1.5">
              <Film className="size-4 text-brand" />
              B 站录播关联
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">
              将本场直播与 B 站录播投稿关联，点击高能章节可直接带时间戳空降播放
            </div>
          </div>
          <Button
            variant="outline"
            disabled={matching}
            onClick={() => void handleAutoMatch()}
          >
            {matching ? <Loader2 className="animate-spin" /> : <Wand2 />}
            自动匹配录播
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <FormField
            label="录播 BV 号"
            description="支持粘贴视频链接或 BV 号"
          >
            <Input
              value={effectiveBvid}
              onChange={(e) => setReplayBvid(e.target.value)}
              placeholder="BV1xxxxxxxxx"
            />
          </FormField>
          <FormField label="录播标题（自动补全）">
            <Input
              value={effectiveTitle}
              onChange={(e) => setReplayTitle(e.target.value)}
              placeholder="保存后自动从 B 站拉取"
            />
          </FormField>
          <FormField
            label="录播起始偏移（秒）"
            description="录播相对开播时间晚开始填正数，早开始填负数"
          >
            <NumberField
              min={-3600}
              max={3600}
              value={effectiveOffset}
              onValueChange={(v) => {
                if (v !== null) setReplayOffsetSeconds(v)
              }}
            />
          </FormField>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            disabled={saving}
            onClick={() => void saveReplay()}
          >
            <Link2 />
            {saving ? '保存中...' : '保存录播关联'}
          </Button>
          {replayJumpBaseUrl ? (
            <Button
              variant="outline"
              onClick={() => window.open(replayJumpBaseUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink />
              打开 B 站录播
            </Button>
          ) : null}
        </div>

        {candidates.length > 0 ? (
          <div className="space-y-1.5 border-t border-border pt-3">
            <div className="text-xs font-medium text-muted-foreground">
              匹配到的候选录播（点击直接关联）
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {candidates.map((c) => (
                <SurfaceCard
                  key={c.bvid}
                  padding="sm"
                  variant="muted"
                  interactive
                  className="flex items-center gap-2.5 cursor-pointer"
                  onClick={() => {
                    setReplayBvid(c.bvid)
                    setReplayAid(c.aid)
                    setReplayTitle(c.title)
                    void saveReplay({ bvid: c.bvid, aid: c.aid, title: c.title })
                  }}
                >
                  {c.cover ? (
                    <img
                      src={c.cover}
                      alt={c.title}
                      referrerPolicy="no-referrer"
                      className="w-20 aspect-video rounded-sm object-cover shrink-0 bg-muted"
                    />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium truncate">{c.title}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      {c.bvid} · {new Date(c.pubdate * 1000).toLocaleString()}
                    </div>
                  </div>
                  <Badge
                    variant="secondary"
                    className="shrink-0 tabular-nums"
                  >
                    匹配度 {c.score}%
                  </Badge>
                </SurfaceCard>
              ))}
            </div>
          </div>
        ) : null}
      </SurfaceCard>

      <SurfaceCard
        padding="md"
        className="space-y-3"
      >
        <div className="flex-between flex-wrap gap-2 pb-3 border-b border-border">
          <div>
            <div className="text-sm font-semibold flex items-center gap-1.5">
              <Sparkles className="size-4 text-amber-500" />
              高能空降时间轴与评论目录
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">
              结合本场弹幕密度波峰与付费/互动事件，自动生成标准 B 站评论区空降目录
            </div>
          </div>
          <Button
            disabled={generating}
            onClick={() => void handleGenerateChapters()}
          >
            {generating ? <Loader2 className="animate-spin" /> : <Sparkles />}
            生成空降目录
          </Button>
        </div>

        {chapters.length === 0 && !commentDraft ? (
          <Empty description="点击右上角「生成空降目录」分析本场弹幕波峰与高光时间点" />
        ) : (
          <div className="space-y-3">
            {chapters.length > 0 ? (
              <div className="space-y-1.5 max-h-60 overflow-y-auto scrollbar-thin">
                {chapters.map((ch, idx) => (
                  <div
                    key={`${ch.offsetSeconds}-${idx}`}
                    className="flex-between gap-2 rounded-md border border-border bg-muted/20 px-3 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-semibold text-brand shrink-0">
                        {ch.timeText}
                      </span>
                      <span className="truncate">{ch.label}</span>
                    </div>
                    {replayJumpBaseUrl ? (
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() =>
                          window.open(
                            buildJumpUrl(ch.offsetSeconds),
                            '_blank',
                            'noopener,noreferrer',
                          )
                        }
                      >
                        <ExternalLink />
                        空降
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            <FormField label="评论区空降目录文本（可直接编辑）">
              <Textarea
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                rows={5}
                className="font-mono"
              />
            </FormField>

            <div className="flex items-center gap-2 flex-wrap">
              <CopyButton
                text={commentDraft}
                label="复制目录"
                toastMessage="已复制空降目录文本"
              />
              <span className="text-xs text-muted-foreground">
                可在桌面客户端中登录主账号一键发评论并置顶
              </span>
            </div>
          </div>
        )}
      </SurfaceCard>
    </div>
  )
}
