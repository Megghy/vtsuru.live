<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import {
  type CreateWebhookEndpointRequest,
  type EventTypeOptionDto,
  FALLBACK_EVENT_TYPE_OPTIONS,
  type WebhookDeliveryMode,
  type WebhookEndpointInfo,
} from '@/api/webhookEndpoint'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

const props = defineProps<{
  open: boolean
  editingEndpoint: WebhookEndpointInfo | null
  availableEventTypes: EventTypeOptionDto[]
  saving: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: CreateWebhookEndpointRequest]
}>()

const name = ref('')
const url = ref('')
const deliveryMode = ref<WebhookDeliveryMode>('batch')
const batchWindowMs = ref<number>(80)
const maxBatchSize = ref<number>(50)

const subscriptionMode = ref<'all' | 'custom'>('all')
const selectedEventTypes = ref<string[]>([])
const paidOnly = ref(false)
const enableMinPrice = ref(false)
const minPriceCny = ref<number>(1)
const maxGuardLevelVal = ref<'none' | '3' | '2' | '1'>('none')
const enableMinMedal = ref(false)
const minMedalLevel = ref<number>(1)
const requireWearingMedal = ref(false)
const textPrefixesInput = ref('')

const isEditing = computed(() => props.editingEndpoint !== null)
const eventOptions = computed(() =>
  props.availableEventTypes.length > 0 ? props.availableEventTypes : FALLBACK_EVENT_TYPE_OPTIONS,
)

watch(
  () => [props.open, props.editingEndpoint] as const,
  ([isOpen, item]) => {
    if (!isOpen) return
    if (item) {
      name.value = item.name
      url.value = item.url
      deliveryMode.value = item.deliveryMode
      batchWindowMs.value = item.batchWindowMs ?? 80
      maxBatchSize.value = item.maxBatchSize || 50

      const types = item.filter?.eventTypes ?? ['*']
      const isAll = types.length === 0 || types.includes('*')
      subscriptionMode.value = isAll ? 'all' : 'custom'
      selectedEventTypes.value = isAll
        ? eventOptions.value.map((o) => o.type)
        : types.filter((t) => t !== '*')

      paidOnly.value = Boolean(item.filter?.paidOnly)
      enableMinPrice.value = item.filter?.minPriceCny != null && item.filter.minPriceCny > 0
      minPriceCny.value = item.filter?.minPriceCny ?? 1
      maxGuardLevelVal.value =
        item.filter?.maxGuardLevel === 1 || item.filter?.maxGuardLevel === 2 || item.filter?.maxGuardLevel === 3
          ? String(item.filter.maxGuardLevel) as '1' | '2' | '3'
          : 'none'
      enableMinMedal.value = item.filter?.minMedalLevel != null && item.filter.minMedalLevel > 0
      minMedalLevel.value = item.filter?.minMedalLevel ?? 1
      requireWearingMedal.value = Boolean(item.filter?.requireWearingMedal)
      textPrefixesInput.value = (item.filter?.textPrefixes ?? []).join(', ')
    } else {
      name.value = ''
      url.value = ''
      deliveryMode.value = 'batch'
      batchWindowMs.value = 80
      maxBatchSize.value = 50
      subscriptionMode.value = 'all'
      selectedEventTypes.value = ['superchat.created', 'guard.purchased', 'gift.sent']
      paidOnly.value = false
      enableMinPrice.value = false
      minPriceCny.value = 1
      maxGuardLevelVal.value = 'none'
      enableMinMedal.value = false
      minMedalLevel.value = 1
      requireWearingMedal.value = false
      textPrefixesInput.value = ''
    }
  },
  { immediate: true },
)

function toggleEventType(type: string, checked: boolean) {
  if (checked) {
    if (!selectedEventTypes.value.includes(type)) {
      selectedEventTypes.value = [...selectedEventTypes.value, type]
    }
  } else {
    selectedEventTypes.value = selectedEventTypes.value.filter((t) => t !== type)
  }
}

function parsePrefixes(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\r\n,，]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  )
}

