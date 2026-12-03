import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  SongPlatform,
  type AddSongModel,
  type BiliCollectionVideoItem,
  type PostApiSongListDeleteParams,
  type ResponseSongModel,
  type UpdateSongModel,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Card,
  CardContent,
  Checkbox,
  confirm,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Empty,
  FormField,
  Input,
  NumberField,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  SimpleTooltip,
  Skeleton,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toast,
} from '@vtsuru/ui'
import {
  ArrowDown,
  ArrowUp,
  CloudDownload,
  Download,
  Edit3,
  ExternalLink,
  FolderOpen,
  GitMerge,
  LayoutTemplate,
  Link2,
  MoreHorizontal,
  Music,
  Pin,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'

import { studioGet, studioPost } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { getStudioOrigin } from './_helpers'
import { BatchCompleteSongsDialog } from './song-list/BatchCompleteSongsDialog'
import { FiveSingImportDialog } from './song-list/FiveSingImportDialog'
import { LocalSongImportDialog } from './song-list/LocalSongImportDialog'
import { SongCsvImportDialog } from './song-list/SongCsvImportDialog'
import {
  BatchEditSongsDialog,
  BatchTextImportDialog,
  DuplicateMergeDialog,
  NeteaseImportDialog,
} from './song-list/SongImportDialogs'
import { SongTemplateSheet } from './song-list/SongTemplateSheet'
import {
  DEMO_SONGS,
  EMPTY_SONG_FORM,
  normalizeSongModel,
  PROFICIENCY_OPTIONS,
  SONG_LANGUAGES,
  songToAddPayload,
  songToUpdatePayload,
  type SongFormValues,
  type SongModel,
} from './song-list/types'
import { BiliCollectionImportDialog } from './video-collect/BiliCollectionImportDialog'
import { normalizeBiliCoverUrl } from './video-collect/utils'

function escapeCsvCell(v: string): string {
  return `"${v.replaceAll('"', '""')}"`
}

function exportSongsCsv(songs: SongModel[], accountName: string) {
  const header = [
    '歌名',
    '翻译名',
    '歌手',
    '语种',
    '标签',
    '熟练度',
    'SC门槛',
    '置顶',
    '备注',
    '试听链接',
  ]
  const rows = songs.map((s) =>
    [
      s.name,
      s.translateName ?? '',
      s.author.join('/'),
      s.language.join(','),
      s.tags.join(','),
      s.proficiency ?? '',
      s.options?.scMinPrice ? String(s.options.scMinPrice) : '0',
      s.isPinned ? '是' : '否',
      s.description ?? '',
      s.url ?? '',
    ]
      .map(escapeCsvCell)
      .join(','),
  )
  const content = `\uFEFF${[header.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `歌单_${accountName || 'export'}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export default function SongListManagePage() {
  const queryClient = useQueryClient()
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const accountId = account?.id

  const [demoSongs, setDemoSongs] = useState<SongModel[]>(DEMO_SONGS)
  const [keyword, setKeyword] = useState('')
  const [languageFilter, setLanguageFilter] = useState('all')
  const [tagFilter, setTagFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])

  const [editOpen, setEditOpen] = useState(false)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [form, setForm] = useState<SongFormValues>(EMPTY_SONG_FORM)
  const [isSaving, setIsSaving] = useState(false)

  const [neteaseOpen, setNeteaseOpen] = useState(false)
  const [csvImportOpen, setCsvImportOpen] = useState(false)
  const [fiveSingOpen, setFiveSingOpen] = useState(false)
  const [localImportOpen, setLocalImportOpen] = useState(false)
  const [biliImportOpen, setBiliImportOpen] = useState(false)
  const [textImportOpen, setTextImportOpen] = useState(false)
  const [duplicateOpen, setDuplicateOpen] = useState(false)
  const [completeOpen, setCompleteOpen] = useState(false)
  const [batchEditOpen, setBatchEditOpen] = useState(false)
  const [templateSheetOpen, setTemplateSheetOpen] = useState(false)

  const songsQuery = useQuery({
    queryKey: ['song-list', 'manage', accountId],
    queryFn: async () => {
      const list = await studioGet<ResponseSongModel[]>('/api/song-list/get', {
        params: accountId ? { id: String(accountId) } : undefined,
      })
      return list.map(normalizeSongModel)
    },
    enabled: !isDemoMode && Boolean(accountId),
    staleTime: 20_000,
    retry: false,
  })

  const songs = useMemo(
    () => (isDemoMode ? demoSongs : (songsQuery.data ?? [])),
    [isDemoMode, demoSongs, songsQuery.data],
  )

  const setSongs = useCallback(
    (updater: SongModel[] | ((prev: SongModel[]) => SongModel[])) => {
      if (isDemoMode) {
        setDemoSongs(updater)
        return
      }
      queryClient.setQueryData<SongModel[]>(['song-list', 'manage', accountId], (prev) => {
        const current = prev ?? []
        return typeof updater === 'function' ? updater(current) : updater
      })
    },
    [isDemoMode, queryClient, accountId],
  )

  function applyImportedSongs({ added, updated }: { added: SongModel[]; updated: SongModel[] }) {
    const updates = new Map(updated.map((song) => [song.key, song]))
    setSongs((previous) => [
      ...added,
      ...previous.map((song) => {
        const update = updates.get(song.key)
        return update
          ? { ...update, requestCount: song.requestCount, finishCount: song.finishCount }
          : song
      }),
    ])
  }

  async function importBiliCollection(items: BiliCollectionVideoItem[]) {
    const names = new Set(songs.map(({ name }) => name.trim().toLowerCase()))
    const payload: AddSongModel[] = []
    for (const item of items) {
      const name = item.title.trim()
      const key = name.toLowerCase()
      if (!name || names.has(key)) continue
      names.add(key)
      payload.push({
        id: -1,
        name,
        from: SongPlatform.Custom,
        author: item.ownerName ? [item.ownerName] : [],
        url: `https://www.bilibili.com/video/${item.bvid}`,
        cover: normalizeBiliCoverUrl(item.cover) || undefined,
        tags: item.tags.slice(0, 5),
        language: [],
      })
    }
    if (payload.length === 0) {
      toast.info('所选视频标题均已在歌单中')
      return
    }
    const added = isDemoMode
      ? payload.map((song) =>
          normalizeSongModel({
            ...song,
            tags: song.tags ?? [],
            aliases: [],
            lyricOffsetMs: undefined,
          }),
        )
      : (await studioPost<ResponseSongModel[]>('/api/song-list/add', payload)).map(
          normalizeSongModel,
        )
    applyImportedSongs({ added, updated: [] })
    toast.success(`已从 B 站收藏夹 / 合集导入 ${added.length} 首曲目`)
  }

  const publicSongListUrl = `${getStudioOrigin()}/@${encodeURIComponent(account?.name || 'demo')}/songs`

  const allLanguages = useMemo(() => {
    const set = new Set<string>(SONG_LANGUAGES)
    for (const s of songs) {
      for (const l of s.language) {
        if (l) set.add(l)
      }
    }
    return Array.from(set)
  }, [songs])

  const allTags = useMemo(() => {
    const set = new Set<string>()
    for (const s of songs) {
      for (const t of s.tags) {
        if (t) set.add(t)
      }
    }
    return Array.from(set)
  }, [songs])

  const sortedSongs = useMemo(() => {
    return [...songs].toSorted((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1
      const orderA = a.sortOrder ?? Number.MAX_SAFE_INTEGER
      const orderB = b.sortOrder ?? Number.MAX_SAFE_INTEGER
      if (orderA !== orderB) return orderA - orderB
      return (b.createTime ?? 0) - (a.createTime ?? 0)
    })
  }, [songs])

  const filteredSongs = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return sortedSongs.filter((song) => {
      if (languageFilter !== 'all' && !song.language.includes(languageFilter)) return false
      if (tagFilter !== 'all' && !song.tags.includes(tagFilter)) return false
      if (statusFilter === 'pinned' && !song.isPinned) return false
      if (statusFilter === 'sc' && !(song.options?.scMinPrice && song.options.scMinPrice > 0))
        return false
      if (statusFilter === 'disabled' && !song.isDisabled) return false
      if (!q) return true
      return (
        song.name.toLowerCase().includes(q) ||
        (song.translateName?.toLowerCase().includes(q) ?? false) ||
        song.author.some((a) => a.toLowerCase().includes(q)) ||
        song.tags.some((t) => t.toLowerCase().includes(q)) ||
        (song.description?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [sortedSongs, keyword, languageFilter, tagFilter, statusFilter])

  const isFiltering =
    Boolean(keyword.trim()) ||
    languageFilter !== 'all' ||
    tagFilter !== 'all' ||
    statusFilter !== 'all'

  const selectedSongs = useMemo(() => {
    const set = new Set(selectedKeys)
    return songs.filter((s) => set.has(s.key))
  }, [songs, selectedKeys])

  const allFilteredSelected =
    filteredSongs.length > 0 && filteredSongs.every((s) => selectedKeys.includes(s.key))

  const toggleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedKeys(Array.from(new Set([...selectedKeys, ...filteredSongs.map((s) => s.key)])))
    } else {
      const visible = new Set(filteredSongs.map((s) => s.key))
      setSelectedKeys((prev) => prev.filter((k) => !visible.has(k)))
    }
  }

  const toggleSelectRow = (key: string, checked: boolean) => {
    setSelectedKeys((prev) =>
      checked ? (prev.includes(key) ? prev : [...prev, key]) : prev.filter((k) => k !== key),
    )
  }

  const openCreate = () => {
    setEditingKey(null)
    setForm(EMPTY_SONG_FORM)
    setEditOpen(true)
  }

  const openEdit = (song: SongModel) => {
    setEditingKey(song.key)
    setForm({
      name: song.name,
      translateName: song.translateName ?? '',
      authorText: song.author.join(' / '),
      language: song.language[0] || '中文',
      tagsText: song.tags.join(', '),
      description: song.description ?? '',
      proficiency: song.proficiency || '未标注',
      scMinPrice: song.options?.scMinPrice ?? 0,
      needJianzhang: Boolean(song.options?.needJianzhang),
      needTidu: Boolean(song.options?.needTidu),
      needZongdu: Boolean(song.options?.needZongdu),
      fanMedalMinLevel: song.options?.fanMedalMinLevel ?? 0,
      isPinned: song.isPinned,
      isDisabled: song.isDisabled,
      url: song.url ?? '',
    })
    setEditOpen(true)
  }

  const handleSaveSong = async () => {
    const name = form.name.trim()
    if (!name) {
      toast.warning('请填写歌曲名称')
      return
    }
    const authors = form.authorText
      .split(/[/、,，]+/)
      .map((a) => a.trim())
      .filter(Boolean)
    const tags = form.tagsText
      .split(/[,，、\s]+/)
      .map((t) => t.trim())
      .filter(Boolean)
    const existing = editingKey ? songs.find((s) => s.key === editingKey) : undefined
    const nextModel = normalizeSongModel({
      ...existing,
      key: existing?.key ?? `song-${Date.now()}`,
      id: existing?.id ?? -1,
      from: existing?.from ?? 0,
      name,
      translateName: form.translateName.trim() || null,
      author: authors,
      language: [form.language],
      tags,
      description: form.description.trim() || null,
      proficiency: form.proficiency === '未标注' ? null : form.proficiency,
      isPinned: form.isPinned,
      isDisabled: form.isDisabled,
      url: form.url.trim() || null,
      options: {
        needJianzhang: form.needJianzhang,
        needTidu: form.needTidu,
        needZongdu: form.needZongdu,
        scMinPrice: form.scMinPrice > 0 ? form.scMinPrice : null,
        fanMedalMinLevel: form.fanMedalMinLevel > 0 ? form.fanMedalMinLevel : null,
      },
    })

    setIsSaving(true)
    try {
      if (editingKey) {
        const saved = isDemoMode
          ? nextModel
          : normalizeSongModel(
              await studioPost<ResponseSongModel>(
                '/api/song-list/update',
                songToUpdatePayload(nextModel) satisfies UpdateSongModel,
              ),
            )
        setSongs((prev) => prev.map((s) => (s.key === editingKey ? saved : s)))
        toast.success('歌曲信息已更新')
      } else {
        const addedList = isDemoMode
          ? [nextModel]
          : (
              await studioPost<ResponseSongModel[]>('/api/song-list/add', [
                songToAddPayload(nextModel),
              ] satisfies AddSongModel[])
            ).map(normalizeSongModel)
        setSongs((prev) => [...addedList, ...prev])
        toast.success('已添加歌曲到歌单')
      }
      setEditOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存歌曲失败')
    } finally {
      setIsSaving(false)
    }
  }

  const handleTogglePin = async (song: SongModel) => {
    const nextSong: SongModel = { ...song, isPinned: !song.isPinned }
    setSongs((prev) => prev.map((s) => (s.key === song.key ? nextSong : s)))
    try {
      if (!isDemoMode) {
        await studioPost<ResponseSongModel>(
          '/api/song-list/update',
          songToUpdatePayload(nextSong) satisfies UpdateSongModel,
        )
      }
      toast.success(nextSong.isPinned ? `已置顶「${song.name}」` : `已取消置顶「${song.name}」`)
    } catch (err) {
      setSongs((prev) => prev.map((s) => (s.key === song.key ? song : s)))
      toast.error(err instanceof Error ? err.message : '切换置顶失败')
    }
  }

  const handleMoveOrder = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta
    if (isFiltering || targetIdx < 0 || targetIdx >= sortedSongs.length) return
    const current = sortedSongs[index]
    const sibling = sortedSongs[targetIdx]
    if (!current || !sibling || current.isPinned !== sibling.isPinned) return

    const reordered = [...sortedSongs]
    reordered[index] = sibling
    reordered[targetIdx] = current
    const withOrder = reordered.map((item, idx) => ({ ...item, sortOrder: idx }))
    const prevSongs = songs
    setSongs(withOrder)

    try {
      if (!isDemoMode) {
        await studioPost<number>(
          '/api/song-list/reorder',
          withOrder.map((s) => s.key) satisfies string[],
        )
      }
    } catch (err) {
      setSongs(prevSongs)
      toast.error(err instanceof Error ? err.message : '保存排序失败')
    }
  }

  const handleDeleteSong = async (song: SongModel) => {
    const ok = await confirm({
      title: `删除歌曲「${song.name}」？`,
      description: '删除后该曲目将立即从公开歌单中移除。',
      confirmText: '确认删除',
      destructive: true,
    })
    if (!ok) return
    try {
      if (!isDemoMode) {
        await studioPost('/api/song-list/delete', undefined, {
          params: { key: song.key } satisfies PostApiSongListDeleteParams,
        })
      }
      setSongs((prev) => prev.filter((s) => s.key !== song.key))
      setSelectedKeys((prev) => prev.filter((k) => k !== song.key))
      toast.success('歌曲已删除')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    }
  }

  const handleBatchDelete = async () => {
    if (selectedKeys.length === 0) return
    const ok = await confirm({
      title: `批量删除 ${selectedKeys.length} 首歌曲？`,
      description: '删除后不可恢复，请确认已选曲目。',
      confirmText: '确认删除',
      destructive: true,
    })
    if (!ok) return
    try {
      if (!isDemoMode) {
        await studioPost<number>('/api/song-list/delete-batch', selectedKeys satisfies string[])
      }
      const delSet = new Set(selectedKeys)
      setSongs((prev) => prev.filter((s) => !delSet.has(s.key)))
      setSelectedKeys([])
      toast.success(`已删除 ${delSet.size} 首歌曲`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量删除失败')
    }
  }

  const handleBatchPin = async (pin: boolean) => {
    if (selectedSongs.length === 0) return
    const nextList = selectedSongs.map((s) => ({ ...s, isPinned: pin }))
    try {
      if (!isDemoMode) {
        await studioPost<ResponseSongModel[]>(
          '/api/song-list/update-batch',
          nextList.map(songToUpdatePayload) satisfies UpdateSongModel[],
        )
      }
      const map = new Map(nextList.map((s) => [s.key, s]))
      setSongs((prev) => prev.map((s) => map.get(s.key) ?? s))
      toast.success(pin ? `已批量置顶 ${nextList.length} 首` : `已取消置顶 ${nextList.length} 首`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量操作失败')
    }
  }

  const pinnedCount = songs.filter((s) => s.isPinned).length
  const scCount = songs.filter((s) => (s.options?.scMinPrice ?? 0) > 0).length
  const langCount = new Set(songs.flatMap((s) => s.language)).size

  return (
    <div className="space-y-4">
      <PageHeader
        title="歌单管理"
        description="维护演唱曲库、点歌门槛与公开展示模板，支持网易云导入、查重合并与批量编辑。"
        badge={
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant="brand">共 {songs.length} 首</Badge>
            <Badge variant="secondary">置顶 {pinnedCount}</Badge>
            <Badge variant="outline">SC 门槛 {scCount}</Badge>
            <Badge variant="outline">{langCount} 语种</Badge>
          </div>
        }
        actions={
          <>
            <CopyButton
              text={publicSongListUrl}
              label="复制歌单链接"
              toastMessage="公开歌单链接已复制"
            />
            <Button
              variant="outline"
              onClick={() => window.open(publicSongListUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink />
              公开页
            </Button>
            <Button
              variant="outline"
              onClick={() => setTemplateSheetOpen(true)}
            >
              <LayoutTemplate />
              展示模板
            </Button>
            <Button
              variant="outline"
              onClick={() => setNeteaseOpen(true)}
            >
              <CloudDownload />
              网易云导入
            </Button>
            <Button
              variant="brand"
              onClick={openCreate}
            >
              <Plus />
              新增歌曲
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label="更多操作"
                  />
                }
              >
                <MoreHorizontal />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setTextImportOpen(true)}>
                  <Upload className="size-3.5" />
                  批量文本导入
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setCsvImportOpen(true)}>
                  <Upload className="size-3.5" />
                  从 CSV 导入 / 回导更新
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setBiliImportOpen(true)}>
                  <CloudDownload className="size-3.5" />
                  从 B 站收藏夹 / 合集导入
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setFiveSingOpen(true)}>
                  <Music className="size-3.5" />
                  5sing 搜索导入
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setLocalImportOpen(true)}>
                  <FolderOpen className="size-3.5" />
                  从本地目录导入
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setCompleteOpen(true)}
                  disabled={!songs.length}
                >
                  <Sparkles className="size-3.5" />
                  批量补全曲目信息
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setDuplicateOpen(true)}>
                  <GitMerge className="size-3.5" />
                  重复曲目检测与合并
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => {
                    if (songs.length === 0) {
                      toast.warning('暂无歌曲可导出')
                      return
                    }
                    exportSongsCsv(songs, account?.name || 'demo')
                    toast.success('歌单 CSV 已导出')
                  }}
                >
                  <Download className="size-3.5" />
                  导出为 CSV
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    if (!isDemoMode) void songsQuery.refetch()
                    else toast.info('演示模式数据已同步')
                  }}
                >
                  <RefreshCw className="size-3.5" />
                  刷新曲库
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <Card>
        <CardContent className="p-3.5 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-52">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="搜索歌名、译名、歌手、标签或备注..."
                className="pl-8"
              />
            </div>

            <Select
              value={languageFilter}
              onValueChange={(v) => {
                if (v) setLanguageFilter(v)
              }}
            >
              <SelectTrigger className="w-28">
                <SelectValue placeholder="语种" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部语种</SelectItem>
                {allLanguages.map((lang) => (
                  <SelectItem
                    key={lang}
                    value={lang}
                  >
                    {lang}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={tagFilter}
              onValueChange={(v) => {
                if (v) setTagFilter(v)
              }}
            >
              <SelectTrigger className="w-32">
                <SelectValue placeholder="标签" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部标签</SelectItem>
                {allTags.map((tag) => (
                  <SelectItem
                    key={tag}
                    value={tag}
                  >
                    {tag}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(v) => {
                if (v) setStatusFilter(v)
              }}
            >
              <SelectTrigger className="w-32">
                <SelectValue placeholder="状态" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部状态</SelectItem>
                <SelectItem value="pinned">仅置顶</SelectItem>
                <SelectItem value="sc">含 SC 门槛</SelectItem>
                <SelectItem value="disabled">暂不接歌</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {selectedKeys.length > 0 ? (
            <div className="flex-between flex-wrap gap-2 rounded-md border border-brand/35 bg-brand-soft/60 px-3 py-2 text-xs">
              <div className="flex items-center gap-2 font-medium text-foreground">
                <span>已选择 {selectedKeys.length} 首曲目</span>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => setSelectedKeys([])}
                >
                  清空选择
                </Button>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => setBatchEditOpen(true)}
                >
                  <SlidersHorizontal />
                  批量编辑
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => void handleBatchPin(true)}
                >
                  <Pin />
                  批量置顶
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => void handleBatchPin(false)}
                >
                  取消置顶
                </Button>
                <Button
                  size="xs"
                  variant="destructive"
                  onClick={() => void handleBatchDelete()}
                >
                  <Trash2 />
                  批量删除
                </Button>
              </div>
            </div>
          ) : null}

          {!isDemoMode && songsQuery.isPending ? (
            <div className="space-y-2 py-2">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton
                  key={i}
                  className="h-9 w-full"
                />
              ))}
            </div>
          ) : filteredSongs.length === 0 ? (
            <Empty
              icon={<Music className="size-8" />}
              title="暂无符合条件的歌曲"
              description="可直接新增单曲、导入网易云歌单，或调整上方筛选条件。"
              action={
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setNeteaseOpen(true)}
                  >
                    网易云导入
                  </Button>
                  <Button
                    variant="brand"
                    onClick={openCreate}
                  >
                    新增歌曲
                  </Button>
                </div>
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-9">
                    <Checkbox
                      checked={allFilteredSelected}
                      onCheckedChange={(v) => toggleSelectAll(Boolean(v))}
                      aria-label="全选当前列表"
                    />
                  </TableHead>
                  <TableHead>歌名与备注</TableHead>
                  <TableHead>歌手</TableHead>
                  <TableHead>语种</TableHead>
                  <TableHead>标签</TableHead>
                  <TableHead>点歌门槛 / SC</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSongs.map((song, idx) => {
                  const checked = selectedKeys.includes(song.key)
                  const opts = song.options
                  const canMoveUp =
                    !isFiltering &&
                    idx > 0 &&
                    Boolean(filteredSongs[idx - 1]?.isPinned) === song.isPinned
                  const canMoveDown =
                    !isFiltering &&
                    idx < filteredSongs.length - 1 &&
                    Boolean(filteredSongs[idx + 1]?.isPinned) === song.isPinned

                  return (
                    <TableRow
                      key={song.key}
                      className={song.isDisabled ? 'opacity-60' : undefined}
                    >
                      <TableCell>
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(v) => toggleSelectRow(song.key, Boolean(v))}
                          aria-label={`选择 ${song.name}`}
                        />
                      </TableCell>
                      <TableCell className="max-w-64">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {song.isPinned ? (
                            <Badge
                              variant="brand"
                              size="xs"
                            >
                              置顶
                            </Badge>
                          ) : null}
                          {song.isDisabled ? (
                            <Badge
                              variant="secondary"
                              size="xs"
                            >
                              暂不接歌
                            </Badge>
                          ) : null}
                          <span className="font-medium text-foreground truncate">{song.name}</span>
                          {song.translateName ? (
                            <span className="text-[11px] text-muted-foreground truncate">
                              ({song.translateName})
                            </span>
                          ) : null}
                          {song.url ? (
                            <SimpleTooltip content="打开试听链接">
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                aria-label="试听链接"
                                onClick={() =>
                                  window.open(song.url ?? '', '_blank', 'noopener,noreferrer')
                                }
                              >
                                <Link2 className="text-brand" />
                              </Button>
                            </SimpleTooltip>
                          ) : null}
                        </div>
                        {song.description ? (
                          <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                            {song.description}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-36 truncate">
                        {song.author.join(' / ') || '-'}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {song.language.map((l) => (
                            <Badge
                              key={l}
                              variant="outline"
                              size="xs"
                            >
                              {l}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-40">
                        <div className="flex flex-wrap gap-1">
                          {song.proficiency ? (
                            <Badge
                              variant="success"
                              size="xs"
                            >
                              {song.proficiency}
                            </Badge>
                          ) : null}
                          {song.tags.map((tag) => (
                            <Badge
                              key={tag}
                              variant="secondary"
                              size="xs"
                            >
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1 tabular-nums">
                          {opts?.scMinPrice && opts.scMinPrice > 0 ? (
                            <Badge
                              variant="warning"
                              size="xs"
                            >
                              SC ¥{opts.scMinPrice}
                            </Badge>
                          ) : null}
                          {opts?.needJianzhang ? (
                            <Badge
                              variant="brand"
                              size="xs"
                            >
                              舰长
                            </Badge>
                          ) : null}
                          {opts?.needTidu ? (
                            <Badge
                              variant="brand"
                              size="xs"
                            >
                              提督
                            </Badge>
                          ) : null}
                          {opts?.needZongdu ? (
                            <Badge
                              variant="brand"
                              size="xs"
                            >
                              总督
                            </Badge>
                          ) : null}
                          {opts?.fanMedalMinLevel && opts.fanMedalMinLevel > 0 ? (
                            <Badge
                              variant="outline"
                              size="xs"
                            >
                              牌 Lv.{opts.fanMedalMinLevel}
                            </Badge>
                          ) : null}
                          {!(opts?.scMinPrice && opts.scMinPrice > 0) &&
                          !opts?.needJianzhang &&
                          !opts?.needTidu &&
                          !opts?.needZongdu &&
                          !(opts?.fanMedalMinLevel && opts.fanMedalMinLevel > 0) ? (
                            <span className="text-muted-foreground">免费</span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-0.5">
                          <SimpleTooltip content="上移排序">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              disabled={!canMoveUp}
                              aria-label="上移"
                              onClick={() => void handleMoveOrder(idx, -1)}
                            >
                              <ArrowUp />
                            </Button>
                          </SimpleTooltip>
                          <SimpleTooltip content="下移排序">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              disabled={!canMoveDown}
                              aria-label="下移"
                              onClick={() => void handleMoveOrder(idx, 1)}
                            >
                              <ArrowDown />
                            </Button>
                          </SimpleTooltip>
                          <SimpleTooltip content={song.isPinned ? '取消置顶' : '置顶歌曲'}>
                            <Button
                              variant={song.isPinned ? 'secondary' : 'ghost'}
                              size="icon-xs"
                              aria-label="切换置顶"
                              onClick={() => void handleTogglePin(song)}
                            >
                              <Pin className={song.isPinned ? 'text-brand' : ''} />
                            </Button>
                          </SimpleTooltip>
                          <SimpleTooltip content="编辑歌曲">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              aria-label="编辑歌曲"
                              onClick={() => openEdit(song)}
                            >
                              <Edit3 />
                            </Button>
                          </SimpleTooltip>
                          <SimpleTooltip content="删除歌曲">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              aria-label="删除歌曲"
                              onClick={() => void handleDeleteSong(song)}
                            >
                              <Trash2 className="text-destructive" />
                            </Button>
                          </SimpleTooltip>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={editOpen}
        onOpenChange={setEditOpen}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingKey ? '编辑歌曲' : '新增歌曲'}</DialogTitle>
            <DialogDescription>填写曲目基础信息、熟练度、点歌门槛与试听链接。</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 max-h-[68vh] overflow-y-auto pr-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                label="歌曲名称"
                required
              >
                <Input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="例如：群青"
                />
              </FormField>
              <FormField label="译名 / 副标题">
                <Input
                  value={form.translateName}
                  onChange={(e) => setForm((f) => ({ ...f, translateName: e.target.value }))}
                  placeholder="选填，便于观众搜索"
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField label="歌手 / 原唱">
                <Input
                  value={form.authorText}
                  onChange={(e) => setForm((f) => ({ ...f, authorText: e.target.value }))}
                  placeholder="多歌手用 / 分隔"
                />
              </FormField>
              <FormField label="语种">
                <Select
                  value={form.language}
                  onValueChange={(v) => {
                    if (v) setForm((f) => ({ ...f, language: v }))
                  }}
                >
                  <SelectTrigger className="w-full">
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
              </FormField>
              <FormField label="熟练度">
                <Select
                  value={form.proficiency}
                  onValueChange={(v) => {
                    if (v) setForm((f) => ({ ...f, proficiency: v }))
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROFICIENCY_OPTIONS.map((opt) => (
                      <SelectItem
                        key={opt}
                        value={opt}
                      >
                        {opt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                label="标签"
                description="多个标签用逗号或空格分隔"
              >
                <Input
                  value={form.tagsText}
                  onChange={(e) => setForm((f) => ({ ...f, tagsText: e.target.value }))}
                  placeholder="抒情, 动漫, 热门"
                />
              </FormField>
              <FormField
                label="试听 / 伴奏链接"
                description="支持网易云、B 站或外链地址"
              >
                <Input
                  value={form.url}
                  onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
                  placeholder="https://..."
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                label="SC 最低价格（元）"
                description="0 表示不限制 SC 金额"
              >
                <NumberField
                  min={0}
                  max={2000}
                  step={10}
                  value={form.scMinPrice}
                  onValueChange={(v) => {
                    if (v !== null) setForm((f) => ({ ...f, scMinPrice: v }))
                  }}
                />
              </FormField>
              <FormField
                label="最低粉丝牌等级"
                description="0 表示不要求粉丝牌等级"
              >
                <NumberField
                  min={0}
                  max={40}
                  value={form.fanMedalMinLevel}
                  onValueChange={(v) => {
                    if (v !== null) setForm((f) => ({ ...f, fanMedalMinLevel: v }))
                  }}
                />
              </FormField>
            </div>

            <FormField label="点歌身份要求">
              <div className="flex items-center gap-4 flex-wrap pt-1 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={form.needJianzhang}
                    onCheckedChange={(v) => setForm((f) => ({ ...f, needJianzhang: Boolean(v) }))}
                  />
                  <span>仅限舰长</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={form.needTidu}
                    onCheckedChange={(v) => setForm((f) => ({ ...f, needTidu: Boolean(v) }))}
                  />
                  <span>仅限提督</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={form.needZongdu}
                    onCheckedChange={(v) => setForm((f) => ({ ...f, needZongdu: Boolean(v) }))}
                  />
                  <span>仅限总督</span>
                </label>
              </div>
            </FormField>

            <FormField label="分类 / 演唱备注">
              <Input
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="例如：降半调 / 仅清唱 / 吉他弹唱"
              />
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <SettingRow
                title="置顶显示"
                description="优先展示在歌单顶部"
                variant="compact"
              >
                <Switch
                  checked={form.isPinned}
                  onCheckedChange={(checked) => setForm((f) => ({ ...f, isPinned: checked }))}
                />
              </SettingRow>
              <SettingRow
                title="暂不接歌"
                description="公开歌单置灰且暂停点歌"
                variant="compact"
              >
                <Switch
                  checked={form.isDisabled}
                  onCheckedChange={(checked) => setForm((f) => ({ ...f, isDisabled: checked }))}
                />
              </SettingRow>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={isSaving}
              onClick={() => void handleSaveSong()}
            >
              {isSaving ? '保存中...' : '保存歌曲'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <NeteaseImportDialog
        open={neteaseOpen}
        onOpenChange={setNeteaseOpen}
        existingSongs={songs}
        isDemoMode={isDemoMode}
        onImported={(added) => setSongs((prev) => [...added, ...prev])}
      />

      {csvImportOpen && (
        <SongCsvImportDialog
          onClose={() => setCsvImportOpen(false)}
          songs={songs}
          isDemoMode={isDemoMode}
          onImported={applyImportedSongs}
        />
      )}

      {biliImportOpen && (
        <BiliCollectionImportDialog
          open
          onOpenChange={setBiliImportOpen}
          title="从 B 站收藏夹 / 合集导入歌单"
          description="解析公开收藏夹或合集，将选中视频的标题和链接导入歌单。已有同名曲目会被跳过。"
          isDemoMode={isDemoMode}
          onConfirm={importBiliCollection}
        />
      )}

      {fiveSingOpen && (
        <FiveSingImportDialog
          songs={songs}
          isDemoMode={isDemoMode}
          onAdded={(added) => applyImportedSongs({ added, updated: [] })}
          onClose={() => setFiveSingOpen(false)}
        />
      )}

      {localImportOpen && (
        <LocalSongImportDialog
          songs={songs}
          isDemoMode={isDemoMode}
          onAdded={(added) => applyImportedSongs({ added, updated: [] })}
          onClose={() => setLocalImportOpen(false)}
        />
      )}

      <BatchTextImportDialog
        open={textImportOpen}
        onOpenChange={setTextImportOpen}
        isDemoMode={isDemoMode}
        onImported={applyImportedSongs}
      />

      {completeOpen && (
        <BatchCompleteSongsDialog
          songs={songs}
          isDemoMode={isDemoMode}
          onClose={() => setCompleteOpen(false)}
          onSaved={(updated) => applyImportedSongs({ added: [], updated })}
        />
      )}

      <DuplicateMergeDialog
        open={duplicateOpen}
        onOpenChange={setDuplicateOpen}
        songs={songs}
        isDemoMode={isDemoMode}
        onMerged={({ primary, removedKeys }) => {
          const removed = new Set(removedKeys)
          setSongs((prev) =>
            prev
              .filter((s) => !removed.has(s.key))
              .map((s) => (s.key === primary.key ? primary : s)),
          )
        }}
      />

      <BatchEditSongsDialog
        open={batchEditOpen}
        onOpenChange={setBatchEditOpen}
        selectedSongs={selectedSongs}
        isDemoMode={isDemoMode}
        onUpdated={(updated) => {
          const map = new Map(updated.map((s) => [s.key, s]))
          setSongs((prev) => prev.map((s) => map.get(s.key) ?? s))
          setSelectedKeys([])
        }}
      />

      <SongTemplateSheet
        open={templateSheetOpen}
        onOpenChange={setTemplateSheetOpen}
        accountId={accountId}
        currentTemplate={account?.settings.songListTemplate ?? 'traditional'}
        songs={songs}
        publicUrl={publicSongListUrl}
        isDemoMode={isDemoMode}
        onSaved={(tpl) => patchLocalSettings('songListTemplate', tpl)}
      />
    </div>
  )
}
