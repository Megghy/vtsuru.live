import { unwrapOk, useRealtimeTopic } from '@vtsuru/api'
import {
  SongRequestFrom,
  SongRequestStatus,
  type ResponseSongModel,
  type ResponseSongRequestModel,
} from '@vtsuru/api/generated'
import {
  getApiLiveRequestGetActive,
  postApiLiveRequestActive,
  postApiLiveRequestAdd,
  postApiLiveRequestCancel,
  postApiLiveRequestFinish,
  postApiLiveRequestFinishAndNext,
  postApiLiveRequestPin,
  postApiLiveRequestSinging,
} from '@vtsuru/api/generated/live-request'
import { Badge, Button, Empty, Input, SimpleTooltip, StatusBadge, cn, toast } from '@vtsuru/ui'
import {
  ArrowUpToLine,
  Check,
  ExternalLink,
  Music,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  SkipForward,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { hasAuthToken } from '../api'
import { INITIAL_SONGS } from '../demoStream'

type SongItemModel = Pick<ResponseSongRequestModel, 'id' | 'songName' | 'status' | 'from'> & {
  priorityLevel?: number
  isPinned?: boolean
  user?: { name?: string }
  song?: Partial<Pick<ResponseSongModel, 'author' | 'keyShift' | 'proficiency' | 'description'>>
}

function demoSongsToModel(): SongItemModel[] {
  return INITIAL_SONGS.map((s, idx) => ({
    id: idx + 1,
    songName: s.songName,
    status:
      s.status === 'singing'
        ? SongRequestStatus.Singing
        : s.status === 'done'
          ? SongRequestStatus.Finish
          : SongRequestStatus.Waiting,
    from: s.source === 'sc' ? SongRequestFrom.SC : SongRequestFrom.Manual,
    user: { name: s.requester },
    song: { author: [s.artist] },
  }))
}

function getSourceTag(from: SongRequestFrom | number): string | null {
  if (from === SongRequestFrom.SC) return 'SC'
  if (from === SongRequestFrom.Gift) return '礼物'
  if (from === SongRequestFrom.Web) return '网页'
  return null
}

export function SongRequestPanel({
  accountId,
  isDemoMode,
  onNavigateManage,
}: {
  accountId?: number
  isDemoMode: boolean
  onNavigateManage?: (path: string) => void
}) {
  const [items, setItems] = useState<SongItemModel[]>(() => (isDemoMode ? demoSongsToModel() : []))
  const [quickSong, setQuickSong] = useState('')
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)

  const isLocalOffline = isDemoMode || !hasAuthToken()

  const refresh = useCallback(async () => {
    if (isLocalOffline || !accountId) return
    setLoading(true)
    try {
      const list = unwrapOk(await getApiLiveRequestGetActive({ id: accountId }))
      setItems(Array.isArray(list) ? list : [])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '获取点歌队列失败')
    } finally {
      setLoading(false)
    }
  }, [accountId, isLocalOffline])

  useEffect(() => {
    if (isLocalOffline) return
    const timer = window.setTimeout(() => void refresh(), 0)
    return () => window.clearTimeout(timer)
  }, [isLocalOffline, refresh])

  useRealtimeTopic(
    !isLocalOffline && accountId ? `obs:display:live-request:${accountId}` : null,
    '*',
    () => {
      void refresh()
    },
    { enabled: !isLocalOffline && Boolean(accountId) },
  )

  const singing = useMemo(() => items.find((s) => s.status === SongRequestStatus.Singing), [items])
  const waiting = useMemo(
    () => items.filter((s) => s.status === SongRequestStatus.Waiting),
    [items],
  )

  const handleQuickAdd = async () => {
    const name = quickSong.trim()
    if (!name || busy) return
    if (isLocalOffline) {
      setItems((prev) => [
        ...prev,
        {
          id: Date.now(),
          songName: name,
          status: SongRequestStatus.Waiting,
          from: SongRequestFrom.Manual,
          user: { name: '主播' },
        },
      ])
      setQuickSong('')
      toast.success(`已添加「${name}」到待唱队列`)
      return
    }
    setBusy(true)
    try {
      unwrapOk(await postApiLiveRequestAdd({ name }))
      setQuickSong('')
      toast.success(`已添加「${name}」到待唱队列`)
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '添加曲目失败')
    } finally {
      setBusy(false)
    }
  }

  const handleFinishAndNext = async () => {
    if (busy) return
    if (isLocalOffline) {
      setItems((prev) => {
        let promoted = false
        return prev.map((item) => {
          if (item.status === SongRequestStatus.Singing) {
            return { ...item, status: SongRequestStatus.Finish }
          }
          if (!promoted && item.status === SongRequestStatus.Waiting) {
            promoted = true
            return { ...item, status: SongRequestStatus.Singing }
          }
          return item
        })
      })
      return
    }
    setBusy(true)
    try {
      unwrapOk(await postApiLiveRequestFinishAndNext())
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '切歌失败')
    } finally {
      setBusy(false)
    }
  }

  const handleStatus = async (item: SongItemModel, status: SongRequestStatus) => {
    if (isLocalOffline) {
      setItems((prev) =>
        prev.map((s) => {
          if (s.id === item.id) return { ...s, status }
          if (status === SongRequestStatus.Singing && s.status === SongRequestStatus.Singing) {
            return { ...s, status: SongRequestStatus.Finish }
          }
          return s
        }),
      )
      return
    }
    try {
      const updateStatus = {
        [SongRequestStatus.Singing]: postApiLiveRequestSinging,
        [SongRequestStatus.Finish]: postApiLiveRequestFinish,
        [SongRequestStatus.Cancel]: postApiLiveRequestCancel,
        [SongRequestStatus.Waiting]: postApiLiveRequestActive,
      }[status]
      unwrapOk(await updateStatus({ id: item.id }))
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新状态失败')
    }
  }

  const handlePin = async (item: SongItemModel) => {
    if (isLocalOffline) {
      setItems((prev) => {
        const rest = prev.filter((s) => s.id !== item.id)
        const singingIdx = rest.findIndex((s) => s.status === SongRequestStatus.Singing)
        const target = { ...item, isPinned: true, priorityLevel: 1 }
        if (singingIdx >= 0) {
          rest.splice(singingIdx + 1, 0, target)
          return rest
        }
        return [target, ...rest]
      })
      return
    }
    try {
      unwrapOk(await postApiLiveRequestPin({ id: item.id, isPinned: !item.isPinned }))
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '置顶失败')
    }
  }

  return (
    <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-2.5 text-xs">
      <div className="flex-between gap-1.5">
        <Badge
          variant="secondary"
          className="tabular-nums"
        >
          {waiting.length} 待唱
        </Badge>
        <div className="flex items-center gap-1">
          {!isLocalOffline && (
            <SimpleTooltip content="刷新点歌队列">
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => void refresh()}
                aria-label="刷新点歌队列"
              >
                <RefreshCw className={cn(loading && 'animate-spin')} />
              </Button>
            </SimpleTooltip>
          )}
          <SimpleTooltip content="打开点歌管理页">
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() =>
                onNavigateManage
                  ? onNavigateManage('/manage/live-request')
                  : window.open('/manage/live-request', '_blank', 'noopener,noreferrer')
              }
              aria-label="打开点歌管理"
            >
              <ExternalLink />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      <section className="space-y-2 rounded-md border border-border bg-card p-2.5">
        <div className="flex-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-muted-foreground">
            <Music className="size-3.5 text-primary" />
            正在演唱
          </span>
          {singing && <StatusBadge tone="info">演唱中</StatusBadge>}
        </div>

        {singing ? (
          <>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-foreground">
                {singing.songName}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {singing.user?.name || '主播添加'}
                {singing.song?.author?.length ? ` · ${singing.song.author.join(' / ')}` : ''}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="brand"
                size="xs"
                className="flex-1"
                disabled={busy}
                onClick={() => void handleFinishAndNext()}
              >
                <SkipForward />
                {waiting.length > 0 ? '完成并唱下一首' : '标记已唱完'}
              </Button>
              <SimpleTooltip content="仅标记已唱完">
                <Button
                  size="icon-xs"
                  variant="outline"
                  onClick={() => void handleStatus(singing, SongRequestStatus.Finish)}
                  aria-label="标记已唱完"
                >
                  <Check />
                </Button>
              </SimpleTooltip>
              <SimpleTooltip content="退回待唱">
                <Button
                  size="icon-xs"
                  variant="outline"
                  onClick={() => void handleStatus(singing, SongRequestStatus.Waiting)}
                  aria-label="退回待唱"
                >
                  <RotateCcw />
                </Button>
              </SimpleTooltip>
            </div>
          </>
        ) : (
          <div className="flex-between gap-2 text-muted-foreground">
            <span>当前未在演唱</span>
            {waiting[0] && (
              <Button
                size="xs"
                variant="secondary"
                onClick={() => void handleStatus(waiting[0]!, SongRequestStatus.Singing)}
              >
                <Play />
                开唱队首
              </Button>
            )}
          </div>
        )}
      </section>

      <div className="flex items-center gap-1.5">
        <Input
          value={quickSong}
          onChange={(e) => setQuickSong(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleQuickAdd()
          }}
          placeholder="输入歌名快速加入待唱队列..."
        />
        <Button
          variant="outline"
          size="sm"
          disabled={!quickSong.trim() || busy}
          onClick={() => void handleQuickAdd()}
        >
          <Plus />
          入队
        </Button>
      </div>

      <div className="space-y-1.5">
        {waiting.length === 0 ? (
          <Empty
            icon={<Music className="size-5" />}
            title="待唱队列为空"
          />
        ) : (
          waiting.map((item, idx) => {
            const sourceTag = getSourceTag(item.from)
            return (
              <div
                key={item.id}
                className="flex items-center gap-2 rounded-md border border-border/70 bg-card/60 px-2.5 py-1.5"
              >
                <span className="w-4 shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-medium text-foreground">{item.songName}</span>
                    {(item.priorityLevel ?? 0) > 0 && (
                      <Badge
                        variant="warning"
                        size="xs"
                      >
                        插队
                      </Badge>
                    )}
                    {sourceTag && (
                      <Badge
                        variant="secondary"
                        size="xs"
                      >
                        {sourceTag}
                      </Badge>
                    )}
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    {item.user?.name || '主播添加'}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <SimpleTooltip content="开始演唱">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => void handleStatus(item, SongRequestStatus.Singing)}
                      aria-label="开始演唱"
                    >
                      <Play className="text-primary" />
                    </Button>
                  </SimpleTooltip>
                  {idx > 0 && (
                    <SimpleTooltip content="置顶至队首">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => void handlePin(item)}
                        aria-label="置顶至队首"
                      >
                        <ArrowUpToLine />
                      </Button>
                    </SimpleTooltip>
                  )}
                  <SimpleTooltip content="取消点播">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => void handleStatus(item, SongRequestStatus.Cancel)}
                      aria-label="取消点播"
                    >
                      <X className="text-destructive" />
                    </Button>
                  </SimpleTooltip>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
