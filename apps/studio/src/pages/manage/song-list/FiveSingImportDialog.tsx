import { useMutation } from '@tanstack/react-query'
import { getDefaultApiEndpoints } from '@vtsuru/api'
import {
  SongPlatform,
  type GetApiMusicResolveParams,
  type GetApiMusicSearchParams,
  type MusicStreamResolveResult,
  type ResponseSongModel,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from '@vtsuru/ui'
import { Music2, Play, Plus, Search } from 'lucide-react'
import { useId, useState } from 'react'

import { studioGet, studioPost } from '../../../auth/account'
import { normalizeSongModel, songToAddPayload, type SongModel } from './types'

function fiveSingKey(song: SongModel) {
  return song.sourceId || String(song.id)
}

function demoResults(keyword: string): SongModel[] {
  return [
    normalizeSongModel({
      key: 'five-sing-demo',
      id: 1,
      sourceId: 'bz/1',
      from: SongPlatform.FiveSing,
      name: keyword,
      author: ['演示伴奏'],
      externalUrl: 'https://5sing.kugou.com/bz/1.html',
    }),
  ]
}

async function resolvePreview(song: SongModel) {
  const result = await studioGet<MusicStreamResolveResult>('/api/music/resolve', {
    params: {
      platform: SongPlatform.FiveSing,
      id: song.id > 0 ? song.id : undefined,
      sourceId: song.sourceId ?? undefined,
      name: song.name,
      artist: song.author.join(' / '),
      allowFallback: false,
    } satisfies GetApiMusicResolveParams,
  })
  const url = result.requiresHeaders
    ? result.proxyStreamUrl
    : (result.playableUrl ?? result.rawUrl ?? result.proxyStreamUrl)
  if (!url) throw new Error('未获取到可播放的音频')
  const absolute = new URL(url, getDefaultApiEndpoints().origin)
  if (absolute.protocol !== 'http:' && absolute.protocol !== 'https:')
    throw new Error('播放地址无效')
  return { song, url: absolute.href }
}

export function FiveSingImportDialog({
  songs,
  isDemoMode,
  onAdded,
  onClose,
}: {
  songs: SongModel[]
  isDemoMode: boolean
  onAdded: (songs: SongModel[]) => void
  onClose: () => void
}) {
  const keywordId = useId()
  const [keyword, setKeyword] = useState('')
  const [filter, setFilter] = useState('3')
  const search = useMutation({
    mutationFn: async (params: GetApiMusicSearchParams) =>
      isDemoMode
        ? demoResults(params.keyword)
        : (await studioGet<ResponseSongModel[]>('/api/music/search', { params })).map(
            normalizeSongModel,
          ),
    onError: (error) => toast.error(error.message),
  })
  const preview = useMutation({
    mutationFn: resolvePreview,
    onError: (error) => toast.error(error.message),
  })
  const add = useMutation({
    mutationFn: async (song: SongModel) =>
      isDemoMode
        ? [{ ...song, key: crypto.randomUUID() }]
        : (
            await studioPost<ResponseSongModel[]>('/api/song-list/add', [songToAddPayload(song)])
          ).map(normalizeSongModel),
    onSuccess: (added) => {
      if (!added.length) {
        toast.info('所选曲目已在歌单中')
        return
      }
      onAdded(added)
      toast.success(`已添加《${added[0]!.name}》`)
    },
    onError: (error) => toast.error(error.message),
  })
  const existing = new Set(
    songs.filter(({ from }) => from === SongPlatform.FiveSing).map(fiveSingKey),
  )

  function findSongs(nextFilter = filter) {
    if (!keyword.trim() || search.isPending || add.isPending) return
    preview.reset()
    search.mutate({
      platform: SongPlatform.FiveSing,
      keyword: keyword.trim(),
      filter: Number(nextFilter),
      limit: 15,
    })
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !add.isPending) onClose()
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>5sing 搜索导入</DialogTitle>
          <DialogDescription>搜索歌曲或伴奏，试听后加入站内歌单。</DialogDescription>
        </DialogHeader>
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            findSongs()
          }}
        >
          <FormField
            label="歌曲或伴奏"
            htmlFor={keywordId}
            className="min-w-0 flex-1"
          >
            <Input
              id={keywordId}
              value={keyword}
              maxLength={40}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </FormField>
          <Select
            value={filter}
            onValueChange={(value) => {
              if (!value) return
              setFilter(value)
              if (search.isSuccess) findSongs(value)
            }}
          >
            <SelectTrigger
              aria-label="搜索范围"
              disabled={search.isPending}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="3">仅伴奏</SelectItem>
              <SelectItem value="0">全部</SelectItem>
            </SelectContent>
          </Select>
          <Button
            type="submit"
            disabled={!keyword.trim() || search.isPending || add.isPending}
          >
            <Search />
            {search.isPending ? '搜索中…' : '搜索'}
          </Button>
        </form>
        {search.data?.length ? (
          <ScrollArea className="max-h-72 rounded-md border border-border">
            <ul
              className="divide-y divide-border"
              aria-label="5sing 搜索结果"
            >
              {search.data.map((song) => {
                const alreadyAdded = existing.has(fiveSingKey(song))
                return (
                  <li
                    key={fiveSingKey(song)}
                    className="flex items-center gap-2 px-3 py-2.5"
                  >
                    <Music2 className="size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{song.name}</div>
                      <div className="truncate text-muted-foreground">
                        {song.author.join(' / ')}
                      </div>
                    </div>
                    {!isDemoMode && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`试听 ${song.name}`}
                        disabled={preview.isPending}
                        onClick={() => preview.mutate(song)}
                      >
                        <Play />
                      </Button>
                    )}
                    {alreadyAdded ? (
                      <Badge variant="secondary">已添加</Badge>
                    ) : (
                      <Button
                        variant="outline"
                        aria-label={`添加 ${song.name}`}
                        disabled={add.isPending}
                        onClick={() => add.mutate(song)}
                      >
                        <Plus />
                        添加
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          </ScrollArea>
        ) : (
          <Empty
            title={
              search.isError ? '搜索失败' : search.isSuccess ? '未找到匹配曲目' : '搜索 5sing 曲库'
            }
          />
        )}
        {preview.data && (
          <div className="space-y-1">
            <p className="text-muted-foreground">正在试听 {preview.data.song.name}</p>
            <audio
              key={preview.data.url}
              className="w-full"
              controls
              autoPlay
              src={preview.data.url}
              aria-label={`试听 ${preview.data.song.name}`}
            />
          </div>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={add.isPending}
          >
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
