<script setup lang="ts">
import { ArrowDown, ArrowUp, Info, Plus, Trash2 } from 'lucide-vue-next'
import { ref } from 'vue'

import type { UploadPointGoodsModel } from '@/api/client-types'
import {
  GoodsTypes,
  GuardLevel,
  type ResponseGoodsPreviewModel,
  type TempSubPointGoodsModel,
  VirtualKeySelectionMode,
  type VirtualKeyUsageRecord,
} from '@/api/generated/model'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/shared/ui/accordion'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { ImageUpload, type UploadImageItem } from '@/shared/ui/image-upload'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Tag } from '@/shared/ui/tag'
import { Textarea } from '@/shared/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { KEY_SELECTION_MODE_HINTS } from './goodsFieldHints'
import GoodsHintList from './GoodsHintList.vue'
import GoodsInfoTooltip from './GoodsInfoTooltip.vue'
import GoodsPreviewSection from './GoodsPreviewSection.vue'
import { nextTempSubItemId, type SubItemsSortMode } from './goodsFormHelpers'

const props = defineProps<{
  subItemConsumedKeys?: Record<number, VirtualKeyUsageRecord[]>
}>()

const goods = defineModel<UploadPointGoodsModel>('goods', { required: true })
const subItemCoverFiles = defineModel<Record<number, UploadImageItem[]>>('subItemCoverFiles', { required: true })
const subItemPreviews = defineModel<Record<number, ResponseGoodsPreviewModel[]>>('subItemPreviews', { required: true })

const subKeyInputMap = ref<Record<number, string>>({})

const guardLevelOptions = [
  { label: '无限制', value: GuardLevel.None },
  { label: '舰长及以上', value: GuardLevel.Jianzhang },
  { label: '提督及以上', value: GuardLevel.Tidu },
  { label: '仅限总督', value: GuardLevel.Zongdu },
]

function toggleSubVirtualKeyPool(sub: TempSubPointGoodsModel, custom: boolean) {
  if (!custom) {
    sub.keySelectionMode = undefined
    sub.virtualKeys = undefined
  } else {
    sub.keySelectionMode = VirtualKeySelectionMode.Random
    sub.virtualKeys = sub.virtualKeys ?? []
  }
}

function addSubVirtualKeys(sub: TempSubPointGoodsModel) {
  if (sub.id == null) return
  const raw = subKeyInputMap.value[sub.id] ?? ''
  const parts = raw
    .split(/\r?\n/)
    .map((k) => k.trim())
    .filter(Boolean)
  if (!parts.length) return
  const merged = [...(sub.virtualKeys ?? [])]
  for (const k of parts) {
    if (!merged.includes(k)) merged.push(k)
  }
  sub.virtualKeys = merged
  subKeyInputMap.value[sub.id] = ''
}

function removeSubVirtualKey(sub: TempSubPointGoodsModel, key: string) {
  sub.virtualKeys = (sub.virtualKeys ?? []).filter((k) => k !== key)
}

function getSubConsumedKeyCount(subId?: number | null) {
  if (subId == null) return 0
  return props.subItemConsumedKeys?.[subId]?.length ?? 0
}

function toggleSubGuardOverride(sub: TempSubPointGoodsModel, inherit: boolean) {
  if (inherit) {
    sub.setting = undefined
  } else {
    sub.setting = {
      allowGuardLevel: goods.value.setting?.allowGuardLevel ?? GuardLevel.None,
      allowGuardFreeMinLevel: GuardLevel.None,
      grantOnly: false,
      showGrantOnlyInShop: false,
    }
  }
}

const sortSelectValue = ref<SubItemsSortMode | ''>('')

const subItemsSortOptions: { label: string; value: SubItemsSortMode }[] = [
  { label: '按名称排序', value: 'name' },
  { label: '按价格排序', value: 'price' },
  { label: '按库存排序', value: 'stock' },
]

