<script setup lang="ts">
import { Film, Pause, Play, Tv, ZoomIn } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import type { ResponsePointGoodModel } from '@/api/client-types'
import {
  GoodsPreviewKind,
  GoodsTypes,
  type ResponseGoodsPreviewModel,
  type ResponsePointOrder2UserModel,
  ServiceFieldType,
  type ShippingAddressInfo,
} from '@/api/generated/model'
import { postApiPointBuy } from '@/api/generated/point/point'
import BiliVideoPreviewDialog from '@/shared/components/BiliVideoPreviewDialog.vue'
import { IMGUR_URL } from '@/shared/config'
import { formatClockTime, usePreviewAudioHub } from '@/shared/media-preview'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { ImagePreview } from '@/shared/ui/image-preview'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Textarea } from '@/shared/ui/textarea'
import { toast } from '@/shared/utils'
import { formatUserError } from '@/shared/utils/userError'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'

import PointGoodsPreviewPlayer from './PointGoodsPreviewPlayer.vue'
import ShippingAddressPicker from './ShippingAddressPicker.vue'
import { evaluateSelection, usePointCart, type BuySubItem } from './usePointCart'

const props = defineProps<{
  /** 直播间主播 ID */
  vId: number
  /** 当前用户在该直播间的积分 */
  currentPoint: number
}>()

const emit = defineEmits<{
  /** 兑换成功后通知父级展示订单并刷新积分与礼物列表 */
  success: [orders: ResponsePointOrder2UserModel[]]
}>()

const useAuth = useBiliAuth()
const cart = usePointCart(props.vId)
const audioHub = usePreviewAudioHub()

const subVideoDialogOpen = ref(false)
const subVideoTarget = ref<ResponseGoodsPreviewModel | null>(null)
const subBiliDialogOpen = ref(false)
const subBiliTarget = ref<ResponseGoodsPreviewModel | null>(null)

function subPreviewPlaybackId(subId: number, idx: number, item: ResponseGoodsPreviewModel) {
  return `exchange-sub-preview:${goods.value?.id ?? 0}:${subId}:${idx}:${item.file?.id ?? item.bvid ?? 'x'}`
}

function isSubAudioPlaying(subId: number, idx: number, item: ResponseGoodsPreviewModel) {
  return (
    item.kind === GoodsPreviewKind.Audio &&
    audioHub.activeId.value === subPreviewPlaybackId(subId, idx, item) &&
    audioHub.isPlaying.value
  )
}

function subPreviewLabel(item: ResponseGoodsPreviewModel, idx: number) {
  if (item.title?.trim()) return item.title.trim()
  if (item.kind === GoodsPreviewKind.Audio) return idx === 0 ? '试听' : `试听 ${idx + 1}`
  if (item.kind === GoodsPreviewKind.Video) return idx === 0 ? '试看' : `试看 ${idx + 1}`
  return idx === 0 ? 'B站试看' : `B站 ${idx + 1}`
}

function handleSubPreviewClick(subId: number, idx: number, item: ResponseGoodsPreviewModel) {
  if (item.kind === GoodsPreviewKind.Audio) {
    if (!item.file?.path) return
    void audioHub.toggle(subPreviewPlaybackId(subId, idx, item), item.file.path)
    return
  }
  audioHub.pause()
  if (item.kind === GoodsPreviewKind.Video) {
    subVideoTarget.value = item
    subVideoDialogOpen.value = true
    return
  }
  if (item.kind === GoodsPreviewKind.Bilibili && item.bvid) {
    subBiliTarget.value = item
    subBiliDialogOpen.value = true
  }
}

const show = defineModel<boolean>('show', { required: true })
const goods = defineModel<ResponsePointGoodModel | undefined>('goods', { required: true })

