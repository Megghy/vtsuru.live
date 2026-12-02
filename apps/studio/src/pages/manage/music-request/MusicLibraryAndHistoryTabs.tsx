import {
  Badge,
  Button,
  Card,
  CardContent,
  Checkbox,
  confirm,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  Input,
  ScrollArea,
  SimpleTooltip,
  Skeleton,
  toast,
} from '@vtsuru/ui'
import {
  Check,
  Clock,
  Copy,
  Disc3,
  Download,
  ListPlus,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import {
  formatAudioTime,
  getPlatformLabel,
  SEARCH_PLATFORM_OPTIONS,
  SONG_PLATFORM,
  type MusicHistoryItem,
  type MusicSearchPlatform,
  type SongModel,
} from './types'

export function MusicLibraryTab({
  library,
  isLoading,
  defaultPlatform,
  onSearchOnline,
  onAddSongs,
  onDeleteSong,
  onClearLibrary,
  onSyncMySongList,
  onFetchNeteasePlaylist,
  onPlaySong,
  onEnqueueSong,
}: {
  library: SongModel[]
  isLoading: boolean
  defaultPlatform: MusicSearchPlatform
  onSearchOnline: (keyword: string, platform: MusicSearchPlatform) => Promise<SongModel[]>
  onAddSongs: (songs: SongModel[]) => Promise<number>
  onDeleteSong: (song: SongModel) => Promise<void>
  onClearLibrary: () => Promise<void>
  onSyncMySongList: () => Promise<void>
  onFetchNeteasePlaylist: (playlistId: number) => Promise<SongModel[]>
  onPlaySong: (song: SongModel) => void
  onEnqueueSong: (song: SongModel) => void
}) {
  const [filterText, setFilterText] = useState('')
  const [searchPlatform, setSearchPlatform] = useState<MusicSearchPlatform>(defaultPlatform)
  const [searchKeyword, setSearchKeyword] = useState('')
  const [searching, setSearching] = useState(false)
  const [candidates, setCandidates] = useState<SongModel[]>([])
  const [addingKey, setAddingKey] = useState<string | null>(null)
  const [syncingMyList, setSyncingMyList] = useState(false)

  const [neteaseOpen, setNeteaseOpen] = useState(false)
  const [neteaseInput, setNeteaseInput] = useState('')
  const [neteaseLoading, setNeteaseLoading] = useState(false)
  const [neteaseSongs, setNeteaseSongs] = useState<SongModel[]>([])
  const [selectedNeteaseKeys, setSelectedNeteaseKeys] = useState<string[]>([])

  const filteredLibrary = useMemo(() => {
    const kw = filterText.trim().toLowerCase()
    if (!kw) return library
    return library.filter(
      (s) =>
        s.name.toLowerCase().includes(kw) || s.author.some((a) => a.toLowerCase().includes(kw)),
    )
  }, [library, filterText])

  const isInLibrary = (song: SongModel) =>
    library.some((exist) => {
      if (exist.from !== song.from) return false
      if (exist.sourceId && song.sourceId) return exist.sourceId === song.sourceId
      return exist.id === song.id && song.id > 0
    })

  const cyclePlatform = () => {
    const idx = SEARCH_PLATFORM_OPTIONS.findIndex((p) => p.value === searchPlatform)
    const next = SEARCH_PLATFORM_OPTIONS[(idx + 1) % SEARCH_PLATFORM_OPTIONS.length]
    if (next) setSearchPlatform(next.value)
  }

  const platformLabel =
    SEARCH_PLATFORM_OPTIONS.find((p) => p.value === searchPlatform)?.label ?? '网易云'

  const handleSearch = async () => {
    const kw = searchKeyword.trim()
    if (!kw) {
      toast.warning('请输入要搜索的歌名或歌手')
      return
    }
    setSearching(true)
    try {
      const list = await onSearchOnline(kw, searchPlatform)
      if (list.length === 0) {
        toast.warning(`在${platformLabel}未搜到可播曲目「${kw}」`)
      }
      setCandidates(list)
    } finally {
      setSearching(false)
    }
  }

  const handleAddSingle = async (song: SongModel) => {
    setAddingKey(song.key)
    try {
      await onAddSongs([song])
    } finally {
      setAddingKey(null)
    }
  }

  const handleSync = async () => {
    setSyncingMyList(true)
    try {
      await onSyncMySongList()
    } finally {
      setSyncingMyList(false)
    }
  }

  const handleClearConfirm = async () => {
    const ok = await confirm({
      title: '清空全部闲置曲库？',
      description: '此操作将从点歌机闲置曲库中移除全部已收录曲目。',
      confirmText: '确认清空',
      destructive: true,
    })
    if (ok) await onClearLibrary()
  }

  const parsedPlaylistId = useMemo(() => {
    const raw = neteaseInput.trim()
    const match = /[?&]id=(\d+)/.exec(raw) || /^(\d+)$/.exec(raw)
    return match?.[1] ? Number(match[1]) : null
  }, [neteaseInput])

  const handleParseNetease = async () => {
    if (!parsedPlaylistId) {
      toast.warning('请输入有效的网易云歌单链接或数字 ID')
      return
    }
    setNeteaseLoading(true)
    try {
      const list = await onFetchNeteasePlaylist(parsedPlaylistId)
      setNeteaseSongs(list)
      setSelectedNeteaseKeys(
        list
          .filter(
            (s) =>
              !library.some((exist) => exist.from === SONG_PLATFORM.Netease && exist.id === s.id),
          )
          .map((s) => s.key),
      )
      if (list.length > 0) {
        toast.success(`已解析 ${list.length} 首歌曲`)
      } else {
        toast.warning('未解析到歌曲，请检查歌单是否公开')
      }
    } finally {
      setNeteaseLoading(false)
    }
  }

  const handleImportNetease = async () => {
    const chosen = neteaseSongs.filter((s) => selectedNeteaseKeys.includes(s.key))
    if (chosen.length === 0) {
      toast.warning('请至少选择一首歌曲')
      return
    }
    setNeteaseLoading(true)
    try {
      await onAddSongs(chosen)
      setNeteaseOpen(false)
      setNeteaseInput('')
      setNeteaseSongs([])
      setSelectedNeteaseKeys([])
    } finally {
      setNeteaseLoading(false)
    }
  }

  return (
    <div className="space-y-3">
      <Card>
        <CardContent className="p-3.5 space-y-3">
          <div className="flex-between gap-2.5 flex-wrap">
            <div className="flex items-center gap-2">
              <Badge variant="brand">闲置曲库：{library.length} 首</Badge>
              <span className="text-xs text-muted-foreground hidden sm:inline">
                观众点歌优先命中此曲库，空闲时自动轮播
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative w-48 max-w-full">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                <Input
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="筛选曲库歌名或歌手"
                  className="pl-8 pr-7"
                />
                {filterText ? (
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    className="absolute right-1 top-1/2 -translate-y-1/2"
                    aria-label="清空筛选"
                    onClick={() => setFilterText('')}
                  >
                    <X className="size-3" />
                  </Button>
                ) : null}
              </div>
              <Button
                variant="outline"
                onClick={() => setNeteaseOpen(true)}
              >
                <Download className="size-3.5" />
                网易云导入
              </Button>
              <Button
                variant="outline"
                disabled={syncingMyList}
                onClick={() => void handleSync()}
              >
                <RefreshCw className={`size-3.5 ${syncingMyList ? 'animate-spin' : ''}`} />
                我的歌单同步
              </Button>
              <Button
                variant="ghost"
                className="text-destructive hover:bg-destructive/10"
                disabled={library.length === 0}
                onClick={() => void handleClearConfirm()}
              >
                清空曲库
              </Button>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-border/60">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                className="shrink-0"
                onClick={cyclePlatform}
              >
                {platformLabel}
              </Button>
              <Input
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSearch()
                }}
                placeholder="输入歌名或歌手搜索候选并收录到闲置曲库..."
                className="flex-1 min-w-0"
              />
              <Button
                disabled={searching}
                onClick={() => void handleSearch()}
              >
                <Search className="size-3.5" />
                {searching ? '搜索中' : '搜歌选曲'}
              </Button>
            </div>

            {candidates.length > 0 ? (
              <div className="rounded-lg border border-border bg-muted/20 p-2.5 space-y-2">
                <div className="flex-between text-[11px] text-muted-foreground">
                  <span>搜索结果（{candidates.length} 首候选）</span>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => setCandidates([])}
                  >
                    收起
                  </Button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto scrollbar-thin">
                  {candidates.map((song, idx) => {
                    const already = isInLibrary(song)
                    return (
                      <div
                        key={song.key || `${song.from}-${song.id}-${idx}`}
                        className="flex-between gap-2 px-2.5 py-1.5 rounded-md border border-border/70 bg-card text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-foreground truncate">{song.name}</div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {song.author.join(' / ') || '未知歌手'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <SimpleTooltip content="试听">
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              aria-label="试听"
                              onClick={() => onPlaySong(song)}
                            >
                              <Play className="size-3.5" />
                            </Button>
                          </SimpleTooltip>
                          {already ? (
                            <Button
                              size="xs"
                              variant="secondary"
                              disabled
                            >
                              <Check className="size-3" />
                              已有
                            </Button>
                          ) : (
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={addingKey === song.key}
                              onClick={() => void handleAddSingle(song)}
                            >
                              <Plus className="size-3" />
                              收录
                            </Button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-3">
          {isLoading && library.length === 0 ? (
            <div className="space-y-2 p-2">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton
                  key={i}
                  className="h-9 w-full"
                />
              ))}
            </div>
          ) : filteredLibrary.length === 0 ? (
            <Empty
              icon={<Disc3 className="size-7" />}
              title={filterText ? '没有匹配的曲目' : '闲置曲库暂无歌曲'}
              description="可从上方搜歌收录、导入网易云歌单或从我的歌单同步。"
            />
          ) : (
            <ScrollArea className="h-[480px]">
              <div className="hidden sm:grid grid-cols-[2.25rem_minmax(0,1.4fr)_minmax(0,1fr)_5rem_5.5rem] items-center gap-3 px-2.5 pb-2 text-xs text-muted-foreground border-b border-border">
                <span className="text-right font-mono">#</span>
                <span>歌曲名</span>
                <span>歌手 / 作者</span>
                <span>来源</span>
                <span className="text-right pr-1">操作</span>
              </div>
              <div className="divide-y divide-border">
                {filteredLibrary.map((song, idx) => (
                  <div
                    key={song.key}
                    className="flex items-center justify-between gap-2 sm:grid sm:grid-cols-[2.25rem_minmax(0,1.4fr)_minmax(0,1fr)_5rem_5.5rem] sm:gap-3 py-2 px-2.5 hover:bg-muted/40 rounded transition-colors text-xs"
                  >
                    <span className="hidden sm:block font-mono tabular-nums text-muted-foreground text-right">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1 sm:contents">
                      <div className="font-medium text-foreground truncate min-w-0">
                        {song.name}
                      </div>
                      <div className="text-[11px] sm:text-xs text-muted-foreground truncate min-w-0">
                        {song.author.join(' / ') || '-'}
                      </div>
                    </div>
                    <div className="hidden sm:flex items-center gap-1">
                      <Badge variant="outline">{getPlatformLabel(song.from)}</Badge>
                    </div>
                    <div className="flex items-center justify-end gap-1 shrink-0">
                      <SimpleTooltip content="加入待播队列">
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label="加入待播"
                          onClick={() => onEnqueueSong(song)}
                        >
                          <ListPlus className="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="试听播放">
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label="试听播放"
                          onClick={() => onPlaySong(song)}
                        >
                          <Play className="size-3.5 text-primary" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="从曲库删除">
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label="从曲库删除"
                          onClick={() => void onDeleteSong(song)}
                        >
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      </SimpleTooltip>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={neteaseOpen}
        onOpenChange={setNeteaseOpen}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>从网易云歌单导入曲目</DialogTitle>
            <DialogDescription>
              粘贴网易云音乐歌单链接（如 music.163.com/playlist?id=123456）或纯数字 ID。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="flex gap-2">
              <Input
                value={neteaseInput}
                onChange={(e) => setNeteaseInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleParseNetease()
                }}
                placeholder="粘贴网易云歌单链接或歌单 ID"
                className="flex-1"
              />
              <Button
                disabled={neteaseLoading}
                onClick={() => void handleParseNetease()}
              >
                {neteaseLoading ? '解析中...' : '解析歌单'}
              </Button>
            </div>
            {neteaseSongs.length > 0 ? (
              <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
                <div className="flex-between">
                  <span className="text-xs text-muted-foreground tabular-nums">
                    共 {neteaseSongs.length} 首，已勾选 {selectedNeteaseKeys.length} 首
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => setSelectedNeteaseKeys(neteaseSongs.map((s) => s.key))}
                    >
                      全选
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => setSelectedNeteaseKeys([])}
                    >
                      取消全选
                    </Button>
                  </div>
                </div>
                <ScrollArea className="h-60 rounded border border-border bg-background p-2">
                  <div className="space-y-1">
                    {neteaseSongs.map((song) => {
                      const checked = selectedNeteaseKeys.includes(song.key)
                      return (
                        <label
                          key={song.key}
                          className="flex items-center gap-2 rounded p-1.5 hover:bg-muted/40 cursor-pointer text-xs select-none"
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(val) =>
                              setSelectedNeteaseKeys((prev) =>
                                val
                                  ? prev.includes(song.key)
                                    ? prev
                                    : [...prev, song.key]
                                  : prev.filter((k) => k !== song.key),
                              )
                            }
                          />
                          <span className="font-medium text-foreground truncate">{song.name}</span>
                          <span className="text-muted-foreground truncate">
                            - {song.author.join(' / ')}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </ScrollArea>
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setNeteaseOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={neteaseLoading || selectedNeteaseKeys.length === 0}
              onClick={() => void handleImportNetease()}
            >
              确认导入 ({selectedNeteaseKeys.length} 首)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function formatHistoryClock(ts: number): string {
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`
}

export function MusicHistoryTab({
  history,
  onRequeue,
  onClearHistory,
}: {
  history: MusicHistoryItem[]
  onRequeue: (item: MusicHistoryItem) => void
  onClearHistory: () => void
}) {
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'played' | 'cancelled'>('all')
  const [timelineOpen, setTimelineOpen] = useState(false)

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return history.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false
      if (!kw) return true
      return (
        entry.music.name.toLowerCase().includes(kw) ||
        entry.from.name.toLowerCase().includes(kw) ||
        entry.music.author.some((a) => a.toLowerCase().includes(kw))
      )
    })
  }, [history, keyword, statusFilter])

  const timelineText = useMemo(() => {
    const played = history.filter((e) => e.status === 'played').toReversed()
    const firstItem = played[0]
    if (!firstItem) return ''
    const firstTime = firstItem.time
    return played
      .map((entry) => {
        const offsetSec = Math.max(0, Math.floor((entry.time - firstTime) / 1000))
        const artist = entry.music.author.join('/') || ''
        return `${formatAudioTime(offsetSec)} ${entry.music.name}${artist ? ` - ${artist}` : ''} (${entry.from.name || '主播'})`
      })
      .join('\n')
  }, [history])

  const handleClearConfirm = async () => {
    const ok = await confirm({
      title: '清空点歌历史？',
      description: '将抹去当前浏览器保存的点歌历史流水记录。',
      confirmText: '确认清空',
      destructive: true,
    })
    if (ok) onClearHistory()
  }

  const handleCopyTimeline = async () => {
    if (!timelineText) return
    await navigator.clipboard.writeText(timelineText)
    toast.success('歌回时间轴已复制到剪贴板')
  }

  return (
    <div className="space-y-3">
      <Card>
        <CardContent className="p-3.5 flex-between flex-wrap gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-muted-foreground tabular-nums">
              共 {history.length} 条本地流水（最多保留 200 条）
            </span>
            <div className="flex items-center gap-1">
              {(
                [
                  ['all', '全部'],
                  ['played', '已播'],
                  ['cancelled', '已取消'],
                ] as const
              ).map(([val, label]) => (
                <Button
                  key={val}
                  size="xs"
                  variant={statusFilter === val ? 'secondary' : 'outline'}
                  onClick={() => setStatusFilter(val)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative w-48 max-w-full">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="搜索歌名、歌手或点歌人"
                className="pl-8 pr-7"
              />
              {keyword ? (
                <Button
                  size="icon-xs"
                  variant="ghost"
                  className="absolute right-1 top-1/2 -translate-y-1/2"
                  aria-label="清空搜索"
                  onClick={() => setKeyword('')}
                >
                  <X className="size-3" />
                </Button>
              ) : null}
            </div>
            <Button
              variant="outline"
              disabled={!timelineText}
              onClick={() => setTimelineOpen(true)}
            >
              <Clock className="size-3.5" />
              导出时间轴
            </Button>
            <Button
              variant="ghost"
              className="text-destructive hover:bg-destructive/10"
              disabled={history.length === 0}
              onClick={() => void handleClearConfirm()}
            >
              清空历史
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-3">
          {filtered.length === 0 ? (
            <Empty
              icon={<Clock className="size-7" />}
              title={
                keyword || statusFilter !== 'all'
                  ? '没有符合筛选条件的历史记录'
                  : '暂无点歌历史记录'
              }
            />
          ) : (
            <ScrollArea className="h-[480px]">
              <div className="hidden sm:grid grid-cols-[4.5rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)_5rem_2.5rem] items-center gap-2 px-2.5 pb-2 text-xs text-muted-foreground border-b border-border">
                <span>状态</span>
                <span>歌曲名称</span>
                <span>歌手</span>
                <span>点歌人</span>
                <span className="text-right">时间</span>
                <span className="text-right">操作</span>
              </div>
              <div className="divide-y divide-border">
                {filtered.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 sm:grid sm:grid-cols-[4.5rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)_5rem_2.5rem] sm:gap-2 py-2 px-2.5 text-xs hover:bg-muted/40 rounded transition-colors"
                  >
                    <div>
                      <Badge variant={entry.status === 'played' ? 'success' : 'destructive'}>
                        {entry.status === 'played' ? '已播' : '已取消'}
                      </Badge>
                    </div>
                    <div className="font-medium text-foreground truncate min-w-0">
                      {entry.music.name}
                    </div>
                    <div className="text-muted-foreground truncate min-w-0">
                      {entry.music.author.join(' / ') || '-'}
                    </div>
                    <div className="text-foreground truncate min-w-0">
                      {entry.from.name || '主播'}
                    </div>
                    <div className="font-mono tabular-nums text-muted-foreground text-right">
                      {formatHistoryClock(entry.time)}
                    </div>
                    <div className="flex justify-end">
                      <SimpleTooltip content="重新加入待播队列">
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label="重新加入待播队列"
                          onClick={() => onRequeue(entry)}
                        >
                          <ListPlus className="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={timelineOpen}
        onOpenChange={setTimelineOpen}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>导出歌回时间轴</DialogTitle>
            <DialogDescription>根据本次已播放点歌记录自动生成录播时间轴文本。</DialogDescription>
          </DialogHeader>
          <pre className="max-h-72 overflow-y-auto rounded-md border border-border bg-muted/30 p-3 text-xs font-mono whitespace-pre-wrap">
            {timelineText}
          </pre>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setTimelineOpen(false)}
            >
              关闭
            </Button>
            <Button
              variant="brand"
              onClick={() => void handleCopyTimeline()}
            >
              <Copy className="size-3.5" />
              复制全部
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