function applySubItemsSort(mode: SubItemsSortMode) {
  const list = [...(goods.value.subItems ?? [])]
  if (mode === 'name') {
    list.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'zh-CN'))
  } else if (mode === 'price') {
    list.sort((a, b) => (a.price ?? 0) - (b.price ?? 0))
  } else if (mode === 'stock') {
    list.sort((a, b) => (a.stock ?? Number.MAX_SAFE_INTEGER) - (b.stock ?? Number.MAX_SAFE_INTEGER))
  }
  goods.value.subItems = list
  sortSelectValue.value = ''
}

function addSubItem() {
  const tempId = nextTempSubItemId()
  const list = goods.value.subItems ?? []
  list.push({
    id: tempId,
    name: '',
    price: goods.value.price ?? 100,
    stock: undefined,
    description: undefined,
    isAllowRebuy: undefined,
    maxBuyCount: undefined,
  })
  goods.value.subItems = list
  subItemCoverFiles.value[tempId] = []
  subItemPreviews.value[tempId] = []
}

function removeSubItem(subId: number | null | undefined) {
  const list = goods.value.subItems
  if (!list) return
  const idx = list.findIndex((s) => s.id === subId)
  if (idx !== -1) list.splice(idx, 1)
  if (subId != null) {
    delete subItemCoverFiles.value[subId]
    delete subItemPreviews.value[subId]
  }
}

function getSubPreviews(subId: number): ResponseGoodsPreviewModel[] {
  return subItemPreviews.value[subId] ?? []
}

function setSubPreviews(subId: number, items: ResponseGoodsPreviewModel[]) {
  subItemPreviews.value = {
    ...subItemPreviews.value,
    [subId]: items,
  }
}

function moveSubItem(subId: number | null | undefined, direction: -1 | 1) {
  const list = goods.value.subItems
  if (!list) return
  const idx = list.findIndex((s) => s.id === subId)
  const target = idx + direction
  if (idx < 0 || target < 0 || target >= list.length) return
  const [item] = list.splice(idx, 1)
  list.splice(target, 0, item)
}

function getSubItemIndex(sub: TempSubPointGoodsModel): number {
  const idx = goods.value.subItems?.findIndex((s) => s.id === sub.id) ?? -1
  return idx >= 0 ? idx + 1 : 0
}

function updateSubItemInheritFlag(
  sub: TempSubPointGoodsModel,
  field: 'isAllowRebuy' | 'maxBuyCount',
  inherit: boolean,
) {
  if (field === 'isAllowRebuy') {
    sub.isAllowRebuy = inherit ? undefined : true
  } else {
    sub.maxBuyCount = inherit ? undefined : 1
  }
}
</script>

