import { unwrapOk } from '@vtsuru/api'
import type { ResponseSongrequestResponseAndSettings } from '@vtsuru/api/generated'
import {
  getApiLiveRequestGetActiveAndSettings,
  getApiLiveRequestGetToday,
} from '@vtsuru/api/generated/live-request'
import { Badge, cn, Empty, OverlaySurface } from '@vtsuru/ui/lite'
import { CheckCircle2, Disc3, Play, Sparkles } from 'lucide-react'
import { useState } from 'react'

import { AutoScrollList } from '../components/AutoScrollList'
import { ObsMissingParam } from '../components/ObsMissingParam'
import { ObsNotificationOverlay } from '../components/ObsNotificationOverlay'
import { useObsRealtimeSync } from '../hooks/use-obs-realtime'
import { getLiveRequestDisplay, type LiveRequestMode } from '../lib/live-request-data'
import { getOverlayToneClasses, parseNumParam, parseOverlayStyle } from '../lib/obs-params'

const emptyDisplay = {
  title: undefined,
  hideWhenEmpty: false,
  current: undefined,
  items: [],
  footerTags: [],
}

export interface LiveRequestPageProps {
  params: URLSearchParams
  mode?: LiveRequestMode
  embedded?: boolean
}

export default function LiveRequestPage({
  params,
  mode = 'active',
  embedded = false,
}: LiveRequestPageProps) {
  const rawId = Number(params.get('id') ?? params.get('uid'))
  const id = Number.isInteger(rawId) && rawId > 0 && rawId <= 2_147_483_647 ? rawId : undefined
  const styleName = parseOverlayStyle(params.get('style'))
  const speed = parseNumParam(params, 'speed', 1, 0, 5)
  const [snapshot, setSnapshot] = useState<ResponseSongrequestResponseAndSettings>()
  const data = snapshot ? getLiveRequestDisplay(snapshot, mode) : emptyDisplay
  const getRequests =
    mode === 'today' ? getApiLiveRequestGetToday : getApiLiveRequestGetActiveAndSettings

  useObsRealtimeSync({
    topic: id ? `obs:display:live-request:${id}` : null,
    enabled: Boolean(id),
    eventName: 'Changed',
    refreshOnEvent: true,
    onSync: async (signal) => {
      const result = unwrapOk(await getRequests({ id }, { signal }))
      if (!signal.aborted) setSnapshot(result)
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

  const hidden = !embedded && data.hideWhenEmpty && !data.current && data.items.length === 0
  const tone = getOverlayToneClasses(styleName)
  const titleText = data.title ?? (mode === 'today' ? '今日已唱' : '点播')

  return (
    <div className={cn('h-full w-full', embedded ? 'p-0' : 'p-2.5')}>
      {!embedded && <ObsNotificationOverlay uid={String(id)} />}
      {!hidden && (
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
              {data.items.length} 首
            </Badge>
          </div>

          {data.current && (
            <div className="mx-3 mt-2.5 flex items-center gap-2.5 rounded-lg border border-sky-400/30 bg-sky-500/12 px-3 py-2">
              <Play className={cn('size-3.5 shrink-0 fill-current', tone.accent)} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold">{data.current.title}</div>
                <div className={cn('truncate text-xs', tone.muted)}>
                  {[data.current.requester, mode === 'today' ? '最新完成' : null]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
            </div>
          )}

          <div className="flex min-h-0 flex-1 flex-col px-3 py-2.5">
            {data.items.length === 0 ? (
              <div className="flex flex-1 items-center justify-center">
                <Empty
                  title={mode === 'today' ? '今日暂无已完成记录' : '暂无人点播'}
                  className={cn('py-4', tone.muted)}
                />
              </div>
            ) : (
              <AutoScrollList
                speed={speed}
                itemCount={data.items.length}
                gap={8}
              >
                {data.items.map((item, idx) => (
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
                        {item.notes && <span>{item.notes}</span>}
                        {item.requester && <span>{item.requester}</span>}
                        {item.price && <span className={tone.accent}>{item.price}</span>}
                        {item.medal && <span>{item.medal}</span>}
                      </div>
                    </div>
                  </div>
                ))}
              </AutoScrollList>
            )}
          </div>

          {data.footerTags.length > 0 && (
            <div
              className={cn(
                'flex flex-wrap items-center gap-2 border-t border-white/10 px-3 py-1.5 text-[11px]',
                tone.muted,
              )}
            >
              {data.footerTags.map((tag) => (
                <span key={tag.label}>
                  {tag.label}: <strong className="text-current">{tag.value}</strong>
                </span>
              ))}
            </div>
          )}
        </OverlaySurface>
      )}
    </div>
  )
}
