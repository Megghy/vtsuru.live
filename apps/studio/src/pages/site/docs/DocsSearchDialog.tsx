import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Input,
  ScrollArea,
} from '@vtsuru/ui'
import { BookOpen, CornerDownLeft, FileText, Search } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

import { searchDocs } from './registry'

interface DocsSearchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DocsSearchDialog({ open, onOpenChange }: DocsSearchDialogProps) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const searchQuery = useQuery({
    queryKey: ['site', 'docs-search', query],
    queryFn: () => searchDocs(query),
    enabled: open,
    staleTime: 60_000,
  })

  const results = searchQuery.data ?? []
  const clampedIndex = results.length > 0 ? Math.min(activeIndex, results.length - 1) : 0

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      inputRef.current?.focus()
    }, 30)
    return () => window.clearTimeout(timer)
  }, [open])

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setQuery('')
      setActiveIndex(0)
    }
    onOpenChange(nextOpen)
  }

  const selectResult = (slug: string) => {
    handleDialogOpenChange(false)
    void navigate({ to: '/docs/$', params: { _splat: slug } })
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const len = results.length
    if (!len) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((prev) => (prev + 1) % len)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) => (prev - 1 + len) % len)
    } else if (event.key === 'Enter') {
      const item = results[clampedIndex]
      if (item) {
        event.preventDefault()
        selectResult(item.entry.slug)
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleDialogOpenChange}
    >
      <DialogContent
        className="max-w-xl p-0 gap-0 overflow-hidden sm:max-w-xl"
        onKeyDown={handleKeyDown}
      >
        <DialogTitle className="sr-only">搜索使用文档</DialogTitle>
        <DialogDescription className="sr-only">
          输入功能名称、OBS 挂件或配置关键词检索文档
        </DialogDescription>

        <div className="flex items-center gap-2 border-b border-border pl-3.5 pr-10 py-2.5">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <Input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIndex(0)
            }}
            placeholder="搜索功能说明、OBS 挂件、设置项或关键词..."
            className="border-0 bg-transparent shadow-none focus-visible:ring-0 px-0"
          />
        </div>

        <ScrollArea className="max-h-[380px]">
          {results.length === 0 && !searchQuery.isPending ? (
            <div className="flex-col-center gap-2 py-12 text-center text-muted-foreground">
              <BookOpen className="size-6 opacity-40" />
              <div className="text-xs">未找到与「{query}」相关的文档</div>
            </div>
          ) : (
            <div className="p-2 space-y-1">
              {results.map((item, idx) => {
                const isActive = idx === clampedIndex
                return (
                  <Button
                    key={item.entry.slug}
                    variant="ghost"
                    className={`w-full h-auto items-start justify-between gap-3 px-3 py-2 text-left whitespace-normal ${
                      isActive ? 'bg-accent text-accent-foreground' : 'hover:bg-muted/60'
                    }`}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectResult(item.entry.slug)}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <FileText className="size-4 shrink-0 mt-0.5 text-brand" />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-foreground">
                            {item.entry.title}
                          </span>
                          <Badge
                            variant="secondary"
                            size="xs"
                          >
                            {item.categoryTitle}
                          </Badge>
                        </div>
                        {item.snippet ? (
                          <p className="line-clamp-2 text-[11px] leading-relaxed text-muted-foreground font-normal">
                            {item.snippet}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    {isActive ? (
                      <CornerDownLeft className="size-3.5 shrink-0 mt-1 text-muted-foreground" />
                    ) : null}
                  </Button>
                )
              })}
            </div>
          )}
        </ScrollArea>

        <div className="flex-between border-t border-border bg-muted/30 px-3.5 py-2 text-[11px] text-muted-foreground">
          <span>支持全文正文检索</span>
          <span className="hidden sm:inline">↑↓ 选择 · Enter 打开</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
