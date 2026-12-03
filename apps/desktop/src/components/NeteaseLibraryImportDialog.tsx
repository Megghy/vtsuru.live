import { useMutation } from '@tanstack/react-query'
import { SongPlatform, type AddSongModel, type ResponseSongModel } from '@vtsuru/api/generated'
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Empty,
  FormField,
  Input,
  SettingRow,
} from '@vtsuru/ui'
import { ListMusic } from 'lucide-react'
import { useId, useState } from 'react'

import { parsePlaylistId, resolveNeteasePlaylist } from '../stores/musicNeteasePlaylist'
import { reportMusicError } from '../stores/musicPlayerStore'
import { useDesktopMusicLibraryMutation } from './useDesktopMusicLibraryMutation'

function PlaylistPreview({
  songs,
  existingIds,
  selected,
  setSelected,
  busy,
}: {
  songs: AddSongModel[]
  existingIds: Set<number>
  selected: Set<number>
  setSelected: (ids: Set<number>) => void
  busy: boolean
}) {
  if (!songs.length) return <Empty description="此歌单没有可导入曲目" />
  return (
    <>
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() =>
            setSelected(
              new Set(songs.filter((song) => !existingIds.has(song.id)).map((song) => song.id)),
            )
          }
        >
          全选可导入曲目
        </Button>
        <Button
          variant="ghost"
          disabled={busy || !selected.size}
          onClick={() => setSelected(new Set())}
        >
          取消全选
        </Button>
      </div>
      <div className="max-h-64 divide-y overflow-y-auto">
        {songs.map((song) => {
          const exists = existingIds.has(song.id)
          return (
            <SettingRow
              key={song.id}
              variant="none"
              title={song.name}
              description={exists ? '已收录' : song.author.join(' / ')}
            >
              <Checkbox
                aria-label={song.name}
                disabled={busy || exists}
                checked={selected.has(song.id) && !exists}
                onCheckedChange={(checked) => {
                  const next = new Set(selected)
                  if (checked) next.add(song.id)
                  else next.delete(song.id)
                  setSelected(next)
                }}
              />
            </SettingRow>
          )
        })}
      </div>
    </>
  )
}

export function NeteaseLibraryImportDialog({ existing }: { existing: ResponseSongModel[] }) {
  const fieldId = useId()
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [selected, setSelected] = useState<Set<number>>(() => new Set())
  const writer = useDesktopMusicLibraryMutation()
  const existingIds = new Set(
    existing
      .filter((song) => song.from === SongPlatform.Netease)
      .map((song) => Number(song.sourceId || song.id)),
  )
  const preview = useMutation({
    mutationFn: resolveNeteasePlaylist,
    onSuccess: (songs) =>
      setSelected(
        new Set(songs.filter((song) => !existingIds.has(song.id)).map((song) => song.id)),
      ),
    onError: reportMusicError,
  })
  const pending = preview.isPending || writer.isPending
  const playlistId = parsePlaylistId(input)
  const chosen = (preview.data ?? []).filter(
    (song) => selected.has(song.id) && !existingIds.has(song.id),
  )

  function updateOpen(next: boolean) {
    if (pending) return
    setOpen(next)
    if (!next) {
      setInput('')
      setSelected(new Set())
      preview.reset()
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={updateOpen}
    >
      <DialogTrigger render={<Button variant="outline" />}>
        <ListMusic /> 网易云歌单
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>导入网易云歌单</DialogTitle>
        </DialogHeader>
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (playlistId && !pending) preview.mutate(playlistId)
          }}
        >
          <div className="min-w-0 flex-1">
            <FormField
              label="歌单链接或 ID"
              htmlFor={fieldId}
            >
              <Input
                id={fieldId}
                disabled={pending}
                value={input}
                onChange={(event) => {
                  setInput(event.target.value)
                  preview.reset()
                }}
              />
            </FormField>
          </div>
          <Button
            type="submit"
            disabled={!playlistId || pending}
          >
            {preview.isPending ? '解析中' : '解析歌单'}
          </Button>
        </form>
        {preview.data && (
          <PlaylistPreview
            songs={preview.data}
            existingIds={existingIds}
            selected={selected}
            setSelected={setSelected}
            busy={pending}
          />
        )}
        <DialogFooter>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => updateOpen(false)}
          >
            取消
          </Button>
          <Button
            disabled={pending || !chosen.length}
            onClick={() =>
              writer.mutate(
                { action: 'add', songs: chosen },
                {
                  onSuccess: () => {
                    setOpen(false)
                    setInput('')
                    setSelected(new Set())
                    preview.reset()
                  },
                },
              )
            }
          >
            导入所选曲目 ({chosen.length})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
