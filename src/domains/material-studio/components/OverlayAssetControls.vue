<script setup lang="ts">
import { ImagePlus, X } from 'lucide-vue-next'
import { computed } from 'vue'

import { useBrandAssetBox } from '@/domains/material-studio/assetBoxStore'
import type { OverlayTransform } from '@/domains/material-studio/types'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Slider } from '@/shared/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

const overlay = defineModel<OverlayTransform>('overlay', { required: true })

withDefaults(
  defineProps<{
    allowSide?: boolean
    label?: string
  }>(),
  {
    allowSide: true,
    label: '叠加立绘',
  },
)

const emit = defineEmits<{
  pickPortrait: []
}>()

const { assets } = useBrandAssetBox()
const portraitOptions = computed(() =>
  assets.value.filter((a) => a.category === 'portrait' || a.category === 'chibi'),
)

function setAsset(val: unknown) {
  const next = String(val ?? '__none__')
  overlay.value = { ...overlay.value, assetId: next === '__none__' ? null : next }
}

function setSide(val: unknown) {
  if (val === 'left' || val === 'right') {
    overlay.value = { ...overlay.value, side: val }
  }
}

function setScale(val: number[] | undefined) {
  if (val?.length) overlay.value = { ...overlay.value, scale: val[0] }
}

function setOffsetX(val: number[] | undefined) {
  if (val?.length) overlay.value = { ...overlay.value, offsetX: val[0] }
}

function setOffsetY(val: number[] | undefined) {
  if (val?.length) overlay.value = { ...overlay.value, offsetY: val[0] }
}

function setOpacity(val: number[] | undefined) {
  if (val?.length) overlay.value = { ...overlay.value, opacity: val[0] }
}
</script>

<template>
  <div class="space-y-3">
    <FormField :label="label">
      <div class="flex items-center gap-1.5">
        <Select
          :model-value="overlay.assetId ?? '__none__'"
          @update:model-value="setAsset"
        >
          <SelectTrigger class="flex-1 min-w-0">
            <SelectValue placeholder="从素材箱选择立绘" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">不叠加立绘</SelectItem>
            <SelectItem
              v-for="asset in portraitOptions"
              :key="asset.id"
              :value="asset.id"
            >
              {{ asset.name }}
            </SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="打开素材箱选择立绘"
          @click="emit('pickPortrait')"
        >
          <ImagePlus class="size-3.5" />
        </Button>
        <Button
          v-if="overlay.assetId"
          variant="ghost"
          size="icon-sm"
          aria-label="移除立绘"
          @click="overlay = { ...overlay, assetId: null }"
        >
          <X class="size-3.5" />
        </Button>
      </div>
    </FormField>

    <template v-if="overlay.assetId">
      <FormField v-if="allowSide" label="放置侧">
        <ToggleGroup
          type="single"
          :model-value="overlay.side"
          class="w-full grid grid-cols-2"
          @update:model-value="setSide"
        >
          <ToggleGroupItem value="left">左侧</ToggleGroupItem>
          <ToggleGroupItem value="right">右侧</ToggleGroupItem>
        </ToggleGroup>
      </FormField>

      <FormField label="缩放" :extra="`${Math.round(overlay.scale * 100)}%`">
        <Slider :model-value="[overlay.scale]" :min="0.5" :max="1.8" :step="0.02" @update:model-value="setScale" />
      </FormField>

      <div class="grid grid-cols-2 gap-2">
        <FormField label="水平偏移" :extra="`${overlay.offsetX}px`" class="min-w-0">
          <Slider :model-value="[overlay.offsetX]" :min="-280" :max="280" :step="4" @update:model-value="setOffsetX" />
        </FormField>
        <FormField label="垂直偏移" :extra="`${overlay.offsetY}px`" class="min-w-0">
          <Slider :model-value="[overlay.offsetY]" :min="-240" :max="240" :step="4" @update:model-value="setOffsetY" />
        </FormField>
      </div>

      <FormField label="不透明度" :extra="`${Math.round(overlay.opacity * 100)}%`">
        <Slider :model-value="[overlay.opacity]" :min="0.2" :max="1" :step="0.02" @update:model-value="setOpacity" />
      </FormField>
    </template>
  </div>
</template>
