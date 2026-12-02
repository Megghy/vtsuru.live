import {
  Badge,
  Button,
  confirm,
  CopyButton,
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
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  SimpleTooltip,
  StatMetric,
  SurfaceCard,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { Edit3, ExternalLink, Music, Pin, Plus, Search, Trash2, Upload } from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioPost } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { getStudioOrigin } from './_helpers'

interface SongItem {
  id: number
  name: string
  artist: string
  language: string
  tags: string[]
  scPrice: number
  pinned: boolean
  note: string
}

const LANGUAGES = ['国语', '日语', '英语', '粤语', '韩语', '纯音乐'] as const

const INITIAL_SONGS: SongItem[] = [
  {
    id: 1,
    name: '群青',
    artist: 'YOASOBI',
    language: '日语',
    tags: ['流行', '高燃'],
    scPrice: 30,
    pinned: true,
    note: '原调演唱',
  },
  {
    id: 2,
    name: '富士山下',
    artist: '陈奕迅',
    language: '粤语',
    tags: ['抒情', '经典'],
    scPrice: 0,
    pinned: false,
    note: '',
  },
  {
    id: 3,
    name: 'Lemon',
    artist: '米津玄师',
    language: '日语',
    tags: ['日剧', '抒情'],
    scPrice: 30,
    pinned: true,
    note: '附和声伴奏',
  },
  {
    id: 4,
    name: '稻香',
    artist: '周杰伦',
    language: '国语',
    tags: ['轻快', '合唱'],
    scPrice: 0,
    pinned: false,
    note: '',
  },
  {
    id: 5,
    name: 'Fly Me to the Moon',
    artist: 'Frank Sinatra',
    language: '英语',
    tags: ['爵士', '深夜'],
    scPrice: 50,
    pinned: false,
    note: '钢琴版',
  },
]

const EMPTY_FORM = {
  name: '',
  artist: '',
  language: '国语',
  tagsText: '',
  scPrice: 0,
  pinned: false,
  note: '',
}

