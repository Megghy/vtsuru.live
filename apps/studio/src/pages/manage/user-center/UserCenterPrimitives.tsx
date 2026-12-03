import type { ShippingAddressInfo } from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@vtsuru/ui'
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { buildBiliPlayerUrl, buildBiliVideoUrl } from './userCenterApi'

export function AddressDisplay({
  address,
  compact = false,
  actions,
}: {
  address?: ShippingAddressInfo | null
  compact?: boolean
  actions?: ReactNode
}) {
  if (!address) {
    return <span className="text-xs italic text-muted-foreground">未提供收货地址</span>
  }

  return (
    <div className="flex-between gap-3 text-xs">
      <div className="flex flex-col gap-1 min-w-0 flex-1">
        {!compact ? (
          <div className="font-medium text-foreground break-words">
            {[address.province, address.city, address.district, address.street]
              .filter(Boolean)
              .join(' ')}
          </div>
        ) : null}

        <div className="flex items-center gap-1.5 text-muted-foreground min-w-0">
          <Badge
            variant="secondary"
            size="xs"
          >
            详细地址
          </Badge>
          <span className={compact ? 'truncate max-w-44' : 'min-w-0 break-words'}>
            {address.address}
          </span>
        </div>

        {!compact ? (
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Badge
              variant="secondary"
              size="xs"
            >
              收件人
            </Badge>
            <span className="min-w-0 break-words">
              {address.name} · {address.phone}
            </span>
          </div>
        ) : null}
      </div>

      {actions ? <div className="flex items-center justify-end shrink-0">{actions}</div> : null}
    </div>
  )
}

export function PaginationBar({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number
  pageSize: number
  total: number
  onPageChange: (nextPage: number) => void
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  if (totalPages <= 1) return null

  const windowStart = Math.max(1, Math.min(page - 2, totalPages - 4))
  const windowEnd = Math.min(totalPages, windowStart + 4)
  const pages: number[] = []
  for (let p = windowStart; p <= windowEnd; p += 1) {
    pages.push(p)
  }

  return (
    <div className="flex-between flex-wrap gap-2 pt-2">
      <span className="text-xs text-muted-foreground tabular-nums">
        第 {page} / {totalPages} 页 · 共 {total} 条
      </span>
      <Pagination className="mx-0 w-auto">
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              href="#prev"
              text="上一页"
              aria-disabled={page <= 1}
              className={page <= 1 ? 'pointer-events-none opacity-40' : undefined}
              onClick={(e) => {
                e.preventDefault()
                if (page > 1) onPageChange(page - 1)
              }}
            />
          </PaginationItem>
          {pages.map((p) => (
            <PaginationItem key={p}>
              <PaginationLink
                href={`#page-${p}`}
                isActive={p === page}
                onClick={(e) => {
                  e.preventDefault()
                  if (p !== page) onPageChange(p)
                }}
              >
                {p}
              </PaginationLink>
            </PaginationItem>
          ))}
          <PaginationItem>
            <PaginationNext
              href="#next"
              text="下一页"
              aria-disabled={page >= totalPages}
              className={page >= totalPages ? 'pointer-events-none opacity-40' : undefined}
              onClick={(e) => {
                e.preventDefault()
                if (page < totalPages) onPageChange(page + 1)
              }}
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  )
}

function VideoPreviewDialogBody({
  bvid,
  title,
  author,
  initialPage,
}: {
  bvid: string
  title?: string
  author?: string
  initialPage: number
}) {
  const [currentPage, setCurrentPage] = useState(() => Math.max(1, Math.floor(initialPage || 1)))
  const playerUrl = buildBiliPlayerUrl(bvid, currentPage)

  return (
    <>
      <DialogHeader>
        <DialogTitle className="truncate pr-6">{title || '视频预览'}</DialogTitle>
        <DialogDescription className="flex items-center gap-2 flex-wrap text-xs">
          <span className="font-mono">{bvid}</span>
          {currentPage > 1 ? (
            <Badge
              variant="secondary"
              size="xs"
              className="tabular-nums"
            >
              P{currentPage}
            </Badge>
          ) : null}
          {author ? <span className="text-muted-foreground truncate">UP：{author}</span> : null}
        </DialogDescription>
      </DialogHeader>

      <div className="w-full aspect-video bg-black rounded-lg overflow-hidden my-1">
        {playerUrl ? (
          <iframe
            key={playerUrl}
            src={playerUrl}
            title={title || bvid}
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-popups allow-presentation"
            className="w-full h-full border-0"
          />
        ) : (
          <div className="w-full h-full flex-center text-xs text-muted-foreground">
            无法加载播放器预览，请尝试在哔哩哔哩打开
          </div>
        )}
      </div>

      <DialogFooter className="flex-between flex-wrap gap-2">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span>分 P 切换</span>
          <Button
            size="icon-xs"
            variant="outline"
            disabled={currentPage <= 1}
            aria-label="上一 P"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="size-3.5" />
          </Button>
          <span className="font-mono tabular-nums min-w-8 text-center text-foreground">
            P{currentPage}
          </span>
          <Button
            size="icon-xs"
            variant="outline"
            aria-label="下一 P"
            onClick={() => setCurrentPage((p) => Math.min(999, p + 1))}
          >
            <ChevronRight className="size-3.5" />
          </Button>
        </div>

        <Button
          variant="outline"
          onClick={() =>
            window.open(buildBiliVideoUrl(bvid, currentPage), '_blank', 'noopener,noreferrer')
          }
        >
          <ExternalLink className="size-3.5" />
          在哔哩哔哩打开
        </Button>
      </DialogFooter>
    </>
  )
}

export function BiliVideoPreviewDialog({
  open,
  onOpenChange,
  bvid,
  title,
  author,
  page = 1,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  bvid: string
  title?: string
  author?: string
  page?: number
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-3xl">
        {open ? (
          <VideoPreviewDialogBody
            key={`${bvid}:${page}`}
            bvid={bvid}
            title={title}
            author={author}
            initialPage={page}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