// --- 状态 ---
const isLoading = ref(false)
const buyCount = ref(1)
const selectedSubItems = ref<BuySubItem[]>([])
const selectedAddress = ref<ShippingAddressInfo>()
const remark = ref('')
const serviceAnswers = ref<Record<string, string | string[] | number | undefined>>({})

const emptyCover = `${IMGUR_URL}None.png?128w_128h_1c`

// --- 基础派生 ---
const hasSubItems = computed(() => (goods.value?.subItems?.length ?? 0) > 0)
const isService = computed(() => goods.value?.type === GoodsTypes.Service)
const isGrantOnly = computed(() => Boolean(goods.value?.grantOnly || goods.value?.setting?.grantOnly))
const serviceConfig = computed(() => (isService.value ? goods.value?.serviceConfig : undefined))
const inCart = computed(() => !!goods.value && !!cart.find(goods.value.id))

const typeLabel = computed(() => {
  switch (goods.value?.type) {
    case GoodsTypes.Physical:
      return '实体礼物'
    case GoodsTypes.Service:
      return '服务'
    default:
      return '虚拟物品'
  }
})

const availableSubs = computed(() => goods.value?.subItems?.filter((s) => s.count == null || s.count > 0) ?? [])
const subCoverGallery = computed(() =>
  (goods.value?.subItems ?? []).map((s) => s.cover?.path).filter((path): path is string => Boolean(path)),
)

function getSubCoverIndex(path?: string | null) {
  if (!path) return 0
  const idx = subCoverGallery.value.indexOf(path)
  return idx >= 0 ? idx : 0
}

/** 头部价格:多款式取区间,单商品取自身价 */
const priceText = computed(() => {
  if (!goods.value) return ''
  if (!hasSubItems.value || !availableSubs.value.length) return String(goods.value.price)
  const prices = availableSubs.value.map((s) => Number(s.price))
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  return min === max ? String(min) : `${min}~${max}`
})

/** 头部库存摘要:与款式列表的实时可选项保持一致 */
const stockText = computed(() => {
  if (!goods.value) return ''
  if (!hasSubItems.value) {
    return goods.value.count === 0 ? '缺货' : goods.value.count ? `余 ${goods.value.count}` : '库存不限'
  }
  if (!availableSubs.value.length) return '缺货'
  if (availableSubs.value.every((s) => s.count == null)) return '库存不限'
  if (availableSubs.value.some((s) => s.count == null)) return '有库存'
  return `余 ${availableSubs.value.reduce((acc, s) => acc + (s.count ?? 0), 0)}`
})

/** 当前选择,加入购物车与直接兑换共用 */
const selection = computed(() =>
  hasSubItems.value
    ? {
        count: selectedSubItems.value.reduce((acc, s) => acc + s.quantity, 0),
        selectedSubItems: selectedSubItems.value,
        remark: remark.value || undefined,
      }
    : { count: buyCount.value, remark: remark.value || undefined },
)

const evaluated = computed(() =>
  goods.value ? evaluateSelection(goods.value, selection.value) : { cost: 0, needAddress: false },
)
const cost = computed(() => evaluated.value.cost)
const needAddress = computed(() => evaluated.value.needAddress)

