<script setup lang="ts">
import { Copy, ExternalLink, RefreshCw } from 'lucide-vue-next'
import QrcodeVue from 'qrcode.vue'
import { computed } from 'vue'

import type { LiveControl } from '@/apps/client/composables/useLiveControl'
import { safeOpenExternalUrl } from '@/apps/client/utils/tauriRuntime'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'

const props = defineProps<{ control: LiveControl }>()
const c = props.control

const challenge = computed(() => c.faceAuthChallenge.value)
const qrContent = computed(() => challenge.value?.qrContent || c.faceAuthQrCode.value)
const isImageSrc = computed(() => Boolean(challenge.value?.isImageSrc))
const externalUrl = computed(() => challenge.value?.externalUrl ?? null)
const descriptionText = computed(() => {
  const reason = challenge.value?.reason.replace(/[。！!]+$/, '')
  if (qrContent.value) {
    return reason
      ? `${reason}，请使用哔哩哔哩手机客户端扫描下方二维码完成验证`
      : '请使用哔哩哔哩手机客户端扫描下方二维码完成人脸认证'
  }
  return reason
    ? `${reason}，请在哔哩哔哩手机客户端或官方直播姬中完成验证`
    : '请在哔哩哔哩手机客户端或官方直播姬中完成人脸认证'
})
</script>

<template>
  <Dialog
    :open="c.showFaceAuthModal.value"
    @update:open="
      (open) => {
        if (!open) c.closeFaceAuthModal()
      }
    "
  >
    <DialogContent class="sm:max-w-[420px]">
      <DialogHeader>
        <DialogTitle class="text-base">人脸认证</DialogTitle>
        <DialogDescription class="text-xs">
          {{ descriptionText }}
        </DialogDescription>
      </DialogHeader>

      <div class="flex-col-center py-4 space-y-3">
        <div
          v-if="qrContent"
          class="p-3 bg-white rounded-lg border border-border shadow-sm flex-center"
        >
          <img
            v-if="isImageSrc"
            :src="qrContent"
            alt="人脸认证二维码"
            referrerpolicy="no-referrer"
            class="size-48 object-contain"
          />
          <QrcodeVue
            v-else
            :value="qrContent"
            level="M"
            :size="192"
          />
        </div>
        <div
          v-else
          class="w-full rounded-lg border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground bg-muted/40 leading-relaxed"
        >
          B 站未返回人脸认证二维码，请打开哔哩哔哩手机客户端或官方直播姬完成人脸验证后重试开播。
        </div>

        <div
          v-if="externalUrl"
          class="flex items-center gap-2"
        >
          <Button
            type="button"
            variant="outline"
            class="gap-1.5"
            @click="safeOpenExternalUrl(externalUrl)"
          >
            <ExternalLink class="size-3.5" />
            在浏览器打开
          </Button>
          <Button
            type="button"
            variant="ghost"
            class="gap-1.5"
            @click="c.copyToClipboard(externalUrl)"
          >
            <Copy class="size-3.5" />
            复制链接
          </Button>
        </div>

        <p class="text-xs text-center text-muted-foreground">
          认证完成后，点击下方按钮重试开播
        </p>
      </div>

      <DialogFooter class="gap-2 sm:gap-2">
        <Button
          type="button"
          variant="outline"
          @click="c.closeFaceAuthModal"
        >
          关闭
        </Button>
        <Button
          type="button"
          class="gap-1.5"
          :disabled="c.isStartingLive.value"
          @click="c.retryStartLiveAfterFaceAuth"
        >
          <RefreshCw class="size-3.5" />
          已完成认证，重试开播
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
