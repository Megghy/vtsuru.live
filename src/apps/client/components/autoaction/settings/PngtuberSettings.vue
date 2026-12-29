<script setup lang="ts">
import { Play } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { toast } from 'vue-sonner'

import { executePngtuberConfig } from '@/apps/client/store/autoAction/modules/pngtuber'
import type { ActionStep } from '@/apps/client/store/autoAction/types'
import { getClientErrorMessage } from '@/apps/client/utils/clientError'
import { usePngtuberDriver } from '@/apps/client/store/usePngtuberDriver'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { SettingRow } from '@/shared/ui/setting-row'

const props = defineProps<{ step: ActionStep }>()
const driver = usePngtuberDriver()
const targetChannel = computed(() => props.step.config.pngtuberChannel?.trim() || 'default')
const expressionOptions = computed(() =>
  driver.channel === targetChannel.value
    ? driver.config.expressions.map((expression) => ({
        label: `${expression.name} · ${expression.id}`,
        value: expression.id,
      }))
    : [],
)
const testing = ref(false)

async function testSwitch() {
  if (testing.value) return
  testing.value = true
  try {
    await executePngtuberConfig(props.step.config)
    toast.success('表情已切换')
  } catch (err) {
    toast.error(getClientErrorMessage(err, '切换 PNGTuber 表情失败'))
  } finally {
    testing.value = false
  }
}
</script>

<template>
  <div class="space-y-3">
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <FormField
        label="频道"
        placeholder="default"
        v-model="step.config.pngtuberChannel"
      />

      <FormField
        v-if="expressionOptions.length > 0"
        type="select"
        label="表情 ID"
        placeholder="选择已加载表情"
        :options="expressionOptions"
        v-model="step.config.pngtuberExpressionId"
      />
      <FormField
        v-else
        label="表情 ID"
        placeholder="填写表情 ID"
        v-model="step.config.pngtuberExpressionId"
      />
    </div>

    <SettingRow
      type="number"
      variant="compact"
      title="持续时间（毫秒）"
      hint="0 表示保持表情，大于 0 到期后恢复默认"
      :min="0"
      :step="100"
      placeholder="5000"
      :model-value="step.config.pngtuberDurationMs"
      @update:model-value="step.config.pngtuberDurationMs = Number($event) || 0"
    />

    <div class="flex items-center justify-between gap-2 pt-1 border-t text-xs">
      <div class="flex items-center gap-4">
        <RouterLink
          :to="{ name: 'client-pngtuber' }"
          class="text-primary hover:underline"
        >
          启动驱动 →
        </RouterLink>
        <RouterLink
          :to="{ name: 'client-pngtuber-model', query: { channel: targetChannel } }"
          class="text-primary hover:underline"
        >
          模型配置 →
        </RouterLink>
      </div>
      <Button
        size="xs"
        variant="secondary"
        class="gap-1"
        :disabled="testing || !step.config.pngtuberExpressionId"
        @click="testSwitch"
      >
        <Play class="size-3.5" />
        测试切换
      </Button>
    </div>
  </div>
</template>
