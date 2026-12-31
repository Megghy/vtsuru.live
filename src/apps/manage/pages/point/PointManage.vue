<script setup lang="ts">
import { useRouteHash } from '@vueuse/router'
import { Monitor } from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import { useAccount } from '@/api/account'
import { FunctionTypes, GoodsTypes, PointOrderStatus } from '@/api/generated/model'
import { fetchOwnerGrants } from '@/api/point-grants'
import { fetchOwnerOrders } from '@/api/point-orders'
import { fetchRedeemBatches } from '@/api/point-redeem-codes'
import EventFetcherStatusCard from '@/apps/manage/components/event-fetcher/EventFetcherStatusCard.vue'
import ManagePageHeader from '@/apps/manage/components/ManagePageHeader.vue'
import { onAssistantProposalExecuted } from '@/domains/assistant/events/assistantEvents'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import PointOrderManage from '@/domains/points/PointOrderManage.vue'
import PointSettings from '@/domains/points/PointSettings.vue'
import { buildUserPublicUrl } from '@/domains/user-page/publicLinks'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { useMessage } from '@/shared/utils'

import PointGoodsTab from './point-manage/PointGoodsTab.vue'
import { usePointGoods } from './point-manage/usePointGoods'
import PointAnalyticsPanel from './PointAnalyticsPanel.vue'
import PointCheckInOverview from './PointCheckInOverview.vue'
import PointGlobalHistoryView from './PointGlobalHistoryView.vue'
import PointGoodsCategoryManageSheet from './PointGoodsCategoryManageSheet.vue'
import PointGoodsEditDialog from './PointGoodsEditDialog.vue'
import PointGrantManage from './PointGrantManage.vue'
import PointGuardDuplicateManage from './PointGuardDuplicateManage.vue'
import PointRedeemCodeManage from './PointRedeemCodeManage.vue'
import PointTestPanel from './PointTestPanel.vue'
import PointUserManage from './PointUserManage.vue'

type UsersSubTab = 'list' | 'histories' | 'checkin'

type MainTab = 'goods' | 'grants' | 'redeem-codes' | 'orders' | 'users' | 'analytics' | 'settings' | 'test' | 'guard-duplicates'
type GoodsViewMode = 'grid' | 'table'

const message = useMessage()
const accountInfo = useAccount()
const biliAuth = useBiliAuth()

const usersSubTab = ref<UsersSubTab>('list')

// 路由哈希兼容
const realHash = useRouteHash('goods', { mode: 'replace' })
const rawHash = computed(() => (realHash.value?.startsWith('#') ? realHash.value.slice(1) : realHash.value || 'goods'))

const MAIN_TABS = new Set<MainTab>([
  'goods',
  'grants',
  'redeem-codes',
  'orders',
  'users',
  'analytics',
  'settings',
  'test',
  'guard-duplicates',
])

const activeTab = computed<MainTab>({
  get() {
    return MAIN_TABS.has(rawHash.value as MainTab) ? (rawHash.value as MainTab) : 'goods'
  },
  set(val) {
    realHash.value = `#${val}`
  },
})

const currentPointSetting = computed(() => accountInfo.value?.settings.point)
const goodsPageUrl = computed(() => buildUserPublicUrl(accountInfo.value, 'goods'))

