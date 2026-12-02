import { usePlatform } from '@vtsuru/platform'
import { Badge, Button, Empty, Input, SimpleTooltip, StatusBadge, cn, toast } from '@vtsuru/ui'
import dayjs from 'dayjs'
import { Bookmark, Clapperboard, Mic, Search } from 'lucide-react'
import { useMemo, useState } from 'react'

import { INITIAL_TRANSCRIPTS } from '../demoStream'
import type { TranscriptEntry } from '../types'

export function TranscriptPanel({
  externalTranscripts,
  isDemoMode,
  onQuickMark,
}: {
  externalTranscripts?: readonly TranscriptEntry[]
  isDemoMode: boolean
  onQuickMark: (label: string, note?: string) => void
}) {
  const platform = usePlatform()
  const bridge = platform.liveBridge
  const canTranscript = Boolean(bridge?.getCapabilities().canTranscript)
  const canReplay = Boolean(bridge?.obsSaveReplayBuffer)

  const [markedIds, setMarkedIds] = useState<Record<string, true>>({})
  const [keyword, setKeyword] = useState('')

  const lines = useMemo<TranscriptEntry[]>(() => {
    if (externalTranscripts && externalTranscripts.length > 0) {
      return [...externalTranscripts]
    }
    if (isDemoMode || !canTranscript) {
      return INITIAL_TRANSCRIPTS.map((t) => ({
        id: t.id,
        timestamp: t.timestamp,
        text: t.text,
        isFinal: true,
        marked: Boolean(t.marked),
      }))
    }
    return []
  }, [canTranscript, externalTranscripts, isDemoMode])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    if (!kw) return lines
    return lines.filter((line) => line.text.toLowerCase().includes(kw))
  }, [keyword, lines])

  const handleMarkLine = async (line: TranscriptEntry) => {
    setMarkedIds((prev) => ({ ...prev, [line.id]: true }))
    onQuickMark('转写高光', line.text)
    if (canReplay && bridge?.obsSaveReplayBuffer) {
      try {
        await bridge.obsSaveReplayBuffer()
        toast.success('已打点并触发 OBS 回放保存')
      } catch {
        // 忽略回放保存异常
      }
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2.5 text-xs">
      <div className="flex-between gap-2">
        <StatusBadge
          tone={canTranscript ? 'success' : isDemoMode ? 'info' : 'neutral'}
          pulse={canTranscript}
        >
          {canTranscript
            ? 'ASR 实时转写接入中'
            : isDemoMode
              ? '演示字幕流'
              : 'Web 端等待桌面 ASR 推送'}
        </StatusBadge>
        {canReplay && (
          <Badge
            variant="outline"
            size="xs"
          >
            <Clapperboard />
            支持回放联动
          </Badge>
        )}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="检索口播转写内容..."
          className="pl-7"
        />
      </div>

      <div className="scrollbar-thin flex-1 space-y-1.5 overflow-y-auto">
        {filtered.length === 0 ? (
          <Empty
            icon={<Mic className="size-5" />}
            title={canTranscript ? '等待语音识别字幕...' : '实时转写流需搭配 VTsuru 桌面客户端'}
            description="点击字幕右侧打点按钮可一键保存为高光时间轴记录"
          />
        ) : (
          filtered.map((line) => {
            const isMarked = Boolean(line.marked || markedIds[line.id])
            return (
              <div
                key={line.id}
                className={cn(
                  'flex items-start justify-between gap-2 rounded-md border border-border/60 px-2.5 py-2',
                  isMarked && 'border-amber-500/45 bg-amber-500/10',
                )}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      {dayjs(line.timestamp).format('HH:mm:ss')}
                    </span>
                    {line.speaker && (
                      <Badge
                        variant="secondary"
                        size="xs"
                      >
                        {line.speaker}
                      </Badge>
                    )}
                  </div>
                  <p className="m-0 leading-relaxed text-foreground/95">{line.text}</p>
                </div>
                <SimpleTooltip content="将此句转为高光打点（客户端同步保存 OBS 回放）">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => void handleMarkLine(line)}
                    aria-label="转为高光打点"
                  >
                    <Bookmark className={cn(isMarked && 'text-amber-500')} />
                  </Button>
                </SimpleTooltip>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
