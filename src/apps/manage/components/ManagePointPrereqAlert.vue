<script setup lang="ts">
import { ArrowRight, Coins } from 'lucide-vue-next'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

import { useAccount } from '@/api/account'
import { FunctionTypes } from '@/api/generated/model'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'

const props = defineProps<{
  /** 当前页面是否开启了依赖积分的功能（如积分点播/插队/抽奖） */
  active: boolean
  /** 业务场景标签，例如“积分点播”、“积分排队”、“弹幕抽奖” */
  featureLabel?: string
}>()

const account = useAccount()

const pointFunctionEnabled = computed(
  () => account.value?.settings?.enableFunctions?.includes(FunctionTypes.Point) ?? false,
)

const hasPointIncomeSource = computed(() => {
  const point = account.value?.settings?.point
  const allowTypeCount = Array.isArray(point?.allowType) ? point.allowType.length : 0
  const checkInGivesPoints = Boolean(point?.enableCheckIn && point?.givePointsForCheckIn)
  return allowTypeCount > 0 || checkInGivesPoints
})

const warningReason = computed<'disabled' | 'no-income' | null>(() => {
  if (!props.active || !account.value?.id) return null
  if (!pointFunctionEnabled.value) return 'disabled'
  if (!hasPointIncomeSource.value) return 'no-income'
  return null
})
</script>

<template>
  <Alert
    v-if="warningReason"
    variant="warning"
    size="sm"
  >
    <Coins class="size-4" />
    <div class="flex-between gap-3 flex-wrap w-full">
      <div class="min-w-0">
        <AlertTitle>
          {{ warningReason === 'disabled' ? '积分系统尚未启用' : '尚未开启观众积分获取途径' }}
        </AlertTitle>
        <AlertDescription>
          {{
            warningReason === 'disabled'
              ? `已开启${featureLabel || '积分消耗'}，但积分系统未启用，观众将无法积累或使用积分。`
              : `已开启${featureLabel || '积分消耗'}，但尚未配置任何积分来源（弹幕/礼物/上舰/签到），观众暂无积分可用。`
          }}
        </AlertDescription>
      </div>
      <Button
        variant="outline"
        size="xs"
        class="shrink-0 gap-1"
        as-child
      >
        <RouterLink :to="{ name: 'manage-point', hash: '#settings' }">
          <span>前往积分规则</span>
          <ArrowRight class="size-3.5" />
        </RouterLink>
      </Button>
    </div>
  </Alert>
</template>
