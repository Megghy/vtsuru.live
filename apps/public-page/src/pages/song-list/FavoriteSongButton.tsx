import { Button, SimpleTooltip, cn } from '@vtsuru/ui'
import { Heart } from 'lucide-react'

interface FavoriteSongButtonProps {
  name: string
  selected: boolean
  disabled: boolean
  unavailable: boolean
  onClick: () => void
}

export function FavoriteSongButton({
  name,
  selected,
  disabled,
  unavailable,
  onClick,
}: FavoriteSongButtonProps) {
  const label = unavailable ? '无法读取浏览器收藏' : selected ? '取消收藏' : '收藏'
  return (
    <SimpleTooltip content={label}>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`${label}：${name}`}
        aria-pressed={selected}
        disabled={disabled || unavailable}
        onClick={onClick}
      >
        <Heart className={cn('size-3.5', selected && 'fill-current text-primary')} />
      </Button>
    </SimpleTooltip>
  )
}