function handleConfirm() {
  const trimmedName = name.value.trim()
  if (!trimmedName) {
    toast.error('请填写端点名称')
    return
  }

  const trimmedUrl = url.value.trim()
  if (!trimmedUrl) {
    toast.error('请填写接收地址')
    return
  }
  try {
    const parsed = new URL(trimmedUrl)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      toast.error('接收地址须以 https:// 或 http:// 开头')
      return
    }
  } catch {
    toast.error('接收地址格式无效')
    return
  }

  if (subscriptionMode.value === 'custom' && selectedEventTypes.value.length === 0) {
    toast.error('请至少选择一种事件类型')
    return
  }

  const windowMs = Math.round(Number(batchWindowMs.value))
  const batchSize = Math.round(Number(maxBatchSize.value))
  if (deliveryMode.value === 'batch') {
    if (!Number.isFinite(windowMs) || windowMs < 0 || windowMs > 500) {
      toast.error('聚合窗口须在 0 至 500 毫秒之间')
      return
    }
    if (!Number.isFinite(batchSize) || batchSize < 1 || batchSize > 100) {
      toast.error('单批条数须在 1 至 100 条之间')
      return
    }
  }

  const minPrice = enableMinPrice.value ? Number(minPriceCny.value) : null
  if (minPrice !== null && (!Number.isFinite(minPrice) || minPrice <= 0)) {
    toast.error('最低金额门槛须大于 0')
    return
  }

  const minMedal = enableMinMedal.value ? Math.round(Number(minMedalLevel.value)) : null
  if (minMedal !== null && (!Number.isFinite(minMedal) || minMedal < 1 || minMedal > 120)) {
    toast.error('粉丝牌等级须在 1 至 120 之间')
    return
  }

  emit('submit', {
    name: trimmedName,
    url: trimmedUrl,
    deliveryMode: deliveryMode.value,
    batchWindowMs: windowMs,
    maxBatchSize: batchSize,
    filter: {
      eventTypes: subscriptionMode.value === 'all' ? ['*'] : [...selectedEventTypes.value],
      paidOnly: paidOnly.value,
      minPriceCny: minPrice,
      maxGuardLevel: maxGuardLevelVal.value === 'none' ? null : Number(maxGuardLevelVal.value),
      minMedalLevel: minMedal,
      requireWearingMedal: requireWearingMedal.value,
      textPrefixes: parsePrefixes(textPrefixesInput.value),
    },
  })
}
</script>

