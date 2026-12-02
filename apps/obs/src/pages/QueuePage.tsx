import { getDefaultApiClient } from '@vtsuru/api'
import {
  getGuardColor,
  getGuardLabel,
  sortByQueueType,
  type QueueSortableItem,
  type QueueSortType,
} from '@vtsuru/danmaku/engines'
import { Badge, cn, Empty, OverlaySurface } from '@vtsuru/ui/lite'
import { Sparkles, Users } from 'lucide-react'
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

interface QueueEntryItem extends QueueSortableItem {
  id: string
  uname: string
  note?: string
}

function parseSortType(raw?: string | null): QueueSortType {
  if (raw === 'guard' || raw === 'price' || raw === 'priority') return raw
  return 'time'
}

function parseQueueResponse(raw: unknown): {
  title?: string
  sortType?: QueueSortType
  items: QueueEntryItem[]
} {
  const unwrapped = unwrapApiPayload(raw)
  const rec = asRecord(unwrapped)
  const settings = asRecord(rec?.settings) ?? asRecord(rec?.setting)
  const list = Array.isArray(unwrapped)
    ? unwrapped
    : readArray(rec, ['items', 'list', 'users', 'queue', 'active'])

  const items: QueueEntryItem[] = list.map((entry, idx) => {
    const item = asRecord(entry)
    return {
      id: readStr(item, ['id', 'uid'], `q-${idx}`),
      uname: readStr(item, ['uname', 'userName', 'name'], `排队观众 #${idx + 1}`),
      createdAt: readNum(item, ['createdAt', 'joinTime', 'timestamp'], idx),
      guardLevel: readNum(item, ['guardLevel', 'guard'], 0),
      price: readNum(item, ['price', 'scPrice'], 0),
      isPriority: readBool(item, ['isPriority', 'priority'], false),
      note: readStr(item, ['note', 'remark', 'message']) || undefined,
    }
  })

  const rawSort = readStr(settings, ['sortType', 'queueType'])
  return {
    title: readStr(settings, ['title', 'name']) || undefined,
    sortType: rawSort ? parseSortType(rawSort) : undefined,
    items,
  }
}

export interface QueuePageProps {
  params: URLSearchParams
  embedded?: boolean
}

export default function QueuePage({ params, embedded = false }: QueuePageProps) {
  const id = parseStrParam(params, 'id') || parseStrParam(params, 'uid')
  const styleName = parseOverlayStyle(params.get('style'))
  const speed = parseNumParam(params, 'speed', 1, 0, 5)
  const paramSort = params.get('sort')

  const [items, setItems] = useState<QueueEntryItem[]>([])
  const [title, setTitle] = useState('')
  const [remoteSort, setRemoteSort] = useState<QueueSortType>('time')

  const fetchQueue = async (signal?: AbortSignal) => {
    if (!id) return
    const res = await getDefaultApiClient().request<unknown>('/api/queue/get-active-and-settings', {
      params: { id },
      signal,
    })
    const parsed = parseQueueResponse(res)
    setItems(parsed.items)
    if (parsed.title) setTitle(parsed.title)
    if (parsed.sortType) setRemoteSort(parsed.sortType)
  }

  useObsRealtimeSync({
    topic: id ? `obs:display:queue:${id}` : null,
    enabled: Boolean(id),
    pollIntervalMs: 8000,
    onSync: (signal) => fetchQueue(signal),
    onEvent: (payload) => {
      const parsed = parseQueueResponse(payload)
      if (parsed.items.length > 0 || Array.isArray(payload)) {
        setItems(parsed.items)
        if (parsed.title) setTitle(parsed.title)
        if (parsed.sortType) setRemoteSort(parsed.sortType)
      } else {
        void fetchQueue()
      }
    },
  })

  if (!id) {
    return (
      <ObsMissingParam
        moduleName="排队列表"
        requiredParams={['id']}
        exampleQuery="/obs/queue?id=10001&style=classic"
      />
    )
  }

  const effectiveSort = paramSort ? parseSortType(paramSort) : remoteSort
  const sortedItems = sortByQueueType(items, effectiveSort)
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
            <Users className={cn('size-4 shrink-0', tone.accent)} />
            <span className="truncate">{title || '当前排队列表'}</span>
          </div>
          <Badge
            variant="secondary"
            className="border-white/10 bg-white/10 tabular-nums text-current"
          >
            {sortedItems.length} 人
          </Badge>
        </div>

        <div className="flex min-h-0 flex-1 flex-col px-3 py-2.5">
          {sortedItems.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <Empty
                title="当前无人排队"
                className={cn('py-4', tone.muted)}
              />
            </div>
          ) : (
            <AutoScrollList
              speed={speed}
              itemCount={sortedItems.length}
              gap={8}
            >
              {sortedItems.map((entry, idx) => {
                const guardLevel = entry.guardLevel ?? 0
                const guardLabel = getGuardLabel(guardLevel)
                const guardColor = getGuardColor(guardLevel)
                return (
                  <div
                    key={entry.id}
                    className={cn('flex items-center gap-2.5 px-3 py-2', tone.item)}
                  >
                    <span
                      className={cn(
                        'w-6 shrink-0 text-center text-xs font-bold tabular-nums',
                        idx === 0 ? tone.accent : tone.muted,
                      )}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold">{entry.uname}</span>
                        {guardLabel && (
                          <span
                            className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                            style={{ backgroundColor: `${guardColor}28`, color: guardColor }}
                          >
                            {guardLabel}
                          </span>
                        )}
                        {entry.isPriority && (
                          <Badge className="h-4 shrink-0 gap-0.5 rounded bg-amber-400/20 px-1.5 text-[10px] font-semibold text-amber-300">
                            <Sparkles className="size-2.5" />
                            优先
                          </Badge>
                        )}
                      </div>
                      {entry.note && (
                        <div className={cn('mt-0.5 truncate text-xs', tone.muted)}>
                          {entry.note}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </AutoScrollList>
          )}
        </div>
      </OverlaySurface>
    </div>
  )
}
