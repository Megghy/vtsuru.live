<script setup lang="ts">
import { Check, Copy, Download, Link2, Loader2, Ticket } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import { GuardLevel } from '@/api/generated/model'
import {
  createRedeemBatch,
  type CreateRedeemBatchResponse,
  PointRedeemCodeMode,
  PointRedeemCodeStatus,
} from '@/api/point-redeem-codes'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'
import { Textarea } from '@/shared/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { getUserErrorMessage, toast } from '@/shared/utils'

import {
  buildRedeemDirectUrl,
  downloadCodesCsv,
  downloadCodesTxt,
  formatPointAmount,
} from './pointRedeemHelpers'

const props = defineProps<{
  open: boolean
  goodsPageUrl: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  created: [result: CreateRedeemBatchResponse]
}>()

const submitting = ref(false)
const createdResult = ref<CreateRedeemBatchResponse | null>(null)
const copiedAll = ref(false)
let sessionSeq = 0

const mode = ref<PointRedeemCodeMode>(PointRedeemCodeMode.SingleUse)
const name = ref('')
const points = ref<number>(100)
const count = ref<number>(20)
const prefix = ref('')
const customCode = ref('')
const maxUses = ref<number>(50)
const limitPerUserEnabled = ref(true)
const maxUsesPerUser = ref<number>(1)
const requiredGuardLevel = ref<string>(String(GuardLevel.None))
const expireAtLocal = ref('')
const remark = ref('')

function resetForm() {
  createdResult.value = null
  copiedAll.value = false
  mode.value = PointRedeemCodeMode.SingleUse
  name.value = ''
  points.value = 100
  count.value = 20
  prefix.value = ''
  customCode.value = ''
  maxUses.value = 50
  limitPerUserEnabled.value = true
  maxUsesPerUser.value = 1
  requiredGuardLevel.value = String(GuardLevel.None)
  expireAtLocal.value = ''
  remark.value = ''
}

watch(
  () => props.open,
  (isOpen) => {
    sessionSeq += 1
    if (isOpen) resetForm()
  },
  { immediate: true },
)

function handleOpenChange(nextOpen: boolean) {
  if (!nextOpen && submitting.value) return
  emit('update:open', nextOpen)
}

const isSharedMode = computed(() => mode.value === PointRedeemCodeMode.Shared)

const canSubmit = computed(() => {
  if (submitting.value) return false
  if (!name.value.trim()) return false
  if (!Number.isFinite(points.value) || points.value <= 0) return false
  if (isSharedMode.value) {
    return Number.isFinite(maxUses.value) && maxUses.value >= 1
  }
  return Number.isFinite(count.value) && count.value >= 1 && count.value <= 1000
})

async function handleSubmit() {
  if (!canSubmit.value) return

  let expireAtMs: number | null = null
  if (expireAtLocal.value) {
    const parsed = new Date(expireAtLocal.value).getTime()
    if (!Number.isFinite(parsed) || parsed <= Date.now()) {
      toast.error('过期时间必须晚于当前时间')
      return
    }
    expireAtMs = parsed
  }

  const trimmedPrefix = prefix.value.trim()
  if (!isSharedMode.value && trimmedPrefix && !/^[A-Za-z0-9]{1,8}$/.test(trimmedPrefix)) {
    toast.error('前缀仅支持 1-8 位字母或数字')
    return
  }

  const trimmedCustom = customCode.value.trim()
  if (isSharedMode.value && trimmedCustom) {
    const normalized = trimmedCustom.replaceAll(/[\s-]/g, '')
    if (!/^[A-Za-z0-9_-]+$/.test(trimmedCustom) || normalized.length < 4 || normalized.length > 32) {
      toast.error('自定义口令仅支持字母、数字、连字符和下划线，且有效长度需在 4-32 位之间')
      return
    }
  }

  const currentSession = sessionSeq
  submitting.value = true
  try {
    const res = await createRedeemBatch({
      name: name.value.trim(),
      mode: mode.value,
      points: Number(points.value),
      count: isSharedMode.value ? undefined : Math.round(count.value),
      prefix: isSharedMode.value ? null : (trimmedPrefix || null),
      customCode: isSharedMode.value ? (trimmedCustom || null) : null,
      maxUses: isSharedMode.value ? Math.round(maxUses.value) : undefined,
      maxUsesPerUser: isSharedMode.value
        ? 1
        : limitPerUserEnabled.value
          ? Math.max(1, Math.round(maxUsesPerUser.value || 1))
          : null,
      requiredGuardLevel: Number(requiredGuardLevel.value) as GuardLevel,
      expireAt: expireAtMs,
      remark: remark.value.trim() || null,
    })
    toast.success(`已创建「${res.batch.name}」，共生成 ${res.codes.length} 个兑换码`)
    emit('created', res)
    if (currentSession === sessionSeq) {
      createdResult.value = res
    }
  } catch (err) {
    if (currentSession === sessionSeq) {
      toast.error(getUserErrorMessage(err, '创建兑换码失败'))
    }
  } finally {
    if (currentSession === sessionSeq) {
      submitting.value = false
    }
  }
}

