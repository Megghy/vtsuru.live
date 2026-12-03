import { unwrapOk } from '@vtsuru/api'
import type {
  GetApiPointCategoriesParams,
  GetApiPointGrantsParams,
  ResponseGoodsCategoryModel,
} from '@vtsuru/api/generated'
import { getApiPointGetGoods } from '@vtsuru/api/generated/point'
import {
  Badge,
  Button,
  CopyButton,
  PageHeader,
  StatusBadge,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import { ExternalLink, Radio } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { subscribeToAssistantChanges } from '../../assistant/proposal-events'
import { studioGet, updateEnableFunctions, withAsParam } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { getStudioOrigin } from './_helpers'
import {
  createDemoCategories,
  createDemoGoods,
  createDemoGrantsData,
  createDemoOrders,
} from './point/demoData'
import { PointGoodsCategorySheet } from './point/PointGoodsCategorySheet'
import { PointGoodsEditDialog } from './point/PointGoodsEditDialog'
import { PointGoodsTab } from './point/PointGoodsTab'
import { PointGrantsTab } from './point/PointGrantsTab'
import { PointGuardDuplicatesTab } from './point/PointGuardDuplicatesTab'
import { PointOrdersTab } from './point/PointOrdersTab'
import { PointSettingsTab } from './point/PointSettingsTab'
import { PointTestTab } from './point/PointTestTab'
import { PointUsersTab } from './point/PointUsersTab'
import {
  GoodsStatus,
  GoodsTypes,
  POINT_MAIN_TABS,
  PointOrderStatus,
  type DeleteGoodsCategoryResult,
  type GoodsCategoryModel,
  type GrantStatsBadge,
  type OrderStatsBadge,
  type OwnerGrantListResponse,
  type PointMainTab,
  type ResponsePointGoodsModel,
  type ResponsePointOrder2OwnerModel,
} from './point/types'

async function fetchOwnerGoods(accountId: number): Promise<ResponsePointGoodsModel[]> {
  const response = await getApiPointGetGoods({ id: String(accountId) }, withAsParam())
  return (unwrapOk(response, '获取积分商品失败') ?? []).map((item) => {
    if ('setting' in item) return item
    throw new Error('积分商品响应缺少管理配置')
  })
}

function readHashTab(): PointMainTab {
  if (typeof window === 'undefined') return 'goods'
  const raw = window.location.hash.replace(/^#/, '')
  return POINT_MAIN_TABS.has(raw as PointMainTab) ? (raw as PointMainTab) : 'goods'
}

export default function PointManagePage() {
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const [activeTab, setActiveTab] = useState<PointMainTab>(readHashTab)

  const [goods, setGoods] = useState<ResponsePointGoodsModel[]>(() =>
    isDemoMode ? createDemoGoods() : [],
  )
  const [categories, setCategories] = useState<GoodsCategoryModel[]>(() =>
    isDemoMode ? createDemoCategories() : [],
  )
  const [isLoadingGoods, setIsLoadingGoods] = useState(false)
  const [isTogglingModule, setIsTogglingModule] = useState(false)

  const [orderStats, setOrderStats] = useState<OrderStatsBadge>(() => {
    if (!isDemoMode) {
      return { total: 0, pending: 0, inProgress: 0, needTracking: 0 }
    }
    const demoOrders = createDemoOrders()
    return {
      total: demoOrders.length,
      pending: demoOrders.filter((o) => o.status === PointOrderStatus.Pending).length,
      inProgress: demoOrders.filter((o) => o.status === PointOrderStatus.InProgress).length,
      needTracking: demoOrders.filter(
        (o) =>
          o.type === GoodsTypes.Physical &&
          o.status === PointOrderStatus.Shipped &&
          !o.trackingNumber,
      ).length,
    }
  })
  const [grantStats, setGrantStats] = useState<GrantStatsBadge>(() => {
    if (!isDemoMode) return { unclaimed: 0, failed: 0 }
    const demoGrants = createDemoGrantsData()
    return { unclaimed: demoGrants.unclaimedCount, failed: demoGrants.failedCount }
  })

  const [showEditDialog, setShowEditDialog] = useState(false)
  const [editingGoods, setEditingGoods] = useState<ResponsePointGoodsModel | undefined>()
  const [duplicateFromGoods, setDuplicateFromGoods] = useState<
    ResponsePointGoodsModel | undefined
  >()
  const [showCategorySheet, setShowCategorySheet] = useState(false)

  useEffect(() => {
    const onHashChange = () => setActiveTab(readHashTab())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const handleTabChange = (next: string) => {
    const tab = POINT_MAIN_TABS.has(next as PointMainTab) ? (next as PointMainTab) : 'goods'
    setActiveTab(tab)
    if (typeof window !== 'undefined' && window.location.hash !== `#${tab}`) {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}#${tab}`,
      )
    }
  }

  const enabledFunctions = account?.settings.enableFunctions ?? []
  const isPointEnabled = enabledFunctions.includes('Point')
  const isFetcherOnline = Boolean(
    account?.isServerFetcherOnline ?? account?.eventFetcherState?.online,
  )
  const goodsPageUrl = account?.name ? `${getStudioOrigin()}/@${account.name}/goods` : ''

  const refreshCategories = useCallback(async () => {
    if (isDemoMode) {
      setCategories((prev) => (prev.length > 0 ? prev : createDemoCategories()))
      return
    }
    if (!account?.id) return
    try {
      const list = await studioGet<ResponseGoodsCategoryModel[]>('/api/point/categories', {
        params: { id: String(account.id) } satisfies GetApiPointCategoriesParams,
      })
      setCategories(Array.isArray(list) ? list : [])
    } catch {
      // keep existing categories on transient error
    }
  }, [account, isDemoMode])

  const refreshGoods = useCallback(async () => {
    setIsLoadingGoods(true)
    void refreshCategories()
    try {
      if (isDemoMode) {
        setGoods((prev) => (prev.length > 0 ? prev : createDemoGoods()))
      } else if (account?.id) {
        setGoods(await fetchOwnerGoods(account.id))
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '获取积分商品失败')
    } finally {
      setIsLoadingGoods(false)
    }
  }, [account, isDemoMode, refreshCategories])

  useEffect(
    () =>
      subscribeToAssistantChanges((proposal) => {
        if (proposal.kind === 'point.goods') void refreshGoods()
      }),
    [refreshGoods],
  )

  useEffect(() => {
    if (isDemoMode) return
    let cancelled = false
    const accountId = account?.id

    const loadInitial = async () => {
      if (accountId) {
        const [catRes, goodsRes] = await Promise.allSettled([
          studioGet<ResponseGoodsCategoryModel[]>('/api/point/categories', {
            params: { id: String(accountId) } satisfies GetApiPointCategoriesParams,
          }),
          fetchOwnerGoods(accountId),
        ])
        if (cancelled) return
        if (catRes.status === 'fulfilled') {
          setCategories(Array.isArray(catRes.value) ? catRes.value : [])
        }
        if (goodsRes.status === 'fulfilled') {
          setGoods(goodsRes.value)
        } else {
          toast.error(
            goodsRes.reason instanceof Error ? goodsRes.reason.message : '获取积分商品失败',
          )
        }
      }

      const [ordersRes, grantsRes] = await Promise.allSettled([
        studioGet<ResponsePointOrder2OwnerModel[]>('/api/point/get-orders'),
        studioGet<OwnerGrantListResponse>('/api/point/grants', {
          params: { page: 1, pageSize: 1 } satisfies GetApiPointGrantsParams,
        }),
      ])
      if (cancelled) return
      if (ordersRes.status === 'fulfilled' && Array.isArray(ordersRes.value)) {
        const ordersList = ordersRes.value
        setOrderStats({
          total: ordersList.length,
          pending: ordersList.filter((o) => o.status === PointOrderStatus.Pending).length,
          inProgress: ordersList.filter((o) => o.status === PointOrderStatus.InProgress).length,
          needTracking: ordersList.filter(
            (o) =>
              o.type === GoodsTypes.Physical &&
              o.status === PointOrderStatus.Shipped &&
              !o.trackingNumber,
          ).length,
        })
      }
      if (grantsRes.status === 'fulfilled' && grantsRes.value) {
        setGrantStats({
          unclaimed: grantsRes.value.unclaimedCount ?? 0,
          failed: grantsRes.value.failedCount ?? 0,
        })
      }
    }

    void loadInitial()
    return () => {
      cancelled = true
    }
  }, [account?.id, isDemoMode])

  const handleTogglePointModule = async (enabled: boolean) => {
    if (isTogglingModule) return
    setIsTogglingModule(true)
    try {
      const next = enabled
        ? Array.from(new Set([...enabledFunctions, 'Point']))
        : enabledFunctions.filter((item) => item !== 'Point')
      await updateEnableFunctions(next, isDemoMode)
      patchLocalSettings('enableFunctions', next)
      toast.success(enabled ? '已开启积分系统' : '已暂停积分系统')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新模块状态失败')
    } finally {
      setIsTogglingModule(false)
    }
  }

  const totalOnShelfCount = useMemo(
    () => goods.filter((g) => g.status !== GoodsStatus.Discontinued).length,
    [goods],
  )
  const pendingOrderBadgeCount = orderStats.pending + orderStats.inProgress

  const existTags = useMemo(() => {
    const tags = new Set<string>()
    for (const g of goods) {
      for (const t of g.tags ?? []) {
        if (t) tags.add(t)
      }
    }
    return Array.from(tags)
  }, [goods])

  const handleGoodsSaved = (saved: ResponsePointGoodsModel) => {
    setGoods((prev) => {
      const idx = prev.findIndex((g) => g.id === saved.id)
      if (idx >= 0) {
        const existing = prev[idx]!
        const merged: ResponsePointGoodsModel = {
          ...saved,
          soldCount: saved.soldCount || existing.soldCount,
          purchasedCount: saved.purchasedCount || existing.purchasedCount,
          hasPurchased: saved.hasPurchased || existing.hasPurchased,
        }
        return prev.map((g, i) => (i === idx ? merged : g))
      }
      return [saved, ...prev]
    })
  }

  const handleCategoryDeleted = (result: DeleteGoodsCategoryResult) => {
    const removedSet = new Set(result.deletedCategoryIds)
    const fallback = result.fallbackCategoryId ?? null
    setGoods((prev) =>
      prev.map((item) =>
        item.categoryId != null && removedSet.has(item.categoryId)
          ? { ...item, categoryId: fallback }
          : item,
      ),
    )
  }

  const openSourceSettings = () => {
    handleTabChange('settings')
    window.setTimeout(() => {
      document.getElementById('point-source-settings')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    }, 60)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="积分管理"
        description="礼物、订单履约、用户积分与规则配置"
        badge={
          <div className="flex items-center gap-2 flex-wrap">
            <StatusBadge tone={isPointEnabled ? 'success' : 'neutral'}>
              {isPointEnabled ? '已启用' : '已停用'}
            </StatusBadge>
            <Switch
              checked={isPointEnabled}
              disabled={isTogglingModule}
              onCheckedChange={(v) => void handleTogglePointModule(Boolean(v))}
            />
            <StatusBadge tone={isFetcherOnline ? 'success' : 'neutral'}>
              <Radio className="size-3" />
              {isFetcherOnline ? 'EventFetcher 在线' : 'EventFetcher 离线'}
            </StatusBadge>
          </div>
        }
        actions={
          goodsPageUrl ? (
            <div className="flex items-center gap-1.5 flex-wrap">
              <CopyButton
                text={goodsPageUrl}
                label="复制展示页链接"
                toastMessage="礼物展示页链接已复制"
              />
              <Button
                variant="outline"
                onClick={() => window.open(goodsPageUrl, '_blank', 'noopener,noreferrer')}
              >
                <ExternalLink className="size-3.5" />
                前往展示页
              </Button>
            </div>
          ) : undefined
        }
      />

      <Tabs
        value={activeTab}
        onValueChange={(v) => handleTabChange(String(v))}
      >
        <TabsList className="flex-wrap">
          <TabsTrigger value="goods">
            <span>礼物管理</span>
            {totalOnShelfCount > 0 && (
              <Badge
                variant="secondary"
                size="xs"
                className="font-mono"
              >
                {totalOnShelfCount}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="grants">
            <span>定向发放</span>
            {grantStats.failed > 0 ? (
              <Badge
                variant="destructive"
                size="xs"
                className="font-mono"
              >
                {grantStats.failed}
              </Badge>
            ) : grantStats.unclaimed > 0 ? (
              <Badge
                variant="secondary"
                size="xs"
                className="font-mono"
              >
                {grantStats.unclaimed}
              </Badge>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="orders">
            <span>订单履约</span>
            {pendingOrderBadgeCount > 0 && (
              <Badge
                variant="warning"
                size="xs"
                className="font-mono"
              >
                {pendingOrderBadgeCount}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="users">用户积分</TabsTrigger>
          <TabsTrigger value="settings">积分规则</TabsTrigger>
          <TabsTrigger value="test">模拟测试</TabsTrigger>
          <TabsTrigger value="guard-duplicates">重复上舰修复</TabsTrigger>
        </TabsList>

        <TabsContent
          value="goods"
          className="pt-3"
        >
          <PointGoodsTab
            goods={goods}
            categories={categories}
            isLoading={isLoadingGoods}
            isDemoMode={isDemoMode}
            onRefresh={() => void refreshGoods()}
            onGoodsChange={setGoods}
            onOpenCreate={() => {
              setEditingGoods(undefined)
              setDuplicateFromGoods(undefined)
              setShowEditDialog(true)
            }}
            onOpenEdit={(item) => {
              setEditingGoods(item)
              setDuplicateFromGoods(undefined)
              setShowEditDialog(true)
            }}
            onOpenDuplicate={(item) => {
              setEditingGoods(undefined)
              setDuplicateFromGoods(item)
              setShowEditDialog(true)
            }}
            onOpenCategoryManager={() => setShowCategorySheet(true)}
          />
        </TabsContent>

        <TabsContent
          value="grants"
          className="pt-3"
        >
          {activeTab === 'grants' && (
            <PointGrantsTab
              goodsList={goods}
              isDemoMode={isDemoMode}
              onStatsChange={setGrantStats}
              onGoodsStockChanged={() => void refreshGoods()}
            />
          )}
        </TabsContent>

        <TabsContent
          value="orders"
          className="pt-3"
        >
          {activeTab === 'orders' && (
            <PointOrdersTab
              accountName={account?.name}
              isDemoMode={isDemoMode}
              onStatsChange={setOrderStats}
            />
          )}
        </TabsContent>

        <TabsContent
          value="users"
          className="pt-3"
        >
          {activeTab === 'users' && (
            <PointUsersTab
              accountName={account?.name}
              pointSetting={account?.settings.point}
              isDemoMode={isDemoMode}
              onOpenSourceSettings={openSourceSettings}
            />
          )}
        </TabsContent>

        <TabsContent
          value="settings"
          className="pt-3"
        >
          <PointSettingsTab />
        </TabsContent>

        <TabsContent
          value="test"
          className="pt-3"
        >
          {activeTab === 'test' && (
            <PointTestTab
              goodsList={goods}
              pointSetting={account?.settings.point}
              isDemoMode={isDemoMode}
            />
          )}
        </TabsContent>

        <TabsContent
          value="guard-duplicates"
          className="pt-3"
        >
          {activeTab === 'guard-duplicates' && (
            <PointGuardDuplicatesTab
              pointSetting={account?.settings.point}
              isDemoMode={isDemoMode}
            />
          )}
        </TabsContent>
      </Tabs>

      <PointGoodsEditDialog
        open={showEditDialog}
        onOpenChange={setShowEditDialog}
        editingGoods={editingGoods}
        duplicateFrom={duplicateFromGoods}
        existTags={existTags}
        categories={categories}
        isDemoMode={isDemoMode}
        onSaved={handleGoodsSaved}
        onOpenCategoryManager={() => setShowCategorySheet(true)}
      />

      <PointGoodsCategorySheet
        open={showCategorySheet}
        onOpenChange={setShowCategorySheet}
        categories={categories}
        goods={goods}
        isDemoMode={isDemoMode}
        onCategoriesChange={setCategories}
        onDeleted={handleCategoryDeleted}
      />
    </div>
  )
}
