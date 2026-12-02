import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@vtsuru/ui'
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
import { type ReactNode, useState } from 'react'

import { buildBiliPlayerUrl, buildBiliVideoUrl } from './utils'

interface BiliVideoPreviewDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  bvid: string
  title?: string
  page?: number
  subtitle?: string
  footerExtra?: ReactNode
}

function PreviewDialogBody({
  bvid,
  title,
  initialPage,
  subtitle,
  footerExtra,
}: {
  bvid: string
  title: string
  initialPage: number
  subtitle: string
  footerExtra?: ReactNode
}) {
  const [currentPage, setCurrentPage] = useState(() => Math.max(1, Math.floor(initialPage || 1)))
  const playerUrl = buildBiliPlayerUrl(bvid, currentPage)

  const openInBili = () => {
    if (!bvid) return
    window.open(buildBiliVideoUrl(bvid, currentPage), '_blank', 'noopener,noreferrer')
  }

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
          {subtitle ? <span className="text-muted-foreground truncate">{subtitle}</span> : null}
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
            type="button"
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
            type="button"
            size="icon-xs"
            variant="outline"
            aria-label="下一 P"
            onClick={() => setCurrentPage((p) => Math.min(999, p + 1))}
          >
            <ChevronRight className="size-3.5" />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          {footerExtra}
          <Button
            type="button"
            variant="outline"
            onClick={openInBili}
          >
            <ExternalLink className="size-3.5" />
            在哔哩哔哩打开
          </Button>
        </div>
      </DialogFooter>
    </>
  )
}

export function BiliVideoPreviewDialog({
  open,
  onOpenChange,
  bvid,
  title = '',
  page = 1,
  subtitle = '',
  footerExtra,
}: BiliVideoPreviewDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-3xl">
        {open ? (
          <PreviewDialogBody
            key={`${bvid}:${page}`}
            bvid={bvid}
            title={title}
            initialPage={page}
            subtitle={subtitle}
            footerExtra={footerExtra}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
