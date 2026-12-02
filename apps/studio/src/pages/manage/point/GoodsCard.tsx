import { GoodsSalePhase } from '@vtsuru/api/generated'
import { Badge, Card, CardContent, CardFooter, StatusBadge, ZoomableImage, cn } from '@vtsuru/ui'
import {
  Clock,
  Crown,
  Folder,
  KeyRound,
  Layers,
  Lock,
  Package,
  Pin,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react'
import type { ReactNode } from 'react'

import {
  formatGoodsPriceText,
  formatShortTime,
  getGoodsStockText,
  getGoodsTypeText,
  GoodsStatus,
  GoodsTypes,
  GuardLevel,
  isGoodsSoldOut,
  isGoodsVirtualKeyLowStock,
  resolveFileUrl,
  type ResponsePointGoodsModel,
} from './types'

interface GoodsCardProps {
  goods: ResponsePointGoodsModel
  categoryLabel?: string
  isManage?: boolean
  className?: string
  footer?: ReactNode
}

function GoodsTypeIcon({ type, className }: { type: GoodsTypes; className?: string }) {
  switch (type) {
    case GoodsTypes.Physical:
      return <Package className={className} />
    case GoodsTypes.Service:
      return <Wrench className={className} />
    default:
      return <Sparkles className={className} />
  }
}

function getGuardLevelLabel(level: GuardLevel): string {
  switch (level) {
    case GuardLevel.Zongdu:
      return '总督专属'
    case GuardLevel.Tidu:
      return '提督专属'
    case GuardLevel.Jianzhang:
      return '舰长专属'
    default:
      return ''
  }
}

export function GoodsCard({
  goods,
  categoryLabel,
  isManage = true,
  className,
  footer,
}: GoodsCardProps) {
  const coverUrl = resolveFileUrl(goods.cover?.path)
  const hasSubItems = (goods.subItems?.length ?? 0) > 0
  const soldOut = isGoodsSoldOut(goods)
  const lowKey = isManage && isGoodsVirtualKeyLowStock(goods)
  const isOnDiscount = Boolean(
    goods.isOnDiscount && (goods.originalPrice ?? goods.price) > goods.price,
  )
  const guardLabel = getGuardLevelLabel(goods.allowGuardLevel)

  const discountFold = (() => {
    if (!isOnDiscount) return ''
    const orig = goods.originalPrice ?? 0
    if (orig <= 0) return '特惠'
    if (goods.price <= 0) return '限免'
    const fold = Number(((goods.price / orig) * 10).toFixed(1))
    return fold > 0 && fold < 10 ? `${fold}折` : '特惠'
  })()

  const originalRangeText = (() => {
    const subs = goods.subItems ?? []
    if (!subs.length) return String(goods.originalPrice ?? goods.price)
    const originals = subs.map((s) => s.originalPrice ?? s.price)
    const min = Math.min(...originals)
    const max = Math.max(...originals)
    return min === max ? `${min}` : `${min}~${max}`
  })()

  const scheduleText = (() => {
    if (goods.salePhase === GoodsSalePhase.NotStarted && goods.saleStartTime) {
      return `${formatShortTime(goods.saleStartTime)} 开售`
    }
    if (goods.salePhase === GoodsSalePhase.Ended) {
      return '售卖已结束'
    }
    if (goods.saleEndTime) {
      return `${formatShortTime(goods.saleEndTime)} 截止`
    }
    return ''
  })()

  return (
    <Card className={cn('h-full flex flex-col overflow-hidden', className)}>
      <div className="relative aspect-[16/10] w-full bg-muted/40 overflow-hidden border-b border-border/60">
        {coverUrl ? (
          <ZoomableImage
            src={coverUrl}
            alt={goods.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex-center flex-col gap-1.5 text-muted-foreground/50">
            <GoodsTypeIcon
              type={goods.type}
              className="size-8 stroke-[1.5]"
            />
            <span className="text-[11px]">{getGoodsTypeText(goods.type)}礼物</span>
          </div>
        )}

        <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1">
          {goods.isPinned && (
            <Badge
              variant="brand"
              size="xs"
            >
              <Pin className="size-2.5" />
              置顶
            </Badge>
          )}
          <Badge
            variant="secondary"
            size="xs"
          >
            <GoodsTypeIcon
              type={goods.type}
              className="size-2.5"
            />
            {getGoodsTypeText(goods.type)}
          </Badge>
          {isOnDiscount && (
            <Badge
              variant="destructive"
              size="xs"
            >
              {discountFold}
            </Badge>
          )}
        </div>

        <div className="absolute top-2 right-2">
          <StatusBadge
            tone={
              goods.status === GoodsStatus.Discontinued ? 'neutral' : soldOut ? 'danger' : 'success'
            }
          >
            {goods.status === GoodsStatus.Discontinued ? '已下架' : soldOut ? '售罄' : '在售'}
          </StatusBadge>
        </div>
      </div>

      <CardContent className="p-3.5 flex-1 flex flex-col gap-2 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground truncate m-0">{goods.name}</h3>
            {categoryLabel && (
              <div className="inline-flex items-center gap-1 text-[11px] text-primary mt-0.5">
                <Folder className="size-3 shrink-0" />
                <span className="truncate">{categoryLabel}</span>
              </div>
            )}
          </div>
          <div className="text-right shrink-0">
            <div className="text-sm font-bold font-mono text-primary leading-tight">
              {formatGoodsPriceText(goods)}
              <span className="text-[10px] font-normal text-muted-foreground ml-0.5">分</span>
            </div>
            {isOnDiscount && (
              <div className="text-[10px] font-mono text-muted-foreground line-through">
                {originalRangeText}
              </div>
            )}
          </div>
        </div>

        <p className="text-xs text-muted-foreground line-clamp-2 m-0 min-h-8">
          {goods.description || '暂无说明'}
        </p>

        <div className="flex flex-wrap items-center gap-1 mt-auto pt-1">
          <Badge
            variant="outline"
            size="xs"
            className="font-mono"
          >
            {getGoodsStockText(goods)}
          </Badge>
          {hasSubItems && (
            <Badge
              variant="secondary"
              size="xs"
            >
              <Layers className="size-2.5" />
              {goods.subItems?.length} 款
            </Badge>
          )}
          {lowKey && (
            <Badge
              variant="destructive"
              size="xs"
              className="font-mono"
            >
              <KeyRound className="size-2.5" />
              卡密余 {goods.virtualKeys?.length ?? 0}
            </Badge>
          )}
          {goods.grantOnly && (
            <Badge
              variant="warning"
              size="xs"
            >
              <Lock className="size-2.5" />
              仅定向发放
            </Badge>
          )}
          {goods.canFreeBuy && (
            <Badge
              variant="success"
              size="xs"
            >
              <ShieldCheck className="size-2.5" />
              舰长可免
            </Badge>
          )}
          {guardLabel && (
            <Badge
              variant="outline"
              size="xs"
            >
              <Crown className="size-2.5" />
              {guardLabel}
            </Badge>
          )}
          {scheduleText && (
            <Badge
              variant="outline"
              size="xs"
            >
              <Clock className="size-2.5" />
              {scheduleText}
            </Badge>
          )}
          {(goods.tags ?? []).slice(0, 3).map((tag) => (
            <Badge
              key={tag}
              variant="secondary"
              size="xs"
            >
              {tag}
            </Badge>
          ))}
        </div>
      </CardContent>

      {footer && <CardFooter className="p-3 pt-0">{footer}</CardFooter>}
    </Card>
  )
}
