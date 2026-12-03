import type {
  AddSongModel,
  GetApiSongListGetNeteaseListParams,
  GetApiSongListSearchNeteaseListParams,
  GetApiSongListSearchNeteaseParams,
  MergeDuplicateSongsModel,
  PostApiSongListUpsertBatchParams,
  ResponseSongModel,
  UpdateSongModel,
  UpsertSongsBatchResult,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  NumberField,
  RadioGroup,
  RadioGroupItem,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { CloudDownload, GitMerge, Search } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'

import { studioGet, studioPost } from '../../../auth/account'
import {
  DEMO_NETEASE_PREVIEW,
  normalizeSongModel,
  SONG_LANGUAGES,
  songToAddPayload,
  songToUpdatePayload,
  type SongModel,
} from './types'

function parseNeteasePlaylistId(raw: string): number | null {
  const input = raw.trim()
  if (!input) return null
  const idMatch = /[?&]id=(\d+)/.exec(input)
  if (idMatch?.[1]) {
    const parsed = Number(idMatch[1])
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null
  }
  const pure = Number(input)
  return Number.isInteger(pure) && pure > 0 ? pure : null
}

function normalizeDuplicateKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\(.*?\)|（.*?）/g, '')
    .replace(/[\s[\]【】「」『』·•.,，。!！?？\-_~～'"“”‘’]/g, '')
}

export function NeteaseImportDialog({
  open,
  onOpenChange,
  existingSongs,
  isDemoMode,
  onImported,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  existingSongs: SongModel[]
  isDemoMode: boolean
  onImported: (added: SongModel[]) => void
}) {
  const [tab, setTab] = useState('playlist')
  const [playlistInput, setPlaylistInput] = useState('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [previewFilter, setPreviewFilter] = useState('')
  const [fetchedSongs, setFetchedSongs] = useState<SongModel[]>([])
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [importing, setImporting] = useState(false)

  const parsedPlaylistId = useMemo(() => parseNeteasePlaylistId(playlistInput), [playlistInput])

  const existingIds = useMemo(
    () => new Set(existingSongs.filter((s) => s.from === 1 && s.id > 0).map((s) => s.id)),
    [existingSongs],
  )
  const existingNames = useMemo(
    () => new Set(existingSongs.map((s) => s.name.trim().toLowerCase())),
    [existingSongs],
  )

  const isAlreadyInList = useCallback(
    (song: SongModel) =>
      (song.id > 0 && existingIds.has(song.id)) ||
      existingNames.has(song.name.trim().toLowerCase()),
    [existingIds, existingNames],
  )

  const visibleSongs = useMemo(() => {
    const kw = previewFilter.trim().toLowerCase()
    if (!kw) return fetchedSongs
    return fetchedSongs.filter(
      (s) =>
        s.name.toLowerCase().includes(kw) || s.author.some((a) => a.toLowerCase().includes(kw)),
    )
  }, [fetchedSongs, previewFilter])

  const selectableSongs = useMemo(
    () => visibleSongs.filter((s) => !isAlreadyInList(s)),
    [visibleSongs, isAlreadyInList],
  )

  const handleFetchPlaylist = async () => {
    if (!parsedPlaylistId && !isDemoMode) {
      toast.warning('请输入有效的网易云歌单链接或数字 ID')
      return
    }
    setLoading(true)
    try {
      const list = isDemoMode
        ? DEMO_NETEASE_PREVIEW
        : (
            await studioGet<ResponseSongModel[]>('/api/song-list/get-netease-list', {
              params: { id: parsedPlaylistId ?? 0 } satisfies GetApiSongListGetNeteaseListParams,
            })
          ).map(normalizeSongModel)
      setFetchedSongs(list)
      setSelectedKeys(list.filter((s) => !isAlreadyInList(s)).map((s) => s.key))
      toast.success(`已读取 ${list.length} 首曲目`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '获取网易云歌单失败')
    } finally {
      setLoading(false)
    }
  }

  const handleSearchNetease = async () => {
    const kw = searchKeyword.trim()
    if (!kw) {
      toast.warning('请输入搜索关键词')
      return
    }
    setLoading(true)
    try {
      if (isDemoMode) {
        const lower = kw.toLowerCase()
        const matched = DEMO_NETEASE_PREVIEW.filter(
          (s) =>
            s.name.toLowerCase().includes(lower) ||
            s.author.some((a) => a.toLowerCase().includes(lower)),
        )
        const result = matched.length > 0 ? matched : DEMO_NETEASE_PREVIEW.slice(0, 3)
        setFetchedSongs(result)
        setSelectedKeys(result.filter((s) => !isAlreadyInList(s)).map((s) => s.key))
      } else {
        const list = await studioGet<ResponseSongModel[]>('/api/song-list/search-netease-list', {
          params: { keyword: kw, limit: 20 } satisfies GetApiSongListSearchNeteaseListParams,
        }).catch(async () => {
          const single = await studioGet<ResponseSongModel | null>(
            '/api/song-list/search-netease',
            { params: { keyword: kw } satisfies GetApiSongListSearchNeteaseParams },
          )
          return single ? [single] : []
        })
        const normalized = list.map(normalizeSongModel)
        setFetchedSongs(normalized)
        setSelectedKeys(normalized.filter((s) => !isAlreadyInList(s)).map((s) => s.key))
        toast.success(`找到 ${normalized.length} 首匹配结果`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '搜索网易云曲目失败')
    } finally {
      setLoading(false)
    }
  }

  const toggleKey = (key: string, checked: boolean) => {
    setSelectedKeys((prev) =>
      checked ? (prev.includes(key) ? prev : [...prev, key]) : prev.filter((k) => k !== key),
    )
  }

  const toggleAllSelectable = (checked: boolean) => {
    if (checked) {
      setSelectedKeys(Array.from(new Set([...selectedKeys, ...selectableSongs.map((s) => s.key)])))
    } else {
      const visibleSet = new Set(selectableSongs.map((s) => s.key))
      setSelectedKeys((prev) => prev.filter((k) => !visibleSet.has(k)))
    }
  }

  const handleConfirmImport = async () => {
    const chosen = fetchedSongs.filter((s) => selectedKeys.includes(s.key) && !isAlreadyInList(s))
    if (chosen.length === 0) {
      toast.warning('请至少勾选一首未在曲库中的歌曲')
      return
    }
    setImporting(true)
    try {
      const added = isDemoMode
        ? chosen.map((s, i) =>
            normalizeSongModel({
              ...s,
              key: `ne-demo-${Date.now()}-${i}`,
              from: 1,
            }),
          )
        : (
            await studioPost<ResponseSongModel[]>(
              '/api/song-list/add',
              chosen.map((s) => songToAddPayload({ ...s, from: 1 })) satisfies AddSongModel[],
            )
          ).map(normalizeSongModel)
      onImported(added)
      toast.success(`成功导入 ${added.length} 首网易云歌曲`)
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导入歌曲失败')
    } finally {
      setImporting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-1.5">
            <CloudDownload className="size-4 text-brand" />
            网易云歌单导入与搜曲
          </DialogTitle>
          <DialogDescription>
            粘贴网易云公开歌单链接/ID 批量拉取，或按关键词检索单曲后勾选导入。
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={(v) => setTab(String(v))}
        >
          <TabsList>
            <TabsTrigger value="playlist">歌单链接 / ID</TabsTrigger>
            <TabsTrigger value="search">搜索网易云曲目</TabsTrigger>
          </TabsList>

          <TabsContent
            value="playlist"
            className="pt-2 space-y-2.5"
          >
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Input
                  value={playlistInput}
                  onChange={(e) => setPlaylistInput(e.target.value)}
                  placeholder="粘贴 https://music.163.com/#/playlist?id=... 或歌单 ID"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleFetchPlaylist()
                  }}
                />
                {parsedPlaylistId ? (
                  <Badge
                    variant="success"
                    size="xs"
                    className="absolute right-2 top-1/2 -translate-y-1/2"
                  >
                    ID {parsedPlaylistId}
                  </Badge>
                ) : null}
              </div>
              <Button
                variant="brand"
                disabled={loading || (!parsedPlaylistId && !isDemoMode)}
                onClick={() => void handleFetchPlaylist()}
              >
                {loading ? '读取中...' : '预览歌单'}
              </Button>
            </div>
            {isDemoMode ? (
              <div className="text-[11px] text-muted-foreground">
                演示模式可直接点击「预览歌单」载入仿真网易云曲目列表。
              </div>
            ) : null}
          </TabsContent>

          <TabsContent
            value="search"
            className="pt-2"
          >
            <div className="flex items-center gap-2">
              <Input
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="输入歌名或歌手，如：YOASOBI / 晴天"
                className="flex-1"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSearchNetease()
                }}
              />
              <Button
                variant="brand"
                disabled={loading || !searchKeyword.trim()}
                onClick={() => void handleSearchNetease()}
              >
                <Search />
                {loading ? '搜索中...' : '搜索'}
              </Button>
            </div>
          </TabsContent>
        </Tabs>

        {fetchedSongs.length > 0 ? (
          <div className="space-y-2">
            <Separator />
            <div className="flex-between flex-wrap gap-2">
              <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none">
                <Checkbox
                  checked={
                    selectableSongs.length > 0 &&
                    selectableSongs.every((s) => selectedKeys.includes(s.key))
                  }
                  onCheckedChange={(val) => toggleAllSelectable(Boolean(val))}
                />
                <span>
                  全选可导入 ({selectedKeys.length} / {selectableSongs.length})
                </span>
              </label>
              <Input
                value={previewFilter}
                onChange={(e) => setPreviewFilter(e.target.value)}
                placeholder="在结果中筛选..."
                className="w-48"
              />
            </div>

            <ScrollArea className="h-64 rounded-md border border-border">
              <div className="divide-y divide-border">
                {visibleSongs.map((song) => {
                  const exists = isAlreadyInList(song)
                  const checked = selectedKeys.includes(song.key)
                  return (
                    <label
                      key={song.key}
                      className={`flex-between gap-2 px-3 py-2 text-xs ${
                        exists ? 'opacity-55 bg-muted/25' : 'cursor-pointer hover:bg-muted/35'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Checkbox
                          checked={checked}
                          disabled={exists}
                          onCheckedChange={(val) => toggleKey(song.key, Boolean(val))}
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-foreground truncate">
                            {song.name}
                            {song.translateName ? (
                              <span className="text-muted-foreground ml-1">
                                ({song.translateName})
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {song.author.join(' / ') || '未知歌手'}
                          </div>
                        </div>
                      </div>
                      {exists ? (
                        <Badge
                          variant="secondary"
                          size="xs"
                        >
                          已在歌单
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          size="xs"
                        >
                          {song.language[0] || '网易云'}
                        </Badge>
                      )}
                    </label>
                  )
                })}
              </div>
            </ScrollArea>
          </div>
        ) : (
          <Empty
            title="等待拉取曲目"
            description="输入网易云歌单 ID 或搜索关键词后将在此展示预览列表。"
          />
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            variant="brand"
            disabled={importing || selectedKeys.length === 0}
            onClick={() => void handleConfirmImport()}
          >
            {importing ? '导入中...' : `导入所选 (${selectedKeys.length})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function BatchTextImportDialog({
  open,
  onOpenChange,
  isDemoMode,
  onImported,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  isDemoMode: boolean
  onImported: (result: { added: SongModel[]; updated: SongModel[] }) => void
}) {
  const [text, setText] = useState('')
  const [defaultLang, setDefaultLang] = useState('中文')
  const [updateExisting, setUpdateExisting] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const parsedSongs = useMemo(() => {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    return lines.map((line, idx) => {
      const parts = line
        .split(/\s*[-—|｜\t]+\s*/)
        .map((p) => p.trim())
        .filter(Boolean)
      const name = parts[0] || `未命名曲目 ${idx + 1}`
      const artist = parts[1]
        ? parts[1]
            .split(/[/、,，]+/)
            .map((a) => a.trim())
            .filter(Boolean)
        : []
      const lang = parts[2] || defaultLang
      return normalizeSongModel({
        key: `text-line-${idx}`,
        id: -1,
        from: 0,
        name,
        author: artist,
        language: [lang],
        tags: [],
      })
    })
  }, [text, defaultLang])

  const handleSubmit = async () => {
    if (parsedSongs.length === 0) {
      toast.warning('请输入至少一行曲目文本')
      return
    }
    setSubmitting(true)
    try {
      if (isDemoMode) {
        const now = Date.now()
        onImported({
          added: parsedSongs.map((s, idx) => ({ ...s, key: `text-${now}-${idx}` })),
          updated: [],
        })
        toast.success(`成功导入 ${parsedSongs.length} 首曲目`)
      } else if (updateExisting) {
        const res = await studioPost<UpsertSongsBatchResult>(
          '/api/song-list/upsert-batch',
          parsedSongs.map(songToAddPayload) satisfies AddSongModel[],
          {
            params: { updateExisting: true } satisfies PostApiSongListUpsertBatchParams,
          },
        )
        const added = (res.added ?? []).map(normalizeSongModel)
        const updated = (res.updated ?? []).map(normalizeSongModel)
        onImported({ added, updated })
        toast.success(`导入完成：新增 ${added.length} 首，覆盖更新 ${updated.length} 首`)
      } else {
        const added = (
          await studioPost<ResponseSongModel[]>(
            '/api/song-list/add',
            parsedSongs.map(songToAddPayload) satisfies AddSongModel[],
          )
        ).map(normalizeSongModel)
        onImported({ added, updated: [] })
        toast.success(`成功新增 ${added.length} 首曲目`)
      }
      setText('')
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量导入失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>批量文本导入</DialogTitle>
          <DialogDescription>
            每行一首，支持「歌名 - 歌手 - 语种」格式（歌手与语种可省略，自动按默认语种补全）。
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">默认语种：</span>
              <Select
                value={defaultLang}
                onValueChange={(v) => {
                  if (v) setDefaultLang(v)
                }}
              >
                <SelectTrigger className="w-28">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SONG_LANGUAGES.map((lang) => (
                    <SelectItem
                      key={lang}
                      value={lang}
                    >
                      {lang}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none">
              <Checkbox
                checked={updateExisting}
                onCheckedChange={(v) => setUpdateExisting(Boolean(v))}
              />
              <span>同名曲目覆盖更新</span>
            </label>
          </div>

          <Textarea
            rows={8}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              '打上花火 - DAOKO - 日语\n晴天 - 周杰伦 - 中文\n夜に駆ける - YOASOBI - 日语'
            }
          />

          <div className="text-[11px] text-muted-foreground">
            当前已解析 <span className="font-medium text-foreground">{parsedSongs.length}</span>{' '}
            首曲目
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            variant="brand"
            disabled={submitting || parsedSongs.length === 0}
            onClick={() => void handleSubmit()}
          >
            {submitting ? '导入中...' : `确认导入 (${parsedSongs.length})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function DuplicateMergeDialog({
  open,
  onOpenChange,
  songs,
  isDemoMode,
  onMerged,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  songs: SongModel[]
  isDemoMode: boolean
  onMerged: (payload: { primary: SongModel; removedKeys: string[] }) => void
}) {
  const [selectedPrimary, setSelectedPrimary] = useState<Record<string, string>>({})
  const [mergingGroup, setMergingGroup] = useState<string | null>(null)

  const duplicateGroups = useMemo(() => {
    const map = new Map<string, SongModel[]>()
    for (const song of songs) {
      const norm = normalizeDuplicateKey(song.name)
      if (!norm) continue
      const list = map.get(norm) ?? []
      list.push(song)
      map.set(norm, list)
    }
    return Array.from(map.entries())
      .filter(([, items]) => items.length > 1)
      .map(([groupKey, items]) => {
        const sorted = [...items].toSorted(
          (a, b) =>
            (b.requestCount ?? 0) - (a.requestCount ?? 0) ||
            Number(Boolean(b.url)) - Number(Boolean(a.url)),
        )
        return {
          groupKey,
          items: sorted,
          defaultPrimaryKey: sorted[0]?.key ?? '',
        }
      })
  }, [songs])

  const handleMerge = async (group: (typeof duplicateGroups)[number]) => {
    const primaryKey = selectedPrimary[group.groupKey] || group.defaultPrimaryKey
    const primarySong = group.items.find((i) => i.key === primaryKey) ?? group.items[0]
    if (!primarySong) return
    const duplicateKeys = group.items.map((i) => i.key).filter((k) => k !== primarySong.key)
    if (duplicateKeys.length === 0) return

    setMergingGroup(group.groupKey)
    try {
      if (isDemoMode) {
        const mergedTags = Array.from(new Set(group.items.flatMap((i) => i.tags)))
        const mergedReq = group.items.reduce((sum, i) => sum + (i.requestCount ?? 0), 0)
        const merged: SongModel = {
          ...primarySong,
          tags: mergedTags,
          requestCount: mergedReq,
        }
        onMerged({ primary: merged, removedKeys: duplicateKeys })
        toast.success(`已合并 ${duplicateKeys.length} 首重复曲目至《${merged.name}》`)
      } else {
        const res = await studioPost<ResponseSongModel>('/api/song-list/merge-duplicates', {
          primaryKey: primarySong.key,
          duplicateKeys,
        } satisfies MergeDuplicateSongsModel)
        const normalized = normalizeSongModel(res)
        onMerged({ primary: normalized, removedKeys: duplicateKeys })
        toast.success(`已合并 ${duplicateKeys.length} 首重复曲目至《${normalized.name}》`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '合并重复曲目失败')
    } finally {
      setMergingGroup(null)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-1.5">
            <GitMerge className="size-4 text-brand" />
            重复曲目检测与合并
          </DialogTitle>
          <DialogDescription>
            按去空格与括号标点后的歌名自动检测疑似重复曲目。合并会保留主曲目、合并标签并汇总点播计数。
          </DialogDescription>
        </DialogHeader>

        {duplicateGroups.length === 0 ? (
          <Empty
            title="未发现重复曲目"
            description="当前歌单中所有曲目名称均无明显冲突。"
          />
        ) : (
          <ScrollArea className="max-h-[55vh] pr-2">
            <div className="space-y-3">
              {duplicateGroups.map((group) => {
                const currentPrimary = selectedPrimary[group.groupKey] || group.defaultPrimaryKey
                return (
                  <div
                    key={group.groupKey}
                    className="rounded-lg border border-border bg-card p-3 space-y-2"
                  >
                    <div className="flex-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge
                          variant="warning"
                          size="xs"
                        >
                          {group.items.length} 条疑似重复
                        </Badge>
                        <span className="text-xs font-medium text-foreground truncate">
                          {group.items[0]?.name}
                        </span>
                      </div>
                      <Button
                        size="xs"
                        variant="brand"
                        disabled={mergingGroup === group.groupKey}
                        onClick={() => void handleMerge(group)}
                      >
                        <GitMerge />
                        {mergingGroup === group.groupKey ? '合并中...' : '合并此组'}
                      </Button>
                    </div>

                    <RadioGroup
                      value={currentPrimary}
                      onValueChange={(val) =>
                        setSelectedPrimary((prev) => ({ ...prev, [group.groupKey]: String(val) }))
                      }
                      className="gap-1.5"
                    >
                      {group.items.map((item) => {
                        const isSelected = currentPrimary === item.key
                        return (
                          <label
                            key={item.key}
                            className={`flex-between gap-2 rounded-md border px-2.5 py-1.5 text-xs cursor-pointer transition-colors ${
                              isSelected
                                ? 'border-brand/60 bg-brand-soft/60'
                                : 'border-border/70 hover:bg-muted/35'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <RadioGroupItem value={item.key} />
                              <div className="min-w-0">
                                <div className="font-medium text-foreground truncate">
                                  {item.name}
                                  {isSelected ? (
                                    <span className="text-[11px] text-brand ml-1">
                                      (保留为主曲目)
                                    </span>
                                  ) : null}
                                </div>
                                <div className="text-[11px] text-muted-foreground truncate">
                                  {item.author.join(' / ') || '未知歌手'}
                                  {item.tags.length > 0 ? ` · ${item.tags.join(', ')}` : ''}
                                </div>
                              </div>
                            </div>
                            <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">
                              被点 {item.requestCount ?? 0} 次
                            </span>
                          </label>
                        )
                      })}
                    </RadioGroup>
                  </div>
                )
              })}
            </div>
          </ScrollArea>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function BatchEditSongsDialog({
  open,
  onOpenChange,
  selectedSongs,
  isDemoMode,
  onUpdated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedSongs: SongModel[]
  isDemoMode: boolean
  onUpdated: (updated: SongModel[]) => void
}) {
  const [applyLanguage, setApplyLanguage] = useState(false)
  const [language, setLanguage] = useState('中文')
  const [applyTags, setApplyTags] = useState(false)
  const [tagsText, setTagsText] = useState('')
  const [applyScPrice, setApplyScPrice] = useState(false)
  const [scPrice, setScPrice] = useState(0)
  const [applyRequire, setApplyRequire] = useState(false)
  const [needJianzhang, setNeedJianzhang] = useState(false)
  const [needTidu, setNeedTidu] = useState(false)
  const [needZongdu, setNeedZongdu] = useState(false)
  const [applyPin, setApplyPin] = useState(false)
  const [pinned, setPinned] = useState(true)
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (!applyLanguage && !applyTags && !applyScPrice && !applyRequire && !applyPin) {
      toast.warning('请至少勾选一项要批量修改的字段')
      return
    }
    const parsedTags = tagsText
      .split(/[,，、\s]+/)
      .map((t) => t.trim())
      .filter(Boolean)

    const nextSongs: SongModel[] = selectedSongs.map((song) => {
      const nextOptions = {
        needJianzhang: applyRequire ? needJianzhang : Boolean(song.options?.needJianzhang),
        needTidu: applyRequire ? needTidu : Boolean(song.options?.needTidu),
        needZongdu: applyRequire ? needZongdu : Boolean(song.options?.needZongdu),
        scMinPrice: applyScPrice
          ? scPrice > 0
            ? scPrice
            : null
          : (song.options?.scMinPrice ?? null),
        fanMedalMinLevel: song.options?.fanMedalMinLevel ?? null,
      }
      return {
        ...song,
        language: applyLanguage ? [language] : song.language,
        tags: applyTags ? Array.from(new Set([...song.tags, ...parsedTags])) : song.tags,
        isPinned: applyPin ? pinned : song.isPinned,
        options: nextOptions,
      }
    })

    setSaving(true)
    try {
      if (!isDemoMode) {
        const res = await studioPost<ResponseSongModel[]>(
          '/api/song-list/update-batch',
          nextSongs.map(songToUpdatePayload) satisfies UpdateSongModel[],
        )
        onUpdated(res.length > 0 ? res.map(normalizeSongModel) : nextSongs)
      } else {
        onUpdated(nextSongs)
      }
      toast.success(`已批量更新 ${nextSongs.length} 首歌曲`)
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量更新失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>批量编辑曲目（已选 {selectedSongs.length} 首）</DialogTitle>
          <DialogDescription>勾选需要修改的字段，未勾选的字段将保留原值。</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="rounded-md border border-border p-2.5 space-y-2">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <Checkbox
                checked={applyLanguage}
                onCheckedChange={(v) => setApplyLanguage(Boolean(v))}
              />
              <span>修改语种</span>
            </label>
            {applyLanguage ? (
              <Select
                value={language}
                onValueChange={(v) => {
                  if (v) setLanguage(v)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SONG_LANGUAGES.map((l) => (
                    <SelectItem
                      key={l}
                      value={l}
                    >
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </div>

          <div className="rounded-md border border-border p-2.5 space-y-2">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <Checkbox
                checked={applyTags}
                onCheckedChange={(v) => setApplyTags(Boolean(v))}
              />
              <span>追加标签</span>
            </label>
            {applyTags ? (
              <Input
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="多个标签用逗号分隔，如：主打, 热门"
              />
            ) : null}
          </div>

          <div className="rounded-md border border-border p-2.5 space-y-2">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <Checkbox
                checked={applyScPrice}
                onCheckedChange={(v) => setApplyScPrice(Boolean(v))}
              />
              <span>修改 SC 最低金额（0 表示不限）</span>
            </label>
            {applyScPrice ? (
              <NumberField
                min={0}
                max={2000}
                step={10}
                value={scPrice}
                onValueChange={(v) => {
                  if (v !== null) setScPrice(v)
                }}
              />
            ) : null}
          </div>

          <div className="rounded-md border border-border p-2.5 space-y-2">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <Checkbox
                checked={applyRequire}
                onCheckedChange={(v) => setApplyRequire(Boolean(v))}
              />
              <span>修改大航海点歌门槛</span>
            </label>
            {applyRequire ? (
              <div className="flex items-center gap-4 pt-1 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={needJianzhang}
                    onCheckedChange={(v) => setNeedJianzhang(Boolean(v))}
                  />
                  <span>舰长</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={needTidu}
                    onCheckedChange={(v) => setNeedTidu(Boolean(v))}
                  />
                  <span>提督</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={needZongdu}
                    onCheckedChange={(v) => setNeedZongdu(Boolean(v))}
                  />
                  <span>总督</span>
                </label>
              </div>
            ) : null}
          </div>

          <div className="rounded-md border border-border p-2.5 flex-between">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <Checkbox
                checked={applyPin}
                onCheckedChange={(v) => setApplyPin(Boolean(v))}
              />
              <span>批量置顶状态</span>
            </label>
            {applyPin ? (
              <FormField label="">
                <Switch
                  checked={pinned}
                  onCheckedChange={setPinned}
                />
              </FormField>
            ) : null}
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            variant="brand"
            disabled={saving}
            onClick={() => void handleSave()}
          >
            {saving ? '更新中...' : '应用批量修改'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
