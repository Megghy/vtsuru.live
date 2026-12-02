import { useQuery } from '@tanstack/react-query'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Empty,
  Input,
  Spin,
  SurfaceCard,
  Tabs,
  TabsList,
  TabsTrigger,
  ZoomableImage,
} from '@vtsuru/ui'
import { Gift, Package } from 'lucide-react'
import { useState } from 'react'

import { fetchPublicPointCategories, fetchPublicPointGoods } from '../api/public-queries'
import type { PublicPointGood } from '../api/types'
import { usePublicPage } from '../context/public-page-context'

function GoodsPage() {
  const { userInfo, isDemoFallback } = usePublicPage()
  const goodsQuery = useQuery({
    queryKey: ['public-page', 'point-goods', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicPointGoods(userInfo.id, isDemoFallback, signal),
  })
  const categoriesQuery = useQuery({
    queryKey: ['public-page', 'point-categories', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicPointCategories(userInfo.id, isDemoFallback, signal),
  })

  const [categoryId, setCategoryId] = useState('all')
  const [keyword, setKeyword] = useState('')
  const [selectedGood, setSelectedGood] = useState<PublicPointGood | null>(null)

  const goods = goodsQuery.data ?? []
  const categories = categoriesQuery.data ?? []
  const kw = keyword.trim().toLowerCase()

  const filteredGoods = goods.filter((item) => {
    if (categoryId !== 'all' && String(item.categoryId ?? '') !== categoryId) return false
    if (kw) {
      const hay = [item.name, item.description, ...item.tags, item.categoryName ?? '']
        .join(' ')
        .toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="min-w-0">
        <h1 className="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
          <Gift className="size-5 text-primary" />
          <span>积分商城</span>
        </h1>
        <p className="m-0 mt-0.5 text-xs text-muted-foreground">
          查看当前可兑换的直播互动与限定周边礼品。
        </p>
      </div>

      <SurfaceCard className="flex flex-wrap items-center justify-between gap-3">
        {categories.length > 0 && (
          <Tabs
            value={categoryId}
            onValueChange={setCategoryId}
          >
            <TabsList>
              <TabsTrigger value="all">全部 ({goods.length})</TabsTrigger>
              {categories.map((cat) => (
                <TabsTrigger
                  key={cat.id}
                  value={String(cat.id)}
                >
                  {cat.name}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}
        <div className="min-w-0 flex-1 basis-52 sm:max-w-xs">
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索商品名称或标签..."
            aria-label="搜索积分商品"
          />
        </div>
      </SurfaceCard>

      {goodsQuery.isLoading ? (
        <div className="flex-center py-12">
          <Spin label="加载积分商品..." />
        </div>
      ) : filteredGoods.length === 0 ? (
        <Empty
          icon={<Gift className="size-5" />}
          title="暂无可展示商品"
          description="当前分类下没有积分商品，请稍后再来查看。"
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredGoods.map((item) => (
            <SurfaceCard
              key={item.id}
              padding="none"
              interactive
              className="flex min-w-0 flex-col overflow-hidden"
            >
              <div className="aspect-video w-full overflow-hidden border-b border-border bg-muted/50">
                {item.coverUrl ? (
                  <ZoomableImage
                    src={item.coverUrl}
                    alt={item.name}
                    className="h-full w-full rounded-none"
                  />
                ) : (
                  <div className="flex-center h-full text-muted-foreground">
                    <Package className="size-8 opacity-50" />
                  </div>
                )}
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-2 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="m-0 truncate text-sm font-semibold text-foreground">
                      {item.name}
                    </h2>
                    {item.categoryName && (
                      <div className="text-[11px] text-muted-foreground">{item.categoryName}</div>
                    )}
                  </div>
                  <Badge
                    variant="default"
                    className="shrink-0 tabular-nums"
                  >
                    {item.price} 积分
                  </Badge>
                </div>

                {item.description && (
                  <p className="m-0 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                )}

                {item.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {item.tags.map((tag) => (
                      <Badge
                        key={tag}
                        variant="secondary"
                      >
                        {tag}
                      </Badge>
                    ))}
                  </div>
                )}

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/70 pt-2.5">
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {typeof item.count === 'number' ? `剩余 ${item.count} 件` : '不限库存'}
                    {!item.canPurchase && item.cannotPurchaseReason
                      ? ` · ${item.cannotPurchaseReason}`
                      : ''}
                  </span>
                  <Button
                    variant={item.canPurchase ? 'outline' : 'ghost'}
                    size="xs"
                    onClick={() => setSelectedGood(item)}
                  >
                    查看详情
                  </Button>
                </div>
              </div>
            </SurfaceCard>
          ))}
        </div>
      )}

      <Dialog
        open={selectedGood !== null}
        onOpenChange={(open) => !open && setSelectedGood(null)}
      >
        <DialogContent className="sm:max-w-lg">
          {selectedGood && (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                  <span>{selectedGood.name}</span>
                  <Badge
                    variant="default"
                    className="tabular-nums"
                  >
                    {selectedGood.price} 积分
                  </Badge>
                </DialogTitle>
                <DialogDescription>
                  {selectedGood.categoryName || '积分兑换商品'} ·{' '}
                  {typeof selectedGood.count === 'number'
                    ? `库存 ${selectedGood.count} 件`
                    : '不限库存'}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3">
                {selectedGood.coverUrl && (
                  <ZoomableImage
                    src={selectedGood.coverUrl}
                    alt={selectedGood.name}
                    className="max-h-64 border border-border"
                  />
                )}
                <p className="m-0 whitespace-pre-wrap text-xs leading-relaxed text-foreground">
                  {selectedGood.description || '暂无详细说明。'}
                </p>
                {selectedGood.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedGood.tags.map((tag) => (
                      <Badge
                        key={tag}
                        variant="secondary"
                      >
                        {tag}
                      </Badge>
                    ))}
                  </div>
                )}
                <div className="rounded-[var(--radius)] border border-border bg-muted/45 px-3 py-2 text-xs text-muted-foreground">
                  {selectedGood.canPurchase
                    ? '请在登录 VTsuru 账号并满足积分条件后前往直播间或个人中心完成兑换。'
                    : `当前暂不可兑换：${selectedGood.cannotPurchaseReason ?? '已下架或库存不足'}`}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default GoodsPage