export default function SongListManagePage() {
  const { account, isDemoMode } = useAccount()
  const [songs, setSongs] = useState<SongItem[]>(INITIAL_SONGS)
  const [keyword, setKeyword] = useState('')
  const [languageFilter, setLanguageFilter] = useState('all')
  const [tagFilter, setTagFilter] = useState('all')

  const [editOpen, setEditOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)

  const [importOpen, setImportOpen] = useState(false)
  const [importText, setImportText] = useState('')

  const publicSongListUrl = `${getStudioOrigin()}/@${encodeURIComponent(account?.name || 'demo')}/songs`

  const allTags = useMemo(() => {
    const set = new Set<string>()
    for (const song of songs) {
      for (const tag of song.tags) {
        if (tag) set.add(tag)
      }
    }
    return Array.from(set)
  }, [songs])

  const filteredSongs = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return [...songs]
      .filter((song) => {
        if (languageFilter !== 'all' && song.language !== languageFilter) return false
        if (tagFilter !== 'all' && !song.tags.includes(tagFilter)) return false
        if (!q) return true
        return (
          song.name.toLowerCase().includes(q) ||
          song.artist.toLowerCase().includes(q) ||
          song.tags.some((t) => t.toLowerCase().includes(q)) ||
          song.note.toLowerCase().includes(q)
        )
      })
      .toSorted((a, b) => Number(b.pinned) - Number(a.pinned) || a.id - b.id)
  }, [songs, keyword, languageFilter, tagFilter])

  const openCreate = () => {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setEditOpen(true)
  }

  const openEdit = (song: SongItem) => {
    setEditingId(song.id)
    setForm({
      name: song.name,
      artist: song.artist,
      language: song.language,
      tagsText: song.tags.join(', '),
      scPrice: song.scPrice,
      pinned: song.pinned,
      note: song.note,
    })
    setEditOpen(true)
  }

  const handleSaveSong = async () => {
    const name = form.name.trim()
    if (!name) {
      toast.warning('请填写歌曲名称')
      return
    }
    const tags = form.tagsText
      .split(/[,，、\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)

    const payload: SongItem = {
      id: editingId ?? Date.now(),
      name,
      artist: form.artist.trim() || '未知歌手',
      language: form.language,
      tags,
      scPrice: Math.max(0, form.scPrice),
      pinned: form.pinned,
      note: form.note.trim(),
    }

    if (!isDemoMode) {
      await studioPost('/api/songs/upsert', payload).catch(() => {})
    }

    setSongs((prev) =>
      editingId !== null
        ? prev.map((item) => (item.id === editingId ? payload : item))
        : [payload, ...prev],
    )
    setEditOpen(false)
    toast.success(editingId !== null ? '歌曲信息已更新' : '已新增歌曲到歌单')
  }

  const handleDeleteSong = async (song: SongItem) => {
    const ok = await confirm({
      title: `删除歌曲「${song.name}」？`,
      description: '删除后公开歌单将不再显示该曲目。',
      confirmText: '确认删除',
      destructive: true,
    })
    if (!ok) return
    if (!isDemoMode) {
      await studioPost('/api/songs/delete', { id: song.id }).catch(() => {})
    }
    setSongs((prev) => prev.filter((item) => item.id !== song.id))
    toast.success('歌曲已删除')
  }

  const handleTogglePin = (song: SongItem) => {
    setSongs((prev) =>
      prev.map((item) => (item.id === song.id ? { ...item, pinned: !item.pinned } : item)),
    )
    toast.success(song.pinned ? '已取消置顶' : '已置顶该歌曲')
  }

  const handleBatchImport = () => {
    const lines = importText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
    if (lines.length === 0) {
      toast.warning('请输入至少一行曲目数据')
      return
    }
    const added: SongItem[] = lines.map((line, index) => {
      const parts = line.split(/[-|｜\t,，]+/).map((p) => p.trim())
      const name = parts[0] || `未命名曲目 ${index + 1}`
      const artist = parts[1] || '未知歌手'
      const language = parts[2] || '国语'
      return {
        id: Date.now() + index,
        name,
        artist,
        language,
        tags: ['批量导入'],
        scPrice: 0,
        pinned: false,
        note: '',
      }
    })
    setSongs((prev) => [...added, ...prev])
    setImportText('')
    setImportOpen(false)
    toast.success(`成功导入 ${added.length} 首歌曲`)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="歌单管理"
        description="维护公开歌单曲库、语种标签、置顶推荐与 SC 点歌标价。"
        actions={
          <>
            <CopyButton
              text={publicSongListUrl}
              label="复制公开歌单链接"
              toastMessage="公开歌单链接已复制"
            />
            <Button
              variant="outline"
              onClick={() => window.open(publicSongListUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              预览公开页
            </Button>
            <Button
              variant="outline"
              onClick={() => setImportOpen(true)}
            >
              <Upload className="size-3.5" />
              批量导入
            </Button>
            <Button
              variant="brand"
              onClick={openCreate}
            >
              <Plus className="size-3.5" />
              新增歌曲
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="曲库总数"
          value={songs.length}
          icon={<Music className="size-3.5" />}
        />
        <StatMetric
          label="置顶推荐"
          value={songs.filter((s) => s.pinned).length}
        />
        <StatMetric
          label="SC 标价曲目"
          value={songs.filter((s) => s.scPrice > 0).length}
        />
        <StatMetric
          label="覆盖语种"
          value={new Set(songs.map((s) => s.language)).size}
        />
      </div>

      <SurfaceCard
        padding="md"
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-52">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索歌名、原唱、标签或备注..."
              className="pl-8"
            />
          </div>

          <Select
            value={languageFilter}
            onValueChange={(v) => {
              if (v) setLanguageFilter(v)
            }}
          >
            <SelectTrigger className="w-32">
              <SelectValue placeholder="语种筛选" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部语种</SelectItem>
              {LANGUAGES.map((lang) => (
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
            <SelectTrigger className="w-36">
              <SelectValue placeholder="标签筛选" />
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
        </div>

        {filteredSongs.length === 0 ? (
          <Empty
            icon={<Music className="size-8" />}
            title="暂无符合条件的歌曲"
            description="可新增歌曲或调整上方筛选条件。"
            action={
              <Button
                variant="brand"
                onClick={openCreate}
              >
                新增歌曲
              </Button>
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>歌名</TableHead>
                <TableHead>歌手</TableHead>
                <TableHead>语种</TableHead>
                <TableHead>标签</TableHead>
                <TableHead>SC 标价</TableHead>
                <TableHead>备注</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredSongs.map((song) => (
                <TableRow key={song.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-1.5">
                      {song.pinned ? <Badge variant="secondary">置顶</Badge> : null}
                      <span>{song.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{song.artist}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{song.language}</Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {song.tags.map((tag) => (
                        <Badge
                          key={tag}
                          variant="secondary"
                        >
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {song.scPrice > 0 ? `¥${song.scPrice}` : '免费'}
                  </TableCell>
                  <TableCell className="text-muted-foreground max-w-44 truncate">
                    {song.note || '-'}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <SimpleTooltip content={song.pinned ? '取消置顶' : '置顶歌曲'}>
                        <Button
                          variant={song.pinned ? 'secondary' : 'ghost'}
                          size="icon-sm"
                          aria-label="切换置顶"
                          onClick={() => handleTogglePin(song)}
                        >
                          <Pin className="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="编辑歌曲">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="编辑歌曲"
                          onClick={() => openEdit(song)}
                        >
                          <Edit3 className="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="删除歌曲">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="删除歌曲"
                          onClick={() => void handleDeleteSong(song)}
                        >
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      </SimpleTooltip>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SurfaceCard>

      <Dialog
        open={editOpen}
        onOpenChange={setEditOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId !== null ? '编辑歌曲' : '新增歌曲'}</DialogTitle>
            <DialogDescription>填写歌曲基础信息、标签及 SC 点歌门槛。</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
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
            <div className="grid grid-cols-2 gap-3">
              <FormField label="歌手 / 原唱">
                <Input
                  value={form.artist}
                  onChange={(e) => setForm((f) => ({ ...f, artist: e.target.value }))}
                  placeholder="例如：YOASOBI"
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
                    {LANGUAGES.map((lang) => (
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
            </div>
            <FormField
              label="标签"
              description="使用逗号或空格分隔多个标签"
            >
              <Input
                value={form.tagsText}
                onChange={(e) => setForm((f) => ({ ...f, tagsText: e.target.value }))}
                placeholder="抒情, 动漫, 热门"
              />
            </FormField>
            <FormField
              label="SC 标价（元）"
              description="0 表示不限制 SC 金额"
            >
              <NumberField
                min={0}
                max={2000}
                step={10}
                value={form.scPrice}
                onValueChange={(val) => {
                  if (val !== null) setForm((f) => ({ ...f, scPrice: val }))
                }}
              />
            </FormField>
            <FormField label="演唱备注">
              <Input
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                placeholder="例如：降半调 / 仅清唱"
              />
            </FormField>
            <SettingRow
              title="置顶显示"
              description="在公开歌单列表顶部优先展示"
              variant="compact"
            >
              <Switch
                checked={form.pinned}
                onCheckedChange={(checked) => setForm((f) => ({ ...f, pinned: checked }))}
              />
            </SettingRow>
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
              onClick={() => void handleSaveSong()}
            >
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={importOpen}
        onOpenChange={setImportOpen}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>批量导入歌曲</DialogTitle>
            <DialogDescription>
              每行一首歌曲，支持格式「歌名 - 歌手 - 语种」（歌手与语种可省略）。
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={8}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={
              '打上花火 - DAOKO - 日语\n晴天 - 周杰伦 - 国语\n夜に駆ける - YOASOBI - 日语'
            }
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setImportOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              onClick={handleBatchImport}
            >
              导入歌单
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
