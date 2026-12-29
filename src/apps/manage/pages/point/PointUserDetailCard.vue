<script setup lang="ts">
import { CalendarCheck, SquarePlus } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import type { ResponsePointHisrotyModel } from '@/api/client-types'
import { postApiCheckinCheckInFor } from '@/api/generated/check-in/check-in'
import type { ResponsePointOrder2OwnerModel, ResponsePointUserModel } from '@/api/generated/model'
import {
  getApiPointGetUserHistories,
  getApiPointGetUserOrders,
  postApiPointGivePoint,
} from '@/api/generated/point/point'
import { formatTime } from '@/apps/manage/composables/formatters'
import PointHistoryCard from '@/domains/points/PointHistoryCard.vue'
import PointOrderCard from '@/domains/points/PointOrderCard.vue'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import { Separator } from '@/shared/ui/separator'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { Textarea } from '@/shared/ui/textarea'
import { formatUserError, getUserErrorMessage, useMessage } from '@/shared/utils'

const props = defineProps<{
  user: ResponsePointUserModel
}>()

const emit = defineEmits<{
  userUpdated: [payload: { point: number; updateAt: number }]
  ordersChanged: []
}>()

const message = useMessage()

const isLoading = ref(false)
const isGivingPoint = ref(false)
const isCheckingInForUser = ref(false)
const orders = ref<ResponsePointOrder2OwnerModel[]>([])
const pointHistory = ref<ResponsePointHisrotyModel[]>([])

const showAddPointModal = ref(false)
const addPointCount = ref(0)
const addPointReason = ref('')

const emptyOpenId = '00000000-0000-0000-0000-000000000000'

type PointTarget =
  | { type: 'auth'; authId: number }
  | { type: 'uid'; userId: number }
  | { type: 'openid'; openId: string }

const pointTarget = computed<PointTarget | null>(() => {
  const info = props.user.info
  if (!info) return null
  if (info.id > 0) return { type: 'auth', authId: info.id }
  if (info.userId > 0) return { type: 'uid', userId: info.userId }
  if (info.openId && info.openId !== emptyOpenId) return { type: 'openid', openId: info.openId }
  return null
})

const canAdjustPoint = computed(() => pointTarget.value !== null)

function getHistoryParams(target: PointTarget) {
  switch (target.type) {
    case 'auth':
      return { authId: target.authId }
    case 'uid':
      return { id: target.userId }
    case 'openid':
      return { id: target.openId }
  }
}

function getGivePointParams(target: PointTarget) {
  switch (target.type) {
    case 'auth':
      return { authId: target.authId }
    case 'uid':
      return { uId: target.userId }
    case 'openid':
      return { oId: target.openId }
  }
}

async function getOrders() {
  const info = props.user.info
  if (!info || info.id <= 0) return []
  try {
    const data = await getApiPointGetUserOrders({ authId: info.id })
    if (data.code === 200) return data.data
    message.error(formatUserError('获取订单失败', data.message))
  } catch (err) {
    message.error(formatUserError('获取订单失败', err))
  }
  return []
}

async function getPointHistory() {
  const target = pointTarget.value
  if (!target) return []
  try {
    const data = await getApiPointGetUserHistories(getHistoryParams(target) as any)
    if (data.code === 200) return data.data
    message.error(formatUserError('获取积分历史失败', data.message))
  } catch (err) {
    message.error(formatUserError('获取积分历史失败', err))
  }
  return []
}

let loadSeq = 0

async function loadInitialData() {
  const seq = ++loadSeq
  isLoading.value = true
  try {
    const [histories, userOrders] = await Promise.all([
      getPointHistory(),
      (props.user.info?.id ?? 0) > 0 ? getOrders() : Promise.resolve([]),
    ])
    if (seq !== loadSeq) return
    pointHistory.value = histories
    orders.value = userOrders
  } finally {
    if (seq === loadSeq) {
      isLoading.value = false
    }
  }
}

watch(
  () => `${props.user.info?.id ?? 0}:${props.user.info?.userId ?? 0}:${props.user.info?.openId ?? ''}`,
  () => {
    void loadInitialData()
  },
  { immediate: true },
)

async function checkInForUser() {
  const target = pointTarget.value
  if (!target) {
    message.error('无法识别目标用户')
    return
  }
  isCheckingInForUser.value = true
  try {
    const res = await postApiCheckinCheckInFor({
      ...getGivePointParams(target),
      name: props.user.info?.name || undefined,
    })
    if (res.code === 200 && res.data) {
      if (res.data.success) {
        const gained = Number(res.data.points ?? 0)
        message.success(gained > 0 ? `代签成功，发放 ${gained} 积分` : '代签成功')
        if (gained > 0) {
          emit('userUpdated', {
            point: Number((props.user.point + gained).toFixed(1)),
            updateAt: Date.now(),
          })
        }
        pointHistory.value = await getPointHistory()
      } else {
        message.warning(getUserErrorMessage(res.data.message, '今日已签到或无法代签'))
      }
    } else {
      message.error(getUserErrorMessage(res.message, '代签失败'))
    }
  } catch (err) {
    message.error(getUserErrorMessage(err, '代签失败'))
  } finally {
    isCheckingInForUser.value = false
  }
}

async function handleOrderUpdated() {
  emit('ordersChanged')
  pointHistory.value = await getPointHistory()
}