async function copyAllCodes() {
  if (!createdResult.value) return
  try {
    await navigator.clipboard.writeText(createdResult.value.codes.join('\n'))
    copiedAll.value = true
    toast.success(`已复制 ${createdResult.value.codes.length} 个兑换码`)
    window.setTimeout(() => {
      copiedAll.value = false
    }, 1800)
  } catch {
    toast.error('复制失败，请手动选中复制')
  }
}

async function copyDirectLink() {
  const firstCode = createdResult.value?.codes[0]
  if (!firstCode) return
  const link = buildRedeemDirectUrl(props.goodsPageUrl, firstCode)
  if (!link) return
  try {
    await navigator.clipboard.writeText(link)
    toast.success('已复制直达兑换链接')
  } catch {
    toast.error('复制链接失败')
  }
}

function handleExportTxt() {
  if (!createdResult.value) return
  downloadCodesTxt(createdResult.value.batch.name, createdResult.value.codes)
}

function handleExportCsv() {
  if (!createdResult.value) return
  const { batch, codes } = createdResult.value
  downloadCodesCsv(
    batch.name,
    batch.points,
    codes.map((code) => ({
      code,
      status: PointRedeemCodeStatus.Active,
      usedCount: 0,
      maxUses: batch.maxUsesPerCode,
      lastRedeemerName: null,
      lastRedeemedAt: null,
    })),
  )
}
</script>

