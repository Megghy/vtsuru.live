<script setup lang="ts">
import { Palette, Sparkles } from 'lucide-vue-next'
import { computed } from 'vue'

import { useBrandAssetBox } from '@/domains/material-studio/assetBoxStore'
import type { StudioThemePreset } from '@/domains/material-studio/types'
import { Button } from '@/shared/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'

const themeId = defineModel<string>('themeId', { required: true })
const useAssetPalette = defineModel<boolean>('useAssetPalette', { required: true })
const paletteSourceAssetId = defineModel<string | null>('paletteSourceAssetId', { default: null })

defineProps<{
  themes: StudioThemePreset[]
  columns?: 2 | 3
}>()

const emit = defineEmits<{
  openAssets: []
}>()

const { assets } = useBrandAssetBox()
const paletteAssets = computed(() => assets.value.filter((a) => Boolean(a.palette)))
const selectedAsset = computed(() => paletteAssets.value.find((a) => a.id === paletteSourceAssetId.value) ?? paletteAssets.value[0])

function handleToggleCustom(val: boolean) {
  useAssetPalette.value = val
  if (val && !paletteSourceAssetId.value && paletteAssets.value[0]) {
    paletteSourceAssetId.value = paletteAssets.value[0].id
  }
}

function handleSourceChange(val: unknown) {
  const next = String(val ?? '__none__')
  paletteSourceAssetId.value = next === '__none__' ? null : next
  if (next !== '__none__') useAssetPalette.value = true
}
</script>

<template>
  <div class="space-y-3">
    <div
      class="grid gap-2"
      :class="columns === 3 ? 'grid-cols-3' : 'grid-cols-2'"
    >
      <button
        v-for="item in themes"
        :key="item.id"
        type="button"
        class="rounded-lg border p-2 text-left transition-colors cursor-pointer bg-card hover:border-brand/50"
        :class="themeId === item.id ? 'border-brand ring-1 ring-brand/40 bg-brand/5' : 'border-border'"
        @click="themeId = item.id"
      >
        <div class="flex items-center gap-1 mb-1.5">
          <span
            class="size-3 rounded-full border border-black/10"
            :style="{ backgroundColor: item.primary }"
          />
          <span
            class="size-3 rounded-full border border-black/10"
            :style="{ backgroundColor: item.secondary }"
          />
          <span
            class="size-3 rounded-full border border-black/10"
            :style="{ backgroundColor: item.paper }"
          />
        </div>
        <div class="text-xs font-medium text-foreground truncate">{{ item.name }}</div>
      </button>
    </div>

    <div class="rounded-lg border border-border/70 bg-muted/20 p-2.5 space-y-2.5">
      <SettingRow
        variant="none"
        type="switch"
        title="立绘自动取色"
        :model-value="useAssetPalette"
        :disabled="!paletteAssets.length"
        @update:model-value="handleToggleCustom"
      />

      <div v-if="paletteAssets.length" class="space-y-2">
        <Select
          :model-value="paletteSourceAssetId ?? '__none__'"
          @update:model-value="handleSourceChange"
        >
          <SelectTrigger class="w-full">
            <SelectValue placeholder="选择取色素材" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">跟随主题预设</SelectItem>
            <SelectItem
              v-for="asset in paletteAssets"
              :key="asset.id"
              :value="asset.id"
            >
              {{ asset.name }}
            </SelectItem>
          </SelectContent>
        </Select>

        <div v-if="useAssetPalette && selectedAsset?.palette" class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1">
            <span
              v-for="(hex, idx) in selectedAsset.palette.swatches"
              :key="idx"
              class="size-4 rounded-full border border-black/15"
              :style="{ backgroundColor: hex }"
            />
          </div>
          <span class="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Sparkles class="size-3" />
            已提取
          </span>
        </div>
      </div>

      <Button
        v-else
        variant="outline"
        class="w-full"
        @click="emit('openAssets')"
      >
        <Palette class="size-3.5" />
        上传立绘以自动取色
      </Button>
    </div>
  </div>
</template>
