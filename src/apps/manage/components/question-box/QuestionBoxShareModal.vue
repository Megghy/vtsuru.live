<script setup lang="ts">
import { snapdom } from '@zumer/snapdom'
import { saveAs } from 'file-saver'
import QrcodeVue from 'qrcode.vue'
import { computed, useTemplateRef } from 'vue'

import { useAccount } from '@/api/account'
import { buildUserPublicUrl } from '@/domains/user-page/publicLinks'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Separator } from '@/shared/ui/separator'
import { formatUserError, useMessage } from '@/shared/utils'
import { useQuestionBox } from '@/domains/question-box/useQuestionBox'

const show = defineModel<boolean>('show', { required: true })
const accountInfo = useAccount()
const useQB = useQuestionBox()
const message = useMessage()

const shareCardRef = useTemplateRef<HTMLElement>('shareCardRef')
const qrWrapRef = useTemplateRef<HTMLElement>('qrWrapRef')
const selectedShareTag = defineModel<string>('tag', { required: true })
const modalShareUrl = computed(() => {
  const base = buildUserPublicUrl(accountInfo.value, 'question-box')
  return selectedShareTag.value === '__none__' ? base : `${base}?tag=${encodeURIComponent(selectedShareTag.value)}`
})

function saveShareImage() {
  if (!shareCardRef.value || !accountInfo.value?.name) return
  snapdom
    .toBlob(shareCardRef.value, {
      backgroundColor: null,
      scale: 2,
      type: 'png',
    })
    .then((blob) => {
      saveAs(blob, `vtsuru-提问箱-${accountInfo.value?.name}.png`)
    })
    .catch((err) => {
      message.error(formatUserError('生成分享卡片失败', err))
    })
}

function saveQRCode() {
  if (!qrWrapRef.value || !accountInfo.value?.name) return
  snapdom
    .toBlob(qrWrapRef.value, {
      backgroundColor: '#FFFFFF',
      scale: 4,
      type: 'png',
    })
    .then((blob) => {
      saveAs(blob, `vtsuru-提问箱二维码-${accountInfo.value?.name}.png`)
      message.success('二维码已保存')
    })
    .catch((err) => {
      message.error(formatUserError('导出二维码失败', err))
    })
}
</script>

<template>
  <Dialog v-model:open="show">
    <DialogContent class="max-w-xl max-h-[90vh] overflow-y-auto scrollbar-thin">
      <DialogHeader>
        <DialogTitle class="text-sm">分享我的提问箱</DialogTitle>
      </DialogHeader>

      <div class="space-y-4 py-1">
        <div
          ref="shareCardRef"
          class="relative h-48 w-full rounded-xl overflow-hidden shadow-sm"
        >
          <div class="absolute inset-0 bg-gradient-to-br from-indigo-500 to-sky-500 z-1" />
          <div class="relative z-2 flex justify-between items-stretch h-full p-5 text-white">
            <div class="flex flex-col justify-between flex-1 pr-4">
              <div>
                <div class="text-xl font-bold opacity-90">向我提问</div>
                <div class="text-3xl font-semibold leading-tight max-w-[280px] break-words line-clamp-2 mt-1">
                  {{ accountInfo?.name }}
                </div>
              </div>
              <div>
                <div class="h-px bg-white/30 my-2 w-4/5" />
                <div class="flex justify-between items-center text-xs opacity-80">
                  <span class="font-medium">提问箱</span>
                  <span>VTSURU.LIVE</span>
                </div>
              </div>
            </div>

            <div
              ref="qrWrapRef"
              class="flex-center shrink-0 bg-white/95 p-2 rounded-lg size-24 self-center shadow"
            >
              <QrcodeVue
                :value="modalShareUrl"
                level="Q"
                :size="80"
                background="#FFFFFF"
                foreground="#000000"
                :margin="0"
                render-as="svg"
              />
            </div>
          </div>
        </div>

        <FormField
          type="select"
          label="附加话题 (可选)"
          :options="[
            { label: '不附加话题', value: '__none__' },
            ...useQB.tags.filter((t) => t.visiable).map((t) => ({ label: `#${t.name}`, value: t.name })),
          ]"
          :model-value="selectedShareTag"
          @change="selectedShareTag = String($event)"
        />

        <Separator />

        <div class="flex-center gap-3">
          <Button @click="saveShareImage">保存分享图</Button>
          <Button
            variant="outline"
            @click="saveQRCode"
          >
            保存二维码
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
