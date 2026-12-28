<script setup lang="ts">
import { Image as ImageIcon, Trash2, Upload } from 'lucide-vue-next'
import { ref } from 'vue'
import { toast } from 'vue-sonner'

import {
  type BackdropChromaKey,
  type BackdropFit,
  useObsPreviewBackdrop,
} from '@/shared/obs/obsPreviewBackdrop'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

const { config, activeImageUrl, setImageFile, clearBackdrop } = useObsPreviewBackdrop()
const fileInput = ref<HTMLInputElement | null>(null)

function triggerPick() {
  fileInput.value?.click()
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!file.type.startsWith('image/')) {
    toast.warning('请选择 PNG / WebP / JPG 图片文件')
    return
  }
  if (file.size > 12 * 1024 * 1024) {
    toast.warning('图片超过 12 MB，请先压缩')
    return
  }
  try {
    await setImageFile(file)
    toast.success('已载入本地模拟底图（仅保存在本机浏览器）')
  } catch {
    toast.error('载入底图失败')
  }
}
</script>

<template>
  <Popover>
    <PopoverTrigger as-child>
      <Button
        size="xs"
        :variant="activeImageUrl ? 'secondary' : 'outline'"
        class="gap-1.5"
      >
        <ImageIcon class="size-3.5" />
        <span>{{ activeImageUrl ? '模拟底图已开' : '试穿底图' }}</span>
      </Button>
    </PopoverTrigger>
    <PopoverContent class="w-80 p-3 space-y-3" align="end">
      <div class="flex-between gap-2">
        <span class="text-xs font-semibold text-foreground">本地直播底图 / 立绘试穿</span>
        <Button
          v-if="config.imageDataUrl"
          size="xs"
          variant="ghost"
          class="text-muted-foreground hover:text-destructive gap-1"
          @click="clearBackdrop"
        >
          <Trash2 class="size-3.5" />
          清除
        </Button>
      </div>

      <input
        ref="fileInput"
        type="file"
        accept="image/png,image/webp,image/jpeg"
        class="hidden"
        @change="handleFileChange"
      >

      <div class="flex items-center gap-2">
        <Button variant="outline" class="flex-1 gap-1.5" @click="triggerPick">
          <Upload class="size-3.5" />
          <span>{{ config.imageDataUrl ? '更换本地图片' : '上传直播截屏或立绘' }}</span>
        </Button>
      </div>

      <template v-if="config.imageDataUrl">
        <SettingRow variant="none" title="显示底图预览">
          <Switch v-model="config.enabled" />
        </SettingRow>

        <FormField label="本地一键抠图">
          <ToggleGroup
            type="single"
            class="grid w-full grid-cols-4"
            :model-value="config.chromaKey"
            @update:model-value="(v) => v && (config.chromaKey = String(v) as BackdropChromaKey)"
          >
            <ToggleGroupItem value="none">原图</ToggleGroupItem>
            <ToggleGroupItem value="green">去绿幕</ToggleGroupItem>
            <ToggleGroupItem value="white">去白底</ToggleGroupItem>
            <ToggleGroupItem value="black">去黑底</ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField v-if="config.chromaKey !== 'none'" label="抠图容差">
          <NumberField v-model="config.chromaTolerance" :min="10" :max="120" :step="4" />
        </FormField>

        <FormField label="填充方式">
          <ToggleGroup
            type="single"
            class="grid w-full grid-cols-2"
            :model-value="config.fit"
            @update:model-value="(v) => v && (config.fit = String(v) as BackdropFit)"
          >
            <ToggleGroupItem value="cover">裁切铺满</ToggleGroupItem>
            <ToggleGroupItem value="contain">完整居中</ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <div class="grid grid-cols-2 gap-2">
          <FormField label="缩放 (%)" class="min-w-0">
            <NumberField v-model="config.scale" :min="30" :max="250" :step="10" />
          </FormField>
          <FormField label="透明度 (%)" class="min-w-0">
            <NumberField v-model="config.opacity" :min="10" :max="100" :step="10" />
          </FormField>
          <FormField label="水平偏移 (px)" class="min-w-0">
            <NumberField v-model="config.offsetX" :min="-300" :max="300" :step="10" />
          </FormField>
          <FormField label="垂直偏移 (px)" class="min-w-0">
            <NumberField v-model="config.offsetY" :min="-300" :max="300" :step="10" />
          </FormField>
        </div>
      </template>

      <p class="text-[11px] text-muted-foreground leading-relaxed">
        图片仅留存本地浏览器，不会上传服务器，也不影响 OBS 实际透明输出。
      </p>
    </PopoverContent>
  </Popover>
</template>
