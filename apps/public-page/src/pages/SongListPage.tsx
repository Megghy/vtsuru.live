import { useQuery } from '@tanstack/react-query'
import {
  Badge,
  Button,
  CopyButton,
  Empty,
  Input,
  Spin,
  StatMetric,
  SurfaceCard,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@vtsuru/ui'
import { Disc3, Music, Radio, Search, X } from 'lucide-react'
import { useState } from 'react'

import { songListQueryOptions, songRequestStateQueryOptions } from '../api/public-queries'
import { usePublicPage } from '../context/public-page-context'

const PINYIN_BOUNDARIES: ReadonlyArray<readonly [string, string]> = [
  ['A', '阿'],
  ['B', '芭'],
  ['C', '擦'],
  ['D', '搭'],
  ['E', '蛾'],
  ['F', '发'],
  ['G', '噶'],
  ['H', '哈'],
  ['J', '击'],
  ['K', '喀'],
  ['L', '垃'],
  ['M', '妈'],
  ['N', '拿'],
  ['O', '哦'],
  ['P', '啪'],
  ['Q', '期'],
  ['R', '然'],
  ['S', '撒'],
  ['T', '塌'],
  ['W', '挖'],
  ['X', '昔'],
  ['Y', '压'],
  ['Z', '匝'],
]

const ZH_COLLATOR = new Intl.Collator('zh-CN')
const ALPHABET_LETTERS = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
  'M',
  'N',
  'O',
  'P',
  'Q',
  'R',
  'S',
  'T',
  'U',
  'V',
  'W',
  'X',
  'Y',
  'Z',
  '#',
] as const

function getSongInitial(name: string): string {
  const first = name.trim().charAt(0)
  if (!first) return '#'
  if (/[A-Za-z]/.test(first)) return first.toUpperCase()
  if (/[\u4e00-\u9fff]/.test(first)) {
    for (let i = PINYIN_BOUNDARIES.length - 1; i >= 0; i -= 1) {
      const boundary = PINYIN_BOUNDARIES[i]
      if (boundary && ZH_COLLATOR.compare(first, boundary[1]) >= 0) {
        return boundary[0]
      }
    }
  }
  return '#'
}

