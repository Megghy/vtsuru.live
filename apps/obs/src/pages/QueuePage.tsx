import { unwrapOk } from '@vtsuru/api'
import { getApiQueueGetActiveAndSettings } from '@vtsuru/api/generated/queue'
import {
  getGuardColor,
  getGuardLabel,
  sortByQueueType,
  type QueueSortableItem,
  type QueueSortType,
} from '@vtsuru/danmaku/engines'
import { Badge, cn, Empty, OverlaySurface } from '@vtsuru/ui/lite'
import { Play, Sparkles, Users } from 'lucide-react'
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
  progressing?: boolean
}

function parseSortType(raw?: string | null): QueueSortType {
  if (raw === 'guard' || raw === 'price' || raw === 'priority') return raw
  return 'time'
}

interface ParsedQueuePayload {
  title?: string
  sortType?: QueueSortType
  hideWhenEmpty: boolean
  teamSize: number
  showContent: boolean
  progressing: QueueEntryItem[]
  items: QueueEntryItem[]
}

function mapQueueEntry(entry: unknown, idx: number): QueueEntryItem {
  const item = asRecord(entry)
  const userObj = asRecord(item?.user)
  return {
    id: readStr(item, ['id', 'uid'], `q-${idx}`),
    uname: readStr(
      userObj,
      ['name', 'uname'],
      readStr(item, ['uname', 'userName', 'name'], `排队观众 #${idx + 1}`),
    ),
    createdAt: readNum(item, ['createAt', 'createdAt', 'joinTime', 'timestamp'], idx),
    guardLevel: readNum(
      userObj,
      ['guard_level', 'guardLevel'],
      readNum(item, ['guardLevel', 'guard'], 0),
    ),
    price: readNum(item, ['giftPrice', 'mysteryBoxPrice', 'price', 'scPrice'], 0),
    isPriority: readBool(item, ['isPriority', 'priority'], false),
    note: readStr(item, ['content', 'note', 'remark', 'message']) || undefined,
  }
}

function parseQueueResponse(raw: unknown): ParsedQueuePayload {
  const unwrapped = unwrapApiPayload(raw)
  const rec = asRecord(unwrapped)
  const settings = asRecord(rec?.settings) ?? asRecord(rec?.setting)
  const list = Array.isArray(unwrapped)
    ? unwrapped
    : readArray(rec, ['active', 'items', 'list', 'users', 'queue'])
  const rawProgressing = readArray(rec, ['progressing', 'current'])

  const progressing: QueueEntryItem[] = rawProgressing.map(mapQueueEntry)
  const items: QueueEntryItem[] = []

  list.forEach((entry, idx) => {
    const r = asRecord(entry)
    const status = readStr(r, ['status']).toLowerCase()
    const isProg =
      status === 'progressing' || status === '1' || readBool(r, ['isProgressing'], false)
    const mapped = mapQueueEntry(entry, idx)
    if (isProg && rawProgressing.length === 0) {
      progressing.push(mapped)
    } else {
      items.push(mapped)
    }
  })

  const rawSort = readStr(settings, ['sortType', 'queueType'])
  return {
    title: readStr(settings, ['title', 'name']) || undefined,
    sortType: rawSort ? parseSortType(rawSort) : undefined,
    hideWhenEmpty: readBool(settings, ['hideWhenEmpty'], false),
    teamSize: Math.max(1, readNum(settings, ['teamSize'], 1)),
    showContent: readBool(settings, ['showContent'], true),
    progressing,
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

  const [queueData, setQueueData] = useState<ParsedQueuePayload>({
    hideWhenEmpty: false,
    teamSize: 1,
    showContent: true,
    progressing: [],
    items: [],
  })

  const fetchQueue = async (signal?: AbortSignal) => {
    if (!id) return
    const res = unwrapOk(await getApiQueueGetActiveAndSettings({ id: Number(id) }, { signal }))
    setQueueData(parseQueueResponse(res))
  }

  useObsRealtimeSync({
    topic: id ? `obs:display:queue:${id}` : null,
    enabled: Boolean(id),
    pollIntervalMs: 8000,
    onSync: (signal) => fetchQueue(signal),
    onEvent: (payload) => {
      const parsed = parseQueueResponse(payload)
      if (parsed.items.length > 0 || parsed.progressing.length > 0 || Array.isArray(payload)) {
        setQueueData(parsed)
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

  if (
    !embedded &&
    queueData.hideWhenEmpty &&
    queueData.progressing.length === 0 &&
    queueData.items.length === 0
  ) {
    return null
  }

  const effectiveSort = paramSort ? parseSortType(paramSort) : (queueData.sortType ?? 'time')
  const sortedItems = sortByQueueType(queueData.items, effectiveSort)
  const tone = getOverlayToneClasses(styleName)

  const headerTitle =
    queueData.title || (queueData.teamSize > 1 ? `排队 · ${queueData.teamSize}人车` : '排队')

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
            <span className="truncate">{headerTitle}</span>
          </div>
          <Badge
            variant="secondary"
            className="border-white/10 bg-white/10 tabular-nums text-current"
          >
            {queueData.teamSize > 1 && sortedItems.length > 0
              ? `等待 ${sortedItems.length} 人 · ${Math.ceil(sortedItems.length / queueData.teamSize)} 车`
              : `已有 ${sortedItems.length} 人`}
          </Badge>
        </div>

        {queueData.progressing.length > 0 && (
          <div className="mx-3 mt-2.5 flex items-center gap-2.5 rounded-lg border border-emerald-400/30 bg-emerald-500/12 px-3 py-2">
            <Play className="size-3.5 shrink-0 fill-current text-emerald-400" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold text-emerald-200">
                {queueData.progressing.length > 1
                  ? `本局车队 (${queueData.progressing.length}/${queueData.teamSize})`
                  : queueData.progressing[0]?.uname}
              </div>
              <div className={cn('truncate text-[11px]', tone.muted)}>
                {queueData.progressing.length > 1
                  ? queueData.progressing.map((m) => m.uname).join('、')
                  : queueData.progressing[0]?.note || '进行中'}
              </div>
            </div>
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col px-3 py-2.5">
          {sortedItems.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <Empty
                title="暂无人排队"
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
                        {queueData.teamSize > 1 && idx < queueData.teamSize && (
                          <Badge className="h-4 shrink-0 rounded bg-emerald-500/20 px-1.5 text-[10px] font-semibold text-emerald-300">
                            下一车
                          </Badge>
                        )}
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
                      {queueData.showContent && entry.note && (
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