<template>
  <Dialog
    :open="open"
    @update:open="handleOpenChange"
  >
    <DialogContent class="sm:max-w-lg max-h-[88vh] flex flex-col">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2 text-base font-semibold">
          <Ticket class="size-4 text-primary shrink-0" />
          {{ createdResult ? '兑换码已生成' : '创建兑换码批次' }}
        </DialogTitle>
        <DialogDescription class="text-xs text-muted-foreground">
          {{
            createdResult
              ? `批次「${createdResult.batch.name}」已生效，单次领取 +${formatPointAmount(createdResult.batch.points)} 积分。`
              : '生成一次性兑换码或通用口令码，观众兑换后积分自动入账。'
          }}
        </DialogDescription>
      </DialogHeader>

      <!-- 创建结果 -->
      <div
        v-if="createdResult"
        class="space-y-3 overflow-y-auto pr-1 text-xs"
      >
        <div class="flex-between flex-wrap gap-2">
          <div class="flex items-center gap-2">
            <Badge variant="secondary">
              {{ createdResult.batch.mode === PointRedeemCodeMode.Shared ? '通用口令码' : '批量一次性码' }}
            </Badge>
            <span class="text-muted-foreground tabular-nums">
              共 {{ createdResult.codes.length }} 个 · 总可兑 {{ createdResult.batch.totalCapacity }} 人次
            </span>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            <Button
              variant="outline"
              size="xs"
              class="gap-1"
              @click="copyAllCodes"
            >
              <Check
                v-if="copiedAll"
                class="size-3.5 text-emerald-500"
              />
              <Copy
                v-else
                class="size-3.5"
              />
              {{ copiedAll ? '已复制' : '复制全部' }}
            </Button>
            <Button
              v-if="createdResult.batch.mode === PointRedeemCodeMode.Shared && goodsPageUrl"
              variant="outline"
              size="xs"
              class="gap-1"
              @click="copyDirectLink"
            >
              <Link2 class="size-3.5" />
              直达链接
            </Button>
            <Button
              variant="outline"
              size="xs"
              class="gap-1"
              @click="handleExportTxt"
            >
              <Download class="size-3.5" />
              TXT
            </Button>
            <Button
              variant="outline"
              size="xs"
              class="gap-1"
              @click="handleExportCsv"
            >
              <Download class="size-3.5" />
              CSV
            </Button>
          </div>
        </div>

        <Textarea
          :model-value="createdResult.codes.join('\n')"
          readonly
          :rows="Math.min(12, Math.max(4, createdResult.codes.length))"
          class="font-mono text-xs tracking-wider"
        />
      </div>

      <!-- 创建表单 -->
      <div
        v-else
        class="space-y-3.5 overflow-y-auto pr-1"
      >
        <FormField label="兑换码形态">
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-2"
            :model-value="String(mode)"
            @update:model-value="(v) => v !== undefined && (mode = Number(v) as PointRedeemCodeMode)"
          >
            <ToggleGroupItem :value="String(PointRedeemCodeMode.SingleUse)">
              批量一次性码（一码一用）
            </ToggleGroupItem>
            <ToggleGroupItem :value="String(PointRedeemCodeMode.Shared)">
              通用口令码（一码多人用）
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField
            v-model="name"
            label="批次名称"
            required
            placeholder="如 周年周边 / 直播间福利"
            maxlength="120"
            class="min-w-0"
          />
          <FormField
            label="单次兑换积分"
            required
            class="min-w-0"
          >
            <NumberField
              v-model="points"
              :min="0.01"
              :max="10000000"
              :step="10"
            />
          </FormField>
        </div>

        <!-- SingleUse 专属配置 -->
        <template v-if="!isSharedMode">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              label="生成数量"
              required
              hint="单批 1 - 1000 个"
              class="min-w-0"
            >
              <NumberField
                v-model="count"
                :min="1"
                :max="1000"
                :step="10"
              />
            </FormField>
            <FormField
              v-model="prefix"
              label="自定义前缀"
              placeholder="可选，如 GIFT"
              hint="最多 8 位字母或数字"
              maxlength="8"
              control-class="font-mono uppercase"
              class="min-w-0"
            />
          </div>

          <SettingRow
            title="限制每人在此批次最多兑换次数"
            variant="card"
          >
            <div class="flex items-center gap-2">
              <div
                v-if="limitPerUserEnabled"
                class="w-24"
              >
                <NumberField
                  v-model="maxUsesPerUser"
                  :min="1"
                  :max="1000"
                  :step="1"
                />
              </div>
              <Switch
                :checked="limitPerUserEnabled"
                @update:checked="(v) => (limitPerUserEnabled = Boolean(v))"
              />
            </div>
          </SettingRow>
        </template>

        <!-- Shared 专属配置 -->
        <template v-else>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              v-model="customCode"
              label="自定义口令"
              placeholder="留空则自动生成随机码"
              maxlength="32"
              hint="4-32位字母/数字/-/_，全局唯一"
              control-class="font-mono uppercase"
              class="min-w-0"
            />
            <FormField
              label="总可兑换人次"
              required
              hint="同一口令每人限兑 1 次"
              class="min-w-0"
            >
              <NumberField
                v-model="maxUses"
                :min="1"
                :max="100000"
                :step="10"
              />
            </FormField>
          </div>
        </template>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField
            label="大航海等级门槛"
            class="min-w-0"
          >
            <Select v-model="requiredGuardLevel">
              <SelectTrigger class="w-full">
                <SelectValue placeholder="不限" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem :value="String(GuardLevel.None)">不限（所有观众）</SelectItem>
                <SelectItem :value="String(GuardLevel.Jianzhang)">舰长及以上</SelectItem>
                <SelectItem :value="String(GuardLevel.Tidu)">提督及以上</SelectItem>
                <SelectItem :value="String(GuardLevel.Zongdu)">仅总督</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField
            label="过期时间"
            hint="留空表示长期有效"
            class="min-w-0"
          >
            <Input
              v-model="expireAtLocal"
              type="datetime-local"
            />
          </FormField>
        </div>

        <FormField
          v-model="remark"
          label="备注"
          placeholder="可选，仅主播端可见"
          maxlength="300"
        />
      </div>

      <DialogFooter>
        <template v-if="createdResult">
          <Button
            variant="outline"
            @click="resetForm"
          >
            继续创建
          </Button>
          <Button @click="emit('update:open', false)">
            完成
          </Button>
        </template>
        <template v-else>
          <Button
            variant="outline"
            :disabled="submitting"
            @click="emit('update:open', false)"
          >
            取消
          </Button>
          <Button
            :disabled="!canSubmit"
            class="gap-1.5"
            @click="handleSubmit"
          >
            <Loader2
              v-if="submitting"
              class="size-3.5 animate-spin"
            />
            确认生成
          </Button>
        </template>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
