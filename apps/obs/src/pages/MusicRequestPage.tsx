import { unwrapOk } from '@vtsuru/api'
import { getApiMusicRequestGetWaiting } from '@vtsuru/api/generated/music-request'
import { isSafeHttpUrl } from '@vtsuru/shared'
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
  readBool,
  readNum,
  readStr,
  unwrapApiPayload,
} from '../lib/obs-params'

interface WaitingSongItem {
  id: string
  name: string
  artist: string
  requester: string
  cover?: string
  isPinned?: boolean
}

interface MusicRequestSnapshot {
  obsTitle?: string
  hideWhenEmpty: boolean
  maxDisplayCount: number
  playing: WaitingSongItem | null
  waiting: WaitingSongItem[]
}

function mapWaitMusic(entry: unknown, idx: number): WaitingSongItem {
  const item = asRecord(entry)
  const music = asRecord(item?.music) ?? item
  const from = asRecord(item?.from)
  const authors = readArray(music, ['author', 'authors'])
    .map((a) => (typeof a === 'string' ? a : ''))
    .filter(Boolean)
  const cover = readStr(music, ['cover'])

  return {
    id: readStr(item, ['requestId', 'id'], readStr(music, ['id'], `mr-${idx}`)),
    name: readStr(music, ['name', 'songName', 'title'], `歌曲 #${idx + 1}`),
    artist: authors.join('/') || readStr(music, ['artist', 'singer'], ''),
    requester: from
      ? readStr(from, ['name', 'uname'], '观众')
      : readStr(item, ['uname', 'requester'], '主播添加'),
    cover: cover && isSafeHttpUrl(cover) ? cover : undefined,
    isPinned: readBool(item, ['isPinned'], false),
  }
}

function parseMusicRequestSnapshot(raw: unknown): MusicRequestSnapshot {
  const unwrapped = unwrapApiPayload(raw)
  const rec = asRecord(unwrapped)
  const list = Array.isArray(unwrapped)
    ? unwrapped
    : readArray(rec, ['waiting', 'songs', 'list', 'items'])

  const playingRaw = asRecord(rec?.playing)
  return {
    obsTitle: readStr(rec, ['obsTitle']) || undefined,
    hideWhenEmpty: readBool(rec, ['hideWhenEmpty'], false),
    maxDisplayCount: Math.max(0, readNum(rec, ['maxDisplayCount'], 0)),
    playing: playingRaw ? mapWaitMusic(playingRaw, -1) : null,
    waiting: list.map(mapWaitMusic),
  }
}

export interface MusicRequestPageProps {
  params: URLSearchParams
  embedded?: boolean
}

export default function MusicRequestPage({ params, embedded = false }: MusicRequestPageProps) {
  const id = parseStrParam(params, 'id') || parseStrParam(params, 'uid')
  const styleName = parseOverlayStyle(params.get('style'))
  const speed = parseNumParam(params, 'speed', 1, 0, 5)
  const maxParam = Math.round(parseNumParam(params, 'max', 0, 0, 100))

  const [snapshot, setSnapshot] = useState<MusicRequestSnapshot>({
    hideWhenEmpty: false,
    maxDisplayCount: 0,
    playing: null,
    waiting: [],
  })

  const fetchWaiting = async (signal?: AbortSignal) => {
    if (!id) return
    const res = unwrapOk(await getApiMusicRequestGetWaiting({ id: Number(id) }, { signal }))
    setSnapshot(parseMusicRequestSnapshot(res))
  }

  useObsRealtimeSync({
    topic: id ? `obs:display:music-request:${id}` : null,
    enabled: Boolean(id),
    pollIntervalMs: 8000,
    onSync: (signal) => fetchWaiting(signal),
    onEvent: (payload) => {
      const next = parseMusicRequestSnapshot(payload)
      if (next.waiting.length > 0 || next.playing || Array.isArray(payload)) {
        setSnapshot(next)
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

  if (!embedded && snapshot.hideWhenEmpty && !snapshot.playing && snapshot.waiting.length === 0) {
    return null
  }

  const tone = getOverlayToneClasses(styleName)
  const effectiveMax = maxParam > 0 ? maxParam : snapshot.maxDisplayCount
  const songs = effectiveMax > 0 ? snapshot.waiting.slice(0, effectiveMax) : snapshot.waiting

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
            <span>{snapshot.obsTitle || '点歌机'}</span>
          </div>
          <Badge
            variant="secondary"
            className="border-white/10 bg-white/10 tabular-nums text-current"
          >
            待播 {snapshot.waiting.length} 首
          </Badge>
        </div>

        {snapshot.playing && (
          <div className="mx-3 mt-2.5 flex items-center gap-2.5 rounded-lg border border-sky-400/30 bg-sky-500/12 px-3 py-2">
            {snapshot.playing.cover ? (
              <img
                src={snapshot.playing.cover}
                alt={snapshot.playing.name}
                className="size-9 shrink-0 rounded object-cover"
              />
            ) : (
              <Play className={cn('size-4 shrink-0 fill-current', tone.accent)} />
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold">{snapshot.playing.name}</div>
              <div className={cn('truncate text-xs', tone.muted)}>
                {snapshot.playing.artist ? `${snapshot.playing.artist} · ` : ''}
                {snapshot.playing.requester}
              </div>
            </div>
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col px-3 py-2.5">
          {songs.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <Empty
                title="暂无人点歌"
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
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold">{song.name}</span>
                      {song.isPinned && (
                        <Badge className="h-4 shrink-0 rounded bg-amber-400/20 px-1.5 text-[10px] font-semibold text-amber-300">
                          置顶
                        </Badge>
                      )}
                    </div>
                    <div className={cn('mt-0.5 truncate text-xs', tone.muted)}>
                      {song.artist ? `${song.artist} · ` : ''}
                      {song.requester}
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