<template>
  <div class="space-y-3">
    <Alert
      variant="info"
      size="sm"
    >
      <Info class="size-4" />
      <AlertDescription>
        前台兑换时观众可选择具体款式；款式价格为最终兑换价，库存按款式独立计算，未单独配置的属性沿用主商品。
      </AlertDescription>
    </Alert>

    <div class="flex-between flex-wrap gap-2 pb-2 border-b border-border/60">
      <div class="flex flex-wrap items-center gap-3">
        <div class="flex items-center gap-2">
          <span class="text-xs text-muted-foreground whitespace-nowrap">单次最多可选:</span>
          <NumberField
            :model-value="goods.maxSubItemSelections ?? 0"
            :min="0"
            class="w-24"
            @update:model-value="goods.maxSubItemSelections = $event ?? 0"
          />
          <span class="text-xs text-muted-foreground">种 (0为不限)</span>
          <GoodsInfoTooltip
            label="单次最多可选说明"
            content="限制观众单次兑换最多可同时勾选几种款式；填 0 表示不限制"
            content-class="max-w-[280px] leading-relaxed"
          />
        </div>

        <Select
          :model-value="sortSelectValue"
          @update:model-value="(val) => val && applySubItemsSort(val as SubItemsSortMode)"
        >
          <SelectTrigger class="w-32">
            <SelectValue placeholder="一键排序..." />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="opt in subItemsSortOptions"
              :key="opt.value"
              :value="opt.value"
            >
              {{ opt.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Button
        type="button"
        variant="outline"
        @click="addSubItem"
      >
        <Plus class="size-3.5 mr-1" />
        添加款式
      </Button>
    </div>

    <Empty
      v-if="!goods.subItems?.length"
      description="暂无款式，可按需添加多款式规格"
      class="py-6"
    />

    <div
      v-else
      class="space-y-3"
    >
      <Card
        v-for="sub in goods.subItems"
        :key="sub.id ?? sub.name"
        class="bg-muted/20"
      >
        <CardContent class="p-3 space-y-3">
          <div class="flex-between gap-2">
            <span class="text-xs font-semibold text-primary">款式 #{{ getSubItemIndex(sub) }}</span>
            <div class="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                :disabled="getSubItemIndex(sub) <= 1"
                @click="moveSubItem(sub.id, -1)"
              >
                <ArrowUp class="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                :disabled="getSubItemIndex(sub) >= (goods.subItems?.length ?? 0)"
                @click="moveSubItem(sub.id, 1)"
              >
                <ArrowDown class="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                class="text-destructive"
                @click="removeSubItem(sub.id)"
              >
                <Trash2 class="size-3.5 mr-1" />
                删除
              </Button>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div :id="`sub-name-${sub.id}`">
              <FormField
                label="款式名称"
                required
                v-model="sub.name"
                placeholder="如: 粉色 / 大号"
                :maxlength="100"
              />
            </div>
            <div :id="`sub-price-${sub.id}`">
              <FormField
                label="所需积分"
                required
              >
                <NumberField
                  :model-value="sub.price ?? 0"
                  :min="0"
                  @update:model-value="sub.price = $event ?? 0"
                />
              </FormField>
            </div>
            <div :id="`sub-stock-${sub.id}`">
              <FormField label="款式库存">
                <div class="flex items-center gap-2 min-h-8">
                  <div class="flex items-center gap-1.5 shrink-0">
                    <Checkbox
                      :id="`sub-unlimited-${sub.id}`"
                      :checked="sub.stock == null"
                      @update:checked="(v) => (sub.stock = v ? undefined : 10)"
                    />
                    <label
                      :for="`sub-unlimited-${sub.id}`"
                      class="text-xs cursor-pointer"
                    >
                      不限
                    </label>
                  </div>
                  <NumberField
                    v-if="sub.stock != null"
                    :model-value="sub.stock ?? 0"
                    :min="0"
                    class="flex-1"
                    @update:model-value="sub.stock = $event ?? 0"
                  />
                </div>
              </FormField>
            </div>
          </div>

          <Accordion
            type="single"
            collapsible
            class="border-t pt-1"
          >
            <AccordionItem
              value="override"
              class="border-b-0"
            >
              <AccordionTrigger class="py-2 text-xs text-muted-foreground hover:no-underline">
                <div class="flex items-center gap-2">
                  <span>独立属性与试听预览 (可选，默认沿用主商品配置)</span>
                  <Badge
                    v-if="sub.id != null && getSubPreviews(sub.id).length"
                    variant="secondary"
                    size="xs"
                  >
                    {{ getSubPreviews(sub.id).length }} 个预览
                  </Badge>
                </div>
              </AccordionTrigger>
              <AccordionContent class="pt-2 space-y-3">
                <FormField
                  v-if="sub.id != null"
                  label="款式试听 / 试看预览"
                  extra="独立于主商品，最多 3 个（支持音频、视频或 B 站链接）"
                >
                  <GoodsPreviewSection
                    :model-value="getSubPreviews(sub.id)"
                    :max-count="3"
                    :compact="true"
                    :owner-key="`sub-${sub.id}`"
                    @update:model-value="setSubPreviews(sub.id, $event)"
                  />
                </FormField>

                <FormField
                  v-if="sub.id != null"
                  label="款式封面"
                >
                  <ImageUpload
                    v-model="subItemCoverFiles[sub.id]"
                    :max-files="1"
                    accept="image/*"
                    size="xs"
                  />
                </FormField>

                <FormField
                  label="款式描述"
                  type="textarea"
                  v-model="sub.description"
                  placeholder="留空则沿用主商品描述"
                  :maxlength="500"
                  :rows="2"
                />

                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <FormField label="允许重购">
                    <div class="flex flex-wrap items-center gap-3 min-h-8">
                      <div class="flex items-center gap-1.5">
                        <Checkbox
                          :id="`sub-rebuy-inherit-${sub.id}`"
                          :checked="sub.isAllowRebuy == null"
                          @update:checked="(v) => updateSubItemInheritFlag(sub, 'isAllowRebuy', Boolean(v))"
                        />
                        <label
                          :for="`sub-rebuy-inherit-${sub.id}`"
                          class="text-xs cursor-pointer"
                        >
                          沿用主商品
                        </label>
                      </div>
                      <div
                        v-if="sub.isAllowRebuy != null"
                        class="flex items-center gap-1.5"
                      >
                        <Checkbox
                          :id="`sub-rebuy-val-${sub.id}`"
                          :checked="Boolean(sub.isAllowRebuy)"
                          @update:checked="(v) => (sub.isAllowRebuy = Boolean(v))"
                        />
                        <label
                          :for="`sub-rebuy-val-${sub.id}`"
                          class="text-xs cursor-pointer"
                        >
                          允许重复兑换
                        </label>
                      </div>
                    </div>
                  </FormField>

                  <div :id="`sub-max-buy-${sub.id}`">
                    <FormField label="单人限购数">
                      <div class="flex items-center gap-2 min-h-8">
                        <div class="flex items-center gap-1.5 shrink-0">
                          <Checkbox
                            :id="`sub-max-inherit-${sub.id}`"
                            :checked="sub.maxBuyCount == null"
                            @update:checked="(v) => updateSubItemInheritFlag(sub, 'maxBuyCount', Boolean(v))"
                          />
                          <label
                            :for="`sub-max-inherit-${sub.id}`"
                            class="text-xs cursor-pointer"
                          >
                            沿用主商品
                          </label>
                        </div>
                        <NumberField
                          v-if="sub.maxBuyCount != null"
                          :model-value="sub.maxBuyCount ?? 1"
                          :min="1"
                          class="flex-1"
                          @update:model-value="sub.maxBuyCount = $event ?? 1"
                        />
                      </div>
                    </FormField>
                  </div>
                </div>

                <!-- 独立虚拟交付内容与卡密库 -->
                <template v-if="goods.type === GoodsTypes.Virtual">
                  <FormField
                    label="款式独立交付内容"
                    hint="留空则沿用主商品交付内容，支持 {key} 占位符"
                  >
                    <Textarea
                      :model-value="sub.content ?? ''"
                      placeholder="留空沿用主商品内容（可为该款式填写独立网盘链接或模板）"
                      :maxlength="500"
                      rows="2"
                      @update:model-value="sub.content = String($event) || undefined"
                    />
                  </FormField>

                  <FormField label="款式独立卡密池">
                    <template #hint>
                      <GoodsHintList
                        intro="勾选后仅对当前款式生效，不勾选则沿用主商品卡密池。"
                        :items="KEY_SELECTION_MODE_HINTS"
                      />
                    </template>
                    <div class="space-y-2">
                      <div class="flex items-center gap-2 flex-wrap">
                        <Checkbox
                          :id="`sub-key-custom-${sub.id}`"
                          :checked="sub.keySelectionMode != null"
                          @update:checked="(v) => toggleSubVirtualKeyPool(sub, Boolean(v))"
                        />
                        <label
                          :for="`sub-key-custom-${sub.id}`"
                          class="text-xs cursor-pointer"
                        >
                          为此款式配置独立卡密池（不勾选则沿用主商品卡密）
                        </label>
                        <Badge
                          v-if="getSubConsumedKeyCount(sub.id) > 0"
                          variant="outline"
                          size="xs"
                          class="font-mono"
                        >
                          已发放 {{ getSubConsumedKeyCount(sub.id) }}
                        </Badge>
                      </div>

                      <template v-if="sub.keySelectionMode != null">
                        <ToggleGroup
                          type="single"
                          :model-value="String(sub.keySelectionMode)"
                          @update:model-value="
                            (val) => val !== undefined && (sub.keySelectionMode = Number(val) as VirtualKeySelectionMode)
                          "
                        >
                          <ToggleGroupItem :value="String(VirtualKeySelectionMode.None)">不使用密钥</ToggleGroupItem>
                          <ToggleGroupItem :value="String(VirtualKeySelectionMode.Random)">随机分配</ToggleGroupItem>
                          <ToggleGroupItem :value="String(VirtualKeySelectionMode.Sequential)">顺序分配</ToggleGroupItem>
                        </ToggleGroup>

                        <div
                          v-if="sub.keySelectionMode !== VirtualKeySelectionMode.None && sub.id != null"
                          class="space-y-2"
                        >
                          <div class="flex items-start gap-2">
                            <Textarea
                              v-model="subKeyInputMap[sub.id]"
                              placeholder="每行输入一个独立卡密"
                              rows="2"
                              class="flex-1"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              :disabled="!(subKeyInputMap[sub.id] ?? '').trim()"
                              @click="addSubVirtualKeys(sub)"
                            >
                              添加
                            </Button>
                          </div>
                          <div
                            v-if="sub.virtualKeys?.length"
                            class="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto scrollbar-thin p-1"
                          >
                            <Tag
                              v-for="key in sub.virtualKeys"
                              :key="key"
                              type="info"
                              closable
                              @close="removeSubVirtualKey(sub, key)"
                            >
                              {{ key }}
                            </Tag>
                          </div>
                        </div>
                      </template>
                    </div>
                  </FormField>
                </template>

                <!-- 独立站外收集链接（实物商品） -->
                <template v-if="goods.type === GoodsTypes.Physical">
                  <FormField
                    label="款式独立站外收集链接"
                    hint="留空则沿用主商品收集方式"
                  >
                    <div class="space-y-2">
                      <Input
                        :model-value="sub.collectUrl ?? ''"
                        placeholder="留空沿用主商品（如需为此款式单独收集表单请填链接）"
                        maxlength="300"
                        @update:model-value="sub.collectUrl = String($event).trim() || undefined"
                      />
                      <div
                        v-if="sub.collectUrl"
                        class="flex items-center gap-2"
                      >
                        <Checkbox
                          :id="`sub-embed-collect-${sub.id}`"
                          :checked="Boolean(sub.embedCollectUrl)"
                          @update:checked="(v) => (sub.embedCollectUrl = Boolean(v))"
                        />
                        <label
                          :for="`sub-embed-collect-${sub.id}`"
                          class="text-xs cursor-pointer"
                        >
                          尝试内嵌展示该收集链接
                        </label>
                      </div>
                    </div>
                  </FormField>
                </template>

                <!-- 款式独立大航海门槛 -->
                <FormField
                  label="款式独立大航海兑换门槛"
                  hint="勾选「沿用主商品」时同步主商品兑换门槛；取消后可单独指定此款式要求的大航海等级（无限制 / 舰长及以上 / 提督及以上 / 仅限总督）。"
                >
                  <div class="flex flex-wrap items-center gap-3 min-h-8">
                    <div class="flex items-center gap-1.5 shrink-0">
                      <Checkbox
                        :id="`sub-guard-inherit-${sub.id}`"
                        :checked="sub.setting == null"
                        @update:checked="(v) => toggleSubGuardOverride(sub, Boolean(v))"
                      />
                      <label
                        :for="`sub-guard-inherit-${sub.id}`"
                        class="text-xs cursor-pointer"
                      >
                        沿用主商品
                      </label>
                    </div>
                    <Select
                      v-if="sub.setting != null"
                      :model-value="String(sub.setting.allowGuardLevel ?? GuardLevel.None)"
                      @update:model-value="
                        (v) => sub.setting && (sub.setting.allowGuardLevel = Number(v) as GuardLevel)
                      "
                    >
                      <SelectTrigger class="w-40">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem
                          v-for="opt in guardLevelOptions"
                          :key="opt.value"
                          :value="String(opt.value)"
                        >
                          {{ opt.label }}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </FormField>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
