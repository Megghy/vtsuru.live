import { getDefaultApiClient } from '@vtsuru/api'
import { Badge, cn, Empty, OverlaySurface } from '@vtsuru/ui/lite'
import { Music2, Play } from 'lucide-react'
import { useState } from 'react'

import { AutoScrollList } from '../components/AutoScrollList'
import { ObsMissingParam } from '../components/ObsMissingParam'
import { ObsNotificationOverlay } from '../components/ObsNotificationOverlay'
import { useObsRealtimeSync } from '../hooks/use-obs-realtime'
import {
  asRecord,
  getOverlayToneClasses,
  parseNumParam,
  parseOverlayStyle,
  parseStrParam,
  readArray,
  readNum,
  readStr,
  unwrapApiPayload,
} from '../lib/obs-params'

interface WaitingSongItem {
  id: string
  name: string
  artist: string
  requester: string
  durationSec?: number
}

function parseWaitingSongs(raw: unknown): WaitingSongItem[] {
  const unwrapped = unwrapApiPayload(raw)
  const rec = asRecord(unwrapped)
  const list = Array.isArray(unwrapped)
    ? unwrapped
    : readArray(rec, ['waiting', 'songs', 'list', 'items'])

  return list.map((entry, idx) => {
    const item = asRecord(entry)
    return {
      id: readStr(item, ['id', 'songId', 'musicId'], `mr-${idx}`),
      name: readStr(item, ['name', 'songName', 'title'], `歌曲 #${idx + 1}`),
      artist: readStr(item, ['artist', 'singer', 'author'], ''),
      requester: readStr(item, ['uname', 'userName', 'requester'], '观众'),
      durationSec: readNum(item, ['duration', 'durationSec'], 0) || undefined,
    }
  })
}

export interface MusicRequestPageProps {
  params: URLSearchParams
  embedded?: boolean
}

export default function MusicRequestPage({ params, embedded = false }: MusicRequestPageProps) {
  const id = parseStrParam(params, 'id') || parseStrParam(params, 'uid')
  const styleName = parseOverlayStyle(params.get('style'))
  const speed = parseNumParam(params, 'speed', 1, 0, 5)
  const [songs, setSongs] = useState<WaitingSongItem[]>([])

  const fetchWaiting = async (signal?: AbortSignal) => {
    if (!id) return
    const res = await getDefaultApiClient().request<unknown>('/api/music-request/get-waiting', {
      params: { id },
      signal,
    })
    setSongs(parseWaitingSongs(res))
  }

  useObsRealtimeSync({
    topic: id ? `obs:display:music-request:${id}` : null,
    enabled: Boolean(id),
    pollIntervalMs: 8000,
    onSync: (signal) => fetchWaiting(signal),
    onEvent: (payload) => {
      const next = parseWaitingSongs(payload)
      if (next.length > 0 || Array.isArray(payload)) {
        setSongs(next)
      } else {
        void fetchWaiting()
      }
    },
  })

  if (!id) {
    return (
      <ObsMissingParam
        moduleName="弹幕点歌列表"
        requiredParams={['id']}
        exampleQuery="/obs/music-request?id=10001&style=classic"
      />
    )
  }

  const tone = getOverlayToneClasses(styleName)

  return (
    <div className={cn('h-full w-full', embedded ? 'p-0' : 'p-2.5')}>
      {!embedded && <ObsNotificationOverlay uid={id} />}
      <OverlaySurface
        overlayStyle={styleName}
        padding="none"
        className="flex h-full w-full flex-col"
      >
        <div
          className={cn('flex shrink-0 items-center justify-between px-3.5 py-2.5', tone.header)}
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            <Music2 className={cn('size-4 shrink-0', tone.accent)} />
            <span>等待播放列表</span>
          </div>
          <Badge
            variant="secondary"
            className="border-white/10 bg-white/10 tabular-nums text-current"
          >
            {songs.length} 首
          </Badge>
        </div>

        <div className="flex min-h-0 flex-1 flex-col px-3 py-2.5">
          {songs.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <Empty
                title="点歌队列为空"
                className={cn('py-4', tone.muted)}
              />
            </div>
          ) : (
            <AutoScrollList
              speed={speed}
              itemCount={songs.length}
              gap={8}
            >
              {songs.map((song, idx) => (
                <div
                  key={song.id}
                  className={cn('flex items-center gap-2.5 px-3 py-2', tone.item)}
                >
                  <span
                    className={cn(
                      'inline-flex w-6 shrink-0 items-center justify-center text-xs font-bold tabular-nums',
                      idx === 0 ? tone.accent : tone.muted,
                    )}
                  >
                    {idx === 0 ? <Play className="size-3.5 fill-current" /> : idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{song.name}</div>
                    <div className={cn('mt-0.5 truncate text-xs', tone.muted)}>
                      {song.artist ? `${song.artist} · ` : ''}
                      点歌：{song.requester}
                    </div>
                  </div>
                </div>
              ))}
            </AutoScrollList>
          )}
        </div>
      </OverlaySurface>
    </div>
  )
}
