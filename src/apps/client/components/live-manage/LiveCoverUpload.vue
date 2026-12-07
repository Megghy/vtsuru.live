<script setup lang="ts">
import { Image, Upload, X } from 'lucide-vue-next'

import type { LiveControl } from '@/apps/client/composables/useLiveControl'
import { roomInfo } from '@/apps/client/data/info'
import { useFilePicker } from '@/shared/composables/useFilePicker'
import { Button } from '@/shared/ui/button'
import { ImagePreview } from '@/shared/ui/image-preview'

const props = defineProps<{ control: LiveControl }>()
const c = props.control

const { open: triggerSelectFile } = useFilePicker({
  accept: 'image/jpeg,image/png,image/webp',
  maxSize: 5 * 1024 * 1024,
  onSelect: ([file]) => c.handleCoverFileChange(file),
})
</script>

<template>
  <div class="space-y-3">
    <div class="flex-between">
      <span class="text-xs font-semibold text-foreground">直播封面</span>
      <span class="text-[11px] text-muted-foreground">支持 JPG / PNG / WEBP，大小不超过 5MB</span>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <!-- 当前封面 -->
      <div class="space-y-1.5">
        <span class="text-xs text-muted-foreground block">当前线上封面</span>
        <div
          class="aspect-video w-full max-w-[200px] rounded-md border border-border bg-muted/40 overflow-hidden flex-center relative shadow-inner"
        >
          <ImagePreview
            v-if="roomInfo?.user_cover || roomInfo?.keyframe"
            :src="roomInfo?.user_cover || roomInfo?.keyframe || ''"
            alt="当前直播封面"
            wrapper-class="block size-full"
          >
            <template #default="{ open }">
              <button
                type="button"
                class="block size-full cursor-zoom-in p-0 border-0 bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label="放大查看当前直播封面"
                @click="open()"
              >
                <img
                  :src="roomInfo?.user_cover || roomInfo?.keyframe"
                  alt="当前直播封面"
                  referrerpolicy="no-referrer"
                  class="size-full object-cover"
                />
              </button>
            </template>
          </ImagePreview>
          <div
            v-else
            class="flex flex-col items-center gap-1 text-muted-foreground"
          >
            <Image class="size-6 opacity-40" />
            <span class="text-xs">暂无封面</span>
          </div>
        </div>
      </div>

      <!-- 新封面上传与预览 -->
      <div class="space-y-2">
        <span class="text-xs text-muted-foreground block">上传新封面</span>

        <div class="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            class="gap-1.5"
            @click="triggerSelectFile"
          >
            <Image class="size-3.5" />
            {{ c.coverFile.value ? '重新选择' : '选择图片' }}
          </Button>

          <Button
            type="button"
            class="gap-1.5"
            :disabled="!c.coverFile.value || c.isUploadingCover.value"
            @click="c.handleUploadCover"
          >
            <Upload class="size-3.5" />
            {{ c.isUploadingCover.value ? '正在上传...' : '上传并应用' }}
          </Button>

          <Button
            v-if="c.coverFile.value"
            type="button"
            variant="ghost"
            class="size-8 p-0 text-muted-foreground hover:text-destructive"
            aria-label="移除已选图片"
            @click="c.handleCoverRemove"
          >
            <X class="size-4" />
          </Button>
        </div>

        <!-- 已选新封面预览 -->
        <div
          v-if="c.coverPreviewUrl.value"
          class="aspect-video w-full max-w-[200px] rounded-md border-2 border-primary/50 bg-muted/40 overflow-hidden relative shadow-sm"
        >
          <ImagePreview
            :src="c.coverPreviewUrl.value"
            alt="新封面预览"
            wrapper-class="block size-full"
          >
            <template #default="{ open }">
              <button
                type="button"
                class="block size-full cursor-zoom-in p-0 border-0 bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label="放大查看新封面预览"
                @click="open()"
              >
                <img
                  :src="c.coverPreviewUrl.value"
                  alt="新封面预览"
                  class="size-full object-cover"
                />
              </button>
            </template>
          </ImagePreview>
          <div class="pointer-events-none absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px]">
            待应用预览
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