<template>
  <Dialog
    :open="props.open"
    @update:open="emit('update:open', $event)"
  >
    <DialogContent class="sm:max-w-2xl max-h-[88vh] flex flex-col">
      <DialogHeader>
        <DialogTitle>{{ isEditing ? `编辑端点「${props.editingEndpoint?.name}」` : '新建 Webhook 端点' }}</DialogTitle>
      </DialogHeader>

      <div class="space-y-4 py-1 overflow-y-auto scrollbar-thin pr-1 flex-1 min-h-0">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField
            label="端点名称"
            required
          >
            <Input
              v-model="name"
              maxlength="64"
              placeholder="例如 群机器人播报 / 直播场控服务"
            />
          </FormField>

          <FormField
            label="投递模式"
          >
            <ToggleGroup
              :model-value="deliveryMode"
              type="single"
              class="w-full grid grid-cols-2"
              @update:model-value="(val) => { if (val === 'batch' || val === 'single') deliveryMode = val }"
            >
              <ToggleGroupItem value="batch">批量合并</ToggleGroupItem>
              <ToggleGroupItem value="single">单条即时</ToggleGroupItem>
            </ToggleGroup>
          </FormField>
        </div>

        <FormField
          label="接收地址"
          required
        >
          <Input
            v-model="url"
            placeholder="https://example.com/webhooks/vtsuru"
            class="font-mono"
          />
        </FormField>

        <div
          v-if="deliveryMode === 'batch'"
          class="grid grid-cols-2 gap-2"
        >
          <FormField
            label="聚合窗口 (ms)"
            description="0 至 500 毫秒"
            class="min-w-0"
          >
            <NumberField
              v-model="batchWindowMs"
              :min="0"
              :max="500"
              :step="20"
            />
          </FormField>

          <FormField
            label="单批条数上限"
            description="1 至 100 条"
            class="min-w-0"
          >
            <NumberField
              v-model="maxBatchSize"
              :min="1"
              :max="100"
              :step="10"
            />
          </FormField>
        </div>

        <Separator />

        <div class="space-y-3">
          <div class="flex-between gap-2">
            <span class="text-xs font-semibold text-foreground">事件类型过滤</span>
            <ToggleGroup
              :model-value="subscriptionMode"
              type="single"
              size="xs"
              @update:model-value="(val) => { if (val === 'all' || val === 'custom') subscriptionMode = val }"
            >
              <ToggleGroupItem value="all">全部事件</ToggleGroupItem>
              <ToggleGroupItem value="custom">按类型选择</ToggleGroupItem>
            </ToggleGroup>
          </div>

          <div
            v-if="subscriptionMode === 'custom'"
            class="grid grid-cols-1 sm:grid-cols-2 gap-1.5"
          >
            <label
              v-for="opt in eventOptions"
              :key="opt.type"
              class="flex items-center gap-2 p-2 rounded border border-border/80 bg-muted/20 cursor-pointer hover:bg-muted/40"
            >
              <Checkbox
                :checked="selectedEventTypes.includes(opt.type)"
                @update:checked="(checked) => toggleEventType(opt.type, checked)"
              />
              <div class="min-w-0 flex-1 flex items-center justify-between gap-1.5">
                <div class="min-w-0">
                  <div class="text-xs font-medium text-foreground truncate">{{ opt.label }}</div>
                  <div class="text-[11px] font-mono text-muted-foreground truncate">{{ opt.type }}</div>
                </div>
                <Badge
                  v-if="opt.priority"
                  variant="secondary"
                  size="xs"
                >
                  优先保护
                </Badge>
              </div>
            </label>
          </div>
        </div>

        <Separator />

        <div class="space-y-3">
          <div class="text-xs font-semibold text-foreground">条件过滤</div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <SettingRow
              v-model="paidOnly"
              type="switch"
              variant="compact"
              title="仅推送付费事件"
            />
            <SettingRow
              v-model="requireWearingMedal"
              type="switch"
              variant="compact"
              title="要求佩戴本房粉丝牌"
            />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <FormField
              label="大航海等级门槛"
              class="min-w-0"
            >
              <Select v-model="maxGuardLevelVal">
                <SelectTrigger class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">不限</SelectItem>
                  <SelectItem value="3">舰长及以上</SelectItem>
                  <SelectItem value="2">提督及以上</SelectItem>
                  <SelectItem value="1">仅总督</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <div class="space-y-1.5 min-w-0">
              <div class="flex items-center justify-between min-h-[18px]">
                <label class="text-xs font-medium text-foreground flex items-center gap-1.5 cursor-pointer select-none">
                  <Checkbox
                    :checked="enableMinPrice"
                    @update:checked="enableMinPrice = $event"
                  />
                  最低金额 (元)
                </label>
              </div>
              <NumberField
                v-model="minPriceCny"
                :disabled="!enableMinPrice"
                :min="0.1"
                :max="100000"
                :step="1"
              />
            </div>

            <div class="space-y-1.5 min-w-0">
              <div class="flex items-center justify-between min-h-[18px]">
                <label class="text-xs font-medium text-foreground flex items-center gap-1.5 cursor-pointer select-none">
                  <Checkbox
                    :checked="enableMinMedal"
                    @update:checked="enableMinMedal = $event"
                  />
                  最低粉丝牌等级
                </label>
              </div>
              <NumberField
                v-model="minMedalLevel"
                :disabled="!enableMinMedal"
                :min="1"
                :max="120"
                :step="1"
              />
            </div>
          </div>

          <FormField
            label="弹幕文本前缀过滤"
            description="多个前缀用逗号分隔，留空不限制"
          >
            <Input
              v-model="textPrefixesInput"
              placeholder="例如：点歌, #打卡"
            />
          </FormField>
        </div>
      </div>

      <DialogFooter>
        <Button
          variant="outline"
          @click="emit('update:open', false)"
        >
          取消
        </Button>
        <Button
          variant="brand"
          :disabled="props.saving"
          @click="handleConfirm"
        >
          {{ isEditing ? '保存修改' : '创建端点' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
