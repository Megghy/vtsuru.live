import {
  Button,
  CopyButton,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SurfaceCard,
  cn,
} from '@vtsuru/ui'
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Heart,
  SlidersHorizontal,
  Volume2,
  X,
} from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'

import { songOptionFilters, type SongFilters } from './songFilterState'
import { chooseSongSort, songSortOptions, type SongSort } from './songSort'

const alphabet = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
  'M',
  'N',
  'O',
  'P',
  'Q',
  'R',
  'S',
  'T',
  'U',
  'V',
  'W',
  'X',
  'Y',
  'Z',
  '#',
]

type ChangeFilter = <K extends keyof SongFilters>(name: K, value: SongFilters[K]) => void

interface FilterOptions {
  artists: string[]
  languages: string[]
  proficiencies: string[]
  tags: string[]
  initials: Set<string>
}

interface SongListFiltersProps {
  value: SongFilters
  options: FilterOptions
  onChange: ChangeFilter
  onReset: () => void
  hasActiveFilter: boolean
  favoritesDisabled: boolean
  sidebar: boolean
  randomDraw: ReactNode
  shareUrl: string
  canUseWebRequests: boolean
}

interface FilterChipsProps {
  label: string
  value: string
  choices: string[]
  onPick: (value: string) => void
  enabled?: Set<string>
}

function FilterChips({ label, value, choices, onPick, enabled }: FilterChipsProps) {
  if (choices.length === 0) return null
  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      role="group"
      aria-label={label}
    >
      {label !== '首字母' && <span className="text-muted-foreground">{label}</span>}
      <Button
        variant={value === 'all' ? 'default' : 'outline'}
        size="xs"
        aria-pressed={value === 'all'}
        onClick={() => onPick('all')}
      >
        全部
      </Button>
      {choices.map((choice) => (
        <Button
          key={choice}
          variant={value === choice ? 'default' : enabled ? 'ghost' : 'outline'}
          size="xs"
          className={enabled ? 'min-w-6 px-1.5 tabular-nums' : 'max-w-full'}
          aria-pressed={value === choice}
          disabled={enabled ? !enabled.has(choice) : false}
          onClick={() => onPick(choice)}
        >
          <span className="truncate">{choice === '__unset' ? '未设定' : choice}</span>
        </Button>
      ))}
    </div>
  )
}

