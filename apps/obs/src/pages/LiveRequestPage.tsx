import { getDefaultApiClient } from '@vtsuru/api'
import { getGuardColor, getGuardLabel } from '@vtsuru/danmaku/engines'
import { Badge, cn, Empty, OverlaySurface } from '@vtsuru/ui/lite'
import { CheckCircle2, Disc3, Play, Sparkles } from 'lucide-react'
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

interface LiveRequestItem {
  id: string
  title: string
  artist?: string
  requester: string
  guardLevel: number
  isPriority: boolean
  completed: boolean
  price?: number
  note?: string
}

interface ParsedLiveRequestPayload {
  title?: string
  hideWhenEmpty: boolean
  showAuthor: boolean
  showPrice: boolean
  showUserName: boolean
  singing: LiveRequestItem | null
  items: LiveRequestItem[]
  footerTags: Array<{ label: string; value: string }>
}

function mapEntry(entry: unknown, idx: number): LiveRequestItem {
  const item = asRecord(entry)
  const songObj = asRecord(item?.song)
  const userObj = asRecord(item?.user)
  const authors = readArray(songObj, ['author', 'authors'])
    .map((a) => (typeof a === 'string' ? a : ''))
    .filter(Boolean)
  const isManual = readStr(item, ['from']) === 'Manual' || readNum(item, ['from'], -1) === 3

  return {
    id: readStr(item, ['id', 'requestId'], `lr-${idx}`),
    title: readStr(item, ['songName', 'name', 'title', 'content'], `点播条目 #${idx + 1}`),
    artist: authors.join('/') || readStr(item, ['artist', 'author', 'singer']) || undefined,
    requester: isManual
      ? '主播添加'
      : readStr(
          userObj,
          ['name', 'uname'],
          readStr(item, ['uname', 'userName', 'requester', 'sender'], '观众'),
        ),
    guardLevel: readNum(
      userObj,
      ['guard_level', 'guardLevel'],
      readNum(item, ['guardLevel', 'guard'], 0),
    ),
    isPriority: readBool(item, ['isPriority', 'priority', 'isSC'], false),
    completed: readBool(item, ['completed', 'isDone', 'done'], false),
    price: readNum(item, ['price'], 0) || undefined,
    note:
      readStr(songObj, ['description'], readStr(item, ['note', 'remark', 'message'])) || undefined,
  }
}

function parseLiveRequestItems(raw: unknown): ParsedLiveRequestPayload {
  const unwrapped = unwrapApiPayload(raw)
  const rec = asRecord(unwrapped)
  const list = Array.isArray(unwrapped)
    ? unwrapped
    : readArray(rec, ['active', 'items', 'list', 'requests', 'today', 'waiting'])
  const settings = asRecord(rec?.settings) ?? asRecord(rec?.setting)
  const title = readStr(settings, ['obsTitle', 'title', 'headerTitle']) || undefined
  const hideWhenEmpty = readBool(settings, ['hideWhenEmpty'], false)
  const showAuthor = readBool(settings, ['showAuthor'], true)
  const showPrice = readBool(settings, ['showPrice'], true)
  const showUserName = readBool(settings, ['showUserName'], true)
  const showRequireInfo = readBool(settings, ['showRequireInfo'], false)

  let singing: LiveRequestItem | null = null
  const singingRaw = asRecord(rec?.singing)
  if (singingRaw) {
    singing = mapEntry(singingRaw, -1)
  }

  const items: LiveRequestItem[] = []
  list.forEach((entry, idx) => {
    const r = asRecord(entry)
    const status = readStr(r, ['status', 'state']).toLowerCase()
    const isSinging = status === 'singing' || status === '1' || readBool(r, ['isSinging'], false)
    const mapped = mapEntry(entry, idx)
    if (isSinging && !singing) {
      singing = mapped
    } else {
      items.push(mapped)
    }
  })

  const footerTags: Array<{ label: string; value: string }> = []
  if (showRequireInfo && settings) {
    const prefix = readStr(settings, ['orderPrefix'], '无')
    const allowAll = readBool(settings, ['allowAllDanmaku'], false)
    const allowSc = readBool(settings, ['allowSC'], false)
    const scMin = readNum(settings, ['scMinPrice'], 0)
    const needMedal = readBool(settings, ['needWearFanMedal'], false)
    const medalMin = readNum(settings, ['fanMedalMinLevel'], 0)
    footerTags.push(
      { label: '前缀', value: prefix || '无' },
      { label: '允许', value: allowAll ? '所有弹幕' : '限定观众' },
      { label: 'SC点歌', value: allowSc ? `> ¥${scMin}` : '不允许' },
      {
        label: '粉丝牌',
        value: needMedal ? (medalMin > 0 ? `> ${medalMin}` : '佩戴') : '无需',
      },
    )
  }

  return {
    title,
    hideWhenEmpty,
    showAuthor,
    showPrice,
    showUserName,
    singing,
    items,
    footerTags,
  }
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

  const [data, setData] = useState<ParsedLiveRequestPayload>({
    hideWhenEmpty: false,
    showAuthor: true,
    showPrice: true,
    showUserName: true,
    singing: null,
    items: [],
    footerTags: [],
  })

  const endpoint =
    mode === 'today' ? '/api/live-request/get-today' : '/api/live-request/get-active-and-settings'

  const fetchList = async (signal?: AbortSignal) => {
    if (!id) return
    const res = await getDefaultApiClient().request<unknown>(endpoint, {
      params: { id },
      signal,
    })
    setData(parseLiveRequestItems(res))
  }

  useObsRealtimeSync({
    topic: id ? `obs:display:live-request:${id}` : null,
    enabled: Boolean(id),
    pollIntervalMs: 8000,
    onSync: (signal) => fetchList(signal),
    onEvent: (payload) => {
      const parsed = parseLiveRequestItems(payload)
      if (parsed.items.length > 0 || parsed.singing || Array.isArray(payload)) {
        setData(parsed)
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

  if (
    !embedded &&
    mode === 'active' &&
    data.hideWhenEmpty &&
    !data.singing &&
    data.items.length === 0
  ) {
    return null
  }

  const tone = getOverlayToneClasses(styleName)
  const titleText = data.title || (mode === 'today' ? '今日已完成点播' : '互动点播队列')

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
            {data.items.length} 首
          </Badge>
        </div>

        {mode === 'active' && data.singing && (
          <div className="mx-3 mt-2.5 flex items-center gap-2.5 rounded-lg border border-sky-400/30 bg-sky-500/12 px-3 py-2">
            <Play className={cn('size-3.5 shrink-0 fill-current', tone.accent)} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold">{data.singing.title}</div>
              <div className={cn('truncate text-xs', tone.muted)}>{data.singing.requester}</div>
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
              {data.items.map((item, idx) => {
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
                        {data.showAuthor && item.artist && <span>{item.artist}</span>}
                        {data.showUserName && <span>点播：{item.requester}</span>}
                        {data.showPrice && item.price && item.price > 0 && (
                          <span className="text-amber-300">¥{item.price}</span>
                        )}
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
    </div>
  )
}
