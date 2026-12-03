import { useMutation, useQuery } from '@tanstack/react-query'
import { fetchObsSongList } from '@vtsuru/api'
import {
  arrVal,
  boolVal,
  numVal,
  strVal,
  type WidgetPanelProps,
} from '@vtsuru/obs-controls/panel-utils'
import {
  DEMO_PICKER_SONGS,
  extractSongFacets,
  filterPickerSongs,
  pickRandomSong,
  readSongDraw,
  type SongPickerState,
} from '@vtsuru/shared'
import {
  Button,
  ColorPicker,
  FormField,
  GoogleFontPicker,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Switch,
  toast,
} from '@vtsuru/ui'
import { Music } from 'lucide-react'

import { studioPost } from '../../../../auth/account'
import { OBS_WIDGET_THEME_OPTIONS } from '../types'

function SongFacet({
  label,
  value,
  items,
  onChange,
}: {
  label: string
  value: string
  items: string[]
  onChange: (value: string) => void
}) {
  return (
    <FormField label={label}>
      <Select
        value={value ? `song:${value}` : 'all:'}
        onValueChange={(next) => {
          if (next) onChange(next === 'all:' ? '' : next.slice(5))
        }}
      >
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all:">不限</SelectItem>
          {[...new Set([...items, ...(value ? [value] : [])])].map((item) => (
            <SelectItem
              key={item}
              value={`song:${item}`}
            >
              {item}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  )
}

export function SongPickerPanel({
  state,
  userId,
  isDemoMode,
  patchState,
  pushPatch,
  sendAction,
}: WidgetPanelProps) {
  const useDemoSongs = isDemoMode || boolVal(state, 'useDemoSongs', false)
  const library = useQuery({
    queryKey: ['obs-song-list', userId],
    enabled: !useDemoSongs && Number(userId) > 0,
    queryFn: ({ signal }) => fetchObsSongList(userId, signal),
  })
  const queue = useMutation({
    mutationFn: (name: string) =>
      studioPost('/api/live-request/add', undefined, { params: { name } }),
    onSuccess: (_, name) => toast.success(`已将「${name}」加入待唱队列`),
    onError: (error) => toast.error(`加入待唱队列失败：${error.message}`),
  })
  const source = useDemoSongs ? DEMO_PICKER_SONGS : (library.data ?? [])
  const facets = extractSongFacets(source)
  const filter = {
    selectedLanguage: strVal(state, 'selectedLanguage'),
    selectedTag: strVal(state, 'selectedTag'),
    skipDisabled: boolVal(state, 'skipDisabled', true),
  }
  const pool = filterPickerSongs(source, filter)
  const lastDraw = readSongDraw(state.lastDraw)
  const history = arrVal<SongPickerState['recentHistory'][number]>(state, 'recentHistory')

  function drawSong() {
    const recentDrawKeys = arrVal<string>(state, 'recentDrawKeys')
    const picked = pickRandomSong(pool, recentDrawKeys, numVal(state, 'avoidRecentCount', 5))
    if (!picked) return
    const { key, name, author } = picked.song
    const drawnAt = Date.now()
    const draw = { ...picked, drawId: crypto.randomUUID(), drawnAt }
    void pushPatch(
      {
        mode: 'gacha',
        lastDraw: draw,
        recentDrawKeys: [key, ...recentDrawKeys.filter((item) => item !== key)].slice(0, 20),
        recentHistory: [{ key, name, author: author.join(' / '), drawnAt }, ...history].slice(0, 8),
      },
      true,
    )
    sendAction({ type: 'DRAW_SONG', ...draw })
  }

  function clearDraw() {
    void pushPatch({ lastDraw: null }, true)
    sendAction({ type: 'CLEAR_DRAW' })
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="展示模式">
          <Select
            value={strVal(state, 'mode', 'marquee')}
            onValueChange={(v) => {
              if (v) patchState({ mode: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="marquee">横屏歌单滚动条 (Marquee)</SelectItem>
              <SelectItem value="gacha">随机盲抽选歌器 (Gacha)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="标题">
          <Input
            value={strVal(state, 'title', '歌单曲库')}
            onChange={(e) => patchState({ title: e.target.value })}
          />
        </FormField>
        <SongFacet
          label="筛选语种"
          value={filter.selectedLanguage}
          items={facets.languages}
          onChange={(selectedLanguage) => patchState({ selectedLanguage })}
        />
        <SongFacet
          label="筛选标签"
          value={filter.selectedTag}
          items={facets.tags}
          onChange={(selectedTag) => patchState({ selectedTag })}
        />
        <FormField label="滚动倍率">
          <NumberField
            value={numVal(state, 'scrollSpeed', 1)}
            min={0.2}
            max={4}
            step={0.2}
            onValueChange={(v) => patchState({ scrollSpeed: v ?? 1 })}
          />
        </FormField>
        <FormField label="防重复最近曲目数">
          <NumberField
            value={numVal(state, 'avoidRecentCount', 5)}
            min={0}
            max={20}
            onValueChange={(v) => patchState({ avoidRecentCount: v ?? 5 })}
          />
        </FormField>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label="视觉主题">
          <Select
            value={strVal(state, 'theme', 'card')}
            onValueChange={(v) => {
              if (v) patchState({ theme: v })
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {OBS_WIDGET_THEME_OPTIONS.map((opt) => (
                <SelectItem
                  key={opt.value}
                  value={opt.value}
                >
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="强调色">
          <ColorPicker
            value={strVal(state, 'accentColor', '#38bdf8')}
            onChange={(v) => patchState({ accentColor: v })}
          />
        </FormField>
        <FormField label="字体">
          <GoogleFontPicker
            value={strVal(state, 'fontFamily', '')}
            onChange={(v) => patchState({ fontFamily: v })}
          />
        </FormField>
      </div>

      <div className="space-y-1 pt-2 border-t border-border/60">
        <SettingRow
          title="跳过已停唱/未开放歌曲"
          variant="compact"
        >
          <Switch
            checked={filter.skipDisabled}
            onCheckedChange={(v) => patchState({ skipDisabled: v })}
          />
        </SettingRow>
        <SettingRow
          title="使用演示曲库"
          variant="compact"
        >
          <Switch
            checked={useDemoSongs}
            disabled={isDemoMode}
            onCheckedChange={(value) =>
              patchState({ useDemoSongs: value, selectedLanguage: '', selectedTag: '' })
            }
          />
        </SettingRow>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <span className="text-muted-foreground">
          {library.isFetching
            ? '正在加载曲库'
            : library.isError
              ? '加载站内歌单失败'
              : `可抽取 ${pool.length} 首`}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {library.isError && (
            <Button
              variant="outline"
              onClick={() => void library.refetch()}
            >
              重新加载
            </Button>
          )}
          {lastDraw && (
            <Button
              variant="outline"
              onClick={clearDraw}
            >
              清除展示
            </Button>
          )}
          {lastDraw && !isDemoMode && (
            <Button
              variant="outline"
              disabled={queue.isPending}
              onClick={() => queue.mutate(lastDraw.song.name)}
            >
              加入待唱队列
            </Button>
          )}
          <Button
            disabled={!pool.length}
            onClick={drawSong}
          >
            <Music />
            盲抽一首歌
          </Button>
        </div>
      </div>
      {history.length > 0 && (
        <div className="space-y-2 border-t border-border pt-3">
          <div className="flex-between gap-2">
            <span className="font-medium">最近抽中</span>
            <Button
              variant="ghost"
              onClick={() => void pushPatch({ recentHistory: [], recentDrawKeys: [] }, true)}
            >
              清空记录
            </Button>
          </div>
          <ol
            className="grid gap-2"
            aria-label="抽歌记录"
          >
            {history.map((item) => (
              <li
                key={`${item.key}-${item.drawnAt}`}
                className="flex-between gap-2 rounded-md bg-muted/50 px-3 py-2"
              >
                <span className="truncate">{item.name}</span>
                {item.author && (
                  <span className="truncate text-muted-foreground">{item.author}</span>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}
