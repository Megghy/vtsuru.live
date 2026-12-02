import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  confirm,
  Empty,
  Input,
  ScrollArea,
  Separator,
  SimpleTooltip,
} from '@vtsuru/ui'
import {
  ArrowDown,
  ArrowUp,
  Ban,
  Disc3,
  GripVertical,
  Pin,
  PinOff,
  Play,
  Plus,
  Search,
  SkipForward,
  Timer,
  Trash2,
  UserX,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import {
  formatAudioTime,
  getPlatformLabel,
  SEARCH_PLATFORM_OPTIONS,
  type CooldownEntry,
  type MusicSearchPlatform,
  type SongModel,
  type WaitingMusicItem,
} from './types'

export function MusicPlayerAndQueueTab({
  waitingList,
  currentPlaying,
  isPlayingOrderMusic,
  libraryCount,
  isPlaying,
  rulesEnabled,
  defaultPlatform,
  cooldowns,
  onClearCooldown,
  onClearAllCooldowns,
  onSearchOnline,
  onEnqueueSong,
  onPlayWaitingNow,
  onSkipNext,
  onBlockCurrentAndSkip,
  onCancelWaiting,
  onClearWaiting,
  onPinWaiting,
  onMoveWaiting,
  onReorderWaiting,
  onBlockSongKeyword,
  onBlockUser,
  onPreviewSong,
  onStartLibraryPlayback,
}: {
  waitingList: WaitingMusicItem[]
  currentPlaying: WaitingMusicItem | null
  isPlayingOrderMusic: boolean
  libraryCount: number
  isPlaying: boolean
  rulesEnabled: boolean
  defaultPlatform: MusicSearchPlatform
  cooldowns: CooldownEntry[]
  onClearCooldown: (userKey: string) => void
  onClearAllCooldowns: () => void
  onSearchOnline: (keyword: string, platform: MusicSearchPlatform) => Promise<SongModel[]>
  onEnqueueSong: (song: SongModel, playNow: boolean) => void
  onPlayWaitingNow: (item: WaitingMusicItem) => void
  onSkipNext: () => void
  onBlockCurrentAndSkip: () => void
  onCancelWaiting: (item: WaitingMusicItem) => void
  onClearWaiting: () => void
  onPinWaiting: (index: number) => void
  onMoveWaiting: (index: number, dir: 'up' | 'down') => void
  onReorderWaiting: (fromIndex: number, toIndex: number) => void
  onBlockSongKeyword: (item: WaitingMusicItem) => void
  onBlockUser: (item: WaitingMusicItem) => void
  onPreviewSong: (song: SongModel) => void
  onStartLibraryPlayback: () => void
}) {
  const [waitingFilter, setWaitingFilter] = useState('')
  const [quickPlatform, setQuickPlatform] = useState<MusicSearchPlatform>(defaultPlatform)
  const [quickKeyword, setQuickKeyword] = useState('')
  const [searching, setSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [candidates, setCandidates] = useState<SongModel[]>([])
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null)
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null)

  const isFiltered = waitingFilter.trim().length > 0
  const filteredWaiting = useMemo(() => {
    const kw = waitingFilter.trim().toLowerCase()
    return waitingList
      .map((item, originalIndex) => ({ item, originalIndex }))
      .filter(({ item }) => {
        if (!kw) return true
        return (
          item.music.name.toLowerCase().includes(kw) ||
          item.from.name.toLowerCase().includes(kw) ||
          item.music.author.some((a) => a.toLowerCase().includes(kw))
        )
      })
  }, [waitingList, waitingFilter])

  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    if (cooldowns.length === 0) return
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [cooldowns.length])

  const activeCooldowns = useMemo(
    () =>
      cooldowns
        .filter((c) => c.expiresAt > nowMs)
        .map((c) => ({
          ...c,
          remainSec: Math.max(1, Math.ceil((c.expiresAt - nowMs) / 1000)),
        })),
    [cooldowns, nowMs],
  )

  const cyclePlatform = () => {
    const idx = SEARCH_PLATFORM_OPTIONS.findIndex((p) => p.value === quickPlatform)
    const next = SEARCH_PLATFORM_OPTIONS[(idx + 1) % SEARCH_PLATFORM_OPTIONS.length]
    if (next) setQuickPlatform(next.value)
  }

  const currentPlatformLabel =
    SEARCH_PLATFORM_OPTIONS.find((p) => p.value === quickPlatform)?.label ?? '网易云'

  const handleSearch = async () => {
    const kw = quickKeyword.trim()
    if (!kw) return
    setSearching(true)
    setHasSearched(true)
    try {
      const list = await onSearchOnline(kw, quickPlatform)
      setCandidates(list)
    } finally {
      setSearching(false)
    }
  }

  const handleClearConfirm = async () => {
    const ok = await confirm({
      title: '清空全部待播点歌？',
      description: `将移除当前队列中的 ${waitingList.length} 首待播曲目。`,
      confirmText: '确认清空',
      destructive: true,
    })
    if (ok) onClearWaiting()
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start">
      <div className="space-y-3 min-w-0">
        {currentPlaying && isPlayingOrderMusic ? (
          <Card className="border-brand/40 bg-brand-soft/30">
            <CardContent className="p-3.5 flex-between flex-wrap gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Badge variant="brand">
                    <Disc3 className="size-3" />
                    正在播放点歌
                  </Badge>
                  <Badge variant="outline">{getPlatformLabel(currentPlaying.music.from)}</Badge>
                  <Badge variant="secondary">点歌人：{currentPlaying.from.name || '观众'}</Badge>
                </div>
                <div className="text-sm font-semibold text-foreground truncate">
                  {currentPlaying.music.name}
                  {currentPlaying.music.author.length > 0
                    ? ` - ${currentPlaying.music.author.join(' / ')}`
                    : ''}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  size="xs"
                  variant="ghost"
                  className="text-destructive hover:bg-destructive/10"
                  onClick={onBlockCurrentAndSkip}
                >
                  <Ban className="size-3.5" />
                  拉黑并切歌
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={onSkipNext}
                >
                  <SkipForward className="size-3.5" />
                  切下一首
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardContent className="p-3.5 space-y-3">
            <div className="flex-between gap-2.5 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="brand">待播队列：{waitingList.length} 首</Badge>
                {!rulesEnabled ? <Badge variant="secondary">弹幕接单已暂停</Badge> : null}
                {activeCooldowns.length > 0 ? (
                  <Badge variant="warning">冷却中：{activeCooldowns.length} 人</Badge>
                ) : null}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {!isPlaying && libraryCount > 0 ? (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={onStartLibraryPlayback}
                  >
                    <Play className="size-3.5" />
                    开始播放曲库
                  </Button>
                ) : null}
                <div className="relative w-52 max-w-full">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                  <Input
                    value={waitingFilter}
                    onChange={(e) => setWaitingFilter(e.target.value)}
                    placeholder="搜索待播歌名或点歌人"
                    className="pl-8 pr-7"
                  />
                  {waitingFilter ? (
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      className="absolute right-1 top-1/2 -translate-y-1/2"
                      aria-label="清空搜索"
                      onClick={() => setWaitingFilter('')}
                    >
                      <X className="size-3" />
                    </Button>
                  ) : null}
                </div>
                <Button
                  size="xs"
                  variant="ghost"
                  className="text-destructive hover:bg-destructive/10"
                  disabled={waitingList.length === 0}
                  onClick={() => void handleClearConfirm()}
                >
                  清空待播
                </Button>
              </div>
            </div>

            <Separator />

            {filteredWaiting.length === 0 ? (
              <Empty
                icon={<Disc3 className="size-7" />}
                title={waitingFilter ? '没有匹配的待播歌曲' : '当前暂无观众点歌'}
                description={
                  waitingFilter
                    ? '请更换关键词重试。'
                    : '可通过右侧在线搜歌手动点播，或等待弹幕指令入队。'
                }
              />
            ) : (
              <div className="space-y-2">
                {filteredWaiting.map(({ item, originalIndex }) => {
                  const prevItem = waitingList[originalIndex - 1]
                  const nextItem = waitingList[originalIndex + 1]
                  const canUp =
                    !isFiltered &&
                    originalIndex > 0 &&
                    Boolean(prevItem?.isPinned) === item.isPinned
                  const canDown =
                    !isFiltered &&
                    originalIndex < waitingList.length - 1 &&
                    Boolean(nextItem?.isPinned) === item.isPinned

                  return (
                    <div
                      key={item.requestId}
                      draggable={!isFiltered}
                      onDragStart={() => setDragFromIdx(originalIndex)}
                      onDragOver={(e) => {
                        if (isFiltered || dragFromIdx === null) return
                        e.preventDefault()
                        setDragOverIdx(originalIndex)
                      }}
                      onDrop={(e) => {
                        e.preventDefault()
                        if (!isFiltered && dragFromIdx !== null && dragFromIdx !== originalIndex) {
                          onReorderWaiting(dragFromIdx, originalIndex)
                        }
                        setDragFromIdx(null)
                        setDragOverIdx(null)
                      }}
                      onDragEnd={() => {
                        setDragFromIdx(null)
                        setDragOverIdx(null)
                      }}
                      className={`flex-between gap-2 rounded-md border px-2.5 py-2 text-xs transition-colors ${
                        dragOverIdx === originalIndex && dragFromIdx !== originalIndex
                          ? 'border-brand bg-brand-soft/40'
                          : 'border-border bg-card hover:bg-muted/30'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {!isFiltered ? (
                          <GripVertical className="size-3.5 shrink-0 text-muted-foreground cursor-grab" />
                        ) : null}
                        <span className="font-mono text-muted-foreground w-5 text-right shrink-0">
                          {originalIndex + 1}.
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {item.isPinned ? <Badge variant="brand">置顶</Badge> : null}
                            <span className="font-medium text-foreground truncate">
                              {item.music.name}
                            </span>
                            <Badge variant="outline">{getPlatformLabel(item.music.from)}</Badge>
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {item.music.author.join(' / ') || '未知歌手'} · 点歌人：
                            {item.from.name || '观众'}
                            {item.music.durationMs
                              ? ` · ${formatAudioTime(item.music.durationMs / 1000)}`
                              : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <SimpleTooltip content="立即切播">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="立即切播"
                            onClick={() => onPlayWaitingNow(item)}
                          >
                            <Play className="size-3.5 text-primary" />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content={item.isPinned ? '取消置顶' : '置顶至下一首'}>
                          <Button
                            variant={item.isPinned ? 'secondary' : 'ghost'}
                            size="icon-xs"
                            aria-label="切换置顶"
                            onClick={() => onPinWaiting(originalIndex)}
                          >
                            {item.isPinned ? (
                              <PinOff className="size-3.5" />
                            ) : (
                              <Pin className="size-3.5" />
                            )}
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content="上移">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            disabled={!canUp}
                            aria-label="上移"
                            onClick={() => onMoveWaiting(originalIndex, 'up')}
                          >
                            <ArrowUp className="size-3.5" />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content="下移">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            disabled={!canDown}
                            aria-label="下移"
                            onClick={() => onMoveWaiting(originalIndex, 'down')}
                          >
                            <ArrowDown className="size-3.5" />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content="屏蔽此歌名并移除">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="屏蔽此歌名"
                            onClick={() => onBlockSongKeyword(item)}
                          >
                            <Ban className="size-3.5 text-amber-500" />
                          </Button>
                        </SimpleTooltip>
                        {item.from.uid || item.from.oid ? (
                          <SimpleTooltip content="拉黑该点歌观众">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              aria-label="拉黑点歌观众"
                              onClick={() => onBlockUser(item)}
                            >
                              <UserX className="size-3.5 text-amber-600" />
                            </Button>
                          </SimpleTooltip>
                        ) : null}
                        <SimpleTooltip content="移出待播">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="移出待播"
                            onClick={() => onCancelWaiting(item)}
                          >
                            <Trash2 className="size-3.5 text-destructive" />
                          </Button>
                        </SimpleTooltip>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-3 min-w-0">
        <Card>
          <CardHeader className="p-3.5 pb-2 flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-semibold">在线搜歌快捷切播</CardTitle>
            <Button
              size="xs"
              variant="outline"
              onClick={cyclePlatform}
            >
              {currentPlatformLabel}
            </Button>
          </CardHeader>
          <CardContent className="p-3.5 pt-1 space-y-2.5">
            <div className="flex items-center gap-2">
              <Input
                value={quickKeyword}
                onChange={(e) => setQuickKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSearch()
                }}
                placeholder="输入歌名或歌手..."
                className="flex-1 min-w-0"
              />
              <Button
                disabled={searching}
                onClick={() => void handleSearch()}
              >
                <Search className="size-3.5" />
                {searching ? '搜索中' : '搜歌'}
              </Button>
            </div>

            {candidates.length > 0 ? (
              <div className="space-y-1.5">
                <div className="flex-between text-[11px] text-muted-foreground">
                  <span>找到 {candidates.length} 首候选</span>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => {
                      setCandidates([])
                      setHasSearched(false)
                    }}
                  >
                    收起
                  </Button>
                </div>
                <ScrollArea className="max-h-72">
                  <div className="space-y-1.5 pr-2">
                    {candidates.map((song, idx) => (
                      <div
                        key={song.key || `${song.from}-${song.id}-${idx}`}
                        className="rounded-md border border-border bg-muted/20 p-2 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Badge variant="outline">{getPlatformLabel(song.from)}</Badge>
                          <span className="font-medium text-foreground truncate">{song.name}</span>
                        </div>
                        <div className="flex-between gap-2">
                          <span className="text-[11px] text-muted-foreground truncate">
                            {song.author.join(' / ') || '未知歌手'}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <SimpleTooltip content="试听">
                              <Button
                                size="icon-xs"
                                variant="ghost"
                                aria-label="试听"
                                onClick={() => onPreviewSong(song)}
                              >
                                <Play className="size-3" />
                              </Button>
                            </SimpleTooltip>
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => onEnqueueSong(song, false)}
                            >
                              <Plus className="size-3" />
                              待播
                            </Button>
                            <Button
                              size="xs"
                              variant="brand"
                              onClick={() => onEnqueueSong(song, true)}
                            >
                              切播
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </div>
            ) : hasSearched && !searching ? (
              <p className="text-[11px] text-muted-foreground text-center py-2">
                未找到可播放结果，可点击右上角切换平台重试
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-3.5 pb-2 flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-1.5">
              <Timer className="size-3.5 text-amber-500" />
              <CardTitle className="text-xs font-semibold">点歌冷却监控</CardTitle>
              {activeCooldowns.length > 0 ? (
                <Badge variant="warning">{activeCooldowns.length}</Badge>
              ) : null}
            </div>
            {activeCooldowns.length > 0 ? (
              <Button
                size="xs"
                variant="ghost"
                className="text-amber-600 dark:text-amber-400"
                onClick={onClearAllCooldowns}
              >
                解除全部
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="p-3.5 pt-1">
            {activeCooldowns.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto scrollbar-thin">
                {activeCooldowns.map((cd) => (
                  <Badge
                    key={cd.userKey}
                    variant="warning"
                    className="gap-1 pr-1"
                  >
                    <span className="tabular-nums">
                      {cd.name} (剩 {cd.remainSec}s)
                    </span>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label="解除该观众冷却"
                      onClick={() => onClearCooldown(cd.userKey)}
                    >
                      <X className="size-2.5" />
                    </Button>
                  </Badge>
                ))}
              </div>
            ) : (
              <Empty
                title="暂无冷却中的观众"
                className="py-3"
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
