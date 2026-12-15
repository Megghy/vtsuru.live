<script setup lang="ts">
import { Gift, RefreshCw as ArrowSync24Regular, Search as Search24Regular } from 'lucide-vue-next'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import type { ResponsePointOrder2UserModel } from '@/api/generated/model'
import { GoodsTypes, PointOrderStatus } from '@/api/generated/model'
import { getApiPointUserGetOrders } from '@/api/generated/point/point'
import { fetchUserUnclaimedGrantCount, userUnclaimedGrantCount } from '@/api/point-grants'
import AccountDataPanel from '@/apps/account/components/AccountDataPanel.vue'
import AccountPageHeader from '@/apps/account/components/AccountPageHeader.vue'
import UserPointOrderList from '@/apps/account/components/UserPointOrderList.vue'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { toast } from '@/shared/utils'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'

const emit = defineEmits<{ dataLoaded: [] }>()
const auth = useBiliAuth()
const route = useRoute()
const router = useRouter()
const orderListRef = ref<InstanceType<typeof UserPointOrderList>>()
const orders = ref<ResponsePointOrder2UserModel[]>([])
const loading = ref(false)
const loaded = ref(false)
let generation = 0
let request: { generation: number; promise: Promise<void> } | undefined

const keyword = ref('')
const status = ref<string>('all')
const streamer = ref<string>('all')
const goodsType = ref<string>('all')

const streamerOptions = computed(() =>
  [
    ...new Set(
      orders.value
        .map((order) => order.streamerName?.trim())
        .filter((name): name is string => Boolean(name)),
    ),
  ].toSorted((a, b) => a.localeCompare(b, 'zh-CN')),
)

const filteredOrders = computed(() => {
  const query = keyword.value.trim().toLocaleLowerCase()
  const statusNum = status.value === 'all' ? null : Number(status.value)
  const typeNum = goodsType.value === 'all' ? null : Number(goodsType.value)
  return orders.value.filter((order) => {
    const matchesStatus = statusNum === null || order.status === statusNum
    const matchesType = typeNum === null || order.type === typeNum
    const matchesStreamer = streamer.value === 'all' || order.streamerName === streamer.value
    const matchesKeyword =
      !query ||
      order.goods.name.toLocaleLowerCase().includes(query) ||
      (order.streamerName?.toLocaleLowerCase().includes(query) ?? false) ||
      String(order.id).includes(query)
    return matchesStatus && matchesType && matchesStreamer && matchesKeyword
  })
})

function onOrderUpdated(updated: ResponsePointOrder2UserModel) {
  orders.value = orders.value.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
}

const stats = computed(() => [
  { label: '全部订单', value: orders.value.length },
  {
    label: '待处理',
    value: orders.value.filter((item) => item.status === PointOrderStatus.Pending).length,
    tone: 'warning' as const,
  },
  {
    label: '服务进行中',
    value: orders.value.filter((item) => item.status === PointOrderStatus.InProgress).length,
    tone: 'info' as const,
  },
  {
    label: '已发货',
    value: orders.value.filter((item) => item.status === PointOrderStatus.Shipped).length,
    tone: 'info' as const,
  },
  {
    label: '已完成',
    value: orders.value.filter((item) => item.status === PointOrderStatus.Completed).length,
    tone: 'success' as const,
  },
  {
    label: '消耗积分',
    value: Number(
      orders.value
        .filter((item) => item.status !== PointOrderStatus.Cancelled && item.status !== PointOrderStatus.Rejected)
        .reduce((sum, item) => sum + item.point, 0)
        .toFixed(1),
    ),
    tone: 'primary' as const,
  },
])

async function loadOrders(force = false) {
  if (request?.generation === generation) return request.promise
  if (loaded.value && !force) return

  loading.value = true
  const currentGeneration = generation
  const promise = (async () => {
    const result = await getApiPointUserGetOrders({
      headers: Object.fromEntries(await auth.getBiliAuthHeaders()),
    })
    if (result.code !== 200) throw new Error(result.message || '获取订单失败')
    if (currentGeneration !== generation) return
    orders.value = result.data
    loaded.value = true
    emit('dataLoaded')
  })()
  request = { generation: currentGeneration, promise }

  try {
    await promise
  } catch (error) {
    if (currentGeneration === generation) {
      toast.error(error instanceof Error ? error.message : `获取订单失败: ${error}`)
    }
  } finally {
    if (request?.promise === promise) {
      request = undefined
      loading.value = false
    }
  }
}

function refresh() {
  void loadOrders(true)
}

function reset() {
  generation += 1
  orders.value = []
  loaded.value = false
  loading.value = false
  keyword.value = ''
  status.value = 'all'
  streamer.value = 'all'
  goodsType.value = 'all'
}

defineExpose({ getOrders: loadOrders, reset })

