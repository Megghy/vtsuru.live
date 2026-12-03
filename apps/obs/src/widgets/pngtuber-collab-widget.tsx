import { getDefaultRealtimeBus } from '@vtsuru/api'
import { cn, Progress } from '@vtsuru/ui/lite'
import { lazy, Suspense, useEffect, useState } from 'react'

import { asRecord, readArray, readBool, readNum, readStr } from '../lib/obs-params'
import {
  normalizePngtuberConfig,
  PngtuberStage,
  type NormalizedPngtuberConfig,
} from './pngtuber-widget'
import type { ObsWidgetRenderProps } from './widget-types'

interface CollabMemberItem {
  userId: number
  name: string
  avatar: string
  isSpeaking: boolean
  volume: number
  expressionId: string
  muted: boolean
  away: boolean
  config: NormalizedPngtuberConfig
}

const MOCK_MEMBERS: CollabMemberItem[] = [
  {
    userId: 101,
    name: '星川奈奈',
    avatar: '',
    isSpeaking: true,
    volume: 64,
    expressionId: 'default',
    muted: false,
    away: false,
    config: normalizePngtuberConfig({}),
  },
  {
    userId: 102,
    name: '雾岛晴空',
    avatar: '',
    isSpeaking: false,
    volume: 8,
    expressionId: 'default',
    muted: false,
    away: false,
    config: normalizePngtuberConfig({}),
  },
  {
    userId: 103,
    name: '白羽巡查',
    avatar: '',
    isSpeaking: false,
    volume: 4,
    expressionId: 'default',
    muted: false,
    away: false,
    config: normalizePngtuberConfig({}),
  },
]

function mapCollabMember(raw: unknown): CollabMemberItem {
  const rec = asRecord(raw)
  const uid = readNum(rec, ['userId'], 0)
  let cfgObj: Record<string, unknown> = {}
  const rawCfg = rec?.config
  if (typeof rawCfg === 'string' && rawCfg.trim()) {
    try {
      cfgObj = asRecord(JSON.parse(rawCfg)) ?? {}
    } catch {
      cfgObj = {}
    }
  } else {
    cfgObj = asRecord(rawCfg) ?? {}
  }

  return {
    userId: uid,
    name: readStr(rec, ['name'], `成员 ${uid}`),
    avatar: readStr(rec, ['avatar'], ''),
    isSpeaking: readBool(rec, ['isSpeaking'], false),
    volume: readNum(rec, ['volume'], 0),
    expressionId: readStr(rec, ['expressionId'], 'default'),
    muted: readBool(rec, ['muted'], false),
    away: readBool(rec, ['away'], false),
    config: normalizePngtuberConfig(cfgObj),
  }
}

