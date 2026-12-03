import {
  Badge,
  Button,
  CopyButton,
  SimpleTooltip,
  SurfaceCard,
  cn,
  songListTemplates,
} from '@vtsuru/ui'
import { Disc3, ListPlus, Play } from 'lucide-react'

import { resolveFileUrl } from '../../api/public-queries'
import type { PublicSongItem } from '../../api/types'
import { FavoriteSongButton } from './FavoriteSongButton'
import { previewAudioUrl } from './songPreview'

type Template = (typeof songListTemplates)[keyof typeof songListTemplates]

export interface SongListActionProps {
  orderPrefix: string
  allowWebRequest: boolean
  favorite: boolean
  favoriteDisabled: boolean
  favoriteUnavailable: boolean
  onFavorite: () => void
  onPreview: (url: string) => void
  onRequest: () => void
}

export function canRequestSongFromWeb(song: PublicSongItem, allowWebRequest: boolean): boolean {
  return (
    allowWebRequest &&
    !song.isDisabled &&
    (song.options?.scMinPrice ?? 0) <= 0 &&
    (song.options?.fanMedalMinLevel ?? 0) <= 0
  )
}

export function conditionLabels(song: PublicSongItem) {
  const options = song.options
  return [
    options?.needJianzhang ? '舰长' : null,
    options?.needTidu ? '提督' : null,
    options?.needZongdu ? '总督' : null,
    options?.fanMedalMinLevel ? `粉丝牌 Lv${options.fanMedalMinLevel}` : null,
    options?.scMinPrice ? `SC ¥${options.scMinPrice}` : null,
  ].filter((label): label is string => label !== null)
}

function requiredGuard(song: PublicSongItem): string | null {
  if (song.options?.needZongdu) return '总督'
  if (song.options?.needTidu) return '提督'
  if (song.options?.needJianzhang) return '舰长'
  return null
}

export function SongListCard({
  song,
  template,
  ...actions
}: SongListActionProps & { song: PublicSongItem; template: Template }) {
  const guardRequired = requiredGuard(song)
  return (
    <SurfaceCard
      padding="sm"
      interactive
      className={cn('flex min-w-0 items-center justify-between gap-2', template.item)}
    >
      {template.cover &&
        (song.cover ? (
          <img
            src={resolveFileUrl(song.cover)}
            alt=""
            loading="lazy"
            className={cn('shrink-0 rounded-sm object-cover bg-muted', template.cover)}
          />
        ) : (
          <div
            className={cn(
              'flex-center shrink-0 rounded-sm bg-muted text-muted-foreground',
              template.cover,
            )}
          >
            <Disc3 className="size-4" />
          </div>
        ))}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline gap-1.5">
          <span className="truncate text-sm font-semibold text-foreground">{song.name}</span>
          {song.translateName && (
            <span className="truncate text-[11px] text-muted-foreground">
              ({song.translateName})
            </span>
          )}
          {song.keyShift && (
            <span className="font-mono text-[10px] text-muted-foreground">[{song.keyShift}]</span>
          )}
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {song.author.join(' / ') || '未知原唱'}
          {song.description ? ` · ${song.description}` : ''}
        </div>
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {(song.language ?? []).map((lang) => (
            <Badge
              key={lang}
              variant="outline"
            >
              {lang}
            </Badge>
          ))}
          {song.proficiency && <Badge variant="secondary">{song.proficiency}</Badge>}
          {song.tags.map((tag) => (
            <Badge
              key={tag}
              variant="secondary"
            >
              {tag}
            </Badge>
          ))}
          {song.options?.scMinPrice ? (
            <Badge
              variant="default"
              className="tabular-nums"
            >
              SC ¥{song.options.scMinPrice}
            </Badge>
          ) : null}
          {guardRequired && <Badge variant="default">{guardRequired}专属</Badge>}
        </div>
      </div>
      <SongListActions
        {...actions}
        song={song}
      />
    </SurfaceCard>
  )
}

export function SongListActions({
  song,
  orderPrefix,
  allowWebRequest,
  favorite,
  favoriteDisabled,
  favoriteUnavailable,
  onFavorite,
  onPreview,
  onRequest,
  compact = false,
}: SongListActionProps & { song: PublicSongItem; compact?: boolean }) {
  const command = `${orderPrefix} ${song.name}`.trim()
  const audioUrl = previewAudioUrl(song)
  const webEligible = canRequestSongFromWeb(song, allowWebRequest)
  const requestLabel = webEligible ? '在线点歌' : '复制点歌'
  return (
    <div className={cn('flex shrink-0 items-center', compact ? 'gap-0.5' : 'flex-wrap gap-1')}>
      <FavoriteSongButton
        name={song.name}
        selected={favorite}
        disabled={favoriteDisabled}
        unavailable={favoriteUnavailable}
        onClick={onFavorite}
      />
      {audioUrl && (
        <SimpleTooltip content="试听">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`试听：${song.name}`}
            onClick={() => onPreview(audioUrl)}
          >
            <Play className="size-3.5" />
          </Button>
        </SimpleTooltip>
      )}
      {(!compact || webEligible) && (
        <CopyButton
          text={command}
          iconOnly
          variant="ghost"
          tooltip={`复制点歌指令：${command}`}
          toastMessage={`已复制点歌指令：${command}`}
        />
      )}
      {compact ? (
        <SimpleTooltip content={requestLabel}>
          <Button
            variant={webEligible ? 'default' : 'outline'}
            size="icon-xs"
            disabled={Boolean(song.isDisabled)}
            onClick={onRequest}
            aria-label={`${requestLabel}：${song.name}`}
          >
            <ListPlus />
          </Button>
        </SimpleTooltip>
      ) : (
        <Button
          variant={webEligible ? 'default' : 'outline'}
          size="xs"
          disabled={Boolean(song.isDisabled)}
          onClick={onRequest}
        >
          {requestLabel}
        </Button>
      )}
    </div>
  )
}
