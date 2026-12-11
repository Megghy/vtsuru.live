<script setup lang="ts">
import {
  CheckCircle2,
  Clock,
  Coins,
  Gift,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShoppingBag,
  SlidersHorizontal,
  Truck,
  Users,
} from 'lucide-vue-next'
import { format } from 'date-fns'
import { computed, onMounted, ref, watch } from 'vue'

import { getApiOrgOrgIdPointsStats } from '@/api/generated/org/org'
import { unwrapOk } from '@/api/query'
import PointSettings from '@/domains/points/PointSettings.vue'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Pagination } from '@/shared/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Spin } from '@/shared/ui/spin'
import { Switch } from '@/shared/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { Textarea } from '@/shared/ui/textarea'
import { toast } from '@/shared/utils'

import {
  getOrgPointGoodsAll,
  getOrgPointUsers,
  postOrgPointGoodsStatus,
  postOrgPointGoodsUpsert,
  postOrgPointUserAdjust,
} from '../api'
import { useOrgContext } from '../composables/useOrgContext'
import { injectOrgStreamers } from '../composables/useOrgStreamers'
import type { OrgPointGoodsItem, OrgPointUserItem } from '../types'

const GOODS_TYPES = [
  { value: 0, label: '实物商品' },
  { value: 1, label: '虚拟商品' },
  { value: 2, label: '服务 / 预约' },
] as const

const GOODS_STATUS_LABEL: Record<number, { label: string; cls: string }> = {
  0: { label: '在售', cls: 'text-emerald-600 border-emerald-500/40 bg-emerald-500/10' },
  1: { label: '停售', cls: 'text-amber-600 border-amber-500/40 bg-amber-500/10' },
  2: { label: '已下架', cls: 'text-muted-foreground border-border/60' },
}

const ctx = useOrgContext()
const { orgId } = ctx
const { pointManagedOptions: streamerOptions } = injectOrgStreamers()

const activeSubTab = ref<'goods' | 'users' | 'settings'>('goods')

const isLoading = ref(false)
const loadError = ref<string | null>(null)
const pointStats = ref<Record<string, number> | null>(null)

// 商品分页与筛选
const pointGoods = ref<OrgPointGoodsItem[]>([])
const goodsTotal = ref(0)
const goodsPage = ref(1)
const goodsPageSize = 20
const goodsSearch = ref('')
const includeInactive = ref(true)
const goodsLoading = ref(false)

// 观众积分分页与查询
const pointUsers = ref<OrgPointUserItem[]>([])
const usersTotal = ref(0)
const usersPage = ref(1)
const usersPageSize = 20
const usersKeyword = ref('')
const usersLoading = ref(false)

const selectedStreamerId = ref<number | null>(null)
const pendingStreamerId = ref<number | null | undefined>(undefined)
const pointSettingsRef = ref<InstanceType<typeof PointSettings> | null>(null)

// 商品新建/编辑弹窗
const showGoodsModal = ref(false)
const editingGoodsId = ref<number | null>(null)
const gStreamerId = ref<string>('')
const gName = ref('')
const gType = ref<string>('0')
const gPrice = ref<number>(100)
const gUnlimited = ref(true)
const gCount = ref<number>(10)
const gStatus = ref<string>('0')
const gDescription = ref('')
const savingGoods = ref(false)

// 手动调分弹窗
const showAdjustModal = ref(false)
const adjStreamerId = ref<string>('')
const adjTargetLabel = ref('')
const adjAuthId = ref<number | null>(null)
const adjOId = ref<string | null>(null)
const adjUIdInput = ref('')
const adjDelta = ref<number>(0)
const adjReason = ref('')
const savingAdjust = ref(false)

function handleStreamerChange(val: string) {
  const nextId = val === 'all' ? null : Number(val)
  if (nextId === selectedStreamerId.value) return
  if (pointSettingsRef.value?.isDirty) {
    pendingStreamerId.value = nextId
    return
  }
  selectedStreamerId.value = nextId
  goodsPage.value = 1
  usersPage.value = 1
  void loadAll()
}