function openPointSourceSettings() {
  activeTab.value = 'settings'
  window.setTimeout(() => {
    document.getElementById('point-source-settings')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, 50)
}

// 订单统计角标
const orderStatsBadge = ref({ total: 0, pending: 0, inProgress: 0, needTracking: 0 })
const pendingOrderBadgeCount = computed(() => orderStatsBadge.value.pending + orderStatsBadge.value.inProgress)

// 定向发放角标与快捷跳转预选商品
const grantStatsBadge = ref({ unclaimed: 0, failed: 0 })
const redeemCodeBadge = ref({ activeBatches: 0 })
const pendingGrantRuleGoodsId = ref<number | null>(null)
const ordersRefreshTick = ref(0)
const usersRefreshTick = ref(0)
const grantsRefreshTick = ref(0)
const redeemCodesRefreshTick = ref(0)

function handleOrdersChangedFromUsers() {
  ordersRefreshTick.value += 1
  if (activeTab.value !== 'orders') {
    void refreshOrderStatsBadge()
  }
}

function handleOpenGrants(payload: { goodsId?: number; action: 'create-rule' | 'manage' }) {
  pendingGrantRuleGoodsId.value = payload.action === 'create-rule' && payload.goodsId ? payload.goodsId : null
  activeTab.value = 'grants'
}

const inventory = usePointGoods(accountInfo, message, biliAuth)
const {
  totalOnShelfCount,
  goods,
  categories,
  showCategoryManageSheet,
  refreshGoods,
  showAddGoodsModal,
  editingGoods,
  duplicateFromGoods,
  confirmDeleteGoods,
  existTags,
  handleGoodsSaved,
  handleCategoryDeleted,
  onDeleteClick,
} = inventory
async function refreshOrderStatsBadge() {
  try {
    const list = await fetchOwnerOrders({ kind: 'owner' })
    orderStatsBadge.value = {
      total: list.length,
      pending: list.filter((o) => o.status === PointOrderStatus.Pending).length,
      inProgress: list.filter((o) => o.status === PointOrderStatus.InProgress).length,
      needTracking: list.filter(
        (o) => o.type === GoodsTypes.Physical && o.status === PointOrderStatus.Shipped && !o.trackingNumber,
      ).length,
    }
  } catch (err) {
    console.warn('[PointManage] 获取初始订单统计失败', err)
  }
}

async function refreshGrantStatsBadge() {
  try {
    const res = await fetchOwnerGrants({ page: 1, pageSize: 1 })
    grantStatsBadge.value = { unclaimed: res.unclaimedCount, failed: res.failedCount }
  } catch (err) {
    console.warn('[PointManage] 获取定向发放统计失败', err)
  }
}

async function refreshRedeemCodeBadge() {
  try {
    const res = await fetchRedeemBatches({ page: 1, pageSize: 1 })
    redeemCodeBadge.value = { activeBatches: res.activeBatchCount }
  } catch (err) {
    console.warn('[PointManage] 获取兑换码统计失败', err)
  }
}

let offAssistantProposal: (() => void) | null = null
onMounted(() => {
  void refreshGoods()
  if (activeTab.value !== 'orders') {
    void refreshOrderStatsBadge()
  }
  void refreshGrantStatsBadge()
  void refreshRedeemCodeBadge()
  offAssistantProposal = onAssistantProposalExecuted('point', () => {
    void refreshGoods()
    void refreshGrantStatsBadge()
    void refreshRedeemCodeBadge()
    usersRefreshTick.value += 1
    grantsRefreshTick.value += 1
    redeemCodesRefreshTick.value += 1
    ordersRefreshTick.value += 1
    if (activeTab.value !== 'orders') {
      void refreshOrderStatsBadge()
    }
  })
})
onUnmounted(() => {
  offAssistantProposal?.()
})
</script>

<template>
  <div class="space-y-4">
    <!-- 头部 -->
    <ManagePageHeader
      title="积分管理"
      subtitle="礼物、订单履约、用户积分与规则配置"
      :function-type="FunctionTypes.Point"
      :links="[{ label: '公开礼物页', value: goodsPageUrl, openable: true }]"
    >
      <template #action>
        <div class="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          <Button variant="outline" as-child>
            <RouterLink :to="{ name: 'obs-store-point-showcase-manage' }">
              <Monitor class="size-3.5" />
              积分展示组件
            </RouterLink>
          </Button>
          <EventFetcherStatusCard class="w-full sm:w-auto" />
        </div>
      </template>
    </ManagePageHeader>

    <!-- 主标签页（4 主线 + 1 运维诊断） -->
    <Tabs
      v-model="activeTab"
      class="w-full"
    >
      <TabsList>
        <TabsTrigger
          value="goods"
          class="gap-1.5"
        >
          <span>礼物管理</span>
          <Badge
            v-if="totalOnShelfCount > 0"
            variant="secondary"
            size="xs"
            class="font-mono"
          >
            {{ totalOnShelfCount }}
          </Badge>
        </TabsTrigger>
        <TabsTrigger
          value="grants"
          class="gap-1.5"
        >
          <span>定向发放</span>
          <Badge
            v-if="grantStatsBadge.failed > 0"
            variant="destructive"
            size="xs"
            class="font-mono"
          >
            {{ grantStatsBadge.failed }}
          </Badge>
          <Badge
            v-else-if="grantStatsBadge.unclaimed > 0"
            variant="secondary"
            size="xs"
            class="font-mono"
          >
            {{ grantStatsBadge.unclaimed }}
          </Badge>
        </TabsTrigger>
        <TabsTrigger
          value="redeem-codes"
          class="gap-1.5"
        >
          <span>兑换码</span>
          <Badge
            v-if="redeemCodeBadge.activeBatches > 0"
            variant="secondary"
            size="xs"
            class="font-mono"
          >
            {{ redeemCodeBadge.activeBatches }}
          </Badge>
        </TabsTrigger>
        <TabsTrigger
          value="orders"
          class="gap-1.5"
        >
          <span>订单履约</span>
          <Badge
            v-if="pendingOrderBadgeCount > 0"
            variant="warning"
            size="xs"
            class="font-mono"
          >
            {{ pendingOrderBadgeCount }}
          </Badge>
        </TabsTrigger>
        <TabsTrigger value="users">用户积分</TabsTrigger>
        <TabsTrigger value="analytics">数据统计</TabsTrigger>
        <TabsTrigger value="settings">积分规则</TabsTrigger>
        <TabsTrigger value="test">模拟测试</TabsTrigger>
      </TabsList>

      <PointGoodsTab :inventory="inventory" />

      <!-- 定向发放 -->
      <TabsContent
        value="grants"
        class="pt-4"
      >
        <PointGrantManage
          v-if="activeTab === 'grants'"
          :goods-list="goods"
          :pending-rule-goods-id="pendingGrantRuleGoodsId"
          :refresh-tick="grantsRefreshTick"
          @stats-change="grantStatsBadge = $event"
          @goods-stock-changed="refreshGoods"
          @create-goods="inventory.onModalOpen"
          @consumed-pending-rule-goods="pendingGrantRuleGoodsId = null"
        />
      </TabsContent>

      <!-- 兑换码 -->
      <TabsContent
        value="redeem-codes"
        class="pt-4"
      >
        <PointRedeemCodeManage
          v-if="activeTab === 'redeem-codes'"
          :goods-page-url="goodsPageUrl"
          :refresh-tick="redeemCodesRefreshTick"
          @stats-change="redeemCodeBadge = $event"
        />
      </TabsContent>

      <!-- 订单履约 -->
      <TabsContent
        value="orders"
        class="pt-4"
      >
        <PointOrderManage
          :refresh-tick="ordersRefreshTick"
          @stats-change="orderStatsBadge = $event"
        />
      </TabsContent>

      <!-- 用户积分 -->
      <TabsContent
        value="users"
        class="pt-4 space-y-3.5"
      >
        <div class="flex-between flex-wrap gap-2">
          <ToggleGroup
            type="single"
            :model-value="usersSubTab"
            @update:model-value="(v) => v && (usersSubTab = v as UsersSubTab)"
          >
            <ToggleGroupItem value="list">用户列表</ToggleGroupItem>
            <ToggleGroupItem value="histories">全站流水</ToggleGroupItem>
            <ToggleGroupItem value="checkin">签到榜</ToggleGroupItem>
          </ToggleGroup>
        </div>

        <PointUserManage
          v-show="usersSubTab === 'list'"
          :point-setting="currentPointSetting"
          :refresh-tick="usersRefreshTick"
          @open-source-settings="openPointSourceSettings"
          @orders-changed="handleOrdersChangedFromUsers"
        />
        <PointGlobalHistoryView v-if="usersSubTab === 'histories'" />
        <PointCheckInOverview v-if="usersSubTab === 'checkin'" />
      </TabsContent>

      <!-- 数据统计 -->
      <TabsContent
        value="analytics"
        class="pt-4"
      >
        <PointAnalyticsPanel v-if="activeTab === 'analytics'" />
      </TabsContent>

      <!-- 积分规则（保留未保存草稿状态） -->
      <TabsContent
        value="settings"
        :force-mount="true"
        class="pt-4 data-[state=inactive]:hidden"
      >
        <PointSettings source-anchor-id="point-source-settings" />
      </TabsContent>

      <!-- 模拟测试（按需加载） -->
      <TabsContent
        value="test"
        class="pt-4"
      >
        <PointTestPanel v-if="activeTab === 'test'" />
      </TabsContent>

      <!-- 重复上舰排查已从可见导航隐藏，保留直达哈希 -->
      <TabsContent
        value="guard-duplicates"
        class="pt-4"
      >
        <PointGuardDuplicateManage v-if="activeTab === 'guard-duplicates'" />
      </TabsContent>
    </Tabs>

    <!-- 添加 / 修改 / 复制礼物模态框 -->
    <PointGoodsEditDialog
      v-model:open="showAddGoodsModal"
      :editing-goods="editingGoods"
      :duplicate-from="duplicateFromGoods"
      :exist-tags="existTags"
      :categories="categories"
      @saved="handleGoodsSaved"
      @open-category-manager="showCategoryManageSheet = true"
      @open-grants="handleOpenGrants"
    />

    <!-- 礼物两级分类管理抽屉 -->
    <PointGoodsCategoryManageSheet
      v-model:open="showCategoryManageSheet"
      v-model:categories="categories"
      :goods="goods"
      @deleted="handleCategoryDeleted"
    />

    <!-- 卡片操作菜单删除确认 -->
    <Dialog
      :open="confirmDeleteGoods !== null"
      @update:open="(v) => !v && (confirmDeleteGoods = null)"
    >
      <DialogContent class="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle class="text-sm font-semibold">删除礼物</DialogTitle>
          <DialogDescription class="text-xs text-muted-foreground">
            确定要删除「{{ confirmDeleteGoods?.name }}」吗？若有历史兑换订单，礼物将被安全移入回收状态。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            @click="confirmDeleteGoods = null"
          >
            取消
          </Button>
          <Button
            variant="destructive"
            @click="confirmDeleteGoods && (onDeleteClick(confirmDeleteGoods), (confirmDeleteGoods = null))"
          >
            确认删除
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
