<script setup lang="ts">
import { Pencil as Edit24Regular, Trash2 as Delete24Regular, X } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import type { ResponsePointGoodModel } from '@/api/client-types'
import type { ResponsePointOrder2UserModel, ShippingAddressInfo } from '@/api/generated/model'
import { postApiPointBuyBatch } from '@/api/generated/point/point'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import { IMGUR_URL } from '@/shared/config'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Empty } from '@/shared/ui/empty'
import { ImagePreview } from '@/shared/ui/image-preview'
import { NumberField } from '@/shared/ui/number-field'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/shared/ui/sheet'
import { toast } from '@/shared/utils'
import { formatUserError } from '@/shared/utils/userError'

import ShippingAddressPicker from './ShippingAddressPicker.vue'
import { evaluateSelection, usePointCart, type PointCartItem } from './usePointCart'

const props = defineProps<{
  vId: number
  currentPoint: number
  /** 当前礼物列表,购物车条目以此为准校验 */
  goods: ResponsePointGoodModel[]
}>()

const emit = defineEmits<{
  /** 多款式礼物需回到兑换弹窗修改 */
  edit: [goods: ResponsePointGoodModel]
  success: [orders: ResponsePointOrder2UserModel[]]
}>()

const show = defineModel<boolean>('show', { required: true })

const useAuth = useBiliAuth()
const cart = usePointCart(props.vId)
const isLoading = ref(false)
const selectedAddress = ref<ShippingAddressInfo>()
const checkedGoodsIds = ref<number[]>([])
const emptyCover = `${IMGUR_URL}None.png?100w_100h_1c`

function simpleMax(good: ResponsePointGoodModel) {
  return Math.min((good.maxBuyCount ?? 100000) - (good.purchasedCount ?? 0), good.count ?? 100000)
}

function subMax(sub: { maxBuyCount?: number | null; count?: number | null }) {
  return Math.min(sub.maxBuyCount ?? 100000, sub.count ?? 100000)
}

function isGrantOnlyGood(good: ResponsePointGoodModel | undefined): boolean {
  return Boolean(good?.grantOnly || good?.setting?.grantOnly)
}

/** 礼物信息可能在加入后变化,结算前逐项按最新数据校验 */
function lineError(item: PointCartItem, good: ResponsePointGoodModel | undefined) {
  if (!good) return '礼物已下架或不存在'
  if (isGrantOnlyGood(good)) return '仅限定向发放，不可积分兑换'
  if (!good.canPurchase) return good.cannotPurchaseReason || '当前无法兑换'
  if (!item.selectedSubItems?.length) return item.count > simpleMax(good) ? '超出库存或限购' : ''
  const subMap = new Map((good.subItems ?? []).map((s) => [Number(s.id), s]))
  const invalid = item.selectedSubItems.find((s) => {
    const sub = subMap.get(Number(s.subItemId))
    return !sub || (sub.count != null && s.quantity > sub.count)
  })
  return invalid ? '所选款式已变更或库存不足' : ''
}

const goodsMap = computed(() => new Map(props.goods.map((g) => [g.id, g])))

const lines = computed(() =>
  cart.items.value.map((item) => {
    const good = goodsMap.value.get(item.goodsId)
    const subMap = new Map((good?.subItems ?? []).map((s) => [Number(s.id), s]))
    return {
      item,
      good,
      isGrantOnly: isGrantOnlyGood(good),
      error: lineError(item, good),
      ...(good && !isGrantOnlyGood(good) ? evaluateSelection(good, item) : { cost: 0, needAddress: false }),
      subEntries: (item.selectedSubItems ?? []).map((s) => {
        const meta = subMap.get(Number(s.subItemId))
        return {
          subItemId: s.subItemId,
          quantity: s.quantity,
          name: meta?.name ?? '未知款式',
          max: meta ? Math.max(subMax(meta), 1) : 1,
        }
      }),
    }
  }),
)

// 打开抽屉或商品/校验状态变动时，同步有效勾选并自动剔除失效商品，避免阻塞正常商品结算
watch(
  [show, () => lines.value.map((l) => `${l.item.goodsId}:${l.error ? 'err' : 'ok'}`).join(',')],
  ([opened], [prevOpened]) => {
    const validIds = new Set(lines.value.filter((l) => !l.error).map((l) => l.item.goodsId))
    if (opened && !prevOpened && checkedGoodsIds.value.length === 0) {
      checkedGoodsIds.value = Array.from(validIds)
      return
    }
    const filtered = checkedGoodsIds.value.filter((id) => validIds.has(id))
    // 抽屉未打开时新加入的无错条目自动勾选
    if (!opened) {
      for (const id of validIds) {
        if (!filtered.includes(id)) filtered.push(id)
      }
    }
    checkedGoodsIds.value = filtered
  },
  { immediate: true },
)