/** 款式/数量/服务表单错误,不含积分与地址;加入购物车只需此项通过 */
const selectionError = computed(() => {
  const good = goods.value
  if (!good) return ''
  if (isGrantOnly.value) return '仅限定向发放，不可积分兑换'
  if (!good.canPurchase) return good.cannotPurchaseReason || '当前无法兑换'

  if (hasSubItems.value) {
    if (!selectedSubItems.value.length) return '请选择至少一个款式'
    if (isService.value && selectedSubItems.value.length > 1) return '服务兑换仅支持选择 1 种规格'
    const max = good.maxSubItemSelections
    if (!isService.value && max && max > 0 && selectedSubItems.value.length > max) return `最多选择 ${max} 种款式`
    const subMap = new Map((good.subItems ?? []).map((s) => [Number(s.id), s]))
    for (const s of selectedSubItems.value) {
      const sub = subMap.get(Number(s.subItemId))
      if (!sub) return '款式数据异常,请刷新后重试'
      if (sub.count === 0) return `${sub.name} 缺货`
      if (s.quantity < 1 || !Number.isInteger(s.quantity)) return '款式数量必须为正整数'
      if (sub.count != null && s.quantity > sub.count) return `${sub.name} 库存不足`
    }
  } else {
    if (buyCount.value < 1 || !Number.isInteger(buyCount.value)) return '兑换数量必须为正整数'
    if ((good.purchasedCount ?? 0) + buyCount.value > (good.maxBuyCount ?? Number.MAX_VALUE))
      return `超出最大兑换次数限制(${good.maxBuyCount})`
    if (good.count != null && buyCount.value > good.count) return '库存不足'
  }

  const missing = (serviceConfig.value?.fields ?? []).find((field) => {
    const answer = serviceAnswers.value[field.id]
    return field.required && (Array.isArray(answer) ? !answer.length : !String(answer ?? '').trim())
  })
  return missing ? `请填写${missing.label}` : ''
})

const buyError = computed(
  () =>
    selectionError.value ||
    (cost.value > props.currentPoint ? '积分不足' : '') ||
    (needAddress.value && !selectedAddress.value ? '请选择收货地址' : ''),
)

/** 已售 / 已购合并为一行摘要 */
const statusSummary = computed(() => {
  if (!goods.value || isGrantOnly.value) return []
  const list: string[] = []
  if (goods.value.soldCount) list.push(`已售 ${goods.value.soldCount} 次`)
  if (goods.value.hasPurchased) {
    const max = goods.value.maxBuyCount
    list.push(max ? `你已兑换 ${goods.value.purchasedCount}/${max} 次` : `你已兑换 ${goods.value.purchasedCount} 次`)
  }
  return list
})

const rebuyWarning = computed(() =>
  goods.value?.hasPurchased && !goods.value.isAllowRebuy ? '该礼物不允许重复兑换' : '',
)

// --- 款式选择 ---
function isSubItemChecked(id: number) {
  return selectedSubItems.value.some((s) => Number(s.subItemId) === Number(id))
}

function isSubItemDisabled(id: number) {
  const sub = goods.value?.subItems?.find((s) => Number(s.id) === Number(id))
  if (!sub || sub.count === 0) return true
  if (isService.value) return false
  const max = goods.value?.maxSubItemSelections
  if (!max || max <= 0) return false
  return selectedSubItems.value.length >= max && !isSubItemChecked(id)
}

function toggleSubItem(id: number, checked: boolean) {
  const targetId = Number(id)
  if (!checked) {
    selectedSubItems.value = selectedSubItems.value.filter((s) => Number(s.subItemId) !== targetId)
    return
  }
  if (isSubItemDisabled(targetId) || isSubItemChecked(targetId)) return
  if (isService.value) {
    selectedSubItems.value = [{ subItemId: targetId, quantity: 1 }]
    return
  }
  selectedSubItems.value = [...selectedSubItems.value, { subItemId: targetId, quantity: 1 }]
}

function getMultiSelectAnswer(fieldId: string): string[] {
  const raw = serviceAnswers.value[fieldId]
  return Array.isArray(raw) ? raw : []
}

function toggleMultiSelectAnswer(fieldId: string, option: string, checked: boolean) {
  const current = getMultiSelectAnswer(fieldId)
  serviceAnswers.value[fieldId] = checked
    ? current.includes(option)
      ? current
      : [...current, option]
    : current.filter((item) => item !== option)
}

function updateSubItemQuantity(id: number, quantity: number | null) {
  selectedSubItems.value = selectedSubItems.value.map((s) =>
    Number(s.subItemId) === Number(id) ? { ...s, quantity: Number(quantity ?? 1) } : s,
  )
}

