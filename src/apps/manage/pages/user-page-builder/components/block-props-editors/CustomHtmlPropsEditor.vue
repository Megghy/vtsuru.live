<script setup lang="ts">
import { Code2 } from 'lucide-vue-next'
import { computed, defineAsyncComponent, ref } from 'vue'

import {
  CUSTOM_HTML_MAX_HEIGHT,
  CUSTOM_HTML_MIN_AUTO_HEIGHT,
  CUSTOM_HTML_MIN_HEIGHT,
  CUSTOM_VUE_MAX_BYTES,
  normalizeCustomHtmlProps,
  utf8ByteLength,
} from '@/domains/user-page/block/customHtmlContract'
import type { BlockNode } from '@/domains/user-page/block/schema'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/shared/ui/select'

import PropsGrid from '../editors/PropsGrid.vue'
import { useBlockPropsEditor } from './useBlockPropsEditor'

const props = defineProps<{ block: BlockNode }>()
const { blockProps } = useBlockPropsEditor(() => props.block)
const editorOpen = ref(false)
const CustomHtmlEditorModal = defineAsyncComponent(() => import('../custom-html/CustomHtmlEditorModal.vue'))
const config = computed(() => normalizeCustomHtmlProps(blockProps.value))
const codeBytes = computed(() => utf8ByteLength(config.value.source))

const heightMode = computed({
  get: () => config.value.heightMode,
  set: (value: 'auto' | 'fixed' | 'viewport') => {
    blockProps.value.heightMode = value
  },
})
const fixedHeight = computed({
  get: () => config.value.height,
  set: (value: number | null) => {
    if (value !== null) blockProps.value.height = value
  },
})
const maxHeight = computed({
  get: () => config.value.maxHeight,
  set: (value: number | null) => {
    if (value !== null) blockProps.value.maxHeight = value
  },
})
</script>

<template>
  <div class="flex flex-col gap-2">
    <Button
      variant="outline"
      class="w-full"
      @click="editorOpen = true"
    >
      <Code2 class="mr-1.5 size-4" />
      打开代码编辑器
    </Button>
    <span class="text-xs text-muted-foreground">
      Vue SFC {{ codeBytes }}/{{ CUSTOM_VUE_MAX_BYTES }} bytes · {{ config.assets.length }} 个资源
    </span>

    <PropsGrid :row-gap="0">
      <FormField label="高度方式">
        <Select v-model="heightMode">
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">自适应内容</SelectItem>
            <SelectItem value="fixed">固定高度</SelectItem>
            <SelectItem value="viewport">铺满视口</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
      <FormField
        v-if="heightMode === 'fixed'"
        label="固定高度"
      >
        <NumberField
          v-model="fixedHeight"
          :min="CUSTOM_HTML_MIN_HEIGHT"
          :max="CUSTOM_HTML_MAX_HEIGHT"
          :step="20"
          class="w-full"
        />
      </FormField>
      <FormField
        v-else-if="heightMode === 'auto'"
        label="最大高度"
      >
        <NumberField
          v-model="maxHeight"
          :min="CUSTOM_HTML_MIN_AUTO_HEIGHT"
          :max="CUSTOM_HTML_MAX_HEIGHT"
          :step="20"
          class="w-full"
        />
      </FormField>
    </PropsGrid>

    <CustomHtmlEditorModal
      v-if="editorOpen"
      v-model:show="editorOpen"
      :block="props.block"
    />
  </div>
</template>