function SongListPage() {
  const { userInfo, isDemoFallback } = usePublicPage()
  const songsQuery = useQuery(songListQueryOptions(userInfo.id, isDemoFallback))
  const reqQuery = useQuery(songRequestStateQueryOptions(userInfo.id, isDemoFallback))

  const [keyword, setKeyword] = useState('')
  const [selectedLang, setSelectedLang] = useState('all')
  const [selectedTag, setSelectedTag] = useState('all')
  const [selectedInitial, setSelectedInitial] = useState('all')
  const [specialFilter, setSpecialFilter] = useState<'all' | 'sc' | 'guard'>('all')

  const songs = songsQuery.data ?? []
  const reqState = reqQuery.data
  const orderPrefix = reqState?.setting?.orderPrefix || '点歌'
  const queueSongs = reqState?.songs ?? []
  const currentSong = queueSongs[0]

  const languages = [...new Set(songs.flatMap((s) => s.language ?? []).filter(Boolean))]
  const tags = [...new Set(songs.flatMap((s) => s.tags ?? []).filter(Boolean))]

  const availableInitials = new Set(songs.map((s) => getSongInitial(s.name)))
  const kw = keyword.trim().toLowerCase()

  const filteredSongs = songs.filter((song) => {
    if (kw) {
      const haystack = [
        song.name,
        song.translateName ?? '',
        ...song.author,
        ...song.tags,
        ...(song.language ?? []),
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(kw)) return false
    }
    if (selectedLang !== 'all' && !(song.language ?? []).includes(selectedLang)) return false
    if (selectedTag !== 'all' && !song.tags.includes(selectedTag)) return false
    if (selectedInitial !== 'all' && getSongInitial(song.name) !== selectedInitial) return false
    if (specialFilter === 'sc' && !song.options?.scMinPrice) return false
    if (
      specialFilter === 'guard' &&
      !(song.options?.needJianzhang || song.options?.needTidu || song.options?.needZongdu)
    ) {
      return false
    }
    return true
  })

  const hasActiveFilter =
    kw.length > 0 ||
    selectedLang !== 'all' ||
    selectedTag !== 'all' ||
    selectedInitial !== 'all' ||
    specialFilter !== 'all'

  const resetFilters = () => {
    setKeyword('')
    setSelectedLang('all')
    setSelectedTag('all')
    setSelectedInitial('all')
    setSpecialFilter('all')
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
            <Music className="size-5 text-primary" />
            <span>歌单与点歌</span>
          </h1>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            点击任意曲目右侧按钮即可复制点歌指令，在直播间弹幕发送即可点唱。
          </p>
        </div>
        <Badge
          variant={reqState?.setting?.enableOnStreaming ? 'default' : 'secondary'}
          className="gap-1"
        >
          <Radio className="size-3" />
          <span>{reqState?.setting?.enableOnStreaming ? '点歌开放中' : '仅展示歌单'}</span>
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <StatMetric
          label="收录曲目"
          value={songs.length}
          icon={<Music className="size-3.5" />}
        />
        <StatMetric
          label="当前筛选"
          value={filteredSongs.length}
          icon={<Search className="size-3.5" />}
        />
        <StatMetric
          label="待唱队列"
          value={queueSongs.length}
          hint={currentSong ? `队首：${currentSong.songName}` : `指令前缀：${orderPrefix}`}
          icon={<Disc3 className="size-3.5" />}
        />
      </div>

      {currentSong && (
        <SurfaceCard className="flex flex-wrap items-center justify-between gap-2 bg-primary/8">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <Disc3 className="size-4 shrink-0 text-primary" />
            <span className="font-semibold text-primary">当前队列队首</span>
            <span className="truncate font-semibold text-foreground">{currentSong.songName}</span>
            {currentSong.requestBy && (
              <span className="shrink-0 text-muted-foreground">· {currentSong.requestBy}</span>
            )}
          </div>
          <Badge
            variant="secondary"
            className="tabular-nums"
          >
            共 {queueSongs.length} 首待唱
          </Badge>
        </SurfaceCard>
      )}

      <SurfaceCard className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-52">
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索歌名、译名、歌手或标签..."
              aria-label="搜索歌单"
            />
          </div>
          <Tabs
            value={specialFilter}
            onValueChange={(v) => setSpecialFilter(v as 'all' | 'sc' | 'guard')}
          >
            <TabsList>
              <TabsTrigger value="all">全部条件</TabsTrigger>
              <TabsTrigger value="sc">SC 曲目</TabsTrigger>
              <TabsTrigger value="guard">舰长专属</TabsTrigger>
            </TabsList>
          </Tabs>
          {hasActiveFilter && (
            <Button
              variant="ghost"
              size="sm"
              onClick={resetFilters}
            >
              <X className="size-3.5" />
              <span>重置</span>
            </Button>
          )}
        </div>

        {languages.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">语言：</span>
            <Button
              variant={selectedLang === 'all' ? 'default' : 'outline'}
              size="xs"
              onClick={() => setSelectedLang('all')}
            >
              全部
            </Button>
            {languages.map((lang) => (
              <Button
                key={lang}
                variant={selectedLang === lang ? 'default' : 'outline'}
                size="xs"
                onClick={() => setSelectedLang(lang)}
              >
                {lang}
              </Button>
            ))}
          </div>
        )}

        {tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">风格：</span>
            <Button
              variant={selectedTag === 'all' ? 'default' : 'outline'}
              size="xs"
              onClick={() => setSelectedTag('all')}
            >
              全部
            </Button>
            {tags.map((tag) => (
              <Button
                key={tag}
                variant={selectedTag === tag ? 'default' : 'outline'}
                size="xs"
                onClick={() => setSelectedTag(tag)}
              >
                {tag}
              </Button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1 pt-1">
          <Button
            variant={selectedInitial === 'all' ? 'default' : 'ghost'}
            size="xs"
            onClick={() => setSelectedInitial('all')}
          >
            全部
          </Button>
          {ALPHABET_LETTERS.map((letter) => {
            const hasSongs = availableInitials.has(letter)
            return (
              <Button
                key={letter}
                variant={selectedInitial === letter ? 'default' : 'ghost'}
                size="xs"
                disabled={!hasSongs}
                onClick={() => setSelectedInitial(letter)}
                className="min-w-6 px-1.5 tabular-nums"
              >
                {letter}
              </Button>
            )
          })}
        </div>
      </SurfaceCard>

      {songsQuery.isLoading ? (
        <div className="flex-center py-12">
          <Spin label="加载歌单..." />
        </div>
      ) : filteredSongs.length === 0 ? (
        <Empty
          icon={<Music className="size-5" />}
          title="没有匹配的曲目"
          description={
            hasActiveFilter ? '尝试调整搜索关键词或清空筛选条件。' : '主播尚未添加公开歌单曲目。'
          }
          action={
            hasActiveFilter ? (
              <Button
                variant="outline"
                onClick={resetFilters}
              >
                清空筛选
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {filteredSongs.map((song) => {
            const command = `${orderPrefix} ${song.name}`
            const guardRequired = song.options?.needZongdu
              ? '总督'
              : song.options?.needTidu
                ? '提督'
                : song.options?.needJianzhang
                  ? '舰长'
                  : null
            return (
              <SurfaceCard
                key={song.id}
                padding="sm"
                interactive
                className="flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-1.5">
                    <span className="truncate text-sm font-semibold text-foreground">
                      {song.name}
                    </span>
                    {song.translateName && (
                      <span className="truncate text-[11px] text-muted-foreground">
                        ({song.translateName})
                      </span>
                    )}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {song.author.join(' / ') || '未知原唱'}
                    {song.description ? ` · ${song.description}` : ''}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    {(song.language ?? []).map((lang) => (
                      <Badge
                        key={lang}
                        variant="outline"
                      >
                        {lang}
                      </Badge>
                    ))}
                    {song.tags.map((tag) => (
                      <Badge
                        key={tag}
                        variant="secondary"
                      >
                        {tag}
                      </Badge>
                    ))}
                    {song.options?.scMinPrice ? (
                      <Badge
                        variant="default"
                        className="tabular-nums"
                      >
                        SC ¥{song.options.scMinPrice}
                      </Badge>
                    ) : null}
                    {guardRequired && <Badge variant="default">{guardRequired}专属</Badge>}
                  </div>
                </div>
                <CopyButton
                  text={command}
                  label="点歌"
                  copiedLabel="已复制"
                  tooltip={`复制指令：${command}`}
                  toastMessage={`已复制点歌指令：${command}`}
                />
              </SurfaceCard>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default SongListPage