function subItemMax(sub: { maxBuyCount?: number | null; count?: number | null }) {
  return Math.min(sub.maxBuyCount ?? 100000, sub.count ?? 100000)
}

function addToCart() {
  const updated = inCart.value
  cart.put({ goodsId: goods.value!.id, ...selection.value })
  toast.success(updated ? '已更新购物车' : '已加入购物车')
  show.value = false
}

async function buyGoods() {
  const good = goods.value!
  isLoading.value = true
  try {
    const data = await postApiPointBuy(
      {
        vId: props.vId,
        goodsId: good.id,
        count: selection.value.count,
        addressId: selectedAddress.value?.id ?? null,
        remark: remark.value,
        selectedSubItems: hasSubItems.value ? selectedSubItems.value : null,
        serviceAnswers: isService.value
          ? Object.fromEntries(
              Object.entries(serviceAnswers.value).map(([id, value]) => [
                id,
                Array.isArray(value) ? value.join('\n') : value == null ? '' : String(value),
              ]),
            )
          : undefined,
      },
      { headers: Object.fromEntries(await useAuth.getBiliAuthHeaders()) },
    )

    if (data.code !== 200) {
      toast.error(formatUserError('兑换失败', data.message))
      return
    }

    // 已直接兑换的礼物从购物车移除,避免重复兑换
    cart.remove(good.id)
    show.value = false
    emit('success', [data.data])
  } catch (error) {
    toast.error(formatUserError('兑换失败', error))
  } finally {
    isLoading.value = false
  }
}

// 打开时按购物车中的选择回填,否则重置；关闭时停止弹窗内试听
watch(show, (visible) => {
  if (!visible) {
    if (
      audioHub.activeId.value?.startsWith(`shop-preview:exchange-${goods.value?.id ?? 0}:`) ||
      audioHub.activeId.value?.startsWith(`exchange-sub-preview:${goods.value?.id ?? 0}:`)
    ) {
      audioHub.stop()
    }
    subVideoDialogOpen.value = false
    subBiliDialogOpen.value = false
    return
  }
  if (!goods.value) return
  const saved = cart.find(goods.value.id)
  buyCount.value = saved?.count ?? 1
  selectedSubItems.value = saved?.selectedSubItems?.map((s) => ({ ...s })) ?? []
  remark.value = saved?.remark ?? ''
  selectedAddress.value = undefined
  serviceAnswers.value = {}
})

onBeforeUnmount(() => {
  if (
    audioHub.activeId.value?.startsWith(`exchange-sub-preview:${goods.value?.id ?? 0}:`)
  ) {
    audioHub.stop()
  }
})

const requestClose = () => {
  if (isLoading.value) return
  show.value = false
}
</script>

