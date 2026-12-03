import { useQuery } from '@tanstack/react-query'
import type {
  GetApiLiveGetTranscriptSegmentsParams,
  GetApiLiveGetTranscriptSessionsParams,
  ResponseLiveTranscriptSegmentModel,
  ResponseLiveTranscriptSegmentPage,
  ResponseLiveTranscriptSessionModel,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  CopyButton,
  Empty,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  SurfaceCard,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toast,
} from '@vtsuru/ui'
import { Download, FileText, Mic, Search } from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioGet } from '../../../auth/account'
import { DEMO_TRANSCRIPT_SEGMENTS, DEMO_TRANSCRIPT_SESSIONS } from './demoData'
import { downloadTextFile, formatClock, formatDateTime } from './utils'

export interface LiveTranscriptPanelProps {
  liveId: string
  enabled: boolean
  isDemoMode: boolean
}

function providerName(provider: string): string {
  return provider === 'tencent' ? '腾讯云' : 'OpenAI'
}

export function LiveTranscriptPanel({ liveId, enabled, isDemoMode }: LiveTranscriptPanelProps) {
  const [selectedSessionId, setSelectedSessionId] = useState<string>('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [selectedSpeaker, setSelectedSpeaker] = useState<string>('all')

  const sessionsQuery = useQuery({
    queryKey: ['analytics', 'transcript-sessions', liveId, isDemoMode],
    enabled: enabled && Boolean(liveId),
    queryFn: async (): Promise<ResponseLiveTranscriptSessionModel[]> => {
      if (isDemoMode) return DEMO_TRANSCRIPT_SESSIONS
      const data = await studioGet<ResponseLiveTranscriptSessionModel[]>(
        '/api/live/get-transcript-sessions',
        { params: { liveId } satisfies GetApiLiveGetTranscriptSessionsParams },
      )
      return (data ?? []).toReversed()
    },
  })

  const sessions = useMemo(() => sessionsQuery.data ?? [], [sessionsQuery.data])
  const effectiveSessionId = selectedSessionId || sessions[0]?.id || ''
  const selectedSession = sessions.find((s) => s.id === effectiveSessionId)

  const segmentsQuery = useQuery({
    queryKey: ['analytics', 'transcript-segments', liveId, effectiveSessionId, isDemoMode],
    enabled: enabled && Boolean(liveId) && Boolean(effectiveSessionId),
    queryFn: async (): Promise<ResponseLiveTranscriptSegmentModel[]> => {
      if (isDemoMode) return DEMO_TRANSCRIPT_SEGMENTS
      const result: ResponseLiveTranscriptSegmentModel[] = []
      let page = 1
      let more = true
      while (more) {
        const data = await studioGet<ResponseLiveTranscriptSegmentPage>(
          '/api/live/get-transcript-segments',
          {
            params: {
              liveId,
              sessionId: effectiveSessionId,
              page,
              pageSize: 1000,
            } satisfies GetApiLiveGetTranscriptSegmentsParams,
          },
        )
        result.push(...(data?.segments ?? []))
        more = Boolean(data?.more)
        page++
      }
      return result
    },
  })

  const segments = useMemo(() => segmentsQuery.data ?? [], [segmentsQuery.data])

  const speakerOptions = useMemo(() => {
    const set = new Set<string>()
    for (const s of segments) {
      if (s.speaker?.trim()) set.add(s.speaker.trim())
    }
    return ['all', ...Array.from(set)]
  }, [segments])

  const filteredSegments = useMemo(() => {
    let list = segments
    if (selectedSpeaker !== 'all') {
      list = list.filter((s) => s.speaker === selectedSpeaker)
    }
    const kw = searchKeyword.trim().toLowerCase()
    if (kw) {
      list = list.filter(
        (s) =>
          (s.text && s.text.toLowerCase().includes(kw)) ||
          (s.speaker && s.speaker.toLowerCase().includes(kw)),
      )
    }
    return list
  }, [searchKeyword, segments, selectedSpeaker])

  const saveText = (content: string, extension: 'txt' | 'srt') => {
    if (!selectedSession) return
    const filename = `live-${liveId}-${new Date(selectedSession.startedAt).toISOString().replaceAll(':', '-')}.${extension}`
    downloadTextFile(content, filename, true)
    toast.success(`已成功导出 .${extension} 文件`)
  }

  const handleDownloadTxt = () => {
    if (!selectedSession) return
    const source = filteredSegments.length ? filteredSegments : segments
    const header = [
      `Provider: ${providerName(selectedSession.provider)}`,
      `Model: ${selectedSession.model}`,
      `Language: ${selectedSession.language}`,
      `Exported: ${new Date().toLocaleString()}`,
      '',
    ]
    const lines = source.map(
      (seg) => `[${formatClock(seg.startMs)}] ${seg.speaker ? `${seg.speaker}: ` : ''}${seg.text}`,
    )
    saveText([...header, ...lines].join('\r\n'), 'txt')
  }

  const handleDownloadSrt = () => {
    if (!selectedSession) return
    const source = filteredSegments.length ? filteredSegments : segments
    const content = source
      .map((seg, idx) =>
        [
          idx + 1,
          `${formatClock(seg.startMs, true)} --> ${formatClock(seg.endMs, true)}`,
          `${seg.speaker ? `${seg.speaker}: ` : ''}${seg.text}`,
          '',
        ].join('\r\n'),
      )
      .join('\r\n')
    saveText(content, 'srt')
  }

  if (
    sessionsQuery.isLoading ||
    (Boolean(effectiveSessionId) && segmentsQuery.isLoading && segments.length === 0)
  ) {
    return (
      <div className="py-12 flex-center">
        <Spin label="正在加载转写内容..." />
      </div>
    )
  }

  if (sessionsQuery.isError) {
    return (
      <div className="py-12 flex-col-center gap-3">
        <Empty
          description={`转写获取失败: ${
            sessionsQuery.error instanceof Error ? sessionsQuery.error.message : '未知错误'
          }`}
        />
        <Button
          variant="outline"
          onClick={() => void sessionsQuery.refetch()}
        >
          重试加载
        </Button>
      </div>
    )
  }

  if (sessions.length === 0) {
    return (
      <div className="py-12 flex-col-center gap-2">
        <Mic className="size-10 text-muted-foreground" />
        <Empty description="该场直播未开启语音转写或未采集到音频会话" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3 w-full">
      <SurfaceCard
        padding="sm"
        className="space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-64 max-w-xl">
            <span className="text-xs text-muted-foreground whitespace-nowrap">转写会话:</span>
            <Select
              value={effectiveSessionId}
              onValueChange={(v) => {
                if (v) setSelectedSessionId(v)
              }}
            >
              <SelectTrigger className="flex-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sessions.map((s) => (
                  <SelectItem
                    key={s.id}
                    value={s.id}
                  >
                    {`${formatDateTime(s.startedAt)} · ${providerName(s.provider)} (${s.model})`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              disabled={segments.length === 0}
              onClick={handleDownloadTxt}
            >
              <FileText />
              导出 TXT
            </Button>
            <Button
              disabled={segments.length === 0}
              onClick={handleDownloadSrt}
            >
              <Download />
              导出 SRT 字幕
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative w-60">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="搜索字幕关键词..."
                className="pl-8"
              />
            </div>

            {speakerOptions.length > 2 ? (
              <Select
                value={selectedSpeaker}
                onValueChange={(v) => {
                  if (v) setSelectedSpeaker(v)
                }}
              >
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {speakerOptions.map((spk) => (
                    <SelectItem
                      key={spk}
                      value={spk}
                    >
                      {spk === 'all' ? '全部说话人' : spk}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </div>

          {selectedSession ? (
            <div className="flex items-center gap-2 text-xs">
              <Badge variant="outline">{providerName(selectedSession.provider)}</Badge>
              <span className="text-muted-foreground">
                模型: {selectedSession.model} · 语言: {selectedSession.language}
              </span>
            </div>
          ) : null}
        </div>

        <div className="pt-2 border-t border-border flex-between text-xs text-muted-foreground font-mono">
          <span>
            已加载 <strong className="text-foreground">{segments.length.toLocaleString()}</strong>{' '}
            条分段
            {searchKeyword || selectedSpeaker !== 'all' ? (
              <>
                （匹配到{' '}
                <strong className="text-foreground">
                  {filteredSegments.length.toLocaleString()}
                </strong>{' '}
                条）
              </>
            ) : null}
          </span>
          <span className="text-[11px] font-sans">支持点击单句末尾图标快捷复制时间戳与字幕</span>
        </div>
      </SurfaceCard>

      <SurfaceCard padding="none">
        {filteredSegments.length > 0 ? (
          <div className="max-h-[580px] overflow-y-auto scrollbar-thin">
            <Table>
              <TableHeader className="bg-muted sticky top-0 z-10">
                <TableRow>
                  <TableHead className="w-32">时间轴</TableHead>
                  <TableHead className="w-28">说话人</TableHead>
                  <TableHead>转写字幕内容</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSegments.map((row) => {
                  const lineText = `[${formatClock(row.startMs)}] ${row.speaker ? `${row.speaker}: ` : ''}${row.text}`
                  return (
                    <TableRow key={row.sequence}>
                      <TableCell className="font-mono text-muted-foreground whitespace-nowrap">
                        {formatClock(row.startMs)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {row.speaker ? (
                          <Badge
                            variant="secondary"
                            size="xs"
                          >
                            {row.speaker}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex-between gap-2">
                          <span className="leading-relaxed">{row.text}</span>
                          <CopyButton
                            text={lineText}
                            iconOnly
                            tooltip="复制单句字幕与时间戳"
                            toastMessage="已复制单句字幕与时间戳"
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="py-12 flex-center">
            <Empty description="未找到匹配的转写分段" />
          </div>
        )}
      </SurfaceCard>
    </div>
  )
}
