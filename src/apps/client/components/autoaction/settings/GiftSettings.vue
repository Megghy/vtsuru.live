<script setup lang="ts">
import { ref } from 'vue'
import { toast } from 'vue-sonner'

import type { AutoActionRule } from '@/apps/client/store/autoAction/types'
import { TriggerType } from '@/apps/client/store/autoAction/types'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Tag } from '@/shared/ui/tag'

const props = defineProps<{
  rule: AutoActionRule
}>()

if (!props.rule.triggerConfig.filterMode) {
  props.rule.triggerConfig.filterMode = 'none'
}

const giftFilterModeOptions = [
  { label: '不过滤（全部礼物）', value: 'none' },
  { label: '仅付费礼物（忽略免费礼物）', value: 'free' },
  { label: '按总价值区间过滤', value: 'value' },
  { label: '礼物黑名单（忽略指定礼物）', value: 'blacklist' },
  { label: '礼物白名单（仅指定礼物）', value: 'whitelist' },
]

const tempGiftName = ref('')

function addGiftName() {
  const name = tempGiftName.value.trim()
  if (!name) return

  props.rule.triggerConfig.filterGiftNames ??= []
  if (!props.rule.triggerConfig.filterGiftNames.includes(name)) {
    props.rule.triggerConfig.filterGiftNames.push(name)
    tempGiftName.value = ''
  } else {
    toast.warning('此礼物名称已存在')
  }
}

function removeGiftName(index: number) {
  props.rule.triggerConfig.filterGiftNames?.splice(index, 1)
}
</script>

<template>
  <div
    v-if="rule.triggerType === TriggerType.GIFT"
    class="gift-trigger-settings space-y-3"
  >
    <FormField
      v-model="rule.triggerConfig.filterMode"
      type="select"
      label="礼物过滤模式"
      :options="giftFilterModeOptions"
    />

    <div
      v-if="rule.triggerConfig.filterMode === 'blacklist' || rule.triggerConfig.filterMode === 'whitelist'"
      class="space-y-2 p-3 rounded-md border bg-muted/20"
    >
      <div class="flex items-center gap-2">
        <Input
          v-model="tempGiftName"
          placeholder="输入礼物名称后回车添加..."
          class="flex-1"
          @keyup.enter="addGiftName"
        />
        <Button
          type="button"
          variant="secondary"
          @click="addGiftName"
        >
          添加
        </Button>
      </div>

      <div class="flex flex-wrap items-center gap-1.5 p-2 rounded border bg-card min-h-[36px]">
        <template v-if="rule.triggerConfig.filterGiftNames && rule.triggerConfig.filterGiftNames.length > 0">
          <Tag
            v-for="(giftName, index) in rule.triggerConfig.filterGiftNames"
            :key="giftName"
            closable
            @close="removeGiftName(index)"
          >
            {{ giftName }}
          </Tag>
        </template>
        <span
          v-else
          class="text-xs italic text-muted-foreground"
        >
          列表为空
        </span>
      </div>
    </div>

    <FormField
      v-if="rule.triggerConfig.filterMode === 'value'"
      label="礼物总价值区间 (元)"
      description="留空或 0 表示不限制边界"
    >
      <div class="flex items-center gap-2">
        <NumberField
          :model-value="rule.triggerConfig.minValue"
          :min="0"
          :step="0.1"
          placeholder="最低 (元)"
          class="flex-1"
          @update:model-value="rule.triggerConfig.minValue = $event"
        />
        <span class="text-xs text-muted-foreground">至</span>
        <NumberField
          :model-value="rule.triggerConfig.maxValue"
          :min="0"
          :step="0.1"
          placeholder="不限上限"
          class="flex-1"
          @update:model-value="rule.triggerConfig.maxValue = $event"
        />
      </div>
    </FormField>
  </div>
</template>