function confirmDiscardSwitch() {
  if (pendingStreamerId.value === undefined) return
  selectedStreamerId.value = pendingStreamerId.value
  pendingStreamerId.value = undefined
  goodsPage.value = 1
  usersPage.value = 1
  void loadAll()
}

const filteredGoods = computed(() => {
  const q = goodsSearch.value.trim().toLowerCase()
  if (!q) return pointGoods.value
  return pointGoods.value.filter(
    (g) =>
      g.name.toLowerCase().includes(q)
      || (g.description ?? '').toLowerCase().includes(q)
      || (g.streamerName ?? '').toLowerCase().includes(q),
  )
})

const statItems = computed(() => {
  const s = pointStats.value
  return [
    { label: '总发放积分', value: s?.totalPointsIssued ?? 0, icon: Coins },
    { label: '总使用积分', value: s?.totalPointsUsed ?? 0, icon: Gift },
    { label: '活跃用户', value: s?.activeUsers ?? 0, icon: Users },
    { label: '总订单数', value: s?.totalOrders ?? 0, icon: ShoppingBag },
  ]
})

const orderItems = computed(() => {
  const s = pointStats.value
  return [
    { label: '待处理订单', value: s?.pendingOrders ?? 0, icon: Clock, color: 'text-amber-500' },
    { label: '已发货订单', value: s?.shippedOrders ?? 0, icon: Truck, color: 'text-primary' },
    { label: '已完成订单', value: s?.completedOrders ?? 0, icon: CheckCircle2, color: 'text-emerald-500' },
  ]
})

async function loadStats() {
  if (!orgId.value) return
  const streamerParam = selectedStreamerId.value ? { streamerId: selectedStreamerId.value } : undefined
  const statsResp = await getApiOrgOrgIdPointsStats(orgId.value, streamerParam)
  pointStats.value = unwrapOk(statsResp as any, '加载积分统计失败')
}

async function loadGoods() {
  if (!orgId.value) return
  goodsLoading.value = true
  try {
    const resp = await getOrgPointGoodsAll(orgId.value, {
      streamerId: selectedStreamerId.value ?? undefined,
      includeInactive: includeInactive.value,
      page: goodsPage.value,
      pageSize: goodsPageSize,
    })
    const list = unwrapOk(resp as any, '加载积分商品失败')
    pointGoods.value = Array.isArray(list) ? list : []
    goodsTotal.value = typeof resp.total === 'number' ? resp.total : pointGoods.value.length
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '加载积分商品失败')
  } finally {
    goodsLoading.value = false
  }
}

async function loadUsers() {
  if (!orgId.value) return
  usersLoading.value = true
  try {
    const resp = await getOrgPointUsers(orgId.value, {
      streamerId: selectedStreamerId.value ?? undefined,
      keyword: usersKeyword.value.trim() || undefined,
      page: usersPage.value,
      pageSize: usersPageSize,
    })
    const list = unwrapOk(resp as any, '加载观众积分失败')
    pointUsers.value = Array.isArray(list) ? list : []
    usersTotal.value = typeof resp.total === 'number' ? resp.total : pointUsers.value.length
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '加载观众积分失败')
  } finally {
    usersLoading.value = false
  }
}

async function loadAll() {
  if (!orgId.value) return
  isLoading.value = true
  loadError.value = null
  try {
    await Promise.all([
      loadStats(),
      loadGoods(),
      activeSubTab.value === 'users' ? loadUsers() : Promise.resolve(),
    ])
  } catch (err) {
    const msg = err instanceof Error ? err.message : '加载积分数据失败'
    loadError.value = msg
    toast.error(msg)
  } finally {
    isLoading.value = false
  }
}

function openCreateGoods() {
  const defaultStreamer = selectedStreamerId.value ?? streamerOptions.value[0]?.value
  if (!defaultStreamer) {
    toast.warning('当前没有可代管积分的主播')
    return
  }
  editingGoodsId.value = null
  gStreamerId.value = String(defaultStreamer)
  gName.value = ''
  gType.value = '0'
  gPrice.value = 100
  gUnlimited.value = true
  gCount.value = 10
  gStatus.value = '0'
  gDescription.value = ''
  showGoodsModal.value = true
}