const selectedLines = computed(() => lines.value.filter((l) => checkedGoodsIds.value.includes(l.item.goodsId)))
const selectableLines = computed(() => lines.value.filter((l) => !l.error))
const allChecked = computed(
  () => selectableLines.value.length > 0 && selectableLines.value.every((l) => checkedGoodsIds.value.includes(l.item.goodsId)),
)

function toggleLineChecked(goodsId: number, checked: boolean) {
  if (checked) {
    if (!checkedGoodsIds.value.includes(goodsId)) checkedGoodsIds.value = [...checkedGoodsIds.value, goodsId]
  } else {
    checkedGoodsIds.value = checkedGoodsIds.value.filter((id) => id !== goodsId)
  }
}

function toggleSelectAll(checked: boolean) {
  checkedGoodsIds.value = checked ? selectableLines.value.map((l) => l.item.goodsId) : []
}

const total = computed(() => Number(selectedLines.value.reduce((acc, l) => acc + l.cost, 0).toFixed(2)))
const needAddress = computed(() => selectedLines.value.some((l) => l.needAddress))

const checkoutError = computed(() => {
  if (!lines.value.length) return '购物车是空的'
  if (!selectedLines.value.length) return '请勾选要结算的礼物'
  if (selectedLines.value.some((l) => l.error)) return '所选礼物存在异常，请取消勾选或移除'
  if (total.value > props.currentPoint) return `积分不足(需要${total.value}, 当前${props.currentPoint})`
  if (needAddress.value && !selectedAddress.value) return '请选择收货地址'
  return ''
})

function updateCount(item: PointCartItem, count: number | null) {
  cart.put({ ...item, count: Math.max(1, Number(count ?? 1)) })
}

function updateSubQuantity(item: PointCartItem, subItemId: number, quantity: number | null) {
  const nextSubs = (item.selectedSubItems ?? []).map((s) =>
    Number(s.subItemId) === Number(subItemId) ? { ...s, quantity: Math.max(1, Number(quantity ?? 1)) } : s,
  )
  cart.put({
    ...item,
    selectedSubItems: nextSubs,
    count: nextSubs.reduce((acc, s) => acc + s.quantity, 0),
  })
}

function removeSubItem(item: PointCartItem, subItemId: number) {
  const nextSubs = (item.selectedSubItems ?? []).filter((s) => Number(s.subItemId) !== Number(subItemId))
  if (nextSubs.length === 0) {
    cart.remove(item.goodsId)
    return
  }
  cart.put({
    ...item,
    selectedSubItems: nextSubs,
    count: nextSubs.reduce((acc, s) => acc + s.quantity, 0),
  })
}