function useRoomMembers(roomCode: string) {
  const [roomMembers, setRoomMembers] = useState<CollabMemberItem[] | null>(null)
  const [closedReason, setClosedReason] = useState('')

  useEffect(() => {
    if (!roomCode) return

    const bus = getDefaultRealtimeBus()
    const topic = `pngtuber:room:${roomCode}`
    const unsubs = [
      bus.subscribe(topic, 'room_snapshot', (payload) => {
        const rec = asRecord(payload)
        const list = readArray(rec, ['members'])
        setRoomMembers(list.map(mapCollabMember))
        setClosedReason('')
      }),
      bus.subscribe(topic, 'room_closed', (payload) => {
        const rec = asRecord(payload)
        setRoomMembers([])
        setClosedReason(readStr(rec, ['reason'], '房间不存在或已解散'))
      }),
      bus.subscribe(topic, 'member_joined', (payload) => {
        const m = mapCollabMember(payload)
        if (!m.userId) return
        setRoomMembers((prev) => {
          const members = prev ?? []
          const idx = members.findIndex((item) => item.userId === m.userId)
          if (idx >= 0) {
            const next = [...members]
            next[idx] = m
            return next
          }
          return [...members, m]
        })
      }),
      bus.subscribe(topic, 'member_config', (payload) => {
        const rec = asRecord(payload)
        const uid = readNum(rec, ['userId'], 0)
        if (!uid) return
        const mapped = mapCollabMember({ userId: uid, config: rec?.config })
        setRoomMembers(
          (prev) =>
            prev?.map((m) => (m.userId === uid ? { ...m, config: mapped.config } : m)) ?? null,
        )
      }),
      bus.subscribe(topic, 'member_audio', (payload) => {
        const rec = asRecord(payload)
        const uid = readNum(rec, ['userId'], 0)
        if (!uid) return
        setRoomMembers(
          (prev) =>
            prev?.map((m) =>
              m.userId === uid
                ? {
                    ...m,
                    volume: readNum(rec, ['volume'], 0),
                    isSpeaking: readBool(rec, ['isSpeaking'], false),
                  }
                : m,
            ) ?? null,
        )
      }),
      bus.subscribe(topic, 'member_control', (payload) => {
        const rec = asRecord(payload)
        const uid = readNum(rec, ['userId'], 0)
        if (!uid) return
        setRoomMembers(
          (prev) =>
            prev?.map((m) => {
              if (m.userId !== uid) return m
              const muted = rec?.muted !== undefined ? Boolean(rec.muted) : m.muted
              const away = rec?.away !== undefined ? Boolean(rec.away) : m.away
              return {
                ...m,
                expressionId:
                  rec?.expressionId !== undefined
                    ? readStr(rec, ['expressionId'], m.expressionId)
                    : m.expressionId,
                muted,
                away,
                volume: muted || away ? 0 : readNum(rec, ['volume'], m.volume),
                isSpeaking:
                  muted || away
                    ? false
                    : rec?.isSpeaking !== undefined
                      ? Boolean(rec.isSpeaking)
                      : m.isSpeaking,
              }
            }) ?? null,
        )
      }),
      bus.subscribe(topic, 'member_left', (payload) => {
        const rec = asRecord(payload)
        const uid = readNum(rec, ['userId'], 0)
        if (!uid) return
        setRoomMembers((prev) => prev?.filter((m) => m.userId !== uid) ?? null)
      }),
    ]

    return () => {
      for (const u of unsubs) u()
    }
  }, [roomCode])

  return { roomMembers, closedReason }
}

const PngtuberCollabDebug = lazy(() => import('./pngtuber-collab-debug'))

export function PngTuberCollabWidget(props: ObsWidgetRenderProps) {
  const roomCode = props.roomCode?.trim().toUpperCase() ?? ''
  return (
    <CollabRoom
      key={JSON.stringify([roomCode, props.mock])}
      {...props}
      roomCode={roomCode}
    />
  )
}

function mockMembers(count: number, speaker: number): CollabMemberItem[] {
  return Array.from({ length: count }, (_, index) => {
    const member = MOCK_MEMBERS[index] ?? {
      ...MOCK_MEMBERS[0]!,
      userId: 101 + index,
      name: `队友 ${index + 1}`,
    }
    return { ...member, isSpeaking: index === speaker, volume: index === speaker ? 64 : 0 }
  })
}

