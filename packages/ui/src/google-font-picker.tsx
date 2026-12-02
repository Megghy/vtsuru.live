import {
  acquireGoogleFont,
  type GoogleFontCatalogItem,
  loadGoogleFontsCatalog,
} from '@vtsuru/shared'
import { Check, ChevronDown, Search, Type, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { cn } from './lib/utils'
import { Button } from './primitives/button'
import { Input } from './primitives/input'
import { Popover, PopoverContent, PopoverTrigger } from './primitives/popover'
import { ScrollArea } from './primitives/scroll-area'

const RECOMMENDED_FONTS = [
  'Noto Sans SC',
  'Noto Serif SC',
  'LXGW WenKai',
  'ZCOOL XiaoWei',
  'JetBrains Mono',
  'Space Grotesk',
  'Plus Jakarta Sans',
  'Syne',
  'Silkscreen',
  'Inter',
]

export interface GoogleFontPickerProps {
  value: string
  onChange: (family: string) => void
  placeholder?: string
  disabled?: boolean
  className?: string
}

/**
 * 全站统一字体选择器：按需拉取 Fontsource Google Fonts 目录，并实时挂载当前所选字体预览。
 */
export function GoogleFontPicker({
  value,
  onChange,
  placeholder = '跟随默认字体',
  disabled = false,
  className,
}: GoogleFontPickerProps) {
  const [open, setOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [catalog, setCatalog] = useState<GoogleFontCatalogItem[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!value.trim()) return
    return acquireGoogleFont(value)
  }, [value])

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen && catalog.length === 0 && !loading) {
      setLoading(true)
      void loadGoogleFontsCatalog()
        .then((items) => setCatalog(items))
        .catch(() => {})
        .finally(() => setLoading(false))
    }
  }

  const trimmed = keyword.trim().toLowerCase()
  const candidates = trimmed
    ? catalog.filter((item) => item.family.toLowerCase().includes(trimmed)).slice(0, 60)
    : RECOMMENDED_FONTS.map((family) => ({
        id: family.toLowerCase().replaceAll(' ', '-'),
        family,
        subsets: [],
        weights: [],
        category: 'recommended',
      }))

  return (
    <Popover
      open={open}
      onOpenChange={handleOpenChange}
    >
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            className={cn('w-full justify-between font-normal', className)}
          />
        }
      >
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          <Type className="size-3.5 shrink-0 text-muted-foreground" />
          <span
            className={cn('truncate', !value && 'text-muted-foreground')}
            style={value ? { fontFamily: value } : undefined}
          >
            {value || placeholder}
          </span>
        </span>
        <ChevronDown className="size-3.5 shrink-0 opacity-60" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-72 p-2"
      >
        <div className="flex items-center gap-1.5 pb-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索 Google Fonts..."
              className="pl-7"
            />
          </div>
          {value ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                onChange('')
                setOpen(false)
              }}
              aria-label="清除字体"
            >
              <X className="size-3.5" />
            </Button>
          ) : null}
        </div>

        <ScrollArea className="h-56">
          <div className="flex flex-col gap-0.5 pr-2">
            {trimmed && loading && catalog.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                正在加载字体目录...
              </div>
            ) : candidates.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">未找到匹配字体</div>
            ) : (
              candidates.map((item) => {
                const selected = item.family.toLowerCase() === value.trim().toLowerCase()
                return (
                  <Button
                    key={item.id}
                    type="button"
                    variant={selected ? 'secondary' : 'ghost'}
                    className="w-full justify-between font-normal"
                    onClick={() => {
                      onChange(item.family)
                      setOpen(false)
                    }}
                  >
                    <span className="truncate">{item.family}</span>
                    {selected ? <Check className="size-3.5 shrink-0 text-primary" /> : null}
                  </Button>
                )
              })
            )}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}