<template>
  <Dialog
    v-if="goods"
    :open="show"
    @update:open="!$event && requestClose()"
  >
    <DialogContent class="sm:max-w-2xl max-h-[88vh] flex flex-col p-4 gap-3">
      <!-- 紧凑头部 -->
      <DialogHeader class="pb-2 border-b border-border/60">
        <div class="flex items-start gap-3">
          <ImagePreview
            v-if="goods.cover?.path"
            :src="goods.cover.path"
            :alt="goods.name"
            class="size-14 rounded-lg border-border/80 shrink-0"
          />
          <img
            v-else
            :src="emptyCover"
            class="size-14 rounded-lg object-cover border border-border/80 shrink-0"
            alt="封面"
          />
          <div class="flex-1 min-w-0 flex flex-col gap-1">
            <DialogTitle class="text-sm truncate text-foreground">
              {{ goods.name }}
            </DialogTitle>
            <div class="flex items-center gap-1.5 flex-wrap text-xs">
              <Badge
                v-if="isGrantOnly"
                variant="secondary"
                size="xs"
              >
                仅限定向发放
              </Badge>
              <Badge
                v-else
                variant="default"
                size="xs"
              >
                {{ priceText }} 积分
              </Badge>
              <Badge
                variant="secondary"
                size="xs"
              >
                {{ typeLabel }}
              </Badge>
              <span class="text-muted-foreground text-[11px]">{{ stockText }}</span>
              <span
                v-for="item in statusSummary"
                :key="item"
                class="text-muted-foreground text-[11px]"
              >
                · {{ item }}
              </span>
            </div>
          </div>
        </div>
      </DialogHeader>

      <ScrollArea class="flex-1 min-h-0 pr-4">
        <div class="space-y-3.5 text-xs">
          <Alert
            v-if="isGrantOnly"
            size="sm"
            class="bg-muted/40 border-border/80"
          >
            <AlertDescription>该礼物仅限主播定向发放或上舰自动发放，不支持使用积分自助兑换。</AlertDescription>
          </Alert>
          <Alert
            size="sm"
            variant="warning"
            v-else-if="rebuyWarning"
          >
            <AlertDescription>{{ rebuyWarning }}</AlertDescription>
          </Alert>

          <div
            v-if="goods.description?.trim()"
            class="p-2.5 rounded-lg bg-muted/30 border border-border/60 text-foreground/90 whitespace-pre-wrap break-words leading-relaxed"
          >
            {{ goods.description.trim() }}
          </div>

          <PointGoodsPreviewPlayer
            v-if="goods.previews?.length"
            :previews="goods.previews"
            :scope-key="`exchange-${goods.id}`"
          />

          <template v-if="isService">
            <Alert
              size="sm"
              v-if="serviceConfig?.rules"
              class="bg-muted/40 border-border/80"
            >
              <AlertDescription class="whitespace-pre-wrap leading-relaxed">{{ serviceConfig.rules }}</AlertDescription>
            </Alert>
            <Alert
              size="sm"
              v-if="!isGrantOnly"
              class="bg-muted/30 border-border/60"
            >
              <AlertDescription class="text-muted-foreground">
                提交后进入待接单状态<span v-if="serviceConfig?.estimatedDays"
                  >，预计 {{ serviceConfig.estimatedDays }} 天内完成</span
                >。主播确认接单后会在订单中更新进度。
              </AlertDescription>
            </Alert>
          </template>

          <!-- 服务字段表单 -->
          <div
            v-if="!isGrantOnly && serviceConfig?.fields?.length"
            class="space-y-3 p-3 rounded-lg bg-muted/20 border border-border/60"
          >
            <FormField
              v-for="field in serviceConfig.fields"
              :key="field.id"
              :label="field.label"
              :required="field.required"
            >
              <Select
                v-if="field.type === ServiceFieldType.Select"
                :model-value="(serviceAnswers[field.id] as string) || ''"
                @update:model-value="serviceAnswers[field.id] = String($event)"
              >
                <SelectTrigger>
                  <SelectValue :placeholder="`请选择${field.label}`" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="opt in field.options"
                    :key="opt"
                    :value="opt"
                  >
                    {{ opt }}
                  </SelectItem>
                </SelectContent>
              </Select>

              <div
                v-else-if="field.type === ServiceFieldType.MultiSelect"
                class="flex flex-wrap gap-2.5 pt-1"
              >
                <label
                  v-for="opt in field.options"
                  :key="opt"
                  class="inline-flex items-center gap-1.5 text-xs cursor-pointer select-none"
                >
                  <Checkbox
                    :checked="getMultiSelectAnswer(field.id).includes(opt)"
                    @update:checked="(v) => toggleMultiSelectAnswer(field.id, opt, Boolean(v))"
                  />
                  <span>{{ opt }}</span>
                </label>
              </div>

              <Input
                v-else-if="field.type === ServiceFieldType.Date"
                :model-value="(serviceAnswers[field.id] as string) || ''"
                type="date"
                @update:model-value="serviceAnswers[field.id] = $event"
              />

              <NumberField
                v-else-if="field.type === ServiceFieldType.Number"
                :model-value="serviceAnswers[field.id] == null ? undefined : Number(serviceAnswers[field.id])"
                :show-buttons="false"
                @update:model-value="serviceAnswers[field.id] = $event"
              />

              <Textarea
                v-else-if="field.type === ServiceFieldType.Textarea"
                :model-value="(serviceAnswers[field.id] as string) || ''"
                rows="3"
                :placeholder="`请输入${field.label}`"
                maxlength="2000"
                class="resize-none"
                @update:model-value="serviceAnswers[field.id] = $event"
              />

              <Input
                v-else-if="field.type === ServiceFieldType.Url"
                :model-value="(serviceAnswers[field.id] as string) || ''"
                type="url"
                placeholder="请输入链接"
                maxlength="300"
                @update:model-value="serviceAnswers[field.id] = $event"
              />

              <Input
                v-else
                :model-value="(serviceAnswers[field.id] as string) || ''"
                type="text"
                :placeholder="`请输入${field.label}`"
                maxlength="300"
                @update:model-value="serviceAnswers[field.id] = $event"
              />
            </FormField>
          </div>

          <!-- 款式选择 -->
          <div
            v-if="hasSubItems"
            class="space-y-2"
          >
            <div class="flex-between">
              <span class="font-medium text-foreground text-xs">{{ isGrantOnly ? '包含款式' : isService ? '选择服务规格 *' : '选择款式 *' }}</span>
              <span
                v-if="!isGrantOnly"
                class="text-[11px] text-muted-foreground"
              >
                <template v-if="isService">单选规格</template>
                <template v-else>
                  可多选，价格累计
                  <template v-if="goods.maxSubItemSelections"> （最多选 {{ goods.maxSubItemSelections }} 种） </template>
                </template>
              </span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div
                v-for="sub in goods.subItems ?? []"
                :key="sub.id"
                class="p-2.5 rounded-lg border flex flex-col gap-2 transition select-none"
                :class="
                  isGrantOnly
                    ? 'border-border/80 bg-background'
                    : isSubItemChecked(sub.id)
                      ? 'border-primary bg-primary/5 shadow-2xs cursor-pointer'
                      : isSubItemDisabled(sub.id)
                        ? 'border-border/40 opacity-50 cursor-not-allowed bg-muted/20'
                        : 'border-border/80 hover:bg-muted/30 bg-background cursor-pointer'
                "
                @click="!isGrantOnly && toggleSubItem(sub.id, !isSubItemChecked(sub.id))"
              >
                <div class="flex items-center gap-2 min-w-0">
                  <Checkbox
                    v-if="!isGrantOnly"
                    :checked="isSubItemChecked(sub.id)"
                    :disabled="isSubItemDisabled(sub.id)"
                    @click.stop
                    @update:checked="toggleSubItem(sub.id, $event)"
                  />
                  <ImagePreview
                    v-if="sub.cover?.path"
                    :src="sub.cover.path"
                    :file-id="sub.cover.id"
                    :is-public="true"
                    :alt="sub.name"
                    :gallery="subCoverGallery"
                    :index="getSubCoverIndex(sub.cover.path)"
                    wrapper-class="shrink-0"
                  >
                    <template #default="{ open, thumbSrc, onError }">
                      <button
                        type="button"
                        class="group/subimg relative size-10 rounded overflow-hidden border border-border/60 shrink-0 cursor-zoom-in focus:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                        :aria-label="`放大查看款式 ${sub.name}`"
                        @click.stop="open()"
                      >
                        <img
                          :src="thumbSrc || undefined"
                          class="size-full object-cover transition-transform duration-200 group-hover/subimg:scale-105"
                          :alt="sub.name"
                          referrerpolicy="no-referrer"
                          @error="onError"
                        />
                        <span
                          class="pointer-events-none absolute inset-0 bg-black/0 group-hover/subimg:bg-black/25 transition-colors flex-center opacity-0 group-hover/subimg:opacity-100"
                        >
                          <ZoomIn class="size-3 text-white drop-shadow" />
                        </span>
                      </button>
                    </template>
                  </ImagePreview>
                  <div class="min-w-0 flex flex-col gap-0.5">
                    <div class="flex items-center gap-1.5">
                      <strong class="font-medium text-foreground text-xs truncate">{{ sub.name }}</strong>
                      <Badge
                        v-if="!isGrantOnly"
                        variant="secondary"
                        size="xs"
                        class="font-mono"
                      >
                        {{ sub.price }}分
                      </Badge>
                    </div>
                    <span class="text-[11px] text-muted-foreground truncate">
                      {{ sub.count === 0 ? '缺货' : sub.count != null ? `余 ${sub.count}` : '库存不限' }}
                    </span>
                  </div>
                </div>

                <p
                  v-if="sub.description?.trim()"
                  class="text-[11px] text-muted-foreground whitespace-pre-wrap break-words leading-relaxed m-0"
                >
                  {{ sub.description.trim() }}
                </p>

                <!-- 款式专属试听 / 试看 -->
                <div
                  v-if="sub.previews?.length"
                  class="flex flex-wrap items-center gap-1.5 pt-1"
                  @click.stop
                >
                  <button
                    v-for="(preview, pIdx) in sub.previews"
                    :key="`${sub.id}-${preview.kind}-${preview.file?.id ?? preview.bvid}-${pIdx}`"
                    type="button"
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] transition-colors cursor-pointer max-w-full"
                    :class="
                      isSubAudioPlaying(sub.id, pIdx, preview)
                        ? 'border-primary bg-primary text-primary-foreground font-medium'
                        : 'border-border/80 bg-muted/40 hover:bg-muted text-foreground'
                    "
                    @click="handleSubPreviewClick(sub.id, pIdx, preview)"
                  >
                    <Pause
                      v-if="isSubAudioPlaying(sub.id, pIdx, preview)"
                      class="size-2.5 shrink-0"
                    />
                    <Play
                      v-else-if="preview.kind === GoodsPreviewKind.Audio"
                      class="size-2.5 shrink-0 fill-current"
                    />
                    <Film
                      v-else-if="preview.kind === GoodsPreviewKind.Video"
                      class="size-2.5 shrink-0 text-primary"
                    />
                    <Tv
                      v-else
                      class="size-2.5 shrink-0 text-sky-500"
                    />
                    <span class="truncate max-w-28">{{ subPreviewLabel(preview, pIdx) }}</span>
                    <span
                      v-if="isSubAudioPlaying(sub.id, pIdx, preview)"
                      class="font-mono text-[10px] tabular-nums shrink-0"
                    >
                      {{ formatClockTime(audioHub.currentTime.value) }}
                    </span>
                    <span
                      v-else-if="preview.durationSec"
                      class="font-mono text-[10px] opacity-70 tabular-nums shrink-0"
                    >
                      {{ formatClockTime(preview.durationSec) }}
                    </span>
                  </button>
                </div>

                <div
                  v-if="!isGrantOnly && isSubItemChecked(sub.id) && !isService"
                  class="flex-between gap-2 pt-2 border-t border-primary/15 cursor-default"
                  @click.stop
                >
                  <span class="text-[11px] text-muted-foreground">数量</span>
                  <NumberField
                    :model-value="selectedSubItems.find((s) => s.subItemId === sub.id)?.quantity ?? 1"
                    :min="1"
                    :max="subItemMax(sub)"
                    class="w-28"
                    @update:model-value="updateSubItemQuantity(sub.id, $event)"
                  />
                </div>
              </div>
            </div>
          </div>

          <!-- 单商品数量 -->
          <div
            v-else-if="!isService && !isGrantOnly"
            class="space-y-1.5"
          >
            <div class="flex-between">
              <span class="font-medium text-foreground text-xs">兑换数量 *</span>
              <span class="text-[11px] text-muted-foreground">
                {{
                  goods.hasPurchased
                    ? `已兑换 ${goods.purchasedCount} / ${goods.maxBuyCount ?? '∞'}`
                    : `库存 ${goods.count ?? '无限'} · 限购 ${goods.maxBuyCount ?? '无限'}`
                }}
              </span>
            </div>
            <NumberField
              v-model="buyCount"
              :min="1"
              :max="Math.min((goods.maxBuyCount ?? 100000) - (goods.purchasedCount ?? 0), goods.count ?? 100000)"
              class="w-32"
            />
          </div>

          <ShippingAddressPicker
            v-if="!isGrantOnly && needAddress"
            v-model="selectedAddress"
          />

          <!-- 留言 -->
          <FormField
            v-if="!isGrantOnly"
            label="备注留言 (可选)"
          >
            <Textarea
              v-model="remark"
              rows="2"
              placeholder="如有特殊需求请留言..."
              maxlength="100"
              class="resize-none"
            />
          </FormField>
        </div>
      </ScrollArea>

      <DialogFooter class="pt-2 border-t border-border/60 flex flex-wrap items-center justify-between gap-2 sm:justify-between">
        <template v-if="isGrantOnly">
          <span class="text-xs text-muted-foreground">仅限定向发放 · 不可积分兑换</span>
          <Button
            variant="outline"
            @click="requestClose"
          >
            关闭
          </Button>
        </template>
        <template v-else>
          <div class="flex items-baseline gap-1 text-xs">
            <span class="text-muted-foreground">总计</span>
            <strong class="text-primary font-mono text-base font-semibold">{{ cost }}</strong>
            <span class="text-muted-foreground">积分 · 持有 {{ currentPoint >= 0 ? currentPoint : '--' }}</span>
          </div>

          <div class="flex items-center gap-2">
            <Button
              variant="outline"
              :disabled="isLoading"
              @click="requestClose"
            >
              取消
            </Button>
            <Button
              v-if="!isService"
              variant="secondary"
              :disabled="!!selectionError || isLoading"
              @click="addToCart"
            >
              {{ inCart ? '更新购物车' : '加入购物车' }}
            </Button>

            <Popconfirm
              title="确认兑换"
              positive-text="确认"
              negative-text="取消"
              :disabled="!!buyError || isLoading"
              @positive-click="buyGoods"
            >
              <template #trigger>
                <Button :disabled="!!buyError || isLoading"> 确认兑换 </Button>
              </template>
              确定要花费 {{ cost }} 积分兑换 "{{ goods.name }}" 吗？
            </Popconfirm>
          </div>
        </template>
      </DialogFooter>

      <p
        v-if="!isGrantOnly && buyError"
        class="text-destructive text-xs text-right -mt-1 m-0"
      >
        {{ buyError }}
      </p>
    </DialogContent>
  </Dialog>

  <Dialog v-model:open="subVideoDialogOpen">
    <DialogContent class="sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle class="text-sm truncate">
          {{ subVideoTarget?.title || '款式试看' }}
        </DialogTitle>
      </DialogHeader>
      <video
        v-if="subVideoDialogOpen && subVideoTarget?.file?.path"
        :src="subVideoTarget.file.path"
        controls
        autoplay
        playsinline
        controlsList="nodownload"
        class="w-full max-h-[65vh] rounded-lg bg-black"
      />
    </DialogContent>
  </Dialog>

  <BiliVideoPreviewDialog
    v-model:open="subBiliDialogOpen"
    :bvid="subBiliTarget?.bvid ?? ''"
    :title="subBiliTarget?.title ?? undefined"
    :page="subBiliTarget?.page ?? 1"
    :start-time="subBiliTarget?.startTime ?? null"
  />
</template>
