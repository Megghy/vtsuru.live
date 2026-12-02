import { getDefaultApiClient } from '@vtsuru/api'
import { getGuardColor, getGuardLabel } from '@vtsuru/danmaku/engines'
import { Badge, cn, Empty, OverlaySurface } from '@vtsuru/ui/lite'
import { CheckCircle2, Disc3, Sparkles } from 'lucide-react'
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
  type OverlayStyleName,
} from '../lib/obs-params'

export interface LiveRequestItem {
  id: string
  title: string
  artist?: string
  requester: string
  guardLevel: number
  isPriority: boolean
  completed: boolean
  note?: string
}

function parseLiveRequestItems(raw: unknown): { title?: string; items: LiveRequestItem[] } {
  const unwrapped = unwrapApiPayload(raw)
  const rec = asRecord(unwrapped)
  const list = Array.isArray(unwrapped)
    ? unwrapped
    : readArray(rec, ['items', 'list', 'requests', 'active', 'today', 'waiting'])
  const settings = asRecord(rec?.settings) ?? asRecord(rec?.setting)
  const title = readStr(settings, ['title', 'headerTitle']) || undefined

  const items: LiveRequestItem[] = list.map((entry, idx) => {
    const item = asRecord(entry)
    return {
      id: readStr(item, ['id', 'requestId'], `lr-${idx}`),
      title: readStr(item, ['name', 'title', 'songName', 'content'], `点播条目 #${idx + 1}`),
      artist: readStr(item, ['artist', 'author', 'singer']) || undefined,
      requester: readStr(item, ['uname', 'userName', 'requester', 'sender'], '观众'),
      guardLevel: readNum(item, ['guardLevel', 'guard'], 0),
      isPriority: readBool(item, ['isPriority', 'priority', 'isSC'], false),
      completed: readBool(item, ['completed', 'isDone', 'done'], false),
      note: readStr(item, ['note', 'remark', 'message']) || undefined,
    }
  })

  return { title, items }
}

export interface LiveRequestPageProps {
  params: URLSearchParams
  mode?: 'active' | 'today'
  embedded?: boolean
}

export default function LiveRequestPage({
  params,
  mode = 'active',
  embedded = false,
}: LiveRequestPageProps) {
  const id = parseStrParam(params, 'id') || parseStrParam(params, 'uid')
  const styleName: OverlayStyleName = parseOverlayStyle(params.get('style'))
  const speed = parseNumParam(params, 'speed', 1, 0, 5)

  const [items, setItems] = useState<LiveRequestItem[]>([])
  const [headerTitle, setHeaderTitle] = useState<string>('')

  const endpoint =
    mode === 'today' ? '/api/live-request/get-today' : '/api/live-request/get-active-and-settings'

  const fetchList = async (signal?: AbortSignal) => {
    if (!id) return
    const res = await getDefaultApiClient().request<unknown>(endpoint, {
      params: { id },
      signal,
    })
    const parsed = parseLiveRequestItems(res)
    setItems(parsed.items)
    if (parsed.title) setHeaderTitle(parsed.title)
  }

  useObsRealtimeSync({
    topic: id ? `obs:display:live-request:${id}` : null,
    enabled: Boolean(id),
    pollIntervalMs: 8000,
    onSync: (signal) => fetchList(signal),
    onEvent: (payload) => {
      const parsed = parseLiveRequestItems(payload)
      if (parsed.items.length > 0 || Array.isArray(payload)) {
        setItems(parsed.items)
        if (parsed.title) setHeaderTitle(parsed.title)
      } else {
        void fetchList()
      }
    },
  })

  if (!id) {
    return (
      <ObsMissingParam
        moduleName={mode === 'today' ? '今日已处理点播' : '互动点播列表'}
        requiredParams={['id']}
        exampleQuery={`/obs/${mode === 'today' ? 'live-request-today' : 'live-request'}?id=10001&style=classic`}
      />
    )
  }

  const tone = getOverlayToneClasses(styleName)
  const titleText = headerTitle || (mode === 'today' ? '今日已完成点播' : '互动点播队列')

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
            {mode === 'today' ? (
              <CheckCircle2 className={cn('size-4 shrink-0', tone.accent)} />
            ) : (
              <Disc3 className={cn('size-4 shrink-0', tone.accent)} />
            )}
            <span className="truncate">{titleText}</span>
          </div>
          <Badge
            variant="secondary"
            className="border-white/10 bg-white/10 tabular-nums text-current"
          >
            {items.length} 首
          </Badge>
        </div>

        <div className="flex min-h-0 flex-1 flex-col px-3 py-2.5">
          {items.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <Empty
                title={mode === 'today' ? '今日暂无已完成记录' : '当前暂无待处理点播'}
                className={cn('py-4', tone.muted)}
              />
            </div>
          ) : (
            <AutoScrollList
              speed={speed}
              itemCount={items.length}
              gap={8}
            >
              {items.map((item, idx) => {
                const guardLabel = getGuardLabel(item.guardLevel)
                const guardColor = getGuardColor(item.guardLevel)
                return (
                  <div
                    key={item.id}
                    className={cn('flex items-center gap-2.5 px-3 py-2', tone.item)}
                  >
                    <span
                      className={cn(
                        'w-6 shrink-0 text-center text-xs font-bold tabular-nums',
                        idx === 0 && mode === 'active' ? tone.accent : tone.muted,
                      )}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-sm font-semibold">
                        <span className="truncate">{item.title}</span>
                        {item.isPriority && (
                          <Badge className="h-4 shrink-0 gap-0.5 rounded bg-amber-400/20 px-1.5 text-[10px] font-semibold text-amber-300">
                            <Sparkles className="size-2.5" />
                            插队
                          </Badge>
                        )}
                      </div>
                      <div
                        className={cn(
                          'mt-0.5 flex flex-wrap items-center gap-1.5 text-xs',
                          tone.muted,
                        )}
                      >
                        {item.artist && <span>{item.artist}</span>}
                        <span>点播：{item.requester}</span>
                        {guardLabel && (
                          <span
                            className="font-semibold"
                            style={{ color: guardColor }}
                          >
                            {guardLabel}
                          </span>
                        )}
                      </div>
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
