<script setup lang="ts">
import { CheckCircle2, Loader2, Ticket } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import { type RedeemCodeClaimResult, redeemPointCode } from '@/api/point-redeem-codes'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { getUserErrorMessage, toast } from '@/shared/utils'

const props = defineProps<{
  open: boolean
  expectedOwnerId?: number
  expectedOwnerName?: string
  initialCode?: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  redeemed: [result: RedeemCodeClaimResult]
}>()

const auth = useBiliAuth()
const codeInput = ref('')
const submitting = ref(false)
const errorMessage = ref('')
const lastResult = ref<RedeemCodeClaimResult | null>(null)
let sessionSeq = 0

const dialogTitle = computed(() =>
  props.expectedOwnerName ? `兑换「${props.expectedOwnerName}」积分码` : '输入积分兑换码',
)

const dialogDescription = computed(() =>
  props.expectedOwnerName
    ? '支持一次性兑换码与通用口令码，兑换后积分直接入账。'
    : '输入任意主播发放的兑换码，系统将自动识别对应频道并入账。',
)

const canSubmit = computed(() => codeInput.value.trim().length > 0 && !submitting.value)

function formatPoints(value: number) {
  return Number.isInteger(value) ? String(value) : Number(value.toFixed(2)).toString()
}

watch(
  () => props.open,
  (isOpen) => {
    sessionSeq += 1
    if (isOpen) {
      errorMessage.value = ''
      lastResult.value = null
      codeInput.value = props.initialCode?.trim() ?? ''
    }
  },
  { immediate: true },
)

watch(
  () => props.initialCode,
  (val) => {
    if (props.open && val && !codeInput.value.trim()) {
      codeInput.value = val.trim()
    }
  },
)

async function handleSubmit() {
  const trimmed = codeInput.value.trim()
  if (!trimmed || submitting.value) return
  if (!auth.isAuthed) {
    toast.error('请先完成账号认证后再兑换')
    return
  }

  const currentSession = sessionSeq
  submitting.value = true
  errorMessage.value = ''
  try {
    const headers = Object.fromEntries(await auth.getBiliAuthHeaders())
    const result = await redeemPointCode(
      {
        code: trimmed,
        expectedVTsuruId: props.expectedOwnerId ?? null,
      },
      headers,
    )
    toast.success(`已为「${result.owner.name}」入账 +${formatPoints(result.pointsGained)} 积分`)
    emit('redeemed', result)
    if (currentSession === sessionSeq) {
      lastResult.value = result
      codeInput.value = ''
    }
  } catch (err) {
    if (currentSession === sessionSeq) {
      errorMessage.value = getUserErrorMessage(err, '兑换失败，请检查兑换码是否正确')
    }
  } finally {
    if (currentSession === sessionSeq) {
      submitting.value = false
    }
  }
}

function handleContinue() {
  lastResult.value = null
  errorMessage.value = ''
}

function handleOpenChange(nextOpen: boolean) {
  if (!nextOpen && submitting.value) return
  emit('update:open', nextOpen)
}

function handleClose() {
  handleOpenChange(false)
}
</script>

<template>
  <Dialog
    :open="open"
    @update:open="handleOpenChange"
  >
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2 text-base font-semibold">
          <Ticket class="size-4 text-primary shrink-0" />
          {{ dialogTitle }}
        </DialogTitle>
        <DialogDescription class="text-xs text-muted-foreground">
          {{ dialogDescription }}
        </DialogDescription>
      </DialogHeader>

      <div
        v-if="lastResult"
        class="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3 text-xs"
      >
        <div class="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-sm">
          <CheckCircle2 class="size-4 shrink-0" />
          兑换成功
        </div>
        <div class="grid grid-cols-2 gap-2.5 text-muted-foreground">
          <div class="min-w-0">
            <div class="text-[11px]">所属频道</div>
            <div class="font-medium text-foreground truncate mt-0.5">{{ lastResult.owner.name }}</div>
          </div>
          <div class="min-w-0">
            <div class="text-[11px]">活动名称</div>
            <div class="font-medium text-foreground truncate mt-0.5">{{ lastResult.batchName }}</div>
          </div>
          <div class="min-w-0">
            <div class="text-[11px]">获得积分</div>
            <div class="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-sm tabular-nums mt-0.5">
              +{{ formatPoints(lastResult.pointsGained) }}
            </div>
          </div>
          <div class="min-w-0">
            <div class="text-[11px]">当前余额</div>
            <div class="font-mono font-bold text-foreground text-sm tabular-nums mt-0.5">
              {{ formatPoints(lastResult.balanceAfter) }}
            </div>
          </div>
        </div>
      </div>

      <form
        v-else
        class="space-y-3"
        @submit.prevent="handleSubmit"
      >
        <FormField
          v-model="codeInput"
          label="兑换码"
          placeholder="如 XXXX-XXXX-XXXX 或活动口令"
          :error="errorMessage"
          :disabled="submitting"
          control-class="font-mono uppercase tracking-wider"
          @change="errorMessage = ''"
        />
      </form>

      <DialogFooter>
        <template v-if="lastResult">
          <Button
            variant="outline"
            @click="handleContinue"
          >
            继续兑换
          </Button>
          <Button @click="handleClose">
            完成
          </Button>
        </template>
        <template v-else>
          <Button
            variant="outline"
            :disabled="submitting"
            @click="handleClose"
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
            立即兑换
          </Button>
        </template>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
