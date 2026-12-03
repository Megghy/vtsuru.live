import { useMutation } from '@tanstack/react-query'
import type { AddSongModel, ResponseSongModel, UpsertSongsBatchResult } from '@vtsuru/api/generated'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ScrollArea,
  toast,
} from '@vtsuru/ui'
import { FileUp } from 'lucide-react'
import { useRef, useState } from 'react'

import { studioPost } from '../../../auth/account'
import { parseSongCsv, SONG_CSV_TEMPLATE } from './songCsv'
import { normalizeSongModel, type SongModel } from './types'

function demoImport(rows: AddSongModel[], songs: SongModel[], overwrite: boolean) {
  const byName = new Map(songs.map((song) => [song.name.toLowerCase(), song]))
  const oldKeys = new Set(songs.map(({ key }) => key))
  const added: SongModel[] = []
  const updated = new Map<string, SongModel>()
  let skipped = 0
  for (const row of rows) {
    const previous = byName.get(row.name.toLowerCase())
    const song = normalizeSongModel({
      ...row,
      tags: row.tags ?? [],
      aliases: row.aliases ?? [],
      lyricOffsetMs: row.lyricOffsetMs ?? undefined,
      key: previous?.key,
    })
    if (!previous) {
      added.push(song)
      byName.set(song.name.toLowerCase(), song)
    } else if (overwrite && oldKeys.has(previous.key)) {
      updated.set(song.key, {
        ...song,
        requestCount: previous.requestCount,
        finishCount: previous.finishCount,
      })
    } else {
      skipped++
    }
  }
  return { added, updated: [...updated.values()], skipped }
}

async function importSongs(rows: AddSongModel[], overwrite: boolean) {
  if (overwrite) {
    const result = await studioPost<UpsertSongsBatchResult>('/api/song-list/upsert-batch', rows, {
      params: { updateExisting: true },
    })
    return {
      added: result.added.map(normalizeSongModel),
      updated: result.updated.map(normalizeSongModel),
      skipped: result.skipped,
    }
  }
  const result = await studioPost<ResponseSongModel[]>('/api/song-list/add', rows)
  return {
    added: result.map(normalizeSongModel),
    updated: [],
    skipped: rows.length - result.length,
  }
}

export function SongCsvImportDialog({
  onClose,
  songs,
  isDemoMode,
  onImported,
}: {
  onClose: () => void
  songs: SongModel[]
  isDemoMode: boolean
  onImported: (result: { added: SongModel[]; updated: SongModel[] }) => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<{ name: string; rows: AddSongModel[] } | null>(null)
  const parser = useMutation({
    mutationFn: async (selected: File) => {
      const rows = await parseSongCsv(await selected.text())
      if (!rows.length) throw new Error('CSV 中没有可导入的曲目')
      return { name: selected.name, rows }
    },
    onSuccess: setFile,
  })
  const importer = useMutation({
    mutationFn: ({ rows, overwrite }: { rows: AddSongModel[]; overwrite: boolean }) =>
      isDemoMode
        ? Promise.resolve(demoImport(rows, songs, overwrite))
        : importSongs(rows, overwrite),
    onSuccess: (result) => {
      onImported(result)
      toast.success(
        `新增 ${result.added.length} 首，更新 ${result.updated.length} 首，跳过 ${result.skipped} 首`,
      )
      onClose()
    },
    onError: (error) => toast.error(error.message),
  })
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !importer.isPending) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>从 CSV 导入 / 回导更新</DialogTitle>
          <DialogDescription>选择导出的歌单或包含「名称」列的 UTF-8 CSV。</DialogDescription>
        </DialogHeader>
        <input
          type="file"
          className="sr-only"
          tabIndex={-1}
          aria-label="CSV 文件"
          accept=".csv,text/csv"
          ref={fileInput}
          onChange={(event) => {
            const selected = event.target.files?.[0]
            event.target.value = ''
            if (!selected) return
            setFile(null)
            parser.mutate(selected)
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            disabled={parser.isPending || importer.isPending}
            onClick={() => fileInput.current?.click()}
          >
            <FileUp />
            {file ? '重新选择 CSV' : '选择 CSV'}
          </Button>
          <Button
            variant="ghost"
            render={
              <a
                href={`data:text/csv;charset=utf-8,${encodeURIComponent(`\uFEFF${SONG_CSV_TEMPLATE}`)}`}
                download="歌单导入模板.csv"
              />
            }
          >
            下载 CSV 模板
          </Button>
        </div>
        {parser.isError && (
          <p
            role="alert"
            className="text-destructive"
          >
            {parser.error.message}
          </p>
        )}
        {file && (
          <div className="space-y-2">
            <p className="flex-between gap-2">
              <span className="truncate">{file.name}</span>
              <span className="shrink-0 text-muted-foreground">已解析 {file.rows.length} 首</span>
            </p>
            <ScrollArea className="max-h-44 rounded-md border border-border">
              <ul
                className="divide-y divide-border"
                aria-label="待导入曲目"
              >
                {file.rows.slice(0, 20).map((song, index) => (
                  <li
                    key={`${song.name}-${index}`}
                    className="flex-between gap-2 px-3 py-2"
                  >
                    <span className="truncate">{song.name}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {song.author.join(' / ')}
                    </span>
                  </li>
                ))}
              </ul>
            </ScrollArea>
            <p className="text-muted-foreground">覆盖更新会以文件中的内容替换匹配曲目的资料。</p>
          </div>
        )}
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={onClose}
            disabled={importer.isPending}
          >
            取消
          </Button>
          <Button
            variant="outline"
            disabled={!file || importer.isPending}
            onClick={() => {
              if (file) importer.mutate({ rows: file.rows, overwrite: false })
            }}
          >
            只新增
          </Button>
          <Button
            disabled={!file || importer.isPending}
            onClick={() => {
              if (file) importer.mutate({ rows: file.rows, overwrite: true })
            }}
          >
            新增并覆盖更新
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