function openEditGoods(g: OrgPointGoodsItem) {
  editingGoodsId.value = g.id
  gStreamerId.value = String(g.streamerId ?? selectedStreamerId.value ?? streamerOptions.value[0]?.value ?? '')
  gName.value = g.name
  gType.value = String(g.type ?? 0)
  gPrice.value = g.price
  const isUnlimited = g.count === null || g.count === undefined || g.stock < 0
  gUnlimited.value = isUnlimited
  gCount.value = isUnlimited ? 10 : Math.max(0, g.count ?? g.stock)
  gStatus.value = String(g.status ?? 0)
  gDescription.value = g.description || ''
  showGoodsModal.value = true
}

async function saveGoods() {
  const name = gName.value.trim()
  const streamerId = Number(gStreamerId.value)
  if (!streamerId) {
    toast.warning('请选择归属主播')
    return
  }
  if (!name) {
    toast.warning('请输入商品名称')
    return
  }
  savingGoods.value = true
  try {
    unwrapOk(
      await postOrgPointGoodsUpsert(orgId.value, {
        id: editingGoodsId.value ?? undefined,
        streamerId,
        name,
        description: gDescription.value.trim() || undefined,
        price: Math.max(0, Number(gPrice.value) || 0),
        count: gUnlimited.value ? null : Math.max(0, Math.round(Number(gCount.value) || 0)),
        type: Number(gType.value) || 0,
        status: Number(gStatus.value) || 0,
      }),
      '保存商品失败',
    )
    toast.success(editingGoodsId.value ? '商品已更新' : '商品已创建')
    showGoodsModal.value = false
    await loadGoods()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '保存商品失败')
  } finally {
    savingGoods.value = false
  }
}

async function setGoodsStatus(goods: OrgPointGoodsItem, status: number) {
  try {
    unwrapOk(await postOrgPointGoodsStatus(orgId.value, { ids: [goods.id], status }), '更新商品状态失败')
    toast.success('商品状态已更新')
    await loadGoods()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '更新商品状态失败')
  }
}

function openAdjustForUser(u?: OrgPointUserItem) {
  const defaultStreamer = u?.streamerId ?? selectedStreamerId.value ?? streamerOptions.value[0]?.value
  if (!defaultStreamer) {
    toast.warning('当前没有可代管积分的主播')
    return
  }
  adjStreamerId.value = String(defaultStreamer)
  if (u) {
    adjTargetLabel.value = `${u.name}（当前 ${u.point} 积分）`
    adjAuthId.value = u.authId ?? null
    adjOId.value = u.oUId || null
    adjUIdInput.value = u.biliUid ? String(u.biliUid) : ''
  } else {
    adjTargetLabel.value = ''
    adjAuthId.value = null
    adjOId.value = null
    adjUIdInput.value = ''
  }
  adjDelta.value = 0
  adjReason.value = ''
  showAdjustModal.value = true
}

async function submitAdjust() {
  const streamerId = Number(adjStreamerId.value)
  if (!streamerId) {
    toast.warning('请选择归属主播')
    return
  }
  const delta = Number(adjDelta.value)
  if (!delta || !Number.isFinite(delta)) {
    toast.warning('请输入非 0 的调整积分值（正数增加，负数扣除）')
    return
  }
  const reason = adjReason.value.trim()
  if (!reason) {
    toast.warning('请填写调分原因，将记入积分明细与组织审计')
    return
  }
  const manualUid = Number(adjUIdInput.value.trim())
  if (!adjAuthId.value && !adjOId.value && !(manualUid > 0)) {
    toast.warning('请从列表中选择观众或填写目标 B 站 UID')
    return
  }
  savingAdjust.value = true
  try {
    unwrapOk(
      await postOrgPointUserAdjust(orgId.value, {
        streamerId,
        authId: adjAuthId.value,
        oId: adjOId.value,
        uId: !adjAuthId.value && !adjOId.value ? manualUid : null,
        delta,
        reason,
      }),
      '调整积分失败',
    )
    toast.success('观众积分已调整')
    showAdjustModal.value = false
    await Promise.all([loadStats(), loadUsers()])
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '调整积分失败')
  } finally {
    savingAdjust.value = false
  }
}