async function checkout() {
  if (checkoutError.value || isLoading.value) return
  isLoading.value = true
  const toCheckout = selectedLines.value.map((l) => l.item)
  try {
    const data = await postApiPointBuyBatch(
      {
        vId: props.vId,
        items: toCheckout.map((i) => ({
          goodsId: i.goodsId,
          count: i.count,
          selectedSubItems: i.selectedSubItems,
          remark: i.remark,
        })),
        addressId: needAddress.value ? selectedAddress.value?.id : undefined,
      },
      { headers: Object.fromEntries(await useAuth.getBiliAuthHeaders()) },
    )

    if (data.code !== 200) {
      toast.error(formatUserError('兑换失败', data.message))
      return
    }

    const boughtIds = new Set(toCheckout.map((i) => i.goodsId))
    for (const id of boughtIds) cart.remove(id)
    checkedGoodsIds.value = checkedGoodsIds.value.filter((id) => !boughtIds.has(id))
    show.value = false
    emit('success', data.data)
  } catch (error) {
    toast.error(formatUserError('兑换失败', error))
  } finally {
    isLoading.value = false
  }
}
</script>
<template>
  <Sheet v-model:open="show">
    <SheetContent class="w-full sm:max-w-md flex flex-col p-4 gap-3">
      <SheetHeader class="pb-2 border-b border-border/60">
        <div class="flex-between pr-6">
          <SheetTitle class="text-sm">购物车 ({{ lines.length }})</SheetTitle>
          <label
            v-if="selectableLines.length > 0"
            class="inline-flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none"
          >
            <Checkbox
              :checked="allChecked"
              @update:checked="(v) => toggleSelectAll(Boolean(v))"
            />
            <span>全选可用</span>
          </label>
        </div>
      </SheetHeader>

      <Empty
        v-if="!lines.length"
        description="购物车是空的，去挑选礼物吧"
        class="py-12"
      />

      <ScrollArea
        v-else
        class="flex-1 min-h-0 pr-3"
      >
        <div class="space-y-2 text-xs">
          <div
            v-for="line in lines"
            :key="line.item.goodsId"
            class="p-2.5 rounded-lg border flex gap-2"
            :class="line.error ? 'border-destructive/50 bg-destructive/5' : 'border-border/80'"
          >
            <div class="pt-0.5 shrink-0">
              <Checkbox
                :checked="checkedGoodsIds.includes(line.item.goodsId)"
                :disabled="Boolean(line.error)"
                @update:checked="(v) => toggleLineChecked(line.item.goodsId, Boolean(v))"
              />
            </div>
            <ImagePreview
              v-if="line.good?.cover?.path"
              :src="line.good.cover.path"
              :alt="line.good?.name || '礼物封面'"
              class="size-12 rounded border-border/60 shrink-0"
            />
            <img
              v-else
              :src="emptyCover"
              class="size-12 rounded object-cover border border-border/60 shrink-0"
              alt=""
            />
            <div class="flex-1 min-w-0 flex flex-col gap-1.5">
              <div class="flex-between gap-2">
                <strong class="font-medium text-foreground truncate">{{ line.good?.name ?? '未知礼物' }}</strong>
                <span
                  v-if="!line.isGrantOnly"
                  class="font-mono text-primary shrink-0"
                >
                  {{ line.cost }} 分
                </span>
              </div>

              <!-- 多款式行内调量与移除 -->
              <div
                v-if="line.subEntries.length > 0"
                class="space-y-1.5 pt-0.5"
              >
                <div
                  v-for="sub in line.subEntries"
                  :key="sub.subItemId"
                  class="flex items-center justify-between gap-1.5 bg-muted/35 rounded px-2 py-1"
                >
                  <span class="truncate text-foreground/90 text-[11px]">{{ sub.name }}</span>
                  <div class="flex items-center gap-1 shrink-0">
                    <NumberField
                      :model-value="sub.quantity"
                      :min="1"
                      :max="sub.max"
                      class="w-24"
                      @update:model-value="updateSubQuantity(line.item, sub.subItemId, $event)"
                    />
                    <Button
                      variant="ghost"
                      size="xs"
                      class="text-muted-foreground hover:text-destructive px-1"
                      aria-label="移除该款式"
                      @click="removeSubItem(line.item, sub.subItemId)"
                    >
                      <X class="size-3" />
                    </Button>
                  </div>
                </div>
              </div>

              <p
                v-if="line.item.remark"
                class="text-muted-foreground truncate m-0"
              >
                备注: {{ line.item.remark }}
              </p>
              <p
                v-if="line.error"
                class="text-destructive m-0"
              >
                {{ line.error }}
              </p>

              <div class="flex items-center justify-end gap-1.5 mt-auto">
                <NumberField
                  v-if="line.good && !line.isGrantOnly && !line.item.selectedSubItems?.length"
                  :model-value="line.item.count"
                  :min="1"
                  :max="Math.max(simpleMax(line.good), 1)"
                  class="w-28"
                  @update:model-value="updateCount(line.item, $event)"
                />
                <Button
                  v-if="line.good && !line.isGrantOnly"
                  variant="ghost"
                  size="xs"
                  aria-label="修改"
                  @click="emit('edit', line.good)"
                >
                  <component
                    :is="Edit24Regular"
                    class="size-3.5"
                  />
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  class="text-muted-foreground hover:text-destructive"
                  aria-label="移除"
                  @click="cart.remove(line.item.goodsId)"
                >
                  <component
                    :is="Delete24Regular"
                    class="size-3.5"
                  />
                </Button>
              </div>
            </div>
          </div>

          <ShippingAddressPicker
            v-if="needAddress"
            v-model="selectedAddress"
          />
        </div>
      </ScrollArea>

      <SheetFooter class="pt-2 border-t border-border/60 flex-col gap-2 sm:flex-col">
        <div class="flex items-baseline justify-between text-xs">
          <span class="text-muted-foreground">
            已选 {{ selectedLines.length }} 件 · 合计
            <strong class="text-primary font-mono text-base font-semibold">{{ total }}</strong> 积分
          </span>
          <span class="text-muted-foreground">持有 {{ currentPoint >= 0 ? currentPoint : '--' }}</span>
        </div>
        <p
          v-if="checkoutError && lines.length"
          class="text-destructive text-xs m-0"
        >
          {{ checkoutError }}
        </p>
        <div class="flex items-center justify-end gap-2">
          <Popconfirm
            title="清空购物车"
            positive-text="清空"
            negative-text="取消"
            :disabled="!lines.length || isLoading"
            @positive-click="cart.clear()"
          >
            <template #trigger>
              <Button
                variant="outline"
                :disabled="!lines.length || isLoading"
              >
                清空
              </Button>
            </template>
            确定清空购物车吗？
          </Popconfirm>
          <Popconfirm
            title="确认兑换"
            positive-text="确认"
            negative-text="取消"
            :disabled="!!checkoutError || isLoading"
            @positive-click="checkout"
          >
            <template #trigger>
              <Button :disabled="!!checkoutError || isLoading">结算 ({{ selectedLines.length }})</Button>
            </template>
            确定要花费 {{ total }} 积分兑换已选的 {{ selectedLines.length }} 个礼物吗？任一礼物失败将整单取消。
          </Popconfirm>
        </div>
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>