function FilterActions({
  value,
  onChange,
  onReset,
  hasActiveFilter,
  favoritesDisabled,
  randomDraw,
  shareUrl,
  canUseWebRequests,
}: Omit<SongListFiltersProps, 'options' | 'sidebar'>) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={value.specialFilter}
        onValueChange={(condition) => {
          if (condition) onChange('specialFilter', condition)
        }}
      >
        <SelectTrigger aria-label="点歌条件">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {songOptionFilters.map(([key, label]) => (
            <SelectItem
              key={key}
              value={key}
            >
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        variant={value.hideDisabled ? 'secondary' : 'outline'}
        aria-pressed={value.hideDisabled}
        onClick={() => onChange('hideDisabled', !value.hideDisabled)}
      >
        隐藏停唱
      </Button>
      <Button
        variant={value.onlyRequestable ? 'secondary' : 'outline'}
        aria-pressed={value.onlyRequestable}
        disabled={!canUseWebRequests && !value.onlyRequestable}
        onClick={() => onChange('onlyRequestable', !value.onlyRequestable)}
      >
        <CheckCircle2 />
        我当前可点
      </Button>
      <Button
        variant={value.onlyFavorites ? 'secondary' : 'outline'}
        aria-pressed={value.onlyFavorites}
        disabled={favoritesDisabled}
        onClick={() => onChange('onlyFavorites', !value.onlyFavorites)}
      >
        <Heart className={cn(value.onlyFavorites && 'fill-current')} />
        我的收藏
      </Button>
      <Button
        variant={value.onlyPlayable ? 'secondary' : 'outline'}
        aria-pressed={value.onlyPlayable}
        onClick={() => onChange('onlyPlayable', !value.onlyPlayable)}
      >
        <Volume2 />
        可试听
      </Button>
      {randomDraw}
      <CopyButton
        text={shareUrl}
        label="分享歌单"
        toastMessage="已复制当前歌单链接"
      />
      {hasActiveFilter && (
        <Button
          variant="ghost"
          onClick={onReset}
        >
          <X />
          重置
        </Button>
      )}
    </div>
  )
}

function SongSortControls({
  value,
  onChange,
}: {
  value: SongSort
  onChange: (sort: SongSort) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Select
        value={value.key}
        onValueChange={(key) => {
          if (key) onChange(chooseSongSort(key))
        }}
      >
        <SelectTrigger aria-label="歌曲排序">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {songSortOptions.map(([key, label]) => (
            <SelectItem
              key={key}
              value={key}
            >
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {value.key !== 'default' && (
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={value.direction === 'asc' ? '改为降序' : '改为升序'}
          onClick={() =>
            onChange({ ...value, direction: value.direction === 'asc' ? 'desc' : 'asc' })
          }
        >
          {value.direction === 'asc' ? <ArrowUp /> : <ArrowDown />}
        </Button>
      )}
    </div>
  )
}

export function SongListFilters({
  value,
  options,
  onChange,
  sidebar,
  ...actions
}: SongListFiltersProps) {
  const [expanded, setExpanded] = useState(false)
  const controlsId = useId()
  return (
    <SurfaceCard
      className="space-y-3"
      role="region"
      aria-label="歌单筛选"
    >
      <div className={cn('flex flex-wrap items-center gap-2', sidebar && 'flex-nowrap')}>
        <Input
          value={value.keyword}
          onChange={(event) => onChange('keyword', event.target.value)}
          placeholder="搜索歌名、译名、别名、歌手或标签..."
          aria-label="搜索歌单"
          className={cn('min-w-0 flex-1', !sidebar && 'basis-52')}
        />
        {sidebar ? (
          <Button
            variant="outline"
            size="icon-sm"
            className="@min-[800px]/song-layout:hidden"
            aria-label={expanded ? '收起筛选' : '展开筛选'}
            aria-expanded={expanded}
            aria-controls={controlsId}
            onClick={() => setExpanded(!expanded)}
          >
            <SlidersHorizontal />
          </Button>
        ) : (
          <FilterActions
            value={value}
            onChange={onChange}
            {...actions}
          />
        )}
      </div>
      <div
        id={controlsId}
        className={cn('space-y-3', sidebar && !expanded && 'hidden @min-[800px]/song-layout:block')}
      >
        <SongSortControls
          value={value.sort}
          onChange={(sort) => onChange('sort', sort)}
        />
        {sidebar && (
          <FilterActions
            value={value}
            onChange={onChange}
            {...actions}
          />
        )}
        {options.artists.length > 0 && (
          <Select
            value={value.selectedArtist ?? ''}
            onValueChange={(artist) => onChange('selectedArtist', artist || null)}
          >
            <SelectTrigger
              aria-label="筛选歌手"
              className="max-w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">全部歌手</SelectItem>
              {options.artists.map((artist) => (
                <SelectItem
                  key={artist}
                  value={artist}
                >
                  {artist}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <FilterChips
          label="语言"
          value={value.selectedLang}
          choices={options.languages}
          onPick={(lang) => onChange('selectedLang', lang)}
        />
        <FilterChips
          label="熟练度"
          value={value.selectedProficiency}
          choices={options.proficiencies}
          onPick={(level) => onChange('selectedProficiency', level)}
        />
        <FilterChips
          label="风格"
          value={value.selectedTag}
          choices={options.tags}
          onPick={(tag) => onChange('selectedTag', tag)}
        />
        <FilterChips
          label="首字母"
          value={value.selectedInitial}
          choices={alphabet}
          enabled={options.initials}
          onPick={(initial) => onChange('selectedInitial', initial)}
        />
      </div>
    </SurfaceCard>
  )
}
