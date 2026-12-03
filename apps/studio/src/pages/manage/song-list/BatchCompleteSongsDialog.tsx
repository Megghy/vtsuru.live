import { useMutation } from '@tanstack/react-query'
import type { ResponseSongModel } from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  Progress,
  ScrollArea,
  toast,
} from '@vtsuru/ui'
import { Search } from 'lucide-react'
import { useRef, useState } from 'react'

import { studioPost } from '../../../auth/account'
import {
  completeSong,
  completionFields,
  createMusicLookup,
  maxCompletionSongs,
  needsCompletion,
  type CompletionDraft,
  type CompletionField,
} from './songCompletion'
import { normalizeSongModel, songToUpdatePayload, type SongModel } from './types'

interface ScanResult {
  processed: number
  total: number
  failures: number
  drafts: CompletionDraft[]
}

async function scanSongs(
  songs: SongModel[],
  fields: ReadonlySet<CompletionField>,
  isDemoMode: boolean,
  signal: AbortSignal,
  onProgress: (result: ScanResult) => void,
) {
  let result: ScanResult = { processed: 0, total: songs.length, failures: 0, drafts: [] }
  onProgress(result)
  const lookup = await createMusicLookup(signal, isDemoMode)
  for (const song of songs) {
    if (signal.aborted) break
    try {
      // Sequential lookups avoid a burst of requests to upstream music providers.
      const match = await lookup(song)
      if (signal.aborted) break
      const draft = match && completeSong(song, match, fields)
      if (draft) result = { ...result, drafts: [...result.drafts, draft] }
    } catch {
      if (signal.aborted) break
      result = { ...result, failures: result.failures + 1 }
    }
    result = { ...result, processed: result.processed + 1 }
    onProgress(result)
  }
}

export function BatchCompleteSongsDialog({
  songs,
  isDemoMode,
  onClose,
  onSaved,
}: {
  songs: SongModel[]
  isDemoMode: boolean
  onClose: () => void
  onSaved: (songs: SongModel[]) => void
}) {
  const [fields, setFields] = useState(() => new Set(completionFields.map(({ key }) => key)))
  const [result, setResult] = useState<ScanResult | null>(null)
  const [excluded, setExcluded] = useState(new Set<string>())
  const abort = useRef<AbortController | null>(null)
  const candidates = songs.filter((song) => needsCompletion(song, fields))
  const selected = (result?.drafts ?? []).filter(({ song }) => !excluded.has(song.key))
  const scan = useMutation({
    mutationFn: (controller: AbortController) =>
      scanSongs(
        candidates.slice(0, maxCompletionSongs),
        fields,
        isDemoMode,
        controller.signal,
        setResult,
      ),
    onError: (error) => toast.error(error.message),
  })
  const save = useMutation({
    mutationFn: async (drafts: CompletionDraft[]) => {
      const modified = drafts.map(({ song }) => song)
      if (isDemoMode) return modified
      const updated = await studioPost<ResponseSongModel[]>(
        '/api/song-list/update-batch',
        modified.map(songToUpdatePayload),
      )
      return updated.map(normalizeSongModel)
    },
    onSuccess: (updated) => {
      onSaved(updated)
      toast.success(`已补全 ${updated.length} 首曲目`)
      onClose()
    },
    onError: (error) => toast.error(error.message),
  })
  const busy = scan.isPending || save.isPending

  function start() {
    const controller = new AbortController()
    abort.current = controller
    setExcluded(new Set())
    scan.mutate(controller)
  }

  function toggleField(field: CompletionField, checked: boolean) {
    const next = new Set(fields)
    if (checked) next.add(field)
    else next.delete(field)
    setFields(next)
    setResult(null)
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>批量补全曲目信息</DialogTitle>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {completionFields.map(({ key, label }) => (
            <label
              key={key}
              className="flex items-center gap-2"
            >
              <Checkbox
                checked={fields.has(key)}
                disabled={busy}
                onCheckedChange={(checked) => toggleField(key, checked)}
              />
              {label}
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-muted-foreground">
            待补全 {candidates.length} 首 · 每次最多 {maxCompletionSongs} 首
          </span>
          {scan.isPending ? (
            <Button
              variant="outline"
              onClick={() => abort.current?.abort()}
            >
              停止扫描
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled={save.isPending || !candidates.length}
              onClick={start}
            >
              <Search />
              {result ? '重新扫描' : '扫描网易云'}
            </Button>
          )}
        </div>
        {result && (
          <ScanResults
            result={result}
            excluded={excluded}
            busy={busy}
            onToggle={(key, checked) => {
              const next = new Set(excluded)
              if (checked) next.delete(key)
              else next.add(key)
              setExcluded(next)
            }}
          />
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
            onClick={() => save.mutate(selected)}
          >
            保存 {selected.length} 首
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ScanResults({
  result,
  excluded,
  busy,
  onToggle,
}: {
  result: ScanResult
  excluded: Set<string>
  busy: boolean
  onToggle: (key: string, checked: boolean) => void
}) {
  return (
    <div className="space-y-2">
      <Progress
        aria-label="扫描进度"
        value={Math.round((result.processed / result.total) * 100)}
      />
      <div
        role="status"
        className="text-muted-foreground"
      >
        已扫描 {result.processed} / {result.total} 首 · 可补全 {result.drafts.length} 首
        {result.failures > 0 && ` · 查询失败 ${result.failures} 首`}
      </div>
      {result.drafts.length ? (
        <ScrollArea className="max-h-64 rounded-md border border-border">
          <ul className="divide-y divide-border">
            {result.drafts.map(({ song, matchName, matchAuthors, labels }) => (
              <li key={song.key}>
                <label className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                  <Checkbox
                    aria-label={`补全 ${song.name}`}
                    checked={!excluded.has(song.key)}
                    disabled={busy}
                    onCheckedChange={(checked) => onToggle(song.key, checked)}
                  />
                  <div className="min-w-0 flex-1 basis-32">
                    <div className="truncate font-medium">{song.name}</div>
                    <div className="truncate text-muted-foreground">
                      {[matchName, ...matchAuthors].join(' · ')}
                    </div>
                  </div>
                  <span className="flex flex-wrap gap-1">
                    {labels.map((label) => (
                      <Badge
                        key={label}
                        variant="secondary"
                      >
                        {label}
                      </Badge>
                    ))}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </ScrollArea>
      ) : (
        !busy && <Empty title="未找到可补全的信息" />
      )}
    </div>
  )
}
