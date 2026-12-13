<script setup lang="ts">
import { GripVertical } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { SetFunctionEnabled, useAccount } from '@/api/account'
import { getEnabledUserFunctions, isUserFeatureEnabled } from '@/domains/user-page/featureNavigation'
import { Button } from '@/shared/ui/button'
import { useMessage } from '@/shared/utils'
import { VueDraggable } from 'vue-draggable-plus'

import type { BlockNode } from '@/domains/user-page/block/schema'
import type { UserFeatureKey } from '@/domains/user-page/featureNavigation'
import { USER_FEATURE_DEFINITION_MAP, USER_FEATURE_KEYS } from '@/domains/user-page/featureNavigation'
import { FormField } from '@/shared/ui/form-field'
import { Switch } from '@/shared/ui/switch'

import { useBlockPropsEditor } from './useBlockPropsEditor'

const props = defineProps<{ block: BlockNode }>()
const { arrayProp } = useBlockPropsEditor(() => props.block)
const items = arrayProp<{ key: UserFeatureKey; hidden?: boolean }>('items')

const ACTIVE_FEATURE_KEYS = USER_FEATURE_KEYS.filter((key) => key !== 'forum')
const account = useAccount()
const enabledFunctions = computed(() => getEnabledUserFunctions({ settings: account.value.settings }))
const enabling = ref<UserFeatureKey | null>(null)
const message = useMessage()

async function enableFeature(key: UserFeatureKey) {
  const feature = USER_FEATURE_DEFINITION_MAP[key]
  if (feature.functionType === null || enabling.value) return
  enabling.value = key
  try {
    if (await SetFunctionEnabled(feature.functionType, true)) message.success(`已启用${feature.label}`)
    else message.error(`启用${feature.label}失败`)
  } finally {
    enabling.value = null
  }
}

// 自动补全新增的功能键（如排队队列），兼容历史保存的 featureNav 配置
watch(
  items,
  (list) => {
    for (const key of ACTIVE_FEATURE_KEYS) {
      if (!list.some((it) => it.key === key)) {
        list.push({ key })
      }
    }
  },
  { immediate: true },
)

const itemsModel = computed({
  get: () => items.value.filter((it) => it.key !== 'forum'),
  set: (value) => {
    const hiddenForum = items.value.filter((it) => it.key === 'forum')
    items.value.splice(0, items.value.length, ...value, ...hiddenForum)
  },
})

function setVisible(item: { hidden?: boolean }, visible: boolean) {
  if (visible) delete item.hidden
  else item.hidden = true
}
</script>

<template>
  <FormField label="功能顺序与显隐">
    <VueDraggable
      v-model="itemsModel"
      handle=".feature-drag-handle"
      :animation="160"
      class="grid gap-1.5 w-full"
    >
      <div
        v-for="item in itemsModel"
        :key="item.key"
        class="flex flex-wrap items-center gap-2 min-h-9 py-1 px-2 border border-border rounded-md bg-popover"
      >
        <span
          class="feature-drag-handle cursor-grab text-muted-foreground hover:text-foreground"
          aria-label="拖拽排序"
        >
          <GripVertical class="size-3.5" />
        </span>
        <component
          :is="USER_FEATURE_DEFINITION_MAP[item.key].icon"
          class="size-3.5 shrink-0 text-foreground"
        />
        <span class="feature-label text-xs text-foreground flex-1 min-w-fit">
          {{ USER_FEATURE_DEFINITION_MAP[item.key].label }}
        </span>
        <span v-if="isUserFeatureEnabled(USER_FEATURE_DEFINITION_MAP[item.key], enabledFunctions)" class="text-xs text-muted-foreground">已启用</span>
        <template v-else>
          <span class="text-xs text-muted-foreground">未启用</span>
          <Button size="xs" variant="outline" :loading="enabling === item.key" :disabled="enabling !== null" @click="enableFeature(item.key)">开启</Button>
        </template>
        <Switch
          :aria-label="`显示${USER_FEATURE_DEFINITION_MAP[item.key].label}入口`"
          :checked="item.hidden !== true"
          @update:checked="(value) => setVisible(item, value)"
        />
      </div>
    </VueDraggable>
  </FormField>
</template>