function goodsTypeLabel(t?: number): string {
  return GOODS_TYPES.find((x) => x.value === t)?.label ?? '实物商品'
}

watch(activeSubTab, (tab) => {
  if (tab === 'users' && pointUsers.value.length === 0) void loadUsers()
})

watch(includeInactive, () => {
  goodsPage.value = 1
  void loadGoods()
})

watch(
  () => ctx.refreshTick.value,
  () => {
    void loadAll()
  },
)

onMounted(loadAll)
</script>

<template>
  <div class="space-y-4 text-xs">
    <!-- 顶部统一筛选与操作栏 -->
    <div class="p-3 rounded-lg border border-border/80 bg-card flex-between gap-3 flex-wrap">
      <div class="flex items-center gap-2 flex-wrap flex-1 min-w-0">
        <span class="text-muted-foreground shrink-0">主播范围</span>
        <Select
          :model-value="selectedStreamerId ? String(selectedStreamerId) : 'all'"
          @update:model-value="handleStreamerChange(String($event))"
        >
          <SelectTrigger class="w-full sm:w-64">
            <SelectValue placeholder="选择主播查看统计或配置积分规则" />
          </SelectTrigger>
          <SelectContent class="max-h-56">
            <SelectItem value="all">全部允许代管的主播</SelectItem>
            <SelectItem
              v-for="opt in streamerOptions"
              :key="opt.value"
              :value="String(opt.value)"
            >
              {{ opt.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Button
        variant="outline"
        class="gap-1.5"
        :disabled="isLoading"
        @click="loadAll"
      >
        <RefreshCw
          class="size-3.5"
          :class="{ 'animate-spin': isLoading }"
        />
        刷新
      </Button>
    </div>

    <Alert
      v-if="loadError"
      variant="destructive"
    >
      <AlertDescription class="flex-between gap-2">
        <span>{{ loadError }}</span>
        <Button
          variant="outline"
          size="xs"
          @click="loadAll"
        >
          重试
        </Button>
      </AlertDescription>
    </Alert>

    <div
      v-else-if="isLoading && !pointStats"
      class="py-12 flex-center"
    >
      <Spin />
    </div>

    <template v-else>
      <!-- 总体统计卡片 -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <Card
          v-for="item in statItems"
          :key="item.label"
        >
          <CardContent class="p-3 flex-between gap-2">
            <div class="space-y-0.5">
              <span class="text-[11px] text-muted-foreground block">{{ item.label }}</span>
              <span class="text-base font-semibold font-mono tabular-nums text-foreground">{{ item.value }}</span>
            </div>
            <component
              :is="item.icon"
              class="size-4 text-muted-foreground/70 shrink-0"
            />
          </CardContent>
        </Card>
      </div>

      <!-- 订单状态卡片 -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <Card
          v-for="item in orderItems"
          :key="item.label"
        >
          <CardContent class="p-3 flex-between gap-2">
            <div class="space-y-0.5">
              <span class="text-[11px] text-muted-foreground block">{{ item.label }}</span>
              <span
                class="text-base font-semibold font-mono tabular-nums"
                :class="item.color"
              >
                {{ item.value }}
              </span>
            </div>
            <component
              :is="item.icon"
              class="size-4 text-muted-foreground/70 shrink-0"
            />
          </CardContent>
        </Card>
      </div>

      <!-- 三分区 Tabs：商品代管 / 观众调分 / 规则配置 -->
      <Tabs v-model="activeSubTab">
        <TabsList>
          <TabsTrigger
            value="goods"
            class="gap-1.5"
          >
            <Package class="size-3.5" />
            积分商品 ({{ goodsTotal }})
          </TabsTrigger>
          <TabsTrigger
            value="users"
            class="gap-1.5"
          >
            <Users class="size-3.5" />
            观众积分与调分
          </TabsTrigger>
          <TabsTrigger
            value="settings"
            class="gap-1.5"
          >
            <Settings2 class="size-3.5" />
            积分规则配置
          </TabsTrigger>
        </TabsList>

        <!-- 1. 积分商品代管 -->
        <TabsContent
          value="goods"
          class="space-y-3 mt-3"
        >
          <div class="flex-between gap-2 flex-wrap">
            <div class="flex items-center gap-3 flex-wrap">
              <div class="relative w-56 max-w-full">
                <Input
                  v-model="goodsSearch"
                  placeholder="筛选当前页商品名称 / 主播"
                  class="pl-8"
                />
                <Search class="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <SettingRow
                title="显示停售与下架"
                variant="none"
                class="gap-2"
              >
                <Switch v-model:checked="includeInactive" />
              </SettingRow>
            </div>

            <Button
              size="xs"
              class="gap-1"
              @click="openCreateGoods"
            >
              <Plus class="size-3.5" />
              新建商品
            </Button>
          </div>

          <Card>
            <CardContent class="p-3 space-y-3">
              <div
                v-if="goodsLoading && pointGoods.length === 0"
                class="py-10 flex-center"
              >
                <Spin />
              </div>
              <Empty
                v-else-if="filteredGoods.length === 0"
                description="暂无积分商品"
                class="py-8"
              />
              <div
                v-else
                class="divide-y divide-border/60"
              >
                <div
                  v-for="goods in filteredGoods"
                  :key="goods.id"
                  class="py-3 first:pt-0 last:pb-0 flex-between gap-3 flex-wrap text-xs"
                >
                  <div class="min-w-0 flex-1 space-y-0.5">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <strong class="font-medium text-foreground text-xs truncate">{{ goods.name }}</strong>
                      <Badge
                        variant="outline"
                        size="xs"
                        :class="GOODS_STATUS_LABEL[goods.status ?? 0]?.cls"
                      >
                        {{ GOODS_STATUS_LABEL[goods.status ?? 0]?.label ?? '在售' }}
                      </Badge>
                      <Badge
                        variant="secondary"
                        size="xs"
                      >
                        {{ goodsTypeLabel(goods.type) }}
                      </Badge>
                      <Badge
                        v-if="goods.streamerName && !selectedStreamerId"
                        variant="outline"
                        size="xs"
                        class="text-muted-foreground"
                      >
                        {{ goods.streamerName }}
                      </Badge>
                    </div>
                    <p
                      v-if="goods.description"
                      class="text-[11px] text-muted-foreground truncate m-0"
                    >
                      {{ goods.description }}
                    </p>
                  </div>

                  <div class="flex items-center gap-1.5 shrink-0 flex-wrap">
                    <Badge
                      variant="secondary"
                      size="xs"
                      class="font-mono tabular-nums"
                    >
                      {{ goods.price }} 积分
                    </Badge>
                    <Badge
                      variant="outline"
                      size="xs"
                      class="font-mono tabular-nums"
                      :class="
                        goods.stock < 0 || goods.stock > 0
                          ? 'text-emerald-600 border-emerald-500/30'
                          : 'text-destructive border-destructive/30'
                      "
                    >
                      {{ goods.stock < 0 ? '不限量' : goods.stock > 0 ? `库存: ${goods.stock}` : '缺货' }}
                    </Badge>

                    <Button
                      size="xs"
                      variant="outline"
                      class="gap-1"
                      @click="openEditGoods(goods)"
                    >
                      <Pencil class="size-3" />
                      编辑
                    </Button>
                    <Button
                      v-if="(goods.status ?? 0) !== 0"
                      size="xs"
                      variant="outline"
                      @click="setGoodsStatus(goods, 0)"
                    >
                      上架
                    </Button>
                    <Button
                      v-if="(goods.status ?? 0) === 0"
                      size="xs"
                      variant="ghost"
                      @click="setGoodsStatus(goods, 1)"
                    >
                      停售
                    </Button>
                    <Button
                      v-if="(goods.status ?? 0) !== 2"
                      size="xs"
                      variant="ghost"
                      class="text-muted-foreground"
                      @click="setGoodsStatus(goods, 2)"
                    >
                      下架
                    </Button>
                  </div>
                </div>
              </div>

              <div
                v-if="goodsTotal > goodsPageSize"
                class="pt-2 border-t border-border/60"
              >
                <Pagination
                  :page="goodsPage"
                  :page-size="goodsPageSize"
                  :total="goodsTotal"
                  @update:page="(p) => { goodsPage = p; void loadGoods() }"
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <!-- 2. 观众积分与手动调分 -->
        <TabsContent
          value="users"
          class="space-y-3 mt-3"
        >
          <div class="flex-between gap-2 flex-wrap">
            <div class="flex items-center gap-2 flex-wrap">
              <div class="relative w-64 max-w-full">
                <Input
                  v-model="usersKeyword"
                  placeholder="搜索观众昵称、UID 或 OpenID"
                  class="pl-8"
                  @keyup.enter="() => { usersPage = 1; void loadUsers() }"
                />
                <Search class="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              <Button
                size="xs"
                variant="outline"
                :disabled="usersLoading"
                @click="() => { usersPage = 1; void loadUsers() }"
              >
                查询
              </Button>
            </div>

            <Button
              size="xs"
              class="gap-1"
              @click="openAdjustForUser()"
            >
              <SlidersHorizontal class="size-3.5" />
              按 UID 手动调分
            </Button>
          </div>

          <Card class="overflow-hidden">
            <CardContent class="p-0">
              <div
                v-if="usersLoading && pointUsers.length === 0"
                class="py-10 flex-center"
              >
                <Spin />
              </div>
              <div
                v-else-if="pointUsers.length === 0"
                class="py-8"
              >
                <Empty description="暂无匹配观众积分记录" />
              </div>
              <div
                v-else
                class="overflow-x-auto"
              >
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>观众</TableHead>
                      <TableHead v-if="!selectedStreamerId">归属主播</TableHead>
                      <TableHead class="text-right">当前积分</TableHead>
                      <TableHead class="text-right">最近变动</TableHead>
                      <TableHead class="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow
                      v-for="u in pointUsers"
                      :key="`${u.streamerId}-${u.authId ?? u.oUId}`"
                    >
                      <TableCell>
                        <div class="font-medium text-foreground">{{ u.name || '未命名用户' }}</div>
                        <div class="text-[11px] text-muted-foreground font-mono tabular-nums">
                          <span v-if="u.biliUid">UID: {{ u.biliUid }}</span>
                          <span v-else-if="u.oUId">{{ u.oUId }}</span>
                        </div>
                      </TableCell>
                      <TableCell v-if="!selectedStreamerId">
                        <Badge
                          variant="outline"
                          size="xs"
                        >
                          {{ u.streamerName || `#${u.streamerId}` }}
                        </Badge>
                      </TableCell>
                      <TableCell class="text-right font-mono tabular-nums font-semibold">
                        {{ u.point }}
                      </TableCell>
                      <TableCell class="text-right font-mono tabular-nums text-[11px] text-muted-foreground">
                        {{ u.lastUpdateAt ? format(u.lastUpdateAt, 'yyyy-MM-dd HH:mm') : '-' }}
                      </TableCell>
                      <TableCell class="text-right">
                        <Button
                          size="xs"
                          variant="outline"
                          @click="openAdjustForUser(u)"
                        >
                          调整积分
                        </Button>
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <Pagination
            v-if="usersTotal > usersPageSize"
            :page="usersPage"
            :page-size="usersPageSize"
            :total="usersTotal"
            @update:page="(p) => { usersPage = p; void loadUsers() }"
          />
        </TabsContent>

        <!-- 3. 积分规则配置 -->
        <TabsContent
          value="settings"
          class="mt-3"
        >
          <Card>
            <CardContent class="p-3">
              <Alert
                v-if="!selectedStreamerId"
                size="sm"
                variant="warning"
              >
                <AlertDescription>请在顶部选择一个具体主播后查看并修改其积分规则。</AlertDescription>
              </Alert>
              <PointSettings
                v-else
                ref="pointSettingsRef"
                :org-id="orgId"
                :streamer-id="selectedStreamerId"
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </template>

    <!-- 新建/编辑积分商品弹窗 -->
    <Dialog v-model:open="showGoodsModal">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{{ editingGoodsId ? '编辑积分商品' : '新建积分商品' }}</DialogTitle>
        </DialogHeader>
        <div class="space-y-3 py-1">
          <FormField
            label="归属主播"
            required
          >
            <Select
              v-model="gStreamerId"
              :disabled="!!editingGoodsId"
            >
              <SelectTrigger>
                <SelectValue placeholder="选择主播" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="opt in streamerOptions"
                  :key="opt.value"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField
            label="商品名称"
            required
          >
            <Input
              v-model="gName"
              placeholder="例如：签名拍立得、舰长限定语音包"
              maxlength="100"
            />
          </FormField>

          <div class="grid grid-cols-2 gap-3">
            <FormField label="商品类型">
              <Select v-model="gType">
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="t in GOODS_TYPES"
                    :key="t.value"
                    :value="String(t.value)"
                  >
                    {{ t.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="上架状态">
              <Select v-model="gStatus">
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">在售</SelectItem>
                  <SelectItem value="1">停售</SelectItem>
                  <SelectItem value="2">下架</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <div class="grid grid-cols-2 gap-3 items-end">
            <FormField
              label="所需积分"
              required
            >
              <NumberField
                v-model="gPrice"
                :min="0"
                :step="10"
              />
            </FormField>

            <SettingRow
              title="不限库存"
              variant="none"
              class="pb-2"
            >
              <Switch v-model:checked="gUnlimited" />
            </SettingRow>
          </div>

          <FormField
            v-if="!gUnlimited"
            label="库存数量"
          >
            <NumberField
              v-model="gCount"
              :min="0"
              :step="1"
            />
          </FormField>

          <FormField label="商品说明">
            <Textarea
              v-model="gDescription"
              :rows="3"
              placeholder="兑换须知、发货周期或使用说明"
              maxlength="500"
            />
          </FormField>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            @click="showGoodsModal = false"
          >
            取消
          </Button>
          <Button
            :loading="savingGoods"
            @click="saveGoods"
          >
            保存商品
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 手动调分弹窗 -->
    <Dialog v-model:open="showAdjustModal">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>手动调整观众积分</DialogTitle>
        </DialogHeader>
        <div class="space-y-3 py-1">
          <FormField
            label="归属主播"
            required
          >
            <Select
              v-model="adjStreamerId"
              :disabled="!!adjTargetLabel"
            >
              <SelectTrigger>
                <SelectValue placeholder="选择主播" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="opt in streamerOptions"
                  :key="opt.value"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <div
            v-if="adjTargetLabel"
            class="px-3 py-2 rounded-md border border-border/70 bg-muted/25 text-xs text-foreground"
          >
            目标观众：{{ adjTargetLabel }}
          </div>
          <FormField
            v-else
            label="目标观众 B 站 UID"
            required
          >
            <Input
              v-model="adjUIdInput"
              placeholder="输入纯数字 UID"
              class="font-mono"
            />
          </FormField>

          <FormField
            label="调整分值"
            description="正数为补发积分，负数为扣除积分"
            required
          >
            <NumberField
              v-model="adjDelta"
              :step="10"
            />
          </FormField>

          <FormField
            label="调分原因"
            required
          >
            <Input
              v-model="adjReason"
              placeholder="例如：活动奖励补发 / 退单返还积分"
              maxlength="120"
            />
          </FormField>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            @click="showAdjustModal = false"
          >
            取消
          </Button>
          <Button
            :loading="savingAdjust"
            @click="submitAdjust"
          >
            确认调整
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 未保存切换确认 -->
    <AlertDialog
      :open="pendingStreamerId !== undefined"
      @update:open="(v) => { if (!v) pendingStreamerId = undefined }"
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>放弃未保存的积分规则修改？</AlertDialogTitle>
          <AlertDialogDescription>
            当前主播的积分规则尚有未保存的更改，切换主播后这些更改将丢失。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>继续编辑</AlertDialogCancel>
          <AlertDialogAction @click="confirmDiscardSwitch">放弃并切换</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