function CollabRoom({ roomCode = '', config, runtime, mock, debug }: ObsWidgetRenderProps) {
  const collabCfg = asRecord(config.collab) ?? {}
  const [debugHidden, setDebugHidden] = useState(false)
  const [mockCount, setMockCount] = useState(mock ? MOCK_MEMBERS.length : 0)
  const [speaker, setSpeaker] = useState(0)
  const [gapOverride, setGapOverride] = useState<number>()
  const [scaleOverride, setScaleOverride] = useState<number>()
  const gap = gapOverride ?? Math.max(0, Math.min(200, readNum(collabCfg, ['gap'], 32)))
  const baseScale = scaleOverride ?? Math.max(0.4, Math.min(2.0, readNum(collabCfg, ['scale'], 1)))
  const layout = readStr(collabCfg, ['layout'], 'row')
  const alignment = readStr(collabCfg, ['alignment'], 'bottom')
  const spotlight = readBool(collabCfg, ['spotlight'], true)
  const activeScale = Math.max(1.0, Math.min(1.25, readNum(collabCfg, ['activeScale'], 1.03)))
  const inactiveOpacity = Math.max(
    0.2,
    Math.min(1.0, readNum(collabCfg, ['inactiveOpacity'], 0.75)),
  )
  const showNames = readBool(collabCfg, ['showNames'], true)
  const showVolumeBar = readBool(collabCfg, ['showVolumeBar'], true)
  const padding = Math.max(0, Math.min(80, readNum(collabCfg, ['padding'], 16)))

  const { roomMembers, closedReason } = useRoomMembers(roomCode)
  const members =
    mockCount > 0
      ? mockMembers(mockCount, speaker)
      : (roomMembers ?? readArray(runtime, ['members']).map(mapCollabMember))
  const emptyMessage = roomCode
    ? closedReason || `联动房间 [${roomCode}] 就绪 · 等待成员加入…`
    : '多人联动画面就绪 · 请在 URL 附加 ?room=房间码'

  const hasActiveSpeaker = spotlight && members.some((m) => m.isSpeaking)
  const layoutClass =
    layout === 'grid'
      ? 'grid grid-cols-2 place-items-center'
      : layout === 'column'
        ? cn(
            'flex flex-col items-center',
            alignment === 'top'
              ? 'justify-start'
              : alignment === 'center'
                ? 'justify-center'
                : 'justify-end',
          )
        : cn(
            'flex flex-row justify-center',
            alignment === 'top'
              ? 'items-start'
              : alignment === 'center'
                ? 'items-center'
                : 'items-end',
          )

  return (
    <>
      <div
        className={cn('pointer-events-none fixed inset-0 overflow-hidden select-none', layoutClass)}
        data-pngtuber-collab
        style={{ gap, padding }}
      >
        {members.map((m) => {
          const scale = spotlight && m.isSpeaking ? baseScale * activeScale : baseScale
          const opacity = hasActiveSpeaker && !m.isSpeaking ? inactiveOpacity : 1
          return (
            <div
              key={m.userId}
              data-speaking={m.isSpeaking}
              className={cn(
                'flex flex-col items-center transition-[transform,opacity] duration-200 ease-out',
                m.isSpeaking && 'z-10',
                alignment === 'top' && 'origin-top',
                alignment === 'bottom' && 'origin-bottom',
              )}
              style={{
                transform: `scale(${scale.toFixed(3)})`,
                opacity,
              }}
            >
              <div className="h-[280px] w-[220px]">
                <PngtuberStage
                  cfg={m.config}
                  isSpeaking={m.isSpeaking}
                  volume={m.volume}
                  expressionId={m.expressionId}
                  muted={m.muted}
                  away={m.away}
                  fallbackName={m.name}
                />
              </div>
              {showNames && (
                <div
                  className={cn(
                    'mt-1 flex flex-col items-center gap-1 rounded-full border bg-black/65 px-2.5 py-1 shadow-lg backdrop-blur-md',
                    m.isSpeaking ? 'border-sky-400/80' : 'border-white/15',
                  )}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-white">
                    <span
                      className={cn(
                        'size-2 shrink-0 rounded-full',
                        m.isSpeaking ? 'animate-pulse bg-emerald-400' : 'bg-white/30',
                      )}
                    />
                    <span className="max-w-[120px] truncate">{m.name}</span>
                  </div>
                  {showVolumeBar && m.isSpeaking && (
                    <Progress
                      value={Math.min(100, Math.max(0, Math.round(m.volume)))}
                      className="h-1 w-16 bg-white/20"
                    />
                  )}
                </div>
              )}
            </div>
          )
        })}
        {members.length === 0 && (
          <p className="self-center rounded-lg border border-white/10 bg-slate-950/75 px-3.5 py-2 text-xs text-slate-300">
            {emptyMessage}
          </p>
        )}
      </div>
      {(debug || mock) && !debugHidden && (
        <Suspense>
          <PngtuberCollabDebug
            mock={mockCount > 0}
            count={members.length}
            gap={gap}
            scale={baseScale}
            onToggle={() => {
              setMockCount(mockCount ? 0 : MOCK_MEMBERS.length)
              setSpeaker(0)
            }}
            onCycle={() => setSpeaker((value) => (value + 1) % mockCount)}
            onAdd={() => setMockCount((value) => value + 1)}
            onGapChange={setGapOverride}
            onScaleChange={setScaleOverride}
            onClose={() => setDebugHidden(true)}
          />
        </Suspense>
      )}
    </>
  )
}
