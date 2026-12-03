import { useMutation, useQuery } from '@tanstack/react-query'
import type { ResponseSongModel } from '@vtsuru/api/generated'
import { getSharedLocalFetcherConnection } from '@vtsuru/platform/rpc'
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
  Input,
  ScrollArea,
  SettingRow,
  toast,
} from '@vtsuru/ui'
import { FolderOpen, HardDrive } from 'lucide-react'
import { useRef, useState } from 'react'

import { studioPost } from '../../../auth/account'
import { BatchLocalSongFields } from './BatchLocalSongFields'
import {
  localSongIdentity,
  scanLocalSongPaths,
  songNameIdentity,
  type LocalSongCandidate,
} from './localSongImport'
import { normalizeSongModel, songToAddPayload, type SongModel } from './types'

interface LocalSongImportDialogProps {
  songs: SongModel[]
  isDemoMode: boolean
  onAdded: (songs: SongModel[]) => void
  onClose: () => void
}

export function LocalSongImportDialog({
  songs,
  isDemoMode,
  onAdded,
  onClose,
}: LocalSongImportDialogProps) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [entries, setEntries] = useState<LocalSongCandidate[] | null>(null)
  const [selection, setSelection] = useState(new Set<string>())
  const [folderTags, setFolderTags] = useState(true)
  const desktop = useQuery({
    queryKey: ['song-list-local-desktop'],
    queryFn: () => getSharedLocalFetcherConnection(),
    enabled: !isDemoMode,
    retry: false,
    refetchOnWindowFocus: false,
  })

  const scan = useMutation({
    mutationFn: async (authorize: boolean) => {
      const connection = desktop.data
      if (!connection) throw new Error('桌面客户端未连接')
      if (authorize && !(await connection.rpc.fsPickAndAuthorizeDir('music'))) return null
      const files = await connection.rpc.fsScanAuthorizedDirs('music')
      return scanLocalSongPaths(
        files.map(({ relativePath }) => relativePath),
        true,
      )
    },
    onSuccess: (result) => {
      if (result) loadEntries(result)
    },
    onError: (error) => toast.error(error.message),
  })
  const importer = useMutation({
    mutationFn: async (drafts: SongModel[]) =>
      isDemoMode
        ? drafts.map((song) => ({ ...song, key: crypto.randomUUID() }))
        : (
            await studioPost<ResponseSongModel[]>(
              '/api/song-list/add',
              drafts.map(songToAddPayload),
            )
          ).map(normalizeSongModel),
    onSuccess: (added) => {
      onAdded(added)
      setSelection(new Set())
      toast.success(`已添加 ${added.length} 首歌曲`)
    },
    onError: (error) => toast.error(error.message),
  })

  const existing = new Set(
    songs.flatMap((song) => [localSongIdentity(song), songNameIdentity(song)]),
  )
  const allowed = (entries ?? []).filter(({ song }) => !existing.has(localSongIdentity(song)))
  const selected = allowed.filter(({ path }) => selection.has(path))
  const busy = scan.isPending || importer.isPending

  function loadEntries(result: LocalSongCandidate[]) {
    setEntries(result)
    setSelection(new Set())
  }

  function toggle(path: string, checked: boolean) {
    const next = new Set(selection)
    if (checked) next.add(path)
    else next.delete(path)
    setSelection(next)
  }

  function editSelection(field: 'author' | 'language' | 'tags', values: string[]) {
    setEntries(
      (previous) =>
        previous?.map((entry) => {
          if (!selection.has(entry.path)) return entry
          const song = entry.song
          const next = field === 'tags' ? [...new Set([...song.tags, ...values])] : values
          return { ...entry, song: { ...song, [field]: next } }
        }) ?? null,
    )
  }

  function importSongs() {
    importer.mutate(
      selected.map(({ song, folderTags: folders }) => ({
        ...song,
        tags: folderTags ? [...new Set([...folders, ...song.tags])] : song.tags,
      })),
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>从本地目录导入</DialogTitle>
          <DialogDescription>
            从文件名和子目录识别曲目信息。桌面直放曲目使用已授权目录中的相对路径。
          </DialogDescription>
        </DialogHeader>
        <Input
          type="file"
          webkitdirectory=""
          className="sr-only"
          tabIndex={-1}
          aria-label="音频目录"
          ref={fileInput}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? [])
            event.currentTarget.value = ''
            loadEntries(
              scanLocalSongPaths(
                files.map(({ webkitRelativePath }) =>
                  webkitRelativePath.split('/').slice(1).join('/'),
                ),
                false,
              ),
            )
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
          >
            <FolderOpen /> 选择文件夹
          </Button>
          {desktop.data && (
            <>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => scan.mutate(true)}
              >
                <HardDrive /> 授权直放目录
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => scan.mutate(false)}
              >
                扫描已授权目录
              </Button>
            </>
          )}
        </div>
        {entries?.length ? (
          <>
            <SettingRow
              title={`识别 ${entries.length} 首 · 选中 ${selected.length} 首`}
              variant="none"
            >
              <label className="flex items-center gap-2">
                <Checkbox
                  checked={folderTags}
                  disabled={busy}
                  onCheckedChange={setFolderTags}
                />
                子目录作为标签
              </label>
              <Button
                variant="ghost"
                disabled={busy || !allowed.length}
                onClick={() =>
                  setSelection(
                    selected.length === allowed.length
                      ? new Set()
                      : new Set(allowed.map(({ path }) => path)),
                  )
                }
              >
                {selected.length && selected.length === allowed.length
                  ? '取消全选'
                  : '全选可导入曲目'}
              </Button>
            </SettingRow>
            <LocalSongCandidateList
              entries={entries}
              selection={selection}
              existing={existing}
              folderTags={folderTags}
              busy={busy}
              onToggle={toggle}
            />
            <BatchLocalSongFields
              disabled={busy || !selected.length}
              onApply={editSelection}
            />
          </>
        ) : (
          <Empty title={entries ? '目录中没有可导入的音频' : '选择包含音频的文件夹'} />
        )}
        <DialogFooter>
          <Button
            variant="outline"
            disabled={busy}
            onClick={onClose}
          >
            关闭
          </Button>
          <Button
            disabled={busy || !selected.length}
            onClick={importSongs}
          >
            添加 {selected.length} 首
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function LocalSongCandidateList({
  entries,
  selection,
  existing,
  folderTags,
  busy,
  onToggle,
}: {
  entries: LocalSongCandidate[]
  selection: Set<string>
  existing: Set<string>
  folderTags: boolean
  busy: boolean
  onToggle: (path: string, checked: boolean) => void
}) {
  return (
    <ScrollArea className="max-h-64 rounded-md border border-border">
      <ul className="divide-y divide-border">
        {entries.map(({ song, path, folderTags: folders }) => {
          const exists = existing.has(localSongIdentity(song))
          const labels = [
            ...song.author,
            ...song.language,
            ...new Set([...(folderTags ? folders : []), ...song.tags]),
          ]
          return (
            <li key={path}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2">
                <Checkbox
                  aria-label={`选择 ${song.name}`}
                  checked={!exists && selection.has(path)}
                  disabled={exists || busy}
                  onCheckedChange={(checked) => onToggle(path, checked)}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{song.name}</div>
                  <div className="truncate text-muted-foreground">{labels.join(' · ')}</div>
                </div>
                {song.sourceId && <Badge variant="outline">桌面直放</Badge>}
                {exists && <Badge variant="secondary">已添加</Badge>}
              </label>
            </li>
          )
        })}
      </ul>
    </ScrollArea>
  )
}