async function givePoint() {
  if (addPointCount.value === 0) {
    message.error('积分数量不能为 0')
    return
  }

  const target = pointTarget.value
  if (!target) {
    message.error('无法识别积分目标用户')
    return
  }

  isGivingPoint.value = true
  try {
    const data = await postApiPointGivePoint({
      ...getGivePointParams(target),
      count: addPointCount.value,
      reason: addPointReason.value,
    } as any)

    if (data.code === 200) {
      message.success('积分已更新')
      showAddPointModal.value = false
      const totalPoint =
        typeof data.data?.totalPoint === 'number'
          ? Number(data.data.totalPoint.toFixed(1))
          : Number((props.user.point + addPointCount.value).toFixed(1))
      emit('userUpdated', { point: totalPoint, updateAt: Date.now() })
      addPointCount.value = 0
      addPointReason.value = ''
      pointHistory.value = await getPointHistory()
    } else {
      message.error(formatUserError('调整积分失败', data.message))
    }
  } catch (err) {
    message.error(formatUserError('调整积分失败', err))
  } finally {
    isGivingPoint.value = false
  }
}
</script>

<template>
  <div class="space-y-4 p-4">
    <!-- 用户基本信息 -->
    <Card v-reveal="'section'">
      <CardContent class="p-4 space-y-4">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-3.5 min-w-0">
            <Avatar class="size-12 border border-border shrink-0">
              <AvatarImage
                :src="user.info?.avatar"
                fallback-src="/img/no-face.png"
              />
              <AvatarFallback>{{ user.info?.name?.slice(0, 2) || '用户' }}</AvatarFallback>
            </Avatar>
            <div class="space-y-1 min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-sm font-semibold text-foreground truncate">{{ user.info?.name || '未知用户' }}</span>
                <Badge
                  :variant="user.isAuthed ? 'success' : 'secondary'"
                  size="xs"
                >
                  {{ user.isAuthed ? '已认证' : '未认证' }}
                </Badge>
              </div>
              <div class="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5 font-mono">
                <span v-if="(user.info?.userId ?? 0) > 0">UID: {{ user.info!.userId }}</span>
                <span v-if="user.info?.openId && user.info.openId !== emptyOpenId">开放平台 ID：{{ user.info.openId }}</span>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              class="gap-1.5"
              :loading="isCheckingInForUser"
              :disabled="!canAdjustPoint"
              @click="checkInForUser"
            >
              <CalendarCheck class="size-4" />
              代签
            </Button>
            <Button
              variant="outline"
              class="gap-1.5"
              :disabled="!canAdjustPoint"
              @click="showAddPointModal = true"
            >
              <SquarePlus class="size-4" />
              积分调整
            </Button>
          </div>
        </div>

        <Separator />

        <div class="grid grid-cols-3 gap-3">
          <div>
            <span class="text-xs text-muted-foreground block">当前积分</span>
            <span class="text-lg font-bold font-mono text-foreground mt-0.5 block">
              {{ user.point.toFixed(1) }}
            </span>
          </div>
          <div>
            <span class="text-xs text-muted-foreground block">订单总数</span>
            <span class="text-lg font-bold font-mono text-foreground mt-0.5 block">
              {{ user.orderCount }}
            </span>
          </div>
          <div>
            <span class="text-xs text-muted-foreground block">认证时间</span>
            <span class="text-xs font-medium text-foreground mt-1.5 block">
              {{ user.isAuthed && user.info?.createAt ? formatTime(user.info.createAt) : '--' }}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>

    <!-- 数据标签页 -->
    <Tabs
      default-value="orders"
      class="w-full"
    >
      <TabsList>
        <TabsTrigger value="orders">订单记录 ({{ orders.length }})</TabsTrigger>
        <TabsTrigger value="history">积分流水 ({{ pointHistory.length }})</TabsTrigger>
      </TabsList>

      <TabsContent
        value="orders"
        class="pt-3"
      >
        <MotionContentSwap
          :swap-key="isLoading ? 'loading' : orders.length === 0 ? 'empty' : 'ready'"
          variant="fade"
        >
          <PageSkeleton
            v-if="isLoading"
            variant="rows"
            :count="3"
          />
          <Empty
            v-else-if="orders.length === 0"
            description="暂无订单"
            class="py-8"
          />
          <PointOrderCard
            v-else
            :order="orders"
            type="owner"
            @updated="handleOrderUpdated"
          />
        </MotionContentSwap>
      </TabsContent>

      <TabsContent
        value="history"
        class="pt-3"
      >
        <MotionContentSwap
          :swap-key="isLoading ? 'loading' : !pointHistory.length ? 'empty' : 'ready'"
          variant="fade"
        >
          <PageSkeleton
            v-if="isLoading"
            variant="rows"
            :count="3"
          />
          <Empty
            v-else-if="!pointHistory.length"
            description="暂无积分记录"
            class="py-8"
          />
          <PointHistoryCard
            v-else
            :histories="pointHistory"
          />
        </MotionContentSwap>
      </TabsContent>
    </Tabs>

    <!-- 积分调整弹窗 -->
    <Dialog v-model:open="showAddPointModal">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="text-sm">给予 / 扣除积分 · {{ user.info?.name || '未知用户' }}</DialogTitle>
        </DialogHeader>

        <div class="space-y-3 py-2">
          <FormField
            label="积分数量"
            hint="正数为给予，负数为扣除"
          >
            <NumberField
              v-model="addPointCount"
              placeholder="积分数量"
              class="w-full"
            />
          </FormField>

          <FormField label="备注说明 (可选)">
            <Textarea
              v-model="addPointReason"
              placeholder="请输入调整备注"
              :maxlength="100"
              :rows="3"
            />
          </FormField>
        </div>

        <DialogFooter>
          <Button
            :loading="isGivingPoint"
            :disabled="!canAdjustPoint || !addPointCount || addPointCount === 0"
            @click="givePoint"
          >
            {{ !addPointCount || addPointCount === 0 ? '确定' : addPointCount > 0 ? '确认给予' : '确认扣除' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
