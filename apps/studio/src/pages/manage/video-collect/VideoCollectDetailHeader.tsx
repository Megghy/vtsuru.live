import { DuplicateVideoPolicy, type ResponseVideoCollectModel } from '@vtsuru/api/generated'
import {
  getVideoCollectLifecycleLabel,
  getVideoCollectLifecycleState,
  getVideoCollectLifecycleTone,
} from '@vtsuru/shared'
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Progress,
  SimpleTooltip,
  StatusBadge,
  SurfaceCard,
} from '@vtsuru/ui'
import {
  ArrowLeft,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Link2,
  MoreVertical,
  Power,
  Share2,
  Trash2,
} from 'lucide-react'

import { formatDateTime, formatVideoDuration } from './utils'

interface VideoCollectDetailHeaderProps {
  table: ResponseVideoCollectModel
  acceptedCount: number
  acceptedDuration: number
  isBiliImporting: boolean
  onBack: () => void
  onOpenImport: () => void
  onOpenShare: () => void
  onOpenStage: () => void
  onOpenEdit: () => void
  onToggleFinish: () => void
  onCopyBvids: () => void
  onCopyLinks: () => void
  onExportCsv: () => void
  onDelete: () => void
}

export function VideoCollectDetailHeader({
  table,
  acceptedCount,
  acceptedDuration,
  isBiliImporting,
  onBack,
  onOpenImport,
  onOpenShare,
  onOpenStage,
  onOpenEdit,
  onToggleFinish,
  onCopyBvids,
  onCopyLinks,
  onExportCsv,
  onDelete,
}: VideoCollectDetailHeaderProps) {
  const lifecycle = getVideoCollectLifecycleState(table)
  const isActive = lifecycle !== 'finished'
  const lifecycleLabel = getVideoCollectLifecycleLabel(lifecycle)
  const lifecycleTone = getVideoCollectLifecycleTone(lifecycle)
  const quotaPct = Math.min(
    100,
    Math.round((table.videoCount / Math.max(1, table.maxVideoCount)) * 100),
  )

  return (
    <div className="space-y-3">
      <header className="flex-between flex-wrap gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <SimpleTooltip content="返回征集列表">
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              aria-label="返回列表"
              className="shrink-0"
              onClick={onBack}
            >
              <ArrowLeft className="size-4" />
            </Button>
          </SimpleTooltip>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-foreground truncate">{table.name}</h1>
              <StatusBadge tone={lifecycleTone}>{lifecycleLabel}</StatusBadge>
            </div>
            {table.description ? (
              <p className="text-xs text-muted-foreground truncate max-w-lg mt-0.5">
                {table.description}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-1.5">
          <Button
            type="button"
            variant="outline"
            disabled={isBiliImporting}
            onClick={onOpenImport}
          >
            <Download className="size-3.5" />
            导入收藏夹/合集
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={onOpenShare}
          >
            <Share2 className="size-3.5" />
            分享
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={onOpenStage}
          >
            <ExternalLink className="size-3.5" />
            鉴赏工作台
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={onOpenEdit}
          >
            <Edit3 className="size-3.5" />
            规则
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label="更多操作"
                >
                  <MoreVertical className="size-3.5" />
                </Button>
              }
            />
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onToggleFinish}>
                <Power className="size-3.5" />
                {isActive ? '结束征集' : '重新开启征集'}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={acceptedCount === 0}
                onClick={onCopyBvids}
              >
                <Copy className="size-3.5" />
                复制通过 BV 号 ({acceptedCount})
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={acceptedCount === 0}
                onClick={onCopyLinks}
              >
                <Link2 className="size-3.5" />
                复制通过视频链接
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={acceptedCount === 0}
                onClick={onExportCsv}
              >
                <Download className="size-3.5" />
                导出结果 (CSV)
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={onDelete}
              >
                <Trash2 className="size-3.5" />
                删除征集
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <SurfaceCard
        padding="sm"
        className="flex-between flex-wrap gap-3"
      >
        <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
          <span className="font-mono tabular-nums">
            {formatDateTime(table.startAt, false)} ~ {formatDateTime(table.endAt, false)}
          </span>

          <Badge
            variant="outline"
            size="xs"
          >
            {table.allowUnregisteredUser ? '游客可投' : '仅限绑定'}
          </Badge>
          <Badge
            variant="outline"
            size="xs"
          >
            {table.duplicatePolicy === DuplicateVideoPolicy.Reject ? '拒绝重复' : '重复合并'}
          </Badge>
          {table.maxVideoPerUser ? (
            <Badge
              variant="outline"
              size="xs"
            >
              每人限 {table.maxVideoPerUser} 个
            </Badge>
          ) : null}
          {table.minVideoDuration || table.maxVideoDuration ? (
            <Badge
              variant="outline"
              size="xs"
            >
              时长 {table.minVideoDuration ? formatVideoDuration(table.minVideoDuration) : '00:00'}{' '}
              ~ {table.maxVideoDuration ? formatVideoDuration(table.maxVideoDuration) : '不限'}
            </Badge>
          ) : null}
          {acceptedDuration > 0 ? (
            <Badge
              variant="secondary"
              size="xs"
              className="font-mono tabular-nums"
            >
              已通过总时长 {formatVideoDuration(acceptedDuration)}
            </Badge>
          ) : null}

          {table.allowedPartitions?.length ? (
            <Popover>
              <PopoverTrigger
                render={
                  <Badge
                    variant="outline"
                    size="xs"
                    className="cursor-pointer hover:text-foreground"
                  >
                    限定 {table.allowedPartitions.length} 个分区
                  </Badge>
                }
              />
              <PopoverContent className="w-64 p-2.5 space-y-1.5">
                <div className="text-xs font-semibold text-foreground">限定投稿分区</div>
                <div className="flex flex-wrap gap-1">
                  {table.allowedPartitions.map((p) => (
                    <Badge
                      key={p}
                      variant="secondary"
                      size="xs"
                    >
                      {p}
                    </Badge>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          ) : null}
        </div>

        <div className="w-36 space-y-1">
          <div className="flex-between text-[11px] text-muted-foreground">
            <span>名额</span>
            <strong className="font-mono tabular-nums text-foreground">
              {table.videoCount} / {table.maxVideoCount}
            </strong>
          </div>
          <Progress
            value={quotaPct}
            className="h-1.5"
          />
        </div>
      </SurfaceCard>
    </div>
  )
}
