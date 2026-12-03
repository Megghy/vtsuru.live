import { DEFAULT_VOICE_AVATARS_STATE, hexToRgba, isSafeHttpUrl } from '@vtsuru/shared'
import { Badge, cn } from '@vtsuru/ui/lite'
import { useEffect, useState, type CSSProperties } from 'react'

import { asRecord, readBool, readNum, readStr } from '../lib/obs-params'
import {
  getWidgetThemeSurfaceClass,
  parseWidgetTheme,
  useWidgetGoogleFont,
  type ObsWidgetRenderProps,
} from './widget-types'

function AvatarImage({ url, name }: { url: string; name: string }) {
  const [failed, setFailed] = useState(false)
  if (!url || failed) return name.trim().slice(0, 1).toUpperCase() || '?'
  return (
    <img
      src={url}
      alt={name}
      onError={() => setFailed(true)}
      className="size-full object-cover"
    />
  )
}

export function VoiceAvatarsWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const defaults = DEFAULT_VOICE_AVATARS_STATE
  const theme = parseWidgetTheme(config.theme ?? defaults.theme)
  const layout = readStr(config, ['layout'], defaults.layout)
  const shape = readStr(config, ['shape'], defaults.shape)
  const avatarSize = Math.max(
    32,
    Math.min(180, readNum(config, ['avatarSize'], defaults.avatarSize)),
  )
  const gap = Math.max(4, Math.min(64, readNum(config, ['gap'], defaults.gap)))
  const hideMuted = readBool(config, ['hideMuted'], defaults.hideMuted)
  const showName = readBool(config, ['showName'], defaults.showName)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], defaults.fontFamily))

  const raw: unknown[] =
    [config.members, config.users, runtime.members, runtime.users].find(Array.isArray) ??
    defaults.members

  const [speakingMap, setSpeakingMap] = useState<
    Record<string, { speaking: boolean; level: number }>
  >({})

  useEffect(() => {
    return subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      if (t === 'RESET_ALL_SPEAKING') {
        setSpeakingMap({})
      } else if (t === 'SPEAKING_STATE') {
        const id = readStr(action, ['memberId'])
        if (id) {
          setSpeakingMap((prev) => ({
            ...prev,
            [id]: {
              speaking: readBool(action, ['speaking'], false),
              level: Math.max(0, Math.min(100, readNum(action, ['level'], 0))),
            },
          }))
        }
      }
    })
  }, [subscribeAction])

  const users = raw.map((u, i) => {
    const rec = asRecord(u)
    const id = readStr(rec, ['id'], String(i))
    return {
      id,
      name: readStr(rec, ['name', 'uname'], `语音成员 ${i + 1}`),
      avatar: readStr(rec, ['avatarUrl', 'avatar', 'uface']),
      accentColor: readStr(rec, ['accentColor'], '#34d399'),
      speaking: speakingMap[id]?.speaking ?? readBool(rec, ['speaking', 'active'], false),
      level: speakingMap[id]?.level ?? 0,
    }
  })

  const displayed = hideMuted ? users.filter((u) => u.speaking) : users

  if (!displayed.length) return null
  const columns = Math.min(
    4,
    displayed.length <= 2 ? displayed.length : Math.ceil(displayed.length / 2),
  )

  const containerClass =
    layout === 'column'
      ? 'flex flex-col items-center'
      : layout === 'grid'
        ? 'grid place-items-center'
        : 'flex flex-wrap items-center'

  return (
    <div
      className={containerClass}
      style={{
        gap,
        fontFamily: fontCss || undefined,
        gridTemplateColumns: layout === 'grid' ? `repeat(${columns}, minmax(0, auto))` : undefined,
      }}
    >
      {displayed.map((u) => {
        const boxStyle: CSSProperties = {
          width: avatarSize,
          height: avatarSize,
          borderColor: u.speaking ? u.accentColor : 'rgba(148, 163, 184, 0.3)',
          boxShadow: u.speaking ? `0 0 0 3px ${hexToRgba(u.accentColor, 0.27)}` : undefined,
        }
        return (
          <div
            key={u.id}
            data-speaking={u.speaking}
            aria-label={u.name}
            style={{
              transform: u.speaking
                ? `translateY(-6px) scale(${(1.04 + u.level * 0.0008).toFixed(3)})`
                : undefined,
            }}
            className="flex flex-col items-center gap-1.5 transition-transform duration-150 ease-out"
          >
            <div
              className={cn(
                'flex items-center justify-center overflow-hidden border-2 font-bold text-slate-50',
                getWidgetThemeSurfaceClass(theme),
                shape === 'rounded' ? 'rounded-2xl' : 'rounded-full',
              )}
              style={boxStyle}
            >
              <AvatarImage
                key={u.avatar}
                url={isSafeHttpUrl(u.avatar) ? u.avatar : ''}
                name={u.name}
              />
            </div>
            {showName && (
              <Badge
                variant="secondary"
                className="border-white/10 bg-slate-900/80 text-slate-50"
              >
                {u.name}
              </Badge>
            )}
          </div>
        )
      })}
    </div>
  )
}