onMounted(() => {
  void loadOrders()
  const grantIdentity = `${auth.usesAccountIdentity}:${auth.biliAuth.id ?? ''}:${auth.biliToken ?? ''}`
  void auth
    .getBiliAuthHeaders()
    .then((h) =>
      fetchUserUnclaimedGrantCount(Object.fromEntries(h), {
        shouldCommit: () => `${auth.usesAccountIdentity}:${auth.biliAuth.id ?? ''}:${auth.biliToken ?? ''}` === grantIdentity,
      }),
    )
    .catch(() => {})
})

async function tryOpenQueryOrder() {
  const rawId = Number(route.query.orderId)
  if (!Number.isFinite(rawId) || rawId <= 0 || !loaded.value || loading.value) return
  const matched = orders.value.find((item) => item.id === rawId)
  if (!matched) return
  await nextTick()
  if (!orderListRef.value) return
  orderListRef.value.openOrder(matched)
  const query = { ...route.query }
  delete query.orderId
  void router.replace({ query })
}

watch(
  [() => route.query.orderId, loaded, loading, orderListRef, orders],
  () => {
    void tryOpenQueryOrder()
  },
  { immediate: true },
)
</script>

<template>
  <div class="w-full flex flex-col gap-4">
    <AccountPageHeader
      title="我的订单"
      subtitle="查看并跟踪你使用积分兑换的实物礼物与互动服务。"
    >
      <template #actions>
        <Button
          variant="outline"
          :disabled="loading"
          class="flex items-center gap-1.5"
          @click="refresh"
        >
          <component
            :is="ArrowSync24Regular"
            class="size-4"
            :class="{ 'animate-spin': loading }"
          />
          刷新
        </Button>
      </template>
    </AccountPageHeader>

    <Alert
      v-if="userUnclaimedGrantCount > 0"
      class="flex-between gap-3 py-2.5 px-3.5 border-brand/40 bg-brand-soft/40"
    >
      <div class="flex items-center gap-2 min-w-0">
        <Gift class="size-4 text-brand shrink-0" />
        <AlertDescription class="text-xs text-foreground">
          你有 <strong class="tabular-nums">{{ userUnclaimedGrantCount }}</strong> 份来自主播的待领取礼物，无需消耗积分即可直接领取。
        </AlertDescription>
      </div>
      <Button
        size="xs"
        class="shrink-0"
        @click="router.push({ name: 'bili-user-grants' })"
      >
        前往领取
      </Button>
    </Alert>

    <MotionContentSwap
      :swap-key="loading ? 'loading' : 'ready'"
      variant="fade"
    >
      <PageSkeleton
        v-if="loading"
        variant="stats"
        :count="4"
      />

      <div
        v-else
        class="space-y-4"
      >
        <AccountDataPanel
          v-reveal="'section'"
          :stats="stats"
        >
        <template #toolbar>
          <div class="order-toolbar flex flex-wrap items-center justify-between gap-3 text-xs">
            <div class="order-filters flex flex-wrap items-center gap-2">
              <div class="relative w-48">
                <component
                  :is="Search24Regular"
                  class="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  v-model="keyword"
                  placeholder="搜索礼物、主播或订单号"
                  class="pl-8"
                />
              </div>

              <Select
                v-if="streamerOptions.length > 0"
                v-model="streamer"
              >
                <SelectTrigger class="w-36">
                  <SelectValue placeholder="全部主播" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部主播</SelectItem>
                  <SelectItem
                    v-for="name in streamerOptions"
                    :key="name"
                    :value="name"
                  >
                    {{ name }}
                  </SelectItem>
                </SelectContent>
              </Select>

              <Select v-model="goodsType">
                <SelectTrigger class="w-32">
                  <SelectValue placeholder="礼物类型" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部类型</SelectItem>
                  <SelectItem :value="String(GoodsTypes.Physical)">实体礼物</SelectItem>
                  <SelectItem :value="String(GoodsTypes.Virtual)">虚拟物品</SelectItem>
                  <SelectItem :value="String(GoodsTypes.Service)">服务</SelectItem>
                </SelectContent>
              </Select>

              <Select v-model="status">
                <SelectTrigger class="w-36">
                  <SelectValue placeholder="订单状态" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部状态</SelectItem>
                  <SelectItem :value="String(PointOrderStatus.Pending)">待处理</SelectItem>
                  <SelectItem :value="String(PointOrderStatus.Shipped)">已发货</SelectItem>
                  <SelectItem :value="String(PointOrderStatus.InProgress)">服务进行中</SelectItem>
                  <SelectItem :value="String(PointOrderStatus.Rejected)">已拒绝</SelectItem>
                  <SelectItem :value="String(PointOrderStatus.Cancelled)">已取消</SelectItem>
                  <SelectItem :value="String(PointOrderStatus.Completed)">已完成</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div class="order-toolbar__meta">
              <span class="filter-result text-xs text-muted-foreground font-mono">
                显示 {{ filteredOrders.length }} / {{ orders.length }} 条
              </span>
            </div>
          </div>
        </template>
      </AccountDataPanel>

      <UserPointOrderList
        ref="orderListRef"
        v-reveal="'section'"
        :orders="filteredOrders"
        @updated="onOrderUpdated"
      />
      </div>
    </MotionContentSwap>
  </div>
</template>
